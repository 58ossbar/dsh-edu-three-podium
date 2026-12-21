import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { Store } from '../lib/store.js';
import { newCourse } from '../lib/model.js';

const pack = {
  id: 'p',
  name: 'P',
  courseFields: [
    { key: 'name', name: '课程名称' },
    { key: 'term', name: '开课学期' },
  ],
  levels: [{ key: 'project', name: '项目', hours: true }],
  hours: {},
  artifacts: [],
};

async function freshStore() {
  const dataRoot = await fs.mkdtemp(path.join(os.tmpdir(), 'lw-store-'));
  const store = new Store({ dataRoot });
  await store.init();
  return store;
}

test('writeCourse bumps revision and rejects a stale expectedRevision', async () => {
  const store = await freshStore();
  const seeded = newCourse({ id: 'c1', pack, fields: { name: '课程A', term: '2026-1' } });
  const written = await store.writeCourse(seeded, { expectedRevision: 0 });
  assert.equal(written.revision, 1);
  await assert.rejects(
    () => store.writeCourse(written, { expectedRevision: 0 }),
    (error) => error.code === 'revision-conflict' && error.current.revision === 1,
  );
});

test('readCourse reports a corrupt file instead of a raw JSON error', async () => {
  const store = await freshStore();
  await fs.writeFile(store.courseFile('bad'), '{ "id": "bad", ');
  await assert.rejects(() => store.readCourse('bad'), (error) => error.code === 'course-corrupt');
});

test('readCourse reports a missing course with its path', async () => {
  const store = await freshStore();
  await assert.rejects(
    () => store.readCourse('nope'),
    (error) => error.code === 'course-not-found' && error.path.endsWith('nope.json'),
  );
});

test('init rebuilds a corrupt index instead of failing activation', async () => {
  const store = await freshStore();
  await fs.writeFile(path.join(store.dataRoot, 'index.json'), 'not json');
  await store.init();
  assert.equal((await store.listCourses()).length, 0);
});

test('a course file without an index entry shows up after rebuild', async () => {
  const store = await freshStore();
  const written = await store.writeCourse(newCourse({ id: 'c2', pack, fields: { name: '课程B', term: 'T' } }), {
    expectedRevision: 0,
  });
  await fs.rm(path.join(store.dataRoot, 'index.json'), { force: true });
  const courses = await store.listCourses();
  assert.deepEqual(courses.map((course) => course.id), [written.id]);
  assert.equal(courses[0].name, '课程B');
});

test('deleteCourse removes the file and the index entry', async () => {
  const store = await freshStore();
  await store.writeCourse(newCourse({ id: 'c3', pack, fields: { name: 'C', term: 'T' } }), { expectedRevision: 0 });
  await store.deleteCourse('c3');
  assert.equal((await store.listCourses()).length, 0);
  await assert.rejects(() => store.readCourse('c3'), (error) => error.code === 'course-not-found');
});

test('listCourses is ordered by updatedAt descending', async () => {
  const store = await freshStore();
  await store.writeCourse(newCourse({ id: 'a', pack, fields: { name: 'A', term: 'T' } }), { expectedRevision: 0 });
  await new Promise((resolve) => setTimeout(resolve, 5));
  await store.writeCourse(newCourse({ id: 'b', pack, fields: { name: 'B', term: 'T' } }), { expectedRevision: 0 });
  assert.deepEqual((await store.listCourses()).map((course) => course.id), ['b', 'a']);
});

test('index summary tracks material files and refreshes after media changes', async () => {
  const store = await freshStore();
  const written = await store.writeCourse(newCourse({ id: 'c-media', pack, fields: { name: '资料课', term: 'T' } }), {
    expectedRevision: 0,
  });
  const mediaDir = path.join(store.dataRoot, 'media', 'c-media');
  await fs.mkdir(mediaDir, { recursive: true });
  await fs.writeFile(path.join(mediaDir, 'a.pdf'), 'pdf');
  await fs.writeFile(path.join(mediaDir, 'b.pptx'), 'pptx');
  await fs.writeFile(path.join(mediaDir, '.library.json'), '{}');
  await new Promise((resolve) => setTimeout(resolve, 5));
  await store.refreshSummary('c-media', { touch: true });
  const entry = (await store.listCourses())[0];
  assert.equal(entry.materials, 2);
  assert.ok(entry.updatedAt > written.updatedAt);
  await fs.rm(path.join(mediaDir, 'b.pptx'));
  await store.refreshSummary('c-media', { touch: true });
  assert.equal((await store.listCourses())[0].materials, 1);
});
