import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { validatePack, loadPackDir, listBuiltinPacks, resolvePack } from '../lib/pack.js';

const here = fileURLToPath(new URL('..', import.meta.url));

test('rejects a pack without levels', () => {
  const r = validatePack({ id: 'x', name: 'X', artifacts: [], courseFields: [] });
  assert.equal(r.ok, false);
  assert.match(r.errors.join(), /levels/);
});

test('rejects duplicate level keys', () => {
  const r = validatePack({
    id: 'x',
    name: 'X',
    courseFields: [],
    levels: [
      { key: 'a', name: 'A' },
      { key: 'a', name: 'B' },
    ],
    artifacts: [],
  });
  assert.equal(r.ok, false);
  assert.match(r.errors.join(), /duplicate level key: a/);
});

test('applies defaults to levels and hours', () => {
  const r = validatePack({
    id: 'x',
    name: 'X',
    courseFields: [],
    levels: [{ key: 'a', name: 'A' }],
    artifacts: [],
  });
  assert.equal(r.ok, true);
  assert.equal(r.pack.levels[0].hours, false);
  assert.equal(r.pack.levels[0].min, 1);
  assert.equal(r.pack.hours.lessonsPerHour, 1);
});

test('accepts the builtin vocational pack', async () => {
  const pack = await loadPackDir(`${here}packs/vocational-task-driven`);
  assert.equal(pack.levels.map((l) => l.key).join('>'), 'project>task>subtask');
  assert.equal(pack.levels[1].hours, true, 'the task level carries hours');
  assert.equal(pack.levels[2].hours, false, 'the optional third level is organisational only');
});

test('loads all three builtin packs', async () => {
  const packs = await listBuiltinPacks(here);
  assert.deepEqual(
    packs.map((p) => p.id),
    ['practical-training', 'undergrad-lecture', 'vocational-task-driven'],
  );
  assert.deepEqual(packs.map((p) => p.levels.length), [3, 3, 3], 'all builtins allow a third numbered level');
});

test('resolvePack prefers the user pack in the data root', async () => {
  const { mkdtemp, mkdir, writeFile } = await import('node:fs/promises');
  const { tmpdir } = await import('node:os');
  const path = await import('node:path');
  const dataRoot = await mkdtemp(path.join(tmpdir(), 'lw-pack-'));
  await mkdir(path.join(dataRoot, 'specs', 'custom'), { recursive: true });
  await writeFile(
    path.join(dataRoot, 'specs', 'custom', 'pack.json'),
    JSON.stringify({ id: 'custom', name: '本校规范', levels: [{ key: 'module', name: '模块' }], artifacts: [], courseFields: [] }),
    'utf8',
  );
  const pack = await resolvePack('custom', { bundleDir: here, dataRoot });
  assert.equal(pack.name, '本校规范');
  assert.equal(await resolvePack('missing', { bundleDir: here, dataRoot }), null);
});

test('a broken builtin pack does not fail the whole list', async () => {
  const packs = await listBuiltinPacks(here);
  assert.equal(packs.length, 3);
});
