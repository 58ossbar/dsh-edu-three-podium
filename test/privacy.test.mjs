import { test } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Store } from '../lib/store.js';
import { LessonService } from '../lib/service.js';
import {
  maskName, maskStudentId, maskClassName, maskText, maskReportHtml, maskAiArgs,
} from '../lib/privacy.js';

const bundleDir = fileURLToPath(new URL('..', import.meta.url));
const SAMPLE_CSV = [
  '班级,学号,姓名,总分,第1题,第2题',
  '软件2401,2023010101,张三,85,20,15',
  '软件2401,2023010102,李四,55,10,5',
  '软件2401,2023010103,王小明,92,25,17',
  '软件2401,2023010104,赵六,74,18,11',
].join('\n');

async function freshService() {
  const dataRoot = await fs.mkdtemp(path.join(os.tmpdir(), 'lw-privacy-'));
  const service = new LessonService({ store: new Store({ dataRoot }), bundleDir, dataRoot });
  await service.init();
  return { service, dataRoot };
}

async function seedWithGrades(service) {
  const { data: course } = await service.createCourse({
    packId: 'undergrad-lecture',
    fields: { name: 'UML建模与设计模式', term: '2026-2027第一学期', teacher: '王老师', school: '某职业技术学院' },
  });
  const imported = await service.gradebookImport({
    courseId: course.id, fileName: '软件2401_UML期末成绩.csv',
    base64: Buffer.from(SAMPLE_CSV, 'utf8').toString('base64'), title: '期末考试',
  });
  assert.equal(imported.ok, true);
  return { course, bookId: imported.data.id };
}

test('masking helpers hide names, IDs, classes, phones and ID cards', () => {
  assert.equal(maskName('张三'), '张*');
  assert.equal(maskName('王小明'), '王*明');
  assert.equal(maskName('欧阳娜娜'), '欧**娜');
  assert.equal(maskName(''), '');
  assert.equal(maskStudentId('2023010101'), '******0101');
  assert.equal(maskStudentId('12'), '**');
  assert.equal(maskClassName('软件2401班'), '软件****班');
  assert.equal(maskText('联系 13812345678，身份证 430121199001011234'), '联系 138****5678，身份证 430121********1234');
  const html = maskReportHtml('<p>教师：王老师 班级：软件2401 学校：某职业技术学院 电话 13812345678</p>', {
    teacher: '王老师', school: '某职业技术学院', classes: ['软件2401'],
  });
  assert.match(html, /王\*/);
  assert.match(html, /软件\*\*\*\*/);
  assert.match(html, /（已脱敏）/);
  assert.match(html, /138\*\*\*\*5678/);
  assert.doesNotMatch(html, /王老师|软件2401|某职业技术学院|13812345678/);
  const args = maskAiArgs({ courseName: 'UML建模与设计模式', teacher: '王老师', examTitle: '期末考试', items: [{ className: '软件2401' }] });
  assert.equal(args.courseName, '');
  assert.equal(args.teacher, '');
  assert.equal(args.examTitle, '');
  assert.equal(args.items[0].className, '班级');
});

test('maskDisplay masks student names and IDs in list while keeping source rows intact', async () => {
  const { service, dataRoot } = await freshService();
  const { course } = await seedWithGrades(service);
  const before = await service.gradebookList({ courseId: course.id });
  assert.equal(before.data[0].stats.students[0].name, '张三');

  await service.securitySettings({ op: 'set', patch: { maskDisplay: true } });
  const after = await service.gradebookList({ courseId: course.id });
  assert.equal(after.data[0].stats.students[0].name, '张*');
  assert.equal(after.data[0].stats.students[0].studentId, '******0101');
  assert.equal(after.data[0].stats.students[2].name, '王*明');
  assert.equal(after.data[0].className, '软件****');
  assert.equal(after.data[0].stats.count, 4);
  assert.equal(after.data[0].stats.avg, before.data[0].stats.avg);

  const stored = await fs.readFile(path.join(dataRoot, 'courses', `${course.id}.json`), 'utf8');
  assert.match(stored, /王小明/);
});

test('maskExport masks teacher, class, school and phone numbers in HTML and Word reports', async () => {
  const { service } = await freshService();
  const { course } = await seedWithGrades(service);
  await service.securitySettings({ op: 'set', patch: { maskExport: true } });
  const report = await service.gradebookReport({ courseId: course.id, examTitle: '期末考试', kind: 'comprehensive-test' });
  assert.equal(report.ok, true);
  assert.match(report.data.html, /王\*/);
  assert.match(report.data.html, /软件\*\*\*\*/);
  assert.doesNotMatch(report.data.html, /王老师|软件2401|某职业技术学院/);

  const docx = await service.gradebookReport({ courseId: course.id, examTitle: '期末考试', kind: 'comprehensive-test', format: 'docx' });
  assert.equal(docx.ok, true);
  assert.ok(Buffer.from(docx.data.base64, 'base64').length > 1000);
});

test('maskAi removes teacher, course, class and exam identity from the outbound prompt', async () => {
  let captured = '';
  const server = http.createServer((req, res) => {
    let body = '';
    req.on('data', (chunk) => { body += chunk; });
    req.on('end', () => {
      captured = body;
      res.writeHead(200, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ choices: [{ message: { content: JSON.stringify({
        difficulty: 'AI', coverage: 'AI', quantity: 'AI', mastery: 'AI', measures: 'AI',
      }) } }] }));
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
  const { service } = await freshService();
  try {
    await seedWithGrades(service);
    await service.securitySettings({ op: 'set', patch: { maskAi: true } });
    const result = await service.gradebookConclusion({ courseId: (await service.listCourses()).data[0].id, examTitle: '期末考试', mode: 'ai' });
    assert.equal(result.data.source, 'ai');
    assert.equal(captured.includes('王老师'), false);
    assert.equal(captured.includes('UML建模与设计模式'), false);
    assert.equal(captured.includes('软件2401'), false);
    assert.equal(captured.includes('期末考试'), false);
    assert.ok(captured.includes('\\"班级\\": \\"班级\\"'));
    assert.ok(captured.includes('\\"人数\\": 4'));
  } finally {
    server.close();
    for (const [key, value] of Object.entries(prev)) {
      if (value === undefined) delete process.env[key]; else process.env[key] = value;
    }
  }
});

test('encryptGradeRows seals student rows on disk, supports recalc and reversible toggle', async () => {
  const { service, dataRoot } = await freshService();
  const { course, bookId } = await seedWithGrades(service);
  await service.securitySettings({ op: 'set', patch: { encryptGradeRows: true } });
  const file = path.join(dataRoot, 'courses', `${course.id}.json`);
  const sealed = await fs.readFile(file, 'utf8');
  assert.doesNotMatch(sealed, /王小明|2023010101/);
  assert.match(sealed, /rowsEnc/);
  assert.ok((await fs.readFile(path.join(dataRoot, 'privacy.key'), 'utf8')).trim().length > 20);

  const listed = await service.gradebookList({ courseId: course.id });
  assert.equal(listed.data[0].stats.students[2].name, '王小明');
  const recalc = await service.gradebookRecalc({ courseId: course.id, gradeBookId: bookId, maxScore: 100 });
  assert.equal(recalc.ok, true);
  assert.equal(recalc.data.stats.count, 4);
  assert.doesNotMatch(await fs.readFile(file, 'utf8'), /王小明/);

  await service.securitySettings({ op: 'set', patch: { encryptGradeRows: false } });
  const plain = await fs.readFile(file, 'utf8');
  assert.match(plain, /王小明/);
  assert.equal(await fs.access(path.join(dataRoot, 'privacy.key')).then(() => true, () => false), true);
});

test('statsOnly keeps aggregates without storing new student rows and blocks recalc', async () => {
  const { service, dataRoot } = await freshService();
  const { data: course } = await service.createCourse({ packId: 'undergrad-lecture', fields: { name: 'UML', term: '2026-2027第一学期', teacher: '王老师' } });
  await service.securitySettings({ op: 'set', patch: { statsOnly: true } });
  const imported = await service.gradebookImport({
    courseId: course.id, fileName: '软件2401_UML期末成绩.csv',
    base64: Buffer.from(SAMPLE_CSV, 'utf8').toString('base64'), title: '期末考试',
  });
  assert.equal(imported.ok, true);
  assert.equal(imported.data.stats.count, 4);
  const stored = await fs.readFile(path.join(dataRoot, 'courses', `${course.id}.json`), 'utf8');
  assert.doesNotMatch(stored, /王小明|2023010101/);
  const recalc = await service.gradebookRecalc({ courseId: course.id, gradeBookId: imported.data.id });
  assert.equal(recalc.ok, false);
  assert.equal(recalc.code, 'stats-only');
});
