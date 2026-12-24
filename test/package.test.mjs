import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {
  PACKAGE_FORMAT, PACKAGE_SPEC_VERSION, sha256Hex, buildSnapshot, diffSnapshots,
  buildCourseContent, buildStudentCourseContent, collectAttachments, renderChangelog,
} from '../lib/package.js';

const mkNode = (id, patch = {}) => ({ id, levelKey: 'section', title: id, order: 1, children: [], ...patch });
const mkCourse = (nodes, patch = {}) => ({
  fields: { name: 'C语言程序设计', teacher: '朱建武', term: '2026-2027第一学期' },
  objectives: [], nodes, artifacts: [], assignmentLibrary: [], artifactNames: {}, ...patch,
});
const countsOf = (entries) => ({
  added: entries.filter((e) => e.action === 'added').length,
  updated: entries.filter((e) => e.action === 'updated').length,
  removed: entries.filter((e) => e.action === 'removed').length,
});

test('package identity and sha256Hex', () => {
  assert.equal(PACKAGE_FORMAT, 'course-package/v1');
  assert.equal(PACKAGE_SPEC_VERSION, 1);
  assert.equal(sha256Hex('abc'), 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
});

test('no previous snapshot → no entries', () => {
  assert.deepEqual(diffSnapshots(null, buildSnapshot(mkCourse([mkNode('a')]))), {
    counts: { added: 0, updated: 0, removed: 0 }, entries: [],
  });
});

test('node add / rename / content / hours are diffed by stable id (one entry per node)', () => {
  const before = buildSnapshot(mkCourse([mkNode('a', { title: '旧名', content: '旧', hours: 1 })]));
  const after = buildSnapshot(mkCourse([mkNode('a', { title: '新名', content: '新', hours: 2 }), mkNode('b')]));
  const d = diffSnapshots(before, after);
  const upd = d.entries.find((e) => e.kind === 'node' && e.action === 'updated' && e.id === 'a');
  assert.deepEqual(upd.changes, ['改名 旧名→新名', '正文', '学时 1→2']);
  assert.equal(upd.label, '新名');
  assert.equal(d.counts.added, 1);
  assert.equal(d.counts.updated, 1);
  assert.deepEqual(d.counts, countsOf(d.entries));
});

test('removing a subtree reports only the top removed node with its child count', () => {
  const before = buildSnapshot(mkCourse([{ ...mkNode('c'), children: [mkNode('x'), { ...mkNode('p'), children: [mkNode('q')] }] }]));
  const d = diffSnapshots(before, buildSnapshot(mkCourse([])));
  assert.equal(d.counts.removed, 1);
  assert.deepEqual(d.entries[0], { kind: 'node', action: 'removed', id: 'c', label: 'c', changes: ['含 3 个子节点'] });
});

test('resource, media, orphaned and extra-field changes are named in the node changes list', () => {
  const before = buildSnapshot(mkCourse([mkNode('a', { resources: [{ path: 'C:\\x\\a.txt' }], media: [{ path: 'C:\\x\\v.mp4' }] })]));
  const after = buildSnapshot(mkCourse([mkNode('a', {
    resources: [{ path: 'D:\\y\\a.txt' }, { path: 'D:\\y\\b.txt' }],
    media: [{ path: 'C:\\x\\w.mp4' }], orphaned: true, objectiveIds: ['o2'],
  })]));
  const upd = diffSnapshots(before, after).entries.find((e) => e.action === 'updated');
  assert.deepEqual(upd.changes, ['附件 +b.txt', '素材 +w.mp4 -v.mp4', '超出学时', '其他字段']);
  const extraOnly = diffSnapshots(
    buildSnapshot(mkCourse([mkNode('a', { objectiveIds: ['o1'] })])),
    buildSnapshot(mkCourse([mkNode('a', { objectiveIds: ['o2'] })])),
  );
  assert.ok(extraOnly.entries[0].changes.includes('其他字段'));
  const hoursOverride = diffSnapshots(
    buildSnapshot(mkCourse([mkNode('a', { hours: 2 })])),
    buildSnapshot(mkCourse([mkNode('a', { hours: 2, hoursOverride: 3 })])),
  );
  assert.deepEqual(hoursOverride.entries[0].changes, ['学时覆盖 无→3']);
});

test('sibling reorder is one entry per parent; inserting a sibling is not reorder noise', () => {
  const base = { ...mkNode('p'), children: [mkNode('a'), mkNode('b')] };
  const before = buildSnapshot(mkCourse([base]));
  const swapped = buildSnapshot(mkCourse([{ ...mkNode('p'), children: [mkNode('b'), mkNode('a')] }]));
  const d = diffSnapshots(before, swapped);
  assert.equal(d.entries.length, 1);
  assert.deepEqual(d.entries[0], { kind: 'node', action: 'updated', id: 'p', label: '「p」下的节点顺序', changes: ['排序调整'] });
  const topBefore = buildSnapshot(mkCourse([mkNode('a'), mkNode('b')]));
  const topAfter = buildSnapshot(mkCourse([mkNode('b'), mkNode('a')]));
  assert.equal(diffSnapshots(topBefore, topAfter).entries[0].label, '顶层节点顺序');
  const inserted = buildSnapshot(mkCourse([mkNode('a'), mkNode('n'), mkNode('b')]));
  assert.equal(diffSnapshots(topBefore, inserted).entries.some((e) => e.changes?.includes('排序调整')), false);
});

test('attachments diff by name and content hash', () => {
  const one = buildSnapshot(mkCourse([]), [{ name: 'x.txt', sha256: '1', bytes: 1 }]);
  const two = buildSnapshot(mkCourse([]), [{ name: 'x.txt', sha256: '2', bytes: 2 }, { name: 'y.txt', sha256: '2', bytes: 2 }]);
  const d = diffSnapshots(one, two);
  assert.deepEqual(d.counts, { added: 1, updated: 1, removed: 0 });
  assert.ok(d.entries.some((e) => e.kind === 'attachment' && e.action === 'added' && e.label === 'y.txt'));
  assert.ok(d.entries.some((e) => e.kind === 'attachment' && e.action === 'updated' && e.label === 'x.txt'));
});

test('course fields, artifactNames, objectives, artifacts and assignments produce entries', () => {
  const base = mkCourse([mkNode('a')], { artifactNames: { plan: '实施方案' } });
  const before = buildSnapshot(base);
  const after = buildSnapshot({
    ...base,
    fields: { ...base.fields, teacher: '张三' },
    objectives: ['目标1'],
    artifactNames: { plan: '教学实施方案' },
    artifacts: [{ id: 'ar1', kind: 'plan', anchorNodeId: null, title: '方案', status: 'draft', values: { goals: 'x' } }],
    assignmentLibrary: [{ id: 'as1', title: '第1章作业', questions: [{ id: 'q1' }] }],
  });
  const d = diffSnapshots(before, after);
  assert.ok(d.entries.some((e) => e.kind === 'field' && e.id === 'teacher' && e.label === '课程字段：teacher'));
  assert.ok(d.entries.some((e) => e.kind === 'field' && e.id === 'artifactNames.plan' && e.changes[0] === '实施方案→教学实施方案'));
  assert.ok(d.entries.some((e) => e.kind === 'objective' && e.action === 'updated' && e.id === null));
  assert.ok(d.entries.some((e) => e.kind === 'artifact' && e.action === 'added' && e.id === 'ar1'));
  assert.ok(d.entries.some((e) => e.kind === 'assignment' && e.action === 'added' && e.id === 'as1'));
  assert.deepEqual(d.counts, countsOf(d.entries));
});

test('buildCourseContent keeps node fields wholesale and drops deployment-only data', () => {
  const node = mkNode('a', { hours: 2, hoursOverride: 3, content: '正文', contentHtml: '<p>正文</p>',
    resources: [{ path: 'C:\\m\\a.txt' }], media: [{ kind: 'video', path: 'C:\\m\\v.mp4' }],
    orphaned: true, objectiveIds: ['o'], custom: 'keep' });
  const course = {
    id: 'c1', revision: 7, packId: 'undergrad-lecture', fields: { name: 'C语言' }, objectives: ['o'],
    nodes: [node], artifacts: [], assignmentLibrary: [], artifactNames: { plan: '实施方案' },
    teachingClasses: [{ id: 'tc' }], homework: [{ id: 'hw' }], exams: [], outlineDraft: {}, origin: {}, updatedAt: 'x',
  };
  const content = buildCourseContent(course);
  assert.equal(content.schema, PACKAGE_FORMAT);
  assert.deepEqual(Object.keys(content).sort(), ['artifactNames', 'artifacts', 'assignmentLibrary', 'fields', 'nodes', 'objectives', 'packId', 'schema']);
  assert.equal(content.nodes[0].hoursOverride, 3);
  assert.equal(content.nodes[0].media.length, 1);
  assert.equal(content.nodes[0].orphaned, true);
  assert.equal(content.nodes[0].objectiveIds[0], 'o');
  assert.equal(content.nodes[0].custom, 'keep');
  assert.equal('teachingClasses' in content, false);
  assert.equal('homework' in content, false);
});

test('buildStudentCourseContent strips answer keys recursively and keeps question stems', () => {
  const course = mkCourse([mkNode('a', { contentHtml: '<p>教材正文</p>' })], {
    assignmentLibrary: [{
      id: 'as1', title: '第1章作业', difficulty: '中',
      questions: [
        { id: 'q1', kind: 'choice', stem: '下列哪个正确', options: ['A', 'B'], score: 5, answer: 'A', explain: '因为A', knowledge: '知识点1', points: ['得分点'] },
        { id: 'q2', kind: 'blank', stem: '填空', answers: ['x', 'y'], explain: '解析2' },
        { id: 'q3', kind: 'group', stem: '综合题', children: [
          { id: 'q3-1', kind: 'short', stem: '简答', answer: '参考答案', points: ['要点1'], explain: '解析3', knowledge: '知识点2' },
        ] },
      ],
    }],
  });
  const student = buildStudentCourseContent(course);
  assert.equal(student.studentEdition, true);
  assert.equal(student.nodes[0].contentHtml, '<p>教材正文</p>');
  assert.equal(student.assignmentLibrary[0].title, '第1章作业');
  const [q1, q2, q3] = student.assignmentLibrary[0].questions;
  assert.equal(q1.stem, '下列哪个正确');
  assert.deepEqual(q1.options, ['A', 'B']);
  assert.equal(q1.score, 5);
  assert.equal('answer' in q1, false);
  assert.equal('explain' in q1, false);
  assert.equal('knowledge' in q1, false);
  assert.equal('points' in q1, false);
  assert.equal('answers' in q2, false);
  assert.equal('explain' in q2, false);
  assert.equal(q2.stem, '填空');
  assert.equal('answer' in q3.children[0], false);
  assert.equal('points' in q3.children[0], false);
  assert.equal('explain' in q3.children[0], false);
  assert.equal('knowledge' in q3.children[0], false);
  assert.equal(q3.children[0].stem, '简答');
  // The teacher's original course is untouched.
  assert.equal(course.assignmentLibrary[0].questions[0].answer, 'A');
});

test('collectAttachments hashes every media file sorted, and tolerates a missing directory', async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'lw-pkg-att-'));
  await fs.writeFile(path.join(dir, 'b.txt'), 'world');
  await fs.writeFile(path.join(dir, 'a.txt'), 'hello');
  const out = await collectAttachments(dir);
  assert.deepEqual(out.map((a) => a.name), ['a.txt', 'b.txt']);
  assert.equal(out[0].sha256, sha256Hex('hello'));
  assert.equal(out[0].bytes, 5);
  assert.deepEqual(await collectAttachments(path.join(dir, 'missing')), []);
});

test('renderChangelog lists versions newest-first with grouped changes', () => {
  const text = renderChangelog({ courseName: 'C语言程序设计', history: [
    { version: 1, at: '2026-12-14T02:00:00.000Z', counts: { added: 0, updated: 0, removed: 0 }, entries: [] },
    { version: 2, at: '2026-12-15T04:00:00.000Z', counts: { added: 1, updated: 1, removed: 1 }, entries: [
      { kind: 'node', action: 'added', id: 'n2', label: '第2章' },
      { kind: 'node', action: 'updated', id: 'n1', label: '1.1', changes: ['正文', '学时 1→2'] },
      { kind: 'node', action: 'removed', id: 'n3', label: '旧节' },
    ] },
  ] });
  assert.ok(text.indexOf('第 2 版') < text.indexOf('第 1 版'));
  assert.ok(text.includes('## 第 2 版 · 2026-12-15T04:00:00.000Z'));
  assert.ok(text.includes('比上一版：新增 1 · 修改 1 · 删除 1'));
  assert.ok(text.includes('### 新增\n- 第2章'));
  assert.ok(text.includes('- 1.1：正文、学时 1→2'));
  assert.ok(text.includes('首次导出'));
  const unchanged = renderChangelog({ courseName: 'x', history: [
    { version: 1, at: 't', counts: { added: 0, updated: 0, removed: 0 }, entries: [] },
    { version: 2, at: 't2', counts: { added: 0, updated: 0, removed: 0 }, entries: [] },
  ] });
  assert.ok(unchanged.includes('比上一版：无变化'));
  assert.ok(renderChangelog({ courseName: '', history: [] }).includes('未命名课程'));
});

test('a levelKey-only change still produces a node updated entry', () => {
  const before = buildSnapshot(mkCourse([mkNode('a', { levelKey: 'section' })]));
  const after = buildSnapshot(mkCourse([mkNode('a', { levelKey: 'chapter' })]));
  const d = diffSnapshots(before, after);
  assert.equal(d.entries.length, 1);
  assert.equal(d.entries[0].action, 'updated');
  assert.ok(d.entries[0].changes.includes('层级 section→chapter'));
});

test('renderChangelog keeps the subtree note on a removed entry', () => {
  const text = renderChangelog({ courseName: 'x', history: [
    { version: 1, at: 't', counts: { added: 0, updated: 0, removed: 0 }, entries: [] },
    { version: 2, at: 't2', counts: { added: 0, updated: 0, removed: 1 }, entries: [
      { kind: 'node', action: 'removed', id: 'c', label: '旧章', changes: ['含 3 个子节点'] },
    ] },
  ] });
  assert.ok(text.includes('- 旧章：含 3 个子节点'));
});
