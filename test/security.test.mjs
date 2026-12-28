import { test } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Store } from '../lib/store.js';
import { LessonService } from '../lib/service.js';
import { runLessonAction } from '../lib/actions.js';
import { createLessonTool } from '../lib/tool.js';
import {
  passwordStrength, isAllowedModelUrl, sanitizeSecurityConfig, appendSecurityLog, DEFAULT_SECURITY_CONFIG,
} from '../lib/security.js';

const bundleDir = fileURLToPath(new URL('..', import.meta.url));
const SAMPLE_CSV = [
  '班级,学号,姓名,总分,第1题,第2题',
  '软件2401,1,张三,85,20,15',
  '软件2401,2,李四,55,10,5',
  '软件2401,3,王五,92,25,17',
  '软件2401,4,赵六,74,18,11',
].join('\n');

async function freshService() {
  const dataRoot = await fs.mkdtemp(path.join(os.tmpdir(), 'lw-sec-'));
  const service = new LessonService({ store: new Store({ dataRoot }), bundleDir, dataRoot });
  await service.init();
  return { service, dataRoot };
}
async function seedWithGrades(service) {
  const { data: course } = await service.createCourse({
    packId: 'undergrad-lecture',
    fields: { name: 'UML建模与设计模式', term: '2026-2027第一学期', teacher: '王老师' },
  });
  await service.gradebookImport({
    courseId: course.id, fileName: '软件2401_UML期末成绩.csv',
    base64: Buffer.from(SAMPLE_CSV, 'utf8').toString('base64'), title: '期末考试',
  });
  return course;
}

test('security helpers validate password strength, model URLs and audit entries', () => {
  assert.equal(passwordStrength('123').ok, false);
  assert.equal(passwordStrength('abc12345').ok, true);
  assert.ok(passwordStrength('abc12345!@#XYZ').score >= 2);
  assert.equal(isAllowedModelUrl('https://api.example.com/v1', true).ok, true);
  assert.equal(isAllowedModelUrl('http://127.0.0.1:11434/v1', true).ok, true);
  assert.equal(isAllowedModelUrl('http://api.example.com/v1', true).ok, false);
  assert.equal(isAllowedModelUrl('http://api.example.com/v1', false).ok, true);
  assert.equal(isAllowedModelUrl('not a url', true).ok, false);
  assert.deepEqual(sanitizeSecurityConfig({ lockMinutes: 999, lockHash: 'leak' }), DEFAULT_SECURITY_CONFIG);
  const log = appendSecurityLog([], { action: 'backup', target: 'a\nb', result: 'ok', detail: 'x'.repeat(300) });
  assert.equal(log.length, 1);
  assert.equal(log[0].target, 'a b');
  assert.equal(log[0].detail.length, 160);
});

test('securitySettings keeps only known boolean switches and never exposes keys', async () => {
  const { service } = await freshService();
  const initial = await runLessonAction(service, 'security', { op: 'get' });
  assert.equal(initial.ok, true);
  for (const [key, value] of Object.entries(DEFAULT_SECURITY_CONFIG)) {
    assert.equal(initial.data[key], value, key);
  }
  assert.equal(initial.data.aiNetwork, DEFAULT_SECURITY_CONFIG.aiNetwork);
  assert.equal(typeof initial.data.modelConfigured, 'boolean');
  assert.equal('apiKey' in initial.data, false);

  const set = await service.securitySettings({ op: 'set', patch: { aiNetwork: false, privacyPreview: true, omitTeacher: true, maskDisplay: true } });
  assert.equal(set.ok, true);
  assert.equal(set.data.aiNetwork, false);
  assert.equal(set.data.privacyPreview, true);
  assert.equal(set.data.omitTeacher, true);
  assert.equal(set.data.maskDisplay, true);
  assert.deepEqual(Object.keys(set.data).sort(), Object.keys(DEFAULT_SECURITY_CONFIG).sort());
});

test('security log records sensitive actions without storing passwords, and can be cleared', async () => {
  const { service, dataRoot } = await freshService();
  await seedWithGrades(service);
  const backup = await runLessonAction(service, 'backup', { password: 'SECRET_PASSWORD', includeMedia: false });
  assert.equal(backup.ok, true);
  const reveal = await runLessonAction(service, 'reveal', { path: path.join(dataRoot, 'missing-file'), mode: 'file' });
  assert.equal(reveal.ok, false);

  const log = await runLessonAction(service, 'securitylog', { op: 'list' });
  assert.equal(log.ok, true);
  assert.ok(log.data.events.some((e) => e.action === 'backup' && e.result === 'ok'));
  assert.ok(log.data.events.some((e) => e.action === 'reveal' && e.result === 'failed'));
  assert.equal(JSON.stringify(log.data.events).includes('SECRET_PASSWORD'), false);

  const cleared = await service.securityLog({ op: 'clear' });
  assert.equal(cleared.ok, true);
  assert.deepEqual((await service.securityLog({ op: 'list' })).data.events, []);
});

test('Agent tool cannot change security settings or clear the audit log', async () => {
  const { service } = await freshService();
  const tool = createLessonTool({ service });
  const read = await tool.execute({ action: 'security', payload: { op: 'get' } });
  assert.equal(read.ok, true);
  const write = await tool.execute({ action: 'security', payload: { op: 'set', patch: { aiNetwork: false } } });
  assert.equal(write.ok, false);
  assert.equal(write.code, 'security-write-blocked');
  const clear = await tool.execute({ action: 'securitylog', payload: { op: 'clear' } });
  assert.equal(clear.ok, false);
  assert.equal((await service.securitySettings({ op: 'get' })).data.aiNetwork, true);
});

test('AI network switch and HTTPS-only guard block outbound requests and fall back to local conclusions', async () => {
  let requests = 0;
  const server = http.createServer((_req, res) => {
    requests += 1;
    res.writeHead(200, { 'content-type': 'application/json' });
    res.end(JSON.stringify({ choices: [{ message: { content: JSON.stringify({
      difficulty: 'AI', coverage: 'AI', quantity: 'AI', mastery: 'AI', measures: 'AI',
    }) } }] }));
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
    const course = await seedWithGrades(service);
    const off = await service.securitySettings({ op: 'set', patch: { aiNetwork: false } });
    assert.equal(off.ok, true);
    const blocked = await service.gradebookConclusion({ courseId: course.id, examTitle: '期末考试', mode: 'ai' });
    assert.equal(blocked.ok, true);
    assert.equal(blocked.data.source, 'local');
    assert.match(blocked.data.error, /关闭 AI 网络分析/);
    assert.equal(requests, 0);

    await service.securitySettings({ op: 'set', patch: { aiNetwork: true } });
    const allowed = await service.gradebookConclusion({ courseId: course.id, examTitle: '期末考试', mode: 'ai' });
    assert.equal(allowed.data.source, 'ai');
    assert.equal(requests, 1);

    const audit = await service.securityLog({ op: 'list' });
    assert.ok(audit.data.events.some((e) => e.action === 'ai-conclusion' && e.result === 'blocked'));
    assert.ok(audit.data.events.some((e) => e.action === 'ai-conclusion' && e.result === 'sent'));
  } finally {
    server.close();
    for (const [key, value] of Object.entries(prev)) {
      if (value === undefined) delete process.env[key]; else process.env[key] = value;
    }
  }
});

test('privacyPreview masks teacher name in HTML preview only', async () => {
  const { service } = await freshService();
  const course = await seedWithGrades(service);
  const normal = await service.gradebookReport({ courseId: course.id, examTitle: '期末考试', kind: 'comprehensive-test' });
  assert.equal(normal.ok, true);
  assert.match(normal.data.html, /王老师/);
  await service.securitySettings({ op: 'set', patch: { privacyPreview: true } });
  const masked = await service.gradebookReport({ courseId: course.id, examTitle: '期末考试', kind: 'comprehensive-test' });
  assert.match(masked.data.html, /已脱敏/);
  assert.doesNotMatch(masked.data.html, /王老师/);
  const docx = await service.gradebookReport({ courseId: course.id, examTitle: '期末考试', kind: 'comprehensive-test', format: 'docx' });
  assert.equal(docx.ok, true);
  assert.ok(Buffer.from(docx.data.base64, 'base64').length > 1000);
});
