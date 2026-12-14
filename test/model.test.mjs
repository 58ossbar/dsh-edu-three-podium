import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  newCourse,
  findNode,
  insertNode,
  insertSiblingAfter,
  normalizeSiblingOrders,
  removeNodeById,
  nodeTitlePath,
  validateLevelKey,
  walkNodes,
} from '../lib/model.js';

const pack = {
  id: 'test-pack',
  name: '测试规范',
  courseFields: [
    { key: 'name', name: '课程名称', type: 'text' },
    { key: 'term', name: '开课学期', type: 'text' },
  ],
  levels: [
    { key: 'project', name: '项目', hours: false },
    { key: 'task', name: '任务', hours: true },
    { key: 'lesson', name: '课时', hours: false, generated: 'from-parent-hours' },
  ],
  hours: { lessonsPerHour: 1, rounding: 'round' },
  artifacts: [],
};

const node = (id, levelKey, children = [], title = id) => ({
  id,
  levelKey,
  title,
  order: 0,
  children,
});

test('findNode returns ancestors in root-to-parent order', () => {
  const nodes = [node('p1', 'project', [node('t1', 'task', [], '任务 2.1')], '项目二 指针')];
  const hit = findNode(nodes, 't1');
  assert.deepEqual(hit.ancestors.map((a) => a.id), ['p1']);
  assert.equal(hit.parent.id, 'p1');
  assert.equal(hit.node.id, 't1');
  assert.equal(findNode(nodes, 'nope'), null);
});

test('nodeTitlePath joins titles with slash', () => {
  const nodes = [node('p1', 'project', [node('t1', 'task', [], '任务 2.1')], '项目二 指针')];
  assert.equal(nodeTitlePath(nodes, 't1'), '项目二 指针 / 任务 2.1');
  assert.equal(nodeTitlePath(nodes, 'p1'), '项目二 指针');
  assert.equal(nodeTitlePath(nodes, 'missing'), '');
});

test('removeNodeById drops the subtree without mutating input', () => {
  const nodes = [node('p1', 'project', [node('t1', 'task')])];
  const next = removeNodeById(nodes, 'p1');
  assert.equal(next.length, 0);
  assert.equal(nodes.length, 1);
  assert.equal(nodes[0].children.length, 1);
});

test('insertNode appends under a parent without mutating input', () => {
  const nodes = [node('p1', 'project')];
  const next = insertNode(nodes, 'p1', node('t1', 'task'));
  assert.equal(next[0].children.length, 1);
  assert.equal(nodes[0].children.length, 0);
  assert.throws(() => insertNode(nodes, 'missing', node('t2', 'task')), /parent not found/);
});

test('insertSiblingAfter puts the new node directly after its same-level target', () => {
  const nodes = [
    node('p1', 'project', [node('t1', 'task'), node('t2', 'task')]),
    node('p2', 'project'),
  ];
  const afterChild = insertSiblingAfter(nodes, 't1', node('t3', 'task'));
  assert.deepEqual(afterChild[0].children.map((item) => item.id), ['t1', 't3', 't2']);
  assert.deepEqual(nodes[0].children.map((item) => item.id), ['t1', 't2'], 'the original tree is untouched');
  assert.deepEqual(afterChild[1].children, []);
  const afterRoot = insertSiblingAfter(nodes, 'p1', node('p3', 'project'));
  assert.deepEqual(afterRoot.map((item) => item.id), ['p1', 'p3', 'p2']);
  assert.throws(() => insertSiblingAfter(nodes, 'missing', node('x', 'task')), /sibling not found/);
});

test('normalizeSiblingOrders rewrites stored order at every depth from array positions', () => {
  const nodes = [
    { ...node('p1', 'project', [node('t1', 'task'), node('t2', 'task')]), order: 8 },
    { ...node('p2', 'project'), order: 12 },
  ];
  nodes[0].children[1].order = 6;
  const next = normalizeSiblingOrders(nodes);
  assert.deepEqual(next.map((item) => item.order), [1, 2]);
  assert.deepEqual(next[0].children.map((item) => item.order), [1, 2]);
  assert.equal(nodes[0].order, 8, 'input is not mutated');
});

test('walkNodes visits depth first in order', () => {
  const nodes = [node('p1', 'project', [node('t1', 'task'), node('t2', 'task')])];
  const seen = [];
  walkNodes(nodes, (n) => seen.push(n.id));
  assert.deepEqual(seen, ['p1', 't1', 't2']);
});

test('rejects a child whose level is not the next one in the pack', () => {
  assert.throws(
    () => validateLevelKey(pack, { levelKey: 'lesson' }, { levelKey: 'project' }),
    /level order/,
  );
  assert.throws(() => validateLevelKey(pack, { levelKey: 'task' }, null), /level order/);
  assert.doesNotThrow(() => validateLevelKey(pack, { levelKey: 'project' }, null));
  assert.doesNotThrow(() => validateLevelKey(pack, { levelKey: 'task' }, { levelKey: 'project' }));
});

test('newCourse seeds declared pack fields and starts at revision 0', () => {
  const course = newCourse({ id: 'c1', pack, fields: { name: 'C语言程序设计' }, now: '2026-12-12T00:00:00.000Z' });
  assert.equal(course.revision, 0);
  assert.equal(course.packId, 'test-pack');
  assert.equal(course.fields.name, 'C语言程序设计');
  assert.equal(course.fields.term, '');
  assert.deepEqual(course.nodes, []);
  assert.deepEqual(course.artifacts, []);
  assert.deepEqual(course.objectives, []);
  assert.equal(course.createdAt, '2026-12-12T00:00:00.000Z');
});
