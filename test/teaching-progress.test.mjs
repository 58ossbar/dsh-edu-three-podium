import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CLASS_COLORS, classProgress, sequenceMetrics } from '../lib/teaching-progress.js';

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

test('a leaf pointer covers through itself, marks only earlier subtrees done, and finds the next leaf', () => {
  const p = classProgress(tree(), 'a2a');
  assert.equal(p.started, true);
  assert.equal(p.total, 5);
  assert.deepEqual([...p.completedIds], ['a1'], 'the earlier sibling leaf is done; ancestors are not marked done');
  assert.equal(p.coveredCount, 2, 'a1 plus the current leaf a2a are covered');
  assert.equal(p.percent, 40);
  assert.equal(p.nextNodeId, 'a2b');
  assert.equal(p.currentNodeId, 'a2a');
});

test('marking an internal chapter shows it in progress and next points inside its subtree', () => {
  const p = classProgress(tree(), 'b');
  assert.deepEqual([...p.completedIds], ['a', 'a1', 'a2', 'a2a', 'a2b'], 'the whole earlier chapter is done');
  assert.equal(p.coveredCount, 3, 'leaf count: three earlier leaves; chapter b itself is not a leaf');
  assert.equal(p.percent, 60);
  assert.equal(p.nextNodeId, 'b1');
  assert.equal(p.currentNodeId, 'b');
});

test('reaching the final leaf reports 100 percent and no next node', () => {
  const p = classProgress(tree(), 'b2');
  assert.equal(p.coveredCount, 5);
  assert.equal(p.percent, 100);
  assert.equal(p.nextNodeId, null);
  assert.equal(p.completedIds.has('b1'), true);
  assert.equal(p.completedIds.has('b2'), false, 'the current leaf stays current rather than done');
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
