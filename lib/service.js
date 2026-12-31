import path from 'node:path';
import os from 'node:os';
import fs from 'node:fs/promises';
import fsSync from 'node:fs';
import { createRequire } from 'node:module';
import childProcess from 'node:child_process';
import { promises as fsPromises } from 'node:fs';
import { promisify } from 'node:util';
import { Store, atomicWrite } from './store.js';
import { packArchive, unpackArchive, sealBytes, unsealBytes, isSealed } from './archive.js';
import { htmlToDocx, officeToHtml } from './docx.js';
import { resolvePack, listBuiltinPacks, listUserPacks, validatePack } from './pack.js';
import {
  newCourse,
  findNode,
  insertNode,
  insertSiblingAfter,
  normalizeSiblingOrders,
  removeNodeById,
  validateLevelKey,
  walkNodes,
} from './model.js';
import { recomputeLessons, courseHours, nodeHours } from './hours.js';
import { htmlToMarkdown } from './html-to-md.js';
import { renderMathHtml, renderMathForDocx, renderMathInHtml } from './math.js';
import { KATEX_CSS, katexCssFor } from './katex-style.js';
import { parseOutline, outlineToTree } from './outline.js';
import { migrateCourse } from './migrate.js';
import { MAX_NUMBERED_DEPTH, nodeNumbers } from './numbering.js';
import { formatArticleHtml, normalizeArticlePreset } from './article-format.js';
import { isSafeId, sanitizeRichHtml } from './sanitize.js';
import {
  SECURITY_CONFIG_NAME, SECURITY_LOG_NAME, DEFAULT_SECURITY_CONFIG, SECURITY_LOG_MAX,
  sanitizeSecurityConfig, publicSecurityConfig, isAllowedModelUrl, appendSecurityLog,
} from './security.js';
import { formatChaoxingQuestions, formatChaoxingAssignments, chaoxingDocx } from './chaoxing.js';
import {
  parseGradeTable, inferGradeMapping, computeGradeStats, combineGradeStats, detectClassName,
  buildAnalysisHtml, buildCourseSummaryHtml, buildTeachingSummaryHtml,
  buildExamAnalysisHtml, buildComprehensiveTestHtml, inferReportTerm,
  buildComprehensiveConclusion, buildComprehensivePrompt, COMPREHENSIVE_CONCLUSION_KEYS,
} from './grades.js';
import {
  maskName, maskClassName, maskGradeBook, maskReportHtml, maskAiArgs,
  localPrivacyKey, sealJson, unsealJson,
} from './privacy.js';
import {
  defaultReportTemplate, normalizeReportTemplate, buildReportContext,
  renderReportBody, renderReportHtml, reportTemplateCatalog,
} from './report-template.js';
import { mindmapLayout, mindmapSvg, mindmapMarkdown, mindmapStandaloneHtml } from './mindmap.js';

// Promise-based file writer bound explicitly from node:fs (no behaviour change).
const writeFile = fsPromises.writeFile;
const BACKUP_CONFIG_NAME = 'backup-config.json';
const BACKUP_KEEP_DEFAULT = 10;
const BACKUP_KEEP_MAX = 50;
const BACKUP_FILE_RE = /^三尺讲台.*\.(?:dshbak|zip)$/;
import {
  PACKAGE_FORMAT,
  PACKAGE_SPEC_VERSION,
  buildCourseContent,
  buildStudentCourseContent,
  buildSnapshot,
  collectAttachments,
  diffSnapshots,
  renderChangelog,
  sha256Hex,
} from './package.js';

const ok = (data) => ({ ok: true, data });
const fail = (code, message, data) => ({ ok: false, code, message, ...(data === undefined ? {} : { data }) });
const MEDIA_MIME = {
  png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp',
  bmp: 'image/bmp', svg: 'image/svg+xml',
  mp3: 'audio/mpeg', wav: 'audio/wav', m4a: 'audio/mp4', ogg: 'audio/ogg', aac: 'audio/aac',
  mp4: 'video/mp4', webm: 'video/webm', mov: 'video/quicktime', m4v: 'video/x-m4v',
  pdf: 'application/pdf', doc: 'application/msword',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  xls: 'application/vnd.ms-excel', xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  ppt: 'application/vnd.ms-powerpoint',
  pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  txt: 'text/plain', md: 'text/markdown', zip: 'application/zip', json: 'application/json',
};
const startFile = childProcess.execFile;
const execFileAsync = promisify(startFile);
const nodeRequire = createRequire(import.meta.url);

/** Find a local Chromium-family browser that supports --print-to-pdf. */
function findPdfBrowser() {
  const pf = process.env.ProgramFiles || 'C:\\Program Files';
  const pf86 = process.env['ProgramFiles(x86)'] || 'C:\\Program Files (x86)';
  const local = process.env.LOCALAPPDATA || path.join(os.homedir(), 'AppData', 'Local');
  const candidates = [
    process.env.EDGE_PATH,
    process.env.CHROME_PATH,
    ...(process.platform === 'win32'
      ? [
          path.join(pf86, 'Microsoft', 'Edge', 'Application', 'msedge.exe'),
          path.join(pf, 'Microsoft', 'Edge', 'Application', 'msedge.exe'),
          path.join(local, 'Microsoft', 'Edge', 'Application', 'msedge.exe'),
          path.join(pf, 'Google', 'Chrome', 'Application', 'chrome.exe'),
          path.join(pf86, 'Google', 'Chrome', 'Application', 'chrome.exe'),
          path.join(local, 'Google', 'Chrome', 'Application', 'chrome.exe'),
        ]
      : []),
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/usr/bin/google-chrome',
    '/usr/bin/chromium',
    '/usr/bin/chromium-browser',
  ].filter(Boolean);
  return candidates.find((file) => {
    try {
      return fsSync.statSync(file).isFile();
    } catch {
      return false;
    }
  }) || null;
}

// Library text files may come from Windows editors in UTF-8, UTF-16 or GB18030/GBK.
// Decode strictly as UTF-8 first and fall back to GB18030 to avoid mojibake in previews.
function decodeTextBuffer(buffer) {
  if (buffer.length >= 3 && buffer[0] === 0xef && buffer[1] === 0xbb && buffer[2] === 0xbf) {
    return { text: buffer.subarray(3).toString('utf8'), encoding: 'utf-8' };
  }
  if (buffer.length >= 2 && buffer[0] === 0xff && buffer[1] === 0xfe) {
    return { text: new TextDecoder('utf-16le').decode(buffer.subarray(2)), encoding: 'utf-16le' };
  }
  if (buffer.length >= 2 && buffer[0] === 0xfe && buffer[1] === 0xff) {
    return { text: new TextDecoder('utf-16be').decode(buffer.subarray(2)), encoding: 'utf-16be' };
  }
  let utf8 = null;
  let utf8Bad = 0;
  try {
    utf8 = new TextDecoder('utf-8', { fatal: true }).decode(buffer);
  } catch {
    utf8 = new TextDecoder('utf-8').decode(buffer);
    utf8Bad = (utf8.match(/\uFFFD/g) || []).length;
  }
  if (utf8Bad === 0) return { text: utf8, encoding: 'utf-8' };
  try {
    const gb = new TextDecoder('gb18030').decode(buffer);
    if (!gb.includes('\uFFFD')) return { text: gb, encoding: 'gb18030' };
  } catch { /* TextDecoder may lack gb18030; keep the UTF-8 result */ }
  return { text: utf8, encoding: 'utf-8' };
}

// Icons a library folder may display. Kept in sync with FOLDER_ICONS in src/client.js.
const LIBRARY_FOLDER_ICONS = new Set([
  'folder', 'book', 'file', 'image', 'video', 'audio', 'code', 'data',
  'calendar', 'task', 'star', 'heart', 'tag', 'grid',
  'word', 'pdf', 'excel', 'ppt', 'txt', 'zip',
]);

function mapError(error) {
  if (error?.code === 'revision-conflict') return fail('revision-conflict', error.message, error.current);
  if (error?.code) return fail(error.code, error.message, error.current);
  return fail('internal', error?.message ?? String(error));
}

/** Sanitise prose HTML on every node of an imported course (including group children). */
function sanitizeCourseNodes(nodes) {
  return (nodes ?? []).map((node) => ({
    ...node,
    ...(typeof node.contentHtml === 'string' ? { contentHtml: sanitizeRichHtml(node.contentHtml) } : {}),
    ...(Array.isArray(node.children) ? { children: sanitizeCourseNodes(node.children) } : {}),
  }));
}

const MAX_COURSE_HOURS = 2000;

/** "09:00" + 120 -> "11:00"; anything unparseable falls back to the start. */
function addMinutes(time, minutes) {
  const match = /^(\d{1,2}):(\d{2})$/.exec(String(time ?? '').trim());
  if (!match) return String(time ?? '');
  const total = Number(match[1]) * 60 + Number(match[2]) + Number(minutes || 0);
  const hours = Math.floor((total % (24 * 60)) / 60);
  const mins = total % 60;
  return `${String(hours).padStart(2, '0')}:${String(mins).padStart(2, '0')}`;
}

function newId(prefix) {
  return `${prefix}-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
}

/** Basename -> new absolute path for every attachment copied into a course. */
function repointFiles(course, files) {
  if (!(files instanceof Map) || files.size === 0) return;
  const destOf = (value) => {
    const raw = typeof value === 'string' ? value : String(value?.path ?? value?.name ?? '');
    return files.get(path.basename(raw));
  };
  const apply = (node) => {
    for (const key of ['resources', 'media']) {
      if (!Array.isArray(node[key])) continue;
      node[key] = node[key].map((item) => {
        const dest = destOf(item);
        if (!dest) return item;
        return typeof item === 'string' ? dest : { ...item, path: dest };
      });
    }
    for (const child of node.children ?? []) apply(child);
  };
  for (const node of course.nodes ?? []) apply(node);
  for (const artifact of course.artifacts ?? []) {
    const dest = destOf(artifact.file?.path);
    if (dest) artifact.file = { ...artifact.file, path: dest };
  }
}

/** Does a structured-document value carry any content? Mirrors the overview card's check. */
function isFilledEntry(entry) {
  if (entry === undefined || entry === null) return false;
  const value = entry && typeof entry === 'object' ? entry.value : entry;
  if (value !== undefined && value !== null && String(value).trim() !== '') return true;
  const rows = entry && typeof entry === 'object' ? entry.rows : null;
  return (
    Array.isArray(rows) &&
    rows.some((row) => Object.values(row ?? {}).some((cell) => String(cell ?? '').trim() !== ''))
  );
}

/** Filled section count of one course-level document. */
function filledSectionCount(doc, definition) {
  if (!doc) return 0;
  const values = doc.values ?? {};
  return (definition.sections ?? []).filter(
    (section) =>
      isFilledEntry(values[section.key]) ||
      isFilledEntry(values[`${section.key}.value`]) ||
      isFilledEntry(values[`${section.key}.rows`]),
  ).length;
}

/**
 * Course-document progress for the gallery card: each of the pack's document
 * slots scores 1 when a linked file exists on disk, otherwise the share of
 * its sections that carry content. Four slots → 0..1.
 */
async function courseDocProgress(course, pack) {
  const definitions = pack?.artifacts ?? [];
  if (definitions.length === 0) return 0;
  let score = 0;
  for (const definition of definitions) {
    const doc = (course.artifacts ?? []).find((item) => !item.anchorNodeId && item.kind === definition.key);
    if (doc?.file?.path) {
      const info = await fs.stat(doc.file.path).catch(() => null);
      if (info?.isFile()) {
        score += 1;
        continue;
      }
    }
    const total = (definition.sections ?? []).length;
    if (total > 0) score += filledSectionCount(doc, definition) / total;
  }
  return Math.round((score / definitions.length) * 10000) / 10000;
}

function countLeafNodes(nodes) {
  let count = 0;
  walkNodes(nodes, (node) => {
    if ((node.children ?? []).length === 0) count += 1;
  });
  return count;
}

/** Files this session exported; reveal may open them outside the data root. */
const exportedPaths = new Set();

/** Read the model settings configured by the host (or an injected override); never returned to callers. */
function readDshModelConfig(override = null) {
  if (override && typeof override === 'object') {
    return {
      baseUrl: String(override.baseUrl || process.env.DSH_MODEL_BASE_URL || '').trim(),
      apiKey: String(override.apiKey || process.env.DSH_MODEL_API_KEY || '').trim(),
      model: String(override.model || process.env.DSH_MODEL_NAME || '').trim(),
      temperature: override.temperature !== undefined && Number.isFinite(Number(override.temperature))
        ? Number(override.temperature)
        : (process.env.DSH_MODEL_TEMPERATURE ? Number(process.env.DSH_MODEL_TEMPERATURE) : 0.2),
    };
  }
  const candidates = [
    path.join(os.homedir(), 'AppData', 'Roaming', 'DS Harness', 'data', 'settings.json'),
    path.join(os.homedir(), '.config', 'DS Harness', 'settings.json'),
  ];
  let file = {};
  for (const candidate of candidates) {
    try {
      if (fsSync.existsSync(candidate)) { file = JSON.parse(fsSync.readFileSync(candidate, 'utf8')); break; }
    } catch { /* ignore unreadable host settings */ }
  }
  return {
    baseUrl: String(process.env.DSH_MODEL_BASE_URL || file.baseUrl || '').trim(),
    apiKey: String(process.env.DSH_MODEL_API_KEY || file.apiKey || '').trim(),
    model: String(process.env.DSH_MODEL_NAME || file.model || '').trim(),
    temperature: process.env.DSH_MODEL_TEMPERATURE
      ? Number(process.env.DSH_MODEL_TEMPERATURE)
      : (Number.isFinite(Number(file.temperature)) ? Number(file.temperature) : 0.2),
  };
}

/** Ask the DSH-configured OpenAI-compatible model for the five template conclusion items. */
async function requestAiConclusion(prompt, config) {
  const url = `${config.baseUrl.replace(/\/+$/, '')}/chat/completions`;
  const response = await fetch(url, {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${config.apiKey}` },
    body: JSON.stringify({
      model: config.model,
      temperature: config.temperature,
      messages: [
        { role: 'system', content: '你是本地备课助教，只依据给定成绩统计撰写学校报告结论，不编造未提供的数据。只输出 JSON 对象。' },
        { role: 'user', content: prompt },
      ],
    }),
    signal: AbortSignal.timeout(25000),
  });
  if (!response.ok) throw new Error(`模型接口返回 ${response.status}`);
  const json = await response.json();
  const raw = String(json?.choices?.[0]?.message?.content ?? '').trim();
  const cleaned = raw.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '').trim();
  const parsed = JSON.parse(cleaned);
  const out = {};
  for (const { key } of COMPREHENSIVE_CONCLUSION_KEYS) {
    if (typeof parsed[key] === 'string' && parsed[key].trim()) out[key] = parsed[key].trim().slice(0, 1200);
  }
  if (Object.keys(out).length < COMPREHENSIVE_CONCLUSION_KEYS.length) throw new Error('模型结论未包含全部 5 项');
  return out;
}

/** Open a stored gradebook, transparently unsealing its student rows when encrypted. */
function openGradeBook(book, key = '') {
  if (!book) return book;
  const rows = book.rowsEnc && key
    ? (unsealJson(book.rowsEnc, key) ?? [])
    : (Array.isArray(book.rows) ? book.rows : []);
  const students = book.stats?.studentsEnc && key
    ? (unsealJson(book.stats.studentsEnc, key) ?? [])
    : (Array.isArray(book.stats?.students) ? book.stats.students : []);
  return {
    ...book,
    rows,
    stats: book.stats ? { ...book.stats, students } : undefined,
  };
}

/** Store a gradebook according to the current privacy settings. */
function storeGradeBook(book, { encryptGradeRows = false, statsOnly = false, key = '' } = {}) {
  const { rows, rowsEnc, stats: rawStats, ...rest } = book;
  const open = openGradeBook(book, key);
  const stats = rawStats ? { ...rawStats } : undefined;
  if (stats) {
    delete stats.studentsEnc;
    stats.students = open.stats?.students ?? [];
  }
  if (statsOnly) return rest;
  if (encryptGradeRows && key) {
    const next = { ...rest, rowsEnc: sealJson(open.rows ?? [], key) };
    if (stats) {
      stats.studentsEnc = sealJson(stats.students, key);
      stats.students = [];
    }
    next.stats = stats;
    return next;
  }
  return { ...rest, rows: open.rows ?? [], ...(stats ? { stats } : {}) };
}

export class LessonService {
  #packCache = new Map();

  constructor({ store, bundleDir, dataRoot, modelConfig = null, saveDialog = null }) {
    this.store = store ?? new Store({ dataRoot });
    this.bundleDir = bundleDir;
    this.dataRoot = dataRoot ?? this.store.dataRoot;
    // Optional host-injected adapters. DSH passes neither, so its behaviour is unchanged.
    this.modelConfig = modelConfig;
    this.saveDialog = saveDialog;
  }

  async init() {
    try {
      await this.store.init();
      return ok({ dataRoot: this.dataRoot });
    } catch (error) {
      return mapError(error);
    }
  }

  paths() {
    return ok({ dataRoot: this.dataRoot, exportsDir: path.join(this.dataRoot, 'exports') });
  }

  async #readSecurityConfig() {
    try {
      return sanitizeSecurityConfig(JSON.parse(await fs.readFile(path.join(this.dataRoot, SECURITY_CONFIG_NAME), 'utf8')));
    } catch {
      return { ...DEFAULT_SECURITY_CONFIG };
    }
  }

  async #readSecurityLog() {
    try {
      const parsed = JSON.parse(await fs.readFile(path.join(this.dataRoot, SECURITY_LOG_NAME), 'utf8'));
      return Array.isArray(parsed) ? parsed.slice(0, SECURITY_LOG_MAX) : [];
    } catch {
      return [];
    }
  }

  /** Append a metadata-only audit entry; never stores passwords, keys or file contents. */
  async logSecurityEvent({ action, target, result, detail } = {}) {
    try {
      const events = appendSecurityLog(await this.#readSecurityLog(), { action, target, result, detail }, SECURITY_LOG_MAX);
      await writeFile(path.join(this.dataRoot, SECURITY_LOG_NAME), `${JSON.stringify(events, null, 2)}\n`, 'utf8');
    } catch {
      // Audit logging must never interrupt a user action.
    }
  }

  async securitySettings({ op = 'get', patch = {} } = {}) {
    try {
      const config = await this.#readSecurityConfig();
      if (op === 'get') {
        const model = readDshModelConfig(this.modelConfig);
        let modelUrlMasked = '';
        try {
          const url = new URL(model.baseUrl);
          modelUrlMasked = `${url.protocol}//${url.host}${url.pathname.replace(/\/+$/, '')}`;
        } catch { /* leave blank */ }
        return ok({
          ...publicSecurityConfig(config),
          dataRoot: this.dataRoot,
          modelConfigured: Boolean(model.baseUrl && model.apiKey && model.model),
          modelUrlMasked,
          modelName: model.model || '',
          modelTransportAllowed: isAllowedModelUrl(model.baseUrl, config.httpsOnly).ok,
        });
      }
      if (op === 'set') {
        const next = sanitizeSecurityConfig({ ...config, ...patch });
        await writeFile(path.join(this.dataRoot, SECURITY_CONFIG_NAME), `${JSON.stringify(next, null, 2)}\n`, 'utf8');
        if (next.encryptGradeRows !== config.encryptGradeRows) {
          await this.#migrateGradeRowEncryption(next.encryptGradeRows);
        }
        await this.logSecurityEvent({ action: 'security-settings', target: '安全设置', result: 'ok' });
        return ok(publicSecurityConfig(next));
      }
      return fail('invalid-input', `未知的安全设置操作：${op}`);
    } catch (error) {
      return mapError(error);
    }
  }

  async securityLog({ op = 'list' } = {}) {
    try {
      if (op === 'clear') {
        await writeFile(path.join(this.dataRoot, SECURITY_LOG_NAME), '[]\n', 'utf8');
        return ok({ cleared: true });
      }
      return ok({ events: await this.#readSecurityLog() });
    } catch (error) {
      return mapError(error);
    }
  }

  /** Encrypt or decrypt existing student rows when the setting is toggled. */
  async #migrateGradeRowEncryption(enabled) {
    const key = await localPrivacyKey(this.dataRoot);
    for (const entry of await this.store.listCourses()) {
      const course = await this.store.readCourse(entry.id);
      if (!Array.isArray(course.gradeBooks) || course.gradeBooks.length === 0) continue;
      const changed = course.gradeBooks.map((book) => storeGradeBook(book, { encryptGradeRows: enabled, key }));
      await this.store.writeCourse({ ...course, gradeBooks: changed });
    }
  }

  async #pack(packId) {
    if (this.#packCache.has(packId)) return this.#packCache.get(packId);
    const pack = await resolvePack(packId, { bundleDir: this.bundleDir, dataRoot: this.dataRoot });
    if (!pack) throw Object.assign(new Error(`pack ${packId} is not installed`), { code: 'pack-not-found' });
    this.#packCache.set(packId, pack);
    return pack;
  }

  async #withCourse(courseId, run) {
    const course = await this.store.readCourse(courseId);
    const pack = await this.#pack(course.packId);
    return run(course, pack);
  }

  async listCourses() {
    try {
      const entries = await this.store.listCourses();
      const out = [];
      for (const entry of entries) {
        let docProgress = 0;
        try {
          const course = await this.store.readCourse(entry.id);
          const fields = course.fields ?? {};
          const materials = (await this.assets({ courseId: entry.id })).data?.length ?? 0;
          let hours = entry.hours ?? 0;
          try {
            const pack = await this.#pack(course.packId);
            hours = courseHours(pack, course);
            docProgress = await courseDocProgress(course, pack);
          } catch {
            /* fall back to stored summary when a pack is unavailable */
          }
          const artifacts = course.artifacts ?? [];
          out.push({
            ...entry,
            name: fields.name ?? entry.name ?? '',
            term: fields.term ?? entry.term ?? '',
            teacher: fields.teacher ?? entry.teacher ?? '',
            school: fields.school ?? entry.school ?? '',
            department: fields.department ?? entry.department ?? '',
            level: fields.level ?? entry.level ?? '',
            credits: fields.credits ?? entry.credits ?? '',
            pinned: course.pinned === true,
            revision: course.revision,
            units: (course.nodes ?? []).length,
            lessons: countLeafNodes(course.nodes),
            hours,
            materials,
            artifacts: artifacts.length,
            finished: artifacts.filter((item) => item.status === 'reviewed' || item.status === 'exported').length,
            docProgress,
          });
        } catch {
          /* a broken course must not take the rest of the list down with it */
          out.push({ ...entry, docProgress });
        }
      }
      return ok(out);
    } catch (error) {
      return mapError(error);
    }
  }

  async getCourse({ courseId } = {}) {
    try {
      return ok(
        await this.#withCourse(courseId, async (course, pack) => {
          const migrated = migrateCourse(course, pack);
          const next = migrated.changed
            ? await this.store.writeCourse(migrated.course, { expectedRevision: course.revision })
            : course;
          const missingFileIds = [];
          for (const artifact of next.artifacts ?? []) {
            if (!artifact.file?.path) continue;
            const info = await fs.stat(artifact.file.path).catch(() => null);
            if (!info?.isFile()) missingFileIds.push(artifact.id);
          }
          return {
            course: next,
            pack,
            totalHours: courseHours(pack, next),
            migrated: migrated.changed,
            missingFileIds,
          };
        }),
      );
    } catch (error) {
      return mapError(error);
    }
  }

  /**
   * Node-level structured documents are retired: a document written on a node
   * becomes a Markdown file in the course material folder, attached to that
   * node as a resource. Nothing the teacher typed is thrown away.
   */
  async #archiveNodeArtifacts(course) {
    const anchored = (course.artifacts ?? []).filter((item) => item.anchorNodeId);
    if (anchored.length === 0) return { course, archived: 0 };
    const dir = path.join(this.dataRoot, 'media', course.id);
    await fs.mkdir(dir, { recursive: true });
    const byNode = new Map();
    for (const artifact of anchored) {
      const lines = [`# ${artifact.title || artifact.kind}`, ''];
      for (const [key, entry] of Object.entries(artifact.values ?? {})) {
        const value = entry && typeof entry === 'object' ? (entry.value ?? entry.rows) : entry;
        if (value === undefined || value === null || value === '') continue;
        if (Array.isArray(value)) {
          lines.push(`## ${key.split('.')[0]}`);
          for (const row of value) lines.push(`- ${Object.values(row ?? {}).join(' | ')}`);
        } else {
          lines.push(`## ${key.split('.')[0]}`, String(value), '');
        }
      }
      const safe = String(artifact.title || artifact.kind).replace(/[\\/:*?"<>|]/g, '_').slice(0, 40);
      const safeArtifactId = String(artifact.id ?? '').replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 60) || 'artifact';
      const target = path.join(dir, `archived-${safe}-${safeArtifactId}.md`);
      await writeFile(target, lines.join('\n'), 'utf8');
      const list = byNode.get(artifact.anchorNodeId) ?? [];
      list.push({ id: artifact.id, name: `${safe}.md`, path: target, kind: 'file' });
      byNode.set(artifact.anchorNodeId, list);
    }
    const attach = (nodes) =>
      (nodes ?? []).map((node) => ({
        ...node,
        ...(byNode.has(node.id) ? { resources: [...(node.resources ?? []), ...byNode.get(node.id)] } : {}),
        children: attach(node.children),
      }));
    return {
      course: {
        ...course,
        nodes: attach(course.nodes),
        artifacts: (course.artifacts ?? []).filter((item) => !item.anchorNodeId),
      },
      archived: anchored.length,
    };
  }

  /** Run the structural migration (and lesson reconciliation) explicitly. */
  async migrate({ courseId, baseRevision } = {}) {
    try {
      return ok(
        await this.#withCourse(courseId, async (course, pack) => {
          const migrated = migrateCourse(course, pack);
          const archived = await this.#archiveNodeArtifacts(migrated.changed ? migrated.course : course);
          const source = archived.course;
          const { course: reconciled, changed } = recomputeLessons(source, pack);
          if (!migrated.changed && !changed && archived.archived === 0) return { ...course, migrated: false };
          const written = await this.store.writeCourse(reconciled, { expectedRevision: baseRevision ?? course.revision });
          return {
            ...written,
            migrated: true,
            removed: migrated.removed,
            moved: migrated.moved,
            archived: archived.archived,
          };
        }),
      );
    } catch (error) {
      return mapError(error);
    }
  }

  async listPacks() {
    try {
      const [builtin, user] = await Promise.all([listBuiltinPacks(this.bundleDir), listUserPacks(this.dataRoot)]);
      const byId = new Map();
      for (const pack of builtin) byId.set(pack.id, pack);
      for (const pack of user) byId.set(pack.id, pack);
      const packs = [...byId.values()];
      return ok(
        packs.map((pack) => ({
          id: pack.id,
          name: pack.name,
          description: pack.description ?? '',
          custom: !builtin.some((entry) => entry.id === pack.id),
          levels: pack.levels.map((level) => level.name),
          artifacts: pack.artifacts.map((artifact) => ({ key: artifact.key, name: artifact.name, scope: artifact.scope })),
          courseFields: pack.courseFields,
        })),
      );
    } catch (error) {
      return mapError(error);
    }
  }

  async getPack({ packId } = {}) {
    try {
      return ok(await this.#pack(packId));
    } catch (error) {
      return mapError(error);
    }
  }

  /**
   * Save a user-authored spec pack under `<dataRoot>/specs/<id>/pack.json`.
   * From then on it behaves like a built-in one — including overriding a
   * built-in pack with the same id.
   */
  /**
   * Take an uploaded file (base64 over the command channel) and put it under
   * `<dataRoot>/media/<courseId>/`, returning the path the node can reference.
   */
  async mediaImport({ courseId, fileName, base64, folderId } = {}) {
    try {
      if (!fileName || typeof base64 !== 'string') return fail('invalid-input', '需要 fileName 与 base64');
      const buffer = Buffer.from(base64, 'base64');
      if (buffer.length === 0) return fail('invalid-input', '文件是空的');
      if (buffer.length > 25 * 1024 * 1024) {
        return fail('too-large', `单个文件上限 25MB，这个有 ${(buffer.length / 1024 / 1024).toFixed(1)}MB；大文件请用路径引用`);
      }
      const safe = path.basename(String(fileName)).replace(/[^\w.\-\u4e00-\u9fa5]/g, '_').slice(0, 80);
      if (courseId && !isSafeId(courseId)) return fail('invalid-input', '无效的 courseId');
      const dir = path.join(this.dataRoot, 'media', courseId || 'shared');
      await fs.mkdir(dir, { recursive: true });

      const stripped = (name) => name.replace(/^[a-z0-9]+-/, '');
      const lower = (name) => String(name ?? '').trim().toLowerCase();
      const existing = await fs.readdir(dir);
      const diskClash = existing.find((name) => lower(stripped(name)) === lower(safe));
      let metaClash = null;
      try {
        const saved = JSON.parse(await fs.readFile(path.join(dir, '.library.json'), 'utf8'));
        const entry = Object.entries(saved?.files ?? {}).find(([, info]) => lower(info?.name) === lower(safe));
        if (entry) metaClash = { base: entry[0], name: entry[1].name };
      } catch {
        /* older libraries have no metadata yet */
      }
      if (diskClash || metaClash) {
        return fail('duplicate', `同名文件已存在：${metaClash?.name || stripped(diskClash)}。请改名后上传，或先在资料库里删除旧的。`, {
          path: path.join(dir, metaClash?.base || diskClash),
        });
      }

      let libraryMeta = null;
      if (folderId) {
        const info = await this.#libraryMeta(courseId);
        if (!info.meta.folders.some((folder) => folder.id === folderId)) {
          return fail('folder-not-found', '目标文件夹不存在');
        }
        libraryMeta = info;
      }

      const target = path.join(dir, `${Date.now().toString(36)}-${safe}`);
      await writeFile(target, buffer);
      if (libraryMeta) {
        libraryMeta.meta.files[path.basename(target)] = { name: safe, folderId };
        await atomicWrite(libraryMeta.file, `${JSON.stringify(libraryMeta.meta, null, 2)}\n`);
      }
      await this.store.refreshSummary(courseId, { touch: true }).catch(() => null);
      return ok({ path: target, size: buffer.length });
    } catch (error) {
      return mapError(error);
    }
  }

  /**
   * Convert a .docx / .pptx to HTML with the pure-JS Office bridge (lib/docx.js).
   * Markdown, text and HTML never reach this path — the panel converts those
   * directly. No Python runtime required.
   */
  async docImport({ fileName, base64 } = {}) {
    try {
      if (!fileName || typeof base64 !== 'string') return fail('invalid-input', '需要 fileName 与 base64');
      const ext = String(fileName).slice(String(fileName).lastIndexOf('.') + 1).toLowerCase();
      if (!['docx', 'pptx'].includes(ext)) {
        return fail('unsupported', `暂不支持 .${ext}：md / txt / html 在面板内直接转换，docx / pptx 走这里`);
      }
      const buffer = Buffer.from(base64, 'base64');
      if (buffer.length === 0) return fail('invalid-input', '文件是空的');
      if (buffer.length > 30 * 1024 * 1024) return fail('too-large', '文件超过 30MB');

      const html = officeToHtml(buffer, ext);
      return ok({ html });
    } catch (error) {
      return mapError(error);
    }
  }

  /**
   * Export the e-book body of one node — or the whole course — as Markdown,
   * a standalone HTML file, or .docx. Output lands in `<dataRoot>/exports/`.
   */
  async exportDocument({ courseId, scope = 'node', nodeId, format = 'md' , targetDir } = {}) {
    try {
      const course = await this.store.readCourse(courseId);
      const escape = (text) =>
        String(text ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
      const textToHtml = (text) =>
        String(text ?? '')
          .split(/\n{2,}/)
          .map((block) => `<p>${escape(block).replace(/\n/g, '<br>')}</p>`)
          .join('');
      const htmlOf = (node) =>
        node.contentHtml && node.contentHtml.trim().length > 0
          ? node.contentHtml
          : node.content
            ? textToHtml(node.content)
            : '';

      const docs = [];
      if (scope === 'course') {
        const walk = (nodes, depth) =>
          (nodes ?? []).forEach((node) => {
            const html = htmlOf(node);
            if (html) docs.push({ title: node.title || '未命名', html, depth, preset: normalizeArticlePreset(node.articlePreset) });
            walk(node.children, depth + 1);
          });
        walk(course.nodes, 0);
      } else {
        const hit = findNode(course.nodes, nodeId);
        if (!hit) return fail('node-not-found', `找不到节点 ${nodeId}`);
        const html = htmlOf(hit.node);
        if (html) docs.push({ title: hit.node.title || '未命名', html, depth: 0, preset: normalizeArticlePreset(hit.node.articlePreset) });
      }
      if (docs.length === 0) return fail('empty', '没有可导出的正文：先在「教材正文」里写点东西');

      const courseName = course.fields?.name || '课程';
      const suffix = scope === 'course' ? '整本' : docs[0].title;
      const safeName = `${courseName}-${suffix}`.replace(/[\\/:*?"<>|]/g, '_').slice(0, 80);
      // A teacher may pick their own folder; otherwise everything lands in exports/<course>.
      const dir = targetDir
        ? path.resolve(String(targetDir))
        : path.join(this.dataRoot, 'exports', courseName.replace(/[\\/:*?"<>|]/g, '_'));
      await fs.mkdir(dir, { recursive: true });

      // Skeleton depth decides heading level, so a whole book keeps its outline.
      const levelOf = (doc) => Math.min(4, (doc.depth ?? 0) + 2);

      if (format === 'md') {
        const body = docs
          .map((doc) => `${'#'.repeat(levelOf(doc))} ${doc.title}\n\n${htmlToMarkdown(doc.html)}`)
          .join('\n\n');
        const content = `# ${courseName}\n\n${body}\n`;
        const target = path.join(dir, `${safeName}.md`);
        await writeFile(target, content, 'utf8');
        return ok({ path: target, format, bytes: Buffer.byteLength(content), chapters: docs.length });
      }

      if (format === 'html') {
        const body = docs
          .map((doc) => {
            const bodyHtml = renderMathInHtml(doc.preset ? formatArticleHtml(doc.html, doc.preset) : doc.html, 'html');
            return `<h${levelOf(doc)}>${escape(doc.title)}</h${levelOf(doc)}>\n${bodyHtml}`;
          })
          .join('\n');
        const content = `<!doctype html>
<html lang="zh-CN"><head><meta charset="utf-8"><title>${escape(courseName)}</title>
<style>
@page { margin: 2.2cm; }
body { font-family: "Songti SC", SimSun, serif; font-size: 12pt; line-height: 1.9; color: #111; max-width: 820px; margin: 0 auto; padding: 24px; }
h1, h2, h3, h4 { font-family: "Heiti SC", SimHei, sans-serif; line-height: 1.4; }
h2 { border-bottom: 1px solid #ddd; padding-bottom: 6px; margin-top: 28px; }
table { border-collapse: collapse; width: 100%; margin: 12px 0; }
th, td { border: 1px solid #bbb; padding: 6px 9px; }
img { max-width: 100%; }
${katexCssFor(body)}
</style></head>
<body><h1>${escape(courseName)}</h1>
${body}
</body></html>
`;
        const target = path.join(dir, `${safeName}.html`);
        await writeFile(target, content, 'utf8');
        return ok({ path: target, format, bytes: Buffer.byteLength(content), chapters: docs.length });
      }

      if (format === 'docx') {
        const target = path.join(dir, `${safeName}.docx`);
        const html = docs.map((doc) => `<h${levelOf(doc)}>${escape(doc.title)}</h${levelOf(doc)}>\n${renderMathInHtml(doc.html, 'docx')}`).join('\n');
        const buffer = await htmlToDocx(html, courseName);
        await writeFile(target, buffer);
        return ok({ path: target, format, bytes: buffer.length, chapters: docs.length });
      }

      return fail('unsupported', `暂不支持导出为 ${format}`);
    } catch (error) {
      return mapError(error);
    }
  }

  /** Store a generated mind-map file in this course's 资料库 → 思维导图 folder. */
  async #saveMindmapToLibrary({ courseId, fileName, buffer }) {
    const { dir, file, meta } = await this.#libraryMeta(courseId);
    const folder = meta.folders.find((item) => item.name === '思维导图');
    const safe = path.basename(String(fileName)).replace(/[^\w.\-\u4e00-\u9fa5]/g, '_').slice(0, 80);
    const base = `${Date.now().toString(36)}-${safe}`;
    const target = path.join(dir, base);
    await writeFile(target, buffer);
    meta.files[base] = { name: safe, folderId: folder?.id ?? null };
    await atomicWrite(file, `${JSON.stringify(meta, null, 2)}\n`);
    return { path: target, name: safe };
  }

  /** Export the live textbook skeleton as a mind map (svg / png / pdf / md). */
  async mindmapExport({
    courseId,
    nodeId = null,
    scope = 'all',
    format = 'svg',
    collapsed = {},
    targetDir,
    saveToLibrary = false,
  } = {}) {
    try {
      if (!courseId || !isSafeId(courseId)) return fail('invalid-input', '无效的 courseId');
      const formats = ['svg', 'png', 'pdf', 'md'];
      if (!formats.includes(format)) return fail('unsupported', `暂不支持导出为 ${format}`);
      const course = await this.store.readCourse(courseId);
      const focus = scope === 'node' ? nodeId : null;
      if (focus && !findNode(course.nodes ?? [], focus)) return fail('node-not-found', `找不到节点 ${focus}`);
      const layout = mindmapLayout({
        nodes: course.nodes ?? [],
        rootTitle: course.fields?.name || '课程',
        nodeId: focus,
        collapsed: collapsed && typeof collapsed === 'object' ? collapsed : {},
        numbers: nodeNumbers(course.nodes ?? []),
      });
      if (!layout.root) return fail('empty', '课程还没有骨架节点');
      const svg = mindmapSvg(layout, { selectedId: focus });
      const courseName = (course.fields?.name || '课程').replace(/[\\/:*?"<>|]/g, '_');
      const focusTitle = focus ? findNode(course.nodes ?? [], focus)?.node.title || '节点' : '思维导图';
      const base = `${courseName}-${focusTitle}`.replace(/[\\/:*?"<>|]/g, '_').slice(0, 80);
      const fileName = `${base}.${format}`;
      const dir = targetDir
        ? path.resolve(String(targetDir))
        : path.join(this.dataRoot, 'exports', courseName);
      await fs.mkdir(dir, { recursive: true });

      let buffer = null;
      if (format === 'svg' || format === 'md') {
        const text = format === 'svg' ? svg : mindmapMarkdown(layout);
        buffer = Buffer.from(text, 'utf8');
      } else if (format === 'pdf') {
        const pdf = await this.exportPdfFromHtml({ html: mindmapStandaloneHtml(svg, base), fileName: base });
        if (!pdf.ok) return pdf;
        buffer = Buffer.from(pdf.data.base64, 'base64');
        if (targetDir) {
          const copy = path.join(dir, fileName);
          await writeFile(copy, buffer);
          const library = saveToLibrary ? await this.#saveMindmapToLibrary({ courseId, fileName, buffer }) : null;
          return ok({
            path: copy, fileName, format, bytes: buffer.length, base64: buffer.toString('base64'),
            nodes: layout.count,
            ...(library ? { libraryPath: library.path, libraryName: library.name } : {}),
          });
        }
      } else {
        const browser = findPdfBrowser();
        if (!browser) return fail('unsupported-platform', '本机没有找到 Edge/Chrome，无法生成 PNG，请改导出 SVG 或 PDF');
        const stage = await fs.mkdtemp(path.join(os.tmpdir(), 'podium-mm-'));
        try {
          const htmlPath = path.join(stage, 'map.html');
          const outPng = path.join(stage, 'map.png');
          await writeFile(htmlPath, mindmapStandaloneHtml(svg, base), 'utf8');
          const width = Math.min(16000, Math.max(640, Math.ceil(layout.width) + 40));
          const height = Math.min(16000, Math.max(360, Math.ceil(layout.height) + 40));
          const profile = await fs.mkdtemp(path.join(os.tmpdir(), 'podium-mm-profile-'));
          try {
            await execFileAsync(browser, [
              '--headless=new', '--disable-gpu', '--disable-extensions', '--no-first-run',
              '--hide-scrollbars', '--force-device-scale-factor=1',
              `--user-data-dir=${profile}`, `--window-size=${width},${height}`,
              `--screenshot=${outPng}`, `file:///${htmlPath.split(path.sep).join('/')}`,
            ], { timeout: 60e3, windowsHide: true });
          } finally {
            await fs.rm(profile, { recursive: true, force: true }).catch(() => {});
          }
          if (!fsSync.existsSync(outPng)) return fail('png-failed', 'PNG 生成失败，请改导出 SVG 或 PDF');
          buffer = await fs.readFile(outPng);
        } finally {
          await fs.rm(stage, { recursive: true, force: true }).catch(() => {});
        }
      }

      const target = path.join(dir, fileName);
      await writeFile(target, buffer);
      const library = saveToLibrary ? await this.#saveMindmapToLibrary({ courseId, fileName, buffer }) : null;
      return ok({
        path: target,
        fileName,
        format,
        bytes: buffer.length,
        base64: buffer.toString('base64'),
        nodes: layout.count,
        ...(library ? { libraryPath: library.path, libraryName: library.name } : {}),
      });
    } catch (error) {
      return mapError(error);
    }
  }

  /**
   * Show an exported file in the OS file manager. Restricted to the data
   * directory so a crafted path cannot launch an arbitrary browse target.
   */
  async reveal({ path: target, mode = 'folder' } = {}) {
    try {
      const root = path.resolve(this.dataRoot);
      const resolved = path.resolve(String(target ?? ''));
      const insideRoot = resolved === root || resolved.startsWith(root + path.sep);
      const backupDir = await this.#readBackupConfig().then((config) => config.dir).catch(() => '');
      const allowed = insideRoot || exportedPaths.has(resolved) || Boolean(backupDir && resolved === backupDir);
      if (!allowed) {
        return fail('outside-data-root', '只能打开课程数据目录里的文件，或本次刚导出的文件');
      }
      const exists = await fs.stat(resolved).then(() => true).catch(() => false);
      if (!exists) return fail('not-found', `文件不存在：${resolved}`);

      // A detached, non-hidden child is required: windowsHide would pass
      // CREATE_NO_WINDOW and Explorer would honour it by not showing a window.
      const launch = (command, args) => {
        const child = startFile(command, args, { detached: true, stdio: 'ignore', windowsHide: false }, () => {});
        child.on('error', () => {});
        child.unref();
      };
      if (process.platform === 'win32') {
        launch('explorer.exe', mode === 'file' ? [resolved] : [`/select,${resolved}`]);
        return ok({ opened: true, target: resolved });
      }
      const opener = process.platform === 'darwin' ? 'open' : 'xdg-open';
      launch(opener, [mode === 'file' ? resolved : path.dirname(resolved)]);
      return ok({ opened: true, target: resolved });
    } catch (error) {
      return mapError(error);
    }
  }

  /**
   * Park a recognised (or photographed) table of contents as an editable draft.
   * Nothing touches the skeleton until the teacher imports the draft.
   */
  async outlineDraft({ courseId, text, source = 'photo', imagePath = '', baseRevision } = {}) {
    try {
      return ok(
        await this.#withCourse(courseId, async (course) => {
          const clean = text == null ? '' : String(text).trim();
          const outlineDraft = clean
            ? { text: clean, source, imagePath, savedAt: new Date().toISOString() }
            : null;
          return this.store.writeCourse({ ...course, outlineDraft }, { expectedRevision: baseRevision });
        }),
      );
    } catch (error) {
      return mapError(error);
    }
  }

  /**
   * Build skeleton nodes from a pasted (or photographed) table of contents.
   * `text` goes through the outline parser; `outline` is an already-parsed tree;
   * `fromDraft` takes the parked draft and clears it on success.
   */
  async importOutline({ courseId, text, outline, replace = false, fromDraft = false, clearDraft = false, baseRevision } = {}) {
    try {
      return ok(
        await this.#withCourse(courseId, async (course, pack) => {
          const levels = pack.levels ?? [];
          const draftText = fromDraft ? course.outlineDraft?.text ?? '' : '';
          const fromTree = Array.isArray(outline) && outline.length > 0;
          const rows = fromTree ? outline : parseOutline(fromDraft ? draftText : text ?? '');
          if (rows.length === 0) {
            throw Object.assign(new Error(fromDraft ? '草稿是空的' : '没有识别到目录行'), { code: 'empty-outline' });
          }

          const tree = fromTree ? outline : outlineToTree(rows, levels.length);
          let created = 0;
          const build = (items, depth) =>
            (items ?? []).map((item, index) => {
              const level = levels[Math.min(depth, levels.length - 1)];
              const node = { id: newId('n'), levelKey: level.key, title: item.title, order: index + 1, children: [] };
              if (level.hours) node.hours = 2;
              const nextLevel = levels[depth + 1];
              if (nextLevel && !nextLevel.generated && Array.isArray(item.children) && item.children.length > 0) {
                node.children = build(item.children, depth + 1);
              }
              created += 1;
              return node;
            });

          const built = build(tree, 0);
          if (built.length === 0) throw Object.assign(new Error('目录里没有可用的条目'), { code: 'empty-outline' });

          const base = replace ? [] : course.nodes ?? [];
          const nodes = [...base, ...built].map((node, index) => ({ ...node, order: index + 1 }));
          const source = { ...course, nodes, ...(fromDraft || clearDraft ? { outlineDraft: null } : {}) };
          const { course: reconciled } = recomputeLessons(source, pack);
          return this.store.writeCourse(reconciled, { expectedRevision: baseRevision });
        }),
      );
    } catch (error) {
      return mapError(error);
    }
  }

  /** Per-course library metadata: folders and display names, kept beside the files. */
  async #libraryMeta(courseId) {
    if (courseId && !isSafeId(courseId)) throw Object.assign(new Error('无效的 courseId'), { code: 'invalid-input' });
    const dir = path.join(this.dataRoot, 'media', courseId || 'shared');
    await fs.mkdir(dir, { recursive: true });
    const file = path.join(dir, '.library.json');
    let meta = null;
    try {
      meta = JSON.parse(await fs.readFile(file, 'utf8'));
    } catch {
      meta = null;
    }
    if (!meta || !Array.isArray(meta.folders)) {
      const names = ['微视频', '习题答案', '教学大纲', '任务书', '讲义PPT', '思维导图', '实施计划'];
      meta = {
        folders: names.map((name, index) => ({ id: `f-default-${index + 1}`, name })),
        files: {},
      };
      await atomicWrite(file, `${JSON.stringify(meta, null, 2)}\n`);
    }
    if (!meta.files || typeof meta.files !== 'object') meta.files = {};
    return { dir, file, meta };
  }

  #libraryTarget(target) {
    const root = path.resolve(this.dataRoot, 'media');
    const resolved = path.resolve(String(target ?? ''));
    if (!resolved.startsWith(root + path.sep)) {
      throw Object.assign(new Error('只能操作资料库目录里的文件'), { code: 'outside-data-root' });
    }
    const parts = path.relative(root, resolved).split(path.sep);
    if (parts.length !== 2 || !parts[1]) {
      throw Object.assign(new Error('资料库文件必须直接放在课程目录里'), { code: 'bad-path' });
    }
    return { courseId: parts[0], base: parts[1], resolved };
  }

  /** Every file uploaded into this course's material folder. */
  async assets({ courseId } = {}) {
    try {
      if (courseId && !isSafeId(courseId)) return fail('invalid-input', '无效的 courseId');
      const dir = path.join(this.dataRoot, 'media', courseId || 'shared');
      let entries = [];
      try {
        entries = await fs.readdir(dir, { withFileTypes: true });
      } catch {
        return ok([]);
      }
      let meta = {};
      try {
        meta = JSON.parse(await fs.readFile(path.join(dir, '.library.json'), 'utf8'));
      } catch {
        /* older libraries have no metadata yet */
      }
      const files = [];
      for (const entry of entries) {
        if (!entry.isFile() || entry.name === '.library.json') continue;
        const full = path.join(dir, entry.name);
        const info = await fs.stat(full);
        const saved = meta.files?.[entry.name] ?? {};
        files.push({
          name: entry.name,
          label: saved.name || entry.name.replace(/^[a-z0-9]+-/, ''),
          folderId: saved.folderId ?? null,
          path: full,
          size: info.size,
          updatedAt: info.mtime.toISOString(),
        });
      }
      files.sort((a, b) => (a.updatedAt < b.updatedAt ? 1 : -1));
      return ok(files);
    } catch (error) {
      return mapError(error);
    }
  }

  /** Folders plus files in one call so the cloud-style panel can render directly. */
  async library({ courseId } = {}) {
    try {
      const { meta } = await this.#libraryMeta(courseId);
      const result = await this.assets({ courseId });
      if (!result.ok) return result;
      return ok({ folders: meta.folders, files: result.data });
    } catch (error) {
      return mapError(error);
    }
  }

  async libraryFolderAdd({ courseId, name } = {}) {
    try {
      const clean = String(name ?? '').trim();
      if (!clean) return fail('bad-name', '文件夹名不能为空');
      const { meta, file } = await this.#libraryMeta(courseId);
      if (meta.folders.some((folder) => folder.name === clean)) return fail('duplicate', '这个文件夹已经存在');
      const folder = { id: `f-${Date.now().toString(36)}`, name: clean, icon: 'folder' };
      meta.folders.push(folder);
      await atomicWrite(file, `${JSON.stringify(meta, null, 2)}\n`);
      return ok(folder);
    } catch (error) {
      return mapError(error);
    }
  }

  async libraryFolderRename({ courseId, folderId, name } = {}) {
    try {
      const clean = String(name ?? '').trim();
      if (!clean) return fail('bad-name', '文件夹名不能为空');
      const { meta, file } = await this.#libraryMeta(courseId);
      const folder = meta.folders.find((item) => item.id === folderId);
      if (!folder) return fail('folder-not-found', '文件夹不存在');
      if (meta.folders.some((item) => item.id !== folderId && item.name === clean)) {
        return fail('duplicate', '这个文件夹已经存在');
      }
      folder.name = clean;
      await atomicWrite(file, `${JSON.stringify(meta, null, 2)}\n`);
      return ok(folder);
    } catch (error) {
      return mapError(error);
    }
  }

  async libraryFolderIcon({ courseId, folderId, icon } = {}) {
    try {
      const clean = String(icon ?? '').trim();
      if (!LIBRARY_FOLDER_ICONS.has(clean)) return fail('bad-icon', '不支持这个图标');
      const { meta, file } = await this.#libraryMeta(courseId);
      const folder = meta.folders.find((item) => item.id === folderId);
      if (!folder) return fail('folder-not-found', '文件夹不存在');
      folder.icon = clean;
      await atomicWrite(file, `${JSON.stringify(meta, null, 2)}\n`);
      return ok(folder);
    } catch (error) {
      return mapError(error);
    }
  }

  async libraryFolderDelete({ courseId, folderId } = {}) {
    try {
      const { meta, file } = await this.#libraryMeta(courseId);
      const index = meta.folders.findIndex((item) => item.id === folderId);
      if (index < 0) return fail('folder-not-found', '文件夹不存在');
      meta.folders.splice(index, 1);
      // Files in this folder are not deleted: they fall back to 全部.
      let unfiled = 0;
      for (const entry of Object.values(meta.files)) {
        if (entry?.folderId === folderId) {
          entry.folderId = null;
          unfiled += 1;
        }
      }
      await atomicWrite(file, `${JSON.stringify(meta, null, 2)}\n`);
      return ok({ removed: true, unfiled });
    } catch (error) {
      return mapError(error);
    }
  }

  async libraryFolderMove({ courseId, folderId, direction } = {}) {
    try {
      const { meta, file } = await this.#libraryMeta(courseId);
      const at = meta.folders.findIndex((item) => item.id === folderId);
      if (at < 0) return fail('folder-not-found', '文件夹不存在');
      const to = direction === 'up' ? at - 1 : direction === 'down' ? at + 1 : -1;
      if (to < 0 || to >= meta.folders.length) return ok({ moved: false });
      const [folder] = meta.folders.splice(at, 1);
      meta.folders.splice(to, 0, folder);
      await atomicWrite(file, `${JSON.stringify(meta, null, 2)}\n`);
      return ok({ moved: true, folders: meta.folders });
    } catch (error) {
      return mapError(error);
    }
  }

  async libraryRename({ path: target, name } = {}) {
    try {
      const clean = String(name ?? '').trim();
      if (!clean) return fail('bad-name', '文件名不能为空');
      const { courseId, base } = this.#libraryTarget(target);
      const { meta, file } = await this.#libraryMeta(courseId);
      meta.files[base] = { ...(meta.files[base] ?? {}), name: clean };
      await atomicWrite(file, `${JSON.stringify(meta, null, 2)}\n`);
      return ok({ path: path.resolve(this.dataRoot, 'media', courseId, base), name: clean });
    } catch (error) {
      return mapError(error);
    }
  }

  async libraryMove({ paths, folderId } = {}) {
    try {
      const targets = (Array.isArray(paths) ? paths : [paths]).filter(Boolean);
      if (targets.length === 0) return ok({ moved: 0 });
      const { courseId } = this.#libraryTarget(targets[0]);
      const { meta, file } = await this.#libraryMeta(courseId);
      const destination = folderId ? meta.folders.find((folder) => folder.id === folderId) : null;
      if (folderId && !destination) return fail('folder-not-found', '目标文件夹不存在');
      let moved = 0;
      for (const target of targets) {
        const item = this.#libraryTarget(target);
        if (item.courseId !== courseId) return fail('mixed-courses', '一次只能整理同一个课程目录的文件');
        meta.files[item.base] = { ...(meta.files[item.base] ?? {}), folderId: folderId ?? null };
        moved += 1;
      }
      await atomicWrite(file, `${JSON.stringify(meta, null, 2)}\n`);
      return ok({ moved });
    } catch (error) {
      return mapError(error);
    }
  }

  async libraryCopy({ paths, folderId } = {}) {
    try {
      const targets = (Array.isArray(paths) ? paths : [paths]).filter(Boolean);
      if (targets.length === 0) return ok({ copied: 0 });
      const { courseId } = this.#libraryTarget(targets[0]);
      const { meta, file } = await this.#libraryMeta(courseId);
      if (folderId && !meta.folders.some((folder) => folder.id === folderId)) {
        return fail('folder-not-found', '目标文件夹不存在');
      }
      const created = [];
      for (const target of targets) {
        const item = this.#libraryTarget(target);
        if (item.courseId !== courseId) return fail('mixed-courses', '一次只能复制同一个课程目录的文件');
        const info = meta.files[item.base] ?? {};
        const label = String(info.name || path.basename(item.base).replace(/^[a-z0-9]+-/, '')).replace(/[\\/:*?"<>|\x00-\x1f]/g, '_');
        const ext = path.extname(label);
        const stem = label.slice(0, -ext.length || undefined).slice(0, 80);
        let base = `${Date.now().toString(36)}-${stem} 副本${ext}`;
        for (let index = 2; await fs.stat(path.join(this.dataRoot, 'media', courseId, base)).then(() => true).catch(() => false); index += 1) {
          base = `${Date.now().toString(36)}-${stem} 副本 (${index})${ext}`;
        }
        await fs.copyFile(item.resolved, path.join(this.dataRoot, 'media', courseId, base));
        meta.files[base] = { name: `${stem} 副本${ext}`, folderId: folderId ?? info.folderId ?? null };
        created.push(base);
      }
      await atomicWrite(file, `${JSON.stringify(meta, null, 2)}\n`);
      await this.store.refreshSummary(courseId, { touch: true }).catch(() => null);
      return ok({ copied: created.length, files: created });
    } catch (error) {
      return mapError(error);
    }
  }

  /** Remove one material file; confined to the course material folder. */
  async assetDelete({ path: target } = {}) {
    try {
      const root = path.resolve(this.dataRoot, 'media');
      const resolved = path.resolve(String(target ?? ''));
      if (!resolved.startsWith(root + path.sep)) return fail('outside-data-root', '只能删除课程资料目录里的文件');
      // A course document may be showing this file: unlink it first, so a
      // concurrent save conflict fails the delete instead of leaving a stale
      // reference behind after the file is already gone.
      const courseId = path.relative(root, resolved).split(path.sep)[0];
      try {
        for (let attempt = 0; attempt < 3; attempt += 1) {
          const course = await this.store.readCourse(courseId);
          const artifacts = course.artifacts ?? [];
          const hits = artifacts.filter((artifact) => artifact.file && path.resolve(artifact.file.path) === resolved);
          if (hits.length === 0) break;
          const cleared = artifacts.map((artifact) => {
            if (!hits.includes(artifact)) return artifact;
            const { file: _drop, ...rest } = artifact;
            return rest;
          });
          try {
            await this.store.writeCourse({ ...course, artifacts: cleared }, { expectedRevision: course.revision });
            break;
          } catch (error) {
            if (error?.code !== 'revision-conflict' || attempt === 2) throw error;
          }
        }
      } catch (error) {
        if (error?.code !== 'course-not-found') return mapError(error);
      }
      await fs.rm(resolved, { force: true });
      try {
        const item = this.#libraryTarget(resolved);
        const metaPath = path.join(this.dataRoot, 'media', item.courseId, '.library.json');
        const meta = JSON.parse(await fs.readFile(metaPath, 'utf8'));
        if (meta.files?.[item.base]) {
          delete meta.files[item.base];
          await atomicWrite(metaPath, `${JSON.stringify(meta, null, 2)}\n`);
        }
      } catch {
        /* no metadata for this file yet */
      }
      await this.store.refreshSummary(courseId, { touch: true }).catch(() => null);
      return ok({ removed: true });
    } catch (error) {
      return mapError(error);
    }
  }

  /**
   * Save a copy of a library file where the teacher chooses. With targetDir
   * the copy lands there directly; without it Windows shows a Save As dialog.
   * The source is confined to <dataRoot>/media, same as assetDelete.
   */
  async assetSaveAs({ path: source, targetDir } = {}) {
    try {
      const root = path.resolve(this.dataRoot, 'media');
      const from = path.resolve(String(source ?? ''));
      if (!from.startsWith(root + path.sep)) return fail('outside-data-root', '只能另存资料库目录里的文件');
      const stat = await fs.stat(from).catch(() => null);
      if (!stat?.isFile()) return fail('not-found', `文件不存在：${from}`);

      const name = path.basename(from).replace(/^[a-z0-9]+-/, '');
      let to;
      if (targetDir) {
        const dir = path.resolve(String(targetDir));
        await fs.mkdir(dir, { recursive: true });
        to = path.join(dir, name);
        const ext = path.extname(to);
        const stem = to.slice(0, -ext.length || undefined);
        for (let index = 2; await fs.stat(to).then(() => true).catch(() => false); index += 1) {
          to = `${stem} (${index})${ext}`;
        }
      } else if (typeof this.saveDialog === 'function' || process.platform === 'win32') {
        const chosen = await this.#pickSavePath({ fileName: name, filter: '所有文件 (*.*)|*.*' });
        if (!chosen) return ok({ cancelled: true });
        to = chosen;
        await fs.mkdir(path.dirname(to), { recursive: true });
      } else {
        return fail('unsupported-platform', '当前系统不支持另存为对话框，请填写 targetDir');
      }

      await fs.copyFile(from, to);
      return ok({ path: to, name: path.basename(to), bytes: stat.size });
    } catch (error) {
      return mapError(error);
    }
  }

  /** Read a text asset (Markdown / TXT) from the library for print/PDF preview. */
  async readAssetText({ path: source } = {}) {
    try {
      const root = path.resolve(this.dataRoot, 'media');
      const from = path.resolve(String(source ?? ''));
      if (!from.startsWith(root + path.sep)) return fail('outside-data-root', '只能读取资料库目录里的文件');
      const stat = await fs.stat(from).catch(() => null);
      if (!stat?.isFile()) return fail('not-found', `文件不存在：${from}`);
      if (stat.size > 5 * 1024 * 1024) return fail('too-large', '文件超过 5 MB，无法生成打印预览');
      const { text, encoding } = decodeTextBuffer(await fs.readFile(from));
      return ok({ text, name: path.basename(from), encoding });
    } catch (error) {
      return mapError(error);
    }
  }

  /**
   * Read a media file from the library as base64 for in-app preview of
   * question attachments (images, audio, video, documents). Kept separate from
   * readAssetText so large binaries never enter text/print previews.
   */
  async assetBinary({ path: source } = {}) {
    try {
      const root = path.resolve(this.dataRoot, 'media');
      const from = path.resolve(String(source ?? ''));
      if (!from.startsWith(root + path.sep)) return fail('outside-data-root', '只能读取资料库目录里的文件');
      const stat = await fs.stat(from).catch(() => null);
      if (!stat?.isFile()) return fail('not-found', `文件不存在：${from}`);
      if (stat.size > 8 * 1024 * 1024) return fail('too-large', '文件超过 8 MB，无法内嵌预览，请在资料库中打开');
      const buffer = await fs.readFile(from);
      const ext = path.extname(from).slice(1).toLowerCase();
      return ok({
        name: path.basename(from).replace(/^[a-z0-9]+-/, ''),
        size: stat.size,
        mime: MEDIA_MIME[ext] ?? 'application/octet-stream',
        base64: buffer.toString('base64'),
      });
    } catch (error) {
      return mapError(error);
    }
  }

  /** Render preview HTML into a real PDF file with an exact, predictable file name. */
  async exportPdfFromHtml({ html, fileName = '打印文档' } = {}) {
    try {
      const content = String(html ?? '');
      if (!content.trim()) return fail('invalid-input', '没有可生成 PDF 的内容');
      if (Buffer.byteLength(content) > 12 * 1024 * 1024) return fail('too-large', '打印内容超过 12 MB，无法生成 PDF');
      let electron = null;
      try {
        electron = nodeRequire('electron');
      } catch { /* plain Node (tests) has no Electron */ }
      const browser = findPdfBrowser();
      if (!browser && !electron?.BrowserWindow) {
        return fail('unsupported-platform', '本机没有找到 Edge/Chrome，无法直接生成 PDF，请使用系统打印窗口');
      }
      const safe = String(fileName ?? '').replace(/[\\/:*?"<>|]/g, '_').replace(/\.(pdf|md|markdown|txt|html?)$/i, '').trim() || '打印文档';
      const stage = await fs.mkdtemp(path.join(os.tmpdir(), 'podium-pdf-'));
      const htmlPath = path.join(stage, 'print.html');
      const outPdf = path.join(stage, 'out.pdf');
      let win = null;
      try {
        await writeFile(htmlPath, content, 'utf8');
        const url = `file:///${htmlPath.split(path.sep).join('/')}`;
        let pdf = null;
        if (browser) {
          const profile = await fs.mkdtemp(path.join(os.tmpdir(), 'podium-pdf-profile-'));
          try {
            for (const headless of ['--headless=new', '--headless']) {
              try {
                await execFileAsync(browser, [
                  headless,
                  '--disable-gpu',
                  '--disable-extensions',
                  '--no-first-run',
                  '--no-pdf-header-footer',
                  `--user-data-dir=${profile}`,
                  `--print-to-pdf=${outPdf}`,
                  url,
                ], { timeout: 60e3, windowsHide: true });
                if (fsSync.existsSync(outPdf)) {
                  pdf = await fs.readFile(outPdf);
                  break;
                }
              } catch { /* try the legacy headless flag */ }
            }
          } finally {
            await fs.rm(profile, { recursive: true, force: true }).catch(() => {});
          }
        }
        if (!pdf && electron?.BrowserWindow) {
          win = new electron.BrowserWindow({
            show: false,
            webPreferences: { sandbox: true, contextIsolation: true, nodeIntegration: false },
          });
          await win.loadURL(url);
          pdf = await win.webContents.printToPDF({ printBackground: true, preferCSSPageSize: true, displayHeaderFooter: false });
        }
        if (!pdf || pdf.length < 100) return fail('pdf-failed', 'PDF 生成失败，请使用系统打印窗口');
        const dir = path.join(this.dataRoot, 'exports', 'PDF');
        await fs.mkdir(dir, { recursive: true });
        const target = path.join(dir, `${safe}.pdf`);
        await writeFile(target, pdf);
        return ok({ path: target, fileName: `${safe}.pdf`, bytes: pdf.length, base64: pdf.toString('base64') });
      } finally {
        if (win && !win.isDestroyed()) win.destroy();
        await fs.rm(stage, { recursive: true, force: true }).catch(() => {});
      }
    } catch (error) {
      return mapError(error);
    }
  }

  // ---- Template library ---------------------------------------------------
  // Templates are global (shared across courses) and live in <dataRoot>/templates.
  // Each school has its own Word forms, so folders are free-form and editable.

  async #templateMeta() {
    const dir = path.join(this.dataRoot, 'templates');
    await fs.mkdir(dir, { recursive: true });
    const file = path.join(dir, '.templates.json');
    let meta = null;
    try {
      meta = JSON.parse(await fs.readFile(file, 'utf8'));
    } catch {
      meta = null;
    }
    if (!meta || !Array.isArray(meta.folders)) {
      const names = ['教学大纲', '授课教案', '课件PPT', '试卷模板', '任务书', '申报 / 表格'];
      meta = {
        folders: names.map((name, index) => ({ id: `tpl-default-${index + 1}`, name })),
        files: {},
      };
      await atomicWrite(file, `${JSON.stringify(meta, null, 2)}\n`);
    }
    if (!meta.files || typeof meta.files !== 'object') meta.files = {};
    return { dir, file, meta };
  }

  #templateTarget(target) {
    const root = path.resolve(this.dataRoot, 'templates');
    const resolved = path.resolve(String(target ?? ''));
    if (!resolved.startsWith(root + path.sep)) {
      throw Object.assign(new Error('只能操作模板库目录里的文件'), { code: 'outside-data-root' });
    }
    const parts = path.relative(root, resolved).split(path.sep);
    if (parts.length !== 1 || !parts[0] || parts[0] === '.templates.json') {
      throw Object.assign(new Error('模板文件必须直接放在模板库目录里'), { code: 'bad-path' });
    }
    return { root, base: parts[0], resolved };
  }

  /** Upload a template file (Word/PDF/etc.) into the global template library. */
  async templateImport({ fileName, base64, folderId } = {}) {
    try {
      if (!fileName || typeof base64 !== 'string') return fail('invalid-input', '需要 fileName 与 base64');
      const buffer = Buffer.from(base64, 'base64');
      if (buffer.length === 0) return fail('invalid-input', '文件是空的');
      if (buffer.length > 25 * 1024 * 1024) return fail('too-large', '单个模板上限 25MB');
      const safe = path.basename(String(fileName)).replace(/[^\w.\-\u4e00-\u9fa5]/g, '_').slice(0, 80);
      const { dir, meta, file } = await this.#templateMeta();
      if (folderId && !meta.folders.some((folder) => folder.id === folderId)) {
        return fail('folder-not-found', '目标分类不存在');
      }
      const stripped = (name) => name.replace(/^[a-z0-9]+-/, '');
      const lower = (name) => String(name ?? '').trim().toLowerCase();
      const existing = await fs.readdir(dir).catch(() => []);
      const diskClash = existing.find((name) => lower(stripped(name)) === lower(safe));
      const metaClash = Object.entries(meta.files ?? {}).find(([, info]) => lower(info?.name) === lower(safe));
      if (diskClash || metaClash) {
        return fail('duplicate', `同名模板已存在：${metaClash ? metaClash[1].name : stripped(diskClash)}`, {
          path: path.join(dir, metaClash ? metaClash[0] : diskClash),
        });
      }
      const base = `${Date.now().toString(36)}-${safe}`;
      const target = path.join(dir, base);
      await writeFile(target, buffer);
      if (folderId) {
        meta.files[base] = { name: safe, folderId };
        await atomicWrite(file, `${JSON.stringify(meta, null, 2)}\n`);
      }
      return ok({ path: target, size: buffer.length });
    } catch (error) {
      return mapError(error);
    }
  }

  /** Read a template file back so it can be downloaded as a copy. */
  async templateExport({ path: target } = {}) {
    try {
      const { resolved, base } = this.#templateTarget(target);
      const buffer = await fs.readFile(resolved);
      if (buffer.length > 25 * 1024 * 1024) return fail('too-large', '模板超过 25MB');
      const { meta } = await this.#templateMeta();
      const fileName = String(meta.files?.[base]?.name || base.replace(/^[a-z0-9]+-/, ''));
      return ok({ fileName, base64: buffer.toString('base64'), size: buffer.length });
    } catch (error) {
      return mapError(error);
    }
  }

  /** School report templates live separately from uploaded Word template files. */
  #reportTemplateDir() {
    return path.join(this.dataRoot, 'report-templates');
  }

  #reportTemplatePath(id) {
    if (!isSafeId(id)) throw Object.assign(new Error('模板标识无效'), { code: 'bad-id' });
    return path.join(this.#reportTemplateDir(), `${id}.json`);
  }

  async #readReportTemplate(id) {
    const file = this.#reportTemplatePath(id);
    const raw = JSON.parse(await fs.readFile(file, 'utf8'));
    return normalizeReportTemplate({ ...raw, id });
  }

  /** List saved school report templates plus the shared designer vocabulary. */
  async reportTemplates() {
    try {
      const dir = this.#reportTemplateDir();
      await fs.mkdir(dir, { recursive: true });
      const entries = await fs.readdir(dir, { withFileTypes: true });
      const templates = [];
      for (const entry of entries) {
        if (!entry.isFile() || !entry.name.endsWith('.json')) continue;
        const id = entry.name.replace(/\.json$/, '');
        try {
          templates.push(await this.#readReportTemplate(id));
        } catch { /* ignore unreadable template files */ }
      }
      templates.sort((a, b) => (a.updatedAt < b.updatedAt ? 1 : -1));
      return ok({ templates, catalog: reportTemplateCatalog() });
    } catch (error) {
      return mapError(error);
    }
  }

  async reportTemplateSave({ id, name, kind, title, meta, blocks } = {}) {
    try {
      const cleanId = id ? String(id).trim() : `rt-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
      const template = normalizeReportTemplate({
        id: cleanId, name, kind, title, meta, blocks, updatedAt: new Date().toISOString(),
      });
      const dir = this.#reportTemplateDir();
      await fs.mkdir(dir, { recursive: true });
      await atomicWrite(this.#reportTemplatePath(template.id), `${JSON.stringify(template, null, 2)}\n`);
      return ok({ template });
    } catch (error) {
      return mapError(error);
    }
  }

  async reportTemplateDelete({ id } = {}) {
    try {
      await fs.rm(this.#reportTemplatePath(id), { force: true });
      return ok({ deleted: true, id });
    } catch (error) {
      return mapError(error);
    }
  }

  /** Render a blank template file (Word / HTML preview) and register it in the template library. */
  async reportTemplateExport({ id, format = 'docx', saveToLibrary = true } = {}) {
    try {
      const template = id ? await this.#readReportTemplate(id) : defaultReportTemplate('exam-analysis');
      const context = buildReportContext({});
      const body = renderReportBody(template, context, { blank: true });
      const fileName = `${template.name || template.title}.docx`;
      if (format === 'html') {
        return ok({ fileName, title: template.title, html: renderReportHtml(template, context, { blank: true }) });
      }
      const buffer = await htmlToDocx(body, template.title, { omitTitleParagraph: true, reportStyles: true });
      let saved = null;
      if (saveToLibrary) {
        const { dir, meta, file } = await this.#templateMeta();
        const safe = path.basename(fileName).replace(/[^\w.\-\u4e00-\u9fa5]/g, '_').slice(0, 80);
        const base = `${Date.now().toString(36)}-${safe}`;
        await writeFile(path.join(dir, base), buffer);
        const folderName = '学校报告模板';
        let folder = meta.folders.find((item) => item.name === folderName);
        if (!folder) {
          folder = { id: `tpl-report-${Date.now().toString(36)}`, name: folderName };
          meta.folders.push(folder);
        }
        meta.files[base] = { name: safe, folderId: folder.id };
        await atomicWrite(file, `${JSON.stringify(meta, null, 2)}\n`);
        saved = { path: path.join(dir, base), name: safe };
      }
      return ok({ fileName, base64: buffer.toString('base64'), size: buffer.length, path: saved?.path ?? null, saved });
    } catch (error) {
      return mapError(error);
    }
  }

  /** Folders plus template files in one call. */
  async templates() {
    try {
      const { meta, dir } = await this.#templateMeta();
      let entries = [];
      try {
        entries = await fs.readdir(dir, { withFileTypes: true });
      } catch {
        entries = [];
      }
      const files = [];
      for (const entry of entries) {
        if (!entry.isFile() || entry.name === '.templates.json') continue;
        const full = path.join(dir, entry.name);
        const info = await fs.stat(full);
        const saved = meta.files?.[entry.name] ?? {};
        files.push({
          name: entry.name,
          label: saved.name || entry.name.replace(/^[a-z0-9]+-/, ''),
          folderId: saved.folderId ?? null,
          path: full,
          size: info.size,
          updatedAt: info.mtime.toISOString(),
        });
      }
      files.sort((a, b) => (a.updatedAt < b.updatedAt ? 1 : -1));
      return ok({ folders: meta.folders, files });
    } catch (error) {
      return mapError(error);
    }
  }

  async templateFolderAdd({ name } = {}) {
    try {
      const clean = String(name ?? '').trim();
      if (!clean) return fail('bad-name', '分类名不能为空');
      const { meta, file } = await this.#templateMeta();
      if (meta.folders.some((folder) => folder.name === clean)) return fail('duplicate', '这个分类已经存在');
      const folder = { id: `tpl-${Date.now().toString(36)}`, name: clean };
      meta.folders.push(folder);
      await atomicWrite(file, `${JSON.stringify(meta, null, 2)}\n`);
      return ok(folder);
    } catch (error) {
      return mapError(error);
    }
  }

  async templateFolderRename({ folderId, name } = {}) {
    try {
      const clean = String(name ?? '').trim();
      if (!clean) return fail('bad-name', '分类名不能为空');
      const { meta, file } = await this.#templateMeta();
      const folder = meta.folders.find((item) => item.id === folderId);
      if (!folder) return fail('folder-not-found', '分类不存在');
      if (meta.folders.some((item) => item.id !== folderId && item.name === clean)) return fail('duplicate', '这个分类已经存在');
      folder.name = clean;
      await atomicWrite(file, `${JSON.stringify(meta, null, 2)}\n`);
      return ok(folder);
    } catch (error) {
      return mapError(error);
    }
  }

  async templateFolderDelete({ folderId } = {}) {
    try {
      const { meta, file } = await this.#templateMeta();
      const index = meta.folders.findIndex((item) => item.id === folderId);
      if (index < 0) return fail('folder-not-found', '分类不存在');
      meta.folders.splice(index, 1);
      let unfiled = 0;
      for (const entry of Object.values(meta.files)) {
        if (entry?.folderId === folderId) {
          entry.folderId = null;
          unfiled += 1;
        }
      }
      await atomicWrite(file, `${JSON.stringify(meta, null, 2)}\n`);
      return ok({ removed: true, unfiled });
    } catch (error) {
      return mapError(error);
    }
  }

  async templateFolderMove({ folderId, direction } = {}) {
    try {
      const { meta, file } = await this.#templateMeta();
      const at = meta.folders.findIndex((item) => item.id === folderId);
      if (at < 0) return fail('folder-not-found', '分类不存在');
      const to = direction === 'up' ? at - 1 : direction === 'down' ? at + 1 : -1;
      if (to < 0 || to >= meta.folders.length) return ok({ moved: false });
      const [folder] = meta.folders.splice(at, 1);
      meta.folders.splice(to, 0, folder);
      await atomicWrite(file, `${JSON.stringify(meta, null, 2)}\n`);
      return ok({ moved: true, folders: meta.folders });
    } catch (error) {
      return mapError(error);
    }
  }

  async templateRename({ path: target, name } = {}) {
    try {
      const clean = String(name ?? '').trim();
      if (!clean) return fail('bad-name', '模板名不能为空');
      const { base } = this.#templateTarget(target);
      const { meta, file } = await this.#templateMeta();
      meta.files[base] = { ...(meta.files[base] ?? {}), name: clean };
      await atomicWrite(file, `${JSON.stringify(meta, null, 2)}\n`);
      return ok({ path: path.resolve(this.dataRoot, 'templates', base), name: clean });
    } catch (error) {
      return mapError(error);
    }
  }

  async templateMove({ paths, folderId } = {}) {
    try {
      const targets = (Array.isArray(paths) ? paths : [paths]).filter(Boolean);
      if (targets.length === 0) return ok({ moved: 0 });
      const { meta, file } = await this.#templateMeta();
      if (folderId && !meta.folders.some((folder) => folder.id === folderId)) {
        return fail('folder-not-found', '目标分类不存在');
      }
      let moved = 0;
      for (const target of targets) {
        const item = this.#templateTarget(target);
        meta.files[item.base] = { ...(meta.files[item.base] ?? {}), folderId: folderId ?? null };
        moved += 1;
      }
      await atomicWrite(file, `${JSON.stringify(meta, null, 2)}\n`);
      return ok({ moved });
    } catch (error) {
      return mapError(error);
    }
  }

  /** Delete a template file and its metadata entry. */
  async templateDelete({ path: target } = {}) {
    try {
      const { base } = this.#templateTarget(target);
      const { meta, file } = await this.#templateMeta();
      await fs.rm(path.join(this.dataRoot, 'templates', base), { force: true });
      if (meta.files[base]) {
        delete meta.files[base];
        await atomicWrite(file, `${JSON.stringify(meta, null, 2)}\n`);
      }
      return ok({ removed: true });
    } catch (error) {
      return mapError(error);
    }
  }

  /** Copy a template into a course's media folder so it can seed a document. */
  async templateUse({ path: target, courseId } = {}) {
    try {
      const { base } = this.#templateTarget(target);
      if (courseId && !isSafeId(courseId)) return fail('invalid-input', '无效的 courseId');
      const dir = path.join(this.dataRoot, 'media', courseId || 'shared');
      await fs.mkdir(dir, { recursive: true });
      const cleanBase = base.replace(/^[a-z0-9]+-/, '');
      const destination = path.join(dir, `${Date.now().toString(36)}-${cleanBase}`);
      await fs.copyFile(path.join(this.dataRoot, 'templates', base), destination);
      await this.store.refreshSummary(courseId, { touch: true }).catch(() => null);
      return ok({ path: destination, size: (await fs.stat(destination)).size });
    } catch (error) {
      return mapError(error);
    }
  }

  async savePack({ pack } = {}) {
    try {
      const validated = validatePack(pack);
      if (!validated.ok) return fail('invalid-pack', validated.errors.join('; '));
      const dir = path.join(this.dataRoot, 'specs', validated.pack.id);
      await fs.mkdir(dir, { recursive: true });
      await writeFile(path.join(dir, 'pack.json'), `${JSON.stringify(validated.pack, null, 2)}\n`, 'utf8');
      this.#packCache.delete(validated.pack.id);
      return ok({ id: validated.pack.id, dir });
    } catch (error) {
      return mapError(error);
    }
  }

  async createCourse({ packId, fields } = {}) {
    try {
      const pack = await this.#pack(packId);
      const missing = (pack.courseFields ?? []).filter((field) => field.required && !fields?.[field.key]?.trim());
      if (missing.length > 0) {
        return fail('invalid-input', `缺少必填项：${missing.map((field) => field.name).join('、')}`);
      }
      const course = newCourse({ id: newId('c'), pack, fields: fields ?? {} });
      return ok(await this.store.writeCourse(course, { expectedRevision: 0 }));
    } catch (error) {
      return mapError(error);
    }
  }

  async updateCourse({ courseId, patch = {}, baseRevision } = {}) {
    try {
      return ok(
        await this.#withCourse(courseId, async (course) => {
          const next = {
            ...course,
            fields: { ...course.fields, ...(patch.fields ?? {}) },
            ...(Array.isArray(patch.objectives) ? { objectives: patch.objectives } : {}),
            ...(typeof patch.pinned === 'boolean' ? { pinned: patch.pinned } : {}),
            // Document type names are the teacher's wording, not the pack's.
            ...(patch.artifactNames && typeof patch.artifactNames === 'object'
              ? { artifactNames: { ...(course.artifactNames ?? {}), ...patch.artifactNames } }
              : {}),
          };
          return this.store.writeCourse(next, { expectedRevision: baseRevision });
        }),
      );
    } catch (error) {
      return mapError(error);
    }
  }

  /** Add a teaching class. Optionally seed its current progress to a node in the same action. */
  async addTeachingClass({ courseId, name = '', nodeId = null, now, baseRevision } = {}) {
    try {
      return ok(
        await this.#withCourse(courseId, async (course) => {
          const clean = String(name ?? '').trim();
          if (!clean) throw Object.assign(new Error('请填写班级名称'), { code: 'invalid-input' });
          const list = Array.isArray(course.teachingClasses) ? course.teachingClasses : [];
          if (list.some((item) => item.name.toLowerCase() === clean.toLowerCase())) {
            throw Object.assign(new Error(`已经存在授课班级「${clean}」`), { code: 'class-name-exists' });
          }
          if (nodeId !== null) {
            if (!findNode(course.nodes ?? [], nodeId)) throw Object.assign(new Error(`node not found: ${nodeId}`), { code: 'node-not-found' });
          }
          const at = now ?? new Date().toISOString();
          const record = {
            id: newId('tc'),
            name: clean,
            currentNodeId: nodeId ?? null,
            progressAt: nodeId ? at : null,
            createdAt: at,
            updatedAt: at,
          };
          return this.store.writeCourse({ ...course, teachingClasses: [...list, record] }, { expectedRevision: baseRevision });
        }),
      );
    } catch (error) {
      return mapError(error);
    }
  }

  async renameTeachingClass({ courseId, classId, name = '', now, baseRevision } = {}) {
    try {
      return ok(
        await this.#withCourse(courseId, async (course) => {
          const list = Array.isArray(course.teachingClasses) ? course.teachingClasses : [];
          const current = list.find((item) => item.id === classId);
          if (!current) throw Object.assign(new Error('找不到这个授课班级'), { code: 'class-not-found' });
          const clean = String(name ?? '').trim();
          if (!clean) throw Object.assign(new Error('请填写班级名称'), { code: 'invalid-input' });
          if (list.some((item) => item.id !== classId && item.name.toLowerCase() === clean.toLowerCase())) {
            throw Object.assign(new Error(`已经存在授课班级「${clean}」`), { code: 'class-name-exists' });
          }
          if (clean === current.name) return course;
          const at = now ?? new Date().toISOString();
          const next = list.map((item) => (item.id === classId ? { ...item, name: clean, updatedAt: at } : item));
          return this.store.writeCourse({ ...course, teachingClasses: next }, { expectedRevision: baseRevision });
        }),
      );
    } catch (error) {
      return mapError(error);
    }
  }

  /** Remove only the class progress record; the course skeleton and work are untouched. */
  async removeTeachingClass({ courseId, classId, baseRevision } = {}) {
    try {
      return ok(
        await this.#withCourse(courseId, async (course) => {
          const list = Array.isArray(course.teachingClasses) ? course.teachingClasses : [];
          if (!list.some((item) => item.id === classId)) throw Object.assign(new Error('找不到这个授课班级'), { code: 'class-not-found' });
          return this.store.writeCourse({ ...course, teachingClasses: list.filter((item) => item.id !== classId) }, { expectedRevision: baseRevision });
        }),
      );
    } catch (error) {
      return mapError(error);
    }
  }

  /**
   * Mark classes as currently teaching this node. classIds is the full checked
   * set for this node: classes moved here get the pointer, while classes that
   * were here but are now unchecked have only their progress cleared. Classes at
   * other nodes and all course content remain untouched.
   */
  async setTeachingProgress({ courseId, nodeId, classIds = [], now, baseRevision } = {}) {
    try {
      return ok(
        await this.#withCourse(courseId, async (course) => {
          if (!findNode(course.nodes ?? [], nodeId)) throw Object.assign(new Error(`node not found: ${nodeId}`), { code: 'node-not-found' });
          const wanted = new Set(Array.isArray(classIds) ? classIds : []);
          const list = Array.isArray(course.teachingClasses) ? course.teachingClasses : [];
          for (const id of wanted) {
            if (!list.some((item) => item.id === id)) throw Object.assign(new Error('找不到这个授课班级'), { code: 'class-not-found' });
          }
          const at = now ?? new Date().toISOString();
          let changed = false;
          const next = list.map((item) => {
            if (wanted.has(item.id)) {
              if (item.currentNodeId === nodeId) return item;
              changed = true;
              return { ...item, currentNodeId: nodeId, progressAt: at, updatedAt: at };
            }
            if (item.currentNodeId === nodeId) {
              changed = true;
              return { ...item, currentNodeId: null, progressAt: null, updatedAt: at };
            }
            return item;
          });
          if (!changed) return course;
          return this.store.writeCourse({ ...course, teachingClasses: next }, { expectedRevision: baseRevision });
        }),
      );
    } catch (error) {
      return mapError(error);
    }
  }

  async deleteCourse({ courseId } = {}) {
    try {
      const record = await this.store.trashCourse(courseId);
      return ok({ courseId, trashed: true, expiresAt: record.expiresAt });
    } catch (error) {
      return mapError(error);
    }
  }

  /** Everything currently in the recycle bin, newest first. */
  async trash({ now } = {}) {
    try {
      return ok(await this.store.listTrash(now ? { now: new Date(now) } : {}));
    } catch (error) {
      return mapError(error);
    }
  }

  async restoreCourse({ courseId } = {}) {
    try {
      const course = await this.store.restoreCourse(courseId);
      return ok({ courseId: course.id, restored: true });
    } catch (error) {
      return mapError(error);
    }
  }

  /** Empty the bin for good: one course, or everything, expired or not. */
  async purgeCourse({ courseId, all = false } = {}) {
    try {
      if (all) {
        const records = await this.store.listTrash();
        for (const record of records) await this.store.purgeCourse(record.id);
        return ok({ purged: records.length });
      }
      if (!courseId) return fail('invalid-input', '需要 courseId，或传 all: true 清空回收站');
      await this.store.purgeCourse(courseId);
      return ok({ courseId, purged: true });
    } catch (error) {
      return mapError(error);
    }
  }

  async addNode({ courseId, parentId = null, title = '', hours, content, baseRevision } = {}) {
    try {
      return ok(
        await this.#withCourse(courseId, async (course, pack) => {
          const parentHit = parentId === null ? null : findNode(course.nodes, parentId);
          const parent = parentHit?.node ?? null;
          if (parentId !== null && !parent) throw Object.assign(new Error(`parent not found: ${parentId}`), { code: 'parent-not-found' });
          const newDepth = parentHit ? parentHit.ancestors.length + 1 : 0;
          if (newDepth >= MAX_NUMBERED_DEPTH) {
            throw Object.assign(new Error('最多三级编号（1 → 1.1 → 1.1.1），不能再往更深处添加节点'), { code: 'max-depth' });
          }
          const parentIndex = parent ? pack.levels.findIndex((level) => level.key === parent.levelKey) : -1;
          const level = pack.levels[parentIndex + 1];
          if (!level) throw Object.assign(new Error('no deeper level in this pack'), { code: 'invalid-level' });
          if (level.generated) {
            throw Object.assign(new Error(`${level.name}由学时自动生成，不能手工添加`), { code: 'generated-level' });
          }
          const node = {
            id: newId('n'),
            levelKey: level.key,
            title,
            order: (parent?.children?.length ?? course.nodes.length) + 1,
            children: [],
          };
          if (level.hours && typeof hours === 'number') node.hours = hours;
          if (typeof content === 'string') node.content = content;
          try {
            validateLevelKey(pack, node, parent);
          } catch (error) {
            throw Object.assign(error, { code: 'invalid-level' });
          }
          const withNode = {
            ...course,
            nodes: normalizeSiblingOrders(insertNode(course.nodes, parentId, node)),
          };
          const { course: reconciled } = recomputeLessons(withNode, pack);
          return this.store.writeCourse(reconciled, { expectedRevision: baseRevision });
        }),
      );
    } catch (error) {
      return mapError(error);
    }
  }

  /**
   * 追加节点：add a same-level node immediately after the selected node (right-click 追加节点).
   * The new node inherits the target's level and is appended to that parent's
   * children, so it can never jump levels or get added at the end of the tree.
   */
  async appendNode({ courseId, nodeId, title = '', hours, content, baseRevision } = {}) {
    try {
      return ok(
        await this.#withCourse(courseId, async (course, pack) => {
          const hit = findNode(course.nodes ?? [], nodeId);
          if (!hit) throw Object.assign(new Error(`node not found: ${nodeId}`), { code: 'node-not-found' });
          const target = hit.node;
          const level = (pack.levels ?? []).find((entry) => entry.key === target.levelKey);
          if (!level) throw Object.assign(new Error('this node has no declared level'), { code: 'invalid-level' });
          if (level.generated) {
            throw Object.assign(new Error(`${level.name}由学时自动生成，不能手工新增`), { code: 'generated-level' });
          }
          if (hit.ancestors.length >= MAX_NUMBERED_DEPTH) {
            throw Object.assign(new Error('最多三级编号（1 → 1.1 → 1.1.1），不能再新增这一层的同级节点'), { code: 'max-depth' });
          }
          const node = {
            id: newId('n'),
            levelKey: target.levelKey,
            title,
            order: hit.index + 2,
            children: [],
          };
          if (level.hours && typeof hours === 'number') node.hours = hours;
          if (typeof content === 'string') node.content = content;
          const withNode = {
            ...course,
            nodes: normalizeSiblingOrders(insertSiblingAfter(course.nodes ?? [], target.id, node)),
          };
          const { course: reconciled } = recomputeLessons(withNode, pack);
          return this.store.writeCourse(reconciled, { expectedRevision: baseRevision });
        }),
      );
    } catch (error) {
      return mapError(error);
    }
  }

  async updateNode({ courseId, nodeId, patch = {}, baseRevision } = {}) {
    try {
      return ok(
        await this.#withCourse(courseId, async (course, pack) => {
          const hit = findNode(course.nodes, nodeId);
          if (!hit) throw Object.assign(new Error(`node not found: ${nodeId}`), { code: 'node-not-found' });
          const rename = (list) =>
            list.map((node) => {
              if (node.id === nodeId) {
                return {
                  ...node,
                  ...(patch.title !== undefined ? { title: patch.title } : {}),
                  ...(patch.hours !== undefined && typeof patch.hours === 'number' ? { hours: patch.hours } : {}),
                  ...(patch.hoursOverride !== undefined
                    ? { hoursOverride: Math.min(MAX_COURSE_HOURS, Math.max(0, Number(patch.hoursOverride) || 0)) }
                    : {}),
                  ...(patch.content !== undefined ? { content: patch.content } : {}),
                  ...(patch.contentHtml !== undefined ? { contentHtml: sanitizeRichHtml(patch.contentHtml) } : {}),
                  ...(patch.articlePreset !== undefined ? { articlePreset: normalizeArticlePreset(patch.articlePreset) } : {}),
                  ...(patch.keyPoint !== undefined ? { keyPoint: patch.keyPoint === true } : {}),
                  ...(Array.isArray(patch.media) ? { media: patch.media } : {}),
                  ...(Array.isArray(patch.resources) ? { resources: patch.resources } : {}),
                };
              }
              return { ...node, children: rename(node.children ?? []) };
            });
          const next = { ...course, nodes: rename(course.nodes) };
          const { course: reconciled } = recomputeLessons(next, pack);
          return this.store.writeCourse(reconciled, { expectedRevision: baseRevision });
        }),
      );
    } catch (error) {
      return mapError(error);
    }
  }

  async setNodeHours({ courseId, nodeId, hours, baseRevision } = {}) {
    try {
      if (!Number.isFinite(hours) || hours < 0 || hours > MAX_COURSE_HOURS) {
        throw Object.assign(new Error(`学时必须是 0 到 ${MAX_COURSE_HOURS} 之间的数字`), { code: 'invalid-input' });
      }
      const target = Math.round(hours);
      return ok(
        await this.#withCourse(courseId, async (course, pack) => {
          const hit = findNode(course.nodes, nodeId);
          if (!hit) throw Object.assign(new Error(`node not found: ${nodeId}`), { code: 'node-not-found' });
          const levels = pack.levels ?? [];
          const level = levels.find((entry) => entry.key === hit.node.levelKey);
          const children = hit.node.children ?? [];
          const rewrite = (list) =>
            list.map((node) => {
              if (node.id !== nodeId) return { ...node, children: rewrite(node.children ?? []) };
              const next = { ...node };
              if (level?.hours || children.length === 0) {
                next.hours = target;
                if (typeof next.hoursOverride === 'number') delete next.hoursOverride;
                return next;
              }
              // Aggregate node (e.g. a chapter): remember the target and spread
              // it over the children so their sum always matches the chapter.
              next.hoursOverride = target;
              const current = children.map((child) => nodeHours(pack, child));
              const sum = current.reduce((acc, value) => acc + value, 0);
              let left = target;
              const allocations = children.map((child, index) => {
                const value =
                  index === children.length - 1
                    ? Math.max(0, left)
                    : Math.max(0, Math.round(sum > 0 ? (target * current[index]) / sum : target / children.length));
                left -= value;
                return value;
              });
              next.children = children.map((child, index) => {
                const childLevel = levels.find((entry) => entry.key === child.levelKey);
                const updated = { ...child };
                if (childLevel?.hours) {
                  updated.hours = allocations[index];
                  if (typeof updated.hoursOverride === 'number') delete updated.hoursOverride;
                } else {
                  updated.hoursOverride = allocations[index];
                }
                return updated;
              });
              return next;
            });
          const next = { ...course, nodes: rewrite(course.nodes) };
          const { course: reconciled } = recomputeLessons(next, pack);
          return this.store.writeCourse(reconciled, { expectedRevision: baseRevision });
        }),
      );
    } catch (error) {
      return mapError(error);
    }
  }

  async removeNode({ courseId, nodeId, baseRevision } = {}) {
    try {
      return ok(
        await this.#withCourse(courseId, async (course, pack) => {
          const hit = findNode(course.nodes, nodeId);
          if (!hit) throw Object.assign(new Error(`node not found: ${nodeId}`), { code: 'node-not-found' });
          // Lessons are derived from hours: deleting one would just be undone
          // by the next recompute, so say what to do instead of pretending.
          const level = (pack.levels ?? []).find((entry) => entry.key === hit.node.levelKey);
          if (level?.generated) {
            throw Object.assign(
              new Error(`${level.name}由学时自动生成：改上一级的学时数即可增删${level.name}`),
              { code: 'generated-level' },
            );
          }
          const remainingNodes = normalizeSiblingOrders(removeNodeById(course.nodes, nodeId));
          const remainingIds = new Set();
          walkNodes(remainingNodes, (node) => remainingIds.add(node.id));
          const teachingClasses = Array.isArray(course.teachingClasses)
            ? course.teachingClasses.map((item) =>
                item.currentNodeId && !remainingIds.has(item.currentNodeId)
                  ? { ...item, currentNodeId: null, progressAt: null }
                  : item,
              )
            : undefined;
          const next = {
            ...course,
            nodes: remainingNodes,
            ...(teachingClasses ? { teachingClasses } : {}),
            artifacts: course.artifacts.map((artifact) =>
              artifact.anchorNodeId === nodeId ? { ...artifact, anchorNodeId: null } : artifact,
            ),
          };
          const { course: reconciled } = recomputeLessons(next, pack);
          return this.store.writeCourse(reconciled, { expectedRevision: baseRevision });
        }),
      );
    } catch (error) {
      return mapError(error);
    }
  }

  async upsertArtifact({ courseId, kind, anchorNodeId = null, title, baseRevision } = {}) {
    try {
      return ok(
        await this.#withCourse(courseId, async (course, pack) => {
          const definition = pack.artifacts.find((artifact) => artifact.key === kind);
          if (!definition) throw Object.assign(new Error(`unknown artifact kind: ${kind}`), { code: 'unknown-kind' });
          const now = new Date().toISOString();
          const existing = course.artifacts.find(
            (artifact) => artifact.kind === kind && (artifact.anchorNodeId ?? null) === anchorNodeId,
          );
          const artifacts = existing
            ? course.artifacts.map((artifact) =>
                artifact.id === existing.id ? { ...artifact, title: title ?? artifact.title, updatedAt: now } : artifact,
              )
            : [
                ...course.artifacts,
                {
                  id: newId('a'),
                  kind,
                  title: title ?? definition.name,
                  anchorNodeId,
                  values: {},
                  status: 'empty',
                  updatedAt: now,
                },
              ];
          return this.store.writeCourse({ ...course, artifacts }, { expectedRevision: baseRevision });
        }),
      );
    } catch (error) {
      return mapError(error);
    }
  }

  /**
   * Link a course-level document slot to a file in this course's media folder
   * (or unlink it with `path: null`). Creates the empty artifact record when
   * the slot has none yet, so attaching a file never needs a second write.
   */
  async setArtifactFile({ courseId, kind, path: target, baseRevision } = {}) {
    try {
      return ok(
        await this.#withCourse(courseId, async (course, pack) => {
          const definition = (pack.artifacts ?? []).find((artifact) => artifact.key === kind);
          if (!definition) throw Object.assign(new Error(`unknown artifact kind: ${kind}`), { code: 'unknown-kind' });
          const existing = (course.artifacts ?? []).find((artifact) => artifact.kind === kind && !artifact.anchorNodeId) ?? null;
          const now = new Date().toISOString();
          let file;
          if (target !== null && target !== undefined) {
            const mediaDir = path.resolve(this.dataRoot, 'media', courseId);
            const resolved = path.resolve(String(target));
            if (!resolved.startsWith(mediaDir + path.sep)) {
              throw Object.assign(new Error('只能关联本课资料库里的文件'), { code: 'outside-media' });
            }
            const info = await fs.stat(resolved).catch(() => null);
            if (!info?.isFile()) throw Object.assign(new Error('文件不存在'), { code: 'file-missing' });
            file = {
              path: resolved,
              name: path.basename(resolved).replace(/^[a-z0-9]+-/, ''),
              size: info.size,
              attachedAt: now,
            };
          }
          if (!existing && file === undefined) return course;
          const artifacts = existing
            ? course.artifacts.map((artifact) => {
                if (artifact.id !== existing.id) return artifact;
                if (file === undefined) {
                  const { file: _drop, ...rest } = artifact;
                  return { ...rest, updatedAt: now };
                }
                return { ...artifact, file, updatedAt: now };
              })
            : [
                ...(course.artifacts ?? []),
                {
                  id: newId('a'),
                  kind,
                  title: definition.name,
                  anchorNodeId: null,
                  values: {},
                  status: 'empty',
                  file,
                  updatedAt: now,
                },
              ];
          return this.store.writeCourse({ ...course, artifacts }, { expectedRevision: baseRevision });
        }),
      );
    } catch (error) {
      return mapError(error);
    }
  }

  async deleteArtifact({ courseId, artifactId, baseRevision } = {}) {
    try {
      return ok(
        await this.#withCourse(courseId, async (course) =>
          this.store.writeCourse(
            { ...course, artifacts: course.artifacts.filter((artifact) => artifact.id !== artifactId) },
            { expectedRevision: baseRevision },
          ),
        ),
      );
    } catch (error) {
      return mapError(error);
    }
  }

  /* ------------------------------ versions ------------------------------ */

  /**
   * Snapshot policy (the house rule):
   *  - before an import replaces a course,
   *  - before a restore,
   *  - once per day, on the first look at a course that changed since the last
   *    snapshot.
   * Nothing else takes snapshots: typing does not.
   */
  async #snapshotIfStale(course, kind = 'daily', label = '') {
    const list = await this.store.listVersions(course.id);
    const newest = list[0];
    if (newest && Number(newest.revision) >= Number(course.revision ?? 0)) return null;
    const today = new Date().toISOString().slice(0, 10);
    if (kind === 'daily' && list.some((item) => String(item.savedAt ?? '').startsWith(today))) return null;
    const record = await this.store.saveVersion(course, { kind, label });
    await this.store.pruneVersions(course.id);
    return record;
  }

  async versions({ courseId } = {}) {
    try {
      const course = await this.store.readCourse(courseId);
      await this.#snapshotIfStale(course, 'daily');
      const list = await this.store.listVersions(courseId);
      return ok({
        current: { revision: course.revision, updatedAt: course.updatedAt },
        versions: list.map(({ file, ...rest }) => rest),
      });
    } catch (error) {
      return mapError(error);
    }
  }

  async versionsave({ courseId, label = '', baseRevision } = {}) {
    try {
      const course = await this.store.readCourse(courseId);
      const record = await this.store.saveVersion(course, { kind: 'manual', label });
      await this.store.pruneVersions(courseId);
      return ok({ id: record.id, savedAt: record.savedAt, label: record.label });
    } catch (error) {
      return mapError(error);
    }
  }

  async versionrestore({ courseId, versionId, baseRevision } = {}) {
    try {
      const current = await this.store.readCourse(courseId);
      const version = await this.store.readVersion(courseId, versionId);
      if (!version.course || version.courseId !== courseId) {
        return fail('version-mismatch', '这个快照不属于这门课程');
      }
      // Never let a restore lose the present: park it first.
      await this.store.saveVersion(current, { kind: 'pre-restore', label: `恢复前（${new Date().toLocaleString('zh-CN')}）` });
      const restored = { ...version.course, id: courseId };
      const written = await this.store.writeCourse(restored, { expectedRevision: baseRevision });
      await this.store.pruneVersions(courseId);
      return ok(written);
    } catch (error) {
      return mapError(error);
    }
  }

  async versiondelete({ courseId, versionId } = {}) {
    try {
      const result = await this.store.deleteVersion(courseId, versionId);
      return ok(result);
    } catch (error) {
      return mapError(error);
    }
  }

  /* ------------------------------- backup ------------------------------- */

  async #runArchive(args) {
    const [action, first, second, ...flags] = args;
    let result;
    if (action === 'pack') {
      result = await packArchive(first, second, {
        skipMedia: flags.includes('--skip-media'),
        skipExports: flags.includes('--skip-exports'),
      });
    } else if (action === 'unpack') {
      result = await unpackArchive(first, second);
    } else {
      throw Object.assign(new Error(`未知的归档操作：${action}`), { code: 'archive-failed' });
    }
    if (!result?.ok) throw Object.assign(new Error(result?.message ?? '归档失败'), { code: 'archive-failed' });
    return result;
  }

  /** Zip the whole data directory so another machine can pick it up. */
  async backup(options = {}) {
    return this.#buildBackup({ ...options, dir: path.join(this.dataRoot, 'backups') });
  }

  async #readBackupConfig() {
    const fallback = { dir: path.join(this.dataRoot, 'backups'), keep: BACKUP_KEEP_DEFAULT };
    try {
      const raw = JSON.parse(await fs.readFile(path.join(this.dataRoot, BACKUP_CONFIG_NAME), 'utf8'));
      const dir = typeof raw?.dir === 'string' && path.isAbsolute(raw.dir) ? path.resolve(raw.dir) : fallback.dir;
      const keepNum = Number(raw?.keep);
      const keep = Number.isFinite(keepNum) ? Math.min(BACKUP_KEEP_MAX, Math.max(1, Math.round(keepNum))) : fallback.keep;
      return { dir, keep };
    } catch {
      return fallback;
    }
  }

  async #writeBackupConfig(config) {
    await writeFile(path.join(this.dataRoot, BACKUP_CONFIG_NAME), `${JSON.stringify(config, null, 2)}\n`, 'utf8');
  }

  async #listBackupFiles(dir) {
    const entries = await fs.readdir(dir, { withFileTypes: true }).catch(() => []);
    const files = [];
    for (const entry of entries) {
      if (!entry.isFile() || !BACKUP_FILE_RE.test(entry.name)) continue;
      const full = path.join(dir, entry.name);
      const stat = await fs.stat(full).catch(() => null);
      if (!stat) continue;
      files.push({
        name: entry.name,
        path: full,
        size: stat.size,
        mtime: stat.mtime.toISOString(),
        encrypted: entry.name.endsWith('.dshbak'),
      });
    }
    files.sort((a, b) => (a.mtime < b.mtime ? 1 : a.mtime > b.mtime ? -1 : a.name.localeCompare(b.name)));
    return files;
  }

  /**
   * Local backup folder, optionally pointing at a cloud-drive client's sync
   * folder. No account, no network call: writing the sealed .dshbak to disk is
   * all the plugin does; the OS/cloud client takes care of syncing it.
   */
  async backupDirectory({ op = 'get', dir, keep, password, includeMedia = true, courseIds } = {}) {
    try {
      const config = await this.#readBackupConfig();
      const root = path.resolve(this.dataRoot);
      const insideRoot = (target) => target === root || target.startsWith(root + path.sep);
      if (op === 'get') {
        const files = await this.#listBackupFiles(config.dir);
        return ok({
          ...config,
          defaultDir: path.join(this.dataRoot, 'backups'),
          insideRoot: insideRoot(config.dir),
          count: files.length,
          lastBackupAt: files[0]?.mtime ?? '',
        });
      }
      if (op === 'set') {
        const nextDir = typeof dir === 'string' && dir.trim() ? path.resolve(dir.trim()) : config.dir;
        if (!path.isAbsolute(nextDir) || nextDir.includes('\0')) return fail('invalid-input', '备份目录必须是有效的绝对路径');
        const stat = await fs.stat(nextDir).catch(() => null);
        if (stat && !stat.isDirectory()) return fail('invalid-input', '备份目录不能是文件');
        if (!stat) await fs.mkdir(nextDir, { recursive: true });
        const keepNum = Number(keep);
        const nextKeep = keep === undefined ? config.keep
          : Number.isFinite(keepNum) ? Math.min(BACKUP_KEEP_MAX, Math.max(1, Math.round(keepNum)))
          : config.keep;
        const next = { dir: nextDir, keep: nextKeep };
        await this.#writeBackupConfig(next);
        return ok({ ...next, insideRoot: insideRoot(nextDir) });
      }
      if (op === 'list') {
        const files = await this.#listBackupFiles(config.dir);
        return ok({ dir: config.dir, keep: config.keep, files: files.slice(0, 30) });
      }
      if (op === 'open') {
        await fs.mkdir(config.dir, { recursive: true });
        return this.reveal({ path: config.dir, mode: 'file' });
      }
      if (op === 'quick') {
        if (!password || !String(password).normalize('NFKC').trim()) {
          return fail('password-required', '备份压缩包必须设置加密密码');
        }
        const built = await this.#buildBackup({ includeMedia, includeExports: false, withBytes: false, courseIds, password, dir: config.dir, unique: true });
        if (!built.ok) return built;
        const all = await this.#listBackupFiles(config.dir);
        const pruned = [];
        for (const old of all.slice(config.keep)) {
          await fs.rm(old.path, { force: true });
          pruned.push(old.name);
        }
        return ok({ ...built.data, dir: config.dir, keep: config.keep, kept: Math.min(all.length, config.keep), pruned });
      }
      return fail('invalid-input', `未知的备份目录操作：${op}`);
    } catch (error) {
      return mapError(error);
    }
  }

  async #buildBackup({ includeMedia = true, includeExports = false, withBytes = false, courseIds, password, dir, unique = false } = {}) {
    try {
      const stamp = new Date().toISOString().replace(/[:T]/g, '-').slice(0, 16);
      const backupDir = typeof dir === 'string' && path.isAbsolute(dir) ? path.resolve(dir) : path.join(this.dataRoot, 'backups');
      await fs.mkdir(backupDir, { recursive: true });
      const picked = Array.isArray(courseIds) ? courseIds.filter(Boolean) : [];
      const onlySome = picked.length > 0;
      // Encrypted backups carry a .dshbak suffix so a teacher can tell at a
      // glance that the file is not a plain, browsable zip.
      const encrypted = typeof password === 'string' && Boolean(password.normalize('NFKC').trim());
      const ext = encrypted ? '.dshbak' : '.zip';
      const base = `三尺讲台${onlySome ? `选定的${picked.length}门课` : '备份'}-${stamp}`;
      let target = path.join(backupDir, `${base}${ext}`);
      if (unique) {
        for (let index = 2; await fs.stat(target).then(() => true).catch(() => false); index += 1) {
          target = path.join(backupDir, `${base}-${index}${ext}`);
        }
      }

      // "Part" means: stage just those courses (plus their media) and zip that.
      let stage = null;
      if (onlySome) {
        stage = await fs.mkdtemp(path.join(os.tmpdir(), 'podium-partial-'));
        await fs.mkdir(path.join(stage, 'courses'), { recursive: true });
        for (const id of picked) {
          const course = await this.store.readCourse(id).catch(() => null);
          if (!course) continue;
          await writeFile(path.join(stage, 'courses', `${id}.json`), `${JSON.stringify(course, null, 2)}\n`, 'utf8');
          if (!includeMedia) continue;
          const from = path.join(this.dataRoot, 'media', id);
          const stat = await fs.stat(from).catch(() => null);
          if (stat?.isDirectory()) await fs.cp(from, path.join(stage, 'media', id), { recursive: true });
        }
      }

      let result;
      try {
        const source = stage ?? this.dataRoot;
        const args = ['pack', source, target];
        if (!includeMedia) args.push('--skip-media');
        if (!includeExports) args.push('--skip-exports');
        result = await this.#runArchive(args);
      } finally {
        if (stage) await fs.rm(stage, { recursive: true, force: true });
      }
      // Seal the finished zip with the password before it ever reaches disk or
      // the client, so the raw documents cannot be read by unzipping the file.
      if (encrypted) {
        const zip = await fs.readFile(target);
        await writeFile(target, sealBytes(zip, password));
      }
      const sealedBytes = encrypted ? (await fs.stat(target)).size : result.bytes;
      const payload = {
        path: target,
        files: result.files,
        bytes: sealedBytes,
        encrypted,
        courses: onlySome ? picked.length : undefined,
      };
      // A desktop client can hand the bytes to a "save as" dialog, which is the
      // only way to let the teacher pick the destination folder.
      if (withBytes && sealedBytes <= 80 * 1024 * 1024) {
        payload.base64 = (await fs.readFile(target)).toString('base64');
        payload.fileName = path.basename(target);
      }
      return ok(payload);
    } catch (error) {
      return mapError(error);
    }
  }

  /**
   * Export one course as an encrypted `course-package/v1` standard package:
   * manifest, shareable content, attachments and the accumulated changelog.
   * A password is mandatory so the package can only be opened by someone who
   * knows it. Each export bumps the version and diffs against the last snapshot.
   */
  async backupCourse({ courseId, password, withBytes = false, studentEdition = false } = {}) {
    try {
      if (!password || !String(password).trim()) {
        return fail('password-required', '课程包必须设置加密密码');
      }
      const course = await this.store.readCourse(courseId);
      const pack = await this.#pack(course.packId);
      // Student editions keep their own version chain so they never disturb the
      // teacher's package history (and their changelog never carries teacher keys).
      const stateFile = path.join(
        this.dataRoot,
        'package-state',
        `${courseId}${studentEdition ? '-student' : ''}.json`,
      );
      let prev = null;
      try {
        prev = JSON.parse(await fs.readFile(stateFile, 'utf8'));
      } catch {
        prev = null;
      }
      const packageId = prev?.packageId ?? newId(studentEdition ? 'pkg-stu' : 'pkg');
      const version = (prev?.version ?? 0) + 1;
      const now = new Date().toISOString();
      const mediaFrom = path.join(this.dataRoot, 'media', courseId);
      const attachments = await collectAttachments(mediaFrom);
      const courseContent = studentEdition ? buildStudentCourseContent(course) : buildCourseContent(course);
      const snapshot = buildSnapshot(
        studentEdition ? { ...course, assignmentLibrary: courseContent.assignmentLibrary } : course,
        attachments,
      );
      const { counts, entries } = diffSnapshots(prev?.snapshot ?? null, snapshot);
      const history = [...(prev?.history ?? []), { version, at: now, counts, entries }];
      const stats = {
        nodes: snapshot.nodes.length,
        hours: courseHours(pack, course),
        attachments: attachments.length,
        assignments: snapshot.assignments.length,
      };
      const from = version === 1 ? null : version - 1;

      let appVersion = '';
      try {
        appVersion = JSON.parse(await fs.readFile(path.join(this.bundleDir, 'package.json'), 'utf8')).version ?? '';
      } catch {
        appVersion = '';
      }

      const stamp = now.replace(/[:T]/g, '-').slice(0, 16);
      const safe = String(course.fields?.name ?? course.id).replace(/[\\/:*?"<>|]/g, '_').slice(0, 60);
      const dir = path.join(this.dataRoot, 'backups');
      await fs.mkdir(dir, { recursive: true });
      const target = path.join(dir, `三尺讲台-${safe}${studentEdition ? '-学生版' : ''}-v${version}-${stamp}.dshbak`);

      const stage = await fs.mkdtemp(path.join(os.tmpdir(), 'podium-package-'));
      try {
        await writeFile(path.join(stage, 'course.json'), `${JSON.stringify(courseContent, null, 2)}\n`, 'utf8');
        await writeFile(
          path.join(stage, 'changelog.md'),
          renderChangelog({ courseName: course.fields?.name ?? '', history }),
          'utf8',
        );
        await writeFile(
          path.join(stage, 'changes.json'),
          `${JSON.stringify({ from, to: version, at: now, counts, entries }, null, 2)}\n`,
          'utf8',
        );
        if (attachments.length > 0) {
          await fs.mkdir(path.join(stage, 'attachments'), { recursive: true });
          for (const item of attachments) {
            await fs.copyFile(path.join(mediaFrom, item.name), path.join(stage, 'attachments', item.name));
          }
        }
        const relative = [
          'course.json',
          'changelog.md',
          'changes.json',
          ...attachments.map((item) => `attachments/${item.name}`),
        ];
        const files = [];
        for (const rel of relative) {
          const buffer = await fs.readFile(path.join(stage, rel));
          files.push({ path: rel, bytes: buffer.length, sha256: sha256Hex(buffer) });
        }
        const manifest = {
          format: PACKAGE_FORMAT,
          specVersion: PACKAGE_SPEC_VERSION,
          app: 'dsh-edu-three-podium',
          appVersion,
          packageId,
          version,
          exportedAt: now,
          ...(studentEdition ? { audience: 'student' } : {}),
          course: {
            id: course.id,
            name: course.fields?.name ?? '',
            teacher: course.fields?.teacher ?? '',
            term: course.fields?.term ?? '',
            packId: course.packId ?? '',
          },
          counts: stats,
          changes: { from, to: version, ...counts },
          files,
        };
        await writeFile(path.join(stage, 'manifest.json'), `${JSON.stringify(manifest, null, 2)}\n`, 'utf8');

        const packed = await this.#runArchive(['pack', stage, target]);
        // Seal the v1 package before it reaches disk or the client, so the
        // course documents cannot be read by simply unzipping the file.
        const zip = await fs.readFile(target);
        await writeFile(target, sealBytes(zip, password));
        const sealedBytes = (await fs.stat(target)).size;
        await atomicWrite(
          stateFile,
          `${JSON.stringify({ courseId, packageId, version, exportedAt: now, snapshot, history }, null, 2)}\n`,
        );
        const payload = {
          path: target,
          files: packed.files,
          bytes: sealedBytes,
          encrypted: true,
          studentEdition,
          courseId,
          name: course.fields?.name ?? '',
          format: PACKAGE_FORMAT,
          version,
          counts: stats,
          changes: { from, to: version, ...counts },
        };
        if (withBytes && sealedBytes <= 80 * 1024 * 1024) {
          payload.base64 = (await fs.readFile(target)).toString('base64');
          payload.fileName = path.basename(target);
        }
        return ok(payload);
      } finally {
        await fs.rm(stage, { recursive: true, force: true });
      }
    } catch (error) {
      return mapError(error);
    }
  }

  /**
   * Bring a backup in. Modes:
   *   copy    — every course lands as a new course (conflict-proof default)
   *   replace — same id is overwritten, but a pre-import snapshot is kept
   *   assets  — only media folders are merged, courses untouched
   */
  /** Course packages kept for reference: imported/, never mixed into index.json. */
  async importedList() {
    try {
      const dir = path.join(this.dataRoot, 'imported');
      await fs.mkdir(dir, { recursive: true });
      const items = [];
      for (const name of await fs.readdir(dir)) {
        if (!name.endsWith('.json') || name === 'index.json') continue;
        let raw = null;
        try {
          raw = JSON.parse(await fs.readFile(path.join(dir, name), 'utf8'));
        } catch {
          continue;
        }
        if (!raw) continue;
        const nodes = Array.isArray(raw.nodes) ? raw.nodes : [];
        const countHours = (list) =>
          (list ?? []).reduce(
            (sum, node) => sum + Number(node.hours || 0) + countHours(node.children),
            0,
          );
        const hours = countHours(nodes);
        const countNodes = (list) =>
          (list ?? []).reduce((sum, node) => sum + 1 + countNodes(node.children), 0);
        const chapters = countNodes(nodes);
        items.push({
          id: raw.id,
          name: raw.fields?.name ?? '未命名课程',
          teacher: raw.fields?.teacher ?? '',
          term: raw.fields?.term ?? '',
          packId: raw.packId ?? '',
          chapters,
          hours,
          importedAt: raw.importedAt ?? '',
          importedFrom: raw.importedFrom ?? '',
          ...(raw.packageMeta
            ? {
                version: raw.packageMeta.version,
                packageId: raw.packageMeta.packageId,
                exportedAt: raw.packageMeta.exportedAt,
                changes: raw.packageMeta.changes,
              }
            : {}),
        });
      }
      items.sort((left, right) => String(right.importedAt).localeCompare(String(left.importedAt)));
      return ok({ items });
    } catch (error) {
      return mapError(error);
    }
  }

  async importedGet({ importedId } = {}) {
    try {
      if (!importedId) return fail('invalid-input', '需要指定课程包');
      const file = path.join(this.dataRoot, 'imported', `${path.basename(String(importedId))}.json`);
      const exists = await fs.stat(file).then(() => true).catch(() => false);
      if (!exists) return fail('not-found', '找不到这个课程包');
      const course = JSON.parse(await fs.readFile(file, 'utf8'));
      return ok({ course });
    } catch (error) {
      return mapError(error);
    }
  }

  /**
   * Verify a course-package/v1 zip that has been unpacked into `tmp`:
   * every file listed in manifest.files must exist and match its bytes/sha256.
   */
  async #readV1Package(tmp) {
    const corrupt = (message) =>
      Object.assign(new Error(`课程包校验失败：${message}`), { code: 'package-corrupt' });
    let manifest = null;
    try {
      manifest = JSON.parse(await fs.readFile(path.join(tmp, 'manifest.json'), 'utf8'));
    } catch {
      throw corrupt('找不到 manifest.json');
    }
    if (!manifest || manifest.format !== PACKAGE_FORMAT) throw corrupt('manifest.format 不是 course-package/v1');
    if (!Array.isArray(manifest.files)) throw corrupt('manifest.json 缺少 files');
    if (!Number.isInteger(manifest.version) || manifest.version < 1) throw corrupt('manifest.version 非法');
    if (!isSafeId(manifest.course?.id)) throw corrupt('manifest.course.id 非法（不能含路径分隔符或 ".."）');
    if (!manifest.files.some((file) => file?.path === 'course.json')) throw corrupt('manifest.files 未列出 course.json');
    const root = path.resolve(tmp);
    for (const file of manifest.files) {
      const rel = String(file?.path ?? '');
      const full = path.resolve(tmp, rel);
      if (full !== root && !full.startsWith(root + path.sep)) throw corrupt(`${rel} 路径非法`);
      let buffer;
      try {
        buffer = await fs.readFile(full);
      } catch {
        throw corrupt(`缺少 ${rel}`);
      }
      if (buffer.length !== file.bytes || sha256Hex(buffer) !== file.sha256) {
        throw corrupt(`${rel} 与清单不符（可能传输损坏或被改过）`);
      }
    }
    let content = null;
    try {
      content = JSON.parse(await fs.readFile(path.join(tmp, 'course.json'), 'utf8'));
    } catch {
      throw corrupt('course.json 无法读取');
    }
    if (!content || !Array.isArray(content.nodes)) throw corrupt('course.json 没有 nodes');
    content = {
      ...content,
      nodes: sanitizeCourseNodes(content.nodes),
      artifacts: (content.artifacts ?? []).map((item) => ({
        ...item,
        ...(typeof item.contentHtml === 'string' ? { contentHtml: sanitizeRichHtml(item.contentHtml) } : {}),
      })),
    };
    return { manifest, content };
  }

  /** Import a .zip (or encrypted .dshbak) and keep its courses as read-only packages. */
  async importedImport({ archivePath, fileName, archiveBase64, password } = {}) {
    let uploaded = null;
    let scratchDir = null;
    let tmp = null;
    try {
      let resolved;
      let incoming;
      if (typeof archiveBase64 === 'string' && archiveBase64.length > 0) {
        incoming = Buffer.from(archiveBase64, 'base64');
        if (incoming.length === 0) return fail('invalid-input', '文件是空的');
        if (incoming.length > 120 * 1024 * 1024) return fail('too-large', '文件超过 120MB');
        const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'podium-package-'));
        const safe = String(fileName || 'package.zip').replace(/[^\w.\-\u4e00-\u9fa5]/g, '_');
        uploaded = path.join(dir, safe);
        await writeFile(uploaded, incoming);
        resolved = uploaded;
      } else {
        if (!archivePath) return fail('invalid-input', '需要备份文件');
        resolved = path.resolve(String(archivePath));
        const exists = await fs.stat(resolved).then(() => true).catch(() => false);
        if (!exists) return fail('not-found', `找不到文件：${resolved}`);
        incoming = await fs.readFile(resolved);
      }
      // Encrypted packages are sealed containers (.dshbak). Detect by magic,
      // not extension. Unsealed/plain zips fall straight through.
      if (isSealed(incoming)) {
        let zip;
        try {
          zip = unsealBytes(incoming, password);
        } catch (error) {
          return mapError(error);
        }
        let dir;
        if (uploaded) {
          dir = path.dirname(uploaded);
        } else {
          dir = await fs.mkdtemp(path.join(os.tmpdir(), 'podium-unseal-'));
          scratchDir = dir;
        }
        resolved = path.join(dir, 'package.zip');
        await writeFile(resolved, zip);
      } else if (!resolved.toLowerCase().endsWith('.zip')) {
        return fail('invalid-input', '请选择加密备份包（.dshbak）');
      }

      tmp = await fs.mkdtemp(path.join(os.tmpdir(), 'podium-unpack-'));
      await this.#runArchive(['unpack', resolved, tmp]);

      let pkgManifest = null;
      try {
        pkgManifest = JSON.parse(await fs.readFile(path.join(tmp, 'manifest.json'), 'utf8'));
      } catch {
        pkgManifest = null;
      }
      if (pkgManifest?.format === PACKAGE_FORMAT) {
        const { manifest, content } = await this.#readV1Package(tmp);
        const listed = new Set(manifest.files.map((file) => String(file?.path ?? '')));
        const id = `imp-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`;
        const now = new Date().toISOString();
        const record = {
          ...content,
          id,
          importedAt: now,
          importedFrom: path.basename(resolved),
          originId: manifest.course?.id ?? '',
          homework: [],
          exams: [],
          teachingClasses: [],
          revision: 0,
          packageMeta: {
            format: PACKAGE_FORMAT,
            packageId: manifest.packageId,
            version: manifest.version,
            exportedAt: manifest.exportedAt,
            changes: manifest.changes ?? null,
          },
        };
        const mediaDest = path.join(this.dataRoot, 'imported-media', id);
        const available = new Map();
        for (const name of await fs.readdir(path.join(tmp, 'attachments')).catch(() => [])) {
          if (!listed.has(`attachments/${name}`)) continue;
          const src = path.join(tmp, 'attachments', name);
          const stat = await fs.stat(src).catch(() => null);
          if (!stat?.isFile()) continue;
          await fs.mkdir(mediaDest, { recursive: true });
          const dest = path.join(mediaDest, name);
          await fs.copyFile(src, dest);
          available.set(name, dest);
        }
        repointFiles(record, available);
        const dir = path.join(this.dataRoot, 'imported');
        await fs.mkdir(dir, { recursive: true });
        await writeFile(path.join(dir, `${id}.json`), `${JSON.stringify(record, null, 2)}\n`, 'utf8');
        return ok({
          imported: 1,
          packages: [{
            name: manifest.course?.name ?? content.fields?.name ?? '',
            version: manifest.version,
            added: manifest.changes?.added ?? 0,
            updated: manifest.changes?.updated ?? 0,
            removed: manifest.changes?.removed ?? 0,
          }],
        });
      }

      const coursesDir = path.join(tmp, 'courses');
      const dir = path.join(this.dataRoot, 'imported');
      await fs.mkdir(dir, { recursive: true });
      let imported = 0;
      for (const name of await fs.readdir(coursesDir).catch(() => [])) {
        if (!name.endsWith('.json')) continue;
        let raw = null;
        try {
          raw = JSON.parse(await fs.readFile(path.join(coursesDir, name), 'utf8'));
        } catch {
          continue;
        }
        if (!raw?.id || !Array.isArray(raw.nodes)) continue;
        const id = `imp-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`;
        const record = {
          ...raw,
          id,
          importedAt: new Date().toISOString(),
          importedFrom: path.basename(resolved),
          originId: raw.id,
        };
        // media travels with the package; resource paths point at the sender's disk, so
        // copy the whole folder (unreferenced library files included) and rewrite paths.
        const mediaSrc = path.join(tmp, 'media', String(raw.id));
        const mediaDest = path.join(this.dataRoot, 'imported-media', id);
        const available = new Map();
        for (const name of await fs.readdir(mediaSrc).catch(() => [])) {
          const src = path.join(mediaSrc, name);
          const stat = await fs.stat(src).catch(() => null);
          if (!stat?.isFile()) continue;
          await fs.mkdir(mediaDest, { recursive: true });
          const dest = path.join(mediaDest, name);
          await fs.copyFile(src, dest);
          available.set(name, dest);
        }
        repointFiles(record, available);
        await writeFile(path.join(dir, `${id}.json`), `${JSON.stringify(record, null, 2)}\n`, 'utf8');
        imported += 1;
      }
      if (imported === 0) return fail('empty', '这个压缩包里没有课程数据');
      return ok({ imported, packages: [] });
    } catch (error) {
      return mapError(error);
    } finally {
      if (tmp) await fs.rm(tmp, { recursive: true, force: true }).catch(() => {});
      if (uploaded) await fs.rm(path.dirname(uploaded), { recursive: true, force: true }).catch(() => {});
      if (scratchDir) await fs.rm(scratchDir, { recursive: true, force: true }).catch(() => {});
    }
  }

  /** Files that came with a course package, for the read-only library tab. */
  async importedAssets({ importedId } = {}) {
    try {
      if (!importedId) return fail('invalid-input', '需要指定课程包');
      const id = path.basename(String(importedId));
      const dir = path.join(this.dataRoot, 'imported-media', id);
      const names = await fs.readdir(dir).catch(() => []);
      const assets = [];
      for (const name of names) {
        const stat = await fs.stat(path.join(dir, name)).catch(() => null);
        if (!stat?.isFile()) continue;
        assets.push({
          name,
          path: path.join(dir, name),
          size: stat.size,
          updatedAt: stat.mtime.toISOString(),
          ext: path.extname(name).slice(1).toLowerCase(),
        });
      }
      assets.sort((left, right) => String(right.updatedAt).localeCompare(String(left.updatedAt)));
      return ok(assets);
    } catch (error) {
      return mapError(error);
    }
  }

  /**
   * Turn a course package into a course I teach: same skeleton, prose, files and
   * question banks, but my own copy — their assignment and exam records are
   * dropped, and the origin is kept for the record.
   */
  async importedAdopt({ importedId, name } = {}) {
    try {
      if (!importedId) return fail('invalid-input', '需要指定课程包');
      const id = path.basename(String(importedId));
      const file = path.join(this.dataRoot, 'imported', `${id}.json`);
      const exists = await fs.stat(file).then(() => true).catch(() => false);
      if (!exists) return fail('not-found', '找不到这个课程包');

      const raw = JSON.parse(await fs.readFile(file, 'utf8'));

      // Adopting the same shared package twice for the same term would create
      // two identical "my courses". Treat it as idempotent: hand back the
      // course already adopted from this package so the caller can open it.
      const term = String(raw.fields?.term ?? '');
      const already = (await this.store.listCourses()).find(
        (entry) => entry.origin?.packageId === id && String(entry.origin?.term ?? '') === term,
      );
      if (already) {
        return ok({
          courseId: already.id,
          name: already.name,
          origin: already.origin,
          alreadyAdopted: true,
        });
      }

      const now = new Date().toISOString();
      const nextId = `c-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`;
      const { packageMeta, importedAt, importedFrom, originId, ...shareable } = raw;

      const course = {
        ...shareable,
        id: nextId,
        revision: 0,
        fields: {
          ...(raw.fields ?? {}),
          name: String(name ?? raw.fields?.name ?? '未命名课程'),
        },
        origin: {
          packageId: id,
          name: raw.fields?.name ?? '',
          teacher: raw.fields?.teacher ?? '',
          term: raw.fields?.term ?? '',
          importedAt: now,
          adoptedAt: now,
          from: importedFrom ?? '',
          ...(packageMeta?.version !== undefined ? { packageVersion: packageMeta.version } : {}),
        },
        // only the deployment records are dropped; the question banks and the
        // papers themselves come across untouched, just unassigned
        homework: [],
        exams: [],
        teachingClasses: [],
        createdAt: raw.createdAt ?? now,
        updatedAt: now,
      };

      const written = await this.store.writeCourse(course, {});

      // attachments already sit in imported-media; give the new course its own copy
      const fromDir = path.join(this.dataRoot, 'imported-media', id);
      const toDir = path.join(this.dataRoot, 'media', nextId);
      const names = await fs.readdir(fromDir).catch(() => []);
      if (names.length > 0) {
        await fs.mkdir(toDir, { recursive: true });
        const byName = new Map();
        for (const item of names) {
          await fs.copyFile(path.join(fromDir, item), path.join(toDir, item));
          byName.set(item, path.join(toDir, item));
        }
        repointFiles(written, byName);
        await this.store.writeCourse(written, {});
      }

      return ok({
        courseId: nextId,
        name: written.fields?.name ?? '',
        origin: course.origin,
      });
    } catch (error) {
      return mapError(error);
    }
  }

  async importedDelete({ importedId } = {}) {
    try {
      if (!importedId) return fail('invalid-input', '需要指定课程包');
      const file = path.join(this.dataRoot, 'imported', `${path.basename(String(importedId))}.json`);
      await fs.rm(file, { force: true });
      return ok({ removed: true });
    } catch (error) {
      return mapError(error);
    }
  }

  async restoreBackup({ archivePath, fileName, archiveBase64, mode = 'copy', password } = {}) {
    let uploaded = null;
    let scratchDir = null;
    try {
      let resolved;
      let incoming;
      if (typeof archiveBase64 === 'string' && archiveBase64.length > 0) {
        incoming = Buffer.from(archiveBase64, 'base64');
        if (incoming.length === 0) return fail('invalid-input', '备份文件是空的');
        if (incoming.length > 120 * 1024 * 1024) return fail('too-large', '备份文件超过 120MB');
        const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'podium-upload-'));
        const safe = String(fileName || 'backup.zip').replace(/[^\w.\-\u4e00-\u9fa5]/g, '_');
        uploaded = path.join(dir, safe);
        await writeFile(uploaded, incoming);
        resolved = uploaded;
      } else {
        if (!archivePath || typeof archivePath !== 'string') return fail('invalid-input', '需要备份文件');
        resolved = path.resolve(archivePath);
        const exists = await fs.stat(resolved).then(() => true).catch(() => false);
        if (!exists) return fail('not-found', `找不到备份文件：${resolved}`);
        incoming = await fs.readFile(resolved);
      }
      // Encrypted backups are sealed containers (.dshbak) or a sealed buffer
      // with a .zip name from an older client. Detect by magic, not extension.
      if (isSealed(incoming)) {
        let zip;
        try {
          zip = unsealBytes(incoming, password);
        } catch (error) {
          return mapError(error);
        }
        // Decrypt into a scratch .zip, never overwrite the caller's file.
        let dir;
        if (uploaded) {
          dir = path.dirname(uploaded);
        } else {
          dir = await fs.mkdtemp(path.join(os.tmpdir(), 'podium-unseal-'));
          scratchDir = dir;
        }
        resolved = path.join(dir, 'backup.zip');
        await writeFile(resolved, zip);
      } else if (!resolved.toLowerCase().endsWith('.zip')) {
        return fail('invalid-input', '请选择加密备份包（.dshbak）');
      }

      const tmp = await fs.mkdtemp(path.join(os.tmpdir(), 'podium-restore-'));
      try {
        const unpacked = await this.#runArchive(['unpack', resolved, tmp]);

        let pkgManifest = null;
        try {
          pkgManifest = JSON.parse(await fs.readFile(path.join(tmp, 'manifest.json'), 'utf8'));
        } catch {
          pkgManifest = null;
        }
        if (pkgManifest?.format === PACKAGE_FORMAT) {
          if (mode === 'assets') return fail('invalid-input', '课程包不是整机备份，不能只合并附件');
          const { manifest, content } = await this.#readV1Package(tmp);
          const listed = new Set(manifest.files.map((file) => String(file?.path ?? '')));
          const sourceId = manifest.course?.id || 'c-imported';
          const incomingName = String(content?.fields?.name ?? manifest.course?.name ?? '').trim();
          const existing = await this.store.listCourses();
          // "覆盖同名课程" must match by course name, not by id: the same course
          // backed up on another machine keeps its name but not necessarily its id.
          const byName = new Map();
          for (const entry of existing) {
            const key = String(entry.name ?? '').trim();
            if (key) byName.set(key, entry.id);
          }
          const sameNameId = incomingName ? byName.get(incomingName) : null;
          const clash = sameNameId || existing.some((entry) => entry.id === sourceId) ? (sameNameId || sourceId) : null;
          const targetId = mode === 'replace' && clash ? clash : !clash ? sourceId : `${sourceId}-import-${Date.now().toString(36)}`;
          if (mode === 'replace' && clash) {
            const current = await this.store.readCourse(clash);
            if (current) await this.store.saveVersion(current, { kind: 'pre-import', label: '导入覆盖前' });
          }
          const now = new Date().toISOString();
          const record = { ...content, id: targetId, createdAt: now, updatedAt: now };
          const fromDir = path.join(tmp, 'attachments');
          const toDir = path.join(this.dataRoot, 'media', targetId);
          const names = await fs.readdir(fromDir).catch(() => []);
          if (names.length > 0) {
            await fs.mkdir(toDir, { recursive: true });
            const byName = new Map();
            for (const item of names) {
              if (!listed.has(`attachments/${item}`)) continue;
              const from = path.join(fromDir, item);
              const stat = await fs.stat(from).catch(() => null);
              if (!stat?.isFile()) continue;
              const to = path.join(toDir, item);
              await fs.copyFile(from, to);
              byName.set(item, to);
            }
            repointFiles(record, byName);
          }
          const written = await this.store.writeCourse(record, {});
          return ok({
            mode,
            courses: 1,
            imported: [{ id: written.id, name: written.fields?.name ?? '', replaced: Boolean(mode === 'replace' && clash) }],
            files: unpacked.files,
          });
        }

        const coursesDir = path.join(tmp, 'courses');
        const incoming = [];
        try {
          for (const name of await fs.readdir(coursesDir)) {
            if (!name.endsWith('.json')) continue;
            const raw = JSON.parse(await fs.readFile(path.join(coursesDir, name), 'utf8'));
            if (isSafeId(raw?.id) && Array.isArray(raw.nodes)) {
              incoming.push({ ...raw, nodes: sanitizeCourseNodes(raw.nodes) });
            }
          }
        } catch {
          // No courses directory in this archive: nothing to merge.
        }

        if (mode === 'assets') {
          let copied = 0;
          const copiedDirs = new Set();
          const mediaDir = path.join(tmp, 'media');
          const dirs = await fs.readdir(mediaDir).catch(() => []);
          for (const courseDirName of dirs) {
            const from = path.join(mediaDir, courseDirName);
            const stat = await fs.stat(from).catch(() => null);
            if (!stat?.isDirectory()) continue;
            const to = path.join(this.dataRoot, 'media', courseDirName);
            await fs.cp(from, to, { recursive: true, force: false, errorOnExist: false });
            copied += 1;
            copiedDirs.add(courseDirName);
          }
          for (const entry of await this.store.listCourses()) {
            if (copiedDirs.has(entry.id)) {
              await this.store.refreshSummary(entry.id, { touch: true }).catch(() => null);
            }
          }
          return ok({ mode, courses: 0, mediaFolders: copied, files: unpacked.files });
        }

        const existingList = await this.store.listCourses();
        const existingSet = new Set(existingList.map((entry) => entry.id));
        const nameToId = new Map();
        for (const entry of existingList) {
          const key = String(entry.name ?? '').trim();
          if (key) nameToId.set(key, entry.id);
        }
        const imported = [];
        const handledMedia = new Set();
        for (const course of incoming) {
          const courseName = String(course.fields?.name ?? '').trim();
          // Same-name takes priority over same-id: the UI says "覆盖同名课程".
          const sameNameId = courseName ? nameToId.get(courseName) : null;
          const clashId = sameNameId || (existingSet.has(course.id) ? course.id : null);
          const replaced = mode === 'replace' && Boolean(clashId);
          // On replace we keep the local id so the existing course is truly
          // overwritten; on copy with a clash we allocate a fresh id.
          const target = replaced
            ? { ...course, id: clashId }
            : !clashId
              ? course
              : { ...course, id: `${course.id}-import-${Date.now().toString(36)}` };
          if (replaced) {
            const current = await this.store.readCourse(clashId);
            if (current) await this.store.saveVersion(current, { kind: 'pre-import', label: '导入覆盖前' });
          }
          const written = await this.store.writeCourse(target, {});
          imported.push({ id: written.id, name: written.fields?.name ?? '', replaced });
          // Bring the course's attachments along with it, and rewrite every
          // reference (node resources/media and document files) to the copy.
          const from = path.join(tmp, 'media', course.id);
          const stat = await fs.stat(from).catch(() => null);
          if (stat?.isDirectory()) {
            handledMedia.add(course.id);
            const to = path.join(this.dataRoot, 'media', written.id);
            await fs.cp(from, to, { recursive: true, force: true });
            const byName = new Map();
            for (const name of await fs.readdir(from)) byName.set(name, path.join(to, name));
            repointFiles(written, byName);
            await this.store.writeCourse(written, { expectedRevision: written.revision });
          }
        }

        // A whole-workbench backup also holds files outside a course folder
        // (the shared `media/shared` library) and read-only course packages
        // with their own attachments. Restore them or those files disappear.
        const mediaDir = path.join(tmp, 'media');
        for (const name of await fs.readdir(mediaDir).catch(() => [])) {
          if (handledMedia.has(name)) continue;
          const from = path.join(mediaDir, name);
          const stat = await fs.stat(from).catch(() => null);
          if (!stat?.isDirectory()) continue;
          await fs.cp(from, path.join(this.dataRoot, 'media', name), {
            recursive: true, force: false, errorOnExist: false,
          });
        }
        for (const folder of ['imported', 'imported-media']) {
          const from = path.join(tmp, folder);
          const stat = await fs.stat(from).catch(() => null);
          if (!stat?.isDirectory()) continue;
          await fs.cp(from, path.join(this.dataRoot, folder), {
            recursive: true, force: false, errorOnExist: false,
          });
        }
        return ok({ mode, courses: imported.length, imported, files: unpacked.files });
      } finally {
        await fs.rm(tmp, { recursive: true, force: true });
      }
    } catch (error) {
      return mapError(error);
    } finally {
      if (uploaded) await fs.rm(path.dirname(uploaded), { recursive: true, force: true }).catch(() => {});
      if (scratchDir) await fs.rm(scratchDir, { recursive: true, force: true }).catch(() => {});
    }
  }

  /* ------------------------------ homework ------------------------------ */

  /**
   * Re-run the lesson reconciliation over a whole course: drops duplicate ids,
   * renumbers generated titles and tops lessons back up. Idempotent, so it is
   * safe to run on healthy data as a repair.
   */
  async repairCourse({ courseId, baseRevision } = {}) {
    try {
      return ok(
        await this.#withCourse(courseId, async (course, pack) => {
          const { course: reconciled, changed, orphanedAdded } = recomputeLessons(course, pack);
          if (!changed) return course;
          const written = await this.store.writeCourse(reconciled, { expectedRevision: baseRevision });
          return { ...written, repaired: true, orphaned: orphanedAdded.length };
        }),
      );
    } catch (error) {
      return mapError(error);
    }
  }

  /** Swap a node with its previous/next sibling and renumber the sibling list. */
  async moveNode({ courseId, nodeId, direction, baseRevision } = {}) {
    try {
      return ok(
        await this.#withCourse(courseId, async (course) => {
          const swap = (list) => {
            const index = list.findIndex((item) => item.id === nodeId);
            if (index >= 0) {
              const target = direction === 'up' ? index - 1 : index + 1;
              if (target < 0 || target >= list.length) return { list, found: true, moved: false };
              const next = [...list];
              [next[index], next[target]] = [next[target], next[index]];
              return { list: next.map((item, at) => ({ ...item, order: at + 1 })), found: true, moved: true };
            }
            for (let at = 0; at < list.length; at += 1) {
              const children = list[at].children ?? [];
              if (children.length === 0) continue;
              const result = swap(children);
              if (!result.found) continue;
              const nodes = [...list];
              nodes[at] = { ...list[at], children: result.list };
              return { list: nodes, found: true, moved: result.moved };
            }
            return { list, found: false, moved: false };
          };

          const result = swap(course.nodes ?? []);
          if (!result.found) throw Object.assign(new Error('找不到该节点'), { code: 'not-found' });
          if (!result.moved) return course;
          return this.store.writeCourse(
            { ...course, nodes: normalizeSiblingOrders(result.list) },
            { expectedRevision: baseRevision },
          );
        }),
      );
    } catch (error) {
      return mapError(error);
    }
  }


  async upsertAssignment({ courseId, assignmentId, patch = {}, baseRevision } = {}) {
    try {
      return ok(
        await this.#withCourse(courseId, async (course) => {
          const now = new Date().toISOString();
          const library = Array.isArray(course.assignmentLibrary) ? course.assignmentLibrary : [];
          const existing = assignmentId ? library.find((item) => item.id === assignmentId) : null;
          if (assignmentId && !existing) throw Object.assign(new Error('找不到这份作业'), { code: 'not-found' });

          const clean = {
            title: patch.title ?? existing?.title ?? '未命名作业',
            note: patch.note ?? existing?.note ?? '',
            knowledge: patch.knowledge ?? existing?.knowledge ?? '',
            difficulty: patch.difficulty ?? existing?.difficulty ?? '',
            questions: patch.questions ?? existing?.questions ?? [],
            nodeId: patch.nodeId !== undefined ? patch.nodeId || null : existing?.nodeId ?? null,
            kind: patch.kind ?? existing?.kind ?? 'homework',
            durationMinutes: patch.durationMinutes ?? existing?.durationMinutes ?? '',
            totalScore: patch.totalScore ?? existing?.totalScore ?? '',
          };

          const list = existing
            ? library.map((item) => (item.id === existing.id ? { ...item, ...clean, updatedAt: now } : item))
            : [...library, { id: newId('as'), ...clean, createdAt: now, updatedAt: now }];

          return this.store.writeCourse({ ...course, assignmentLibrary: list }, { expectedRevision: baseRevision });
        }),
      );
    } catch (error) {
      return mapError(error);
    }
  }

  async deleteAssignment({ courseId, assignmentId, baseRevision } = {}) {
    try {
      return ok(
        await this.#withCourse(courseId, async (course) => {
          const library = Array.isArray(course.assignmentLibrary) ? course.assignmentLibrary : [];
          const homework = Array.isArray(course.homework) ? course.homework : [];
          return this.store.writeCourse(
            {
              ...course,
              assignmentLibrary: library.filter((item) => item.id !== assignmentId),
              homework: homework.filter((item) => item.libraryId !== assignmentId),
            },
            { expectedRevision: baseRevision },
          );
        }),
      );
    } catch (error) {
      return mapError(error);
    }
  }

  /**
   * Put one library assignment onto a node. The deadline is stored as a
   * relative position (week + weekday + extra days) so reusing the course in
   * another term only needs a new course start date.
   */
  async assignHomework({ courseId, homeworkId, patch = {}, baseRevision } = {}) {
    try {
      return ok(
        await this.#withCourse(courseId, async (course) => {
          const now = new Date().toISOString();
          const homework = Array.isArray(course.homework) ? course.homework : [];
          const existing = homeworkId ? homework.find((item) => item.id === homeworkId) : null;
          if (homeworkId && !existing) throw Object.assign(new Error('找不到这条布置记录'), { code: 'not-found' });

          const clean = {
            libraryId: patch.libraryId ?? existing?.libraryId ?? null,
            nodeId: patch.nodeId ?? existing?.nodeId ?? null,
            week: Number(patch.week ?? existing?.week ?? 1),
            weekday: Number(patch.weekday ?? existing?.weekday ?? 1),
            extraDays: Number(patch.extraDays ?? existing?.extraDays ?? 7),
            dueDate: patch.dueDate ?? existing?.dueDate ?? '',
            className: patch.className ?? existing?.className ?? '',
            note: patch.note ?? existing?.note ?? '',
            status: patch.status ?? existing?.status ?? 'assigned',
          };
          if (!clean.libraryId) throw Object.assign(new Error('布置需要选择一份作业'), { code: 'invalid-input' });

          // Several classes in one write: the client cannot loop, because each
          // write bumps the revision and the next call would conflict.
          const classes = Array.isArray(patch.classNames)
            ? patch.classNames.map((name) => String(name ?? '').trim()).filter(Boolean)
            : null;

          const list =
            !existing && classes && classes.length > 0
              ? [
                  ...homework,
                  ...classes.map((className) => ({
                    id: newId('hw'),
                    ...clean,
                    className,
                    createdAt: now,
                    updatedAt: now,
                  })),
                ]
              : existing
                ? homework.map((item) => (item.id === existing.id ? { ...item, ...clean, updatedAt: now } : item))
                : [...homework, { id: newId('hw'), ...clean, createdAt: now, updatedAt: now }];

          return this.store.writeCourse({ ...course, homework: list }, { expectedRevision: baseRevision });
        }),
      );
    } catch (error) {
      return mapError(error);
    }
  }

  /** Ask Windows where a paper should go — exam scheduling mirrors homework. */
  async scheduleExam({ courseId, libraryId, patch = {}, baseRevision } = {}) {
    try {
      return ok(
        await this.#withCourse(courseId, async (course) => {
          const now = new Date().toISOString();
          const exams = Array.isArray(course.exams) ? course.exams : [];
          const classNames = Array.isArray(patch.classNames)
            ? patch.classNames.map((name) => String(name ?? '').trim()).filter(Boolean)
            : null;
          const targetLibrary = libraryId ?? patch.libraryId ?? null;
          const base = {
            libraryId: targetLibrary,
            date: String(patch.date ?? ''),
            time: String(patch.time ?? ''),
            minutes: Number(patch.minutes) || 90,
            room: String(patch.room ?? ''),
            note: String(patch.note ?? ''),
          };
          const rows = (classNames && classNames.length > 0 ? classNames : ['']).map((className) => ({
            id: newId('ex'),
            ...base,
            className,
            createdAt: now,
            updatedAt: now,
          }));
          return this.store.writeCourse({ ...course, exams: [...exams, ...rows] }, { expectedRevision: baseRevision });
        }),
      );
    } catch (error) {
      return mapError(error);
    }
  }

  async deleteExam({ courseId, examId, baseRevision } = {}) {
    try {
      return ok(
        await this.#withCourse(courseId, async (course) => {
          const exams = Array.isArray(course.exams) ? course.exams : [];
          return this.store.writeCourse(
            { ...course, exams: exams.filter((item) => item.id !== examId) },
            { expectedRevision: baseRevision },
          );
        }),
      );
    } catch (error) {
      return mapError(error);
    }
  }

  async deleteHomework({ courseId, homeworkId, baseRevision } = {}) {
    try {
      return ok(
        await this.#withCourse(courseId, async (course) => {
          const homework = Array.isArray(course.homework) ? course.homework : [];
          return this.store.writeCourse(
            { ...course, homework: homework.filter((item) => item.id !== homeworkId) },
            { expectedRevision: baseRevision },
          );
        }),
      );
    } catch (error) {
      return mapError(error);
    }
  }

  /** Render one assignment as HTML; student mode hides answers and explanations. */
  #renderHomeworkHtml({ course, assignment, homework, exam = null, mode, math = 'html' }) {
    const escape = (text) =>
      String(text ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    // 'html' -> KaTeX HTML for screen/HTML export; 'docx' -> MathML spans for
    // native Word equations; 'plain' -> keep $...$ verbatim for Markdown.
    // Markdown fenced code blocks (```lang\n...\n```) in stems become <pre><code>
    // so Word keeps line breaks, indentation and monospace instead of flattening
    // them into one paragraph with literal backticks.
    const renderRest = (text) =>
      math === 'docx' ? renderMathForDocx(text) : math === 'plain' ? escape(text) : renderMathHtml(text);
    const fmt = (text) => {
      const raw = String(text ?? '');
      if (math === 'plain' || !raw.includes('```')) return renderRest(raw);
      return raw
        .split(/(```[^\n]*\r?\n[\s\S]*?```)/g)
        .map((part) => {
          const m = part.match(/^```[^\n]*\r?\n([\s\S]*?)```$/);
          return m ? `<pre><code>${escape(m[1].replace(/\r?\n$/, ''))}</code></pre>` : renderRest(part);
        })
        .join('');
    };
    const teacher = mode === 'teacher';
    const out = [];
    const start = course.fields?.startDate ? new Date(course.fields.startDate) : null;
    if (homework && start && !Number.isNaN(start.getTime())) {
      const due = new Date(start);
      due.setDate(due.getDate() + (Number(homework.week) - 1) * 7 + (Number(homework.weekday) - 1) + Number(homework.extraDays || 0));
      out.push(`<p><strong>截止时间：</strong>第 ${escape(homework.week)} 周 星期${'一二三四五六日'[Math.min(6, Math.max(0, Number(homework.weekday) - 1))]} · ${due.toISOString().slice(0, 10)}</p>`);
    } else if (homework && homework.dueDate) {
      out.push(`<p><strong>截止时间：</strong>${escape(homework.dueDate)}</p>`);
    }

    const KINDS = [
      { key: 'choice', label: '选择题' },
      { key: 'judge', label: '判断题' },
      { key: 'blank', label: '填空题' },
      { key: 'short', label: '简答题' },
      { key: 'group', label: '综合题' },
    ];
    const questions = assignment.questions ?? [];
    const kinds = KINDS.filter((entry) => questions.some((question) => question.kind === entry.key));
    const mixed = kinds.length > 1;
    if (mixed) {
      const total = Number(assignment.totalScore) || questions.reduce((sum, question) => sum + Number(question.score || 0), 0);
      const minutes = Number(exam?.minutes) || Number(assignment.durationMinutes) || 120;
      out.push(
        '<p>课程：' + escape(course.fields?.name || '') + '　满分：' + total + ' 分　时间：' + minutes + ' 分钟</p>',
      );
      if (exam && (exam.date || exam.room)) {
        const span = exam.time
          ? exam.time + '–' + addMinutes(exam.time, minutes)
          : '';
        out.push(
          '<p>考试时间：' +
            escape([exam.date, span].filter(Boolean).join(' ')) +
            (exam.room ? '　考场：' + escape(exam.room) : '') +
            (exam.className ? '　班级：' + escape(exam.className) : '') +
            '</p>',
        );
      }
      out.push('<p>姓名：____________　班级：____________　学号：____________　得分：________</p>');
    }

    let counter = 0;
    let lastKind = null;
    let sectionLetter = 0;
    const renderQuestion = (question, prefix) => {
      if (mixed && question.kind !== lastKind) {
        const kind = KINDS.find((entry) => entry.key === question.kind);
        const subtotal = questions
          .filter((item) => item.kind === question.kind)
          .reduce((sum, item) => sum + Number(item.score || 0), 0);
        sectionLetter += 1;
        out.push(`<p style="margin-top:14px"><strong>${'一二三四五六七八九十'[sectionLetter - 1] ?? sectionLetter}、${kind?.label ?? '试题'}（共 ${subtotal} 分）</strong></p>`);
        lastKind = question.kind;
      }
      counter += 1;
      const number = prefix ?? String(counter);
      const score = question.score ? `（${escape(question.score)} 分）` : '';
      const knowledge = teacher && question.knowledge ? `〔${escape(question.knowledge)}〕` : '';
      const head = `<strong>${number}.</strong>`;
      const tail = `${score}${knowledge}`;
      const rawStem = String(question.stem ?? '');
      let blocks;
      if (math === 'plain' || !rawStem.includes('```')) {
        blocks = [`<p>${head} ${fmt(rawStem)} ${tail}</p>`];
      } else {
        blocks = [];
        let usedHead = false;
        for (const part of rawStem.split(/(```[^\n]*\r?\n[\s\S]*?```)/g)) {
          if (!part) continue;
          const fence = part.match(/^```[^\n]*\r?\n([\s\S]*?)```$/);
          if (fence) {
            if (!usedHead) {
              blocks.push(`<p>${head} ${tail}</p>`);
              usedHead = true;
            }
            blocks.push(`<pre><code>${escape(fence[1].replace(/\r?\n$/, ''))}</code></pre>`);
          } else {
            const text = fmt(part);
            if (!text.trim()) continue;
            if (!usedHead) {
              blocks.push(`<p>${head} ${text} ${tail}</p>`);
              usedHead = true;
            } else {
              blocks.push(`<p style="margin-left:18px">${text}</p>`);
            }
          }
        }
        if (!usedHead) blocks.push(`<p>${head} ${tail}</p>`);
      }

      if (question.kind === 'choice' && Array.isArray(question.options)) {
        const labels = 'ABCDEFGH';
        question.options.forEach((option, index) => {
          blocks.push(`<p style="margin-left:18px">${labels[index] ?? index + 1}. ${fmt(option)}</p>`);
        });
      } else if (question.kind === 'judge') {
        blocks.push('<p style="margin-left:18px">（　）正确　／　（　）错误</p>');
      } else if (question.kind === 'blank') {
        blocks.push('<p style="margin-left:18px">答：________________________________________</p>');
      } else if (question.kind === 'short' || question.kind === 'group') {
        blocks.push('<p style="margin-left:18px">　　　　　　　　　　　　　　　　　　　　　　　　</p>');
      }

      if (teacher) {
        const answers = [];
        if (question.kind === 'choice') answers.push(`答案：${fmt(question.answer)}`);
        if (question.kind === 'judge') answers.push(`答案：${question.answer === 'true' ? '正确' : '错误'}`);
        if (question.kind === 'blank') {
          const source = Array.isArray(question.answers) && question.answers.some((item) => String(item ?? '').trim())
            ? question.answers
            : question.answer;
          const list = Array.isArray(source) ? source : String(source ?? '').split(/[；;]/);
          const values = list.map((item) => String(item ?? '').trim()).filter(Boolean);
          if (values.length > 0) answers.push(`答案：${values.map(fmt).join('；')}`);
        }
        if (question.answer && question.kind === 'short') answers.push(`参考答案：${fmt(question.answer)}`);
        if (Array.isArray(question.points) && question.points.length > 0) {
          answers.push(`评分点：${question.points.map(fmt).join('；')}`);
        }
        if (answers.length > 0) {
          blocks.push(`<p style="margin-left:18px;padding:4px 8px;background-color:#e7f6ec;color:#166534;border-left-color:#22c55e">${answers.join('<br>')}</p>`);
        }
        if (question.explain) {
          blocks.push(`<p style="margin-left:18px;padding:4px 8px;background-color:#eaf2ff;color:#1e40af;border-left-color:#3b82f6">解析：${fmt(question.explain)}</p>`);
        }
      }

      if (Array.isArray(question.media) && question.media.length > 0) {
        const visibleMedia = teacher
          ? question.media
          : question.media.filter((item) => item.slot !== 'answer' && item.slot !== 'explain');
        for (const item of visibleMedia) {
          const slotTag = item.slot === 'stem' ? '题干'
            : item.slot === 'answer' ? '答案'
              : item.slot === 'explain' ? '解析'
                : String(item.slot ?? '').startsWith('option:')
                  ? `选项 ${'ABCDEFGH'[Number(String(item.slot).split(':')[1])] ?? ''}`
                  : '附件';
          blocks.push(`<p style="margin-left:18px;color:#6b7280;font-size:12px">〔${slotTag}附件：${escape(item.name || '文件')}〕</p>`);
        }
      }

      if (question.kind === 'group' && Array.isArray(question.children)) {
        question.children.forEach((child, index) => {
          blocks.push(renderQuestion(child, `${number}.${index + 1}`));
        });
      }
      return blocks.join('');
    };

    for (const question of assignment.questions ?? []) out.push(renderQuestion(question));
    return out.join('\n');
  }

  /** Ask Windows where to put the file. Returns an empty string when cancelled. */
  async #pickSavePath({ fileName, filter }) {
    if (typeof this.saveDialog === 'function') {
      const chosen = await this.saveDialog({ fileName, filter });
      return typeof chosen === 'string' ? chosen.trim() : '';
    }
    // Everything Chinese goes through files, never through the command line or
    // the console: both round-trip through the ANSI code page and mangle it.
    const dir = await fs.mkdtemp(path.join(os.tmpdir(), "lw-pick-"));
    const nameFile = path.join(dir, "name.txt");
    const filterFile = path.join(dir, "filter.txt");
    await writeFile(nameFile, fileName, "utf8");
    await writeFile(filterFile, filter, "utf8");

    const script = [
      "Add-Type -AssemblyName System.Windows.Forms | Out-Null",
      "$d = New-Object System.Windows.Forms.SaveFileDialog",
      '$d.Title = "导出到"',
      "$d.FileName = [IO.File]::ReadAllText(" + JSON.stringify(nameFile) + ", [Text.Encoding]::UTF8).Trim()",
      "$d.Filter = [IO.File]::ReadAllText(" + JSON.stringify(filterFile) + ", [Text.Encoding]::UTF8).Trim()",
      "$d.OverwritePrompt = $true",
      "if ($d.ShowDialog() -eq [System.Windows.Forms.DialogResult]::OK) { [Console]::Out.Write([Convert]::ToBase64String([Text.Encoding]::UTF8.GetBytes($d.FileName))) }",
    ].join("; ");

    try {
      const encoded = Buffer.from(script, "utf16le").toString("base64");
      const { stdout } = await execFileAsync(
        "powershell.exe",
        ["-NoProfile", "-STA", "-NonInteractive", "-EncodedCommand", encoded],
        { windowsHide: true, timeout: 300000, maxBuffer: 1024 * 1024, encoding: "utf8" },
      );
      const raw = String(stdout ?? "").trim();
      if (!raw) return "";
      return Buffer.from(raw, "base64").toString("utf8");
    } finally {
      await fs.rm(dir, { recursive: true, force: true }).catch(() => {});
    }
  }

  /** Export one assignment (or a whole assigned copy) as md / html / docx. */
  async #exportResult(target, format, withBytes, pick = false) {
    if (pick) {
      const filters = {
        docx: 'Word 文档 (*.docx)|*.docx',
        md: 'Markdown (*.md)|*.md',
        html: '网页 (*.html)|*.html',
        txt: '文本文件 (*.txt)|*.txt',
      };
      const chosen = await this.#pickSavePath({
        fileName: path.basename(target),
        filter: filters[format] ?? '所有文件 (*.*)|*.*',
      });
      const staging = path.dirname(target);
      if (!chosen) {
        await fs.rm(staging, { recursive: true, force: true }).catch(() => {});
        return ok({ cancelled: true });
      }
      await fs.mkdir(path.dirname(chosen), { recursive: true });
      try {
        await fs.rename(target, chosen);
      } catch {
        await fs.copyFile(target, chosen);
      }
      exportedPaths.add(path.resolve(chosen));
      const info = await fs.stat(chosen);
      await fs.rm(staging, { recursive: true, force: true }).catch(() => {});
      return ok({ path: chosen, format, bytes: info.size });
    }
    const stat = await fs.stat(target);
    if (!withBytes) {
      exportedPaths.add(path.resolve(target));
      return ok({ path: target, format, bytes: stat.size });
    }
    const buffer = await fs.readFile(target);
    await fs.rm(path.dirname(target), { recursive: true, force: true }).catch(() => {});
    return ok({
      base64: buffer.toString('base64'),
      fileName: path.basename(target),
      format,
      bytes: stat.size,
    });
  }

  async exportHomework({ courseId, libraryId, homeworkId, examId, mode = 'student', format = 'docx', targetDir, withBytes = false, pick = false } = {}) {
    try {
      const course = await this.store.readCourse(courseId);
      const library = Array.isArray(course.assignmentLibrary) ? course.assignmentLibrary : [];
      const homeworkList = Array.isArray(course.homework) ? course.homework : [];
      const examList = Array.isArray(course.exams) ? course.exams : [];
      const exam = examId ? examList.find((item) => item.id === examId) : null;
      const record = homeworkId ? homeworkList.find((item) => item.id === homeworkId) : null;
      const assignment = library.find((item) => item.id === (libraryId ?? record?.libraryId ?? exam?.libraryId));
      if (!assignment) return fail('not-found', '找不到这份作业');

      const teacher = mode === 'teacher';
      const examPaper = assignment.kind === 'exam' || Boolean(exam);
      const mathMode = format === 'md' ? 'plain' : format === 'docx' ? 'docx' : 'html';
      const body = this.#renderHomeworkHtml({ course, assignment, homework: record, exam, mode, math: mathMode });
      const title = `${assignment.title}${teacher ? '（教师版）' : ''}`;
      const courseName = course.fields?.name || '课程';
      const staging = withBytes ? await fs.mkdtemp(path.join(os.tmpdir(), 'lw-export-')) : null;
      const dir = staging
        ? staging
        : targetDir
          ? path.resolve(String(targetDir))
          : path.join(this.dataRoot, 'exports', courseName.replace(/[\\/:*?"<>|]/g, '_'));
      await fs.mkdir(dir, { recursive: true });
      const safe = `${courseName}-${title}`.replace(/[\\/:*?"<>|]/g, '_').slice(0, 90);

      if (format === 'md') {
        const content = `# ${title}\n\n课程：${courseName}\n\n${htmlToMarkdown(body)}\n`;
        const target = path.join(dir, `${safe}.md`);
        await writeFile(target, content, 'utf8');
        return this.#exportResult(target, format, withBytes, pick);
      }

      const escapeHtml = (text) =>
        String(text ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
      const sealCss = examPaper ? `
@page { size: A4; margin: 20mm 15mm 20mm 38mm; }
body { max-width: none; margin: 0; padding: 0; }
.lw-exam-sheet { position: relative; max-width: 820px; margin: 0 auto; padding: 24px 12px 24px 0; }
.lw-exam-seal { position: absolute; top: 0; bottom: 0; left: -24px; width: 22px; border-right: 1px dashed #9ca3af; display: flex; flex-direction: column; align-items: center; gap: 8px; padding: 24px 0; color: #6b7280; font-size: 9pt; }
.lw-exam-seal span { writing-mode: vertical-rl; text-orientation: upright; letter-spacing: .12em; }
@media print { .lw-exam-seal { position: fixed; top: 0; bottom: 0; left: 0; } }
` : '';
      const sealHtml = examPaper ? '<div class="lw-exam-seal"></div>' : '';
      const html = `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><title>${escapeHtml(title)}</title>
<style>
body { font-family: "Songti SC", SimSun, serif; font-size: 12pt; line-height: 1.9; max-width: 820px; margin: 0 auto; padding: 24px; }
h1, h2 { font-family: "Heiti SC", SimHei, sans-serif; }
${sealCss}
${katexCssFor(body)}
</style></head><body>${examPaper ? '<div class="lw-exam-sheet">' + sealHtml : ''}<h1>${escapeHtml(title)}</h1><p>课程：${escapeHtml(courseName)}</p>${body}${examPaper ? '</div>' : ''}</body></html>
`;
      if (format === 'html') {
        const target = path.join(dir, `${safe}.html`);
        await writeFile(target, html, 'utf8');
        return this.#exportResult(target, format, withBytes, pick);
      }

      const target = path.join(dir, `${safe}.docx`);
      const buffer = await htmlToDocx(body, title, { examLine: examPaper });
      await writeFile(target, buffer);
      return this.#exportResult(target, format, withBytes, pick);
    } catch (error) {
      return mapError(error);
    }
  }

  /**
   * Export homework / exam questions in 超星学习通「智能导入」format.
   * format: 'docx' (recommended), 'txt' (file) or 'text' (plain text for clipboard).
   * scope: 'assignment' (needs libraryId), 'bank' (all), 'homework' or 'exam'.
   */
  async exportChaoxing({ courseId, libraryId, scope = 'assignment', format = 'docx', targetDir, withBytes = false, pick = false } = {}) {
    try {
      const course = await this.store.readCourse(courseId);
      const library = Array.isArray(course.assignmentLibrary) ? course.assignmentLibrary : [];
      let assignments;
      if (libraryId) {
        const found = library.find((item) => item.id === libraryId);
        if (!found) return fail('not-found', '找不到这份作业');
        assignments = [found];
      } else if (scope === 'bank' || scope === 'all') {
        assignments = library;
      } else if (scope === 'homework' || scope === 'exam') {
        assignments = library.filter((item) => (item.kind ?? 'homework') === scope);
      } else {
        return fail('not-found', '找不到这份作业');
      }
      const formatted = assignments.length === 1
        ? formatChaoxingQuestions(assignments[0].questions)
        : formatChaoxingAssignments(assignments);
      if (formatted.count === 0) return fail('empty', '所选作业／试卷里还没有题目');
      if (format === 'text') {
        return ok({ text: formatted.text, count: formatted.count, warnings: formatted.warnings });
      }
      const ext = format === 'txt' ? 'txt' : 'docx';
      const courseName = course.fields?.name || '课程';
      const scopeLabel = scope === 'homework' ? '（作业库）' : scope === 'exam' ? '（试卷库）' : '';
      const base = assignments.length === 1
        ? `${courseName}-${assignments[0].title}`
        : `${courseName}-超星题库${scopeLabel}`;
      const safe = `${base}-超星导入`.replace(/[\\/:*?"<>|]/g, '_').slice(0, 96);
      const staging = withBytes ? await fs.mkdtemp(path.join(os.tmpdir(), 'lw-chaoxing-')) : null;
      const dir = staging
        ? staging
        : targetDir
          ? path.resolve(String(targetDir))
          : path.join(this.dataRoot, 'exports', courseName.replace(/[\\/:*?"<>|]/g, '_'));
      await fs.mkdir(dir, { recursive: true });
      const target = path.join(dir, `${safe}.${ext}`);
      if (ext === 'txt') await writeFile(target, formatted.text, 'utf8');
      else await writeFile(target, chaoxingDocx(formatted.text));
      const result = await this.#exportResult(target, ext, withBytes, pick);
      if (!result.ok) return result;
      return ok({ ...result.data, count: formatted.count, warnings: formatted.warnings });
    } catch (error) {
      return mapError(error);
    }
  }

  async patchArtifactValues({ courseId, artifactId, values = {}, baseRevision } = {}) {
    try {
      return ok(
        await this.#withCourse(courseId, async (course) => {
          const artifact = course.artifacts.find((entry) => entry.id === artifactId);
          if (!artifact) throw Object.assign(new Error(`artifact not found: ${artifactId}`), { code: 'artifact-not-found' });
          const next = {
            ...course,
            artifacts: course.artifacts.map((entry) =>
              entry.id === artifactId
                ? { ...entry, values: { ...entry.values, ...values }, updatedAt: new Date().toISOString() }
                : entry,
            ),
          };
          return this.store.writeCourse(next, { expectedRevision: baseRevision });
        }),
      );
    } catch (error) {
      return mapError(error);
    }
  }

  async setStatus({ courseId, artifactId, status, baseRevision } = {}) {
    try {
      if (!['empty', 'draft', 'reviewed', 'exported'].includes(status)) {
        return fail('invalid-input', `unknown status: ${status}`);
      }
      return ok(
        await this.#withCourse(courseId, async (course) => {
          const next = {
            ...course,
            artifacts: course.artifacts.map((entry) =>
              entry.id === artifactId ? { ...entry, status, updatedAt: new Date().toISOString() } : entry,
            ),
          };
          return this.store.writeCourse(next, { expectedRevision: baseRevision });
        }),
      );
    } catch (error) {
      return mapError(error);
    }
  }

  async progress({ courseId } = {}) {
    try {
      return ok(
        await this.#withCourse(courseId, async (course, pack) => {
          let lessons = 0;
          let done = 0;
          walkNodes(course.nodes, (node) => {
            if ((node.children ?? []).length > 0) return;
            lessons += 1;
            const hasReviewed = course.artifacts.some(
              (artifact) => artifact.anchorNodeId === node.id && (artifact.status === 'reviewed' || artifact.status === 'exported'),
            );
            if (hasReviewed) done += 1;
          });
          return { lessons, done, ratio: lessons === 0 ? 0 : done / lessons, totalHours: courseHours(pack, course) };
        }),
      );
    } catch (error) {
      return mapError(error);
    }
  }

  /* ----------------------------- grade books ----------------------------- */

  /** Parse a .xls/.xlsx/.csv grade sheet and append it to course.gradeBooks. */
  async gradebookImport({ courseId, fileName, base64, title, className, mapping, maxScore = 100, knowledgeByQuestion = {}, baseRevision } = {}) {
    try {
      if (!courseId) return fail('invalid-input', '需要 courseId');
      if (typeof base64 !== 'string' || !base64.trim()) return fail('invalid-input', '需要成绩表文件');
      const buffer = Buffer.from(base64, 'base64');
      if (buffer.length === 0) return fail('invalid-input', '成绩表是空的');
      if (buffer.length > 20 * 1024 * 1024) return fail('too-large', '成绩表超过 20MB');
      const parsed = parseGradeTable(buffer, { fileName });
      const inferred = inferGradeMapping(parsed.headers, mapping);
      const stats = computeGradeStats(parsed.rows, inferred, { maxScore, knowledgeByQuestion });
      if (stats.count === 0) return fail('empty-grades', '没有识别到学生成绩行，请检查列映射');
      const cleanName = String(fileName ?? '成绩表').replace(/\.(xls|xlsx|csv|tsv|txt)$/i, '');
      return ok(
        await this.#withCourse(courseId, async (course) => {
          const security = await this.#readSecurityConfig();
          const key = security.encryptGradeRows ? await localPrivacyKey(this.dataRoot) : '';
          const record = storeGradeBook({
            id: `gb-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
            title: String(title ?? cleanName).trim() || cleanName,
            className: String(className ?? '').trim() || detectClassName(parsed, String(fileName ?? '')),
            fileName: String(fileName ?? ''),
            importedAt: new Date().toISOString(),
            headers: parsed.headers,
            mapping: inferred,
            rows: parsed.rows,
            stats,
          }, { encryptGradeRows: security.encryptGradeRows, statsOnly: security.statsOnly, key });
          const next = await this.store.writeCourse(
            { ...course, gradeBooks: [...(course.gradeBooks ?? []), record] },
            { expectedRevision: baseRevision },
          );
          return { id: record.id, title: record.title, className: record.className, stats, revision: next.revision };
        }),
      );
    } catch (error) {
      return mapError(error);
    }
  }

  /** List gradebooks with stats only (student rows stay in the course file). */
  async gradebookList({ courseId } = {}) {
    try {
      return ok(
        await this.#withCourse(courseId, async (course) => {
          const security = await this.#readSecurityConfig();
          const key = security.encryptGradeRows ? await localPrivacyKey(this.dataRoot) : '';
          return (course.gradeBooks ?? []).map((book) => {
            const open = openGradeBook(book, key);
            const item = {
              id: open.id,
              title: open.title,
              className: open.className,
              fileName: open.fileName,
              importedAt: open.importedAt,
              headers: open.headers,
              mapping: open.mapping,
              stats: open.stats,
            };
            return security.maskDisplay ? maskGradeBook(item) : item;
          });
        }),
      );
    } catch (error) {
      return mapError(error);
    }
  }

  /** Recompute a gradebook after the teacher corrects column mapping or full score. */
  async gradebookRecalc({ courseId, gradeBookId, mapping, maxScore, knowledgeByQuestion = {}, baseRevision } = {}) {
    try {
      return ok(
        await this.#withCourse(courseId, async (course) => {
          const books = course.gradeBooks ?? [];
          const index = books.findIndex((book) => book.id === gradeBookId);
          if (index < 0) throw Object.assign(new Error('找不到这份成绩表'), { code: 'not-found' });
          const security = await this.#readSecurityConfig();
          const key = security.encryptGradeRows ? await localPrivacyKey(this.dataRoot) : '';
          const book = openGradeBook(books[index], key);
          if (security.statsOnly || (book.rows ?? []).length === 0) {
            throw Object.assign(new Error('当前只保留成绩统计，未保存学生明细，无法重算；请重新导入成绩表'), { code: 'stats-only' });
          }
          const inferred = inferGradeMapping(book.headers, mapping);
          const stats = computeGradeStats(book.rows ?? [], inferred, {
            maxScore: maxScore ?? book.stats?.maxScore ?? 100,
            knowledgeByQuestion,
          });
          const updated = storeGradeBook({ ...book, mapping: inferred, stats }, {
            encryptGradeRows: security.encryptGradeRows,
            statsOnly: security.statsOnly,
            key,
          });
          const nextBooks = [...books];
          nextBooks[index] = updated;
          await this.store.writeCourse({ ...course, gradeBooks: nextBooks }, { expectedRevision: baseRevision });
          return { id: updated.id, stats: updated.stats };
        }),
      );
    } catch (error) {
      return mapError(error);
    }
  }

  async gradebookDelete({ courseId, gradeBookId, gradeBookIds, examTitle, baseRevision } = {}) {
    try {
      return ok(
        await this.#withCourse(courseId, async (course) => {
          const books = course.gradeBooks ?? [];
          const wanted = Array.isArray(gradeBookIds) ? new Set(gradeBookIds) : null;
          const nextBooks = books.filter((book) => {
            if (gradeBookId) return book.id !== gradeBookId;
            if (wanted && wanted.size > 0) return !wanted.has(book.id);
            if (examTitle) return book.title !== examTitle;
            return true;
          });
          if (nextBooks.length === books.length) return { removed: false, count: 0 };
          await this.store.writeCourse({ ...course, gradeBooks: nextBooks }, { expectedRevision: baseRevision });
          return { removed: true, count: books.length - nextBooks.length };
        }),
      );
    } catch (error) {
      return mapError(error);
    }
  }

  /**
   * Build a grade-derived school report as HTML or .docx.
   * kind='exam-analysis' | 'comprehensive-test' | 'teaching-summary' aggregate one exam across all selected classes;
   * kind='analysis' | 'summary' are kept for backward compatibility.
   */
  async gradebookReport({ courseId, gradeBookId, gradeBookIds, examTitle, kind = 'exam-analysis', format = 'html', title, className, remarks = {}, templateId } = {}) {
    try {
      const template = templateId ? await this.#readReportTemplate(templateId) : null;
      if (template && template.kind !== kind) {
        return fail('template-kind-mismatch', '所选模板与当前学校材料类型不一致，请重新选择');
      }
      return ok(
        await this.#withCourse(courseId, async (course) => {
          const books = course.gradeBooks ?? [];
          const courseName = course.fields?.name ?? '';
          const term = course.fields?.term ?? '';
          const security = await this.#readSecurityConfig();
          const teacher = security.privacyPreview && format === 'html' ? '（已脱敏）' : (course.fields?.teacher ?? '');
          let report;
          if (kind === 'summary') {
            const items = books.map((book) => ({ title: book.title, className: book.className, stats: book.stats }));
            const reportTitle = String(title ?? '课程教学总结').trim() || '课程教学总结';
            report = {
              title: reportTitle,
              fileName: `${courseName || '课程'}-${reportTitle}`,
              html: buildCourseSummaryHtml({ title: reportTitle, courseName, items }),
            };
          } else if (kind === 'exam-analysis' || kind === 'comprehensive-test' || kind === 'teaching-summary') {
            let selected = books;
            if (Array.isArray(gradeBookIds) && gradeBookIds.length > 0) {
              const wanted = new Set(gradeBookIds);
              selected = books.filter((book) => wanted.has(book.id));
            } else if (examTitle) {
              selected = books.filter((book) => book.title === examTitle);
            } else if (gradeBookId) {
              selected = books.filter((book) => book.id === gradeBookId);
            }
            if (selected.length === 0) throw Object.assign(new Error('还没有导入成绩表'), { code: 'not-found' });
            const items = selected.map((book) => ({ title: book.title, className: book.className, stats: book.stats }));
            const combined = combineGradeStats(items);
            const exam = String(examTitle ?? selected[0].title ?? '').trim();
            const reportTerm = inferReportTerm({ term, examTitle: exam, titles: items.map((item) => item.title) });
            const isExamAnalysis = kind === 'exam-analysis';
            const isTeachingSummary = kind === 'teaching-summary';
            const reportTitle = String(title ?? (isTeachingSummary
              ? '课程教学总结'
              : `${exam} ${isExamAnalysis ? '课程考核试卷分析表' : '课程综合测试试卷分析报告'}`)).trim();
            const summaryExam = [...new Set(selected.map((book) => book.title))].length === 1 ? exam : '';
            const effectiveTitle = template?.title || reportTitle;
            report = {
              title: effectiveTitle,
              fileName: `${courseName || '课程'}-${effectiveTitle}`,
              html: template
                ? renderReportHtml(template, buildReportContext({
                  courseName, term: reportTerm, teacher,
                  examTitle: isTeachingSummary ? summaryExam : exam,
                  items, combined, remarks,
                }))
                : isTeachingSummary
                  ? buildTeachingSummaryHtml({
                    title: reportTitle, courseName, term: reportTerm, teacher,
                    examTitle: summaryExam,
                    items, combined, remarks,
                  })
                  : isExamAnalysis
                    ? buildExamAnalysisHtml({ title: reportTitle, courseName, term: reportTerm, teacher, examTitle: exam, items, combined, remarks })
                    : buildComprehensiveTestHtml({ title: reportTitle, courseName, term: reportTerm, teacher, examTitle: exam, items, combined, remarks }),
            };
          } else {
            const book = books.find((item) => item.id === gradeBookId) ?? books[books.length - 1];
            if (!book) throw Object.assign(new Error('还没有导入成绩表'), { code: 'not-found' });
            const reportTitle = String(title ?? `${book.title} 试卷分析报告`).trim() || '试卷分析报告';
            report = {
              title: reportTitle,
              fileName: `${courseName || '课程'}-${reportTitle}`,
              html: buildAnalysisHtml({
                title: reportTitle,
                courseName,
                className: className ?? book.className,
                stats: book.stats,
                remarks,
              }),
            };
          }
          if (security.maskExport) {
            const maskOpts = {
              teacher: course.fields?.teacher ?? '',
              school: course.fields?.school ?? '',
              classes: books.map((book) => book.className).filter(Boolean),
            };
            report.html = maskReportHtml(report.html, maskOpts);
            report.title = maskReportHtml(report.title, maskOpts);
          }
          if (format === 'docx') {
            const body = report.html.replace(/^[\s\S]*?<body>/i, '').replace(/<\/body>[\s\S]*$/i, '');
            // School reports carry their own <h1> title; omit htmlToDocx's auto Title
            // paragraph so Word/PDF previews never show the title twice.
            const buffer = await htmlToDocx(body, report.title, { omitTitleParagraph: true, reportStyles: true });
            return { ...report, fileName: `${report.fileName}.docx`, base64: buffer.toString('base64') };
          }
          return report;
        }),
      );
    } catch (error) {
      return mapError(error);
    }
  }

  /**
   * Generate the five template conclusion items from imported grade statistics.
   * mode='ai' calls the DSH-configured model and falls back to local data analysis.
   */
  async gradebookConclusion({ courseId, examTitle, gradeBookIds, mode = 'ai' } = {}) {
    try {
      return ok(
        await this.#withCourse(courseId, async (course) => {
          const books = course.gradeBooks ?? [];
          let selected = books;
          if (Array.isArray(gradeBookIds) && gradeBookIds.length > 0) {
            const wanted = new Set(gradeBookIds);
            selected = books.filter((book) => wanted.has(book.id));
          } else if (examTitle) {
            selected = books.filter((book) => book.title === examTitle);
          }
          if (selected.length === 0) throw Object.assign(new Error('还没有导入成绩表'), { code: 'not-found' });
          const items = selected.map((book) => ({ title: book.title, className: book.className, stats: book.stats }));
          const combined = combineGradeStats(items);
          const args = {
            courseName: course.fields?.name ?? '',
            term: course.fields?.term ?? '',
            teacher: course.fields?.teacher ?? '',
            examTitle: String(examTitle ?? selected[0].title ?? ''),
            items,
            combined,
          };
          const local = buildComprehensiveConclusion(args);
          const security = await this.#readSecurityConfig();
          if (mode === 'local') return { conclusion: local, source: 'local' };
          if (!security.aiNetwork) {
            await this.logSecurityEvent({ action: 'ai-conclusion', target: args.examTitle || '成绩分析', result: 'blocked', detail: '安全设置已关闭 AI 网络分析' });
            return { conclusion: local, source: 'local', error: '安全设置已关闭 AI 网络分析，已使用本地成绩结论' };
          }
          const config = readDshModelConfig(this.modelConfig);
          if (!config.baseUrl || !config.apiKey || !config.model) {
            return { conclusion: local, source: 'local', error: '未读取到 DSH 模型配置，已使用本地成绩结论' };
          }
          const transport = isAllowedModelUrl(config.baseUrl, security.httpsOnly);
          if (!transport.ok) {
            await this.logSecurityEvent({ action: 'ai-conclusion', target: args.examTitle || '成绩分析', result: 'blocked', detail: transport.reason });
            return { conclusion: local, source: 'local', error: `${transport.reason}，已使用本地成绩结论` };
          }
          const promptArgs = security.maskAi
            ? maskAiArgs(args)
            : (security.omitTeacher ? { ...args, teacher: '' } : args);
          try {
            const conclusion = await requestAiConclusion(buildComprehensivePrompt(promptArgs), config);
            await this.logSecurityEvent({
              action: 'ai-conclusion',
              target: security.maskAi ? '成绩分析（已脱敏）' : (args.examTitle || '成绩分析'),
              result: 'sent',
              detail: `${config.model} · 仅班级与逐题统计，不含学生姓名/学号${security.maskAi ? '、教师与班级名称' : ''}`,
            });
            return { conclusion, source: 'ai' };
          } catch (error) {
            await this.logSecurityEvent({ action: 'ai-conclusion', target: args.examTitle || '成绩分析', result: 'failed', detail: String(error?.message ?? error).slice(0, 100) });
            return { conclusion: local, source: 'local', error: `AI 分析未成功（${error?.message ?? error}），已使用本地成绩结论` };
          }
        }),
      );
    } catch (error) {
      return mapError(error);
    }
  }
}
