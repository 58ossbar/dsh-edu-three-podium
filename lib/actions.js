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
  artifactfile: 'setArtifactFile',
  export: 'exportDocument',
  reveal: 'reveal',
  assets: 'assets',
  library: 'library',
  libraryfolderadd: 'libraryFolderAdd',
  libraryfolderrename: 'libraryFolderRename',
  libraryfoldericon: 'libraryFolderIcon',
  libraryfolderdelete: 'libraryFolderDelete',
  libraryfoldermove: 'libraryFolderMove',
  libraryrename: 'libraryRename',
  librarymove: 'libraryMove',
  librarycopy: 'libraryCopy',
  assetdelete: 'assetDelete',
  assetsaveas: 'assetSaveAs',
  assetread: 'readAssetText',
  assetbinary: 'assetBinary',
  pdfsave: 'exportPdfFromHtml',
  templates: 'templates',
  templateimport: 'templateImport',
  templatefolderadd: 'templateFolderAdd',
  templatefolderrename: 'templateFolderRename',
  templatefolderdelete: 'templateFolderDelete',
  templatefoldermove: 'templateFolderMove',
  templaterename: 'templateRename',
  templatemove: 'templateMove',
  templatedelete: 'templateDelete',
  templateuse: 'templateUse',
  patch: 'patchArtifactValues',
  status: 'setStatus',
  progress: 'progress',
  homeworkexport: 'exportHomework',
  chaoxingexport: 'exportChaoxing',
  importedlist: 'importedList',
  importedget: 'importedGet',
  importedimport: 'importedImport',
  importeddelete: 'importedDelete',
  importedassets: 'importedAssets',
  importedadopt: 'importedAdopt',
  trash: 'trash',
  restore: 'restoreCourse',
  purge: 'purgeCourse',
  outlineimport: 'importOutline',
  outlinedraft: 'outlineDraft',
  versions: 'versions',
  versionsave: 'versionsave',
  versionrestore: 'versionrestore',
  versiondelete: 'versiondelete',
  backup: 'backup',
  backupdir: 'backupDirectory',
  backupcourse: 'backupCourse',
  restorebackup: 'restoreBackup',
  security: 'securitySettings',
  securitylog: 'securityLog',
  repair: 'repairCourse',
  migrate: 'migrate',
  gradebookimport: 'gradebookImport',
  gradebooklist: 'gradebookList',
  gradebookrecalc: 'gradebookRecalc',
  gradebookdelete: 'gradebookDelete',
  gradebookreport: 'gradebookReport',
  gradebookconclusion: 'gradebookConclusion',
  templateexport: 'templateExport',
  reporttemplates: 'reportTemplates',
  reporttemplatesave: 'reportTemplateSave',
  reporttemplatedelete: 'reportTemplateDelete',
  reporttemplateexport: 'reportTemplateExport',
  mindmapexport: 'mindmapExport',
};

const NODE_OPS = { add: 'addNode', append: 'appendNode', update: 'updateNode', hours: 'setNodeHours', remove: 'removeNode', move: 'moveNode' };
const ARTIFACT_OPS = { upsert: 'upsertArtifact', delete: 'deleteArtifact' };
const ASSIGNMENT_OPS = { upsert: 'upsertAssignment', delete: 'deleteAssignment' };
const HOMEWORK_OPS = { assign: 'assignHomework', update: 'assignHomework', delete: 'deleteHomework' };
const EXAM_OPS = { schedule: 'scheduleExam', delete: 'deleteExam' };
const CLASS_OPS = { add: 'addTeachingClass', rename: 'renameTeachingClass', remove: 'removeTeachingClass', progress: 'setTeachingProgress' };

export const ACTION_NAMES = [...Object.keys(DIRECT), 'node', 'artifact', 'assignment', 'homework', 'exam', 'classes'];

const badPayload = (message) => ({ ok: false, code: 'bad-payload', message });

// Sensitive actions recorded in the local metadata-only security log.
const AUDIT_ACTIONS = new Set([
  'backup', 'backupdir', 'backupcourse', 'restorebackup',
  'importedimport', 'importedadopt', 'delete', 'purge', 'reveal', 'gradebookdelete', 'templateexport', 'mindmapexport',
]);
const SECURITY_WRITE_OPS = new Set(['set']);
const REPORT_TEMPLATE_WRITE_OPS = new Set(['reporttemplatesave', 'reporttemplatedelete', 'reporttemplateexport']);

async function auditAction(service, action, payload, result) {
  try {
    if (typeof service?.logSecurityEvent !== 'function') return;
    const target = String(
      payload?.courseId || payload?.path || payload?.archivePath || payload?.fileName || payload?.importedId || ''
    ).slice(0, 120);
    const op = payload?.op ? `:${String(payload.op).slice(0, 30)}` : '';
    await service.logSecurityEvent({
      action: `${action}${op}`,
      target,
      result: result?.ok === false ? 'failed' : 'ok',
      detail: result?.ok === false ? String(result?.code ?? '').slice(0, 40) : '',
    });
  } catch {
    // Audit logging never changes the result of the audited action.
  }
}

/** Run one action against the service and return the service result unchanged. */
export async function runLessonAction(service, action, payload = {}, { allowSecurityWrite = true } = {}) {
  if (!ACTION_NAMES.includes(action)) {
    return { ok: false, code: 'bad-command', message: `unknown action: ${action}` };
  }
  if (!allowSecurityWrite) {
    if (action === 'security' && SECURITY_WRITE_OPS.has(payload?.op)) {
      return { ok: false, code: 'security-write-blocked', message: 'Agent 不能修改安全设置' };
    }
    if (action === 'securitylog' && payload?.op === 'clear') {
      return { ok: false, code: 'security-write-blocked', message: 'Agent 不能清空安全日志' };
    }
    if (REPORT_TEMPLATE_WRITE_OPS.has(action)) {
      return { ok: false, code: 'security-write-blocked', message: 'Agent 不能修改或导出学校报告模板' };
    }
    if (action === 'mindmapexport') {
      return { ok: false, code: 'security-write-blocked', message: 'Agent 不能导出思维导图文件' };
    }
    if (action === 'assetbinary') {
      return { ok: false, code: 'security-write-blocked', message: 'Agent 不能读取媒体二进制内容' };
    }
  }
  const direct = DIRECT[action];
  if (direct) {
    if (typeof service?.[direct] !== 'function') {
      return { ok: false, code: 'not-implemented', message: `${action} is not available yet` };
    }
    const result = await service[direct](payload ?? {});
    if (AUDIT_ACTIONS.has(action)) await auditAction(service, action, payload, result);
    return result;
  }
  const ops =
    action === 'node'
      ? NODE_OPS
      : action === 'artifact'
        ? ARTIFACT_OPS
        : action === 'assignment'
          ? ASSIGNMENT_OPS
          : action === 'exam'
            ? EXAM_OPS
            : action === 'classes'
              ? CLASS_OPS
              : HOMEWORK_OPS;
  const method = ops[payload?.op];
  if (!method) {
    return badPayload(`${action} needs op: ${Object.keys(ops).join('|')}`);
  }
  if (typeof service?.[method] !== 'function') {
    return { ok: false, code: 'not-implemented', message: `${action}.${payload.op} is not available yet` };
  }
  return service[method](payload ?? {});
}
