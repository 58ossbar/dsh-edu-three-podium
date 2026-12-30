import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Store } from '../lib/store.js';
import { LessonService } from '../lib/service.js';
import { runLessonAction } from '../lib/actions.js';
import {
  mindmapLayout, mindmapSvg, mindmapMarkdown, mindmapClassBadges, mindmapNodeCount,
  mindmapFitView, mindmapFocusView,
} from '../lib/mindmap.js';

const bundleDir = fileURLToPath(new URL('..', import.meta.url));

async function freshService() {
  const dataRoot = await fs.mkdtemp(path.join(os.tmpdir(), 'lw-mm-'));
  const store = new Store({ dataRoot });
  const service = new LessonService({ store, bundleDir, dataRoot });
  await service.init();
  return { service, dataRoot };
}

async function seedCourse(service) {
  const { data: course } = await service.createCourse({
    packId: 'undergrad-lecture',
    fields: { name: 'C语言程序设计', term: '2026-2027-1' },
  });
  const added = await service.addNode({
    courseId: course.id, parentId: null, title: '第1章 <A> & "B"', baseRevision: course.revision,
  });
  assert.equal(added.ok, true);
  const chapter = added.data.nodes[0];
  const withSection = await service.addNode({
    courseId: course.id, parentId: chapter.id, title: '1.1 常量与变量', hours: 4, baseRevision: added.data.revision,
  });
  assert.equal(withSection.ok, true);
  return { data: withSection.data, chapterId: chapter.id, sectionId: withSection.data.nodes[0].children[0].id };
}

const sampleNodes = [
  {
    id: 'c1', title: '第1章 概述', levelKey: 'chapter', hours: 0, keyPoint: true,
    resources: [{ id: 'r1' }],
    children: [
      { id: 's1', title: '1.1  introductory', levelKey: 'section', hours: 4, children: [] },
      { id: 's2', title: '1.2 进阶', levelKey: 'section', hours: 2, children: [] },
    ],
  },
];

test('mindmapLayout derives coordinates, ordinals and badges from the course tree', () => {
  const layout = mindmapLayout({
    nodes: sampleNodes,
    rootTitle: '数据结构',
    classColors: { s1: ['#2f6feb', '#16a34a'] },
    completed: ['s2'],
  });
  assert.equal(layout.count, 4);
  assert.equal(layout.flat.length, 4);
  assert.equal(layout.edges.length, 3);
  assert.equal(layout.root.title, '数据结构');
  assert.equal(layout.root.id, '__course__');
  const section = layout.flat.find((item) => item.id === 's1');
  assert.equal(section.number, '1.1');
  assert.equal(section.hours, 4);
  assert.deepEqual(section.classColors, ['#2f6feb', '#16a34a']);
  const done = layout.flat.find((item) => item.id === 's2');
  assert.equal(done.completed, true);
  for (const edge of layout.edges) assert.match(edge.d, /^M \d+(\.\d+)? \d+(\.\d+)? C /);
  assert.ok(layout.width > 0 && layout.height > 0);
});

test('mindmapLayout supports focus and collapse without mutating input', () => {
  const before = JSON.stringify(sampleNodes);
  const focused = mindmapLayout({ nodes: sampleNodes, nodeId: 'c1' });
  assert.equal(focused.root.id, 'c1');
  assert.equal(focused.root.title, '第1章 概述');
  assert.equal(focused.count, 3);
  assert.equal(focused.flat[0].depth, 0);
  assert.equal(JSON.stringify(sampleNodes), before);
  const collapsed = mindmapLayout({ nodes: sampleNodes, collapsed: { c1: true } });
  assert.equal(collapsed.count, 2);
  const c1 = collapsed.flat.find((item) => item.id === 'c1');
  assert.equal(c1.collapsed, true);
  assert.equal(c1.hasChildren, true);
  assert.equal(c1.children.length, 0);
});

test('mindmapFitView and mindmapFocusView compute readable viewports', () => {
  const layout = mindmapLayout({ nodes: sampleNodes, rootTitle: '数据结构' });
  const fit = mindmapFitView(layout, 800, 600);
  assert.ok(fit.zoom > 0.35 && fit.zoom <= 1.4);
  assert.ok(fit.pan.x >= 16 && fit.pan.y >= 16);
  assert.ok(fit.zoom * layout.width <= 800);
  const focus = mindmapFocusView(layout, 's2', 800, 600);
  assert.equal(focus.zoom, 1);
  assert.ok(focus.scroll.left > 0);
  assert.ok(focus.scroll.top >= 0);
  const target = layout.flat.find((item) => item.id === 's2');
  assert.equal(focus.scroll.left, Math.round((target.x + target.w / 2) - 400));
  assert.equal(mindmapFocusView(layout, 'missing', 800, 600).zoom, fit.zoom);
});

test('mindmapSvg escapes titles and exposes selection / toggle hooks', () => {
  const special = [{ ...sampleNodes[0], title: '<A> & "B"', children: [] }];
  const layout = mindmapLayout({ nodes: special, rootTitle: '数据结构' });
  const svg = mindmapSvg(layout, { selectedId: 'c1', query: 'A' });
  assert.match(svg, /<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg"/);
  assert.match(svg, /data-mm-id="c1"/);
  assert.match(svg, /data-mm-toggle="__course__"/);
  assert.match(svg, /&lt;A&gt; &amp; &quot;B&quot;/);
  assert.doesNotMatch(svg, /<script/i);
  assert.ok(svg.includes('stroke-width="2.2"'));
});

test('mindmapMarkdown outputs an indented outline and helpers summarize class progress', () => {
  const layout = mindmapLayout({ nodes: sampleNodes, rootTitle: '数据结构' });
  const md = mindmapMarkdown(layout);
  assert.match(md, /^# 数据结构\n/);
  assert.match(md, /- 1 第1章 概述　★重点　1 份资料\n/);
  assert.match(md, /  - 1\.1 1\.1  introductory　4 学时/);
  assert.equal(mindmapNodeCount(sampleNodes), 3);
  const badges = mindmapClassBadges([
    { color: '#2f6feb', progress: { currentNodeId: 's1', completedIds: ['s1', 's2'] } },
    { color: '#16a34a', progress: { currentNodeId: 's1', completedIds: ['s1'] } },
  ]);
  assert.deepEqual(badges.classColors.s1, ['#2f6feb', '#16a34a']);
  assert.deepEqual([...badges.completed].sort(), ['s1', 's2']);
});

test('mindmapExport writes svg and md, saves into the 思维导图 library folder, and dispatches', async () => {
  const { service, dataRoot } = await freshService();
  const { data: course, chapterId } = await seedCourse(service);
  const svg = await service.mindmapExport({ courseId: course.id, format: 'svg', saveToLibrary: true });
  assert.equal(svg.ok, true);
  assert.equal(svg.data.format, 'svg');
  assert.equal(svg.data.nodes, 3);
  assert.equal(svg.data.fileName, 'C语言程序设计-思维导图.svg');
  assert.match(await fs.readFile(svg.data.path, 'utf8'), /<svg /);
  assert.ok(svg.data.libraryPath);
  const meta = JSON.parse(await fs.readFile(path.join(dataRoot, 'media', course.id, '.library.json'), 'utf8'));
  const mindFolder = meta.folders.find((folder) => folder.name === '思维导图');
  assert.ok(mindFolder);
  assert.equal(meta.files[path.basename(svg.data.libraryPath)]?.folderId, mindFolder.id);

  const md = await service.mindmapExport({ courseId: course.id, format: 'md', scope: 'node', nodeId: chapterId });
  assert.equal(md.ok, true);
  assert.match(await fs.readFile(md.data.path, 'utf8'), /^# 1 第1章 /);

  const dispatched = await runLessonAction(service, 'mindmapexport', { courseId: course.id, format: 'svg' });
  assert.equal(dispatched.ok, true);
  const blocked = await runLessonAction(service, 'mindmapexport', { courseId: course.id }, { allowSecurityWrite: false });
  assert.equal(blocked.ok, false);
  assert.equal(blocked.code, 'security-write-blocked');
});

test('mindmapExport honours targetDir, collapse and validation', async () => {
  const { service, dataRoot } = await freshService();
  const { data: course } = await seedCourse(service);
  const outDir = path.join(dataRoot, 'custom-out');
  const result = await service.mindmapExport({
    courseId: course.id, format: 'svg', targetDir: outDir, collapsed: { [course.nodes[0].id]: true },
  });
  assert.equal(result.ok, true);
  assert.equal(result.data.path, path.join(outDir, result.data.fileName));
  assert.equal(result.data.nodes, 2);
  assert.equal((await service.mindmapExport({ courseId: course.id, format: 'xls' })).code, 'unsupported');
  assert.equal((await service.mindmapExport({ courseId: '../../evil', format: 'svg' })).code, 'invalid-input');
  assert.equal((await service.mindmapExport({ courseId: course.id, format: 'svg', scope: 'node', nodeId: 'missing' })).code, 'node-not-found');
});

test('mindmapExport generates PDF and PNG when a headless browser is available', async () => {
  const { service } = await freshService();
  const { data: course } = await seedCourse(service);
  const pdf = await service.mindmapExport({ courseId: course.id, format: 'pdf' });
  if (pdf.ok) {
    assert.equal(pdf.data.fileName, 'C语言程序设计-思维导图.pdf');
    assert.equal(Buffer.from(pdf.data.base64, 'base64').subarray(0, 4).toString('ascii'), '%PDF');
  } else {
    assert.equal(pdf.code, 'unsupported-platform');
  }
  const png = await service.mindmapExport({ courseId: course.id, format: 'png' });
  if (png.ok) {
    assert.equal(png.data.fileName, 'C语言程序设计-思维导图.png');
    assert.equal(Buffer.from(png.data.base64, 'base64').subarray(1, 4).toString('ascii'), 'PNG');
  } else {
    assert.ok(['unsupported-platform', 'png-failed'].includes(png.code));
  }
});
