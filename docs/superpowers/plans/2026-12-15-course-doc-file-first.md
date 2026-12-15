# Course Document File-First Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 老师可以把学校自己的 Word/PPT 文件（上传或从资料库选）直接关联到「课程文档」的四个文档位，卡片进度按「4 个位：有文件=1，否则已填段/总段」算。

**Architecture:** 新增 `artifact.file = {path,name,size,attachedAt}`（可选）；service 新增 `setArtifactFile`（经 `artifactfile` action 暴露）；`listCourses` 改成返回 `docProgress`（含文件存在性检查）；`assetDelete` 与课程包导入/采用的路径重指向覆盖 `artifact.file`；client 的 Overview 四张文档卡加上传/资料库选择/取消关联，Gallery 用 `docProgress`。

**Tech Stack:** Node ESM（lib/service.js + lib/actions.js + lib/tool.js）、单文件 React(h) client（src/client.js，构建到 dist/client.js）、node:test。

**Spec:** `docs/superpowers/specs/2026-12-15-course-doc-file-first-design.md`

## Global Constraints

- 无新依赖；所有写课程都走 `store.writeCourse`（原子写 + `expectedRevision`）。
- 测试用：`node --test --test-isolation=none "test/*.test.mjs"`。
- 改 client 后必跑：`node --check src/client.js`、`node scripts/check-components.mjs`、`node scripts/check-scope.mjs`、`node scripts/build.mjs`（dist/client.js 一起提交）。
- 改 `src/client.js` 用唯一锚点小步替换，别大段替换。
- 同一提交更新文档；本功能是用户可见功能 → 收尾把 `package.json` 版本从 `0.6.1` 升到 `0.7.0`。
- 进度四舍五入到 4 位小数返回（`Math.round(x*10000)/10000`）。

## Review Focus

1. 文件路径越界（`../` 或另一门课的 media 文件）→ `setArtifactFile` 必须拒绝（`outside-media`）。
2. `artifact.file` 指向的文件在磁盘上不存在 → 该位不计分（`docProgress` 不含它），卡片显示「文件不在了」。
3. 删除资料库中被多个文档位引用的同一份文件 → 全部引用都清掉，进度回落。
4. 同一文件可被多个文档位引用（关联不报重复）。
5. 课程包导入 / 采用后 `artifact.file.path` 必须指向新复制到的目录（不能留发送者路径）。

---

### Task 1: `setArtifactFile` + `artifactfile` action

**Files:**
- Modify: `lib/service.js`（在 `upsertArtifact`（约 990 行）之后加方法）
- Modify: `lib/actions.js`（`DIRECT` 加 `artifactfile: 'setArtifactFile'`）
- Modify: `lib/tool.js`（action 列表加 `artifactfile` 说明）
- Test: `test/service.test.mjs`（追加）

**Interfaces:**
- Produces: `service.setArtifactFile({ courseId, kind, path, baseRevision }) → { ok, data: course }`；`path: null` 取消关联；`kind` 是 `pack.artifacts[].key`；没有对应 artifact 时新建一条（anchorNodeId 为 null）。
- 错误 code：`unknown-kind` / `outside-media` / `file-missing` / `revision-conflict`（沿用 mapError）。

- [ ] **Step 1: 写失败测试**（追加到 `test/service.test.mjs`）

```js
test('setArtifactFile links a course document to a file in its media folder and can clear it', async () => {
  const { service } = await freshService();
  const course = await seedCourse(service);
  const media = await service.mediaImport({
    courseId: course.id, fileName: '教学实施方案.docx', base64: Buffer.from('doc').toString('base64'),
  });
  const set = await service.setArtifactFile({ courseId: course.id, kind: 'plan', path: media.data.path, baseRevision: course.revision });
  assert.equal(set.ok, true, set.message);
  const doc = set.data.artifacts.find((a) => a.kind === 'plan' && !a.anchorNodeId);
  assert.equal(doc.file.path, path.resolve(media.data.path));
  assert.equal(doc.file.name, '教学实施方案.docx');
  assert.equal(doc.file.size, 3);
  assert.match(doc.file.attachedAt, /^\d{4}-/);

  const stale = await service.setArtifactFile({ courseId: course.id, kind: 'plan', path: media.data.path, baseRevision: course.revision });
  assert.equal(stale.code, 'revision-conflict');

  const cleared = await service.setArtifactFile({ courseId: course.id, kind: 'plan', path: null, baseRevision: set.data.revision });
  assert.equal(cleared.ok, true);
  assert.equal(cleared.data.artifacts.find((a) => a.kind === 'plan' && !a.anchorNodeId).file, undefined);
});

test('setArtifactFile refuses a path outside this course media folder or a missing file', async () => {
  const { service, dataRoot } = await freshService();
  const course = await seedCourse(service);
  const escape = await service.setArtifactFile({ courseId: course.id, kind: 'plan', path: path.join(dataRoot, 'index.json'), baseRevision: course.revision });
  assert.equal(escape.ok, false);
  assert.equal(escape.code, 'outside-media');
  const missing = await service.setArtifactFile({ courseId: course.id, kind: 'plan', path: path.join(dataRoot, 'media', course.id, 'nope.docx'), baseRevision: course.revision });
  assert.equal(missing.ok, false);
  assert.equal(missing.code, 'file-missing');
  const unknown = await service.setArtifactFile({ courseId: course.id, kind: 'nope', path: null, baseRevision: course.revision });
  assert.equal(unknown.ok, false);
  assert.equal(unknown.code, 'unknown-kind');
});
```

- [ ] **Step 2: 跑并确认 RED**：`node --test --test-isolation=none test/service.test.mjs`（报 setArtifactFile is not a function）。
- [ ] **Step 3: 实现**

`lib/service.js`，在 `upsertArtifact` 方法之后：

```js
async setArtifactFile({ courseId, kind, path: target, baseRevision } = {}) {
  try {
    return ok(
      await this.#withCourse(courseId, async (course, pack) => {
        const definition = (pack.artifacts ?? []).find((a) => a.key === kind);
        if (!definition) throw Object.assign(new Error(`unknown artifact kind: ${kind}`), { code: 'unknown-kind' });
        const existing = (course.artifacts ?? []).find((a) => a.kind === kind && !a.anchorNodeId) ?? null;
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
          file = { path: resolved, name: path.basename(resolved).replace(/^[a-z0-9]+-/, ''), size: info.size, attachedAt: now };
        }
        if (!existing && file === undefined) return course;
        const artifacts = existing
          ? course.artifacts.map((a) => {
              if (a.id !== existing.id) return a;
              if (file === undefined) {
                const { file: _drop, ...rest } = a;
                return { ...rest, updatedAt: now };
              }
              return { ...a, file, updatedAt: now };
            })
          : [
              ...(course.artifacts ?? []),
              { id: newId('a'), kind, title: definition.name, anchorNodeId: null, values: {}, status: 'empty', file, updatedAt: now },
            ];
        return this.store.writeCourse({ ...course, artifacts }, { expectedRevision: baseRevision });
      }),
    );
  } catch (error) {
    return mapError(error);
  }
}
```

`lib/actions.js`：`DIRECT` 里加 `artifactfile: 'setArtifactFile',`
`lib/tool.js`：第 10~15 行的 action 串里加 `artifactfile`，并在末尾补一句：`artifactfile 给课程文档位关联文件（{ courseId, kind, path, baseRevision }，path: null 取消关联；path 必须是本课 media 目录里的文件）。`

- [ ] **Step 4: 跑绿**：`node --test --test-isolation=none test/service.test.mjs` → 全 PASS。
- [ ] **Step 5: Commit**：`git add lib/service.js lib/actions.js lib/tool.js test/service.test.mjs && git commit -m "feat: setArtifactFile links a course document to a media file"`

---

### Task 2: `docProgress` in `listCourses`（替换 docFilled/docTotal）

**Files:**
- Modify: `lib/service.js`：加 `courseDocProgress(course, pack)`；`listCourses` 推 `docProgress`
- Modify: `src/client.js`：Gallery 用 `entry.docProgress`
- Test: `test/service.test.mjs`：改掉上一版 `listCourses reports document fill totals...` 测试

**Interfaces:**
- Produces: `listCourses().data[i].docProgress: number`（0..1，4 位小数）；`docFilled/docTotal` 删除。
- `courseDocProgress`: 对 `pack.artifacts` 每个定义：有课程级 artifact 且 `file.path` 存在（`fs.stat` isFile）→ 1；否则 `filledSectionCount(doc, def) / sections.length`（无 sections/无 doc 则 0）；返回平均。

- [ ] **Step 1: 改测试**（替换 `listCourses reports document fill totals for the gallery progress` 整个 test）

```js
test('listCourses reports course-document progress: files count as done, section fill is proportional', async () => {
  const { service } = await freshService();
  const course = await seedCourse(service);
  let listed = await service.listCourses();
  assert.equal(listed.data[0].docProgress, 0);
  assert.equal('docFilled' in listed.data[0], false);

  const media = await service.mediaImport({ courseId: course.id, fileName: '教学实施方案.docx', base64: Buffer.from('doc').toString('base64') });
  const set = await service.setArtifactFile({ courseId: course.id, kind: 'plan', path: media.data.path, baseRevision: course.revision });
  listed = await service.listCourses();
  assert.equal(listed.data[0].docProgress, 0.25, 'one of four document slots has a file');

  const cleared = await service.setArtifactFile({ courseId: course.id, kind: 'plan', path: null, baseRevision: set.data.revision });
  const plan = cleared.data.artifacts.find((a) => a.kind === 'plan' && !a.anchorNodeId);
  const patched = await service.patchArtifactValues({ courseId: course.id, artifactId: plan.id, values: { basic: '概述', 'goals.value': '目标' }, baseRevision: cleared.data.revision });
  listed = await service.listCourses();
  assert.ok(Math.abs(listed.data[0].docProgress - 0.125) < 1e-9, '2 of 4 plan sections filled = 1/8 overall');

  await service.patchArtifactValues({ courseId: course.id, artifactId: plan.id, values: { design: '设计', assess: '考核' }, baseRevision: patched.data.revision });
  listed = await service.listCourses();
  assert.equal(listed.data[0].docProgress, 0.25, 'the whole plan filled = one full slot');
});

test('a linked file that is gone from disk no longer counts toward progress', async () => {
  const { service } = await freshService();
  const course = await seedCourse(service);
  const media = await service.mediaImport({ courseId: course.id, fileName: '教学实施方案.docx', base64: Buffer.from('doc').toString('base64') });
  await service.setArtifactFile({ courseId: course.id, kind: 'plan', path: media.data.path, baseRevision: course.revision });
  assert.equal((await service.listCourses()).data[0].docProgress, 0.25);
  await fs.rm(media.data.path, { force: true });
  assert.equal((await service.listCourses()).data[0].docProgress, 0);
});
```

- [ ] **Step 2: 跑 RED**；[ ] **Step 3: 改 `lib/service.js`**：

```js
async function courseDocProgress(course, pack) {
  const definitions = pack?.artifacts ?? [];
  if (definitions.length === 0) return 0;
  let score = 0;
  for (const definition of definitions) {
    const doc = (course.artifacts ?? []).find((a) => a.kind === definition.key && !a.anchorNodeId);
    if (doc?.file?.path) {
      const info = await fs.stat(doc.file.path).catch(() => null);
      if (info?.isFile()) { score += 1; continue; }
    }
    const total = (definition.sections ?? []).length;
    if (total > 0) score += filledSectionCount(doc, definition) / total;
  }
  return Math.round((score / definitions.length) * 10000) / 10000;
}
```

`listCourses` 的循环里删 `docFilled/docTotal`，改 `out.push({ ...entry, docProgress: await courseDocProgress(course, pack) })`；catch 的默认 push 改成 `docProgress: 0`。

`src/client.js` Gallery（约 3206 行）：

```js
const total = entry.artifacts ?? 0;
const ratio = Math.min(1, Math.max(0, entry.docProgress ?? 0));
```

并把 `%` 的 `title` 改成 `'课程文档完成度（有文件或已填写越多的文档位占比）'`（原来是 `${docFilled}/${docTotal} 段已填写`）。

- [ ] **Step 4: 跑绿**（service 测试 + `node --check src/client.js` + `node scripts/build.mjs`）。
- [ ] **Step 5: Commit**：`git add -A && git commit -m "feat: count course-document files in the gallery progress"`

---

### Task 3: `assetDelete` 清掉引用它的 `artifact.file`

**Files:** Modify `lib/service.js` `assetDelete`；Test `test/service.test.mjs`。

- [ ] **Step 1: 测试**

```js
test('deleting a library file clears every course-document link to it', async () => {
  const { service } = await freshService();
  const course = await seedCourse(service);
  const media = await service.mediaImport({ courseId: course.id, fileName: '教案.docx', base64: Buffer.from('x').toString('base64') });
  const first = await service.setArtifactFile({ courseId: course.id, kind: 'plan', path: media.data.path, baseRevision: course.revision });
  await service.setArtifactFile({ courseId: course.id, kind: 'case', path: media.data.path, baseRevision: first.data.revision });
  assert.equal((await service.assetDelete({ path: media.data.path })).ok, true);
  const got = await service.getCourse({ courseId: course.id });
  assert.equal(got.data.course.artifacts.some((a) => a.file), false, 'no artifact points at the deleted file anymore');
  assert.equal((await service.listCourses()).data[0].docProgress, 0);
});
```

- [ ] **Step 2: RED**；[ ] **Step 3: 改 `assetDelete`**：`await fs.rm(resolved, ...)` 之后，从 `path.relative(root, resolved)` 的第一段取 courseId，`this.store.readCourse(courseId)`，若任一 artifact 的 `path.resolve(file.path) === resolved` → 把所有这些 artifact 的 `file` 字段去掉，`this.store.writeCourse({ ...course, artifacts }, {})`（try/catch 包住，不要因为找不到课而让删除失败）。
- [ ] **Step 4: 绿**；[ ] **Step 5: Commit**：`git commit -m "fix: deleting a library file unlinks course documents"`

---

### Task 4: 课程包导入 / 采用重指向 `artifact.file.path`

**Files:** Modify `lib/service.js` 三处 repoint（v1 `importedImport` ~1479、旧格式 ~1535、`importedAdopt` ~1648）；Test `test/package-service.test.mjs`。

- [ ] **Step 1: 测试**（追加）

```js
test('imported and adopted packages repoint course-document files to their own media folders', async () => {
  const { service: sender } = await freshService();
  const course = await seedCourse(sender);
  const media = await sender.mediaImport({ courseId: course.id, fileName: '教学实施方案.docx', base64: Buffer.from('doc').toString('base64') });
  await sender.setArtifactFile({ courseId: course.id, kind: 'plan', path: media.data.path, baseRevision: course.revision });
  const exported = await sender.backupCourse({ courseId: course.id });

  const { service: learner } = await freshService();
  const imported = await learner.importedImport({ archivePath: exported.data.path });
  assert.equal(imported.ok, true, imported.message);
  const item = (await learner.importedList()).data.items[0];
  const importedCourse = (await learner.importedGet({ importedId: item.id })).data.course;
  const importedPlan = importedCourse.artifacts.find((a) => a.kind === 'plan' && !a.anchorNodeId);
  assert.ok(importedPlan.file.path.includes('imported-media'));
  assert.ok((await fs.stat(importedPlan.file.path)).size > 0);

  const adopted = await learner.importedAdopt({ importedId: item.id });
  const adoptedCourse = (await learner.getCourse({ courseId: adopted.data.courseId })).data.course;
  const adoptedPlan = adoptedCourse.artifacts.find((a) => a.kind === 'plan' && !a.anchorNodeId);
  assert.ok(adoptedPlan.file.path.includes(path.join('media', adopted.data.courseId)));
  assert.ok((await fs.stat(adoptedPlan.file.path)).size > 0);
});
```

- [ ] **Step 2: RED**；[ ] **Step 3: 三处 repoint 各加一段（与节点 resources 同样按 basename 找 dest）**：
  - v1 `importedImport`：`for (const artifact of record.artifacts ?? []) { const dest = available.get(path.basename(String(artifact.file?.path ?? ''))); if (dest) artifact.file.path = dest; }`
  - 旧格式 `importedImport`：对 `record.artifacts` 同样处理，但按节点那样「复制到 mediaDest 并记录 used」的逻辑。
  - `importedAdopt`：`for (const artifact of written.artifacts ?? []) { const dest = byName.get(path.basename(...)); if (dest) artifact.file.path = dest; }`（注意写在 `writeCourse(written, {})` 之前，和 repoint 节点同一处）。
- [ ] **Step 4: 绿**（package 测试）；[ ] **Step 5: Commit**：`git commit -m "fix: repoint course-document files in imported packages"`

---

### Task 5: Client —— Overview 文档卡的文件操作 + 资料库选择弹层

**Files:** `src/client.js`

- [ ] **Step 1: parent 层加 handler**（在 `uploadAssets` 附近）：
  - `uploadDocFile(definition)`：动态 `<input type=file>` → `fileToBase64` → `call('mediaimport', { courseId: course.id, fileName, base64 })` → `mutate('artifactfile', { kind: definition.key, path: result.data.path })` → `loadAssets()`；错误 `setError`，成功 `setNotice({ text: '已关联「文件名」' })`。
  - `onLinkDocFile: (definition, asset) => void mutate('artifactfile', { kind: definition.key, path: asset.path })`
  - `onClearDocFile: (definition) => void mutate('artifactfile', { kind: definition.key, path: null })`
  - `onOpenDocFile: (filePath) => void call('reveal', { path: filePath, mode: 'file' })`
  - 把这些 + `assets` 传给 `Overview`。
- [ ] **Step 2: Overview 卡片**：`const file = doc?.file ?? null;`
  - 有 file：正文显示 `已关联：{file.name}`（+ size 可选），正文不再显示 `0/4 段已填写`；actions：`[打开]`（onOpenDocFile）、`[更换]`（uploadDocFile）、`[从资料库换]`（开 picker）、`[取消关联]`；次要 `结构化填写`。
  - 无 file：现有 `filled/total 段已填写` 或 `未开始`；actions：`[上传文件]`（primary）、`[从资料库选]`、`结构化填写`（doc 存在→ onOpenDoc(doc)，否则 onCreateDoc(kind)）；原来的 `新建` 改叫 `结构化填写`（有 doc 时是 `打开`→ 改为结构化填写入口）。
  - picker：`const [filePickerKind, setFilePickerKind] = useState(null)`；用 `lw-mask`/`lw-modal` 现有样式列本课 `assets`（去前缀名 + 大小）；点一个 → `onLinkDocFile(definition, asset)` → 关闭；空时提示「资料库还是空的」。
  - CSS：`.lw-doccard-actions { flex-wrap: wrap; }`，新增 `.lw-doccard-file { font-size:12px; ... word-break:break-all; }`。
- [ ] **Step 3: CourseDocPanel** 顶部在 `artifact.file` 时显示一行 `已关联：name` + `[打开]`（新增 prop `onOpenFile`）。
- [ ] **Step 4: 检查**：`node --check src/client.js`、`check-components`、`check-scope`、`build`，全量测试。
- [ ] **Step 5: Commit**：`git commit -m "feat: attach school templates as files on the course-document cards"`

---

### Task 6: 文档 + 版本 + 收尾

**Files:** `README.md`、`docs/DETAIL.md`、`docs/DATA.md`、`package.json`（0.6.1 → 0.7.0），必要时 `README` 的测试计数。

- README：课程文档一句改为「可以上传学校自己的 Word/PPT/PDF，或从资料库选；进度按 4 个位（有文件或已填段）算」。
- DETAIL：「课程文档」段描述文件优先入口、打开/更换/取消关联、进度口径（有文件=1，否则已填段/总段，四文档位平均），保留结构化填写。
- DATA：artifact 新增可选 `file: { path, name, size, attachedAt }`；说明上传进 `media/<课程id>/`、同文件可多处引用、删资料库文件会清引用、导入/采用会重指向。
- `package.json` version 0.7.0；README 测试数改成实际值。
- 跑全量：`node scripts/build.mjs` + `node --test --test-isolation=none "test/*.test.mjs"`。
- Commit：`git commit -m "release: 0.7.0 — file-first course documents"`
