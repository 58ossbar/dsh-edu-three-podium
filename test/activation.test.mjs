import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { apply } from '../index.js';

function fakeContext() {
  const registered = {};
  const ctx = {
    effect(run, _label) {
      return run();
    },
    commands: {
      register(definition) {
        registered.command = definition;
        return () => {};
      },
    },
    tools: {
      register(definition) {
        registered.tool = definition;
        return () => {};
      },
    },
    logger: { error: () => {} },
  };
  return { ctx, registered };
}

async function activate() {
  const workspaceDir = await fs.mkdtemp(path.join(os.tmpdir(), 'lw-activate-'));
  const { ctx, registered } = fakeContext();
  const dispose = apply(ctx, { workspaceDir });
  return { registered, workspaceDir, dispose };
}

test('apply registers both the command and the tool', async () => {
  const { registered } = await activate();
  assert.equal(registered.command.name, 'lesson');
  assert.equal(typeof registered.command.handler, 'function');
  assert.equal(registered.tool.name, 'lesson_workbench');
  assert.equal(typeof registered.tool.execute, 'function');
});

test('the registered command drives a course end to end', async () => {
  const { registered } = await activate();
  const run = (line) => registered.command.handler({ rawInput: line });

  const created = JSON.parse((await run('create {"packId":"undergrad-lecture","fields":{"name":"C语言程序设计","term":"2026-2027-1"}}')).text);
  assert.equal(created.ok, true);
  const courseId = created.data.id;
  assert.equal(created.data.revision, 1);

  const listed = JSON.parse((await run('list {}')).text);
  assert.deepEqual(listed.data.map((course) => course.id), [courseId]);

  const chapter = JSON.parse(
    (await run(`node {"op":"add","courseId":"${courseId}","parentId":null,"title":"第1章 概述","baseRevision":${created.data.revision}}`)).text,
  );
  assert.equal(chapter.ok, true);
  assert.equal(chapter.data.nodes.length, 1);

  const section = JSON.parse(
    (await run(`node {"op":"add","courseId":"${courseId}","parentId":"${chapter.data.nodes[0].id}","title":"1.1 程序与算法","hours":2,"baseRevision":${chapter.data.revision}}`)).text,
  );
  assert.equal(section.ok, true);
  const units = section.data.nodes[0].children[0].children;
  assert.equal(units.length, 0, 'a section has no lesson nodes any more');
  assert.equal(section.data.nodes[0].children[0].hours, 2);

  const artifact = JSON.parse(
    (await run(`artifact {"op":"upsert","courseId":"${courseId}","kind":"lessonplan","anchorNodeId":"${section.data.nodes[0].children[0].id}","baseRevision":${section.data.revision}}`)).text,
  );
  assert.equal(artifact.ok, true);
  assert.equal(artifact.data.artifacts.length, 1);

  const patched = JSON.parse(
    (await run(`patch {"courseId":"${courseId}","artifactId":"${artifact.data.artifacts[0].id}","values":{"focus.value":{"kind":"text","value":"指针与地址的关系"}},"baseRevision":${artifact.data.revision}}`)).text,
  );
  assert.equal(patched.ok, true);
  assert.equal(patched.data.artifacts[0].values['focus.value'].value, '指针与地址的关系');

  const stale = JSON.parse(
    (await run(`node {"op":"add","courseId":"${courseId}","parentId":null,"title":"第2章","baseRevision":1}`)).text,
  );
  assert.equal(stale.ok, false);
  assert.equal(stale.code, 'revision-conflict');
});

test('the tool reads back what the command wrote', async () => {
  const { registered } = await activate();
  await registered.command.handler({
    rawInput: 'create {"packId":"practical-training","fields":{"name":"电子工艺实训","term":"2026-1"}}',
  });
  const listed = await registered.tool.execute({ action: 'list', payload: {} });
  assert.equal(listed.ok, true);
  assert.equal(listed.data.length, 1);
  assert.equal(listed.data[0].name, '电子工艺实训');
});
