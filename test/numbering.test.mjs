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
  assert.match(source, /visibleRows\.map\(\(\{ node: row, depth, number: rowNumber \}\) => \{/);
  assert.doesNotMatch(source, /row\.number/, 'row is the stored node and has no display number');
  assert.match(source, /out\.push\(\{ node: item, depth, number: numbers\.get\(item\.id\) \?\? '' \}\)/, 'rebuilding visibleRows must carry the number forward');
});

test('left tree keeps the auto number beside a single +/− toggle icon', () => {
  const source = fs.readFileSync(new URL('../src/client.js', import.meta.url), 'utf8');
  assert.match(source, /className: 'lw-chev'[\s\S]{0,400}toggleCollapse\(row\.id\)/);
  assert.match(source, /open\d* \? '\S' : '\+'/);
  assert.doesNotMatch(source, /lw-node-badge/, 'the status badge/folder icon is gone');
  assert.match(source, /className: 'lw-node-no'[^\n]*rowNumber/, 'the computed auto number is still rendered in the tree');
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
  assert.match(source, /className: 'lw-node-heading'[\s\S]{0,260}className: 'lw-node-no'/);
  assert.doesNotMatch(source, /各项目进度|最近编辑|课时级明细在左侧骨架里/);
  assert.match(source, /各班授课进度/);
  assert.match(source, /'备份 \/ 恢复'/);
  assert.match(source, /'导出教师版课程包'/);
  assert.match(source, /\s'新增节点',\s/);
  assert.match(source, /\s'追加节点',\s/);
  assert.match(source, /openAddNode\(target\);\s*\}?\s*,?\s*\},\s*'新增节点'/);
  assert.match(source, /openAppendNode\(target\);\s*\}?\s*,?\s*\},\s*'追加节点'/);
  assert.doesNotMatch(source, /onAppend|onAddChild|\+ 追加节点|\+ 添加下级|lw-action-reason/);
  assert.match(source, /最多三级编号（1 → 1\.1 → 1\.1\.1），不能再新增下级节点/);
  assert.match(source, /\.lw-chev \{[^}]*border:1px solid var\(--lw-line\)/s, 'left tree uses a single +/− toggle');
});

test('活教材 is the tree + node content view, not a separate artifact panel', () => {
  const source = fs.readFileSync(new URL('../src/client.js', import.meta.url), 'utf8');
  // 活教材 is a top-level tab right after 总览.
  assert.match(source, /'总览'[\s\S]{0,2000}'活教材'[\s\S]{0,2000}'资料库'/);
  // It lights up while a node's content is being viewed/edited (no separate mode flag or panel).
  assert.match(source, /const showTextbook = Boolean\(course && node && !artifact && !assetsMode/);
  assert.match(source, /className: `lw-seg-item \$\{showTextbook \? 'lw-seg-on' : ''\}`/);
  assert.doesNotMatch(source, /textbookMode|function TextbookPanel/);
  // No textbook artifact was added to the course documents.
  assert.doesNotMatch(source, /item\.key === 'textbook'|kind: 'textbook'/);
  // The overview lists 资料库分类 (folder + file count) and has no 活教材 link card / no file-association grid.
  assert.match(source, /h\('div', \{ className: 'lw-ov-cap' \}, '资料库分类'\)/);
  assert.match(source, /const folderCards = libDirs\.map\(/);
  assert.match(source, /lw-libcard-icon/);
  assert.match(source, /h\(LibIcon, \{ name: dir\.icon \|\| 'folder', size: 18 \}\)/);
  assert.match(source, /个文件`/);
  // Categories can be given an icon via the folder context menu.
  assert.match(source, /const FOLDER_ICONS = \[/);
  assert.match(source, /'更改图标'/);
  assert.match(source, /libraryfoldericon/);
  // Category cards no longer repeat the "资料库分类" pill.
  assert.doesNotMatch(source, /lw-pill lw-pill-muted' \}, '资料库分类'/);
  assert.doesNotMatch(source, /lw-tb-link|onCreateDoc\?\.\('textbook'\)/);
  // Clicking a tree node always clears panel modes so the node editor opens.
  assert.match(source, /const selectNode = useCallback\([\s\S]{0,400}setAssetsMode\(false\)/);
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
