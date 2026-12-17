import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Store } from '../lib/store.js';
import { LessonService } from '../lib/service.js';

const bundleDir = fileURLToPath(new URL('..', import.meta.url));
const exists = (target) => fs.stat(target).then(() => true).catch(() => false);

async function fresh() {
  const dataRoot = await fs.mkdtemp(path.join(os.tmpdir(), 'lw-restore-'));
  const service = new LessonService({ store: new Store({ dataRoot }), bundleDir, dataRoot });
  await service.init();
  return { service, dataRoot };
}

async function seed(service) {
  const created = await service.createCourse({
    packId: 'undergrad-lecture',
    fields: { name: '共享课', term: '2026-2027' },
  });
  assert.equal(created.ok, true, created.message);
  return created.data;
}

test('whole-workbench restore keeps the resource library and shared-course files, and repoints every reference', async () => {
  const sender = await fresh();
  const course = await seed(sender.service);
  const added = await sender.service.addNode({
    courseId: course.id, parentId: null, title: '第1章', baseRevision: course.revision,
  });
  const file = await sender.service.mediaImport({
    courseId: course.id, fileName: '讲义.txt', base64: Buffer.from('hello').toString('base64'),
  });
  const linked = await sender.service.updateNode({
    courseId: course.id,
    nodeId: added.data.nodes[0].id,
    patch: {
      resources: [{ id: 'r1', name: '讲义.txt', path: file.data.path, kind: 'file' }],
      media: [{ id: 'v1', name: '讲义.txt', path: file.data.path, kind: 'file' }],
    },
    baseRevision: added.data.revision,
  });
  const documented = await sender.service.setArtifactFile({
    courseId: course.id, kind: 'plan', path: file.data.path, baseRevision: linked.data.revision,
  });

  await fs.mkdir(path.join(sender.dataRoot, 'media', 'shared'), { recursive: true });
  await fs.writeFile(path.join(sender.dataRoot, 'media', 'shared', '公共资料.txt'), 'shared');
  await fs.mkdir(path.join(sender.dataRoot, 'imported'), { recursive: true });
  await fs.writeFile(path.join(sender.dataRoot, 'imported', 'imp-demo.json'), '{"id":"imp-demo","nodes":[]}');
  await fs.mkdir(path.join(sender.dataRoot, 'imported-media', 'imp-demo'), { recursive: true });
  await fs.writeFile(path.join(sender.dataRoot, 'imported-media', 'imp-demo', 'x.txt'), 'attachment');

  const backup = await sender.service.backup({ includeMedia: true });
  assert.equal(backup.ok, true, backup.message);

  const receiver = await fresh();
  await receiver.service.store.writeCourse({ ...course, fields: { name: '本地旧课' } }, {});
  const restored = await receiver.service.restoreBackup({ archivePath: backup.data.path, mode: 'copy' });
  assert.equal(restored.ok, true, restored.message);

  const copy = (await receiver.service.listCourses()).data.find((item) => item.id !== course.id);
  assert.ok(copy, 'the backup lands as a new course when ids clash');
  const got = (await receiver.service.getCourse({ courseId: copy.id })).data.course;
  const paths = [
    got.nodes[0].resources[0].path,
    got.nodes[0].media[0].path,
    got.artifacts.find((item) => item.file)?.file?.path,
  ];
  for (const target of paths) {
    assert.ok(target?.includes(copy.id), `reference should point at the restored course: ${target}`);
    assert.equal(await exists(target), true, `restored file should exist: ${target}`);
  }
  assert.ok(documented.ok);

  assert.equal(await exists(path.join(receiver.dataRoot, 'media', 'shared', '公共资料.txt')), true);
  assert.equal(await exists(path.join(receiver.dataRoot, 'imported', 'imp-demo.json')), true);
  assert.equal(await exists(path.join(receiver.dataRoot, 'imported-media', 'imp-demo', 'x.txt')), true);
});

test('backup and restore work with no Python interpreter installed', async () => {
  const savedPython = process.env.DSH_PYTHON;
  const savedPath = process.env.PATH;
  process.env.DSH_PYTHON = path.join(os.tmpdir(), '__missing_python__');
  process.env.PATH = '';
  try {
    const { service } = await fresh();
    const course = await seed(service);
    const backup = await service.backup({ includeMedia: true });
    assert.equal(backup.ok, true, backup.message);
    const restored = await service.restoreBackup({ archivePath: backup.data.path, mode: 'copy' });
    assert.equal(restored.ok, true, restored.message);
    assert.equal((await service.listCourses()).data.length, 2);
    assert.ok(course.id);
  } finally {
    if (savedPython === undefined) delete process.env.DSH_PYTHON;
    else process.env.DSH_PYTHON = savedPython;
    process.env.PATH = savedPath;
  }
});
