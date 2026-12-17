import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { fileURLToPath } from 'node:url';
import { packArchive, unpackArchive } from '../lib/archive.js';

const execFileAsync = promisify(execFile);
const bundleDir = fileURLToPath(new URL('..', import.meta.url));

async function stage() {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'lw-archive-'));
  await fs.mkdir(path.join(root, 'courses'), { recursive: true });
  await fs.mkdir(path.join(root, 'media', 'c-1'), { recursive: true });
  await fs.mkdir(path.join(root, 'backups'), { recursive: true });
  await fs.writeFile(path.join(root, 'index.json'), '{}');
  await fs.writeFile(path.join(root, 'courses', 'c-1.json'), '{"id":"c-1"}');
  await fs.writeFile(path.join(root, 'media', 'c-1', '讲义 2026.txt'), 'hello 资料库');
  await fs.writeFile(path.join(root, 'backups', 'old.zip'), 'skip me');
  return root;
}

test('packArchive/unpackArchive round-trip including Chinese paths and skip flags', async () => {
  const source = await stage();
  const zip = path.join(os.tmpdir(), `lw-archive-${Date.now()}.zip`);
  const packed = await packArchive(source, zip);
  assert.equal(packed.ok, true);
  assert.equal(packed.files, 4, 'manifest + index + course + media, backups skipped');

  const dest = await fs.mkdtemp(path.join(os.tmpdir(), 'lw-archive-out-'));
  const unpacked = await unpackArchive(zip, dest);
  assert.equal(unpacked.files, packed.files);
  assert.equal(await fs.readFile(path.join(dest, 'courses', 'c-1.json'), 'utf8'), '{"id":"c-1"}');
  assert.equal(await fs.readFile(path.join(dest, 'media', 'c-1', '讲义 2026.txt'), 'utf8'), 'hello 资料库');
  assert.equal(await fs.stat(path.join(dest, 'backups')).then(() => true).catch(() => false), false);
  const manifest = JSON.parse(await fs.readFile(path.join(dest, 'manifest.json'), 'utf8'));
  assert.equal(manifest.includeMedia, true);
});

test('packArchive honours --skip-media without dropping the manifest', async () => {
  const source = await stage();
  const zip = path.join(os.tmpdir(), `lw-archive-nomedia-${Date.now()}.zip`);
  await packArchive(source, zip, { skipMedia: true });
  const dest = await fs.mkdtemp(path.join(os.tmpdir(), 'lw-archive-nomedia-out-'));
  await unpackArchive(zip, dest);
  assert.equal(await fs.stat(path.join(dest, 'media')).then(() => true).catch(() => false), false);
  assert.equal(JSON.parse(await fs.readFile(path.join(dest, 'manifest.json'), 'utf8')).includeMedia, false);
  assert.ok(await fs.stat(path.join(dest, 'courses', 'c-1.json')));
});

let hasPython = false;
try {
  await execFileAsync('python', ['-c', 'print(1)']);
  hasPython = true;
} catch {
  /* older machines without Python still use the pure-Node path */
}

test('unpackArchive reads zips produced by the legacy Python archiver', { skip: !hasPython }, async () => {
  const source = await stage();
  const zip = path.join(os.tmpdir(), `lw-archive-legacy-${Date.now()}.zip`);
  await execFileAsync('python', [path.join(bundleDir, 'scripts', 'archive.py'), 'pack', source, zip]);
  const dest = await fs.mkdtemp(path.join(os.tmpdir(), 'lw-archive-legacy-out-'));
  const result = await unpackArchive(zip, dest);
  assert.equal(result.ok, true);
  assert.equal(await fs.readFile(path.join(dest, 'media', 'c-1', '讲义 2026.txt'), 'utf8'), 'hello 资料库');
});
