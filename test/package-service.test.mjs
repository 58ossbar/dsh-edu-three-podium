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
import { sealBytes, unsealBytes } from '../lib/archive.js';

const PKG_PWD = '包密码';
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
async function unzipSealedTo(archive, dest, password = PKG_PWD) {
  const zipPath = path.join(os.tmpdir(), `lw-sealed-${Date.now()}-${Math.random().toString(36).slice(2, 6)}.zip`);
  await fs.writeFile(zipPath, unsealBytes(await fs.readFile(archive), password));
  try {
    return await unzipTo(zipPath, dest);
  } finally {
    await fs.rm(zipPath, { force: true });
  }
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

  const exported = await service.backupCourse({ courseId: course.id, password: PKG_PWD });
  assert.equal(exported.ok, true, exported.message);
  assert.equal(exported.data.format, 'course-package/v1');
  assert.equal(exported.data.version, 1);
  assert.deepEqual(exported.data.changes, { from: null, to: 1, added: 0, updated: 0, removed: 0 });

  const tmp = await fs.mkdtemp(path.join(os.tmpdir(), 'lw-pkg-unzip-'));
  await unzipSealedTo(exported.data.path, tmp);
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
  const first = await service.backupCourse({ courseId: course.id, password: PKG_PWD });
  assert.equal(first.data.version, 1);

  const c2 = await service.updateNode({ courseId: course.id, nodeId: c1.data.nodes[0].id,
    patch: { title: '第1章 新名', content: '新的正文' }, baseRevision: c1.data.revision });
  const c3 = await service.appendNode({ courseId: course.id, nodeId: c1.data.nodes[0].id, title: '第2章 新增', baseRevision: c2.data.revision });
  const second = await service.backupCourse({ courseId: course.id, password: PKG_PWD });
  assert.equal(second.data.version, 2);
  assert.deepEqual(second.data.changes, { from: 1, to: 2, added: 1, updated: 1, removed: 0 });

  const tmp = await fs.mkdtemp(path.join(os.tmpdir(), 'lw-pkg-unzip2-'));
  await unzipSealedTo(second.data.path, tmp);
  const log = await fs.readFile(path.join(tmp, 'changelog.md'), 'utf8');
  assert.ok(log.includes('第 2 版'));
  assert.ok(log.includes('第 1 版'));
  assert.ok(log.includes('- 第1章 新名：改名 第1章 旧名→第1章 新名、正文'));
  assert.ok(!log.includes('排序调整'));
  const changes = JSON.parse(await fs.readFile(path.join(tmp, 'changes.json'), 'utf8'));
  assert.equal(changes.from, 1);
  assert.equal(changes.to, 2);
  assert.equal(changes.entries.some((e) => e.changes?.includes('排序调整')), false);

  const third = await service.backupCourse({ courseId: course.id, password: PKG_PWD });
  assert.deepEqual(third.data.changes, { from: 2, to: 3, added: 0, updated: 0, removed: 0 });
  const tmp3 = await fs.mkdtemp(path.join(os.tmpdir(), 'lw-pkg-unzip3-'));
  await unzipSealedTo(third.data.path, tmp3);
  assert.ok((await fs.readFile(path.join(tmp3, 'changelog.md'), 'utf8')).includes('比上一版：无变化'));
});

test('package-state persists the snapshot and history per course', async () => {
  const { service, dataRoot } = await freshService();
  const course = await seedCourse(service);
  await service.backupCourse({ courseId: course.id, password: PKG_PWD });
  const state = JSON.parse(await fs.readFile(path.join(dataRoot, 'package-state', `${course.id}.json`), 'utf8'));
  assert.equal(state.version, 1);
  assert.ok(state.packageId.startsWith('pkg-'));
  assert.ok(Array.isArray(state.snapshot.nodes));
  assert.equal(state.history.length, 1);
});

test('importedImport validates a v1 package, keeps packageMeta, repoints attachments, and adopt clears teaching records', async () => {
  const { service: sender } = await freshService();
  const course = await seedCourse(sender);
  const c1 = await sender.addNode({ courseId: course.id, parentId: null, title: '第1章', baseRevision: course.revision });
  const c2 = await sender.addNode({ courseId: course.id, parentId: c1.data.nodes[0].id, title: '1.1', hours: 1, baseRevision: c1.data.revision });
  const section = c2.data.nodes[0].children[0];
  const media = await sender.mediaImport({ courseId: course.id, fileName: '第1章 讲义 资料.txt', base64: Buffer.from('hello').toString('base64') });
  const c3 = await sender.updateNode({ courseId: course.id, nodeId: section.id,
    patch: { resources: [{ id: 'r1', name: '讲义', path: media.data.path, kind: 'file' }] }, baseRevision: c2.data.revision });
  await sender.addTeachingClass({ courseId: course.id, name: '软件2601', baseRevision: c3.data.revision });
  const exported = await sender.backupCourse({ courseId: course.id, password: PKG_PWD });

  const { service: learner } = await freshService();
  const imported = await learner.importedImport({ archivePath: exported.data.path, password: PKG_PWD });
  assert.equal(imported.ok, true, imported.message);
  assert.equal(imported.data.imported, 1);
  assert.equal(imported.data.packages[0].version, 1);
  const list = await learner.importedList();
  const item = list.data.items[0];
  assert.equal(item.version, 1);
  assert.equal(item.changes.added >= 0, true);
  const got = await learner.importedGet({ importedId: item.id });
  const record = got.data.course;
  assert.equal(record.packageMeta.version, 1);
  assert.deepEqual(record.teachingClasses, []);
  const resPath = record.nodes[0].children[0].resources[0].path;
  assert.ok(resPath.includes('imported-media'));
  assert.ok((await fs.stat(resPath)).size > 0);
  const adopted = await learner.importedAdopt({ importedId: item.id });
  assert.equal(adopted.ok, true, adopted.message);
  const after = await learner.getCourse({ courseId: adopted.data.courseId });
  assert.deepEqual(after.data.course.teachingClasses, []);
  assert.deepEqual(after.data.course.homework, []);
  assert.deepEqual(after.data.course.exams, []);
  assert.equal(after.data.course.origin.packageVersion, 1);
  assert.equal('packageMeta' in after.data.course, false);
});

test('adopting the same package for the same term twice is idempotent', async () => {
  const { service: sender } = await freshService();
  const course = await seedCourse(sender);
  const exported = await sender.backupCourse({ courseId: course.id, password: PKG_PWD });

  const { service: learner } = await freshService();
  await learner.importedImport({ archivePath: exported.data.path, password: PKG_PWD });
  const item = (await learner.importedList()).data.items[0];

  const first = await learner.importedAdopt({ importedId: item.id });
  assert.equal(first.ok, true, first.message);
  assert.equal(first.data.alreadyAdopted, undefined);
  assert.equal((await learner.listCourses()).data.length, 1);

  const second = await learner.importedAdopt({ importedId: item.id });
  assert.equal(second.ok, true, second.message);
  assert.equal(second.data.alreadyAdopted, true);
  assert.equal(second.data.courseId, first.data.courseId, 'returns the original course, not a new one');
  assert.equal((await learner.listCourses()).data.length, 1, 'no duplicate course created');
});

test('tampered or escaping manifests are refused without changing imported/', async () => {
  const { service: sender } = await freshService();
  const course = await seedCourse(sender);
  const exported = await sender.backupCourse({ courseId: course.id, password: PKG_PWD });
  const tmp = await fs.mkdtemp(path.join(os.tmpdir(), 'lw-pkg-tamper-'));
  await unzipSealedTo(exported.data.path, tmp);
  await fs.appendFile(path.join(tmp, 'course.json'), ' ');
  const tampered = await zipFrom(tmp, path.join(os.tmpdir(), `lw-tampered-${Date.now()}.zip`));
  const { service: learner } = await freshService();
  const before = await learner.importedList();
  const bad = await learner.importedImport({ archivePath: tampered });
  assert.equal(bad.ok, false);
  assert.equal(bad.code, 'package-corrupt');
  assert.match(bad.message, /course\.json/);
  assert.equal((await learner.importedList()).data.items.length, before.data.items.length);

  const tmp2 = await fs.mkdtemp(path.join(os.tmpdir(), 'lw-pkg-escape-'));
  await unzipSealedTo(exported.data.path, tmp2);
  await fs.writeFile(path.join(os.tmpdir(), 'escape-ok.txt'), 'x');
  const manifest = JSON.parse(await fs.readFile(path.join(tmp2, 'manifest.json'), 'utf8'));
  manifest.files.push({ path: '../escape-ok.txt', bytes: 1, sha256: sha256Hex('x') });
  await fs.writeFile(path.join(tmp2, 'manifest.json'), JSON.stringify(manifest, null, 2));
  const escapeZip = await zipFrom(tmp2, path.join(os.tmpdir(), `lw-escape-${Date.now()}.zip`));
  const escape = await learner.importedImport({ archivePath: escapeZip });
  assert.equal(escape.ok, false);
  assert.equal(escape.code, 'package-corrupt');
});

test('the legacy backup layout still imports and adopt clears the sender teaching classes', async () => {
  const { service: sender } = await freshService();
  const course = await seedCourse(sender);
  const added = await sender.addTeachingClass({ courseId: course.id, name: '软件2601', baseRevision: course.revision });
  const backup = await sender.backup({ includeMedia: true });
  const { service: learner } = await freshService();
  const imported = await learner.importedImport({ archivePath: backup.data.path });
  assert.equal(imported.ok, true, imported.message);
  assert.equal(imported.data.imported, 1);
  const list = await learner.importedList();
  const adopted = await learner.importedAdopt({ importedId: list.data.items[0].id });
  assert.equal(adopted.ok, true);
  const after = await learner.getCourse({ courseId: adopted.data.courseId });
  assert.deepEqual(after.data.course.teachingClasses, []);
});

test('restoreBackup accepts a v1 package in copy mode; assets mode is refused', async () => {
  const { service: sender } = await freshService();
  const course = await seedCourse(sender);
  const exported = await sender.backupCourse({ courseId: course.id, password: PKG_PWD });
  const { service: target, dataRoot: targetRoot } = await freshService();
  const restored = await target.restoreBackup({ archivePath: exported.data.path, mode: 'copy', password: PKG_PWD });
  assert.equal(restored.ok, true, restored.message);
  assert.equal(restored.data.courses, 1);
  const listed = await target.listCourses();
  assert.equal(listed.data.length, 1);
  assert.equal(listed.data[0].name, 'C语言程序设计');
  const assets = await target.restoreBackup({ archivePath: exported.data.path, mode: 'assets', password: PKG_PWD });
  assert.equal(assets.ok, false);
  const again = await target.restoreBackup({ archivePath: exported.data.path, mode: 'copy', password: PKG_PWD });
  assert.equal(again.ok, true);
  assert.equal((await target.listCourses()).data.length, 2);
});

test('v1 manifest must name a version, a course id and list course.json', async () => {
  const { service: sender } = await freshService();
  const course = await seedCourse(sender);
  const exported = await sender.backupCourse({ courseId: course.id, password: PKG_PWD });
  const tmp = await fs.mkdtemp(path.join(os.tmpdir(), 'lw-pkg-manifest-'));
  await unzipSealedTo(exported.data.path, tmp);
  const manifestPath = path.join(tmp, 'manifest.json');
  const good = JSON.parse(await fs.readFile(manifestPath, 'utf8'));
  const cases = [
    { ...good, version: undefined },
    { ...good, course: { ...good.course, id: '' } },
    { ...good, files: good.files.filter((f) => f.path !== 'course.json') },
  ];
  for (const bad of cases) {
    await fs.writeFile(manifestPath, JSON.stringify(bad, null, 2));
    const zip = await zipFrom(tmp, path.join(os.tmpdir(), `lw-bad-manifest-${Date.now()}-${Math.random().toString(36).slice(2, 5)}.zip`));
    const { service: learner } = await freshService();
    const result = await learner.importedImport({ archivePath: zip });
    assert.equal(result.ok, false);
    assert.equal(result.code, 'package-corrupt');
  }
});

test('only attachments listed in manifest are copied on import', async () => {
  const { service: sender } = await freshService();
  const course = await seedCourse(sender);
  const exported = await sender.backupCourse({ courseId: course.id, password: PKG_PWD });
  const tmp = await fs.mkdtemp(path.join(os.tmpdir(), 'lw-pkg-extra-'));
  await unzipSealedTo(exported.data.path, tmp);
  await fs.mkdir(path.join(tmp, 'attachments'), { recursive: true });
  await fs.writeFile(path.join(tmp, 'attachments', 'extra.txt'), 'sneaky');
  const zip = await zipFrom(tmp, path.join(os.tmpdir(), `lw-extra-${Date.now()}.zip`));
  const { service: learner } = await freshService();
  const result = await learner.importedImport({ archivePath: zip });
  assert.equal(result.ok, true, result.message);
  const list = await learner.importedList();
  const assets = await learner.importedAssets({ importedId: list.data.items[0].id });
  assert.equal(assets.data.some((item) => item.name === 'extra.txt'), false);
});

test('restoreBackup replace keeps a pre-import snapshot and takes the new content', async () => {
  const { service: sender } = await freshService();
  const course = await seedCourse(sender);
  const exported = await sender.backupCourse({ courseId: course.id, password: PKG_PWD });
  const { service: target } = await freshService();
  const first = await target.restoreBackup({ archivePath: exported.data.path, mode: 'copy', password: PKG_PWD });
  assert.equal(first.ok, true, first.message);
  const loaded = await sender.getCourse({ courseId: course.id });
  await sender.updateCourse({ courseId: course.id, patch: { fields: { name: '第2版课程' } }, baseRevision: loaded.data.course.revision });
  const second = await sender.backupCourse({ courseId: course.id, password: PKG_PWD });
  const replaced = await target.restoreBackup({ archivePath: second.data.path, mode: 'replace', password: PKG_PWD });
  assert.equal(replaced.ok, true, replaced.message);
  assert.equal(replaced.data.imported[0].replaced, true);
  const list = await target.listCourses();
  assert.equal(list.data.length, 1);
  assert.equal(list.data[0].name, '第2版课程');
  const versions = await target.versions({ courseId: course.id });
  assert.ok(versions.data.versions.some((item) => item.kind === 'pre-import'));
});

test('imported and adopted packages repoint course-document files to their own media folders', async () => {
  const { service: sender } = await freshService();
  const course = await seedCourse(sender);
  const media = await sender.mediaImport({ courseId: course.id, fileName: '教学实施方案.docx', base64: Buffer.from('doc').toString('base64') });
  await sender.setArtifactFile({ courseId: course.id, kind: 'plan', path: media.data.path, baseRevision: course.revision });
  const exported = await sender.backupCourse({ courseId: course.id, password: PKG_PWD });

  const { service: learner } = await freshService();
  const imported = await learner.importedImport({ archivePath: exported.data.path, password: PKG_PWD });
  assert.equal(imported.ok, true, imported.message);
  const item = (await learner.importedList()).data.items[0];
  const importedCourse = (await learner.importedGet({ importedId: item.id })).data.course;
  const importedPlan = importedCourse.artifacts.find((a) => a.kind === 'plan' && !a.anchorNodeId);
  assert.ok(importedPlan.file.path.includes('imported-media'));
  assert.ok((await fs.stat(importedPlan.file.path)).size > 0);

  const adopted = await learner.importedAdopt({ importedId: item.id });
  const adoptedCourse = (await learner.getCourse({ courseId: adopted.data.courseId })).data.course;
  const adoptedPlan = adoptedCourse.artifacts.find((a) => a.kind === 'plan' && !a.anchorNodeId);
  assert.ok(adoptedPlan.file.path.includes(path.join('media', adopted.data.courseId)));
  assert.ok((await fs.stat(adoptedPlan.file.path)).size > 0);
});

test('restoreBackup of a legacy backup repoints course-document files to the restored course media', async () => {
  const { service: sender } = await freshService();
  const course = await seedCourse(sender);
  const media = await sender.mediaImport({ courseId: course.id, fileName: '教学实施方案.docx', base64: Buffer.from('doc').toString('base64') });
  await sender.setArtifactFile({ courseId: course.id, kind: 'plan', path: media.data.path, baseRevision: course.revision });
  const backup = await sender.backup({ includeMedia: true });

  const { service: target } = await freshService();
  const restored = await target.restoreBackup({ archivePath: backup.data.path, mode: 'copy' });
  assert.equal(restored.ok, true, restored.message);
  const listed = (await target.listCourses()).data;
  assert.equal(listed.length, 1);
  const restoredCourse = (await target.getCourse({ courseId: listed[0].id })).data.course;
  const plan = restoredCourse.artifacts.find((a) => a.kind === 'plan' && !a.anchorNodeId);
  assert.ok(plan.file.path.includes(path.join('media', restoredCourse.id)), 'points at the restored course media folder');
  assert.ok((await fs.stat(plan.file.path)).size > 0);
});

test('encrypted backup is sealed and cannot be opened without the password', async () => {
  const { service: sender } = await freshService();
  await seedCourse(sender);
  const backup = await sender.backup({ includeMedia: false, password: '正确密码', withBytes: true });
  assert.equal(backup.ok, true, backup.message);
  assert.equal(backup.data.encrypted, true);
  assert.ok(path.basename(backup.data.path).endsWith('.dshbak'));
  assert.ok(backup.data.fileName?.endsWith('.dshbak'));
  const raw = await fs.readFile(backup.data.path);
  assert.equal(raw.subarray(0, 7).toString('ascii'), 'DSENC01', 'sealed container magic present');

  const { service: target } = await freshService();
  const noPassword = await target.restoreBackup({ archivePath: backup.data.path, mode: 'copy' });
  assert.equal(noPassword.ok, false);
  assert.equal(noPassword.code, 'password-required');
  const wrong = await target.restoreBackup({ archivePath: backup.data.path, mode: 'copy', password: '错的' });
  assert.equal(wrong.ok, false);
  assert.equal(wrong.code, 'password-wrong');
  const right = await target.restoreBackup({ archivePath: backup.data.path, mode: 'copy', password: '正确密码' });
  assert.equal(right.ok, true, right.message);
  assert.equal(right.data.courses, 1);
  assert.equal((await target.listCourses()).data.length, 1);
});

test('numeric password restores across full-width and whitespace variants', async () => {
  const { service: sender } = await freshService();
  await seedCourse(sender);
  // An IME can turn "123456" into visually identical full-width "１２３４５６".
  const backup = await sender.backup({ includeMedia: false, password: '１２３４５６', withBytes: true });
  assert.equal(backup.ok, true, backup.message);

  for (const password of ['123456', '１２３４５６', ' 123456 ']) {
    const { service: target } = await freshService();
    const restored = await target.restoreBackup({
      fileName: backup.data.fileName,
      archiveBase64: backup.data.base64,
      mode: 'copy',
      password,
    });
    assert.equal(restored.ok, true, `${JSON.stringify(password)} should open the backup: ${restored.message}`);
    assert.equal(restored.data.courses, 1);
  }
});

test('backupCourse requires a password and seals the package; encrypted packages need the right password', async () => {
  const { service: sender } = await freshService();
  const course = await seedCourse(sender);
  const missing = await sender.backupCourse({ courseId: course.id });
  assert.equal(missing.ok, false);
  assert.equal(missing.code, 'password-required');

  const blank = await sender.backupCourse({ courseId: course.id, password: '   ' });
  assert.equal(blank.ok, false);
  assert.equal(blank.code, 'password-required');

  const exported = await sender.backupCourse({ courseId: course.id, password: PKG_PWD, withBytes: true });
  assert.equal(exported.ok, true, exported.message);
  assert.equal(exported.data.encrypted, true);
  assert.ok(path.basename(exported.data.path).endsWith('.dshbak'));
  assert.ok(exported.data.fileName?.endsWith('.dshbak'));
  assert.ok(exported.data.base64);
  const sealed = await fs.readFile(exported.data.path);
  assert.equal(sealed.subarray(0, 7).toString('ascii'), 'DSENC01');
  const sealB64 = sealed.toString('base64');

  const noPassword = await (await freshService()).service.importedImport({ fileName: 'package.dshbak', archiveBase64: sealB64 });
  assert.equal(noPassword.ok, false);
  assert.equal(noPassword.code, 'password-required');

  const wrong = await (await freshService()).service.importedImport({ fileName: 'package.dshbak', archiveBase64: sealB64, password: '错的' });
  assert.equal(wrong.ok, false);
  assert.equal(wrong.code, 'password-wrong');

  const right = await (await freshService()).service.importedImport({ fileName: 'package.dshbak', archiveBase64: sealB64, password: PKG_PWD });
  assert.equal(right.ok, true, right.message);
  assert.equal(right.data.imported, 1);

  // Older plain course packages still import without a password.
  const plainZip = unsealBytes(sealed, PKG_PWD);

  // A plain course package imports directly, with no password.
  {
    const { service: target } = await freshService();
    const imported = await target.importedImport({
      fileName: 'package.zip', archiveBase64: plainZip.toString('base64'),
    });
    assert.equal(imported.ok, true, imported.message);
    assert.equal(imported.data.imported, 1);
    assert.equal((await target.importedList()).data.items.length, 1);
  }
});

test('studentEdition export strips answer keys, keeps its own version chain, and imports cleanly', async () => {
  const { service: sender } = await freshService();
  const course = await seedCourse(sender);
  const created = await sender.upsertAssignment({ courseId: course.id, patch: {
    title: '第1章作业',
    questions: [
      { id: 'q1', kind: 'choice', stem: '选择', options: ['A', 'B'], score: 5, answer: 'A', explain: '选A的理由', knowledge: '知识点', points: ['给分'] },
      { id: 'q2', kind: 'group', stem: '综合', children: [
        { id: 'q2-1', kind: 'short', stem: '简答', answer: '参考答案', points: ['要点'], explain: '解析' },
      ] },
    ],
  }, baseRevision: course.revision });
  assert.equal(created.ok, true, created.message);

  // Teacher package still contains every answer key.
  const teacherPkg = await sender.backupCourse({ courseId: course.id, password: PKG_PWD });
  assert.equal(teacherPkg.ok, true, teacherPkg.message);
  assert.equal(teacherPkg.data.studentEdition, false);
  assert.equal(teacherPkg.data.version, 1);

  // Student package strips them and uses an independent version chain.
  const studentPkg = await sender.backupCourse({ courseId: course.id, password: PKG_PWD, studentEdition: true });
  assert.equal(studentPkg.ok, true, studentPkg.message);
  assert.equal(studentPkg.data.studentEdition, true);
  assert.equal(studentPkg.data.version, 1);
  assert.match(path.basename(studentPkg.data.path), /学生版/);

  const tmp = await fs.mkdtemp(path.join(os.tmpdir(), 'lw-pkg-stu-'));
  await unzipSealedTo(studentPkg.data.path, tmp);
  const manifest = JSON.parse(await fs.readFile(path.join(tmp, 'manifest.json'), 'utf8'));
  assert.equal(manifest.audience, 'student');
  const content = JSON.parse(await fs.readFile(path.join(tmp, 'course.json'), 'utf8'));
  assert.equal(content.studentEdition, true);
  const [q1, q2] = content.assignmentLibrary[0].questions;
  assert.equal(q1.stem, '选择');
  assert.equal('answer' in q1, false);
  assert.equal('explain' in q1, false);
  assert.equal('points' in q1, false);
  assert.equal('knowledge' in q1, false);
  assert.equal('answer' in q2.children[0], false);
  assert.equal('explain' in q2.children[0], false);
  const raw = await fs.readFile(path.join(tmp, 'course.json'), 'utf8');
  assert.equal(raw.includes('参考答案'), false);
  assert.equal(raw.includes('选A的理由'), false);

  // The teacher package still has the answers, and both version chains stay independent.
  const tmpTeacher = await fs.mkdtemp(path.join(os.tmpdir(), 'lw-pkg-tea-'));
  await unzipSealedTo(teacherPkg.data.path, tmpTeacher);
  const teacherContent = JSON.parse(await fs.readFile(path.join(tmpTeacher, 'course.json'), 'utf8'));
  assert.equal(teacherContent.assignmentLibrary[0].questions[0].answer, 'A');
  assert.equal('studentEdition' in teacherContent, false);
  const teacherAgain = await sender.backupCourse({ courseId: course.id, password: PKG_PWD });
  assert.equal(teacherAgain.data.version, 2);
  const studentAgain = await sender.backupCourse({ courseId: course.id, password: PKG_PWD, studentEdition: true });
  assert.equal(studentAgain.data.version, 2);

  // Importing and adopting the student package yields a course with no answer keys.
  const { service: learner } = await freshService();
  const sealB64 = (await fs.readFile(studentPkg.data.path)).toString('base64');
  const imported = await learner.importedImport({ fileName: 'student.dshbak', archiveBase64: sealB64, password: PKG_PWD });
  assert.equal(imported.ok, true, imported.message);
  const item = (await learner.importedList()).data.items[0];
  const adopted = await learner.importedAdopt({ importedId: item.id });
  assert.equal(adopted.ok, true, adopted.message);
  const adoptedCourse = (await learner.getCourse({ courseId: adopted.data.courseId })).data.course;
  assert.equal(adoptedCourse.studentEdition, true);
  assert.equal('answer' in adoptedCourse.assignmentLibrary[0].questions[0], false);
});

test('restoreBackup replace overwrites a same-name course even with a different id', async () => {
  const { service: sender } = await freshService();
  await seedCourse(sender); // name: C语言程序设计
  const backup = await sender.backup({ includeMedia: false });

  const { service: target } = await freshService();
  // Target already has a course with the same name but a different id.
  const local = await target.createCourse({ packId: 'undergrad-lecture', fields: { name: 'C语言程序设计', term: '本地学期' } });
  const localId = local.data.id;

  const replaced = await target.restoreBackup({ archivePath: backup.data.path, mode: 'replace' });
  assert.equal(replaced.ok, true, replaced.message);
  assert.equal(replaced.data.imported[0].replaced, true);
  const list = (await target.listCourses()).data;
  assert.equal(list.length, 1, 'same-name course replaced, not duplicated');
  assert.equal(list[0].id, localId, 'kept the existing local course id');
});
