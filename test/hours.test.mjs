import { test } from 'node:test';
import assert from 'node:assert/strict';
import { recomputeLessons, nodeHours, courseHours } from '../lib/hours.js';
import { findNode, walkNodes } from '../lib/model.js';

const pack = {
  id: 'p',
  name: 'P',
  courseFields: [],
  levels: [
    { key: 'project', name: '项目', hours: false },
    { key: 'task', name: '任务', hours: true },
    { key: 'lesson', name: '课时', hours: false, generated: 'from-parent-hours' },
  ],
  hours: { lessonsPerHour: 1, rounding: 'round' },
  artifacts: [],
};

const lesson = (id, order, orphaned = false) => ({
  id,
  levelKey: 'lesson',
  title: `第${order}课时`,
  order,
  children: [],
  ...(orphaned ? { orphaned: true } : {}),
});
const task = (id, hours, children = []) => ({ id, levelKey: 'task', title: id, order: 1, hours, children });
const project = (children = [], id = 'p1') => ({ id, levelKey: 'project', title: id, order: 1, children });
const courseWith = (nodes) => ({
  id: 'c1',
  revision: 1,
  packId: 'p',
  fields: {},
  objectives: [],
  nodes,
  artifacts: [],
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
});

const countLessons = (course) => {
  let count = 0;
  walkNodes(course.nodes, (n) => {
    if (n.levelKey === 'lesson') count += 1;
  });
  return count;
};

test('topping up after a deletion never reuses an id already in the tree', () => {
  // Deleting the first of two lessons used to append a second "第2课时" with an
  // id that already existed, which made every later edit hit the wrong node.
  const course = {
    nodes: [
      {
        id: 'p1',
        levelKey: 'project',
        title: '项目1',
        order: 1,
        children: [
          {
            id: 't1',
            levelKey: 'task',
            title: '任务1',
            order: 1,
            hours: 2,
            children: [{ id: 't1:lesson:2', levelKey: 'lesson', title: '第2课时', order: 2, children: [] }],
          },
        ],
      },
    ],
  };
  const { course: next } = recomputeLessons(course, pack);
  const lessons = next.nodes[0].children[0].children;
  assert.equal(lessons.length, 2);
  const ids = lessons.map((item) => item.id);
  assert.equal(new Set(ids).size, ids.length, 'ids stay unique');
  assert.deepEqual(lessons.map((item) => item.title), ['第1课时', '第2课时']);
});

test('a tree with duplicate ids is repaired instead of multiplied', () => {
  const course = {
    nodes: [
      {
        id: 'p1',
        levelKey: 'project',
        title: '项目1',
        order: 1,
        children: [
          {
            id: 't1',
            levelKey: 'task',
            title: '任务1',
            order: 1,
            hours: 3,
            children: [
              { id: 'dup', levelKey: 'lesson', title: '第1课时', order: 1, children: [] },
              { id: 'dup', levelKey: 'lesson', title: '第2课时', order: 2, children: [] },
            ],
          },
        ],
      },
    ],
  };
  const { course: next } = recomputeLessons(course, pack);
  const lessons = next.nodes[0].children[0].children;
  const ids = lessons.map((item) => item.id);
  assert.equal(new Set(ids).size, ids.length);
  assert.equal(lessons.length, 3);
});

test('shrinking hours marks extra lessons orphaned instead of deleting them', () => {
  const course = courseWith([
    project([task('t1', 2, [lesson('l1', 1), lesson('l2', 2), lesson('l3', 3), lesson('l4', 4)])]),
  ]);
  const { course: next, orphanedAdded, changed } = recomputeLessons(course, pack);
  assert.deepEqual(orphanedAdded, ['l3', 'l4']);
  assert.equal(changed, true);
  assert.equal(countLessons(next), 4);
  assert.equal(findNode(next.nodes, 'l3').node.orphaned, true);
  assert.equal(findNode(next.nodes, 'l1').node.orphaned ?? false, false);
});

test('growing hours appends lessons and clears orphan flags', () => {
  const course = courseWith([
    project([task('t1', 3, [lesson('l1', 1), lesson('l2', 2), lesson('l3', 3, true)])]),
  ]);
  const { course: next, orphanedCleared, orphanedAdded } = recomputeLessons(course, pack);
  assert.deepEqual(orphanedCleared, ['l3']);
  assert.deepEqual(orphanedAdded, []);
  assert.equal(findNode(next.nodes, 'l3').node.orphaned ?? false, false);
});

test('missing lessons are appended with stable ids and titles', () => {
  const course = courseWith([project([task('t1', 3, [lesson('l1', 1)])])]);
  const { course: next, orphanedAdded } = recomputeLessons(course, pack);
  assert.deepEqual(orphanedAdded, ['t1:lesson:2', 't1:lesson:3']);
  assert.equal(countLessons(next), 3);
  assert.equal(findNode(next.nodes, 't1:lesson:3').node.title, '第3课时');
});

test('a pack without a generated level is left alone', () => {
  const plain = { ...pack, levels: [{ key: 'project', name: '项目', hours: true }] };
  const course = courseWith([project()]);
  const result = recomputeLessons(course, plain);
  assert.equal(result.changed, false);
  assert.equal(result.course, course);
});

test('node hours roll up through derived levels', () => {
  const nodes = [project([task('t1', 4, [lesson('l1', 1)]), task('t2', 2, [])])];
  assert.equal(nodeHours(pack, nodes[0]), 6);
  assert.equal(nodeHours(pack, nodes[0].children[0]), 4);
  assert.equal(courseHours(pack, { nodes }), 6);
});

test('hoursOverride wins over the rollup', () => {
  const nodes = [project([task('t1', 4, [])])];
  nodes[0].hoursOverride = 10;
  assert.equal(nodeHours(pack, nodes[0]), 10);
  assert.equal(courseHours(pack, { nodes }), 10);
});
