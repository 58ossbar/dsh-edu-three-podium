import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Store } from '../lib/store.js';
import { LessonService } from '../lib/service.js';
import { runLessonAction } from '../lib/actions.js';

const bundleDir = fileURLToPath(new URL('..', import.meta.url));

async function freshService() {
  const dataRoot = await fs.mkdtemp(path.join(os.tmpdir(), 'lw-bkdir-'));
  const syncDir = await fs.mkdtemp(path.join(os.tmpdir(), 'lw-cloud-sync-'));
  const service = new LessonService({ store: new Store({ dataRoot }), bundleDir, dataRoot });
  await service.init();
  return { service, dataRoot, syncDir };
}

async function seedCourse(service) {
  const { data: course } = await service.createCourse({
    packId: 'undergrad-lecture', fields: { name: 'C语言程序设计', term: '2026-2027第一学期' },
  });
  return course;
}

test('backupdir defaults to dataRoot/backups and is reachable through the shared action dispatcher', async () => {
  const { service, dataRoot } = await freshService();
  const get = await runLessonAction(service, 'backupdir', { op: 'get' });
  assert.equal(get.ok, true, get.message);
  assert.equal(get.data.dir, path.join(dataRoot, 'backups'));
  assert.equal(get.data.defaultDir, path.join(dataRoot, 'backups'));
  assert.equal(get.data.keep, 10);
  assert.equal(get.data.count, 0);
  assert.equal(get.data.insideRoot, true);

  const list = await runLessonAction(service, 'backupdir', { op: 'list' });
  assert.equal(list.ok, true);
  assert.deepEqual(list.data.files, []);

  const quick = await runLessonAction(service, 'backupdir', { op: 'quick', password: '密码' });
  assert.equal(quick.ok, true, quick.message);
  assert.equal(quick.data.encrypted, true);
  assert.ok(quick.data.path.endsWith('.dshbak'));
  assert.equal(path.dirname(quick.data.path), path.join(dataRoot, 'backups'));
  assert.deepEqual(quick.data.pruned, []);

  // Legacy backup() must keep writing to dataRoot/backups unchanged.
  const legacy = await service.backup({ includeMedia: false, password: '密码' });
  assert.equal(legacy.ok, true, legacy.message);
  assert.equal(path.dirname(legacy.data.path), path.join(dataRoot, 'backups'));
});

test('backupdir points at a cloud-drive sync folder, writes sealed backups, restores them, and limits reveal', async () => {
  const { service, dataRoot, syncDir } = await freshService();
  const course = await seedCourse(service);

  const set = await service.backupDirectory({ op: 'set', dir: syncDir, keep: 3 });
  assert.equal(set.ok, true, set.message);
  assert.equal(set.data.dir, path.resolve(syncDir));
  assert.equal(set.data.keep, 3);
  assert.equal(set.data.insideRoot, false);
  assert.equal(JSON.parse(await fs.readFile(path.join(dataRoot, 'backup-config.json'), 'utf8')).dir, path.resolve(syncDir));

  const missingPwd = await service.backupDirectory({ op: 'quick' });
  assert.equal(missingPwd.ok, false);
  assert.equal(missingPwd.code, 'password-required');

  const quick = await service.backupDirectory({ op: 'quick', password: '云盘密码', includeMedia: true });
  assert.equal(quick.ok, true, quick.message);
  assert.equal(quick.data.dir, path.resolve(syncDir));
  assert.equal(quick.data.encrypted, true);
  assert.ok(path.basename(quick.data.path).startsWith('三尺讲台'));

  const raw = await fs.readFile(quick.data.path);
  assert.equal(raw.subarray(0, 7).toString('ascii'), 'DSENC01', 'sealed .dshbak header, not plain zip');

  const list = await service.backupDirectory({ op: 'list' });
  assert.equal(list.ok, true);
  assert.equal(list.data.files.length, 1);
  assert.equal(list.data.files[0].encrypted, true);
  assert.equal(list.data.files[0].path, quick.data.path);

  const target = await freshService();
  const wrong = await target.service.restoreBackup({ archivePath: quick.data.path, mode: 'copy', password: '错的' });
  assert.equal(wrong.ok, false);
  assert.equal(wrong.code, 'password-wrong');
  const restored = await target.service.restoreBackup({ archivePath: quick.data.path, mode: 'copy', password: '云盘密码' });
  assert.equal(restored.ok, true, restored.message);
  assert.ok(restored.data.courses >= 1);
  assert.ok(course.id);

  const revealReject = await service.reveal({ path: path.dirname(syncDir), mode: 'file' });
  assert.equal(revealReject.ok, false, 'configured dir does not widen reveal to its parent');
  const revealRejectSibling = await service.reveal({
    path: path.join(path.dirname(syncDir), `${path.basename(syncDir)}-other`),
    mode: 'file',
  });
  assert.equal(revealRejectSibling.ok, false);
});

test('backupdir prunes only its own generated backups beyond keep, keeping unrelated files', async () => {
  const { service, syncDir } = await freshService();
  const set = await service.backupDirectory({ op: 'set', dir: syncDir, keep: 2 });
  assert.equal(set.ok, true, set.message);
  const unrelated = path.join(syncDir, '我的教学笔记.docx');
  await fs.writeFile(unrelated, 'keep me');

  const created = [];
  for (let i = 0; i < 3; i += 1) {
    const result = await service.backupDirectory({ op: 'quick', password: '密码', includeMedia: false });
    assert.equal(result.ok, true, result.message);
    created.push(result.data.path);
    const future = new Date(Date.now() + i * 60000);
    await fs.utimes(result.data.path, future, future);
  }

  const list = await service.backupDirectory({ op: 'list' });
  assert.equal(list.ok, true);
  assert.equal(list.data.files.length, 2, 'only keep=2 generated backups remain');
  assert.ok(list.data.files[0].mtime >= list.data.files[1].mtime, 'newest first');
  assert.equal(await fs.readFile(unrelated, 'utf8'), 'keep me');
  assert.equal(await fs.stat(created[0]).then(() => true).catch(() => false), false, 'oldest generated backup pruned');
  assert.equal(await fs.stat(created[2]).then(() => true).catch(() => false), true, 'newest kept');
});

test('restorebackup accepts an archivePath from the backup directory', async () => {
  const { service, syncDir } = await freshService();
  await seedCourse(service);
  await service.backupDirectory({ op: 'set', dir: syncDir, keep: 5 });
  const built = await service.backupDirectory({ op: 'quick', password: '手机密码', includeMedia: false });
  assert.equal(built.ok, true, built.message);

  const target = await freshService();
  const restored = await target.service.restoreBackup({ archivePath: built.data.path, mode: 'copy', password: '手机密码' });
  assert.equal(restored.ok, true, restored.message);
  assert.equal(await fs.readFile(path.join(syncDir, path.basename(built.data.path))).then((b) => b.length > 0), true);
});
