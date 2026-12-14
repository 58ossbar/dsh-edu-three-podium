import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isEffectivelyHidden, isHidden } from '../lib/tree-visibility.js';

const nodes = () => [
  { id: 'a', title: '第一章', hidden: true, children: [
    { id: 'a1', title: '第一节', children: [{ id: 'a1a', title: '知识点一', children: [] }] },
  ] },
  { id: 'b', title: '第二章', hidden: false, children: [{ id: 'b1', title: '第一节', children: [] }, { id: 'b2', title: '第二节', children: [] }] },
];

test('hiding a top-level node passes grey inherited state down its descendants', () => {
  const tree = nodes();
  assert.equal(isHidden(tree[0]), true);
  assert.equal(isHidden(tree[0].children[0]), false, 'descendant has no separate flag');
  assert.equal(isHidden(tree[1]), false);
  assert.equal(isEffectivelyHidden(tree, 'a'), true);
  assert.equal(isEffectivelyHidden(tree, 'a1'), true, 'child inherits from root');
  assert.equal(isEffectivelyHidden(tree, 'a1a'), true, 'grandchild inherits too');
  assert.equal(isEffectivelyHidden(tree, 'b'), false);
  assert.equal(isEffectivelyHidden(tree, 'b1'), false);
  assert.equal(isEffectivelyHidden(tree, 'missing'), null);
});

test('any inner node can be hidden independently and only its subtree inherits', () => {
  const tree = nodes();
  tree[1].children[0].hidden = true;
  assert.equal(isEffectivelyHidden(tree, 'b1'), true, 'directly hidden inner node');
  assert.equal(isEffectivelyHidden(tree, 'b'), false, 'its parent stays normal');
  assert.equal(isEffectivelyHidden(tree, 'b2'), false, 'its sibling stays normal');
  const tree2 = [{ id: 'p', title: '父', children: [{ id: 'x', title: '子节点', hidden: true, children: [{ id: 'y', title: '孙节点', children: [] }] }] }];
  assert.equal(isEffectivelyHidden(tree2, 'x'), true);
  assert.equal(isEffectivelyHidden(tree2, 'y'), true, 'descendants of an inner hidden node inherit');
  assert.equal(isEffectivelyHidden(tree2, 'p'), false);
});

test('restoring a hidden root or inner node never changes names or descendants', () => {
  const tree = nodes();
  const before = JSON.stringify(tree[0].children);
  tree[0].hidden = false;
  assert.equal(isEffectivelyHidden(tree, 'a'), false);
  assert.equal(isEffectivelyHidden(tree, 'a1a'), false);
  assert.equal(JSON.stringify(tree[0].children), before, 'children are untouched');
  const inner = tree[1].children[0];
  inner.hidden = true;
  assert.equal(isEffectivelyHidden(tree, 'b1'), true);
  inner.hidden = false;
  assert.equal(isEffectivelyHidden(tree, 'b1'), false);
  assert.equal(JSON.stringify(tree[1].children), JSON.stringify([{ id: 'b1', title: '第一节', children: [], hidden: false }, { id: 'b2', title: '第二节', children: [] }]));
});
