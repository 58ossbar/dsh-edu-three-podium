import { test } from 'node:test';
import assert from 'node:assert/strict';
import { hiddenRootCount, isEffectivelyHidden, isHidden } from '../lib/tree-visibility.js';

const nodes = () => [
  { id: 'a', title: '第一章', hidden: true, children: [
    { id: 'a1', title: '第一节', children: [{ id: 'a1a', title: '知识点一', children: [] }] },
  ] },
  { id: 'b', title: '第二章', hidden: false, children: [{ id: 'b1', title: '第一节', children: [] }] },
];

test('hiding a top-level node hides its descendants by inheritance', () => {
  const tree = nodes();
  assert.equal(isHidden(tree[0]), true);
  assert.equal(isHidden(tree[1]), false);
  assert.equal(isEffectivelyHidden(tree, 'a'), true);
  assert.equal(isEffectivelyHidden(tree, 'a1'), true, 'child inherits hidden from root');
  assert.equal(isEffectivelyHidden(tree, 'a1a'), true, 'grandchild inherits hidden too');
  assert.equal(isEffectivelyHidden(tree, 'b'), false);
  assert.equal(isEffectivelyHidden(tree, 'b1'), false);
  assert.equal(isEffectivelyHidden(tree, 'missing'), null);
  assert.equal(hiddenRootCount(tree), 1);
});

test('restoring the root makes every descendant visible again without changing data', () => {
  const tree = nodes();
  const before = JSON.stringify(tree[0].children);
  tree[0].hidden = false;
  assert.equal(isEffectivelyHidden(tree, 'a'), false);
  assert.equal(isEffectivelyHidden(tree, 'a1a'), false);
  assert.equal(JSON.stringify(tree[0].children), before, 'children are untouched');
  assert.equal(hiddenRootCount(tree), 0);
});
