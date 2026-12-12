# 课程总览与课程级文档 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use subagent-driven-development (recommended) or executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 让课程成为主体：进课程先看到总览仪表盘，四类文档都能有课程级母版，课时级明细保持不变。

**Architecture:** 数据层不动——`artifacts[]` 中 `anchorNodeId === null` 已经是课程级。客户端把一个"课程首页"组件（总览）替换掉现有的 `Portal`，四类文档卡片同时呈现课程级状态与节点级覆盖率；选中课程级文档时右侧渲染单栏 `Editor`，与节点面板共用布局。Host 只补一条测试，无接口变更。

**Tech Stack:** React（`h()` 手写）、esbuild 打包、现有 `LessonService` 命令通道（`call('...')` → `/lesson`）。

**Spec:** `docs/superpowers/specs/2026-12-12-course-overview-design.md`

## Global Constraints

- 不新增 npm 依赖；不新增 Host action。
- 客户端源码在 `src/client.js`（+ `src/RichText.js`），产物 `dist/client.js` 必须重新构建。
- 样式只用 `--dsw-alias-*` / `--lw-*` 令牌，追加到 `client.js` 的 `css` 模板。
- 现有 54 个测试必须保持通过；Host 变更后用插件开关重载（`include:lesson-workbench`）。
- 所有中文文案直接写中文，不引入 i18n key。

## Review Focus

- 空课程（没有任何材料）进总览不能空白，要给"下一步做什么"。
- 已有课程（旧数据、只有课时级文档）进总览不能报错，卡片要显示"未开始"而不是崩溃。
- 课程级文档编辑时切换节点，编辑区不能串内容（key 必须是 artifact.id）。
- 从总览点课时进入节点编辑，返回总览后滚动/选择状态不能残留。
- 资料数量获取失败（目录不存在）不能阻塞总览渲染。

---

### Task 1: 总览页骨架与课程文档卡片

**Files:**
- Modify: `src/client.js`（替换 `Portal` 函数体为 `Overview`，改渲染入口）
- Test: 手动（构建 + 重载后由用户确认）

**Interfaces:**
- Consumes: `course`（含 `nodes`/`artifacts`/`fields`）、`pack`（含 `artifacts[]` 定义）、`progress`、`rows`、`assetsCount`
- Produces: `Overview(props)`，props `{ course, pack, progress, rows, artifacts, assetsCount, onOpenNode, onOpenAssets, onOpenDoc, onCreateDoc }`

- [ ] **Step 1: 新增 `Overview` 组件并替换 `Portal` 的渲染调用**

```js
h(Overview, {
  course, pack, progress, rows,
  artifacts: course.artifacts ?? [],
  assetsCount,
  onOpenNode: selectNode,
  onOpenAssets: () => { setAssetsMode(true); void loadAssets(); },
  onOpenDoc: (artifact) => setArtifactId(artifact.id),
  onCreateDoc: (kind) => void mutate('artifact', { op: 'upsert', kind, anchorNodeId: null }),
})
```

- [ ] **Step 2: 顶部信息条**

一行：`课程名 · 学期`，右侧 `N 任务 · N 课时 · N 学时 · N 份资料`。数字来自 `rows` 与 `progress`，学时用 `progress.hours ?? 0`，资料用 `assetsCount`。

- [ ] **Step 3: 四张课程文档卡片**

对 `pack.artifacts` 每项 `definition`：
- `courseDoc = artifacts.find(a => a.kind === definition.key && a.anchorNodeId == null)`
- `filled = courseDoc ? Object.values(courseDoc.values ?? {}).filter(v => v && v.value !== '' && v.value != null).length : 0`
- `nodeCount = artifacts.filter(a => a.kind === definition.key && a.anchorNodeId != null).length`
- 卡片：标题 `definition.name`，徽章 `课程级`，副行 `filled/sections` 或 `未开始`，第三行 `节点级 N 份`。
- 主操作：无 `courseDoc` → 「新建」调用 `onCreateDoc(definition.key)`；有 → 「打开」调用 `onOpenDoc(courseDoc)`。

- [ ] **Step 4: 构建并自检**

Run: `node scripts/build.mjs`
Expected: 输出 `dist/client.js … KiB`，无报错。

- [ ] **Step 5: Commit**

```bash
git add src/client.js dist/client.js
git commit -m "feat: course overview with course-level document cards"
```

### Task 2: 项目进度与最近编辑

**Files:**
- Modify: `src/client.js`（`Overview` 内追加两块）

**Interfaces:**
- Consumes: `course.nodes`、`course.artifacts`、`updatedAt`
- Produces: 无新接口

- [ ] **Step 1: 项目进度列表**

对 `course.nodes` 每个项目：`total = walk(children).length`，`done = 该项目下课时中锚定了任意 artifact 的数量`，进度条复用 `.lw-track`。

- [ ] **Step 2: 最近编辑**

取 `artifacts` 按 `updatedAt` 倒序前 5 条，显示 `标题 · 层级 · 相对时间`，点击 `onOpenDoc` 或 `onOpenNode(anchorNodeId)`。空则不渲染该块。

- [ ] **Step 3: 构建并自检**

Run: `node scripts/build.mjs`
Expected: 无报错。

- [ ] **Step 4: Commit**

```bash
git add src/client.js dist/client.js
git commit -m "feat: overview shows per-project progress and recent edits"
```

### Task 3: 课程级文档编辑区

**Files:**
- Modify: `src/client.js`（`showPortal` 判定、右侧栏渲染、新增 `CourseDocPanel`）

**Interfaces:**
- Consumes: `artifact`、`pack.artifacts` 定义、`Editor`、`mutate`
- Produces: `CourseDocPanel({ course, artifact, definition, mutate, onBack })`

- [ ] **Step 1: 调整可见性**

中间栏隐藏条件加 `|| Boolean(artifact && !node)`；右侧栏隐藏条件改为 `showPortal || assetsMode || !(node || artifact)`。

- [ ] **Step 2: 渲染 `CourseDocPanel`**

当 `artifact && !node` 时渲染：面包屑 `课程名 / 文档名（课程级）`、`← 总览` 按钮（`onBack` → `setArtifactId(null)`）、`Editor`（`key={artifact.id}`，传 `definition` 与 `mutate`）。

- [ ] **Step 3: 构建并自检**

Run: `node scripts/build.mjs`
Expected: 无报错。

- [ ] **Step 4: Commit**

```bash
git add src/client.js dist/client.js
git commit -m "feat: edit course-level documents from the overview"
```

### Task 4: 层级标识与导航

**Files:**
- Modify: `src/client.js`（页头按钮、材料列表徽章、`NodePanel` 材料行）

**Interfaces:**
- Produces: `levelLabel(node, anchorNodeId)` → `'课程级' | '项目级' | '任务级' | '课时级'`

- [ ] **Step 1: 页头加入「总览」按钮**

`course ? h('button', { className: 'lw-btn lw-btn-ghost', onClick: () => { setNodeId(null); setArtifactId(null); } }, '总览') : null`

- [ ] **Step 2: 材料列表加层级徽章**

在 `NodePanel` 的材料行与课程文档卡片上渲染 `<span className="lw-pill lw-pill-muted">课程级</span>` 等。

- [ ] **Step 3: 构建并自检**

Run: `node scripts/build.mjs`

- [ ] **Step 4: Commit**

```bash
git add src/client.js dist/client.js
git commit -m "feat: label document level everywhere and add an overview button"
```

### Task 5: 课程级文档的服务层测试

**Files:**
- Test: `test/service.test.mjs`

**Interfaces:**
- Consumes: `service.upsertArtifact({ courseId, kind, anchorNodeId: null, baseRevision })`

- [ ] **Step 1: 写失败测试**

```js
test('a course-level artifact is created with a null anchor and leaves node artifacts alone', async () => {
  const { service, courseId, revision } = await freshCourseWithNode();
  const made = await service.upsertArtifact({ courseId, kind: 'plan', anchorNodeId: null, baseRevision: revision });
  assert.equal(made.ok, true);
  const course = made.data;
  const courseLevel = course.artifacts.filter((a) => a.anchorNodeId == null);
  assert.equal(courseLevel.length, 1);
  assert.equal(courseLevel[0].kind, 'plan');
  const nodeLevel = course.artifacts.filter((a) => a.anchorNodeId != null && a.kind === 'plan');
  assert.equal(nodeLevel.length, 0);
});
```

- [ ] **Step 2: 运行并确认失败或暴露真实行为**

Run: `node --test "test/service.test.mjs"`
Expected: PASS（该行为已存在）——若 FAIL，修 `service.upsertArtifact` 使 `anchorNodeId: null` 被保留而不是被赋默认值。

- [ ] **Step 3: 全量测试**

Run: `node --test "test/*.test.mjs"`
Expected: `pass 55`（新增一条）。

- [ ] **Step 4: Commit**

```bash
git add test/service.test.mjs
git commit -m "test: course-level artifacts keep a null anchor"
```

### Task 6: 重载与验收

- [ ] **Step 1: 重载 Host**

`plugin_manager set_plugin target=include:lesson-workbench enabled=false`，再 `enabled=true`。

- [ ] **Step 2: 用工具核对课程级文档可建**

`lesson_workbench action=artifact payload={"courseId":"c-mxk4zxe7k3ho","op":"upsert","kind":"taskbook","anchorNodeId":null}` → `ok:true`。

- [ ] **Step 3: 清理与提交**

删除测试产生的课程级文档（`op:"delete"`），确认 `lesson_workbench action=get` 中 `artifacts` 回到原状。

- [ ] **Step 4: 请用户在面板确认**

进课程 → 总览 → 卡片显示 → 新建实施方案 → 返回课时写教案 → 回总览看覆盖率。
