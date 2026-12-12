import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseLessonLine, createLessonCommand, runLessonLine } from '../lib/command.js';
import { runLessonAction } from '../lib/actions.js';

test('parses action and JSON payload', () => {
  assert.deepEqual(parseLessonLine('/lesson get {"courseId":"c1"}'), { action: 'get', payload: { courseId: 'c1' } });
  assert.deepEqual(parseLessonLine('lesson list'), { action: 'list', payload: {} });
  assert.deepEqual(parseLessonLine('/lesson node {"op":"add","title":"第1章"}'), {
    action: 'node',
    payload: { op: 'add', title: '第1章' },
  });
});

test('rejects malformed command lines', () => {
  assert.throws(() => parseLessonLine('/lesson'), /.+/);
  assert.throws(() => parseLessonLine('/lesson get not-json'), /not JSON/);
  assert.throws(() => parseLessonLine('/lesson get [1,2]'), /JSON object/);
});

test('rejects a bad action before touching the service', async () => {
  const fake = {
    getCourse: () => {
      throw new Error('should not be called');
    },
  };
  const r = await runLessonAction(fake, 'nope', {});
  assert.equal(r.ok, false);
  assert.match(r.message, /unknown action/);
});

test('node and artifact dispatch on op and say so when op is missing', async () => {
  const calls = [];
  const fake = {
    addNode: async (payload) => {
      calls.push(['addNode', payload]);
      return { ok: true, data: { added: true } };
    },
  };
  await runLessonAction(fake, 'node', { op: 'add', title: 'x' });
  assert.deepEqual(calls, [['addNode', { op: 'add', title: 'x' }]]);
  const missing = await runLessonAction(fake, 'node', {});
  assert.equal(missing.ok, false);
  assert.equal(missing.code, 'bad-payload');
});

test('a failing service result is returned unchanged', async () => {
  const r = await runLessonAction(
    { getCourse: async () => ({ ok: false, code: 'course-not-found', message: 'x' }) },
    'get',
    { courseId: 'c9' },
  );
  assert.equal(r.ok, false);
  assert.equal(r.code, 'course-not-found');
});

test('command wraps the result as JSON text for the panel', async () => {
  const command = createLessonCommand({ service: { listCourses: async () => ({ ok: true, data: [{ id: 'c1' }] }) } });
  const out = await command.handler('/lesson list');
  assert.equal(out.kind, 'success');
  assert.deepEqual(JSON.parse(out.text), { ok: true, data: [{ id: 'c1' }] });
});

test('the command declares its input as a descriptor, not a bare string', () => {
  const command = createLessonCommand({ service: {} });
  assert.equal(typeof command.input, 'object');
  assert.equal(typeof command.input.hint, 'string');
  assert.ok(command.input.hint.length > 0);
  assert.equal(command.name, 'lesson');
  assert.equal(typeof command.handler, 'function');
});

test('a bad command line becomes an error result, not a throw', async () => {
  const out = await runLessonLine({}, '/lesson');
  assert.equal(out.kind, 'error');
  assert.equal(JSON.parse(out.text).code, 'bad-command');
});
