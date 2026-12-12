/**
 * Put the chapter prose into the e-book body of the matching task.
 *
 *   python scripts/md-to-json.py "<md dir>" .tmp/chapters.json
 *   node scripts/seed-book.mjs
 *
 * The markdown files in the course library are GBK-encoded, so they are
 * converted to UTF-8 once by md-to-json.py; reading them directly is what
 * produced mojibake. Never read the .md files from this script.
 *
 * The chapter → project mapping is approximate (10 chapters, 9 projects); it
 * is a starting point the teacher rearranges, not an authority.
 */
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Store } from '../lib/store.js';
import { LessonService } from '../lib/service.js';

const bundleDir = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const dataRoot = path.join(os.homedir(), 'Documents', '备课工作台');
const chaptersFile = path.join(bundleDir, '.tmp', 'chapters.json');

const service = new LessonService({ store: new Store({ dataRoot }), bundleDir, dataRoot });
await service.init();

/** chapter number → project index (0-based) it feeds. */
const MAP = { 1: 0, 2: 1, 3: 2, 4: 3, 5: 4, 6: 5, 7: 5, 8: 6, 9: 7, 10: 8 };

const chapters = JSON.parse(await fs.readFile(chaptersFile, 'utf8'));

const list = await service.listCourses();
const target = list.data.find((entry) => entry.name === 'C语言程序设计');
if (!target) throw new Error('course not found: run scripts/import-course.mjs first');

let course = (await service.getCourse({ courseId: target.id })).data.course;

// Idempotent: clear whatever a previous run wrote before seeding again.
const withContent = [];
const collect = (nodes) =>
  (nodes ?? []).forEach((node) => {
    if ((node.content ?? '').length > 0 || (node.contentHtml ?? '').length > 0) withContent.push(node.id);
    collect(node.children);
  });
collect(course.nodes);
for (const nodeId of withContent) {
  const cleared = await service.updateNode({
    courseId: course.id,
    nodeId,
    patch: { content: '', contentHtml: '' },
    baseRevision: course.revision,
  });
  if (cleared.ok) course = cleared.data;
}
console.log(`cleared ${withContent.length} bodies`);

const written = [];
for (const key of Object.keys(chapters).sort((a, b) => Number(a) - Number(b))) {
  const chapter = chapters[key];
  const project = course.nodes[MAP[Number(key)]];
  if (!project) continue;
  const task = (project.children ?? [])[0];
  if (!task) continue;
  const result = await service.updateNode({
    courseId: course.id,
    nodeId: task.id,
    patch: { content: chapter.text, contentHtml: '' },
    baseRevision: course.revision,
  });
  if (!result.ok) {
    console.log(`skip chapter ${key}: ${result.code} ${result.message}`);
    continue;
  }
  course = result.data;
  written.push(`${key}→${project.title}/${task.title}`);
}

const characters = (course.nodes ?? [])
  .flatMap((project) => [project, ...(project.children ?? [])])
  .reduce((sum, node) => sum + (node.content?.length ?? 0), 0);

console.log(`chapters written: ${written.length}`);
console.log(written.join('\n'));
console.log(`e-book characters: ${characters}`);
