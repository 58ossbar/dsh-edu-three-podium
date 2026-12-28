import fs from 'node:fs/promises';
import { promises as fsPromises } from 'node:fs';

// Promise-based file writer bound explicitly from node:fs (no behaviour change).
const writeFile = fsPromises.writeFile;
import os from 'node:os';
import path from 'node:path';
import { isSafeId } from './sanitize.js';

export class StoreError extends Error {  constructor(code, message, extra = {}) {
    super(message);
    this.name = 'StoreError';
    this.code = code;
    Object.assign(this, extra);
  }
}

/** Where course data lives when the plugin config names nothing. */
export function defaultDataRoot() {
  return path.join(os.homedir(), 'Documents', '备课工作台');
}

/** Bumped when the summary shape changes, so the index rebuilds itself. */
const INDEX_VERSION = 3;

/** How long a deleted course stays recoverable. */
export const TRASH_DAYS = 30;

/** Number of files in a course's material folder (metadata file excluded). */
async function countCourseMedia(dataRoot, courseId) {
  if (!courseId) return 0;
  const dir = path.join(dataRoot, 'media', String(courseId));
  let entries = [];
  try {
    entries = await fs.readdir(dir, { withFileTypes: true });
  } catch {
    return 0;
  }
  let count = 0;
  for (const entry of entries) {
    if (entry.isFile() && entry.name !== '.library.json') count += 1;
  }
  return count;
}

export async function atomicWrite(file, text) {  await fs.mkdir(path.dirname(file), { recursive: true });
  const tmp = `${file}.${process.pid}.${Date.now()}.tmp`;
  await writeFile(tmp, text, 'utf8');
  await fs.rename(tmp, file);
}

function summaryOf(course, materials = 0) {
  let lessons = 0;
  const walk = (list) =>
    (list ?? []).forEach((node) => {
      const children = node.children ?? [];
      if (children.length === 0) lessons += 1;
      else walk(children);
    });
  walk(course.nodes);
  const artifacts = course.artifacts ?? [];
  return {
    id: course.id,
    name: course.fields?.name ?? '',
    packId: course.packId,
    term: course.fields?.term ?? '',
    teacher: course.fields?.teacher ?? '',
    school: course.fields?.school ?? '',
    department: course.fields?.department ?? '',
    level: course.fields?.level ?? '',
    credits: course.fields?.credits ?? '',
    pinned: course.pinned === true,
    origin: course.origin ?? null,
    updatedAt: course.updatedAt,
    revision: course.revision,
    units: (course.nodes ?? []).length,
    lessons,
    materials: materials ?? 0,
    artifacts: artifacts.length,
    finished: artifacts.filter((item) => item.status === 'reviewed' || item.status === 'exported').length,
  };
}

/** Pinned courses first, then most recently touched. */
function byPinnedThenUpdated(a, b) {
  const pin = (b.pinned ? 1 : 0) - (a.pinned ? 1 : 0);
  if (pin !== 0) return pin;
  return a.updatedAt < b.updatedAt ? 1 : -1;
}

export class Store {
  constructor({ dataRoot }) {
    this.dataRoot = dataRoot || defaultDataRoot();
  }

  get indexPath() {
    return path.join(this.dataRoot, 'index.json');
  }

  courseFile(id) {
    if (!isSafeId(id)) throw new StoreError('invalid-id', `invalid course id: ${id}`);
    return path.join(this.dataRoot, 'courses', `${id}.json`);
  }

  async init() {
    await fs.mkdir(path.join(this.dataRoot, 'courses'), { recursive: true });
    await fs.mkdir(path.join(this.dataRoot, 'exports'), { recursive: true });
    await fs.mkdir(path.join(this.dataRoot, 'specs'), { recursive: true });
    await fs.mkdir(path.join(this.dataRoot, 'trash'), { recursive: true });
    await this.purgeExpiredTrash();
    await this.#readIndex();
  }

  async #readIndex() {
    try {
      const parsed = JSON.parse(await fs.readFile(this.indexPath, 'utf8'));
      // Entries written by an older build lack the counts the gallery shows;
      // a version bump rebuilds them instead of displaying zeros.
      if (Array.isArray(parsed?.courses) && parsed.version === INDEX_VERSION) return parsed;
    } catch {
      // Missing or corrupt: rebuild from the course files below.
    }
    return this.#rebuildIndex();
  }

  async #rebuildIndex() {
    const dir = path.join(this.dataRoot, 'courses');
    const courses = [];
    let entries = [];
    try {
      entries = await fs.readdir(dir, { withFileTypes: true });
    } catch {
      entries = [];
    }
    for (const entry of entries) {
      if (!entry.isFile() || !entry.name.endsWith('.json')) continue;
      try {
        const course = await this.readCourse(entry.name.slice(0, -5));
        courses.push(summaryOf(course, await countCourseMedia(this.dataRoot, course.id)));
      } catch {
        // A corrupt course file must not hide the healthy ones.
      }
    }
    courses.sort(byPinnedThenUpdated);
    const index = { version: INDEX_VERSION, courses };
    await atomicWrite(this.indexPath, `${JSON.stringify(index, null, 2)}\n`);
    return index;
  }

  async listCourses() {
    return (await this.#readIndex()).courses;
  }

  async readCourse(id) {
    const file = this.courseFile(id);
    let raw;
    try {
      raw = await fs.readFile(file, 'utf8');
    } catch (error) {
      if (error.code === 'ENOENT') throw new StoreError('course-not-found', `no course ${id}`, { path: file });
      throw new StoreError('course-unreadable', error.message, { path: file });
    }
    let parsed;
    try {
      parsed = JSON.parse(raw);
    } catch (error) {
      throw new StoreError('course-corrupt', `${file} is not valid JSON: ${error.message}`, { path: file });
    }
    if (!parsed || typeof parsed !== 'object' || !parsed.id || !Array.isArray(parsed.nodes)) {
      throw new StoreError('course-corrupt', `${file} is missing id or nodes`, { path: file });
    }
    return parsed;
  }

  async writeCourse(course, { expectedRevision } = {}) {
    if (!course?.id) throw new StoreError('invalid-course', 'a course needs an id');
    let current = null;
    try {
      current = await this.readCourse(course.id);
    } catch (error) {
      if (error.code !== 'course-not-found') throw error;
    }
    const currentRevision = current ? current.revision : 0;
    if (typeof expectedRevision === 'number' && expectedRevision !== currentRevision) {
      throw new StoreError('revision-conflict', `${course.id} is at revision ${currentRevision}`, { current });
    }
    const next = {
      ...course,
      revision: currentRevision + 1,
      updatedAt: new Date().toISOString(),
    };
    await atomicWrite(this.courseFile(course.id), `${JSON.stringify(next, null, 2)}\n`);
    const index = await this.#readIndex();
    index.courses = [
      ...index.courses.filter((entry) => entry.id !== next.id),
      summaryOf(next, await countCourseMedia(this.dataRoot, next.id)),
    ];
    index.courses.sort(byPinnedThenUpdated);
    await atomicWrite(this.indexPath, `${JSON.stringify({ version: INDEX_VERSION, courses: index.courses }, null, 2)}\n`);
    return next;
  }

  /**
   * Rebuild one course's gallery summary after its media folder changes.
   * Media lives beside the course JSON, so uploads/deletes do not otherwise
   * bump the course revision or the index entry.
   */
  async refreshSummary(courseId, { touch = false } = {}) {
    let course;
    try {
      course = await this.readCourse(courseId);
    } catch {
      return null;
    }
    const index = await this.#readIndex();
    const summary = summaryOf(course, await countCourseMedia(this.dataRoot, course.id));
    if (touch) summary.updatedAt = new Date().toISOString();
    index.courses = [...index.courses.filter((entry) => entry.id !== summary.id), summary];
    index.courses.sort(byPinnedThenUpdated);
    await atomicWrite(this.indexPath, `${JSON.stringify({ version: INDEX_VERSION, courses: index.courses }, null, 2)}\n`);
    return summary;
  }

  async deleteCourse(id) {
    await fs.rm(this.courseFile(id), { force: true });
    const index = await this.#readIndex();
    index.courses = index.courses.filter((entry) => entry.id !== id);
    await atomicWrite(this.indexPath, `${JSON.stringify(index, null, 2)}\n`);
  }

  /* ------------------------------ trash ------------------------------ */

  trashFile(id) {
    if (!isSafeId(id)) throw new StoreError('invalid-id', `invalid course id: ${id}`);
    return path.join(this.dataRoot, 'trash', `${id}.json`);
  }

  /** Move a course out of the list but keep its bytes for TRASH_DAYS days. */
  async trashCourse(id, { now = new Date() } = {}) {
    const course = await this.readCourse(id);
    await fs.mkdir(path.join(this.dataRoot, 'trash'), { recursive: true });
    const record = {
      id,
      name: course.fields?.name ?? id,
      term: course.fields?.term ?? '',
      deletedAt: now.toISOString(),
      expiresAt: new Date(now.getTime() + TRASH_DAYS * 24 * 3600 * 1000).toISOString(),
      course,
    };
    await atomicWrite(this.trashFile(id), `${JSON.stringify(record, null, 2)}\n`);
    await this.deleteCourse(id);
    return record;
  }

  async listTrash({ now = new Date() } = {}) {
    const dir = path.join(this.dataRoot, 'trash');
    let entries = [];
    try {
      entries = await fs.readdir(dir, { withFileTypes: true });
    } catch {
      return [];
    }
    const records = [];
    for (const entry of entries) {
      if (!entry.isFile() || !entry.name.endsWith('.json')) continue;
      try {
        const record = JSON.parse(await fs.readFile(path.join(dir, entry.name), 'utf8'));
        const expiresAt = record.expiresAt ?? record.deletedAt;
        const remaining = Math.ceil((new Date(expiresAt).getTime() - now.getTime()) / (24 * 3600 * 1000));
        records.push({
          id: record.id,
          name: record.name,
          term: record.term,
          deletedAt: record.deletedAt,
          expiresAt,
          daysLeft: Math.max(0, remaining),
          units: (record.course?.nodes ?? []).length,
        });
      } catch {
        // A corrupt trash file must not break the list.
      }
    }
    records.sort((a, b) => (a.deletedAt < b.deletedAt ? 1 : -1));
    return records;
  }

  /** Remove expired trash forever; called on init so the bin empties itself. */
  async purgeExpiredTrash({ now = new Date() } = {}) {
    const dir = path.join(this.dataRoot, 'trash');
    let entries = [];
    try {
      entries = await fs.readdir(dir);
    } catch {
      return [];
    }
    const removed = [];
    for (const name of entries) {
      if (!name.endsWith('.json')) continue;
      const file = path.join(dir, name);
      try {
        const record = JSON.parse(await fs.readFile(file, 'utf8'));
        const expiresAt = new Date(record.expiresAt ?? record.deletedAt).getTime();
        if (Number.isFinite(expiresAt) && expiresAt <= now.getTime()) {
          await fs.rm(file, { force: true });
          removed.push(record.id ?? name);
        }
      } catch {
        // Unparseable files are left alone rather than deleted blindly.
      }
    }
    return removed;
  }

  async restoreCourse(id) {
    const file = this.trashFile(id);
    let record;
    try {
      record = JSON.parse(await fs.readFile(file, 'utf8'));
    } catch {
      throw new StoreError('trash-not-found', `nothing in the trash for ${id}`, { path: file });
    }
    const { course } = record;
    if (!course?.id) throw new StoreError('trash-corrupt', `${file} has no course`, { path: file });
    await atomicWrite(this.courseFile(course.id), `${JSON.stringify(course, null, 2)}\n`);
    await fs.rm(file, { force: true });
    await this.#rebuildIndex();
    return course;
  }

  async purgeCourse(id) {
    await fs.rm(this.trashFile(id), { force: true });
    return { removed: true };
  }

  /* ------------------------------ versions ------------------------------ */

  versionsDir(courseId) {
    if (!isSafeId(courseId)) throw new StoreError('invalid-id', `invalid course id: ${courseId}`);
    return path.join(this.dataRoot, 'versions', courseId);
  }

  /** Save one immutable snapshot of a course, outside the course file itself. */
  async saveVersion(course, { kind = 'manual', label = '' } = {}) {
    const dir = this.versionsDir(course.id);
    await fs.mkdir(dir, { recursive: true });
    const savedAt = new Date().toISOString();
    const id = `v-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
    const record = {
      id,
      courseId: course.id,
      kind,
      label,
      savedAt,
      revision: course.revision,
      course,
    };
    const file = path.join(dir, `${savedAt.replace(/[:.]/g, '-')}-${kind}-${id}.json`);
    await atomicWrite(file, `${JSON.stringify(record, null, 2)}\n`);
    return record;
  }

  async listVersions(courseId) {
    const dir = this.versionsDir(courseId);
    let names = [];
    try {
      names = await fs.readdir(dir);
    } catch {
      return [];
    }
    const out = [];
    for (const name of names) {
      if (!name.endsWith('.json')) continue;
      const file = path.join(dir, name);
      try {
        const raw = JSON.parse(await fs.readFile(file, 'utf8'));
        out.push({
          id: raw.id,
          kind: raw.kind,
          label: raw.label ?? '',
          savedAt: raw.savedAt,
          revision: raw.revision,
          units: (raw.course?.nodes ?? []).length,
          bytes: (await fs.stat(file)).size,
          file,
        });
      } catch {
        // A corrupt snapshot must not break the list.
      }
    }
    out.sort((a, b) => (a.savedAt < b.savedAt ? 1 : -1));
    return out;
  }

  async readVersion(courseId, versionId) {
    const list = await this.listVersions(courseId);
    const hit = list.find((item) => item.id === versionId);
    if (!hit) throw new StoreError('version-not-found', `no version ${versionId}`, { courseId });
    const raw = JSON.parse(await fs.readFile(hit.file, 'utf8'));
    return { ...hit, courseId: raw.courseId ?? hit.courseId ?? courseId, course: raw.course };
  }

  async deleteVersion(courseId, versionId) {
    const list = await this.listVersions(courseId);
    const hit = list.find((item) => item.id === versionId);
    if (!hit) return { removed: false };
    await fs.rm(hit.file, { force: true });
    return { removed: true };
  }

  /**
   * Keep the newest `keep` snapshots and everything inside `days`, plus a hard
   * cap so a burst of manual snapshots cannot grow without bound.
   */
  async pruneVersions(courseId, { keep = 30, days = 90, hardCap = 200, now = new Date() } = {}) {
    const list = await this.listVersions(courseId);
    const cutoff = now.getTime() - days * 24 * 3600 * 1000;
    const removed = [];
    for (let index = 0; index < list.length; index += 1) {
      const item = list[index];
      const tooMany = index >= keep;
      const expired = new Date(item.savedAt).getTime() < cutoff;
      const overCap = index >= hardCap;
      if (tooMany && (expired || overCap)) {
        await fs.rm(item.file, { force: true });
        removed.push(item.id);
      }
    }
    return removed;
  }
}
