import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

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
const INDEX_VERSION = 2;

async function atomicWrite(file, text) {  await fs.mkdir(path.dirname(file), { recursive: true });
  const tmp = `${file}.${process.pid}.${Date.now()}.tmp`;
  await fs.writeFile(tmp, text, 'utf8');
  await fs.rename(tmp, file);
}

function summaryOf(course) {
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
    updatedAt: course.updatedAt,
    revision: course.revision,
    units: (course.nodes ?? []).length,
    lessons,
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
    return path.join(this.dataRoot, 'courses', `${id}.json`);
  }

  async init() {
    await fs.mkdir(path.join(this.dataRoot, 'courses'), { recursive: true });
    await fs.mkdir(path.join(this.dataRoot, 'exports'), { recursive: true });
    await fs.mkdir(path.join(this.dataRoot, 'specs'), { recursive: true });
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
        courses.push(summaryOf(await this.readCourse(entry.name.slice(0, -5))));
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
    index.courses = [...index.courses.filter((entry) => entry.id !== next.id), summaryOf(next)];
    index.courses.sort(byPinnedThenUpdated);
    await atomicWrite(this.indexPath, `${JSON.stringify({ version: INDEX_VERSION, courses: index.courses }, null, 2)}\n`);
    return next;
  }

  async deleteCourse(id) {
    await fs.rm(this.courseFile(id), { force: true });
    const index = await this.#readIndex();
    index.courses = index.courses.filter((entry) => entry.id !== id);
    await atomicWrite(this.indexPath, `${JSON.stringify(index, null, 2)}\n`);
  }
}
