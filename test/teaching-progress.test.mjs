import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CLASS_COLORS, classProgress, classProgressHours, leafHoursByNode, sequenceMetrics } from '../lib/teaching-progress.js';
import { courseHours } from '../lib/hours.js';

const leaf = (id, title) => ({ id, title, children: [] });
const tree = () => [
  { id: 'a', title: '第1章', children: [leaf('a1', '1.1'), { id: 'a2', title: '1.2', children: [leaf('a2a', '1.2.1')] }, leaf('a2b', '1.2.2')] },
  { id: 'b', title: '第2章', children: [leaf('b1', '2.1'), leaf('b2', '2.2')] },
];

test('sequenceMetrics lists pre-order nodes, subtree ranges, and teaching leaves', () => {
  const m = sequenceMetrics(tree());
  assert.deepEqual(m.order.map((node) => node.id), ['a', 'a1', 'a2', 'a2a', 'a2b', 'b', 'b1', 'b2']);
  assert.deepEqual(m.meta.get('a'), { start: 0, end: 4, leaf: false });
  assert.deepEqual(m.meta.get('a2'), { start: 2, end: 3, leaf: false });
  assert.deepEqual(m.meta.get('a2a'), { start: 3, end: 3, leaf: true });
  assert.deepEqual(m.leaves.map((node) => node.id), ['a1', 'a2a', 'a2b', 'b1', 'b2']);
  assert.equal(CLASS_COLORS.length, 8);
  for (const color of CLASS_COLORS) assert.match(color, /^#[0-9a-f]{6}$/);
});

test('a leaf pointer ticks nodes up to it; the marked leaf still counts as covered', () => {
  const p = classProgress(tree(), 'a2a');
  assert.equal(p.started, true);
  assert.equal(p.total, 5);
  assert.deepEqual([...p.completedIds], ['a', 'a1', 'a2', 'a2a'], 'nodes up to and including the marked leaf are ticked');
  assert.equal(p.coveredCount, 2, 'a1 plus the current leaf a2a are covered');
  assert.equal(p.percent, 40);
  assert.equal(p.nextNodeId, 'a2b');
  assert.equal(p.currentNodeId, 'a2a');
});

test('marking a chapter means the class reached it: only earlier lessons are covered', () => {
  const p = classProgress(tree(), 'b');
  assert.deepEqual([...p.completedIds], ['a', 'a1', 'a2', 'a2a', 'a2b', 'b'], 'the marked chapter itself is ticked');
  assert.equal(p.coveredCount, 3, 'the marked chapter is still ahead, not taught');
  assert.equal(p.percent, 60);
  assert.equal(p.nextNodeId, 'b1', 'next stop is the first lesson of the marked chapter');
  assert.equal(p.currentNodeId, 'b');
});

test('marking a middle chapter keeps its lessons untaught and points at its first leaf', () => {
  const nodes = [
    { id: 'x', title: '第1章', children: [leaf('x1', '1.1')] },
    { id: 'y', title: '第2章', children: [leaf('y1', '2.1'), leaf('y2', '2.2')] },
    { id: 'z', title: '第3章', children: [leaf('z1', '3.1')] },
  ];
  const p = classProgress(nodes, 'y');
  assert.deepEqual([...p.completedIds], ['x', 'x1', 'y']);
  assert.equal(p.coveredCount, 1);
  assert.equal(p.percent, 25);
  assert.equal(p.nextNodeId, 'y1');
});

test('reaching the final leaf reports 100 percent and no next node', () => {
  const p = classProgress(tree(), 'b2');
  assert.equal(p.coveredCount, 5);
  assert.equal(p.percent, 100);
  assert.equal(p.nextNodeId, null);
  assert.equal(p.completedIds.has('b1'), true);
  assert.equal(p.completedIds.has('b2'), true, 'the marked final leaf itself is ticked');
  assert.equal(p.completedIds.has('b'), true, 'everything before it is ticked');
});

test('hours view counts lesson hours, not lesson nodes', () => {
  const nodes = [
    { id: 'a', title: '第1章', levelKey: 'chapter', children: [
      { id: 'a1', levelKey: 'section', hours: 2, children: [] },
      { id: 'a2', levelKey: 'section', hours: 1, children: [] },
    ] },
    { id: 'b', title: '第2章', levelKey: 'chapter', children: [
      { id: 'b1', levelKey: 'section', hours: 1, children: [] },
    ] },
  ];
  const pack = { levels: [{ key: 'chapter' }, { key: 'section', hours: true }] };
  const metrics = sequenceMetrics(nodes);
  assert.deepEqual(classProgressHours(nodes, 'b', metrics, pack), { covered: 3, total: 4, percent: 75 });
  assert.deepEqual(classProgressHours(nodes, 'a2', metrics, pack), { covered: 3, total: 4, percent: 75 });
  assert.deepEqual(classProgressHours(nodes, null, metrics, pack), { covered: 0, total: 4, percent: 0 });
});

test('section hours split across knowledge-point leaves and stay equal to course total', () => {
  const nodes = [
    {
      id: 'c1',
      levelKey: 'chapter',
      children: [
        {
          id: 's1',
          levelKey: 'section',
          hours: 3,
          children: [
            { id: 'k1', levelKey: 'knowledge-point', children: [] },
            { id: 'k2', levelKey: 'knowledge-point', children: [] },
          ],
        },
        { id: 's2', levelKey: 'section', hours: 2, children: [] },
      ],
    },
    {
      id: 'c2',
      levelKey: 'chapter',
      children: [{ id: 's3', levelKey: 'section', hours: 1, children: [] }],
    },
  ];
  const pack = {
    levels: [
      { key: 'chapter' },
      { key: 'section', hours: true },
      { key: 'knowledge-point' },
    ],
  };
  const metrics = sequenceMetrics(nodes);
  const split = leafHoursByNode(nodes, metrics, pack);
  assert.equal(split.total, 6);
  assert.equal(split.total, courseHours(pack, { nodes }), 'leaf split must match the course header total');
  assert.equal(split.byId.get('k1'), 1.5);
  assert.equal(split.byId.get('k2'), 1.5);
  assert.equal(split.byId.get('s2'), 2);
  // Stopping at the first knowledge point covers half of section s1 (1.5h).
  const partial = classProgressHours(nodes, 'k1', metrics, pack);
  assert.deepEqual(partial, { covered: 1.5, total: 6, percent: 25 });
  // Reaching c2 means every earlier section (s1 + s2 = 5h) is already taught.
  const chapter = classProgressHours(nodes, 'c2', metrics, pack);
  assert.deepEqual(chapter, { covered: 5, total: 6, percent: 83 });
  assert.equal(classProgressHours(nodes, 's3', metrics, pack).percent, 100);
});

test('unstarted, missing, and empty-tree states are safe', () => {
  for (const id of [null, 'deleted-node']) {
    const p = classProgress(tree(), id);
    assert.equal(p.started, false);
    assert.equal(p.coveredCount, 0);
    assert.equal(p.percent, 0);
    assert.equal(p.nextNodeId, null);
    assert.equal(p.total, 5);
  }
  const empty = classProgress([], null);
  assert.equal(empty.total, 0);
  assert.equal(empty.percent, 0);
});

test('progress follows the stable node id when siblings move or titles change', () => {
  const nodes = tree();
  nodes[1].children.reverse(); // b2, b1 now
  nodes[1].children[0].title = '2.2 改了名字';
  const p = classProgress(nodes, 'b2');
  assert.equal(p.currentNodeId, 'b2');
  assert.equal(p.nextNodeId, 'b1', 'next is computed from the new order');
  assert.equal(p.coveredCount, 4);
  assert.equal(p.completedIds.has('b1'), false);
});
