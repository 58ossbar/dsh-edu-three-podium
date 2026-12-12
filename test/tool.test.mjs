import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createLessonTool, LESSON_TOOL_DESCRIPTION } from '../lib/tool.js';

test('tool description tells the model to read revision before writing', () => {
  assert.match(LESSON_TOOL_DESCRIPTION, /baseRevision/);
  assert.match(LESSON_TOOL_DESCRIPTION, /list/);
  assert.match(LESSON_TOOL_DESCRIPTION, /revision-conflict/);
});

test('the definition carries the output contract register() requires', () => {
  const tool = createLessonTool({ service: {} });
  assert.equal(tool.name, 'lesson_workbench');
  assert.equal(typeof tool.output.render, 'function');
  assert.equal(tool.output.schema.type, 'object');
  assert.equal(tool.parameters.action.required, true);
  const blocks = tool.output.render({}, { ok: true });
  assert.deepEqual(blocks, [{ type: 'text', text: '{"ok":true}' }]);
});

test('execute rejects an unknown action without calling the service', async () => {
  const tool = createLessonTool({
    service: {
      getCourse: () => {
        throw new Error('should not be called');
      },
    },
  });
  const out = await tool.execute({ action: 'nope', payload: {} });
  assert.equal(out.ok, false);
  assert.match(out.message, /unknown action/);
});

test('execute delegates to the same service method the command uses', async () => {
  const calls = [];
  const tool = createLessonTool({
    service: {
      listCourses: async () => {
        calls.push('listCourses');
        return { ok: true, data: [] };
      },
    },
  });
  const out = await tool.execute({ action: 'list' });
  assert.deepEqual(calls, ['listCourses']);
  assert.equal(out.ok, true);
});
