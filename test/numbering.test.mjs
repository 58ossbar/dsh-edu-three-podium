import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { MAX_NUMBERED_DEPTH, nodeDepth, nodeNumbers, nodeOrdinal, numberedLabel } from '../lib/numbering.js';

const tree = () => [
  { id: 'a', title: '同名章节', children: [
    { id: 'a1', title: '第一节', children: [
      { id: 'a1a', title: '一、要点', children: [{ id: 'too-deep', title: '更深', children: [] }] },
      { id: 'a1b', title: '二、练习', children: [] },
    ] },
    { id: 'a2', title: '第二节', children: [] },
  ] },
  { id: 'b', title: '同名章节', children: [] },
];

test('auto numbers follow current positions at most three levels deep', () => {
  assert.equal(MAX_NUMBERED_DEPTH, 3);
  const numbers = nodeNumbers(tree());
  assert.deepEqual([...numbers.entries()], [
    ['a', '1'], ['a1', '1.1'], ['a1a', '1.1.1'], ['a1b', '1.1.2'], ['a2', '1.2'], ['b', '2'],
  ]);
  assert.equal(nodeOrdinal(tree(), 'too-deep'), '', 'a fourth level is left unnumbered');
});

test('adding, removing and moving nodes renumber the view without editing titles', () => {
  const nodes = tree();
  const rawTitles = JSON.stringify(nodes.map((item) => item.title));
  nodes.unshift({ id: 'new', title: '新插入的同级', children: [] });
  assert.equal(nodeOrdinal(nodes, 'new'), '1');
  assert.equal(nodeOrdinal(nodes, 'a'), '2');
  assert.equal(nodeOrdinal(nodes, 'a1'), '2.1');
  assert.equal(nodeOrdinal(nodes, 'a1a'), '2.1.1');
  assert.equal(nodeOrdinal(nodes, 'b'), '3');
  // Moving the old second chapter above the old first one swaps their ordinals.
  const [fresh, a, b] = nodes;
  const moved = [fresh, b, a];
  assert.equal(nodeOrdinal(moved, 'a'), '3');
  assert.equal(nodeOrdinal(moved, 'a1b'), '3.1.2');
  assert.equal(JSON.stringify([a.title, b.title]), rawTitles);
  // Deleting 1.1 promotes the old 1.2 to 1.1 in the next render.
  a.children.splice(0, 1);
  assert.equal(nodeOrdinal(moved, 'a2'), '3.1');
  assert.equal(a2TitleOf(moved), '第二节');
});
function a2TitleOf(nodes) {
  return nodes.find((item) => item.id === 'a').children[0].title;
}

test('tree renderer reads the computed number from the row wrapper, not the raw node', () => {
  const source = fs.readFileSync(new URL('../src/client.js', import.meta.url), 'utf8');
  assert.match(source, /visibleRows\.map\(\(\{ node: row, depth, number: rowNumber, hidden: rowHidden, directHidden: rowDirectHidden \}\) => \{/);
  assert.doesNotMatch(source, /row\.number/, 'row is the stored node and has no display number');
  assert.match(source, /className: 'lw-node-no'[^\n]*rowNumber/);
  assert.match(source, /out\.push\(\{ node: item, depth, number, hidden, directHidden \}\)/, 'rebuilding visibleRows must carry the number and inherited hidden state forward');
  assert.match(source, /const directHidden = isHidden\(item\);\s*const hidden = inheritedHidden \|\| directHidden;/);
  assert.match(source, /rowDirectHidden \? '已隐藏' : '随上级隐藏'/);
  assert.match(source, /filter:grayscale\(1\)/);
  assert.match(source, /'设置不可见'/);
  assert.doesNotMatch(source, /showHidden|hiddenRootCount|lw-hidden-toggle|lw-action-reason/);
  assert.match(source, /target\.hidden === true \? '设置可见' : '设置不可见'/);
});

test('numbered labels and depths support right-pane navigation and the depth cap', () => {
  const nodes = tree();
  assert.equal(nodeDepth(nodes, 'a'), 0);
  assert.equal(nodeDepth(nodes, 'a1'), 1);
  assert.equal(nodeDepth(nodes, 'a1b'), 2);
  assert.equal(nodeDepth(nodes, 'too-deep'), 3);
  assert.equal(nodeDepth(nodes, 'missing'), -1);
  assert.equal(numberedLabel('第一章 绪论', '1'), '1 第一章 绪论');
  assert.equal(numberedLabel('习题', '1.1.2'), '1.1.2 习题');
  assert.equal(numberedLabel('', '2.1'), '2.1 （未命名）');
  assert.equal(numberedLabel('更深', ''), '更深');
});

test('right pane keeps numbers only; node creation lives in the tree context menu', () => {
  const source = fs.readFileSync(new URL('../src/client.js', import.meta.url), 'utf8');
  assert.match(source, /numberedLabel\(node\.title, ordinals\.get\(node\.id\) \?\? ''\)/);
  assert.match(source, /className: \`lw-node-heading \$\{nodeHidden \? 'lw-node-heading-hidden' : ''\}\`[\s\S]{0,320}className: 'lw-node-no'/);
  assert.match(source, /nodeDirectHidden \? '已隐藏' : '随上级隐藏'/);
  assert.match(source, /lw-ov-row-hidden/);
  assert.match(source, /numberedLabel\(project\.title, number\)/);
  assert.match(source, /\s'新增节点',\s/);
  assert.match(source, /\s'追加节点',\s/);
  assert.match(source, /openAddNode\(target\);\s*\},\s*\},\s*'新增节点'/);
  assert.match(source, /openAppendNode\(target\);\s*\},\s*\},\s*'追加节点'/);
  assert.doesNotMatch(source, /onAppend|onAddChild|\+ 追加节点|\+ 添加下级|lw-action-reason/);
  assert.match(source, /最多三级编号（1 → 1\.1 → 1\.1\.1），不能再新增下级节点/);
  assert.match(source, /\.lw-item > \.lw-node-no \{ margin-right:-4px; \}/);
});

test('duplicate node names are kept as-is and never used as keys', () => {
  const nodes = tree();
  assert.equal(nodes[0].title, nodes[1].title, 'two chapters may share a title');
  const sameName = [
    { id: 'x1', title: '习题', children: [] },
    { id: 'x2', title: '习题', children: [] },
  ];
  assert.equal(nodeOrdinal(sameName, 'x1'), '1');
  assert.equal(nodeOrdinal(sameName, 'x2'), '2');
});
