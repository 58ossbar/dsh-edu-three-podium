import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseOutline, outlineToTree } from '../lib/outline.js';

test('parseOutline reads chapters, sections and dotted numbering', () => {
  const text = `
目  录
第1章 C语言概述 ......... 1
  1.1 学习目标 ......... 2
  1.2 C语言简介 ......... 5
    1.2.1 C语言的发展 ... 6
第2章 数据类型 ......... 20
2.1 基本类型 ......... 21
第一节 导入
`;
  const rows = parseOutline(text);
  assert.deepEqual(
    rows.map((row) => [row.level, row.title]),
    [
      [0, '第1章 C语言概述'],
      [1, '1.1 学习目标'],
      [1, '1.2 C语言简介'],
      [2, '1.2.1 C语言的发展'],
      [0, '第2章 数据类型'],
      [1, '2.1 基本类型'],
      [1, '第一节 导入'],
    ],
  );
});

test('outlineToTree nests by level and folds anything below the pack depth', () => {
  const rows = parseOutline('第1章 A\n1.1 B\n1.1.1 C\n第2章 D');
  const tree = outlineToTree(rows, 3);
  assert.equal(tree.length, 2);
  assert.equal(tree[0].title, '第1章 A');
  assert.equal(tree[0].children[0].title, '1.1 B');
  assert.equal(tree[0].children[0].children[0].title, '1.1.1 C');
  assert.equal(tree[1].title, '第2章 D');
  assert.equal(tree[1].children.length, 0);
});

test('outlineToTree keeps a dotted section under its chapter', () => {
  const rows = parseOutline('第3章 X\n3.1 Y\n3.2 Z');
  const tree = outlineToTree(rows, 3);
  assert.equal(tree.length, 1);
  assert.deepEqual(tree[0].children.map((child) => child.title), ['3.1 Y', '3.2 Z']);
});
