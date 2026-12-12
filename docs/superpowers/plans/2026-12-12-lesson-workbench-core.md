# 备课工作台（核心版）实现计划

> **For agentic workers:** REQUIRED SUB-SKILL: Use subagent-driven-development (recommended) or executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 交付一个可安装的 DSH 插件：用规范包驱动的任意层级骨架 + 包定义的产出物编辑，完成 P0–P2 并公开到 GitHub。

**Architecture:** 一个 bundle 两半：Host 侧是纯 Node 服务（`lib/*.js`，全部可单测），把"规范包 + 课程 JSON 文件"包装成 `LessonService`，再通过 `/lesson` session command 和 `lesson_workbench` Agent 工具暴露给两个调用方；Client 侧是右侧栏 tab，只读文件（`workspaceFiles.read`）、只写命令（`ctx.remote.commands.execute('/lesson …')`），靠 `workspaceFiles.changes` 订阅自动刷新。

**Tech Stack:** ES modules（无构建步骤）、Node `node:test`、React via `window.__ModuleLoader__`、DSH bundle + `cordis.patch.yml`、Python（后续阶段的导出，本计划不涉及）。

**Spec:** `docs/superpowers/specs/2026-12-12-lesson-workbench-design.md`

## Global Constraints

- 包名 `@local/dsh-lesson-workbench`，bundle 插槽 id 同名；`"type": "module"`，无构建步骤，无 `dependencies`。
- 数据根目录默认 `<os.homedir()>/Documents/备课工作台`，可由 `Config.workspaceDir` 覆盖；**不跟随会话 cwd**。
- Client **绝不写文件**；一切写入走 `/lesson` 命令。
- 每次写入必须带 `baseRevision`，与文件里 `revision` 不符则拒绝并回传当前数据。
- 服务方法失败一律返回 `{ ok: false, code, message, data? }`，不抛裸异常给调用方。
- Client 只用 `--dsw-alias-*` 主题令牌着色；界面文字只从 `lessonWorkbench` 词表取（zh/en 两份）。
- 宿主时间戳统一 ISO 8601（`new Date().toISOString()`）。
- 测试命令：`& $NODE --test test/`，其中 `$NODE = C:\Users\zhujw\.dsh\dsh-runtimes\dsh-primary-runtime\dependencies\node\bin\node.exe`。
- 本机没有全局 git；**所有 git 命令用绝对路径** `$GIT = C:\Users\zhujw\Documents\deepseek-harness\default-workspace\tools\PortableGit\cmd\git.exe`（每个 shell 调用是新进程，PATH 不会保留）。下文 `git …` 一律指 `& $GIT …`。
- 本计划**不实现**：OBE 对齐检查、docx/pptx 导出、大纲解析、AI 起草交接（属计划 2）。但数据模型要能装下它们（`objectives`、`values` 里的表格、`pack.obe`），不得留待结构重构。

## Review Focus

这五类输入/失败模式，规格里没有逐个列举任务，但最可能真咬到用的人——每一条都在下面对应任务的测试里钉住：

1. **学时改小**：把某个任务的 4 学时改成 2 —— 多出的 2 个课时必须变 `orphaned` 并保留（不得静默删除，也不得丢其下已写的教案）。
2. **双写冲突**：Agent 与面板几乎同时改同一门课 —— 后到者必须被 `revision` 拒绝、返回当前数据，绝不能覆盖。
3. **JSON 半截/被手改**：`courses/x.json` 被截断或字段缺失 —— `readCourse` 必须给出可读错误并指出文件，不能让整个插件激活失败或面板白屏。
4. **规范包与旧课程不匹配**：包升级后字段改名/层级变少 —— 旧课程里未知 `values` 键与未知 `levelKey` 必须原样保留，界面降级显示"未知字段"，不丢弃数据。
5. **非法文件名/超长标题**：课程名含 `/`、`\`、`:`、emoji 或 200 字 —— 写 JSON 与生成路径不能崩，`index.json` 仍可读写。

---

### Task 1: P0 骨架——bundle 装上，面板能打开，并确认全部 API

这一步是**探针**：不写业务逻辑，但要把后面所有任务依赖的宿主 API 实际确认一遍，把结论记进 `docs/notes/api-confirmed.md`。不确定性在这里一次清掉。

**Files:**
- Create: `package.json`
- Create: `cordis.patch.yml`
- Create: `index.js`
- Create: `client.js`
- Create: `locale/zh.json`
- Create: `locale/en.json`
- Create: `icon.svg`
- Create: `docs/DETAIL.md`
- Create: `docs/notes/api-confirmed.md`

**Interfaces:**
- Consumes: 无
- Produces: 可安装的 bundle；`docs/notes/api-confirmed.md` 里记录确认到的：Client 注入名（`slots`/`remote`/`sidebarRightTabs`/`locale` 的真实键）、`ctx.remote.commands` 的执行方法签名、`ctx.remote.workspaceFiles` 的 `read/list/changes` 签名、`ctx.tools.register` 是否接受纯对象定义、Host 侧 `ctx.commands.register` 的参数形态。

- [ ] **Step 1: 写 manifest**

`package.json`：`name` `@local/dsh-lesson-workbench`、`version` `0.1.0`、`private: true`、`type: module`、`exports` 含 `.`/`./client`/`./locale/*.json`/`./icon`、`files` 列出 `index.js`、`client.js`、`cordis.patch.yml`、`locale/*.json`、`docs`、`icon.svg`、`lib`、`packs`；`dsh.bundle.patch` 指 `./cordis.patch.yml`；`dsh.client` 为 `{ platform: 'web', immediately: true, inject: ['@deepseek-ai/dsh-client-ui-sidebar-right'] }`。

- [ ] **Step 2: 写 patch 与两个 entry**

`cordis.patch.yml` 插入一行 `id: lesson-workbench`、`name: '@local/dsh-lesson-workbench'`、`config: {}`。`index.js` 导出 `export function apply(ctx, config) {}`（暂空）。`client.js` 用 `window.__ModuleLoader__.load({ id, factory(require) })` 注册一个 tab 类型 + body，body 渲染一行文字 `"备课工作台"`。

- [ ] **Step 3: 写展示资源**

`locale/zh.json` 与 `locale/en.json` 各含 `meta.title`、`meta.description`、`meta.detail`（指 `docs/DETAIL.md`）及 `lessonWorkbench` 词表骨架（先放面板标题与空状态文案）。`icon.svg` 手写一个 24×24 的原创图标（书页 + 对勾，只用两三个 path）。`docs/DETAIL.md` 写功能、用法、已知限制（三节，各几句）。

- [ ] **Step 4: 装进 profile**

调用 `plugin_manager` `action: install_bundle`，`target` 为本包绝对路径。读回 `application`：必须 `applied`。

- [ ] **Step 5: 在真实页面确认面板打开并记录 API**

在 DSH Web 页面（`http://127.0.0.1:49735`）打开右侧栏，确认出现「备课工作台」tab。用浏览器工具在页面里检查 `ctx` 上的注入名，逐个确认并写进 `docs/notes/api-confirmed.md`：注入名、`remote.commands` 执行方法、`remote.workspaceFiles` 三方法签名、`ctx.tools.register` 是否吃纯对象、Host `ctx.commands.register` 参数。

写清每条"确认到的事实"或"未确认、改用 X"。

- [ ] **Step 6: 提交**

```bash
git add -A && git commit -m "feat: bundle skeleton with sidebar tab"
```

---

### Task 2: 规范包加载与校验

**Files:**
- Create: `lib/pack.js`
- Create: `packs/undergrad-lecture/pack.json`
- Create: `packs/vocational-task-driven/pack.json`
- Create: `packs/practical-training/pack.json`
- Test: `test/pack.test.mjs`

**Interfaces:**
- Consumes: 无
- Produces:
  - `validatePack(json: unknown) -> { ok: true, pack: Pack } | { ok: false, errors: string[] }`
  - `loadPackDir(dir: string) -> Promise<Pack>`（读 `dir/pack.json`，校验不过抛 `PackError { code: 'invalid-pack', errors }`）
  - `listBuiltinPacks(bundleDir: string) -> Promise<Pack[]>`
  - `resolvePack(packId: string, opts: { bundleDir: string, dataRoot: string }) -> Promise<Pack | null>`（`<dataRoot>/specs/<packId>` 优先，其次 `<bundleDir>/packs/<packId>`）
  - `Pack` 形状即 `pack.json`，必有 `id`/`name`/`levels[]`/`artifacts[]`/`courseFields[]`；`levels[].key` 唯一，`artifacts[].key` 唯一。

- [ ] **Step 1: 写失败测试**

```js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validatePack } from '../lib/pack.js';

test('rejects a pack without levels', () => {
  const r = validatePack({ id: 'x', name: 'X', artifacts: [], courseFields: [] });
  assert.equal(r.ok, false);
  assert.match(r.errors.join(), /levels/);
});

test('rejects duplicate level keys', () => {
  const r = validatePack({
    id: 'x', name: 'X', courseFields: [],
    levels: [{ key: 'a', name: 'A' }, { key: 'a', name: 'B' }],
    artifacts: [],
  });
  assert.equal(r.ok, false);
  assert.match(r.errors.join(), /duplicate level key: a/);
});

test('accepts the builtin vocational pack', async () => {
  const pack = await loadPackDir(new URL('../packs/vocational-task-driven', import.meta.url).pathname);
  assert.equal(pack.levels.map((l) => l.key).join('>'), 'project>task>lesson');
});
```

- [ ] **Step 2: 跑测试确认失败**

Run: `& $NODE --test test/pack.test.mjs` → FAIL，`Cannot find module '../lib/pack.js'`。

- [ ] **Step 3: 写 `lib/pack.js` 与三份 `pack.json`**

校验规则：`id`/`name` 非空字符串；`levels` 至少一项且 `key` 唯一、`name` 非空；`courseFields` 数组（可空）；`artifacts` 数组且 `key` 唯一、每项有 `sections[]`；`hours.lessonsPerHour` 缺省 1。三份 `pack.json` 照规格 §8.1/§8.2 写：`undergrad-lecture` 层级 `chapter>section>lesson`，`practical-training` 层级 `training-project>unit>lesson`，产出字段按规格 §9 的字段表。

- [ ] **Step 4: 跑测试确认通过**

Run: `& $NODE --test test/pack.test.mjs` → 全 PASS。

- [ ] **Step 5: 提交**

```bash
git add lib/pack.js packs test/pack.test.mjs && git commit -m "feat: spec pack loading and validation"
```

---

### Task 3: 骨架模型（通用树）

**Files:**
- Create: `lib/model.js`
- Test: `test/model.test.mjs`

**Interfaces:**
- Consumes: `Pack`
- Produces:
  - `newCourse(opts: { id: string, pack: Pack, fields: Record<string,string>, now?: string }) -> Course`
  - `findNode(nodes: Node[], id: string) -> { node: Node, parent: Node | null, index: number, ancestors: Node[] } | null`
  - `walkNodes(nodes: Node[], fn: (n: Node, ancestors: Node[]) => void) -> void`
  - `insertNode(nodes, parentId: string | null, node: Node) -> Node[]`（不可变返回）
  - `removeNodeById(nodes, id) -> Node[]`
  - `nodeTitlePath(nodes, id) -> string`（`"项目二 指针 / 任务 2.1"`，用 `" / "` 连接）
  - `validateLevelKey(pack, node, parentNode)`（父层 key 必须是 `node.levelKey` 的前一层）

- [ ] **Step 1: 写失败测试**

```js
test('findNode returns ancestors in root-to-parent order', () => {
  const nodes = [n('p1', 'project', [n('t1', 'task', [])])];
  const hit = findNode(nodes, 't1');
  assert.deepEqual(hit.ancestors.map((a) => a.id), ['p1']);
  assert.equal(hit.parent.id, 'p1');
});

test('nodeTitlePath joins titles with slash', () => {
  const nodes = [n('p1', 'project', [n('t1', 'task', [])])];
  // p1.title = '项目二 指针', t1.title = '任务 2.1'
  assert.equal(nodeTitlePath(nodes, 't1'), '项目二 指针 / 任务 2.1');
});

test('removeNodeById drops the subtree without mutating input', () => {
  const nodes = [n('p1', 'project', [n('t1', 'task', [])])];
  const next = removeNodeById(nodes, 'p1');
  assert.equal(next.length, 0);
  assert.equal(nodes.length, 1);
});

test('rejects a child whose level is not the next one in the pack', () => {
  assert.throws(() => validateLevelKey(pack, { levelKey: 'lesson' }, { levelKey: 'project' }), /level order/);
});
```

- [ ] **Step 2: 跑测试确认失败**

Run: `& $NODE --test test/model.test.mjs` → FAIL，模块不存在。

- [ ] **Step 3: 写 `lib/model.js`**

`Course`/`Node`/`Artifact` 的形状严格照规格 §9.2。`newCourse` 生成 `id`（调用方传入）、`revision: 0`、`nodes: []`、`artifacts: []`、`objectives: []`。所有写操作返回新数组/新对象，不改入参。

- [ ] **Step 4: 跑测试确认通过**

Run: `& $NODE --test test/model.test.mjs` → 全 PASS。

- [ ] **Step 5: 提交**

```bash
git add lib/model.js test/model.test.mjs && git commit -m "feat: generic skeleton tree model"
```

---

### Task 4: 学时与课时重算

**Files:**
- Create: `lib/hours.js`
- Test: `test/hours.test.mjs`

**Interfaces:**
- Consumes: `Course`、`Pack`
- Produces:
  - `nodeHours(pack, node) -> number`（`hoursOverride ?? sum(children)`；`generated` 层返回 0）
  - `courseHours(pack, course) -> number`（根层求和）
  - `recomputeLessons(course: Course, pack: Pack, opts?: { now?: string }) -> { course: Course, changed: boolean, orphanedAdded: string[], orphanedCleared: string[] }`
  - 规则：对每个 `generated: true` 的层，按父层学时 × `lessonsPerHour`（四舍五入）算出应有课时数；已有课时**只增不减**，多的标 `orphaned: true`，少的补新课时；父层学时回升后清掉 `orphaned`。

- [ ] **Step 1: 写失败测试**

```js
test('shrinking hours marks extra lessons orphaned instead of deleting them', () => {
  const pack = packWith(['project', 'task', 'lesson']); // lesson 是 generated
  const course = courseWith([
    task('t1', 4, [lesson('l1', 1), lesson('l2', 2), lesson('l3', 3), lesson('l4', 4)]),
  ]);
  const { course: next, orphanedAdded } = recomputeLessons({ ...course, nodes: setHours(course.nodes, 't1', 2) }, pack);
  assert.deepEqual(orphanedAdded, ['l3', 'l4']);
  assert.equal(countLessons(next), 4);           // 一个没删
  assert.equal(findNode(next.nodes, 'l3').node.orphaned, true);
});

test('growing hours appends lessons and clears orphan flags', () => {
  const course = courseWith([task('t1', 2, [lesson('l1', 1), lesson('l2', 2), lesson('l3', 3, true)])]);
  const { course: next, orphanedCleared } = recomputeLessons({ ...course, nodes: setHours(course.nodes, 't1', 3) }, pack);
  assert.deepEqual(orphanedCleared, ['l3']);
  assert.equal(findNode(next.nodes, 'l3').node.orphaned ?? false, false);
});
```

- [ ] **Step 2: 跑测试确认失败**

Run: `& $NODE --test test/hours.test.mjs` → FAIL。

- [ ] **Step 3: 写 `lib/hours.js`**

新课时标题默认 `第N课时`，`id` 由 `parentId + ':lesson:' + n` 构成（可预测、可测）。`recomputeLessons` 返回 `changed` 供上层决定是否写盘。

- [ ] **Step 4: 跑测试确认通过**

Run: `& $NODE --test test/hours.test.mjs` → 全 PASS。

- [ ] **Step 5: 提交**

```bash
git add lib/hours.js test/hours.test.mjs && git commit -m "feat: hours rollup and lesson reconciliation"
```

---

### Task 5: 存储层（revision、原子写、索引）

**Files:**
- Create: `lib/store.js`
- Test: `test/store.test.mjs`

**Interfaces:**
- Consumes: `Course`
- Produces:
  - `class Store { constructor(opts: { dataRoot: string }) }`
  - `init() -> Promise<void>`（建 `courses/`、`exports/`、`specs/`，`index.json` 缺失或损坏则重建）
  - `listCourses() -> Promise<CourseSummary[]>`（`{ id, name, packId, term, updatedAt, revision }`，按 `updatedAt` 倒序）
  - `readCourse(id) -> Promise<Course>`（损坏/缺失抛 `StoreError { code: 'course-not-found' | 'course-corrupt', path }`）
  - `writeCourse(course: Course, opts: { expectedRevision: number }) -> Promise<Course>`（`revision` +1；不符抛 `StoreError { code: 'revision-conflict', current: Course }`；原子写；同步更新索引）
  - `deleteCourse(id) -> Promise<void>`
  - `courseFile(id) -> string`
  - `dataRoot` 的默认值解析函数 `defaultDataRoot() -> string`

- [ ] **Step 1: 写失败测试**

```js
test('writeCourse bumps revision and rejects a stale expectedRevision', async () => {
  const store = await freshStore();
  const c = await store.writeCourse(newCourse({ id: 'c1', pack, fields: { name: '课程A' } }), { expectedRevision: 0 });
  assert.equal(c.revision, 1);
  await assert.rejects(
    () => store.writeCourse(c, { expectedRevision: 0 }),
    (err) => err.code === 'revision-conflict' && err.current.revision === 1,
  );
});

test('readCourse reports a corrupt file instead of throwing raw JSON error', async () => {
  const store = await freshStore();
  await store.init();
  await fs.writeFile(store.courseFile('bad'), '{ "id": "bad", ');
  await assert.rejects(() => store.readCourse('bad'), (err) => err.code === 'course-corrupt');
});

test('init rebuilds a corrupt index instead of failing activation', async () => {
  const store = await freshStore();
  await fs.mkdir(path.dirname(store.courseFile('x')), { recursive: true });
  await fs.writeFile(path.join(store.dataRoot, 'index.json'), 'not json');
  await store.init();
  assert.equal((await store.listCourses()).length, 0);
});
```

- [ ] **Step 2: 跑测试确认失败**

Run: `& $NODE --test test/store.test.mjs` → FAIL。

- [ ] **Step 3: 写 `lib/store.js`**

原子写：写 `<file>.tmp` 后 `fs.rename`。所有 `fs` 来自 `node:fs/promises`。测试用 `os.tmpdir()` 下的临时目录，`freshStore()` 由测试文件自己实现。

- [ ] **Step 4: 跑测试确认通过**

Run: `& $NODE --test test/store.test.mjs` → 全 PASS。

- [ ] **Step 5: 提交**

```bash
git add lib/store.js test/store.test.mjs && git commit -m "feat: course store with revision guard and atomic writes"
```

---

### Task 6: `LessonService`

**Files:**
- Create: `lib/service.js`
- Test: `test/service.test.mjs`

**Interfaces:**
- Consumes: `Store`、`resolvePack`、`recomputeLessons`、`model`
- Produces（全部返回 `{ ok: true, data }` / `{ ok: false, code, message, data? }`）:
  - `class LessonService { constructor({ store, bundleDir, dataRoot }) }`
  - `init() / paths() -> { dataRoot, exportsDir }`
  - `listCourses()` / `getCourse({ courseId })`
  - `createCourse({ packId, fields })` / `updateCourse({ courseId, patch, baseRevision })` / `deleteCourse({ courseId })`
  - `listPacks()`（摘要：`id`/`name`/`levels[].name`/`artifacts[].name`） / `getPack({ packId })`（完整）
  - `addNode({ courseId, parentId, title, hours, baseRevision })` / `updateNode({ courseId, nodeId, patch, baseRevision })` / `removeNode({ courseId, nodeId, baseRevision })`
  - `upsertArtifact({ courseId, kind, anchorNodeId, title, baseRevision })` / `deleteArtifact({ courseId, artifactId, baseRevision })`
  - `patchArtifactValues({ courseId, artifactId, values, baseRevision })` / `setStatus({ courseId, artifactId, status, baseRevision })`
  - `align()`/`export*` 本计划不实现，调用返回 `{ ok:false, code:'not-implemented' }`
  - 所有写入前对含 `hours` 的层调 `recomputeLessons`

- [ ] **Step 1: 写失败测试**

```js
test('addNode persists and returns the updated course', async () => {
  const svc = await freshService();
  const { data: course } = await svc.createCourse({ packId: 'undergrad-lecture', fields: { name: 'C语言程序设计', term: '2026-2027-1' } });
  const r = await svc.addNode({ courseId: course.id, parentId: null, title: '第1章 概述', hours: 4, baseRevision: course.revision });
  assert.equal(r.ok, true);
  assert.equal(r.data.nodes.length, 1);
  assert.equal(r.data.revision, course.revision + 1);
});

test('stale baseRevision returns conflict with current data', async () => {
  const svc = await freshService();
  const { data: course } = await svc.createCourse({ packId: 'undergrad-lecture', fields: { name: 'A', term: 'T' } });
  await svc.addNode({ courseId: course.id, parentId: null, title: '第1章', hours: 2, baseRevision: course.revision });
  const r = await svc.addNode({ courseId: course.id, parentId: null, title: '第2章', hours: 2, baseRevision: course.revision });
  assert.equal(r.ok, false);
  assert.equal(r.code, 'revision-conflict');
  assert.equal(r.data.revision, course.revision + 1);
});

test('unknown fields in values survive a patch from an older pack', async () => {
  // 直接写入带未知键的 JSON，再 patch 一个已知字段，未知键必须还在
});

test('removing a node keeps its artifacts as free documents', async () => {
  // 建节点 → 建挂在该节点的案例 → 删节点 → 案例 anchorNodeId 变 null，artifact 仍在
});
```

- [ ] **Step 2: 跑测试确认失败**

Run: `& $NODE --test test/service.test.mjs` → FAIL。

- [ ] **Step 3: 写 `lib/service.js`**

把 `StoreError` 映射成 `code`（`revision-conflict` 带 `data: current`）。`patchArtifactValues` 做逐键合并（`{ ...old, ...values }`），不删未知键。`removeNode` 后遍历 `artifacts` 把 `anchorNodeId === nodeId` 的改成 `null`。

- [ ] **Step 4: 跑测试确认通过**

Run: `& $NODE --test test/service.test.mjs` → 全 PASS。

- [ ] **Step 5: 提交**

```bash
git add lib/service.js test/service.test.mjs && git commit -m "feat: lesson service with revision guard"
```

---

### Task 7: `/lesson` 命令

**Files:**
- Create: `lib/command.js`
- Test: `test/command.test.mjs`
- Modify: `index.js`

**Interfaces:**
- Consumes: `LessonService`
- Produces:
  - `parseLessonLine(line: string) -> { action: string, payload: object }`（非法时抛 `{ code: 'bad-command', message }`）
  - `runLessonAction(service, action, payload) -> Promise<{ kind: 'success' | 'error', text: string }>`（`text` 为 JSON 字符串）
  - `createLessonCommand({ service }) -> { name: 'lesson', description, input, handler }`
  - action 白名单：`paths|list|get|create|update|delete|packs|pack|node|artifact|patch|status`

- [ ] **Step 1: 写失败测试**

```js
test('parses action and JSON payload', () => {
  assert.deepEqual(parseLessonLine('/lesson get {"courseId":"c1"}'), { action: 'get', payload: { courseId: 'c1' } });
});

test('rejects a bad action before touching the service', async () => {
  const fake = { getCourse: () => { throw new Error('should not be called'); } };
  const r = await runLessonAction(fake, 'nope', {});
  assert.equal(r.kind, 'error');
  assert.match(JSON.parse(r.text).message, /unknown action/);
});

test('returns error JSON when the service fails', async () => {
  const r = await runLessonAction({ getCourse: async () => ({ ok: false, code: 'course-not-found', message: 'x' }) }, 'get', { courseId: 'c9' });
  assert.equal(r.kind, 'error');
  assert.equal(JSON.parse(r.text).code, 'course-not-found');
});
```

- [ ] **Step 2: 跑测试确认失败**

Run: `& $NODE --test test/command.test.mjs` → FAIL。

- [ ] **Step 3: 写 `lib/command.js` 并在 `index.js` 里接线**

action → 服务方法的映射表写在 `lib/command.js` 顶部，便于一眼核对。`index.js` 的 `apply` 里：构造 `Store`/`LessonService`，`await service.init()` 失败时用 `ctx.logger` 记错误但不抛（插件仍激活，面板显示错误）；`ctx.commands.register(createLessonCommand({ service }))`，用 `ctx.effect` 持有 disposer。

- [ ] **Step 4: 跑测试确认通过**

Run: `& $NODE --test test/command.test.mjs` → 全 PASS。

- [ ] **Step 5: 真机验证 `paths` 与 `list`**

在页面里执行 `/lesson paths` 与 `/lesson list`，确认返回 JSON 且 `dataRoot` 正确。

- [ ] **Step 6: 提交**

```bash
git add lib/command.js index.js test/command.test.mjs && git commit -m "feat: /lesson session command"
```

---

### Task 8: `lesson_workbench` Agent 工具

**Files:**
- Create: `lib/tool.js`
- Test: `test/tool.test.mjs`
- Modify: `index.js`

**Interfaces:**
- Consumes: `LessonService`、Task 1 的 `api-confirmed.md`（注册形态）
- Produces:
  - `createLessonTool({ service }) -> ToolDefinition`（`name: 'lesson_workbench'`，参数 `{ action: string, payload: object }`，`execute` 返回与命令同构的结果对象）
  - `LESSON_TOOL_DESCRIPTION`（字符串，含"先 list/get 取 courseId 与 revision；写入必须带 baseRevision"）

- [ ] **Step 1: 写失败测试**

```js
test('tool description tells the model to read revision before writing', () => {
  assert.match(LESSON_TOOL_DESCRIPTION, /baseRevision/);
  assert.match(LESSON_TOOL_DESCRIPTION, /list/);
});

test('execute rejects an unknown action without calling the service', async () => {
  const tool = createLessonTool({ service: { getCourse: () => { throw new Error('no'); } } });
  const out = await tool.execute({ action: 'nope', payload: {} });
  assert.equal(out.ok, false);
  assert.match(out.message, /unknown action/);
});

test('execute delegates to the same service method the command uses', async () => {
  const calls = [];
  const tool = createLessonTool({ service: { listCourses: async () => { calls.push('listCourses'); return { ok: true, data: [] }; } } });
  const out = await tool.execute({ action: 'list', payload: {} });
  assert.deepEqual(calls, ['listCourses']);
  assert.equal(out.ok, true);
});
```

- [ ] **Step 2: 跑测试确认失败**

Run: `& $NODE --test test/tool.test.mjs` → FAIL。

- [ ] **Step 3: 写 `lib/tool.js` 并在 `index.js` 注册**

按 `api-confirmed.md` 结论注册：能用纯对象就直接 `ctx.tools.register(def)`，否则 `import { defineTool } from '@deepseek-ai/dsh-tools'` 包一层。两种都试不出来就停下报告，不要自己发明 API。

- [ ] **Step 4: 跑测试确认通过**

Run: `& $NODE --test test/tool.test.mjs` → 全 PASS。

- [ ] **Step 5: 真机验证 Agent 能读写**

在新会话里让 Agent "建一门《数据结构》课，用本科理论课规范，第一章 4 学时"，确认文件落盘；再让它在同一门课里加一节，确认第二次写入因为带了新 revision 而成功。

- [ ] **Step 6: 提交**

```bash
git add lib/tool.js index.js test/tool.test.mjs && git commit -m "feat: lesson_workbench agent tool"
```

---

### Task 9: 面板——课程列表与骨架树

**Files:**
- Modify: `client.js`

**Interfaces:**
- Consumes: `/lesson paths`、`/lesson list`、`/lesson get`、`workspaceFiles.read`、`workspaceFiles.changes`
- Produces: `client.js` 内的组件 `Workbench`（根）、`CourseList`、`SkeletonTree`；内部纯函数 `flattenTree(nodes) -> { node, depth }[]`、`treeTitlePath(nodes, id)`（与 Host 的 `nodeTitlePath` 语义一致，用同样的 `" / "`）

- [ ] **Step 1: 接数据**

`Workbench` 挂载后：`execute('/lesson paths')` 取 `dataRoot` → `execute('/lesson list')` 填课程列表 → 选中课程后 `workspaceFiles.read(<courseFile>, { limit: 20000 })` 拿 JSON。订阅 `workspaceFiles.changes(<courseFile>)`，变更时重读。任一步失败都要在面板里显示可读错误（含文件路径），不能白屏。

- [ ] **Step 2: 渲染三栏骨架**

左栏课程列表（空状态：三个入口按钮——选规范包建课 / 粘贴大纲（占位禁用）/ 导入已有文档（占位禁用））；中栏骨架树（`flattenTree` + 细导引线，每行显示标题、学时、产出数、状态点；`orphaned` 的课时显示为虚线 + 提示"超出学时"）；右栏先放空态。

- [ ] **Step 3: 建课与加节点**

"新建课程"弹一个表单（规范包选择 + 包声明的 `courseFields`），提交 `execute('/lesson create', {packId, fields})`。"添加节点"按当前层级的下一层给出名称（从 `/lesson pack` 取 `levels`），提交 `node` action。

- [ ] **Step 4: 真机验证**

页面上：建一门本科理论课 → 加"第1章 概述 4学时" → 加"1.1 计算机与程序" → 刷新页面确认数据还在 → 用 Agent 在聊天里再加一章，确认面板**自动**出现新章（验证 `changes` 订阅）。

- [ ] **Step 5: 提交**

```bash
git add client.js && git commit -m "feat: course list and skeleton tree in workbench panel"
```

---

### Task 10: 面板——产出编辑器、状态、进度

**Files:**
- Modify: `client.js`

**Interfaces:**
- Consumes: `/lesson artifact`、`/lesson patch`、`/lesson status`、`/lesson pack`
- Produces: 组件 `ArtifactList`、`ArtifactEditor`（按 `pack.artifacts[i].sections` 渲染 `text` / `table` / `objectiveRefs` / `auto-kv` 四种区段）、`ProgressBar`

- [ ] **Step 1: 产出列表与新建**

中栏下半区按当前选中节点列出产出卡片（图标 + 类型名 + 标题 + 状态点）；底部按钮列出该层允许新建的产出类型（`pack.artifacts` 里 `scope` 匹配当前层级 key 的），点一下 `execute('/lesson artifact', {...})`。

- [ ] **Step 2: 编辑器（文本与表格）**

右栏按 `sections` 顺序渲染。`text` → 自适应高度 textarea（防抖 800ms 保存）；`table` → 表格，列来自 `columns`，每行可增删、可上下移；`auto-kv`/`objectiveRefs` 本计划只读展示并标注"自动生成"。保存时把整个 `values` 里**变更的那几个键**发给 `patch`，带 `baseRevision`。冲突时：提示"已在别处更新"，用回传数据覆盖面板并保留用户未提交的输入到本地草稿。

- [ ] **Step 3: 状态与进度**

状态点可点击循环 `empty → draft → reviewed → exported`（`exported` 只在导出成功后由系统设置，本计划里手点会提示"需要先导出"并停在 `reviewed`）。顶部进度条 = 已 `reviewed` 或 `exported` 的课时产出数 / 应产出总数。

- [ ] **Step 4: 真机验证**

给某课时的教案填"教学目标""教学重点"，加三行"教学过程"，刷新页面确认都在；用 Agent 改同一份教案的另一个字段，确认面板自动刷新且刚才的输入没被抹掉；故意用旧 `baseRevision` 触发一次冲突，确认提示正确且没丢数据。

- [ ] **Step 5: 提交**

```bash
git add client.js && git commit -m "feat: artifact editor, status and progress"
```

---

### Task 11: 收尾验证与体验打磨

**Files:**
- Modify: `client.js`、`locale/zh.json`、`locale/en.json`、`docs/DETAIL.md`
- Create: `docs/notes/verification.md`

**Interfaces:**
- Consumes: 前十个任务的全部产物
- Produces: 一份真机验证记录（每条验收项：通过/未通过/无法验证 + 证据）

- [ ] **Step 1: 走一遍 P0–P2 验收**

逐项记录：三套规范包各建一门课；改学时触发 `orphaned` 提示且不丢数据；双写冲突被拒；损坏的课程 JSON 给可读错误；课程名带 `/`、emoji、200 字仍可保存；深色主题下无硬编码颜色；面板文字在 en 下不出现中文。

- [ ] **Step 2: 修掉发现的问题**

每条问题改完立刻重跑对应真机步骤；写入 `docs/notes/verification.md`。

- [ ] **Step 3: 补 `DETAIL.md` 与 README 骨架**

`DETAIL.md` 写清功能、用法、当前限制（未实现 OBE/导出/大纲导入）。`README.md` 写：装什么、怎么装、三套包怎么选、数据在哪个目录、怎么备份。

- [ ] **Step 4: 全量跑测试**

Run: `& $NODE --test test/` → 全 PASS。

- [ ] **Step 5: 提交**

```bash
git add -A && git commit -m "chore: verification notes, readme and details"
```

---

### Task 12: 公开到 GitHub

**Files:**
- Create: `LICENSE`（MIT）、`README.md`（若 Task 11 只写了骨架则补全）、`.gitignore`
- Create: `scripts/publish.ps1`

**Interfaces:**
- Consumes: PortableGit（`tools/PortableGit/cmd/git.exe`）、用户提供的 PAT
- Produces: 公开仓库 `dsh-lesson-workbench`，默认分支 `main`，含上述全部内容

- [ ] **Step 1: 写许可证与忽略规则**

MIT，版权行 `Copyright (c) 2026 <用户姓名>`。`.gitignore` 排除 `node_modules`、`*.tmp`、`.tmp/`，以及**不排除** `packs/`。

- [ ] **Step 2: 初始化仓库并本地提交**

用 PortableGit 的 `git.exe`：`init -b main`、`config user.name`/`user.email`、`add -A`、`commit`。所有命令用绝对路径调用该 exe。

- [ ] **Step 3: 建远端并推送**

用 PAT 调 GitHub API 建公开仓库（`POST /user/repos`，`auto_init: false`），再 `git remote add origin https://<PAT>@github.com/<login>/dsh-lesson-workbench.git`、`push -u origin main`。推送成功后把 remote URL 改回不含 token 的形式。

PAT 只从环境变量读，**不得**写进任何文件或提交历史。

- [ ] **Step 4: 验证**

用浏览器打开仓库地址，确认 README 渲染、License 识别、文件齐全；把 README 的安装步骤照着走一遍，确认没漏依赖。

- [ ] **Step 5: 提交发布脚本**

```bash
git add scripts/publish.ps1 LICENSE .gitignore && git commit -m "chore: publish script and license" && git push
```
