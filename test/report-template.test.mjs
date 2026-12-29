import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Store } from '../lib/store.js';
import { LessonService } from '../lib/service.js';
import { runLessonAction } from '../lib/actions.js';
import { unzipEntries } from '../lib/archive.js';
import {
  defaultReportTemplate, normalizeReportTemplate, buildReportContext,
  renderReportBody, renderReportHtml, reportTemplateCatalog,
} from '../lib/report-template.js';

const bundleDir = fileURLToPath(new URL('..', import.meta.url));

async function freshService() {
  const dataRoot = await fs.mkdtemp(path.join(os.tmpdir(), 'lw-tpl-'));
  const store = new Store({ dataRoot });
  const service = new LessonService({ store, bundleDir, dataRoot });
  await service.init();
  return { service, dataRoot };
}

const STUDENTS = [
  '班级,学号,姓名,总分,第1题,第2题',
  '计科2601,1,甲,88,20,18',
  '计科2601,2,乙,55,10,5',
  '计科2601,3,丙,92,25,17',
].join('\n');

test('default report templates cover all three school forms with one title each', () => {
  const catalog = reportTemplateCatalog();
  assert.deepEqual(catalog.kinds, ['exam-analysis', 'comprehensive-test', 'teaching-summary']);
  for (const kind of catalog.kinds) {
    const html = renderReportHtml(defaultReportTemplate(kind), buildReportContext({ courseName: '数据结构' }));
    assert.equal((html.match(/<h1>/g) ?? []).length, 1, `${kind} has exactly one title`);
    assert.match(html, /class="meta-card"/);
    assert.match(html, /<style>/);
  }
  assert.match(renderReportHtml(defaultReportTemplate('exam-analysis'), buildReportContext({})), /一式三份/);
  assert.match(renderReportHtml(defaultReportTemplate('comprehensive-test'), buildReportContext({})), /85~100分/);
  assert.match(renderReportHtml(defaultReportTemplate('teaching-summary'), buildReportContext({})), /课程标准执行情况说明/);
});

test('blank mode renders placeholders instead of grades or personal data', () => {
  const ctx = buildReportContext({
    courseName: '数据结构', term: '2025-2026 第二学期', teacher: '张老师', examTitle: '期末考试',
    items: [{ title: '期末考试', className: '计科2601', stats: { count: 40, avg: 85.5 } }],
  });
  const html = renderReportHtml(defaultReportTemplate('exam-analysis'), ctx, { blank: true });
  assert.doesNotMatch(html, /计科2601/);
  assert.doesNotMatch(html, /张老师/);
  assert.match(html, /____/);
  assert.match(html, /<th>合计<\/th>/);
});

test('normalizeReportTemplate clamps unknown blocks, invalid fields and oversized text', () => {
  const tpl = normalizeReportTemplate({
    kind: 'teaching-summary',
    name: 'X'.repeat(200),
    title: '本校教学总结',
    meta: [{ label: '课程', field: 'courseName' }, { label: '自定义', field: '<script>' }],
    blocks: [
      { type: 'heading', text: '一、概况' },
      { type: 'evil', text: 'ignored' },
      { type: 'paragraph', text: '<b>安全</b>{{courseName}}', field: 'unknown' },
      { type: 'table', columns: [{ key: 'bad', label: '坏列' }, { key: 'avg', label: '平均分' }] },
    ],
  });
  assert.equal(tpl.name.length, 80);
  assert.equal(tpl.blocks.length, 3);
  assert.equal(tpl.meta[1].field, '');
  assert.equal(tpl.blocks[2].columns.length, 2);
  assert.equal(tpl.blocks[2].columns[0].key, 'className');
  const html = renderReportHtml(tpl, buildReportContext({ courseName: '数据结构' }));
  assert.doesNotMatch(html, /<b>安全<\/b>/);
  assert.match(html, /&lt;b&gt;安全&lt;\/b&gt;/);
  assert.match(html, /<h1>本校教学总结<\/h1>/);
});

test('report templates save, list, export blank Word into library and drive gradebookReport', async () => {
  const { service, dataRoot } = await freshService();
  const { data: course } = await service.createCourse({
    packId: 'undergrad-lecture',
    fields: { name: '数据结构', term: '2026-2027 第一学期', teacher: '张老师' },
  });
  const csv = Buffer.from(STUDENTS, 'utf8').toString('base64');
  const imported = await service.gradebookImport({ courseId: course.id, fileName: '计科2601.csv', base64: csv });
  assert.equal(imported.ok, true);
  const examTitle = imported.data.title || '计科2601';

  const custom = defaultReportTemplate('exam-analysis');
  custom.name = '湘信院-课程考核试卷分析表';
  custom.title = '本校课程考核试卷分析表';
  custom.meta[1].label = '开课名称';
  custom.blocks.push({ type: 'note', text: '本校附加说明' });
  const saved = await service.reportTemplateSave(custom);
  assert.equal(saved.ok, true);
  assert.ok(saved.data.template.id);

  const listed = await service.reportTemplates();
  assert.equal(listed.ok, true);
  assert.equal(listed.data.templates.length, 1);
  assert.equal(listed.data.templates[0].name, '湘信院-课程考核试卷分析表');
  assert.ok(listed.data.catalog.fields.length > 0);

  const exported = await service.reportTemplateExport({ id: saved.data.template.id, format: 'docx' });
  assert.equal(exported.ok, true);
  assert.equal(exported.data.fileName, '湘信院-课程考核试卷分析表.docx');
  assert.ok(exported.data.saved?.path);
  const zip = unzipEntries(Buffer.from(exported.data.base64, 'base64'));
  const document = zip.get('word/document.xml').toString('utf8');
  assert.match(document, /本校课程考核试卷分析表/);
  assert.match(document, /本校附加说明/);
  assert.doesNotMatch(document, /计科2601/);
  const library = await service.templates();
  assert.ok(library.data.files.some((file) => file.path === exported.data.saved.path));
  const folder = library.data.folders.find((item) => item.name === '学校报告模板');
  assert.ok(folder, 'generated blank template is registered under a dedicated folder');

  const report = await service.gradebookReport({
    courseId: course.id, examTitle, kind: 'exam-analysis', templateId: saved.data.template.id,
  });
  assert.equal(report.ok, true);
  assert.match(report.data.html, /<h1>本校课程考核试卷分析表<\/h1>/);
  assert.match(report.data.html, /开课名称/);
  assert.match(report.data.html, /本校附加说明/);
  assert.match(report.data.html, /计科2601/);

  const docx = await service.gradebookReport({
    courseId: course.id, examTitle, kind: 'exam-analysis', format: 'docx', templateId: saved.data.template.id,
  });
  assert.equal(docx.ok, true);
  assert.match(docx.data.fileName, /\.docx$/);
  assert.doesNotMatch(docx.data.fileName, /\.docx\.docx$/);
  const reportZip = unzipEntries(Buffer.from(docx.data.base64, 'base64'));
  assert.equal((reportZip.get('word/document.xml').toString('utf8').match(/本校课程考核试卷分析表/g) ?? []).length, 1);

  const mismatch = await service.gradebookReport({
    courseId: course.id, examTitle, kind: 'teaching-summary', templateId: saved.data.template.id,
  });
  assert.equal(mismatch.ok, false);
  assert.equal(mismatch.code, 'template-kind-mismatch');

  const deleted = await service.reportTemplateDelete({ id: saved.data.template.id });
  assert.equal(deleted.ok, true);
  assert.equal((await service.reportTemplates()).data.templates.length, 0);
  await fs.rm(dataRoot, { recursive: true, force: true });
});

test('default gradebookReport path stays identical when no templateId is given', async () => {
  const { service, dataRoot } = await freshService();
  const { data: course } = await service.createCourse({
    packId: 'undergrad-lecture',
    fields: { name: '数据结构', term: '2026-2027 第一学期', teacher: '张老师' },
  });
  const csv = Buffer.from(STUDENTS, 'utf8').toString('base64');
  const imported = await service.gradebookImport({ courseId: course.id, fileName: '计科2601.csv', base64: csv });
  const examTitle = imported.data.title || '计科2601';
  const report = await service.gradebookReport({ courseId: course.id, examTitle, kind: 'exam-analysis' });
  assert.equal(report.ok, true);
  assert.match(report.data.html, /<h1>课程考核试卷分析表<\/h1>/);
  assert.match(report.data.html, /一式三份/);
  await fs.rm(dataRoot, { recursive: true, force: true });
});

test('custom columns keep the percent row aligned and filled reports honour conclusions and export masking', async () => {
  const { service, dataRoot } = await freshService();
  const { data: course } = await service.createCourse({
    packId: 'undergrad-lecture',
    fields: { name: '数据结构', term: '2025-2026 第二学期', teacher: '张老师' },
  });
  const csv = Buffer.from(STUDENTS, 'utf8').toString('base64');
  const imported = await service.gradebookImport({ courseId: course.id, fileName: '计科2601.csv', base64: csv });
  const examTitle = imported.data.title || '计科2601';
  const conclusion = await service.gradebookConclusion({ courseId: course.id, examTitle, mode: 'local' });
  assert.equal(conclusion.ok, true);

  const tpl = defaultReportTemplate('comprehensive-test');
  tpl.name = '本校综合测试';
  tpl.title = '本校综合测试报告';
  tpl.blocks = [
    { type: 'paragraph', text: '课程 {{courseName}}，考核 {{examTitle}}，平均分 {{avg}}，及格率 {{passRate}}' },
    {
      type: 'table',
      columns: [
        { key: 'className', label: '班级名称' },
        { key: 'count', label: '人数' },
        { key: 'avg', label: '平均分' },
        { key: 'passRate', label: '及格率' },
      ],
      showTotal: true,
      showPercentRow: true,
    },
    { type: 'conclusions', items: [{ key: 'difficulty', label: '本校难度评价' }, { key: 'measures', label: '本校改进措施' }] },
  ];
  const saved = await service.reportTemplateSave(tpl);
  const html = await service.gradebookReport({
    courseId: course.id, examTitle, kind: 'comprehensive-test',
    templateId: saved.data.template.id, remarks: { conclusion: conclusion.data.conclusion },
  });
  assert.equal(html.ok, true);
  assert.match(html.data.html, /<h1>本校综合测试报告<\/h1>/);
  assert.match(html.data.html, /课程 数据结构，考核 .*，平均分/);
  assert.match(html.data.html, /<td colspan="3">及格率/);
  assert.match(html.data.html, /本校难度评价：/);
  assert.match(html.data.html, new RegExp(conclusion.data.conclusion.difficulty.slice(0, 16)));
  assert.match(html.data.html, /计科2601/);
  assert.match(html.data.html, /张老师/);

  await service.securitySettings({ op: 'set', patch: { maskExport: true } });
  const masked = await service.gradebookReport({
    courseId: course.id, examTitle, kind: 'comprehensive-test', templateId: saved.data.template.id,
  });
  assert.equal(masked.ok, true);
  assert.doesNotMatch(masked.data.html, /计科2601/);
  assert.doesNotMatch(masked.data.html, /张老师/);
  await fs.rm(dataRoot, { recursive: true, force: true });
});

test('Agent may read report templates but cannot save, delete or export them', async () => {
  const { service, dataRoot } = await freshService();
  const listed = await runLessonAction(service, 'reporttemplates', {}, { allowSecurityWrite: false });
  assert.equal(listed.ok, true);
  for (const action of ['reporttemplatesave', 'reporttemplatedelete', 'reporttemplateexport']) {
    const blocked = await runLessonAction(service, action, {}, { allowSecurityWrite: false });
    assert.equal(blocked.ok, false);
    assert.equal(blocked.code, 'security-write-blocked');
  }
  await fs.rm(dataRoot, { recursive: true, force: true });
});
