import { runLessonAction } from './actions.js';

const badCommand = (message) => Object.assign(new Error(message), { code: 'bad-command' });

/** `/lesson <action> <json>` → `{ action, payload }`. Throws a `bad-command` error otherwise. */
export function parseLessonLine(line) {
  const text = String(line ?? '').trim();
  // A command adapter hands over only the text after the name (rawInput), while
  // a test or the panel may pass the whole line. Both are accepted.
  const rest = text.replace(/^\/?lesson\b/i, '').trim();
  if (!rest) throw badCommand('missing action');
  const split = rest.search(/\s/);
  const action = split === -1 ? rest : rest.slice(0, split);
  const rawPayload = split === -1 ? '' : rest.slice(split + 1).trim();
  let payload = {};
  if (rawPayload) {
    try {
      payload = JSON.parse(rawPayload);
    } catch (error) {
      throw badCommand(`payload is not JSON: ${error.message}`);
    }
  }
  if (payload === null || typeof payload !== 'object' || Array.isArray(payload)) {
    throw badCommand('payload must be a JSON object');
  }
  return { action, payload };
}

function errorResult(code, message) {
  return { kind: 'error', text: JSON.stringify({ ok: false, code, message }) };
}

/** Parse, dispatch, and format for a command surface: `{ kind, text }`. */
export async function runLessonLine(service, line) {
  let parsed;
  try {
    parsed = parseLessonLine(line);
  } catch (error) {
    return errorResult(error.code ?? 'bad-command', error.message);
  }
  const result = await runLessonAction(service, parsed.action, parsed.payload);
  return { kind: result?.ok ? 'success' : 'error', text: JSON.stringify(result) };
}

function normalizeInput(input) {
  if (typeof input === 'string') return input;
  if (input && typeof input === 'object') {
    return input.rawInput ?? input.input ?? input.line ?? input.text ?? '';
  }
  return '';
}

export function createLessonCommand({ service, description }) {
  return {
    name: 'lesson',
    description: description ?? '备课工作台：读取与写入课程、骨架和产出物。',
    // `input` is a CommandInputDescriptor, not a bare hint string: passing a
    // string makes the registry read `.hint` as undefined and refuse the whole
    // registration.
    input: { hint: '<action> <json>' },
    handler: async (input) => runLessonLine(service, normalizeInput(input)),
  };
}
