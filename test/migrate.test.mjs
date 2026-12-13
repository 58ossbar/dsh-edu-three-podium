import { test } from 'node:test';
import assert from 'node:assert/strict';
import { migrateCourse } from '../lib/migrate.js';

const pack = {
  id: 'p',
  levels: [
    { key: 'chapter', name: '章', hours: false },
    { key: 'section', name: '节', hours: true },
  ],
  artifacts: [],
};

const legacyCourse = () => ({
  id: 'c1',
  revision: 3,
  nodes: [
    {
      id: 'ch1',
      levelKey: 'chapter',
      title: '第1章',
      order: 1,
      children: [
        {
          id: 'sec1',
          levelKey: 'section',
          title: '1.1 引入',
          order: 1,
          hours: 2,
          contentHtml: '<p>节的正文</p>',
          children: [
            { id: 'sec1:lesson:1', levelKey: 'lesson', title: '第1课时', order: 1, children: [], contentHtml: '<p>课时一</p>' },
            { id: 'sec1:lesson:2', levelKey: 'lesson', title: '第2课时', order: 2, children: [], media: [{ kind: 'image', path: 'a.png' }] },
          ],
        },
      ],
    },
  ],
  artifacts: [
    { id: 'a1', kind: 'lessonplan', anchorNodeId: 'sec1:lesson:1', values: {} },
    { id: 'a2', kind: 'case', anchorNodeId: 'sec1', values: {} },
  ],
  homework: [{ id: 'h1', libraryId: 'as1', nodeId: 'sec1:lesson:2' }],
});

test('migrateCourse drops lesson nodes and keeps their work on the parent', () => {
  const result = migrateCourse(legacyCourse(), pack);
  assert.equal(result.changed, true);
  assert.equal(result.removed, 2);

  const chapter = result.course.nodes[0];
  assert.equal(chapter.children.length, 1);
  const section = chapter.children[0];
  assert.equal(section.levelKey, 'section');
  assert.equal(section.children.length, 0, 'no lesson nodes survive');
  assert.ok(section.contentHtml.includes('节的正文'));
  assert.ok(section.contentHtml.includes('课时一'), 'lesson prose joins the parent');
  assert.equal(section.media.length, 1, 'lesson media joins the parent');

  assert.equal(result.course.artifacts.find((a) => a.id === 'a1').anchorNodeId, 'sec1');
  assert.equal(result.course.artifacts.find((a) => a.id === 'a2').anchorNodeId, 'sec1');
  assert.equal(result.course.homework[0].nodeId, 'sec1');
});

test('migrateCourse is a no-op on an already migrated course', () => {
  const once = migrateCourse(legacyCourse(), pack).course;
  const twice = migrateCourse(once, pack);
  assert.equal(twice.changed, false);
  assert.equal(twice.course, once);
});
