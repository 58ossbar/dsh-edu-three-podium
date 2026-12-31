import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Store } from '../lib/store.js';
import { LessonService } from '../lib/service.js';
import { runLessonAction } from '../lib/actions.js';

const bundleDir = fileURLToPath(new URL('..', import.meta.url));

async function freshService() {
  const dataRoot = await fs.mkdtemp(path.join(os.tmpdir(), 'lw-svc-'));
  const store = new Store({ dataRoot });
  const service = new LessonService({ store, bundleDir, dataRoot });
  await service.init();
  return { service, dataRoot };
}

async function seedCourse(service) {
  const { data: course } = await service.createCourse({
    packId: 'undergrad-lecture',
    fields: { name: 'C语言程序设计', term: '2026-2027-1' },
  });
  return course;
}

test('createCourse rejects a missing required field', async () => {
  const { service } = await freshService();
  const result = await service.createCourse({ packId: 'undergrad-lecture', fields: { name: '只有名字' } });
  assert.equal(result.ok, false);
  assert.match(result.message, /选择学期/);
});

test('savePack persists a user-defined structure that then resolves like a builtin', async () => {
  const { service } = await freshService();
  const pack = {
    id: 'custom-module-unit',
    name: '模块 → 单元 → 课时',
    levels: [
      { key: 'level1', name: '模块', hours: false },
      { key: 'level2', name: '单元', hours: true },
      { key: 'level3', name: '课时', hours: false, generated: 'from-parent-hours' },
    ],
    artifacts: [],
    courseFields: [{ key: 'name', name: '课程名称', type: 'text', required: true }],
  };
  const saved = await service.savePack({ pack });
  assert.equal(saved.ok, true);
  const list = await service.listPacks();
  const custom = list.data.find((entry) => entry.id === 'custom-module-unit');
  assert.equal(custom?.custom, true);
  assert.deepEqual(custom?.levels, ['模块', '单元', '课时']);
  const loaded = await service.getPack({ packId: 'custom-module-unit' });
  assert.equal(loaded.ok, true);
  assert.equal(loaded.data.levels.map((level) => level.name).join('>'), '模块>单元>课时');
  assert.equal(loaded.data.levels[2].generated, 'from-parent-hours');
});

test('savePack rejects an unusable structure', async () => {
  const { service } = await freshService();
  const saved = await service.savePack({ pack: { id: 'broken', name: '坏结构', levels: [], artifacts: [] } });
  assert.equal(saved.ok, false);
  assert.equal(saved.code, 'invalid-pack');
});

test('docImport refuses unsupported formats and empty payloads', async () => {
  const { service } = await freshService();
  const wrongFormat = await service.docImport({ fileName: 'a.pdf', base64: 'AAAA' });
  assert.equal(wrongFormat.ok, false);
  assert.equal(wrongFormat.code, 'unsupported');
  const empty = await service.docImport({});
  assert.equal(empty.ok, false);
  assert.equal(empty.code, 'invalid-input');
});

test('a course-level artifact keeps a null anchor and leaves node artifacts alone', async () => {
  const { service } = await freshService();
  const course = await seedCourse(service);
  const chapter = await service.addNode({
    courseId: course.id,
    parentId: null,
    levelKey: 'chapter',
    title: '第1章 概述',
    baseRevision: course.revision,
  });
  const withSection = await service.addNode({
    courseId: course.id,
    parentId: chapter.data.nodes[0].id,
    levelKey: 'section',
    title: '1.1 引入',
    baseRevision: chapter.data.revision,
  });
  const nodeId = withSection.data.nodes[0].children[0].id;
  const withNodeDoc = await service.upsertArtifact({
    courseId: course.id,
    kind: 'case',
    anchorNodeId: nodeId,
    baseRevision: withSection.data.revision,
  });
  const result = await service.upsertArtifact({
    courseId: course.id,
    kind: 'plan',
    anchorNodeId: null,
    baseRevision: withNodeDoc.data.revision,
  });

  assert.equal(result.ok, true);
  const artifacts = result.data.artifacts;
  const courseLevel = artifacts.filter((item) => item.anchorNodeId == null);
  assert.equal(courseLevel.length, 1);
  assert.equal(courseLevel[0].kind, 'plan');
  const nodeLevel = artifacts.filter((item) => item.anchorNodeId != null);
  assert.equal(nodeLevel.length, 1);
  assert.equal(nodeLevel[0].kind, 'case');
});

test('homework: a five-type assignment is stored, assigned relatively and exported in two versions', async () => {
  const { service } = await freshService();
  const course = await seedCourse(service);
  const questions = [
    { id: 'q1', kind: 'choice', stem: 'for 循环的三大要素不含？', options: ['初始化', '条件', '迭代', '递归'], answer: 'D', explain: '递归不是循环要素', score: 2, knowledge: '循环', difficulty: '易' },
    { id: 'q2', kind: 'judge', stem: 'do-while 至少执行一次。', answer: 'true', score: 1 },
    { id: 'q3', kind: 'blank', stem: 'printf 定义在 ____ 头文件中。', answers: ['stdio.h'], score: 2 },
    { id: 'q4', kind: 'short', stem: '简述 break 与 continue 的区别。', answer: 'break 结束循环，continue 跳过本次。', points: ['点出 break 作用', '点出 continue 作用'], score: 5 },
    { id: 'q5', kind: 'group', stem: '阅读程序并回答：', score: 10, children: [{ id: 'q5-1', kind: 'blank', stem: '程序输出 ____。', answers: ['6'], score: 5 }] },
  ];

  const created = await service.upsertAssignment({
    courseId: course.id,
    patch: { title: '第4章 循环练习', questions },
    baseRevision: course.revision,
  });
  assert.equal(created.ok, true);
  const library = created.data.assignmentLibrary;
  assert.equal(library.length, 1);
  assert.equal(library[0].questions.length, 5);
  const assignment = library[0];

  const node = await service.addNode({
    courseId: course.id,
    parentId: null,
    levelKey: 'chapter',
    title: '第4章 循环',
    baseRevision: created.data.revision,
  });
  const assigned = await service.assignHomework({
    courseId: course.id,
    patch: { libraryId: assignment.id, nodeId: node.data.nodes[0].id, week: 7, weekday: 2, extraDays: 7 },
    baseRevision: node.data.revision,
  });
  assert.equal(assigned.ok, true);
  assert.equal(assigned.data.homework.length, 1);

  const student = await service.exportHomework({ courseId: course.id, libraryId: assignment.id, mode: 'student', format: 'html' });
  assert.equal(student.ok, true);
  const studentText = await fs.readFile(student.data.path, 'utf8');
  assert.ok(studentText.includes('第4章 循环练习'));
  assert.ok(!studentText.includes('答案：'), 'student copy must not carry answers');
  assert.ok(!studentText.includes('评分点'), 'student copy must not carry rubric points');

  const teacher = await service.exportHomework({ courseId: course.id, libraryId: assignment.id, mode: 'teacher', format: 'html' });
  const teacherText = await fs.readFile(teacher.data.path, 'utf8');
  assert.ok(teacherText.includes('答案：D'));
  assert.ok(teacherText.includes('评分点'));
  assert.ok(teacherText.includes('background-color:#e7f6ec'), 'answer block has its own background');
  assert.ok(teacherText.includes('background-color:#eaf2ff'), 'explanation block has a distinct background');
  assert.ok(teacherText.includes('递归不是循环要素'), 'teacher copy carries explanation');
  assert.ok(!studentText.includes('background-color:#e7f6ec'), 'student copy has no answer styling');
  assert.ok(!studentText.includes('递归不是循环要素'), 'student copy strips explanation');
});

test('homework export renders LaTeX formulas in html and keeps them in md', async () => {
  const { service } = await freshService();
  const course = await seedCourse(service);
  const created = await service.upsertAssignment({
    courseId: course.id,
    patch: {
      title: '力学与积分',
      questions: [
        { id: 'm1', kind: 'choice', stem: '由 $F=ma$ 得加速度（　）', options: ['$a=F/m$', '$a=Fm$'], answer: 'A', explain: '$$a=\\frac{F}{m}$$', score: 2 },
        { id: 'm2', kind: 'blank', stem: '$\\int_0^1 x^2\\,dx=$ ____', answers: ['$\\frac{1}{3}$'], score: 2 },
      ],
    },
    baseRevision: course.revision,
  });
  assert.equal(created.ok, true);
  const libraryId = created.data.assignmentLibrary[0].id;

  const html = await service.exportHomework({ courseId: course.id, libraryId, mode: 'teacher', format: 'html' });
  assert.equal(html.ok, true);
  const htmlText = await fs.readFile(html.data.path, 'utf8');
  assert.ok(htmlText.includes('class="katex"'), 'html export renders KaTeX');
  assert.ok(htmlText.includes('data:font/woff2;base64,'), 'html export embeds KaTeX fonts offline');
  assert.ok(htmlText.includes('<annotation encoding="application/x-tex">'));

  const md = await service.exportHomework({ courseId: course.id, libraryId, mode: 'teacher', format: 'md' });
  assert.equal(md.ok, true);
  const mdText = await fs.readFile(md.data.path, 'utf8');
  assert.ok(mdText.includes('$F=ma$'), 'md export keeps LaTeX verbatim');
  assert.ok(mdText.includes('$\\frac{1}{3}$'), 'md export keeps answer LaTeX');
});

test('question media attachments survive assignment save and are captioned with student/teacher visibility', async () => {
  const { service } = await freshService();
  const course = await seedCourse(service);
  const created = await service.upsertAssignment({
    courseId: course.id,
    patch: {
      title: '带附件试卷',
      questions: [{
        id: 'q-media', kind: 'short', stem: '看图作答', score: 5, answer: '见附件',
        media: [
          { id: 'm1', slot: 'stem', kind: 'image', name: '题干图.png', path: '/tmp/题干图.png' },
          { id: 'm2', slot: 'answer', kind: 'audio', name: '参考答案.mp3', path: '/tmp/参考答案.mp3' },
        ],
      }],
    },
    baseRevision: course.revision,
  });
  assert.equal(created.ok, true);
  const libraryId = created.data.assignmentLibrary[0].id;
  const saved = created.data.assignmentLibrary[0].questions[0].media;
  assert.equal(saved.length, 2);
  assert.equal(saved[1].kind, 'audio');

  const student = await service.exportHomework({ courseId: course.id, libraryId, mode: 'student', format: 'html' });
  assert.equal(student.ok, true);
  const studentText = await fs.readFile(student.data.path, 'utf8');
  assert.ok(studentText.includes('题干附件：题干图.png'));
  assert.ok(!studentText.includes('参考答案.mp3'), 'student edition hides answer attachments');

  const teacher = await service.exportHomework({ courseId: course.id, libraryId, mode: 'teacher', format: 'html' });
  assert.equal(teacher.ok, true);
  const teacherText = await fs.readFile(teacher.data.path, 'utf8');
  assert.ok(teacherText.includes('答案附件：参考答案.mp3'));
});

test('homework export renders fenced code blocks as multi-line monospace in html and docx', async () => {
  const { service } = await freshService();
  const course = await seedCourse(service);
  const stem = ['函数 fun 求矩阵每行最小值：', '```c', 'void fun(int a[N][N], int b[]) {', '    int i, j;', '    for (i = 0; i < N; i++) b[i] = a[i][0];', '}', '```'].join('\n');
  const created = await service.upsertAssignment({
    courseId: course.id,
    patch: { title: '程序设计', questions: [{ id: 'c1', kind: 'short', stem, score: 10 }] },
    baseRevision: course.revision,
  });
  assert.equal(created.ok, true);
  const libraryId = created.data.assignmentLibrary[0].id;

  const html = await service.exportHomework({ courseId: course.id, libraryId, mode: 'student', format: 'html' });
  assert.equal(html.ok, true);
  const htmlText = await fs.readFile(html.data.path, 'utf8');
  assert.ok(htmlText.includes('<pre><code>'), 'fenced code becomes pre/code');
  assert.ok(!htmlText.includes('```c'), 'no literal fence marker');
  assert.ok(htmlText.includes('    int i, j;'), 'code indentation preserved');

  const docx = await service.exportHomework({ courseId: course.id, libraryId, mode: 'student', format: 'docx', withBytes: true });
  assert.equal(docx.ok, true);
  const buffer = Buffer.from(docx.data.base64, 'base64');
  const { unzipEntries } = await import('../lib/archive.js');
  const documentXml = unzipEntries(buffer).get('word/document.xml').toString('utf8');
  assert.ok(!documentXml.includes('```c'), 'no literal fence in Word');
  assert.ok(documentXml.includes('Consolas'), 'monospace font for code');
  assert.ok((documentXml.match(/<w:br\/>/g) || []).length >= 3, 'code lines separated by line breaks');
  assert.ok(documentXml.includes('    int i, j;'), 'indentation preserved in Word');
});

test('exam paper export carries a binding/seal line in html and docx', async () => {
  const { service } = await freshService();
  const course = await seedCourse(service);
  const created = await service.upsertAssignment({
    courseId: course.id,
    patch: {
      title: '期末试卷',
      kind: 'exam',
      questions: [{ id: 'e1', kind: 'choice', stem: '1+1=', options: ['1', '2'], answer: 'B', score: 2 }],
    },
    baseRevision: course.revision,
  });
  assert.equal(created.ok, true);
  const libraryId = created.data.assignmentLibrary[0].id;

  const html = await service.exportHomework({ courseId: course.id, libraryId, mode: 'student', format: 'html' });
  assert.equal(html.ok, true);
  const htmlText = await fs.readFile(html.data.path, 'utf8');
  assert.ok(htmlText.includes('lw-exam-seal'), 'html has seal line');
  assert.ok(!htmlText.includes('学校：'), 'html seal has no duplicate student fields');

  const docx = await service.exportHomework({ courseId: course.id, libraryId, mode: 'student', format: 'docx', withBytes: true });
  assert.equal(docx.ok, true);
  const { unzipEntries } = await import('../lib/archive.js');
  const files = unzipEntries(Buffer.from(docx.data.base64, 'base64'));
  const headerXml = files.get('word/header1.xml').toString('utf8');
  assert.ok(headerXml.includes('dashstyle="dash"'), 'docx has dashed binding rule');
  assert.ok(!headerXml.includes('学校：'), 'docx seal has no duplicate student fields');
});

test('moveNode swaps siblings, renumbers order and refuses the edges', async () => {
  const { service } = await freshService();
  const course = await seedCourse(service);
  const first = await service.addNode({ courseId: course.id, parentId: null, levelKey: 'chapter', title: '第一章', baseRevision: course.revision });
  const withSecond = await service.addNode({ courseId: course.id, parentId: null, levelKey: 'chapter', title: '第二章', baseRevision: first.data.revision });
  const [a, b] = withSecond.data.nodes;

  const moved = await service.moveNode({ courseId: course.id, nodeId: b.id, direction: 'up', baseRevision: withSecond.data.revision });
  assert.equal(moved.ok, true);
  assert.deepEqual(moved.data.nodes.map((node) => node.title), ['第二章', '第一章']);
  assert.deepEqual(moved.data.nodes.map((node) => node.order), [1, 2]);

  const edge = await service.moveNode({ courseId: course.id, nodeId: b.id, direction: 'up', baseRevision: moved.data.revision });
  assert.equal(edge.ok, true, 'moving past the edge is a no-op, not an error');
  assert.deepEqual(edge.data.nodes.map((node) => node.title), ['第二章', '第一章']);
});

test('appendNode adds a same-level sibling directly below the selected node', async () => {
  const { service } = await freshService();
  const course = await seedCourse(service);
  let state = await service.addNode({ courseId: course.id, parentId: null, title: '第1章 甲', baseRevision: course.revision });
  state = await service.addNode({ courseId: course.id, parentId: null, title: '第2章 乙', baseRevision: state.data.revision });
  const [ch1, ch2] = state.data.nodes;
  state = await service.addNode({ courseId: course.id, parentId: ch1.id, title: '习题', baseRevision: state.data.revision });
  state = await service.addNode({ courseId: course.id, parentId: ch1.id, title: '习题', baseRevision: state.data.revision });
  const [first, second] = state.data.nodes[0].children;

  const appended = await service.appendNode({
    courseId: course.id,
    nodeId: first.id,
    title: '同名节点也保留',
    hours: 3,
    baseRevision: state.data.revision,
  });
  assert.equal(appended.ok, true);
  const chapter = appended.data.nodes[0];
  assert.deepEqual(chapter.children.map((node) => node.title), ['习题', '同名节点也保留', '习题']);
  assert.deepEqual(chapter.children.map((node) => node.order), [1, 2, 3]);
  const inserted = chapter.children[1];
  assert.notEqual(inserted.id, first.id);
  assert.equal(inserted.levelKey, first.levelKey, 'the new node is at the same level as the selected one');
  assert.equal(inserted.hours, 3);
  assert.deepEqual(inserted.children, []);
  assert.deepEqual(appended.data.nodes[1].children, [], 'the following chapter is not used as parent');
  assert.equal(appended.data.nodes[1].id, ch2.id);
  assert.equal(chapter.children[0].title, '习题', 'an existing duplicate name stays untouched');
  assert.equal(chapter.children[2].id, second.id);

  const renamed = await service.updateNode({
    courseId: course.id,
    nodeId: inserted.id,
    patch: { title: '改名后的节点' },
    baseRevision: appended.data.revision,
  });
  assert.equal(renamed.ok, true);
  assert.deepEqual(renamed.data.nodes[0].children.map((node) => node.title), ['习题', '改名后的节点', '习题']);

  // Appending after a top-level chapter stays at top level and goes immediately after it.
  const appendedChapter = await service.appendNode({
    courseId: course.id,
    nodeId: ch1.id,
    title: '第1.5章 插入章',
    baseRevision: renamed.data.revision,
  });
  assert.equal(appendedChapter.ok, true);
  assert.deepEqual(appendedChapter.data.nodes.map((node) => node.title), ['第1章 甲', '第1.5章 插入章', '第2章 乙']);
  assert.deepEqual(appendedChapter.data.nodes.map((node) => node.order), [1, 2, 3]);
  assert.deepEqual(appendedChapter.data.nodes[1].children, []);
});

test('appendNode rejects a missing target and nodes owned by automatic lesson generation', async () => {
  const { service } = await freshService();
  const pack = {
    id: 'custom-module-unit',
    name: '模块 → 单元 → 课时',
    levels: [
      { key: 'level1', name: '模块', hours: false },
      { key: 'level2', name: '单元', hours: true },
      { key: 'level3', name: '课时', hours: false, generated: 'from-parent-hours' },
    ],
    artifacts: [],
    courseFields: [{ key: 'name', name: '课程名称', type: 'text', required: true }],
  };
  assert.equal((await service.savePack({ pack })).ok, true);
  const created = await service.createCourse({ packId: pack.id, fields: { name: '自定义结构课' } });
  let state = await service.addNode({ courseId: created.data.id, parentId: null, title: '模块一', baseRevision: created.data.revision });
  const moduleId = state.data.nodes[0].id;
  state = await service.addNode({ courseId: created.data.id, parentId: moduleId, title: '单元一', hours: 2, baseRevision: state.data.revision });
  const lessonId = state.data.nodes[0].children[0].children[0].id;
  const missing = await service.appendNode({ courseId: created.data.id, nodeId: 'nope', title: '不会创建', baseRevision: state.data.revision });
  assert.equal(missing.ok, false);
  assert.equal(missing.code, 'node-not-found');
  const generated = await service.appendNode({ courseId: created.data.id, nodeId: lessonId, title: '手工课时', baseRevision: state.data.revision });
  assert.equal(generated.ok, false);
  assert.equal(generated.code, 'generated-level');
});

test('node numbering depth caps manual additions at the third numbered level', async () => {
  const { service } = await freshService();
  const pack = {
    id: 'four-manual-levels',
    name: '四级结构',
    levels: [
      { key: 'l1', name: '一级', hours: false },
      { key: 'l2', name: '二级', hours: false },
      { key: 'l3', name: '三级', hours: false },
      { key: 'l4', name: '四级', hours: false },
    ],
    artifacts: [],
    courseFields: [{ key: 'name', name: '课程名称', type: 'text', required: true }],
  };
  assert.equal((await service.savePack({ pack })).ok, true);
  const created = await service.createCourse({ packId: pack.id, fields: { name: '层级上限测试' } });
  let state = await service.addNode({ courseId: created.data.id, parentId: null, title: '1', baseRevision: created.data.revision });
  let parentId = state.data.nodes[0].id;
  state = await service.addNode({ courseId: created.data.id, parentId, title: '1.1', baseRevision: state.data.revision });
  const secondId = state.data.nodes[0].children[0].id;
  state = await service.addNode({ courseId: created.data.id, parentId: secondId, title: '1.1.1', baseRevision: state.data.revision });
  const thirdId = state.data.nodes[0].children[0].children[0].id;
  // A sibling at the third numbered level is fine.
  const sibling = await service.appendNode({ courseId: created.data.id, nodeId: thirdId, title: '1.1.2', baseRevision: state.data.revision });
  assert.equal(sibling.ok, true);
  assert.deepEqual(sibling.data.nodes[0].children[0].children.map((node) => node.title), ['1.1.1', '1.1.2']);
  // Going one level deeper is refused, so 1.1.1.1 is never created.
  const deeper = await service.addNode({ courseId: created.data.id, parentId: thirdId, title: '1.1.1.1', baseRevision: sibling.data.revision });
  assert.equal(deeper.ok, false);
  assert.equal(deeper.code, 'max-depth');
  assert.match(deeper.message, /最多三级/);
  assert.equal(findTitle(sibling.data.nodes, '1.1.1.1'), false);
  assert.equal(sibling.data.nodes[0].children[0].children[0].id, thirdId);
});

function findTitle(nodes, title) {
  for (const node of nodes ?? []) {
    if (node.title === title) return true;
    if (findTitle(node.children, title)) return true;
  }
  return false;
}

test('moveNode reorders nested siblings up and down while other branches stay put', async () => {
  const { service } = await freshService();
  const course = await seedCourse(service);
  let state = await service.addNode({ courseId: course.id, parentId: null, title: '第一章', baseRevision: course.revision });
  state = await service.addNode({ courseId: course.id, parentId: null, title: '第二章', baseRevision: state.data.revision });
  const ch1 = state.data.nodes[0].id;
  for (const title of ['1.1 甲', '1.2 乙', '1.3 丙']) {
    state = await service.addNode({ courseId: course.id, parentId: ch1, title, baseRevision: state.data.revision });
  }
  const siblingIds = () => state.data.nodes[0].children.map((node) => node.id);
  const [a, b, c] = siblingIds();
  const down = await service.moveNode({ courseId: course.id, nodeId: a, direction: 'down', baseRevision: state.data.revision });
  assert.equal(down.ok, true);
  state = down;
  assert.deepEqual(siblingIds(), [b, a, c]);
  assert.deepEqual(state.data.nodes[0].children.map((node) => node.order), [1, 2, 3]);
  assert.deepEqual(state.data.nodes.map((node) => node.title), ['第一章', '第二章'], 'root order is unchanged');
  const up = await service.moveNode({ courseId: course.id, nodeId: c, direction: 'up', baseRevision: state.data.revision });
  assert.equal(up.ok, true);
  state = up;
  assert.deepEqual(siblingIds(), [b, c, a]);
  assert.deepEqual(state.data.nodes[0].children.map((node) => node.order), [1, 2, 3]);
  assert.notEqual(state.data.nodes[1].id, ch1);
});

test('teaching classes keep independent progress pointers by stable node id', async () => {
  const { service } = await freshService();
  const course = await seedCourse(service);
  let state = await service.addNode({ courseId: course.id, parentId: null, title: '第1章', baseRevision: course.revision });
  const chapterId = state.data.nodes[0].id;
  state = await service.addNode({ courseId: course.id, parentId: chapterId, title: '1.1', hours: 2, baseRevision: state.data.revision });
  const sectionId = state.data.nodes[0].children[0].id;
  state = await service.addNode({ courseId: course.id, parentId: sectionId, title: '1.1.1', baseRevision: state.data.revision });
  const leafId = state.data.nodes[0].children[0].children[0].id;

  const addedA = await service.addTeachingClass({ courseId: course.id, name: ' 软件2601 ', nodeId: chapterId, now: '2026-12-14T08:00:00.000Z', baseRevision: state.data.revision });
  assert.equal(addedA.ok, true);
  assert.deepEqual(addedA.data.teachingClasses.map((item) => item.name), ['软件2601']);
  const classA = addedA.data.teachingClasses[0];
  assert.match(classA.id, /^tc-/);
  assert.equal(classA.currentNodeId, chapterId);
  assert.equal(classA.progressAt, '2026-12-14T08:00:00.000Z');
  const duplicate = await service.addTeachingClass({ courseId: course.id, name: '软件2601', baseRevision: addedA.data.revision });
  assert.equal(duplicate.ok, false);
  assert.equal(duplicate.code, 'class-name-exists');
  const addedB = await service.addTeachingClass({ courseId: course.id, name: '软件2602', now: '2026-12-14T08:10:00.000Z', baseRevision: addedA.data.revision });
  const classB = addedB.data.teachingClasses[1];
  assert.equal(classB.currentNodeId, null);
  assert.equal(classB.progressAt, null);

  const both = await service.setTeachingProgress({ courseId: course.id, nodeId: sectionId, classIds: [classA.id, classB.id], now: '2026-12-14T09:00:00.000Z', baseRevision: addedB.data.revision });
  assert.equal(both.ok, true);
  assert.deepEqual(both.data.teachingClasses.map((item) => item.currentNodeId), [sectionId, sectionId]);
  assert.deepEqual(both.data.teachingClasses.map((item) => item.progressAt), ['2026-12-14T09:00:00.000Z', '2026-12-14T09:00:00.000Z']);

  // Unchecking A at this node clears only A; B stays here and its timestamp does not churn.
  const onlyB = await service.setTeachingProgress({ courseId: course.id, nodeId: sectionId, classIds: [classB.id], now: '2026-12-14T10:00:00.000Z', baseRevision: both.data.revision });
  assert.equal(onlyB.ok, true);
  assert.equal(onlyB.data.teachingClasses[0].currentNodeId, null);
  assert.equal(onlyB.data.teachingClasses[0].progressAt, null);
  assert.equal(onlyB.data.teachingClasses[1].currentNodeId, sectionId);
  assert.equal(onlyB.data.teachingClasses[1].progressAt, '2026-12-14T09:00:00.000Z');

  // Mark B at another node, rename it: the pointer moves with the stable class id and stable node id.
  const movedB = await service.setTeachingProgress({ courseId: course.id, nodeId: leafId, classIds: [classB.id], now: '2026-12-14T11:00:00.000Z', baseRevision: onlyB.data.revision });
  assert.equal(movedB.data.teachingClasses[1].currentNodeId, leafId);
  const renamed = await service.renameTeachingClass({ courseId: course.id, classId: classB.id, name: '软件2602（专升本）', now: '2026-12-14T11:05:00.000Z', baseRevision: movedB.data.revision });
  assert.equal(renamed.ok, true);
  assert.equal(renamed.data.teachingClasses[1].name, '软件2602（专升本）');
  assert.equal(renamed.data.teachingClasses[1].currentNodeId, leafId);
  assert.equal(renamed.data.teachingClasses[1].progressAt, '2026-12-14T11:00:00.000Z');
  const badRename = await service.renameTeachingClass({ courseId: course.id, classId: classA.id, name: ' 软件2602（专升本） ', baseRevision: renamed.data.revision });
  assert.equal(badRename.ok, false);
  assert.equal(badRename.code, 'class-name-exists');
  const removed = await service.removeTeachingClass({ courseId: course.id, classId: classA.id, baseRevision: renamed.data.revision });
  assert.equal(removed.ok, true);
  assert.deepEqual(removed.data.teachingClasses.map((item) => item.id), [classB.id]);
  assert.equal(removed.data.nodes[0].title, '第1章', 'removing a class never touches course content');
});

test('teaching progress validates targets and clears only classes whose referenced node disappears', async () => {
  const { service } = await freshService();
  const course = await seedCourse(service);
  let state = await service.addNode({ courseId: course.id, parentId: null, title: '第1章', baseRevision: course.revision });
  const chapterId = state.data.nodes[0].id;
  state = await service.addNode({ courseId: course.id, parentId: chapterId, title: '1.1', hours: 2, baseRevision: state.data.revision });
  const sectionId = state.data.nodes[0].children[0].id;
  state = await service.addNode({ courseId: course.id, parentId: sectionId, title: '1.1.1 知识点', baseRevision: state.data.revision });
  const leafId = state.data.nodes[0].children[0].children[0].id;
  state = await service.addTeachingClass({ courseId: course.id, name: '班A', baseRevision: state.data.revision });
  const aId = state.data.teachingClasses[0].id;
  state = await service.addTeachingClass({ courseId: course.id, name: '班B', baseRevision: state.data.revision });
  const bId = state.data.teachingClasses[1].id;
  state = await service.setTeachingProgress({ courseId: course.id, nodeId: leafId, classIds: [aId], baseRevision: state.data.revision });
  state = await service.setTeachingProgress({ courseId: course.id, nodeId: sectionId, classIds: [bId], baseRevision: state.data.revision });
  const missingNode = await service.setTeachingProgress({ courseId: course.id, nodeId: 'nope', classIds: [aId], baseRevision: state.data.revision });
  assert.equal(missingNode.ok, false);
  assert.equal(missingNode.code, 'node-not-found');
  const missingClass = await service.setTeachingProgress({ courseId: course.id, nodeId: sectionId, classIds: ['tc-nope'], baseRevision: state.data.revision });
  assert.equal(missingClass.ok, false);
  assert.equal(missingClass.code, 'class-not-found');
  const blank = await service.addTeachingClass({ courseId: course.id, name: '   ', baseRevision: state.data.revision });
  assert.equal(blank.ok, false);
  assert.equal(blank.code, 'invalid-input');

  // Deleting the third-level leaf clears A (was pointing at it), leaves B pointing at its still-existing parent.
  const removedLeaf = await service.removeNode({ courseId: course.id, nodeId: leafId, baseRevision: state.data.revision });
  assert.equal(removedLeaf.ok, true);
  assert.equal(removedLeaf.data.teachingClasses[0].currentNodeId, null);
  assert.equal(removedLeaf.data.teachingClasses[0].progressAt, null);
  assert.equal(removedLeaf.data.teachingClasses[1].currentNodeId, sectionId);
  // Deleting the section also clears B.
  const removedSection = await service.removeNode({ courseId: course.id, nodeId: sectionId, baseRevision: removedLeaf.data.revision });
  assert.equal(removedSection.ok, true);
  assert.equal(removedSection.data.teachingClasses[1].currentNodeId, null);
});

test('deleting a course moves it to the trash, restores it, and purges after 30 days', async () => {
  const { service, dataRoot } = await freshService();
  const course = await seedCourse(service);

  const deleted = await service.deleteCourse({ courseId: course.id });
  assert.equal(deleted.ok, true);
  assert.equal(deleted.data.trashed, true);

  const afterDelete = await service.listCourses();
  assert.equal(afterDelete.data.length, 0, 'a trashed course leaves the list');

  const bin = await service.trash();
  assert.equal(bin.data.length, 1);
  assert.equal(bin.data[0].name, 'C语言程序设计');
  assert.ok(bin.data[0].daysLeft > 28 && bin.data[0].daysLeft <= 30);

  const restored = await service.restoreCourse({ courseId: course.id });
  assert.equal(restored.ok, true);
  assert.equal((await service.listCourses()).data.length, 1);
  assert.equal((await service.trash()).data.length, 0);

  // A record older than the retention window disappears on the next init.
  await service.deleteCourse({ courseId: course.id });
  const record = await service.trash();
  assert.equal(record.data.length, 1);
  const file = path.join(dataRoot, 'trash', `${course.id}.json`);
  const raw = JSON.parse(await fs.readFile(file, 'utf8'));
  raw.expiresAt = new Date(Date.now() - 24 * 3600 * 1000).toISOString();
  await fs.writeFile(file, JSON.stringify(raw), 'utf8');

  const reopened = new LessonService({ store: new Store({ dataRoot }), bundleDir, dataRoot });
  await reopened.init();
  assert.equal((await reopened.trash()).data.length, 0, 'expired trash is purged on init');
  await assert.rejects(fs.readFile(file, 'utf8'));

  // Permanent delete never waits for the window.
  const second = await seedCourse(service);
  await service.deleteCourse({ courseId: second.id });
  const purged = await service.purgeCourse({ courseId: second.id });
  assert.equal(purged.ok, true);
  assert.equal((await service.trash()).data.length, 0);
});

test('importOutline builds the skeleton from pasted contents and can replace it', async () => {
  const { service } = await freshService();
  const course = await seedCourse(service);

  const text = ['第1章 概述', '1.1 引入', '1.2 特点', '第2章 数据类型'].join('\n');
  const result = await service.importOutline({ courseId: course.id, text, baseRevision: course.revision });
  assert.equal(result.ok, true);
  const nodes = result.data.nodes;
  assert.equal(nodes.length, 2);
  assert.equal(nodes[0].title, '第1章 概述');
  assert.equal(nodes[0].children.length, 2);
  assert.equal(nodes[0].children[0].levelKey, 'section');
  assert.equal(nodes[1].title, '第2章 数据类型');
  // lessons are no longer nodes: the section itself is the unit, carrying hours
  assert.equal(nodes[0].children[0].children.length, 0);
  assert.equal(nodes[0].children[0].hours, 2);

  const replaced = await service.importOutline({
    courseId: course.id,
    text: '第9章 只剩一章',
    replace: true,
    baseRevision: result.data.revision,
  });
  assert.equal(replaced.ok, true);
  assert.equal(replaced.data.nodes.length, 1);
  assert.equal(replaced.data.nodes[0].title, '第9章 只剩一章');
});

test('an outline draft can be parked, edited, imported and cleared', async () => {
  const { service } = await freshService();
  const course = await seedCourse(service);

  const parked = await service.outlineDraft({
    courseId: course.id,
    text: '第1章 草稿章\n1.1 草稿节',
    source: 'photo',
    baseRevision: course.revision,
  });
  assert.equal(parked.ok, true);
  assert.equal(parked.data.outlineDraft.text, '第1章 草稿章\n1.1 草稿节');
  assert.equal(parked.data.nodes.length, 0, 'parking a draft must not touch the skeleton');

  const edited = await service.outlineDraft({
    courseId: course.id,
    text: '第1章 改名了\n1.1 草稿节',
    baseRevision: parked.data.revision,
  });
  assert.equal(edited.data.outlineDraft.text.includes('改名了'), true);

  const imported = await service.importOutline({
    courseId: course.id,
    fromDraft: true,
    baseRevision: edited.data.revision,
  });
  assert.equal(imported.ok, true);
  assert.equal(imported.data.nodes[0].title, '第1章 改名了');
  assert.equal(imported.data.outlineDraft, null, 'importing the draft clears it');

  const empty = await service.outlineDraft({ courseId: course.id, text: '', baseRevision: imported.data.revision });
  assert.equal(empty.data.outlineDraft, null);
});

test('versions: manual snapshot, restore keeps the present, retention trims', async () => {
  const { service, dataRoot } = await freshService();
  const course = await seedCourse(service);

  const saved = await service.versionsave({ courseId: course.id, label: '改之前' });
  assert.equal(saved.ok, true);

  // change the course, then restore the snapshot
  const edited = await service.updateCourse({
    courseId: course.id,
    patch: { fields: { name: '改过的名字' } },
    baseRevision: course.revision,
  });
  assert.equal(edited.data.fields.name, '改过的名字');

  const listed = await service.versions({ courseId: course.id });
  assert.equal(listed.ok, true);
  assert.ok(listed.data.versions.length >= 1);
  const snapshot = listed.data.versions.find((item) => item.kind === 'manual');

  const restored = await service.versionrestore({
    courseId: course.id,
    versionId: snapshot.id,
    baseRevision: edited.data.revision,
  });
  assert.equal(restored.ok, true);
  assert.equal(restored.data.fields.name, 'C语言程序设计', 'restore brings the old content back');

  const after = await service.versions({ courseId: course.id });
  assert.ok(
    after.data.versions.some((item) => item.kind === 'pre-restore'),
    'the state before restoring is kept as its own snapshot',
  );

  // retention: snapshots older than 90 days are trimmed once they fall past 30
  for (let index = 0; index < 40; index += 1) {
    await service.versionsave({ courseId: course.id, label: `批量 ${index}` });
  }
  const dir = path.join(dataRoot, 'versions', course.id);
  const files = (await fs.readdir(dir)).sort();
  for (const name of files.slice(0, files.length - 3)) {
    const full = path.join(dir, name);
    const raw = JSON.parse(await fs.readFile(full, 'utf8'));
    raw.savedAt = new Date(Date.now() - 120 * 24 * 3600 * 1000).toISOString();
    await fs.writeFile(full, JSON.stringify(raw), 'utf8');
  }
  await service.versionsave({ courseId: course.id, label: '触发清理' });
  const trimmed = await service.versions({ courseId: course.id });
  assert.ok(
    trimmed.data.versions.length <= 34,
    `expected pruning down to the keep window, got ${trimmed.data.versions.length}`,
  );
  assert.ok(trimmed.data.versions.some((item) => item.label === '触发清理'), 'the newest survives');
});

test('backup packs the data directory and restore brings courses back', async () => {
  const { service, dataRoot } = await freshService();
  const course = await seedCourse(service);
  await service.addNode({ courseId: course.id, parentId: null, levelKey: 'chapter', title: '第1章 备份', baseRevision: course.revision });
  await fs.writeFile(path.join(dataRoot, 'media', 'x.txt').replace(/[\\/]media[\\/]x\.txt$/, '/media/placeholder.txt'), 'x').catch(() => {});

  const backup = await service.backup({ includeMedia: true });
  assert.equal(backup.ok, true, backup.message);
  assert.ok(backup.data.files >= 2, 'index + course at least');
  const archive = backup.data.path;
  assert.ok((await fs.stat(archive)).size > 0);

  // import the same archive into a *second* data root as "another machine"
  const secondRoot = await fs.mkdtemp(path.join(os.tmpdir(), 'lw-second-'));
  const second = new LessonService({ store: new Store({ dataRoot: secondRoot }), bundleDir, dataRoot: secondRoot });
  await second.init();
  const restored = await second.restoreBackup({ archivePath: archive, mode: 'copy' });
  assert.equal(restored.ok, true, restored.message);
  assert.equal(restored.data.courses, 1);
  const list = await second.listCourses();
  assert.equal(list.data.length, 1);
  assert.equal(list.data[0].name, 'C语言程序设计');
  assert.equal(list.data[0].units, 1);

  // a second copy lands beside the first instead of overwriting it
  const again = await second.restoreBackup({ archivePath: archive, mode: 'copy' });
  assert.equal(again.ok, true);
  assert.equal((await second.listCourses()).data.length, 2);

  // replacing keeps a pre-import snapshot of the target course
  const replaceRun = await second.restoreBackup({ archivePath: archive, mode: 'replace' });
  assert.equal(replaceRun.ok, true);
  const versions = await second.versions({ courseId: course.id });
  assert.ok(versions.data.versions.some((item) => item.kind === 'pre-import'));
});

test('lessons are not nodes: a section is the unit, progress counts leaves', async () => {
  const { service } = await freshService();
  const course = await seedCourse(service);
  const imported = await service.importOutline({
    courseId: course.id,
    text: '第1章 概述\n1.1 引入\n1.2 结构',
    baseRevision: course.revision,
  });
  const chapter = imported.data.nodes[0];
  assert.equal(chapter.levelKey, 'chapter');
  assert.equal(chapter.children.length, 2);
  for (const section of chapter.children) {
    assert.equal(section.levelKey, 'section');
    assert.equal(section.children.length, 0, 'no lesson nodes are generated');
    assert.equal(section.hours, 2);
  }

  const progress = await service.progress({ courseId: course.id });
  assert.equal(progress.data.lessons, 2, 'two sections are the two units');
  assert.equal(progress.data.totalHours, 4);
});

test('course list summary stays in sync after hours edits and material changes', async () => {
  const { service, dataRoot } = await freshService();
  const course = await seedCourse(service);
  const imported = await service.importOutline({
    courseId: course.id,
    text: '第1章 概述\n1.1 引入',
    baseRevision: course.revision,
  });
  assert.equal(imported.ok, true, imported.message);
  const chapter = imported.data.nodes[0];
  const section = chapter.children[0];

  let listed = (await service.listCourses()).data.find((entry) => entry.id === course.id);
  assert.equal(listed.units, 1);
  assert.equal(listed.lessons, 1);
  assert.equal(listed.hours, 2);
  assert.equal(listed.materials, 0);

  const saved = await service.updateNode({
    courseId: course.id,
    nodeId: section.id,
    patch: { hours: 5 },
    baseRevision: imported.data.revision,
  });
  assert.equal(saved.ok, true, saved.message);
  listed = (await service.listCourses()).data.find((entry) => entry.id === course.id);
  assert.equal(listed.hours, 5, 'editing section hours updates the gallery total hours');
  assert.equal(listed.lessons, 1, 'leaf count stays the same');

  const renamed = await service.updateCourse({
    courseId: course.id,
    patch: { fields: { term: '2026-2027-2' } },
    baseRevision: saved.data.revision,
  });
  assert.equal(renamed.ok, true, renamed.message);
  listed = (await service.listCourses()).data.find((entry) => entry.id === course.id);
  assert.equal(listed.term, '2026-2027-2');

  const uploaded = await service.mediaImport({
    courseId: course.id,
    fileName: '第一章课件.pdf',
    base64: Buffer.from('pdf').toString('base64'),
  });
  assert.equal(uploaded.ok, true, uploaded.message);
  listed = (await service.listCourses()).data.find((entry) => entry.id === course.id);
  assert.equal(listed.materials, 1);
  const index = JSON.parse(await fs.readFile(path.join(dataRoot, 'index.json'), 'utf8'));
  assert.equal(index.courses.find((entry) => entry.id === course.id).materials, 1);

  const copied = await service.libraryCopy({ paths: [uploaded.data.path] });
  assert.equal(copied.ok, true, copied.message);
  listed = (await service.listCourses()).data.find((entry) => entry.id === course.id);
  assert.equal(listed.materials, 2);

  const removed = await service.assetDelete({ path: uploaded.data.path });
  assert.equal(removed.ok, true, removed.message);
  listed = (await service.listCourses()).data.find((entry) => entry.id === course.id);
  assert.equal(listed.materials, 1);
});

test('uploading the same file name twice is refused', async () => {
  const { service } = await freshService();
  const course = await seedCourse(service);
  const payload = { courseId: course.id, fileName: '第一章课件.pptx', base64: Buffer.from('fake pptx').toString('base64') };

  const first = await service.mediaImport(payload);
  assert.equal(first.ok, true);

  const second = await service.mediaImport(payload);
  assert.equal(second.ok, false);
  assert.equal(second.code, 'duplicate');
  assert.ok(second.message.includes('第一章课件.pptx'));

  const renamed = await service.mediaImport({ ...payload, fileName: '第一章课件(2).pptx' });
  assert.equal(renamed.ok, true, 'a different name still goes through');

  const files = await service.assets({ courseId: course.id });
  assert.equal(files.data.length, 2);
});

test('library folders, display names, move and copy keep file paths intact', async () => {
  const { service } = await freshService();
  const course = await seedCourse(service);
  const file = await service.mediaImport({
    courseId: course.id, fileName: '课件.pdf', base64: Buffer.from('pdf').toString('base64'),
  });

  const initial = await service.library({ courseId: course.id });
  assert.equal(initial.ok, true, initial.message);
  assert.ok(initial.data.folders.some((folder) => folder.name === '讲义PPT'));
  assert.equal(initial.data.files[0].label, '课件.pdf');
  assert.equal(initial.data.files[0].folderId, null);

  const added = await service.libraryFolderAdd({ courseId: course.id, name: '自定义' });
  assert.equal(added.ok, true, added.message);
  const moved = await service.libraryMove({ paths: [file.data.path], folderId: added.data.id });
  assert.equal(moved.ok, true, moved.message);
  assert.equal((await service.library({ courseId: course.id })).data.files[0].folderId, added.data.id);

  const renamed = await service.libraryRename({ path: file.data.path, name: '新版课件.pdf' });
  assert.equal(renamed.ok, true, renamed.message);
  const copied = await service.libraryCopy({ paths: [file.data.path], folderId: null });
  assert.equal(copied.ok, true, copied.message);
  const files = (await service.library({ courseId: course.id })).data.files;
  assert.equal(files.length, 2);
  assert.ok(files.some((item) => item.label === '新版课件.pdf'));
  assert.ok(files.some((item) => item.label === '新版课件 副本.pdf'));
  assert.equal(await fs.readFile(file.data.path, 'utf8'), 'pdf', 'the original path and content are untouched');

  await service.assetDelete({ path: file.data.path });
  assert.equal((await service.library({ courseId: course.id })).data.files.length, 1, 'metadata entry is cleaned up');
});

test('uploading into a selected library folder files it directly', async () => {
  const { service } = await freshService();
  const course = await seedCourse(service);
  const initial = await service.library({ courseId: course.id });
  const folder = initial.data.folders.find((item) => item.name === '讲义PPT');

  const bad = await service.mediaImport({
    courseId: course.id, fileName: '错目录.pdf', base64: Buffer.from('pdf').toString('base64'), folderId: 'f-nonexistent',
  });
  assert.equal(bad.ok, false);
  assert.equal(bad.code, 'folder-not-found');
  assert.equal((await service.library({ courseId: course.id })).data.files.length, 0, 'invalid folder writes no file');

  const unfiled = await service.mediaImport({
    courseId: course.id, fileName: '全部课件.pdf', base64: Buffer.from('a').toString('base64'),
  });
  assert.equal(unfiled.ok, true, unfiled.message);
  const filed = await service.mediaImport({
    courseId: course.id, fileName: '分类课件.pdf', base64: Buffer.from('b').toString('base64'), folderId: folder.id,
  });
  assert.equal(filed.ok, true, filed.message);
  const files = (await service.library({ courseId: course.id })).data.files;
  assert.equal(files.length, 2);
  assert.equal(files.find((item) => item.path === unfiled.data.path).folderId, null);
  assert.equal(files.find((item) => item.path === filed.data.path).folderId, folder.id);
  assert.equal(files.find((item) => item.path === filed.data.path).label, '分类课件.pdf');

  await service.libraryRename({ path: filed.data.path, name: '重命名课件.pdf' });
  const displayClash = await service.mediaImport({
    courseId: course.id, fileName: '重命名课件.pdf', base64: Buffer.from('c').toString('base64'), folderId: folder.id,
  });
  assert.equal(displayClash.ok, false);
  assert.equal(displayClash.code, 'duplicate');
  assert.equal((await service.library({ courseId: course.id })).data.files.length, 2, 'renamed display name still blocks a duplicate upload');
});

test('library folders can be renamed, reordered and deleted without losing files', async () => {
  const { service } = await freshService();
  const course = await seedCourse(service);
  const file = await service.mediaImport({
    courseId: course.id, fileName: '课件.pdf', base64: Buffer.from('pdf').toString('base64'),
  });
  const first = await service.libraryFolderAdd({ courseId: course.id, name: '甲' });
  const second = await service.libraryFolderAdd({ courseId: course.id, name: '乙' });
  assert.equal(first.ok, true);
  assert.equal(second.ok, true);

  await service.libraryMove({ paths: [file.data.path], folderId: second.data.id });
  const renamed = await service.libraryFolderRename({ courseId: course.id, folderId: second.data.id, name: '乙目录' });
  assert.equal(renamed.ok, true, renamed.message);

  const down = await service.libraryFolderMove({ courseId: course.id, folderId: first.data.id, direction: 'down' });
  assert.equal(down.ok, true, down.message);
  const ordered = (await service.library({ courseId: course.id })).data.folders.map((f) => f.name);
  assert.ok(ordered.indexOf('乙目录') < ordered.indexOf('甲'), '甲 moved down below 乙目录');

  const removed = await service.libraryFolderDelete({ courseId: course.id, folderId: second.data.id });
  assert.equal(removed.ok, true, removed.message);
  assert.equal(removed.data.unfiled, 1, 'files in a deleted folder return to 全部');
  const after = (await service.library({ courseId: course.id })).data;
  assert.deepEqual(after.folders.map((f) => f.name), ['微视频', '习题答案', '教学大纲', '任务书', '讲义PPT', '思维导图', '实施计划', '甲']);
  assert.equal(after.files.length, 1);
  assert.equal(after.files[0].folderId, null);
  assert.equal(await fs.readFile(file.data.path, 'utf8'), 'pdf');
});

test('library folder icons can be changed, persisted and validated', async () => {
  const { service } = await freshService();
  const course = await seedCourse(service);
  const folder = await service.libraryFolderAdd({ courseId: course.id, name: '图片资料' });
  assert.equal(folder.ok, true);
  assert.equal(folder.data.icon, 'folder', 'new folders start with the default icon');

  const changed = await service.libraryFolderIcon({ courseId: course.id, folderId: folder.data.id, icon: 'image' });
  assert.equal(changed.ok, true, changed.message);
  assert.equal(changed.data.icon, 'image');

  const listed = (await service.library({ courseId: course.id })).data.folders;
  assert.equal(listed.find((f) => f.id === folder.data.id).icon, 'image', 'icon is returned by library()');

  // Colour-coded file-type icons are accepted too.
  for (const icon of ['word', 'pdf', 'excel', 'ppt', 'txt', 'zip']) {
    const set = await service.libraryFolderIcon({ courseId: course.id, folderId: folder.data.id, icon });
    assert.equal(set.ok, true, `${icon} should be a valid icon: ${set.message}`);
    assert.equal(set.data.icon, icon);
  }

  const bad = await service.libraryFolderIcon({ courseId: course.id, folderId: folder.data.id, icon: 'nope' });
  assert.equal(bad.ok, false);
  assert.equal(bad.code, 'bad-icon');

  const missing = await service.libraryFolderIcon({ courseId: course.id, folderId: 'missing', icon: 'star' });
  assert.equal(missing.ok, false);
  assert.equal(missing.code, 'folder-not-found');
});

test('template library uploads, organises, uses and deletes Word templates', async () => {
  const { service, dataRoot } = await freshService();
  const course = await seedCourse(service);

  const initial = await service.templates();
  assert.equal(initial.ok, true, initial.message);
  assert.ok(initial.data.folders.some((folder) => folder.name === '授课教案'));
  assert.equal(initial.data.files.length, 0);

  const tpl = await service.templateImport({
    fileName: '湘信院教案模板.docx', base64: Buffer.from('word-template').toString('base64'),
  });
  assert.equal(tpl.ok, true, tpl.message);
  assert.ok(tpl.data.path.startsWith(path.join(dataRoot, 'templates')));

  const duplicate = await service.templateImport({
    fileName: '湘信院教案模板.docx', base64: Buffer.from('again').toString('base64'),
  });
  assert.equal(duplicate.ok, false);
  assert.equal(duplicate.code, 'duplicate');

  let view = await service.templates();
  assert.equal(view.data.files.length, 1);
  assert.equal(view.data.files[0].label, '湘信院教案模板.docx');

  const folder = await service.templateFolderAdd({ name: '湘信院专用' });
  assert.equal(folder.ok, true, folder.message);
  assert.equal((await service.templateMove({ paths: [tpl.data.path], folderId: folder.data.id })).ok, true);
  view = await service.templates();
  assert.equal(view.data.files[0].folderId, folder.data.id);

  const renamed = await service.templateRename({ path: tpl.data.path, name: '2026 教案模板.docx' });
  assert.equal(renamed.ok, true, renamed.message);
  view = await service.templates();
  assert.equal(view.data.files[0].label, '2026 教案模板.docx');
  assert.equal(await fs.readFile(tpl.data.path, 'utf8'), 'word-template', 'display rename leaves the file intact');

  const used = await service.templateUse({ path: tpl.data.path, courseId: course.id });
  assert.equal(used.ok, true, used.message);
  assert.ok(used.data.path.startsWith(path.join(dataRoot, 'media', course.id)));
  assert.equal(await fs.readFile(used.data.path, 'utf8'), 'word-template', 'using a template copies it into the course media folder');
  assert.equal((await service.library({ courseId: course.id })).data.files.length, 1, 'the copy shows up in the course library');

  const movedFolder = await service.templateFolderMove({ folderId: folder.data.id, direction: 'up' });
  assert.equal(movedFolder.ok, true);
  const renamedFolder = await service.templateFolderRename({ folderId: folder.data.id, name: '本校模板' });
  assert.equal(renamedFolder.ok, true);
  assert.ok((await service.templates()).data.folders.some((item) => item.name === '本校模板'));

  const deletedFolder = await service.templateFolderDelete({ folderId: folder.data.id });
  assert.equal(deletedFolder.ok, true);
  assert.equal(deletedFolder.data.unfiled, 1, 'templates in a deleted folder return to 全部');

  const deleted = await service.templateDelete({ path: tpl.data.path });
  assert.equal(deleted.ok, true, deleted.message);
  assert.equal((await service.templates()).data.files.length, 0, 'metadata entry is cleaned up');
  assert.equal(await fs.readFile(tpl.data.path, 'utf8').then(() => true).catch(() => false), false, 'the template file is gone');
});

test('uploading into a selected template folder files it directly', async () => {
  const { service } = await freshService();
  const initial = await service.templates();
  const folder = initial.data.folders.find((item) => item.name === '授课教案');

  const bad = await service.templateImport({
    fileName: '错分类.docx', base64: Buffer.from('word').toString('base64'), folderId: 'tpl-nonexistent',
  });
  assert.equal(bad.ok, false);
  assert.equal(bad.code, 'folder-not-found');
  assert.equal((await service.templates()).data.files.length, 0, 'invalid folder writes no file');

  const unfiled = await service.templateImport({
    fileName: '全部模板.docx', base64: Buffer.from('a').toString('base64'),
  });
  assert.equal(unfiled.ok, true, unfiled.message);
  const filed = await service.templateImport({
    fileName: '分类模板.docx', base64: Buffer.from('b').toString('base64'), folderId: folder.id,
  });
  assert.equal(filed.ok, true, filed.message);
  const files = (await service.templates()).data.files;
  assert.equal(files.length, 2);
  assert.equal(files.find((item) => item.path === unfiled.data.path).folderId, null);
  assert.equal(files.find((item) => item.path === filed.data.path).folderId, folder.id);
  assert.equal(files.find((item) => item.path === filed.data.path).label, '分类模板.docx');

  await service.templateRename({ path: filed.data.path, name: '本校模板.docx' });
  const displayClash = await service.templateImport({
    fileName: '本校模板.docx', base64: Buffer.from('c').toString('base64'), folderId: folder.id,
  });
  assert.equal(displayClash.ok, false);
  assert.equal(displayClash.code, 'duplicate');
  assert.equal((await service.templates()).data.files.length, 2, 'renamed display name still blocks a duplicate upload');
});

test('assetSaveAs copies a library file into a chosen folder without touching the original', async () => {
  const { service, dataRoot } = await freshService();
  const course = await seedCourse(service);
  const file = await service.mediaImport({
    courseId: course.id, fileName: '讲义.docx', base64: Buffer.from('lesson').toString('base64'),
  });
  const targetDir = await fs.mkdtemp(path.join(os.tmpdir(), 'lw-saveas-'));

  const first = await service.assetSaveAs({ path: file.data.path, targetDir });
  assert.equal(first.ok, true, first.message);
  assert.equal(path.basename(first.data.path), path.basename(file.data.path).replace(/^[a-z0-9]+-/, ''));
  assert.equal(await fs.readFile(first.data.path, 'utf8'), 'lesson');
  assert.equal(await fs.readFile(file.data.path, 'utf8'), 'lesson', 'the library copy stays');

  const second = await service.assetSaveAs({ path: file.data.path, targetDir });
  assert.equal(second.ok, true, second.message);
  assert.match(path.basename(second.data.path), / \(2\)\.docx$/, 'a repeat save does not overwrite');

  const outside = await service.assetSaveAs({ path: path.join(os.tmpdir(), 'x.txt'), targetDir });
  assert.equal(outside.ok, false);
  assert.equal(outside.code, 'outside-data-root');

  const missing = await service.assetSaveAs({ path: path.join(dataRoot, 'media', 'shared', 'nope.txt'), targetDir });
  assert.equal(missing.ok, false);
  assert.equal(missing.code, 'not-found');
});

test('readAssetText reads library Markdown for print preview and refuses paths outside media', async () => {
  const { service, dataRoot } = await freshService();
  const course = await seedCourse(service);
  const md = '# 第1章\n\n```c\nint main() { return 0; }\n```\n\n$g=9.8$';
  const uploaded = await service.mediaImport({
    courseId: course.id, fileName: '讲义.md', base64: Buffer.from(md, 'utf8').toString('base64'),
  });
  assert.equal(uploaded.ok, true);
  const read = await service.readAssetText({ path: uploaded.data.path });
  assert.equal(read.ok, true);
  assert.equal(read.data.text, md);
  assert.match(read.data.name, /讲义\.md$/);

  const outside = await service.readAssetText({ path: path.join(os.tmpdir(), 'secret.md') });
  assert.equal(outside.ok, false);
  assert.equal(outside.code, 'outside-data-root');
});

test('assetBinary returns base64 with mime for question media and refuses outside or oversized files', async () => {
  const { service, dataRoot } = await freshService();
  const course = await seedCourse(service);
  const png = Buffer.from('89504e470d0a1a0a0000000d49484452', 'hex');
  const uploaded = await service.mediaImport({
    courseId: course.id, fileName: '题干图.png', base64: png.toString('base64'),
  });
  assert.equal(uploaded.ok, true);
  const read = await service.assetBinary({ path: uploaded.data.path });
  assert.equal(read.ok, true);
  assert.equal(read.data.mime, 'image/png');
  assert.equal(read.data.base64, png.toString('base64'));
  assert.match(read.data.name, /题干图\.png$/);

  const outside = await service.assetBinary({ path: path.join(os.tmpdir(), 'secret.png') });
  assert.equal(outside.ok, false);
  assert.equal(outside.code, 'outside-data-root');

  const huge = path.join(dataRoot, 'media', 'shared', 'huge.mp4');
  await fs.mkdir(path.dirname(huge), { recursive: true });
  await fs.writeFile(huge, Buffer.alloc(9 * 1024 * 1024, 1));
  const tooLarge = await service.assetBinary({ path: huge });
  assert.equal(tooLarge.ok, false);
  assert.equal(tooLarge.code, 'too-large');
});

test('readAssetText decodes GB18030/GBK Markdown without mojibake', async () => {
  const { service, dataRoot } = await freshService();
  const course = await seedCourse(service);
  const gbk = Buffer.from(
    '2320b5da3130d5c220cec4bcfeb2d9d7f720a1aaa1aa20bfcebaf3d7f7d2b5b4f0b0b80a0a7c20cce2bac5207c20b4f0b0b8207c0a7c2d2d2d7c2d2d2d7c0a7c20283129207c202a2a412a2a207c0a',
    'hex',
  );
  const expected = '# 第10章 文件操作 —— 课后作业答案\n\n| 题号 | 答案 |\n|---|---|\n| (1) | **A** |\n';
  assert.equal(new TextDecoder('utf8').decode(gbk).includes('\uFFFD'), true);
  const uploaded = await service.mediaImport({
    courseId: course.id, fileName: '第10章_文件操作答案.md', base64: gbk.toString('base64'),
  });
  assert.equal(uploaded.ok, true);
  const read = await service.readAssetText({ path: uploaded.data.path });
  assert.equal(read.ok, true);
  assert.equal(read.data.text, expected);
  assert.equal(read.data.encoding, 'gb18030');
  assert.equal(read.data.text.includes('\uFFFD'), false);

  const bom = Buffer.concat([Buffer.from([0xef, 0xbb, 0xbf]), Buffer.from(expected, 'utf8')]);
  const bomFile = path.join(dataRoot, 'media', 'shared', 'bom.md');
  await fs.mkdir(path.dirname(bomFile), { recursive: true });
  await fs.writeFile(bomFile, bom);
  const bomRead = await service.readAssetText({ path: bomFile });
  assert.equal(bomRead.ok, true);
  assert.equal(bomRead.data.text, expected);
  assert.equal(bomRead.data.encoding, 'utf-8');
});

test('exportPdfFromHtml generates a named PDF and validates input', async () => {
  const { service } = await freshService();
  const empty = await service.exportPdfFromHtml({ html: '   ' });
  assert.equal(empty.ok, false);
  assert.equal(empty.code, 'invalid-input');
  const huge = await service.exportPdfFromHtml({ html: 'x'.repeat(13 * 1024 * 1024) });
  assert.equal(huge.ok, false);
  assert.equal(huge.code, 'too-large');
  const made = await service.exportPdfFromHtml({
    html: '<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><title>第10章_文件操作答案</title><style>@page { size: A4; margin: 18mm; }</style></head><body><h1>第10章 文件操作</h1><p>中文测试</p></body></html>',
    fileName: '第10章_文件操作答案.md',
  });
  if (made.ok) {
    assert.equal(made.data.fileName, '第10章_文件操作答案.pdf');
    assert.equal(Buffer.from(made.data.base64, 'base64').subarray(0, 4).toString('ascii'), '%PDF');
    await fs.access(made.data.path);
  } else {
    assert.equal(made.code, 'unsupported-platform');
  }
});

test('listPacks exposes the three builtin packs', async () => {
  const { service } = await freshService();
  const { data: packs } = await service.listPacks();
  assert.deepEqual(packs.map((pack) => pack.id), ['practical-training', 'undergrad-lecture', 'vocational-task-driven']);
});

test('addNode persists and returns the updated course', async () => {
  const { service } = await freshService();
  const course = await seedCourse(service);
  const r = await service.addNode({
    courseId: course.id,
    parentId: null,
    title: '第1章 概述',
    baseRevision: course.revision,
  });
  assert.equal(r.ok, true);
  assert.equal(r.data.nodes.length, 1);
  assert.equal(r.data.revision, course.revision + 1);
  assert.equal(r.data.nodes[0].title, '第1章 概述');
});

test('updateNode persists articlePreset and HTML export uses the chosen template', async () => {
  const { service } = await freshService();
  const course = await seedCourse(service);
  const added = await service.addNode({ courseId: course.id, parentId: null, title: '第1章 排版', baseRevision: course.revision });
  const nodeId = added.data.nodes[0].id;
  const updated = await service.updateNode({
    courseId: course.id,
    nodeId,
    patch: { contentHtml: '<h1>标题</h1><p>首段导语</p><h2>小节</h2>', articlePreset: 'campus' },
    baseRevision: added.data.revision,
  });
  assert.equal(updated.ok, true);
  assert.equal(updated.data.nodes[0].articlePreset, 'campus');

  const invalid = await service.updateNode({
    courseId: course.id,
    nodeId,
    patch: { articlePreset: 'not-a-template' },
    baseRevision: updated.data.revision,
  });
  assert.equal(invalid.ok, true);
  assert.equal(invalid.data.nodes[0].articlePreset, '');

  const paper = await service.updateNode({
    courseId: course.id,
    nodeId,
    patch: { articlePreset: 'campus' },
    baseRevision: invalid.data.revision,
  });
  assert.equal(paper.ok, true);
  const outDir = await fs.mkdtemp(path.join(os.tmpdir(), 'lw-article-export-'));
  const exported = await service.exportDocument({ courseId: course.id, scope: 'node', nodeId, format: 'html', targetDir: outDir });
  assert.equal(exported.ok, true);
  const html = await fs.readFile(exported.data.path, 'utf8');
  assert.match(html, /border-left:4px solid #2563eb/);
  assert.match(html, /border-bottom:2px solid #2563eb/);
  await fs.rm(outDir, { recursive: true, force: true });
});

test('updateNode persists the key-point marker on a node', async () => {
  const { service } = await freshService();
  const course = await seedCourse(service);
  const added = await service.addNode({
    courseId: course.id,
    parentId: null,
    title: '第1章 重点',
    baseRevision: course.revision,
  });
  const nodeId = added.data.nodes[0].id;
  const marked = await service.updateNode({
    courseId: course.id,
    nodeId,
    patch: { keyPoint: true },
    baseRevision: added.data.revision,
  });
  assert.equal(marked.ok, true, marked.message);
  assert.equal(marked.data.nodes[0].keyPoint, true);

  const reread = await service.getCourse({ courseId: course.id });
  assert.equal(reread.data.course.nodes[0].keyPoint, true);

  const cleared = await service.updateNode({
    courseId: course.id,
    nodeId,
    patch: { keyPoint: false },
    baseRevision: marked.data.revision,
  });
  assert.equal(cleared.ok, true, cleared.message);
  assert.equal(cleared.data.nodes[0].keyPoint, false);
});

test('setNodeHours spreads chapter hours across child sections and keeps the total', async () => {
  const { service } = await freshService();
  const course = await seedCourse(service);
  const chapter = await service.addNode({
    courseId: course.id,
    parentId: null,
    title: '第1章',
    baseRevision: course.revision,
  });
  const chapterId = chapter.data.nodes[0].id;
  const first = await service.addNode({
    courseId: course.id,
    parentId: chapterId,
    title: '1.1 概述',
    hours: 2,
    baseRevision: chapter.data.revision,
  });
  const second = await service.addNode({
    courseId: course.id,
    parentId: chapterId,
    title: '1.2 进阶',
    hours: 3,
    baseRevision: first.data.revision,
  });
  const set = await service.setNodeHours({
    courseId: course.id,
    nodeId: chapterId,
    hours: 10,
    baseRevision: second.data.revision,
  });
  assert.equal(set.ok, true, set.message);
  const updatedChapter = set.data.nodes[0];
  assert.equal(updatedChapter.hoursOverride, 10);
  assert.deepEqual(
    updatedChapter.children.map((child) => child.hours),
    [4, 6],
  );
  assert.equal(updatedChapter.children.reduce((sum, child) => sum + child.hours, 0), 10);

  const sectionUpdate = await service.setNodeHours({
    courseId: course.id,
    nodeId: updatedChapter.children[0].id,
    hours: 7,
    baseRevision: set.data.revision,
  });
  assert.equal(sectionUpdate.ok, true, sectionUpdate.message);
  assert.equal(sectionUpdate.data.nodes[0].children[0].hours, 7);
});

test('builtin packs allow children at 1.1 -> 1.1.1, 1.1.2 but refuse a fourth level', async () => {
  const { service } = await freshService();
  const course = await seedCourse(service);
  const withChapter = await service.addNode({ courseId: course.id, parentId: null, title: '第1章', baseRevision: course.revision });
  const chapterId = withChapter.data.nodes[0].id;
  const withSection = await service.addNode({ courseId: course.id, parentId: chapterId, title: '1.1 概述', hours: 2, baseRevision: withChapter.data.revision });
  const sectionId = withSection.data.nodes[0].children[0].id;
  const withFirst = await service.addNode({ courseId: course.id, parentId: sectionId, title: '1.1.1 第一点', baseRevision: withSection.data.revision });
  assert.equal(withFirst.ok, true, '章节式内置包 supports a third numbered level');
  const section = withFirst.data.nodes[0].children[0];
  assert.equal(section.hours, 2, 'adding sub-points does not change the section hours');
  assert.equal(section.children.length, 1);
  assert.equal(section.children[0].levelKey, 'knowledge-point');
  assert.equal(section.children[0].order, 1);
  const withSecond = await service.addNode({ courseId: course.id, parentId: sectionId, title: '1.1.2 第二点', baseRevision: withFirst.data.revision });
  assert.equal(withSecond.ok, true);
  const children = withSecond.data.nodes[0].children[0].children;
  assert.deepEqual(children.map((node) => node.title), ['1.1.1 第一点', '1.1.2 第二点']);
  assert.deepEqual(children.map((node) => node.order), [1, 2]);
  const tooDeep = await service.addNode({ courseId: course.id, parentId: children[0].id, title: '第四级', baseRevision: withSecond.data.revision });
  assert.equal(tooDeep.ok, false);
  assert.equal(tooDeep.code, 'max-depth');
  assert.match(tooDeep.message, /最多三级/);
  const appended = await service.appendNode({ courseId: course.id, nodeId: children[0].id, title: '1.1.3 同级追加', baseRevision: withSecond.data.revision });
  assert.equal(appended.ok, true);
  const list = appended.data.nodes[0].children[0].children;
  assert.deepEqual(list.map((node) => node.title), ['1.1.1 第一点', '1.1.3 同级追加', '1.1.2 第二点']);
  assert.deepEqual(list.map((node) => node.order), [1, 2, 3]);
  assert.equal(list[1].levelKey, 'knowledge-point', 'right-click append stays on the same level');
});

test('stale baseRevision returns conflict with current data', async () => {
  const { service } = await freshService();
  const course = await seedCourse(service);
  await service.addNode({ courseId: course.id, parentId: null, title: '第1章', baseRevision: course.revision });
  const r = await service.addNode({ courseId: course.id, parentId: null, title: '第2章', baseRevision: course.revision });
  assert.equal(r.ok, false);
  assert.equal(r.code, 'revision-conflict');
  assert.equal(r.data.revision, course.revision + 1);
});

test('unknown value keys survive a patch from an older pack', async () => {
  const { service, dataRoot } = await freshService();
  const course = await seedCourse(service);
  const { data: withNode } = await service.addNode({
    courseId: course.id,
    parentId: null,
    title: '第1章',
    baseRevision: course.revision,
  });
  const { data: withArtifact } = await service.upsertArtifact({
    courseId: course.id,
    kind: 'case',
    anchorNodeId: withNode.nodes[0].id,
    baseRevision: withNode.revision,
  });
  const artifactId = withArtifact.artifacts[0].id;

  const file = path.join(dataRoot, 'courses', `${course.id}.json`);
  const stored = JSON.parse(await fs.readFile(file, 'utf8'));
  stored.artifacts[0].values = { 'legacy.field': { kind: 'text', value: '旧字段' } };
  await fs.writeFile(file, JSON.stringify(stored, null, 2), 'utf8');

  const patched = await service.patchArtifactValues({
    courseId: course.id,
    artifactId,
    values: { 'focus.value': { kind: 'text', value: '新内容' } },
    baseRevision: stored.revision,
  });
  assert.equal(patched.ok, true);
  const after = JSON.parse(await fs.readFile(file, 'utf8'));
  assert.equal(after.artifacts[0].values['legacy.field'].value, '旧字段');
  assert.equal(after.artifacts[0].values['focus.value'].value, '新内容');
});

test('removing a node keeps its artifacts as free documents', async () => {
  const { service } = await freshService();
  const course = await seedCourse(service);
  const { data: withNode } = await service.addNode({
    courseId: course.id,
    parentId: null,
    title: '第1章',
    baseRevision: course.revision,
  });
  const nodeId = withNode.nodes[0].id;
  const { data: withArtifact } = await service.upsertArtifact({
    courseId: course.id,
    kind: 'case',
    anchorNodeId: nodeId,
    baseRevision: withNode.revision,
  });
  const removed = await service.removeNode({ courseId: course.id, nodeId, baseRevision: withArtifact.revision });
  assert.equal(removed.ok, true);
  assert.equal(removed.data.nodes.length, 0);
  assert.equal(removed.data.artifacts.length, 1);
  assert.equal(removed.data.artifacts[0].anchorNodeId, null);
});

test('section hours roll into the total and progress counts sections', async () => {
  const { service } = await freshService();
  const course = await seedCourse(service);
  const { data: withChapter } = await service.addNode({
    courseId: course.id,
    parentId: null,
    title: '第1章',
    baseRevision: course.revision,
  });
  const chapterId = withChapter.nodes[0].id;
  const { data: withSection } = await service.addNode({
    courseId: course.id,
    parentId: chapterId,
    title: '1.1 概述',
    hours: 2,
    baseRevision: withChapter.revision,
  });
  const section = withSection.nodes[0].children[0];
  assert.equal(section.hours, 2);
  assert.equal(section.children.length, 0, 'a section is the leaf unit');

  const { data: progress } = await service.progress({ courseId: course.id });
  assert.equal(progress.lessons, 1, 'one section = one unit');
  assert.equal(progress.done, 0);
  assert.equal(progress.totalHours, 2);
});

test('getCourse returns the course with its pack and total hours', async () => {
  const { service } = await freshService();
  const course = await seedCourse(service);
  const { data } = await service.getCourse({ courseId: course.id });
  assert.equal(data.course.id, course.id);
  assert.equal(data.pack.id, 'undergrad-lecture');
  assert.equal(data.totalHours, 0);
});

test('listCourses reports course-document progress: files count as done, section fill is proportional', async () => {
  const { service } = await freshService();
  const course = await seedCourse(service);
  const slots = (await service.getCourse({ courseId: course.id })).data.pack.artifacts.length;
  const oneSlot = Math.round((1 / slots) * 10000) / 10000;
  let listed = await service.listCourses();
  assert.equal(listed.data[0].docProgress, 0);
  assert.equal('docFilled' in listed.data[0], false);

  const media = await service.mediaImport({ courseId: course.id, fileName: '教学实施方案.docx', base64: Buffer.from('doc').toString('base64') });
  const set = await service.setArtifactFile({ courseId: course.id, kind: 'plan', path: media.data.path, baseRevision: course.revision });
  listed = await service.listCourses();
  assert.ok(Math.abs(listed.data[0].docProgress - oneSlot) < 1e-9, 'one document slot with a file counts as done');

  const cleared = await service.setArtifactFile({ courseId: course.id, kind: 'plan', path: null, baseRevision: set.data.revision });
  const plan = cleared.data.artifacts.find((a) => a.kind === 'plan' && !a.anchorNodeId);
  const patched = await service.patchArtifactValues({ courseId: course.id, artifactId: plan.id, values: { basic: '概述', 'goals.value': '目标' }, baseRevision: cleared.data.revision });
  listed = await service.listCourses();
  assert.ok(Math.abs(listed.data[0].docProgress - Math.round((0.5 / slots) * 10000) / 10000) < 1e-9, '2 of 4 plan sections filled = half a slot');

  await service.patchArtifactValues({ courseId: course.id, artifactId: plan.id, values: { design: '设计', assess: '考核' }, baseRevision: patched.data.revision });
  listed = await service.listCourses();
  assert.ok(Math.abs(listed.data[0].docProgress - oneSlot) < 1e-9, 'the whole plan filled = one full slot');
});

test('a linked file that is gone from disk no longer counts toward progress', async () => {
  const { service } = await freshService();
  const course = await seedCourse(service);
  const slots = (await service.getCourse({ courseId: course.id })).data.pack.artifacts.length;
  const oneSlot = Math.round((1 / slots) * 10000) / 10000;
  const media = await service.mediaImport({ courseId: course.id, fileName: '教学实施方案.docx', base64: Buffer.from('doc').toString('base64') });
  await service.setArtifactFile({ courseId: course.id, kind: 'plan', path: media.data.path, baseRevision: course.revision });
  assert.ok(Math.abs((await service.listCourses()).data[0].docProgress - oneSlot) < 1e-9);
  await fs.rm(media.data.path, { force: true });
  assert.equal((await service.listCourses()).data[0].docProgress, 0);
});

test('deleting a library file clears every course-document link to it', async () => {
  const { service } = await freshService();
  const course = await seedCourse(service);
  const media = await service.mediaImport({ courseId: course.id, fileName: '教案.docx', base64: Buffer.from('x').toString('base64') });
  const first = await service.setArtifactFile({ courseId: course.id, kind: 'plan', path: media.data.path, baseRevision: course.revision });
  await service.setArtifactFile({ courseId: course.id, kind: 'case', path: media.data.path, baseRevision: first.data.revision });
  assert.equal((await service.assetDelete({ path: media.data.path })).ok, true);
  const got = await service.getCourse({ courseId: course.id });
  assert.equal(got.data.course.artifacts.some((a) => a.file), false, 'no artifact points at the deleted file anymore');
  assert.equal((await service.listCourses()).data[0].docProgress, 0);
});

test('getCourse reports document files that are missing on disk', async () => {
  const { service } = await freshService();
  const course = await seedCourse(service);
  const media = await service.mediaImport({ courseId: course.id, fileName: '教学实施方案.docx', base64: Buffer.from('doc').toString('base64') });
  const set = await service.setArtifactFile({ courseId: course.id, kind: 'plan', path: media.data.path, baseRevision: course.revision });
  const plan = set.data.artifacts.find((a) => a.kind === 'plan' && !a.anchorNodeId);
  assert.deepEqual((await service.getCourse({ courseId: course.id })).data.missingFileIds, []);
  await fs.rm(media.data.path, { force: true });
  assert.deepEqual((await service.getCourse({ courseId: course.id })).data.missingFileIds, [plan.id]);
});

test('setArtifactFile links a course document to a file in its media folder and can clear it', async () => {
  const { service } = await freshService();
  const course = await seedCourse(service);
  const media = await service.mediaImport({
    courseId: course.id, fileName: '教学实施方案.docx', base64: Buffer.from('doc').toString('base64'),
  });
  const set = await service.setArtifactFile({ courseId: course.id, kind: 'plan', path: media.data.path, baseRevision: course.revision });
  assert.equal(set.ok, true, set.message);
  const doc = set.data.artifacts.find((a) => a.kind === 'plan' && !a.anchorNodeId);
  assert.equal(doc.file.path, path.resolve(media.data.path));
  assert.equal(doc.file.name, '教学实施方案.docx');
  assert.equal(doc.file.size, 3);
  assert.match(doc.file.attachedAt, /^\d{4}-/);

  const stale = await service.setArtifactFile({ courseId: course.id, kind: 'plan', path: media.data.path, baseRevision: course.revision });
  assert.equal(stale.code, 'revision-conflict');

  const cleared = await service.setArtifactFile({ courseId: course.id, kind: 'plan', path: null, baseRevision: set.data.revision });
  assert.equal(cleared.ok, true);
  assert.equal(cleared.data.artifacts.find((a) => a.kind === 'plan' && !a.anchorNodeId).file, undefined);
});

test('setArtifactFile refuses a path outside this course media folder or a missing file', async () => {
  const { service, dataRoot } = await freshService();
  const course = await seedCourse(service);
  const escape = await service.setArtifactFile({ courseId: course.id, kind: 'plan', path: path.join(dataRoot, 'index.json'), baseRevision: course.revision });
  assert.equal(escape.ok, false);
  assert.equal(escape.code, 'outside-media');
  const missing = await service.setArtifactFile({ courseId: course.id, kind: 'plan', path: path.join(dataRoot, 'media', course.id, 'nope.docx'), baseRevision: course.revision });
  assert.equal(missing.ok, false);
  assert.equal(missing.code, 'file-missing');
  const unknown = await service.setArtifactFile({ courseId: course.id, kind: 'nope', path: null, baseRevision: course.revision });
  assert.equal(unknown.ok, false);
  assert.equal(unknown.code, 'unknown-kind');
});

test('safe guards reject path traversal in courseId, packId and overflow hours', async () => {
  const { service, dataRoot } = await freshService();
  const course = await seedCourse(service);
  const outside = path.join(path.dirname(dataRoot), 'should-not-exist');

  // courseId traversal cannot read/write outside dataRoot/courses.
  const badGet = await service.getCourse({ courseId: '../../../outside' });
  assert.equal(badGet.ok, false);
  const badMedia = await service.mediaImport({ courseId: '../../../outside', fileName: 'a.png', base64: 'AAAA' });
  assert.equal(badMedia.ok, false);
  assert.equal(badMedia.code, 'invalid-input');
  assert.equal(await fs.stat(outside).then(() => true).catch(() => false), false);

  // pack.id with slashes is rejected by validatePack / resolvePack.
  const badPack = await service.savePack({ pack: { id: '../../evil', name: 'bad', levels: [{ key: 'c', name: '章' }], artifacts: [] } });
  assert.equal(badPack.ok, false);
  assert.equal((await service.getPack({ packId: '../../evil' })).ok, false);

  // Node prose is sanitised and excessive hours are capped.
  const node = course.nodes?.[0];
  if (node) {
    const patched = await service.updateNode({
      courseId: course.id,
      nodeId: node.id,
      patch: { contentHtml: '<p>ok</p><script>alert(1)</script><img src=x onerror=alert(1)>', hoursOverride: 1e9 },
      baseRevision: course.revision,
    });
    assert.equal(patched.ok, true, patched.message);
    const html = patched.data.nodes?.[0]?.contentHtml;
    assert.equal(html, '<p>ok</p><img src="x">');
  }
  const huge = await service.setNodeHours({ courseId: course.id, nodeId: 'chapter-1', hours: 1e9, baseRevision: course.revision });
  assert.equal(huge.ok, false);
});

test('templateexport downloads a copy with its display name and refuses paths outside the template library', async () => {
  const { service, dataRoot } = await freshService();
  const bytes = Buffer.from('template-binary-content');
  const imported = await service.templateImport({ fileName: '课程教学总结模板.docx', base64: bytes.toString('base64') });
  assert.equal(imported.ok, true, imported.message);
  const exported = await runLessonAction(service, 'templateexport', { path: imported.data.path });
  assert.equal(exported.ok, true, exported.message);
  assert.equal(exported.data.fileName, '课程教学总结模板.docx');
  assert.equal(Buffer.from(exported.data.base64, 'base64').equals(bytes), true);
  assert.equal(exported.data.size, bytes.length);

  const outside = await service.templateExport({ path: path.join(dataRoot, 'outside.docx') });
  assert.equal(outside.ok, false);
  assert.equal(outside.code, 'outside-data-root');
  const hidden = await service.templateExport({ path: path.join(dataRoot, 'templates', '.templates.json') });
  assert.equal(hidden.ok, false);
});

test('optional host adapters inject model config and save dialog without changing DSH defaults', async () => {
  const dataRoot = await fs.mkdtemp(path.join(os.tmpdir(), 'lw-host-'));
  const store = new Store({ dataRoot });
  const picked = [];
  const service = new LessonService({
    store,
    bundleDir,
    dataRoot,
    modelConfig: { baseUrl: 'https://example.test/v1', apiKey: 'host-key', model: 'wb-model', temperature: 0.4 },
    saveDialog: async (args) => {
      picked.push(args);
      return path.join(dataRoot, 'picked', args.fileName);
    },
  });
  await service.init();

  const info = await service.securitySettings({ op: 'get' });
  assert.equal(info.ok, true);
  assert.equal(info.data.modelConfigured, true);
  assert.equal(info.data.modelUrlMasked, 'https://example.test/v1');
  assert.equal(info.data.modelName, 'wb-model');

  const course = await seedCourse(service);
  const imported = await service.mediaImport({
    courseId: course.id,
    fileName: '讲义.txt',
    base64: Buffer.from('三尺讲台', 'utf8').toString('base64'),
  });
  assert.equal(imported.ok, true, imported.message);
  const saved = await service.assetSaveAs({ path: imported.data.path });
  assert.equal(saved.ok, true, saved.message);
  assert.equal(saved.data.name, '讲义.txt');
  assert.equal(await fs.readFile(saved.data.path, 'utf8'), '三尺讲台');
  assert.equal(picked.length, 1);
  assert.equal(picked[0].fileName, '讲义.txt');

  // DSH default service has no injected adapters and keeps its original configuration shape.
  const def = new LessonService({ store, bundleDir, dataRoot });
  assert.equal(def.modelConfig, null);
  assert.equal(def.saveDialog, null);
});

test('exam durationMinutes and totalScore persist, survive partial updates and appear in exports', async () => {
  const { service } = await freshService();
  const course = await seedCourse(service);
  const created = await service.upsertAssignment({
    courseId: course.id,
    patch: {
      title: '期末试卷',
      kind: 'exam',
      durationMinutes: 120,
      totalScore: 100,
      questions: [
        { id: 'e1', kind: 'choice', stem: '下列说法正确的是（　）', options: ['甲', '乙'], answer: 'A', score: 4 },
        { id: 'e2', kind: 'short', stem: '简述原理。', answer: '要点', score: 6 },
      ],
    },
    baseRevision: course.revision,
  });
  assert.equal(created.ok, true, created.message);
  const assignment = created.data.assignmentLibrary[0];
  assert.equal(assignment.durationMinutes, 120);
  assert.equal(assignment.totalScore, 100);

  const exported = await service.exportHomework({ courseId: course.id, libraryId: assignment.id, mode: 'student', format: 'html' });
  assert.equal(exported.ok, true, exported.message);
  const html = await fs.readFile(exported.data.path, 'utf8');
  assert.ok(html.includes('满分：100 分　时间：120 分钟'), 'declared total score and exam duration appear on the paper header');

  const renamed = await service.upsertAssignment({
    courseId: course.id,
    assignmentId: assignment.id,
    patch: { title: '期末试卷（修订）' },
    baseRevision: created.data.revision,
  });
  assert.equal(renamed.ok, true, renamed.message);
  const kept = renamed.data.assignmentLibrary.find((item) => item.id === assignment.id);
  assert.equal(kept.durationMinutes, 120);
  assert.equal(kept.totalScore, 100);

  const legacy = await service.upsertAssignment({
    courseId: course.id,
    patch: {
      title: '旧试卷',
      kind: 'exam',
      questions: [
        { id: 'l1', kind: 'choice', stem: '旧题（　）', options: ['甲', '乙'], answer: 'A', score: 2 },
        { id: 'l2', kind: 'short', stem: '简答。', answer: '要点', score: 3 },
      ],
    },
    baseRevision: renamed.data.revision,
  });
  assert.equal(legacy.ok, true, legacy.message);
  const legacyExport = await service.exportHomework({
    courseId: course.id, libraryId: legacy.data.assignmentLibrary[legacy.data.assignmentLibrary.length - 1].id,
    mode: 'student', format: 'html',
  });
  const legacyHtml = await fs.readFile(legacyExport.data.path, 'utf8');
  assert.ok(legacyHtml.includes('满分：5 分　时间：120 分钟'), 'legacy exams keep score-sum and 120-minute defaults');
});

test('blank questions with legacy answer arrays export their answer keys and hide them for students', async () => {
  const { service } = await freshService();
  const course = await seedCourse(service);
  const created = await service.upsertAssignment({
    courseId: course.id,
    patch: {
      title: '填空题答案兼容',
      kind: 'exam',
      questions: [
        { id: 'b1', kind: 'blank', stem: '设 x=1，则 x+1=【1】。', answer: ['2'], explain: '1+1=2', score: 2 },
        { id: 'b2', kind: 'blank', stem: '两空：甲【1】、乙【2】。', answers: ['A', 'B'], score: 2 },
      ],
    },
    baseRevision: course.revision,
  });
  assert.equal(created.ok, true, created.message);
  const libraryId = created.data.assignmentLibrary[0].id;

  const teacher = await service.exportHomework({ courseId: course.id, libraryId, mode: 'teacher', format: 'html' });
  assert.equal(teacher.ok, true, teacher.message);
  const teacherHtml = await fs.readFile(teacher.data.path, 'utf8');
  assert.ok(teacherHtml.includes('答案：2'), 'legacy answer array is exported');
  assert.ok(teacherHtml.includes('答案：A；B'), 'modern answers array still works');

  const student = await service.exportHomework({ courseId: course.id, libraryId, mode: 'student', format: 'html' });
  const studentHtml = await fs.readFile(student.data.path, 'utf8');
  assert.ok(!studentHtml.includes('答案：2'), 'student copy strips legacy answer array');
  assert.ok(!studentHtml.includes('答案：A；B'), 'student copy strips answers array');
});
