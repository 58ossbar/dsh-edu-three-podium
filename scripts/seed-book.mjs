/**
 * Put the chapter markdown from the course library into the e-book body of the
 * matching task, so the course reads as a book instead of an empty skeleton.
 *
 *   node scripts/seed-book.mjs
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
const libraryDir = 'G:\\教学课件库\\C语言程序设计\\md\\DevC++学习教程';

const service = new LessonService({ store: new Store({ dataRoot }), bundleDir, dataRoot });
await service.init();

/** chapter number → project index (0-based) it feeds. */
const MAP = { 1: 0, 2: 1, 3: 2, 4: 3, 5: 4, 6: 5, 7: 5, 8: 6, 9: 7, 10: 8 };

const files = await fs.readdir(libraryDir);
const chapters = files
  .map((name) => {
    const match = /^第(\d+)章\s*(.+)\.md$/.exec(name);
    if (!match) return null;
    if (match[2].includes('答案')) return null; // answer keys are not book prose
    return { number: Number(match[1]), title: match[2], file: path.join(libraryDir, name) };
  })
  .filter(Boolean)
  .sort((a, b) => a.number - b.number);

const list = await service.listCourses();
const target = list.data.find((entry) => entry.name === 'C语言程序设计');
if (!target) throw new Error('course not found: run scripts/import-course.mjs first');

let course = (await service.getCourse({ courseId: target.id })).data.course;
const titles = [];

// Idempotent: clear whatever the previous run wrote before seeding again.
const withContent = [];
const collect = (list) =>
  (list ?? []).forEach((node) => {
    if ((node.content ?? '').length > 0) withContent.push(node.id);
    collect(node.children);
  });
collect(course.nodes);
for (const nodeId of withContent) {
  const cleared = await service.updateNode({
    courseId: course.id,
    nodeId,
    patch: { content: '' },
    baseRevision: course.revision,
  });
  if (cleared.ok) course = cleared.data;
}
console.log(`cleared ${withContent.length} bodies`);

for (const chapter of chapters) {
  const raw = await fs.readFile(chapter.file, 'utf8');
  const body = raw
    .replace(/^---[\s\S]*?---\s*/, '')
    .replace(/\r\n/g, '\n')
    .split('\n')
    .filter((line) => !/^!\[.*\]\(.*\)$/.test(line.trim()))
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
    .slice(0, 6000);

  const projectIndex = MAP[chapter.number];
  const project = course.nodes[projectIndex];
  if (!project) continue;
  const task = (project.children ?? [])[0];
  if (!task) continue;

  const merged = body;
  const result = await service.updateNode({
    courseId: course.id,
    nodeId: task.id,
    patch: { content: merged },
    baseRevision: course.revision,
  });
  if (!result.ok) {
    console.log(`skip chapter ${chapter.number}: ${result.code} ${result.message}`);
    continue;
  }
  course = result.data;
  titles.push(`${chapter.number}→${project.title}/${task.title}`);
}

const words = (course.nodes ?? [])
  .flatMap((project) => [project, ...(project.children ?? [])])
  .reduce((sum, node) => sum + (node.content?.length ?? 0), 0);

console.log(`chapters written: ${chapters.length}`);
console.log(titles.join('\n'));
console.log(`e-book characters: ${words}`);
