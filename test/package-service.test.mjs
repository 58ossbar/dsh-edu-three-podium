import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { Store } from '../lib/store.js';
import { LessonService } from '../lib/service.js';
import { sha256Hex } from '../lib/package.js';

const bundleDir = fileURLToPath(new URL('..', import.meta.url));
const execFileAsync = promisify(execFile);
let pythonPath;
async function python() {
  if (pythonPath) return pythonPath;
  const candidates = [process.env.DSH_PYTHON, 'python', 'python3'].filter(Boolean);
  try {
    const base = path.join(os.homedir(), '.dsh', 'dsh-runtimes');
    for (const dir of await fs.readdir(base)) {
      candidates.push(path.join(base, dir, 'dependencies', 'python', 'python.exe'));
    }
  } catch {}
  for (const candidate of candidates) {
    try { await execFileAsync(candidate, ['-c', 'print(1)']); return (pythonPath = candidate); } catch {}
  }
  throw new Error('python unavailable');
}
async function unzipTo(archive, dest) {
  await execFileAsync(await python(), [path.join(bundleDir, 'scripts', 'archive.py'), 'unpack', archive, dest]);
  return dest;
}
async function zipFrom(dir, out) {
  await execFileAsync(await python(), [path.join(bundleDir, 'scripts', 'archive.py'), 'pack', dir, out]);
  return out;
}
async function freshService() {
  const dataRoot = await fs.mkdtemp(path.join(os.tmpdir(), 'lw-pkg-svc-'));
  const service = new LessonService({ store: new Store({ dataRoot }), bundleDir, dataRoot });
  await service.init();
  return { service, dataRoot };
}
async function seedCourse(service) {
  const { data: course } = await service.createCourse({
    packId: 'undergrad-lecture', fields: { name: 'C语言程序设计', term: '2026-2027第一学期' },
  });
  return course;
}

test('backupCourse writes course-package/v1 with manifest, content, attachments and changelog', async () => {
  const { service } = await freshService();
  const course = await seedCourse(service);
  const c1 = await service.addNode({ courseId: course.id, parentId: null, title: '第1章 概述', baseRevision: course.revision });
  const chapter = c1.data.nodes[0];
  const c2 = await service.addNode({ courseId: course.id, parentId: chapter.id, title: '1.1 C语言简介', hours: 2, baseRevision: c1.data.revision });
  const section = c2.data.nodes[0].children[0];
  const media = await service.mediaImport({ courseId: course.id, fileName: '第1章 讲义.txt', base64: Buffer.from('hello').toString('base64') });
  const c3 = await service.updateNode({ courseId: course.id, nodeId: section.id,
    patch: { content: '正文', resources: [{ id: 'r-1', name: '讲义.txt', path: media.data.path, kind: 'file' }] }, baseRevision: c2.data.revision });
  await service.addTeachingClass({ courseId: course.id, name: '软件2601', baseRevision: c3.data.revision });

  const exported = await service.backupCourse({ courseId: course.id });
  assert.equal(exported.ok, true, exported.message);
  assert.equal(exported.data.format, 'course-package/v1');
  assert.equal(exported.data.version, 1);
  assert.deepEqual(exported.data.changes, { from: null, to: 1, added: 0, updated: 0, removed: 0 });

  const tmp = await fs.mkdtemp(path.join(os.tmpdir(), 'lw-pkg-unzip-'));
  await unzipTo(exported.data.path, tmp);
  const manifest = JSON.parse(await fs.readFile(path.join(tmp, 'manifest.json'), 'utf8'));
  assert.equal(manifest.format, 'course-package/v1');
  assert.equal(manifest.specVersion, 1);
  assert.equal(manifest.version, 1);
  assert.equal(manifest.course.id, course.id);
  assert.equal(manifest.counts.nodes, 2);
  assert.equal(manifest.counts.hours, 2);
  assert.equal(manifest.counts.attachments, 1);
  assert.equal(manifest.files.some((f) => f.path === 'manifest.json'), false);
  for (const file of manifest.files) {
    const bytes = await fs.readFile(path.join(tmp, file.path));
    assert.equal(bytes.length, file.bytes, file.path);
    assert.equal(sha256Hex(bytes), file.sha256, file.path);
  }
  const content = JSON.parse(await fs.readFile(path.join(tmp, 'course.json'), 'utf8'));
  assert.equal(content.schema, 'course-package/v1');
  assert.equal(content.nodes[0].children[0].content, '正文');
  assert.equal('teachingClasses' in content, false);
  assert.equal('homework' in content, false);
  assert.equal('revision' in content, false);
  assert.equal((await fs.readdir(path.join(tmp, 'attachments'))).length, 1);
  assert.ok((await fs.readFile(path.join(tmp, 'changelog.md'), 'utf8')).includes('首次导出'));
  assert.ok(await fs.stat(path.join(tmp, 'changes.json')));
});

test('re-export bumps version, diffs against the last snapshot and accumulates the changelog', async () => {
  const { service } = await freshService();
  const course = await seedCourse(service);
  const c1 = await service.addNode({ courseId: course.id, parentId: null, title: '第1章 旧名', baseRevision: course.revision });
  const first = await service.backupCourse({ courseId: course.id });
  assert.equal(first.data.version, 1);

  const c2 = await service.updateNode({ courseId: course.id, nodeId: c1.data.nodes[0].id,
    patch: { title: '第1章 新名', content: '新的正文' }, baseRevision: c1.data.revision });
  const c3 = await service.appendNode({ courseId: course.id, nodeId: c1.data.nodes[0].id, title: '第2章 新增', baseRevision: c2.data.revision });
  const second = await service.backupCourse({ courseId: course.id });
  assert.equal(second.data.version, 2);
  assert.deepEqual(second.data.changes, { from: 1, to: 2, added: 1, updated: 1, removed: 0 });

  const tmp = await fs.mkdtemp(path.join(os.tmpdir(), 'lw-pkg-unzip2-'));
  await unzipTo(second.data.path, tmp);
  const log = await fs.readFile(path.join(tmp, 'changelog.md'), 'utf8');
  assert.ok(log.includes('第 2 版'));
  assert.ok(log.includes('第 1 版'));
  assert.ok(log.includes('- 第1章 新名：改名 第1章 旧名→第1章 新名、正文'));
  assert.ok(!log.includes('排序调整'));
  const changes = JSON.parse(await fs.readFile(path.join(tmp, 'changes.json'), 'utf8'));
  assert.equal(changes.from, 1);
  assert.equal(changes.to, 2);
  assert.equal(changes.entries.some((e) => e.changes?.includes('排序调整')), false);

  const third = await service.backupCourse({ courseId: course.id });
  assert.deepEqual(third.data.changes, { from: 2, to: 3, added: 0, updated: 0, removed: 0 });
  const tmp3 = await fs.mkdtemp(path.join(os.tmpdir(), 'lw-pkg-unzip3-'));
  await unzipTo(third.data.path, tmp3);
  assert.ok((await fs.readFile(path.join(tmp3, 'changelog.md'), 'utf8')).includes('比上一版：无变化'));
});

test('package-state persists the snapshot and history per course', async () => {
  const { service, dataRoot } = await freshService();
  const course = await seedCourse(service);
  await service.backupCourse({ courseId: course.id });
  const state = JSON.parse(await fs.readFile(path.join(dataRoot, 'package-state', `${course.id}.json`), 'utf8'));
  assert.equal(state.version, 1);
  assert.ok(state.packageId.startsWith('pkg-'));
  assert.ok(Array.isArray(state.snapshot.nodes));
  assert.equal(state.history.length, 1);
});
