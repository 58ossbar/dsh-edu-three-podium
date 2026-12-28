import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import http from 'node:http';
import { Store } from '../lib/store.js';
import { LessonService } from '../lib/service.js';
import { runLessonAction } from '../lib/actions.js';
import {
  parseGradeTable, parseGradeCsv, decodeGradeText, mergeDualColumns, detectClassName,
  inferGradeMapping, computeGradeStats, combineGradeStats, buildAnalysisHtml, buildCourseSummaryHtml,
  buildTeachingSummaryHtml, buildExamAnalysisHtml, buildComprehensiveTestHtml,
  buildComprehensiveConclusion, buildComprehensivePrompt, inferReportTerm, COMPREHENSIVE_CONCLUSION_KEYS,
} from '../lib/grades.js';

const bundleDir = fileURLToPath(new URL('..', import.meta.url));
const SAMPLE_CSV = [
  '班级,学号,姓名,总分,第1题,第2题',
  '软件2401,1,张三,85,20,15',
  '软件2401,2,李四,55,10,5',
  '软件2401,3,王五,92,25,17',
  '软件2401,4,赵六,74,18,11',
].join('\n');

async function freshService() {
  const dataRoot = await fs.mkdtemp(path.join(os.tmpdir(), 'lw-grades-'));
  const store = new Store({ dataRoot });
  const service = new LessonService({ store, bundleDir, dataRoot });
  await service.init();
  return { service, dataRoot };
}

async function seedCourse(service) {
  const { data: course } = await service.createCourse({
    packId: 'undergrad-lecture',
    fields: { name: 'UML建模与设计模式', term: '2025-2026-1' },
  });
  return course;
}

test('parseGradeCsv handles UTF-8 BOM, quoted fields and tabs', () => {
  const parsed = parseGradeCsv('\uFEFF"班级","学号","姓名","总分"\n"软件2401","1","张,三","85"');
  assert.deepEqual(parsed.headers, ['班级', '学号', '姓名', '总分']);
  assert.equal(parsed.rows[1][2], '张,三');
  const tsv = parseGradeCsv('学号\t姓名\t总分\n1\t张三\t85');
  assert.equal(tsv.rows.length, 2);
  assert.equal(tsv.rows[1][2], '85');
});

test('decodeGradeText reads GB18030 Chinese grade sheets', () => {
  assert.equal(decodeGradeText(new TextEncoder().encode('学号,姓名')), '学号,姓名');
  // GB18030 bytes for "姓名" = D0 D5 C3 FB
  assert.equal(decodeGradeText(Buffer.from([0xd0, 0xd5, 0xc3, 0xfb])), '姓名');
});

test('mergeDualColumns folds a two-column school grade sheet into one list', () => {
  const headers = ['序号', '学号', '', '姓名', '成绩', '备注', '序号', '学号', '', '姓名', '成绩', '备注'];
  const rows = [['1', '201815310314', '', '马栋', '79', '', '31', '202015311032', '', '张汉宁', '85', '']];
  const merged = mergeDualColumns(headers, rows);
  assert.equal(merged.length, 2);
  assert.deepEqual(merged[0], ['1', '201815310314', '', '马栋', '79', '']);
  assert.deepEqual(merged[1], ['31', '202015311032', '', '张汉宁', '85', '']);
});

test('parseGradeTable locates the header row below school titles', () => {
  const text = [
    '湖南信息职业技术学院学生成绩单',
    '开课学期：2021-2022-2',
    '序号,学号,姓名,成绩,备注',
    '1,202015311001,曹齐,80,',
  ].join('\n');
  const parsed = parseGradeTable(Buffer.from(text, 'utf8'));
  assert.equal(parsed.headerRow, 2);
  assert.deepEqual(parsed.headers, ['序号', '学号', '姓名', '成绩', '备注']);
  assert.equal(parsed.rows.length, 1);
  assert.equal(parsed.rows[0][3], '80');
});

test('inferGradeMapping and computeGradeStats produce class and per-question metrics', () => {
  const parsed = parseGradeCsv(SAMPLE_CSV);
  const mapping = inferGradeMapping(parsed.headers);
  assert.deepEqual(mapping, {
    className: 0, studentId: 1, name: 2, total: 3,
    questionCols: [
      { index: 4, label: '第1题', max: null },
      { index: 5, label: '第2题', max: null },
    ],
  });
  const stats = computeGradeStats(parsed.rows, mapping, {
    maxScore: 100,
    knowledgeByQuestion: { 4: '用例图', 5: '时序图' },
  });
  assert.equal(stats.count, 4);
  assert.equal(stats.avg, 76.5);
  assert.equal(stats.highest, 92);
  assert.equal(stats.lowest, 55);
  assert.equal(stats.passRate, 75);
  assert.equal(stats.excellentRate, 50);
  assert.equal(stats.questions.length, 2);
  assert.equal(stats.questions[0].difficulty, 0.73);
  assert.deepEqual(stats.knowledge.map((item) => item.name), ['时序图', '用例图']);
  assert.match(buildAnalysisHtml({ title: '测试分析', stats }), /逐题分析/);
  assert.match(buildCourseSummaryHtml({ title: '总结', items: [{ title: '期末', stats }] }), /薄弱知识点/);
});

test('gradebook service actions import, list, recalc, report and delete without touching existing data', async () => {
  const { service, dataRoot } = await freshService();
  const course = await seedCourse(service);
  const base64 = Buffer.from(SAMPLE_CSV, 'utf8').toString('base64');
  const imported = await runLessonAction(service, 'gradebookimport', {
    courseId: course.id, fileName: '期末成绩.csv', base64, className: '软件2401',
  });
  assert.equal(imported.ok, true);
  assert.equal(imported.data.stats.count, 4);
  const listed = await runLessonAction(service, 'gradebooklist', { courseId: course.id });
  assert.equal(listed.ok, true);
  assert.equal(listed.data.length, 1);
  assert.equal(listed.data[0].rows, undefined);

  const analysis = await runLessonAction(service, 'gradebookreport', {
    courseId: course.id, gradeBookId: imported.data.id, kind: 'analysis',
  });
  assert.equal(analysis.ok, true);
  assert.match(analysis.data.html, /成绩概况与分数段/);
  const docx = await runLessonAction(service, 'gradebookreport', {
    courseId: course.id, gradeBookId: imported.data.id, kind: 'analysis', format: 'docx',
  });
  assert.equal(docx.ok, true);
  assert.match(docx.data.fileName, /\.docx$/);
  assert.equal(Buffer.from(docx.data.base64, 'base64').subarray(0, 2).toString('ascii'), 'PK');

  const summary = await runLessonAction(service, 'gradebookreport', {
    courseId: course.id, kind: 'summary', format: 'html',
  });
  assert.equal(summary.ok, true);
  assert.match(summary.data.html, /各次考核成绩汇总/);

  const recalc = await runLessonAction(service, 'gradebookrecalc', {
    courseId: course.id, gradeBookId: imported.data.id, maxScore: 150,
  });
  assert.equal(recalc.ok, true);
  assert.equal(recalc.data.stats.maxScore, 150);
  assert.equal(recalc.data.stats.passRate, 25);

  const removed = await runLessonAction(service, 'gradebookdelete', {
    courseId: course.id, gradeBookId: imported.data.id,
  });
  assert.equal(removed.ok, true);
  assert.equal(removed.data.removed, true);
  const after = await service.gradebookList({ courseId: course.id });
  assert.equal(after.data.length, 0);
  await fs.rm(dataRoot, { recursive: true, force: true });
});

test('multi-class exam reports combine grade sheets into the two school form structures', async () => {
  const { service, dataRoot } = await freshService();
  const course = await seedCourse(service);
  const csv = (scores) => ['班级,学号,姓名,总分,第1题,第2题', ...scores.map(([id, name, score, q1, q2], i) =>
    `软件240${i % 2},${id},${name},${score},${q1},${q2}`)].join('\n');
  const a = await service.gradebookImport({
    courseId: course.id, title: '期末考试', className: '软件2401',
    fileName: '软件2401_期末成绩.csv', base64: Buffer.from(csv([
      ['1', '张三', 85, 20, 15], ['2', '李四', 55, 10, 5],
    ]), 'utf8').toString('base64'),
  });
  const b = await service.gradebookImport({
    courseId: course.id, title: '期末考试', className: '软件2402',
    fileName: '软件2402_期末成绩.csv', base64: Buffer.from(csv([
      ['3', '王五', 92, 25, 17], ['4', '赵六', 74, 18, 11],
    ]), 'utf8').toString('base64'),
  });
  assert.equal(a.ok, true);
  assert.equal(b.ok, true);
  const combined = combineGradeStats([
    { className: '软件2401', stats: a.data.stats },
    { className: '软件2402', stats: b.data.stats },
  ]);
  assert.equal(combined.count, 4);
  assert.equal(combined.avg, 76.5);
  const examForm = await service.gradebookReport({
    courseId: course.id, examTitle: '期末考试', kind: 'exam-analysis',
    gradeBookIds: [a.data.id, b.data.id],
  });
  assert.equal(examForm.ok, true);
  assert.match(examForm.data.html, /课程考核试卷分析表/);
  assert.match(examForm.data.html, /软件2401/);
  assert.match(examForm.data.html, /软件2402/);
  assert.match(examForm.data.html, /命题分析/);
  assert.match(examForm.data.html, /合计/);
  const testForm = await service.gradebookReport({
    courseId: course.id, examTitle: '期末考试', kind: 'comprehensive-test',
    gradeBookIds: [a.data.id, b.data.id], format: 'docx',
  });
  assert.equal(testForm.ok, true);
  assert.match(testForm.data.fileName, /课程综合测试试卷分析报告\.docx$/);
  assert.doesNotMatch(testForm.data.fileName, /\.docx\.docx$/);
  assert.equal(Buffer.from(testForm.data.base64, 'base64').subarray(0, 2).toString('ascii'), 'PK');
  assert.match(buildComprehensiveTestHtml({ items: [{ className: '软件2401', stats: a.data.stats }] }), /85~100分/);
  assert.match(buildExamAnalysisHtml({ items: [{ className: '软件2401', stats: a.data.stats }] }), /一式三份/);
  await fs.rm(dataRoot, { recursive: true, force: true });
});

test('detectClassName reads class metadata from school grade sheets or filenames', () => {
  const sheet = parseGradeTable(Buffer.from('湖南信息职业技术学院学生成绩单\n教学班级：软件2401\n序号,学号,姓名,成绩\n1,1,张三,85', 'utf8'));
  assert.equal(detectClassName(sheet, '成绩单.xls'), '软件2401');
  assert.equal(detectClassName({ metaRows: [], rows: [] }, '软件2402_UML期末成绩.csv'), '软件2402');
});

function biffRecord(id, data) {
  const out = Buffer.alloc(4 + data.length);
  out.writeUInt16LE(id, 0);
  out.writeUInt16LE(data.length, 2);
  data.copy(out, 4);
  return out;
}

function biff8String(text, len8 = false) {
  const body = Buffer.from(text, 'utf16le');
  const out = Buffer.alloc((len8 ? 2 : 3) + body.length);
  if (len8) out[0] = text.length;
  else out.writeUInt16LE(text.length, 0);
  out[len8 ? 1 : 2] = 1; // bit0=fHighByte: UTF-16LE
  body.copy(out, len8 ? 2 : 3);
  return out;
}

function wrapOle2(workbook, { mini = false } = {}) {
  const SECTOR = 512;
  const MINI = 64;
  const EOC = 0xFFFFFFFE;
  const pad = (buf, size) => Buffer.concat([buf, Buffer.alloc((size - buf.length % size) % size)]);
  const fat = [EOC, EOC]; // sector 0 = FAT, sector 1 = directory
  const allocate = (data) => {
    const start = fat.length;
    for (let pos = 0; pos < data.length; pos += SECTOR) fat.push(fat.length + 1);
    const parts = [];
    for (let pos = 0; pos < data.length; pos += SECTOR) parts.push(pad(data.subarray(pos, pos + SECTOR), SECTOR));
    if (fat.length > start) fat[fat.length - 1] = EOC;
    return { start: fat.length > start ? start : EOC, parts };
  };
  const miniChunks = [];
  if (mini) {
    for (let pos = 0; pos < workbook.length; pos += MINI) {
      miniChunks.push(pad(workbook.subarray(pos, Math.min(pos + MINI, workbook.length)), MINI));
    }
  }
  const miniStream = Buffer.concat(miniChunks);
  const miniAlloc = mini ? allocate(miniStream) : { start: EOC, parts: [] };
  const miniFatEntries = miniChunks.map((_, i) => (i < miniChunks.length - 1 ? i + 1 : EOC));
  const miniFatRaw = mini ? pad(Buffer.concat(miniFatEntries.map((entry) => {
    const b = Buffer.alloc(4);
    b.writeUInt32LE(entry, 0);
    return b;
  })), SECTOR) : Buffer.alloc(0);
  const miniFatAlloc = mini ? allocate(miniFatRaw) : { start: EOC, parts: [] };
  const wbAlloc = mini ? { start: 0, parts: [] } : allocate(pad(workbook, SECTOR));
  const fatSectorCount = Math.ceil(fat.length / 128);
  while (fat.length < fatSectorCount * 128) fat.push(EOC);
  const fatBuf = Buffer.concat(fat.map((entry) => {
    const b = Buffer.alloc(4);
    b.writeUInt32LE(entry, 0);
    return b;
  }));
  const fatParts = [];
  for (let pos = 0; pos < fatBuf.length; pos += SECTOR) fatParts.push(fatBuf.subarray(pos, pos + SECTOR));
  const dir = Buffer.alloc(SECTOR);
  const setDir = (index, name, type, start, size, child = EOC) => {
    const off = index * 128;
    const nameBuf = Buffer.from(`${name}\0`, 'utf16le');
    nameBuf.copy(dir, off, 0, Math.min(nameBuf.length, 64));
    dir.writeUInt16LE(nameBuf.length, off + 64);
    dir[off + 66] = type;
    dir.writeUInt32LE(EOC, off + 68);
    dir.writeUInt32LE(EOC, off + 70);
    dir.writeUInt32LE(child, off + 72);
    dir.writeUInt32LE(start, off + 116);
    dir.writeBigUInt64LE(BigInt(size), off + 120);
  };
  setDir(0, 'Root Entry', 5, miniAlloc.start, miniStream.length, 1);
  setDir(1, 'Workbook', 2, mini ? 0 : wbAlloc.start, workbook.length);
  const header = Buffer.alloc(SECTOR);
  Buffer.from('d0cf11e0a1b11ae1', 'hex').copy(header, 0);
  header.writeUInt16LE(9, 30); // 512-byte sectors
  header.writeUInt16LE(6, 32); // 64-byte mini sectors
  header.writeUInt32LE(fatSectorCount, 44);
  header.writeUInt32LE(fatSectorCount, 48); // directory follows FAT sectors
  header.writeUInt32LE(mini ? 4096 : 0, 56); // mini stream cutoff
  header.writeUInt32LE(miniFatAlloc.start, 60);
  header.writeUInt32LE(mini ? miniFatAlloc.parts.length : 0, 64);
  header.writeUInt32LE(EOC, 68); // no DIFAT
  for (let i = 0; i < 109; i += 1) header.writeUInt32LE(i < fatSectorCount ? i : 0xFFFFFFFF, 76 + i * 4);
  return Buffer.concat([header, ...fatParts, dir, ...miniAlloc.parts, ...miniFatAlloc.parts, ...wbAlloc.parts]);
}

function makeXlsFixture({ mini = false, splitSst = false } = {}) {
  const strings = ['教学班级：软件2401', '序号', '学号', '姓名', '成绩', '张三', '李四'];
  const sstHeader = Buffer.alloc(8);
  sstHeader.writeUInt32LE(strings.length, 0);
  sstHeader.writeUInt32LE(strings.length, 4);
  const sst = Buffer.concat([sstHeader, ...strings.map((text) => biff8String(text))]);
  const sheetBof = biffRecord(0x0809, Buffer.from([0x00, 0x06, 0x10, 0x00, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]));
  const cells = [];
  const labelSst = (row, col, index) => {
    const d = Buffer.alloc(10);
    d.writeUInt16LE(row, 0); d.writeUInt16LE(col, 2); d.writeUInt16LE(0, 4); d.writeUInt32LE(index, 6);
    cells.push(biffRecord(0x00FD, d));
  };
  const rk = (row, col, value) => {
    const d = Buffer.alloc(10);
    d.writeUInt16LE(row, 0); d.writeUInt16LE(col, 2); d.writeUInt16LE(0, 4);
    d.writeInt32LE((value << 2) | 0x01, 6);
    cells.push(biffRecord(0x027E, d));
  };
  labelSst(0, 0, 0); // 教学班级：软件2401
  [1, 3, 4].forEach((index, col) => labelSst(1, col, index)); // 表头：序号 / 姓名 / 成绩
  rk(2, 0, 1); labelSst(2, 1, 5); rk(2, 2, 85); // 1 张三 85
  rk(3, 0, 2); labelSst(3, 1, 6); rk(3, 2, 55); // 2 李四 55
  const sheet = Buffer.concat([sheetBof, ...cells, biffRecord(0x000A, Buffer.alloc(0))]);
  const globalsBof = biffRecord(0x0809, Buffer.from([0x00, 0x06, 0x05, 0x00, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]));
  const boundsheetData = Buffer.alloc(6);
  const boundsheetName = biff8String('成绩单', true);
  let sstRecord = biffRecord(0x00FC, sst);
  const continueRecords = [];
  if (splitSst) {
    // Split inside the first string's UTF-16LE characters: SST header (8) + cch/flags (3) + 1 char (2).
    const cut = 13;
    sstRecord = biffRecord(0x00FC, sst.subarray(0, cut));
    continueRecords.push(biffRecord(0x003C, Buffer.concat([Buffer.from([0x01]), sst.subarray(cut)])));
  }
  const extra = continueRecords.reduce((sum, rec) => sum + rec.length, 0);
  const sheetOffset = globalsBof.length + 4 + boundsheetData.length + boundsheetName.length + sstRecord.length + extra + 4;
  boundsheetData.writeUInt32LE(sheetOffset, 0);
  const boundsheet = biffRecord(0x0085, Buffer.concat([boundsheetData, boundsheetName]));
  return wrapOle2(Buffer.concat([globalsBof, boundsheet, sstRecord, ...continueRecords, biffRecord(0x000A, Buffer.alloc(0)), sheet]), { mini });
}

test('parseGradeTable reads BIFF8 .xls (OLE2) and HTML-table .xls grade sheets', () => {
  const xls = makeXlsFixture();
  const parsed = parseGradeTable(xls, { fileName: '软件2401_UML期末成绩.xls' });
  assert.equal(parsed.format, 'xls');
  assert.equal(parsed.sheet, '成绩单');
  assert.equal(parsed.headerRow, 1);
  assert.deepEqual(parsed.headers, ['序号', '姓名', '成绩']);
  assert.equal(parsed.rows.length, 2);
  assert.equal(parsed.rows[0][1], '张三');
  assert.equal(parsed.rows[1][2], '55');
  assert.equal(detectClassName(parsed, '软件2401_UML期末成绩.xls'), '软件2401');
  const html = '<html><body><table><tr><td>学号</td><td>姓名</td><td>成绩</td></tr><tr><td>1</td><td>王五</td><td>92</td></tr></table></body></html>';
  const fromHtml = parseGradeTable(Buffer.from(html, 'utf8'), { fileName: '成绩.xls' });
  assert.equal(fromHtml.rows.length, 1);
  assert.equal(fromHtml.rows[0][2], '92');
});

test('parseXls handles mini-stream OLE2 containers and SST CONTINUE records', () => {
  const parsed = parseGradeTable(makeXlsFixture({ mini: true, splitSst: true }), { fileName: '软件2401_UML期末成绩.xls' });
  assert.equal(parsed.format, 'xls');
  assert.equal(parsed.sheet, '成绩单');
  assert.equal(parsed.headerRow, 1);
  assert.deepEqual(parsed.headers, ['序号', '姓名', '成绩']);
  assert.equal(parsed.rows[0][1], '张三');
  assert.equal(parsed.rows[1][2], '55');
});

test('comprehensive conclusion follows the five template items and is data-driven', async () => {
  const parsed = parseGradeCsv(SAMPLE_CSV);
  const mapping = inferGradeMapping(parsed.headers);
  const stats = computeGradeStats(parsed.rows, mapping, { maxScore: 100 });
  const args = { courseName: 'UML建模与设计模式', examTitle: '期末考试', items: [{ className: '软件2401', stats }], combined: stats };
  const conclusion = buildComprehensiveConclusion(args);
  assert.equal(COMPREHENSIVE_CONCLUSION_KEYS.length, 5);
  for (const { key } of COMPREHENSIVE_CONCLUSION_KEYS) assert.match(conclusion[key], /\S/);
  assert.match(conclusion.difficulty, /4 人/);
  assert.match(conclusion.difficulty, /76\.5/);
  const prompt = buildComprehensivePrompt(args);
  assert.match(prompt, /difficulty、coverage、quantity、mastery、measures/);
  assert.match(prompt, /"软件2401"/);
  assert.doesNotMatch(prompt, /张三|李四|王五|赵六/); // no student PII
  const html = buildComprehensiveTestHtml({ ...args, remarks: { conclusion } });
  for (const { label } of COMPREHENSIVE_CONCLUSION_KEYS) assert.ok(html.includes(`${label}：`));
  assert.ok(html.includes(conclusion.difficulty));
  assert.ok(html.includes('85~100分'));
});

test('gradebookConclusion generates local conclusions and reports AI fallback without secret leakage', async () => {
  const { service, dataRoot } = await freshService();
  const course = await seedCourse(service);
  const imported = await service.gradebookImport({
    courseId: course.id,
    fileName: '软件2401_UML期末成绩.xls',
    base64: makeXlsFixture().toString('base64'),
    title: '期末考试',
  });
  assert.equal(imported.ok, true);
  const local = await service.gradebookConclusion({ courseId: course.id, examTitle: '期末考试', mode: 'local' });
  assert.equal(local.ok, true);
  assert.equal(local.data.source, 'local');
  assert.match(local.data.conclusion.difficulty, /2 人/);
  const report = await service.gradebookReport({
    courseId: course.id, examTitle: '期末考试', kind: 'comprehensive-test',
    remarks: { conclusion: local.data.conclusion },
  });
  assert.equal(report.ok, true);
  assert.match(report.data.html, /1、整体难度评价：/);
  assert.match(report.data.html, /5、改进措施：/);
  const prevBase = process.env.DSH_MODEL_BASE_URL;
  const prevKey = process.env.DSH_MODEL_API_KEY;
  process.env.DSH_MODEL_BASE_URL = 'http://127.0.0.1:1';
  process.env.DSH_MODEL_API_KEY = 'test-key';
  try {
    const ai = await service.gradebookConclusion({ courseId: course.id, examTitle: '期末考试', mode: 'ai' });
    assert.equal(ai.ok, true);
    assert.equal(ai.data.source, 'local'); // unreachable model -> safe fallback
    assert.ok(ai.data.error);
    assert.doesNotMatch(JSON.stringify(ai), /sk-/);
  } finally {
    if (prevBase === undefined) delete process.env.DSH_MODEL_BASE_URL; else process.env.DSH_MODEL_BASE_URL = prevBase;
    if (prevKey === undefined) delete process.env.DSH_MODEL_API_KEY; else process.env.DSH_MODEL_API_KEY = prevKey;
  }
  await fs.rm(dataRoot, { recursive: true, force: true });
});

test('gradebookConclusion uses the DSH-configured model and returns the five reviewed items', async () => {
  const server = http.createServer((req, res) => {
    let body = '';
    req.on('data', (chunk) => { body += chunk; });
    req.on('end', () => {
      assert.equal(req.url, '/chat/completions');
      assert.equal(req.headers.authorization, 'Bearer test-key');
      const payload = JSON.parse(body);
      assert.equal(payload.model, 'test-model');
      assert.match(payload.messages[1].content, /"软件2401"/);
      res.writeHead(200, { 'content-type': 'application/json' });
      res.end(JSON.stringify({
        choices: [{
          message: {
            content: JSON.stringify({
              difficulty: 'AI 难度结论', coverage: 'AI 覆盖面结论', quantity: 'AI 题量结论',
              mastery: 'AI 掌握情况结论', measures: 'AI 改进措施结论',
            }),
          },
        }],
      }));
    });
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const port = server.address().port;
  const prev = {
    base: process.env.DSH_MODEL_BASE_URL, key: process.env.DSH_MODEL_API_KEY,
    model: process.env.DSH_MODEL_NAME, temp: process.env.DSH_MODEL_TEMPERATURE,
  };
  process.env.DSH_MODEL_BASE_URL = `http://127.0.0.1:${port}`;
  process.env.DSH_MODEL_API_KEY = 'test-key';
  process.env.DSH_MODEL_NAME = 'test-model';
  const { service, dataRoot } = await freshService();
  const course = await seedCourse(service);
  await service.gradebookImport({
    courseId: course.id, fileName: '软件2401_UML期末成绩.xls',
    base64: makeXlsFixture().toString('base64'), title: '期末考试',
  });
  try {
    const result = await service.gradebookConclusion({ courseId: course.id, examTitle: '期末考试', mode: 'ai' });
    assert.equal(result.ok, true);
    assert.equal(result.data.source, 'ai');
    assert.equal(result.data.conclusion.difficulty, 'AI 难度结论');
    assert.equal(result.data.conclusion.measures, 'AI 改进措施结论');
    const report = await service.gradebookReport({
      courseId: course.id, examTitle: '期末考试', kind: 'comprehensive-test',
      remarks: { conclusion: result.data.conclusion },
    });
    assert.match(report.data.html, /1、整体难度评价：AI 难度结论/);
    assert.match(report.data.html, /5、改进措施：AI 改进措施结论/);
  } finally {
    server.close();
    for (const [name, value] of [['DSH_MODEL_BASE_URL', prev.base], ['DSH_MODEL_API_KEY', prev.key], ['DSH_MODEL_NAME', prev.model], ['DSH_MODEL_TEMPERATURE', prev.temp]]) {
      if (value === undefined) delete process.env[name]; else process.env[name] = value;
    }
    await fs.rm(dataRoot, { recursive: true, force: true });
  }
});

test('gradebookImport accepts .xls grade sheets end to end', async () => {
  const { service, dataRoot } = await freshService();
  const course = await seedCourse(service);
  const result = await service.gradebookImport({
    courseId: course.id,
    fileName: '软件2401_UML期末成绩.xls',
    base64: makeXlsFixture().toString('base64'),
    title: '期末考试',
  });
  assert.equal(result.ok, true);
  assert.equal(result.data.className, '软件2401');
  assert.equal(result.data.stats.count, 2);
  assert.equal(result.data.stats.avg, 70);
  await fs.rm(dataRoot, { recursive: true, force: true });
});

test('gradebooks can be imported repeatedly, deleted and re-imported under the same exam title', async () => {
  const { service, dataRoot } = await freshService();
  const course = await seedCourse(service);
  const csv = (name, score) => Buffer.from(
    `班级,学号,姓名,总分,第1题\n${name},1,张三,${score},20\n${name},2,李四,${score - 10},10\n`, 'utf8'
  ).toString('base64');
  const first = await service.gradebookImport({ courseId: course.id, fileName: 'A.csv', base64: csv('软件2401', 85), title: '期末考试' });
  assert.equal(first.ok, true);
  const second = await service.gradebookImport({ courseId: course.id, fileName: 'B.csv', base64: csv('软件2402', 90), title: '期末考试' });
  assert.equal(second.ok, true);
  assert.equal((await service.gradebookList({ courseId: course.id })).data.length, 2);

  const deleted = await service.gradebookDelete({ courseId: course.id, gradeBookId: first.data.id });
  assert.equal(deleted.ok, true);
  assert.equal(deleted.data.removed, true);
  assert.equal((await service.gradebookList({ courseId: course.id })).data.length, 1);

  const third = await service.gradebookImport({ courseId: course.id, fileName: 'A.csv', base64: csv('软件2401', 88), title: '期末考试' });
  assert.equal(third.ok, true);
  assert.notEqual(third.data.id, first.data.id, 're-import creates a new gradebook id');
  const report = await service.gradebookReport({ courseId: course.id, examTitle: '期末考试', kind: 'comprehensive-test' });
  assert.equal(report.ok, true);
  assert.match(report.data.html, /综合测试试题评价/);
  await fs.rm(dataRoot, { recursive: true, force: true });
});

test('gradebook history exposes import metadata and supports deleting one exam or clearing all', async () => {
  const { service, dataRoot } = await freshService();
  const course = await seedCourse(service);
  const csv = (className, score) => Buffer.from(
    `班级,学号,姓名,总分,第1题\n${className},1,张三,${score},20\n`, 'utf8'
  ).toString('base64');
  const mid = await service.gradebookImport({ courseId: course.id, fileName: '软件2401_期中.csv', base64: csv('软件2401', 85), title: '期中考试' });
  const final1 = await service.gradebookImport({ courseId: course.id, fileName: '软件2401_期末.csv', base64: csv('软件2401', 88), title: '期末考试' });
  const final2 = await service.gradebookImport({ courseId: course.id, fileName: '软件2402_期末.csv', base64: csv('软件2402', 90), title: '期末考试' });
  assert.equal(mid.ok && final1.ok && final2.ok, true);

  const list = await service.gradebookList({ courseId: course.id });
  assert.equal(list.data.length, 3);
  assert.equal(list.data[1].fileName, '软件2401_期末.csv');
  assert.equal(list.data[1].className, '软件2401');
  assert.ok(list.data[1].importedAt);

  const byExam = await service.gradebookDelete({ courseId: course.id, examTitle: '期末考试' });
  assert.equal(byExam.ok, true);
  assert.equal(byExam.data.removed, true);
  assert.equal(byExam.data.count, 2);
  assert.deepEqual((await service.gradebookList({ courseId: course.id })).data.map((b) => b.id), [mid.data.id]);

  const cleared = await service.gradebookDelete({ courseId: course.id, gradeBookIds: [mid.data.id] });
  assert.equal(cleared.data.count, 1);
  assert.deepEqual((await service.gradebookList({ courseId: course.id })).data, []);
  await fs.rm(dataRoot, { recursive: true, force: true });
});

test('teaching-summary follows the school template and accepts edited sections', async () => {
  const { service, dataRoot } = await freshService();
  const course = await seedCourse(service);
  const csv = Buffer.from('班级,学号,姓名,总分,第1题\n软件2401,1,张三,85,20\n软件2401,2,李四,55,10\n', 'utf8').toString('base64');
  const imported = await service.gradebookImport({ courseId: course.id, fileName: '软件2401_期末.csv', base64: csv, title: '期末考试' });
  assert.equal(imported.ok, true);

  const auto = await service.gradebookReport({ courseId: course.id, examTitle: '期末考试', kind: 'teaching-summary' });
  assert.equal(auto.ok, true);
  assert.match(auto.data.html, /课程标准执行情况说明/);
  assert.match(auto.data.html, /课程教学效果/);
  assert.match(auto.data.html, /反思与改进措施/);
  assert.match(auto.data.html, /1\. 教学内容安排方面/);
  assert.match(auto.data.html, /5\. 强化课后练习与答疑机制/);
  assert.match(auto.data.html, /平均分 70/);

  const edited = await service.gradebookReport({
    courseId: course.id, examTitle: '期末考试', kind: 'teaching-summary', format: 'docx',
    remarks: { summarySections: { standard: '自定义执行情况', content: '自定义教学效果', measures: '自定义改进措施' } },
  });
  assert.equal(edited.ok, true);
  assert.match(edited.data.fileName, /课程教学总结\.docx$/);
  assert.doesNotMatch(edited.data.fileName, /\.docx\.docx$/);
  assert.equal(Buffer.from(edited.data.base64, 'base64').subarray(0, 2).toString('ascii'), 'PK');
  const { unzipEntries } = await import('../lib/archive.js');
  const wordXml = unzipEntries(Buffer.from(edited.data.base64, 'base64')).get('word/document.xml').toString('utf8');
  assert.equal((wordXml.match(/<w:t xml:space="preserve">课程教学总结<\/w:t>/g) ?? []).length, 1, 'Word export has a single title');
  await fs.rm(dataRoot, { recursive: true, force: true });
});

test('school report metadata aligns one label/value per row and derives term from the exam title', () => {
  assert.equal(inferReportTerm({ term: '2026-2027 第一学期', examTitle: '2025-2026-2 数据结构计科 2501 班' }), '2025-2026 第二学期');
  assert.equal(inferReportTerm({ term: '2026-2027 第一学期', examTitle: '期末考试', titles: ['2025-2026-1 数据结构'] }), '2025-2026 第一学期');
  assert.equal(inferReportTerm({ term: '2026-2027 第一学期', examTitle: '期末考试' }), '2026-2027 第一学期');
  const html = buildTeachingSummaryHtml({
    title: '课程教学总结', courseName: '数据结构', term: '2025-2026 第二学期', teacher: '朱建武',
    examTitle: '2025-2026-2 数据结构计科 2501 班',
    items: [{ title: '期末考试', className: '数据结构计科2501班', stats: { count: 91 } }],
  });
  const meta = html.match(/<table class="meta-card">[\s\S]*?<\/table>/)[0];
  const rows = meta.match(/<tr>[\s\S]*?<\/tr>/g) ?? [];
  assert.equal(rows.length, 6, 'three label/value pairs on separate rows');
  for (const row of rows) assert.equal((row.match(/<t[hd]>/g) ?? []).length, 2, 'each row holds exactly one pair');
  assert.ok(meta.includes('2025-2026 第二学期') && !meta.includes('2026-2027 第一学期'), 'term follows the exam title');
});
