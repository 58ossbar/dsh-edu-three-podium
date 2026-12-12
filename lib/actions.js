/**
 * One dispatch table for both callers: the /lesson session command and the
 * lesson_workbench agent tool. Neither may keep its own copy.
 */
const DIRECT = {
  paths: 'paths',
  list: 'listCourses',
  get: 'getCourse',
  create: 'createCourse',
  update: 'updateCourse',
  delete: 'deleteCourse',
  packs: 'listPacks',
  pack: 'getPack',
  packsave: 'savePack',
  mediaimport: 'mediaImport',
  docimport: 'docImport',
  export: 'exportDocument',
  reveal: 'reveal',
  assets: 'assets',
  assetdelete: 'assetDelete',
  patch: 'patchArtifactValues',
  status: 'setStatus',
  progress: 'progress',
};

const NODE_OPS = { add: 'addNode', update: 'updateNode', remove: 'removeNode' };
const ARTIFACT_OPS = { upsert: 'upsertArtifact', delete: 'deleteArtifact' };

export const ACTION_NAMES = [...Object.keys(DIRECT), 'node', 'artifact'];

const badPayload = (message) => ({ ok: false, code: 'bad-payload', message });

/** Run one action against the service and return the service result unchanged. */
export async function runLessonAction(service, action, payload = {}) {
  if (!ACTION_NAMES.includes(action)) {
    return { ok: false, code: 'bad-command', message: `unknown action: ${action}` };
  }
  const direct = DIRECT[action];
  if (direct) {
    if (typeof service?.[direct] !== 'function') {
      return { ok: false, code: 'not-implemented', message: `${action} is not available yet` };
    }
    return service[direct](payload ?? {});
  }
  const ops = action === 'node' ? NODE_OPS : ARTIFACT_OPS;
  const method = ops[payload?.op];
  if (!method) {
    return badPayload(`${action} needs op: ${Object.keys(ops).join('|')}`);
  }
  if (typeof service?.[method] !== 'function') {
    return { ok: false, code: 'not-implemented', message: `${action}.${payload.op} is not available yet` };
  }
  return service[method](payload ?? {});
}
