import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  formatChaoxingQuestions,
  formatChaoxingAssignments,
  chaoxingDocx,
  CHAOXING_MAX_QUESTIONS,
} from '../lib/chaoxing.js';
import { officeToHtml } from '../lib/docx.js';
import { unzipEntries } from '../lib/archive.js';
import { Store } from '../lib/store.js';
import { LessonService } from '../lib/service.js';
import { runLessonAction } from '../lib/actions.js';

const bundleDir = fileURLToPath(new URL('..', import.meta.url));

test('formatChaoxingQuestions follows the recommended Word template for all basic kinds', () => {
  const questions = [
    {
      kind: 'choice', stem: '关于《花间集》说法错误的是（   ）',
      options: ['作者是赵崇佐', '收录当时流行歌曲歌词', '针砭时弊', '内容是美女与爱情'],
      answer: 'C', difficulty: '中', explain: '花间集的答案解析',
      knowledge: '知识点1；知识点2', score: 2,
    },
    {
      kind: 'choice', stem: '关于苏东坡《八声甘州》说法正确的是？',
      options: ['儿女的柔情', '长调', '开阔博大', '既有诗的美感，也有词的美感'],
      answer: 'A，B，C', score: 4,
    },
    { kind: 'blank', stem: '中国诗经的写作方式不包括__、___、____。', answers: ['赋', '比', '兴'], score: 3 },
    { kind: 'judge', stem: '多音节是中国语言文化的特性。', answer: 'true' },
    { kind: 'short', stem: '玻色子和费米子的自旋量子数有什么特点?', answer: '费米子半整数；玻色子整数', score: 5 },
    { kind: 'short', label: '名词解释', stem: '请解释塞曼效应', answer: '光谱线在磁场中分裂' },
  ];
  const { text, count, warnings } = formatChaoxingQuestions(questions);
  assert.equal(count, 6);
  assert.deepEqual(warnings, []);
  assert.equal(text, [
    '1.【单选题】关于《花间集》说法错误的是（   ）（2分）',
    'A.作者是赵崇佐',
    'B.收录当时流行歌曲歌词',
    'C.针砭时弊',
    'D.内容是美女与爱情',
    '答案：C',
    '难易程度：中',
    '答案解析：花间集的答案解析',
    '知识点：知识点1；知识点2',
    '',
    '2.【多选题】关于苏东坡《八声甘州》说法正确的是？（4分）',
    'A.儿女的柔情',
    'B.长调',
    'C.开阔博大',
    'D.既有诗的美感，也有词的美感',
    '答案：A，B，C',
    '',
    '3.【填空题】中国诗经的写作方式不包括__、___、____。（3分）',
    '答案：赋；比；兴',
    '',
    '4.【判断题】多音节是中国语言文化的特性。',
    '答案：对',
    '',
    '5.【简答题】玻色子和费米子的自旋量子数有什么特点?（5分）',
    '答案：费米子半整数；玻色子整数',
    '',
    '6.【名词解释】请解释塞曼效应',
    '答案：光谱线在磁场中分裂',
  ].join('\n'));
});

test('group questions render as {{ ... }} blocks with numbered sub-questions', () => {
  const { text, count, warnings } = formatChaoxingQuestions([{
    kind: 'group', stem: 'People often say that the Englishman’s home is his castle.', knowledge: '大题知识点',
    children: [
      {
        kind: 'choice', stem: 'What will James do tomorrow?',
        options: ['Watch a TV program.', 'Give a talk.', 'Write a report.'],
        answer: 'B', knowledge: '小题知识点', score: 2,
      },
      { kind: 'judge', stem: 'The passage is about British homes.', answer: 'true' },
    ],
  }]);
  assert.equal(count, 1);
  assert.deepEqual(warnings, []);
  assert.equal(text, [
    '1.{{【阅读理解】People often say that the Englishman’s home is his castle.',
    '知识点：大题知识点',
    '1.What will James do tomorrow?（2分） 答案：B',
    'A.Watch a TV program.',
    'B.Give a talk.',
    'C.Write a report.',
    '知识点：小题知识点',
    '2.The passage is about British homes. 答案：对}}',
  ].join('\n'));
});

test('formatChaoxingQuestions sanitises code fences, stray braces and reports problems', () => {
  const { text, warnings } = formatChaoxingQuestions([
    { kind: 'short', stem: '```js\nconst a = 1;\n```\n求 a 的值 {{注意}}', answer: '1' },
    { kind: 'blank', stem: '牛顿第二定律公式是', answers: ['F=ma'] },
    { kind: 'choice', stem: '选哪一个', options: ['相同', '相同', ''], answer: 'Z' },
    { kind: 'judge', stem: '没有答案的判断题' },
  ]);
  assert.match(text, /1\.【简答题】const a = 1;\n求 a 的值 ｛｛注意｝｝/);
  assert.match(text, /2\.【填空题】牛顿第二定律公式是____/);
  assert.equal(text.includes('```'), false);
  assert.match(text, /3\.【单选题】选哪一个\nA\.相同\nB\.相同/);
  assert.ok(warnings.some((w) => w.includes('下划线作答处')));
  assert.ok(warnings.some((w) => w.includes('空白选项')));
  assert.ok(warnings.some((w) => w.includes('重复选项')));
  assert.ok(warnings.some((w) => w.includes('第 3 题缺少正确答案')));
  assert.ok(warnings.some((w) => w.includes('第 4 题缺少正确答案')));
});

test('程序改错 keeps its custom type marker and code lines are not parsed as options', () => {
  const stem = [
    '/*----------------------------------',
    '【程序改错】',
    '题目：函数fun的功能是求矩阵（二维数组）a[N][N]中每行的最小值，',
    '结果存放到数组b中。',
    '例如：若',
    'A.= {{1,4,3,2},{8,5,5,7},{11,10,12,9},{13,16,14,15}}',
    '   则结果应为1,5,9,13。',
    '   --------------------------*/',
    '   #include',
    '   #define N 4',
    '   void fun(int a[][N], int b[])',
    '   {',
    '     int i,j;',
    '     for (i=0; i<N; i++)',
  ].join('\n');
  const { text, warnings } = formatChaoxingQuestions([{
    kind: 'short', stem, answer: '（1）for (i=0; i<N; i++) 应改为 for (i=0; i<N; i++)', score: 10,
  }]);
  const lines = text.split('\n');
  assert.match(lines[0], /^1\.【程序改错】\/\*-/);
  assert.equal(text.includes('【程序改错】\n'), false);
  assert.match(text, /\n\u2060A\.= ｛｛1,4,3,2\}/);
  assert.match(text, /\n答案：（1）for \(i=0; i<N; i\+\+\)/);
  assert.deepEqual(warnings, []);

  // The Word file folds indented code lines into one paragraph so Chaoxing
  // cannot mistake "a = ..." / "b);" for options.
  const xml = unzipEntries(chaoxingDocx(text)).get('word/document.xml').toString('utf8');
  assert.equal((xml.match(/<w:p>/g) ?? []).length, 3);
  assert.match(xml, /<w:br\/>/);
  assert.match(xml, /\u2060A\.= ｛｛1,4,3,2/);
});

test('程序改错 uses 答案解析 as 答案 when no explicit answer exists', () => {
  const { text, warnings } = formatChaoxingQuestions([{
    kind: 'short',
    stem: [
      '/*-------------------------------------------------------',
      '【程序改错】',
      '题目：函数fun的功能是求矩阵a[N][N]中每行的最小值，结果存放到数组b中。',
      '例如：若',
      'a = {{1,4,3,2},{8,6,5,7},{11,10,12,9},{13,16,14,15}}',
      'int main(        )',
      'fun(a,',
      'b);',
      'printf("%d,", b[i]);',
      '}',
    ].join('\n'),
    explain: '每行最小值必须在该行内寻找。第1处应把第i行的首元素a[i][0]作为最小值初值；第2处j应从1遍历到N-1',
  }]);
  assert.match(text, /^1\.【程序改错】\/\*-/);
  // No continuation line may start with an option letter: Chaoxing would read A / B.
  assert.equal(text.split('\n').slice(1).some((line) => /^[A-Ha-h]\s*[=;.)）]/.test(line)), false);
  assert.match(text, /\n\u2060a = ｛｛1,4,3,2\}/);
  assert.match(text, /\n\u2060b\);/);
  assert.match(text, /\n答案：每行最小值必须在该行内寻找。第1处应把第i行的首元素a\[i\]\[0\]作为最小值初值；第2处j应从1遍历到N-1$/);
  assert.equal(text.includes('答案解析：'), false);
  assert.deepEqual(warnings, []);
});

test('multi-line answers and explanations keep line breaks', () => {
  const { text, warnings } = formatChaoxingQuestions([
    { kind: 'short', stem: '输入一个3×3矩阵，求主对角线和副对角线元素之和。', explain: '#include\nint main( )\n{\n  int a = 1;\n  return 0;\n}' },
    { kind: 'short', stem: '写出程序', answer: '#include\nint main()\n{\n  return 0;\n}', explain: '要点一\n要点二' },
  ]);
  assert.deepEqual(warnings, []);
  assert.match(text, /答案：#include\n\u2060int main\( \)\n\u2060\{\n\u2060int a = 1;\n\u2060return 0;\n\u2060\}/);
  assert.match(text, /\n答案：#include\n\u2060int main\(\)\n\u2060\{\n\u2060return 0;\n\u2060\}\n答案解析：要点一\n\u2060要点二$/);
});

test('formatChaoxingAssignments numbers questions continuously and warns above 1000', () => {
  const one = { kind: 'judge', stem: '判断', answer: 'false' };
  const many = Array.from({ length: CHAOXING_MAX_QUESTIONS }, () => ({ ...one }));
  const { text, count, warnings } = formatChaoxingAssignments([
    { title: '作业一', questions: [one] },
    { title: '作业二', questions: many },
  ]);
  assert.equal(count, CHAOXING_MAX_QUESTIONS + 1);
  assert.match(text, /^1\.【判断题】判断/);
  assert.match(text, /\n\n1001\.【判断题】判断/);
  assert.equal(warnings.length, 1);
  assert.match(warnings[0], /超过超星单次导入上限 1000 题/);
});

test('chaoxingDocx produces readable plain-paragraph Word XML with escaping', () => {
  const text = '1.【单选题】1 < 2 & 3 > 0\nA.选项 A\n答案：A';
  const html = officeToHtml(chaoxingDocx(text), 'docx');
  assert.equal(html, '<p>1.【单选题】1 &lt; 2 &amp; 3 &gt; 0</p>\n<p>A.选项 A</p>\n<p>答案：A</p>');
});

async function freshService() {
  const dataRoot = await fs.mkdtemp(path.join(os.tmpdir(), 'lw-chaoxing-svc-'));
  const store = new Store({ dataRoot });
  const service = new LessonService({ store, bundleDir, dataRoot });
  await service.init();
  return { service, dataRoot };
}

test('chaoxingexport action exports one assignment, a whole bank and clipboard text', async () => {
  const { service, dataRoot } = await freshService();
  const created = await service.createCourse({ packId: 'undergrad-lecture', fields: { name: '大学物理', term: '2026-2027-1' } });
  assert.equal(created.ok, true);
  const course = created.data;
  const q = { kind: 'choice', stem: '重力加速度约为？', options: ['9.8 m/s²', '10 m/s²'], answer: 'A', score: 2 };
  const saved = await service.upsertAssignment({
    courseId: course.id,
    patch: { title: '第一章作业', kind: 'homework', questions: [q] },
    baseRevision: course.revision,
  });
  assert.equal(saved.ok, true);
  const assignment = saved.data.assignmentLibrary[saved.data.assignmentLibrary.length - 1];

  const textResult = await runLessonAction(service, 'chaoxingexport', {
    courseId: course.id, libraryId: assignment.id, format: 'text',
  });
  assert.equal(textResult.ok, true);
  assert.match(textResult.data.text, /^1\.【单选题】重力加速度约为？（2分）/);
  assert.equal(textResult.data.count, 1);

  const docxResult = await runLessonAction(service, 'chaoxingexport', {
    courseId: course.id, libraryId: assignment.id, scope: 'current', format: 'docx', withBytes: true,
  });
  assert.equal(docxResult.ok, true);
  assert.equal(docxResult.data.format, 'docx');
  assert.match(docxResult.data.fileName, /大学物理-第一章作业-超星导入\.docx$/);
  assert.ok(Buffer.from(docxResult.data.base64, 'base64').subarray(0, 2).toString() === 'PK');

  const bankResult = await runLessonAction(service, 'chaoxingexport', {
    courseId: course.id, scope: 'bank', format: 'txt',
  });
  assert.equal(bankResult.ok, true);
  assert.equal(bankResult.data.format, 'txt');
  const written = await fs.readFile(bankResult.data.path, 'utf8');
  assert.equal(written, textResult.data.text);

  const empty = await runLessonAction(service, 'chaoxingexport', {
    courseId: course.id, scope: 'exam', format: 'docx',
  });
  assert.equal(empty.ok, false);
  assert.equal(empty.code, 'empty');

  await fs.rm(dataRoot, { recursive: true, force: true });
});
