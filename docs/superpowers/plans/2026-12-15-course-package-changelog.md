# 课程包标准化与变更日志 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use subagent-driven-development (recommended) or executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 让「导出课程包」产出 `course-package/v1` 标准包（manifest + 内容 + 附件 + 累积 changelog），每次导出自动升版并与上次导出 diff；导入时校验并显示版本/变更摘要；旧备份包与旧恢复路径仍然可用。

**Architecture:** 新纯函数模块 `lib/package.js` 负责「课程 → 快照」「快照 diff」「changelog 渲染」「可共享内容」「附件哈希」。`lib/service.js` 的 `backupCourse` / `importedImport` / `importedList` / `importedAdopt` / `restoreBackup` 接入这些函数；`scripts/archive.py` 的 `pack()` 改为「待打包目录已有 manifest.json 就保留它」；`src/client.js` 只改文案与展示。

**Tech Stack:** Node ESM（node:test、node:crypto、fs/promises）+ Python 3 zipfile（`scripts/archive.py`）+ esbuild 客户端打包。

**Spec:** `docs/superpowers/specs/2026-12-15-course-package-changelog-design.md`

## Global Constraints

- 不改整机备份 `backup()` 的格式：没有自带 `manifest.json` 的目录，`archive.py` 仍写原来的默认 manifest。
- 旧备份 zip（`courses/*.json` + `media/<id>/` 布局）必须仍能 `importedImport`，旧备份恢复仍走原逻辑。
- 无新增依赖；host 侧纯 ESM。
- 写盘用原子写（把 `lib/store.js` 的 `atomicWrite` 导出后使用）；导出失败不写 package-state。
- 标准包 `course.json` **不含**：`id`、`revision`、`createdAt`、`updatedAt`、`outlineDraft`、`homework`、`exams`、`teachingClasses`、`origin`、导入元数据。
- 节点对象整对象原样带（`hoursOverride` / `media` / `orphaned` / `objectiveIds` 等都不裁剪）。
- 客户端改动后必须 `node --check src/client.js` + `node scripts/check-scope.mjs`；功能完成后跑 `check-components` + `build` + 全量测试。
- 文档必须同步：`README.md`、`docs/DETAIL.md`、`docs/DATA.md`、`lib/tool.js` 描述字符串；`package.json` 版本 `0.5.2 → 0.6.0`。
- 环境：所有命令在 `D:\deepseek-harness\default-workspace\dsh-edu-three-podium` 下执行（先 `Set-Location` 到该目录）；PATH 里没有 node，用 `$NODE = 'C:\Users\zhujw\.dsh\dsh-runtimes\dsh-primary-runtime\dependencies\node\bin\node.exe'`；测试用
  `& $NODE --test --test-isolation=none "test/*.test.mjs"`（隔离模式 spawn 会被拦）。
- 向后兼容：`backupCourse` 仍返回 `path / files / bytes / courseId / name`；`importedImport` 仍返回 `imported`。

## Review Focus

| # | 输入 / 失败场景 | 期望 | 归属测试 |
|---|---|---|---|
| 1 | 中文/带空格的附件名打包、导入后，`resources[].path` 仍指向真实文件 | 能读到、路径落在 `imported-media/` | Task 4 |
| 2 | manifest 的 `files[].path` 带 `../` 跳出解包目录 | 拒绝（`package-corrupt`），不越界读/写 | Task 4 |
| 3 | 内容没改又导出一次 | 版本仍 +1，changes 全 0，changelog 写「无变化」 | Task 3 |
| 4 | 一个节点同时改名+改正文+改学时 | 只算 **1** 条 `node updated`，changes 列三项 | Task 1 |
| 5 | 只改了 `hoursOverride` / `media` / `orphaned` / `objectiveIds` | 仍报一条节点 updated（相应 change 文案） | Task 1 |

---

### Task 1: `lib/package.js` 快照与 diff 基础

**Files:**
- Create: `lib/package.js`
- Create: `test/package.test.mjs`

**Interfaces (Produces):**
- `PACKAGE_FORMAT = 'course-package/v1'`；`PACKAGE_SPEC_VERSION = 1`
- `sha256Hex(value: string | Buffer) -> string`（小写 hex）
- `stableJson(value) -> string`（对象键递归排序后的 JSON）
- `buildSnapshot(course, attachments = []) -> Snapshot`
- `diffSnapshots(prev: Snapshot | null, next: Snapshot) -> { counts: { added, updated, removed }, entries: Entry[] }`
- `Entry = { kind: 'node'|'artifact'|'assignment'|'field'|'objective'|'attachment', action: 'added'|'removed'|'updated', id: string|null, label: string, changes?: string[] }`

**Snapshot 结构（精确字段名）：**

```js
{
  fields: { ...course.fields },
  objectives: [ ...(course.objectives ?? []) ],
  artifactNames: { ...(course.artifactNames ?? {}) },
  nodes: [ { id, parentId, title, levelKey, hours, hoursOverride, contentHash,
             resources: [basename...排序], media: [basename...排序], orphaned: boolean, extraHash } ], // 先序
  artifacts: [ { id, kind, anchorNodeId, title, status, valuesHash } ],
  assignments: [ { id, title, questionCount, questionsHash } ],
  attachments: [ { name, sha256, bytes } ]   // 入参原样，按 name 排序
}
```

- `parentId` 根层为 `null`；`contentHash = sha256Hex(stableJson([node.content ?? '', node.contentHtml ?? '']))`
- `valuesHash = sha256Hex(stableJson(artifact.values ?? {}))`；`questionsHash = sha256Hex(stableJson(a.questions ?? []))`
- `extraHash` = 节点上除去 `id/title/levelKey/order/hours/hoursOverride/content/contentHtml/resources/media/orphaned/children` 之外字段的 `sha256Hex(stableJson(rest))`。
- `hours` = 数值或 `null`；`hoursOverride` = 数值或 `null`；`orphaned` = `node.orphaned === true`。

**diff 规则：**

- `prev == null` → `{ counts: {added:0,updated:0,removed:0}, entries: [] }`。
- node 新增 → `{kind:'node', action:'added', id, label: title || '（未命名）'}`；删除 → 只记**最上面**那个被删的根节点（祖先也被删的不再单独记），若子树有 N 个后代则 `changes: ['含 N 个子节点']`；共同 id → 比较 `title/contentHash/hours/hoursOverride/parentId/resources/media/orphaned/extraHash`，有差就一条 updated，`changes` 顺序固定为：
  - `改名 旧→新`、`正文`、`学时 旧→新`、`学时覆盖 旧或'无'→新或'无'`、`上级 新父标题或'顶层'`
  - `附件 ${added.map(n=>'+'+n).concat(removed.map(n=>'-'+n)).join(' ')}`、`素材 …同样…`、`超出学时`、`其他字段`
  - `label` 用 next 的 title。
- 排序：对每个父节点（含顶层 `null`）取「两边都在该父节点下的共同 id」，比较相对顺序；不同则加 **1 条** `{kind:'node', action:'updated', id: 父 id 或 null, label: 父有 id ? '「'+父title+'」下的节点顺序' : '顶层节点顺序', changes: ['排序调整']}`。增删造成的 order 数值平移不产生条目；换父由「上级」entry 代表。
- 附件：`attachments` 按 name 比，新增/删除/同 name sha256 变 → `kind:'attachment'`, `id = name`, `label = name`, updated 的 `changes: ['文件内容修改']`。
- `fields`：并集 key，变了 → `{kind:'field', action:'updated', id:key, label:'课程字段：'+key, changes:[`${旧 ?? '（空）'}→${新 ?? '（空）'}`]}`。
- `artifactNames`：变了 → `{kind:'field', action:'updated', id:'artifactNames.'+key, label:'课程文档名：'+key, changes:[`${旧 ?? ''}→${新 ?? ''}`]}`。
- `objectives`：`stableJson` 不同 → `{kind:'objective', action:'updated', id:null, label:'课程目标', changes:['已修改']}`。
- `artifacts`：按 id 增删；updated 的 changes 可能为 `改名 旧→新`、`状态 旧→新`、`内容`（valuesHash 变）、`归属`（kind/anchorNodeId 变）。
- `assignments`（= `assignmentLibrary`）：按 id 增删；updated 的 changes 可能为 `改名 旧→新`、`题目数 旧→新`、`题目`（questionsHash 变）。
- `counts` 一律用 `entries` 按 action 计数（多字段变化仍只算 1 个 updated）。

- [ ] **Step 1: 写失败测试** `test/package.test.mjs`

```js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PACKAGE_FORMAT, PACKAGE_SPEC_VERSION, sha256Hex, buildSnapshot, diffSnapshots } from '../lib/package.js';

const mkNode = (id, patch = {}) => ({ id, levelKey: 'section', title: id, order: 1, children: [], ...patch });
const mkCourse = (nodes, patch = {}) => ({
  fields: { name: 'C语言程序设计', teacher: '朱建武', term: '2026-2027第一学期' },
  objectives: [], nodes, artifacts: [], assignmentLibrary: [], artifactNames: {}, ...patch,
});
const countsOf = (entries) => ({
  added: entries.filter((e) => e.action === 'added').length,
  updated: entries.filter((e) => e.action === 'updated').length,
  removed: entries.filter((e) => e.action === 'removed').length,
});

test('package identity and sha256Hex', () => {
  assert.equal(PACKAGE_FORMAT, 'course-package/v1');
  assert.equal(PACKAGE_SPEC_VERSION, 1);
  assert.equal(sha256Hex('abc'), 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
});

test('no previous snapshot → no entries', () => {
  assert.deepEqual(diffSnapshots(null, buildSnapshot(mkCourse([mkNode('a')]))), {
    counts: { added: 0, updated: 0, removed: 0 }, entries: [],
  });
});

test('node add / rename / content / hours are diffed by stable id (one entry per node)', () => {
  const before = buildSnapshot(mkCourse([mkNode('a', { title: '旧名', content: '旧', hours: 1 })]));
  const after = buildSnapshot(mkCourse([mkNode('a', { title: '新名', content: '新', hours: 2 }), mkNode('b')]));
  const d = diffSnapshots(before, after);
  const upd = d.entries.find((e) => e.kind === 'node' && e.action === 'updated' && e.id === 'a');
  assert.deepEqual(upd.changes, ['改名 旧名→新名', '正文', '学时 1→2']);
  assert.equal(upd.label, '新名');
  assert.equal(d.counts.added, 1);
  assert.equal(d.counts.updated, 1);
  assert.deepEqual(d.counts, countsOf(d.entries));
});

test('removing a subtree reports only the top removed node with its child count', () => {
  const before = buildSnapshot(mkCourse([{ ...mkNode('c'), children: [mkNode('x'), { ...mkNode('p'), children: [mkNode('q')] }] }]));
  const d = diffSnapshots(before, buildSnapshot(mkCourse([])));
  assert.equal(d.counts.removed, 1);
  assert.deepEqual(d.entries[0], { kind: 'node', action: 'removed', id: 'c', label: 'c', changes: ['含 3 个子节点'] });
});

test('resource, media, orphaned and extra-field changes are named in the node changes list', () => {
  const before = buildSnapshot(mkCourse([mkNode('a', { resources: [{ path: 'C:\\x\\a.txt' }], media: [{ path: 'C:\\x\\v.mp4' }] })]));
  const after = buildSnapshot(mkCourse([mkNode('a', {
    resources: [{ path: 'D:\\y\\a.txt' }, { path: 'D:\\y\\b.txt' }],
    media: [{ path: 'C:\\x\\w.mp4' }], orphaned: true, objectiveIds: ['o2'],
  })]));
  const upd = diffSnapshots(before, after).entries.find((e) => e.action === 'updated');
  assert.deepEqual(upd.changes, ['附件 +b.txt', '素材 +w.mp4 -v.mp4', '超出学时', '其他字段']);
  const extraOnly = diffSnapshots(
    buildSnapshot(mkCourse([mkNode('a', { objectiveIds: ['o1'] })])),
    buildSnapshot(mkCourse([mkNode('a', { objectiveIds: ['o2'] })])),
  );
  assert.ok(extraOnly.entries[0].changes.includes('其他字段'));
  const hoursOverride = diffSnapshots(
    buildSnapshot(mkCourse([mkNode('a', { hours: 2 })])),
    buildSnapshot(mkCourse([mkNode('a', { hours: 2, hoursOverride: 3 })])),
  );
  assert.deepEqual(hoursOverride.entries[0].changes, ['学时覆盖 无→3']);
});

test('sibling reorder is one entry per parent; inserting a sibling is not reorder noise', () => {
  const base = { ...mkNode('p'), children: [mkNode('a'), mkNode('b')] };
  const before = buildSnapshot(mkCourse([base]));
  const swapped = buildSnapshot(mkCourse([{ ...mkNode('p'), children: [mkNode('b'), mkNode('a')] }]));
  const d = diffSnapshots(before, swapped);
  assert.equal(d.entries.length, 1);
  assert.deepEqual(d.entries[0], { kind: 'node', action: 'updated', id: 'p', label: '「p」下的节点顺序', changes: ['排序调整'] });
  const topBefore = buildSnapshot(mkCourse([mkNode('a'), mkNode('b')]));
  const topAfter = buildSnapshot(mkCourse([mkNode('b'), mkNode('a')]));
  assert.equal(diffSnapshots(topBefore, topAfter).entries[0].label, '顶层节点顺序');
  const inserted = buildSnapshot(mkCourse([mkNode('a'), mkNode('n'), mkNode('b')]));
  assert.equal(diffSnapshots(topBefore, inserted).entries.some((e) => e.changes?.includes('排序调整')), false);
});

test('attachments diff by name and content hash', () => {
  const one = buildSnapshot(mkCourse([]), [{ name: 'x.txt', sha256: '1', bytes: 1 }]);
  const two = buildSnapshot(mkCourse([]), [{ name: 'x.txt', sha256: '2', bytes: 2 }, { name: 'y.txt', sha256: '2', bytes: 2 }]);
  const d = diffSnapshots(one, two);
  assert.deepEqual(d.counts, { added: 1, updated: 1, removed: 0 });
  assert.ok(d.entries.some((e) => e.kind === 'attachment' && e.action === 'added' && e.label === 'y.txt'));
  assert.ok(d.entries.some((e) => e.kind === 'attachment' && e.action === 'updated' && e.label === 'x.txt'));
});

test('course fields, artifactNames, objectives, artifacts and assignments produce entries', () => {
  const base = mkCourse([mkNode('a')], { artifactNames: { plan: '实施方案' } });
  const before = buildSnapshot(base);
  const after = buildSnapshot({
    ...base,
    fields: { ...base.fields, teacher: '张三' },
    objectives: ['目标1'],
    artifactNames: { plan: '教学实施方案' },
    artifacts: [{ id: 'ar1', kind: 'plan', anchorNodeId: null, title: '方案', status: 'draft', values: { goals: 'x' } }],
    assignmentLibrary: [{ id: 'as1', title: '第1章作业', questions: [{ id: 'q1' }] }],
  });
  const d = diffSnapshots(before, after);
  assert.ok(d.entries.some((e) => e.kind === 'field' && e.id === 'teacher' && e.label === '课程字段：teacher'));
  assert.ok(d.entries.some((e) => e.kind === 'field' && e.id === 'artifactNames.plan' && e.changes[0] === '实施方案→教学实施方案'));
  assert.ok(d.entries.some((e) => e.kind === 'objective' && e.action === 'updated' && e.id === null));
  assert.ok(d.entries.some((e) => e.kind === 'artifact' && e.action === 'added' && e.id === 'ar1'));
  assert.ok(d.entries.some((e) => e.kind === 'assignment' && e.action === 'added' && e.id === 'as1'));
  assert.deepEqual(d.counts, countsOf(d.entries));
});
```

- [ ] **Step 2: 跑测试确认失败**

```powershell
& $NODE --test --test-isolation=none test/package.test.mjs
```

Expected: FAIL（找不到 `../lib/package.js`）。

- [ ] **Step 3: 实现 `lib/package.js` 的常量、sha256Hex、stableJson、buildSnapshot、diffSnapshots**

按上面的快照结构与 diff 规则实现。要点：遍历 `course.nodes` 先序并在遍历时带 `parentId`；删节点要按先序找最上面（祖先不在 prev 的 not-in-next 集合里的）那个删根；`changes` 数组顺序按上面列表顺序拼；`counts` 最后从 entries 数出来。

- [ ] **Step 4: 重跑测试到全绿**

```powershell
& $NODE --test --test-isolation=none test/package.test.mjs
```

Expected: PASS。

- [ ] **Step 5: 提交**

```powershell
git add lib/package.js test/package.test.mjs docs/superpowers/specs/2026-12-15-course-package-changelog-design.md docs/superpowers/plans/2026-12-15-course-package-changelog.md
git commit -m "feat: add course package snapshot and diff primitives"
```

---

### Task 2: 可共享内容、附件哈希、changelog 渲染

**Files:**
- Modify: `lib/package.js`
- Modify: `test/package.test.mjs`

**Interfaces (Produces):**
- `buildCourseContent(course) -> { schema, packId, fields, objectives, nodes, artifacts, assignmentLibrary, artifactNames }`（白名单，节点对象原样）
- `collectAttachments(mediaDir) -> Promise<[{ name, sha256, bytes }]>`（只列文件，按 name 排序；目录不存在 → `[]`）
- `renderChangelog({ courseName, history }) -> string`；`history = [{ version, at, counts: {added,updated,removed}, entries }]`

**渲染规则（精确）：** 标题 `# 课程包变更日志 · <课程名>`（空名用 `未命名课程`）；每个版本倒序一节
`## 第 N 版 · <at>`；第 1 版写 `首次导出`；其它版写 `比上一版：新增 a · 修改 u · 删除 r`（全 0 时写 `比上一版：无变化`）；
按 action 分组，依次 `### 新增` / `### 修改` / `### 删除`；每行 `- <label>`，updated 有 changes 时 `- <label>：<changes.join('、')>`；空组不写。

- [ ] **Step 1: 追加失败测试**到 `test/package.test.mjs`，并把 import 行补上 `buildCourseContent, collectAttachments, renderChangelog`，再加 `fs / os / path / fileURLToPath`：

```js
test('buildCourseContent keeps node fields wholesale and drops deployment-only data', () => {
  const node = mkNode('a', { hours: 2, hoursOverride: 3, content: '正文', contentHtml: '<p>正文</p>',
    resources: [{ path: 'C:\\m\\a.txt' }], media: [{ kind: 'video', path: 'C:\\m\\v.mp4' }],
    orphaned: true, objectiveIds: ['o'], custom: 'keep' });
  const course = {
    id: 'c1', revision: 7, packId: 'undergrad-lecture', fields: { name: 'C语言' }, objectives: ['o'],
    nodes: [node], artifacts: [], assignmentLibrary: [], artifactNames: { plan: '实施方案' },
    teachingClasses: [{ id: 'tc' }], homework: [{ id: 'hw' }], exams: [], outlineDraft: {}, origin: {}, updatedAt: 'x',
  };
  const content = buildCourseContent(course);
  assert.equal(content.schema, PACKAGE_FORMAT);
  assert.deepEqual(Object.keys(content).sort(), ['artifactNames', 'artifacts', 'assignmentLibrary', 'fields', 'nodes', 'objectives', 'packId', 'schema']);
  assert.equal(content.nodes[0].hoursOverride, 3);
  assert.equal(content.nodes[0].media.length, 1);
  assert.equal(content.nodes[0].orphaned, true);
  assert.equal(content.nodes[0].objectiveIds[0], 'o');
  assert.equal(content.nodes[0].custom, 'keep');
  assert.equal('teachingClasses' in content, false);
  assert.equal('homework' in content, false);
});

test('collectAttachments hashes every media file sorted, and tolerates a missing directory', async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'lw-pkg-att-'));
  await fs.writeFile(path.join(dir, 'b.txt'), 'world');
  await fs.writeFile(path.join(dir, 'a.txt'), 'hello');
  const out = await collectAttachments(dir);
  assert.deepEqual(out.map((a) => a.name), ['a.txt', 'b.txt']);
  assert.equal(out[0].sha256, sha256Hex('hello'));
  assert.equal(out[0].bytes, 5);
  assert.deepEqual(await collectAttachments(path.join(dir, 'missing')), []);
});

test('renderChangelog lists versions newest-first with grouped changes', () => {
  const text = renderChangelog({ courseName: 'C语言程序设计', history: [
    { version: 1, at: '2026-12-14T02:00:00.000Z', counts: { added: 0, updated: 0, removed: 0 }, entries: [] },
    { version: 2, at: '2026-12-15T04:00:00.000Z', counts: { added: 1, updated: 1, removed: 1 }, entries: [
      { kind: 'node', action: 'added', id: 'n2', label: '第2章' },
      { kind: 'node', action: 'updated', id: 'n1', label: '1.1', changes: ['正文', '学时 1→2'] },
      { kind: 'node', action: 'removed', id: 'n3', label: '旧节' },
    ] },
  ] });
  assert.ok(text.indexOf('第 2 版') < text.indexOf('第 1 版'));
  assert.ok(text.includes('## 第 2 版 · 2026-12-15T04:00:00.000Z'));
  assert.ok(text.includes('比上一版：新增 1 · 修改 1 · 删除 1'));
  assert.ok(text.includes('### 新增\n- 第2章'));
  assert.ok(text.includes('- 1.1：正文、学时 1→2'));
  assert.ok(text.includes('首次导出'));
  const unchanged = renderChangelog({ courseName: 'x', history: [
    { version: 1, at: 't', counts: { added: 0, updated: 0, removed: 0 }, entries: [] },
    { version: 2, at: 't2', counts: { added: 0, updated: 0, removed: 0 }, entries: [] },
  ] });
  assert.ok(unchanged.includes('比上一版：无变化'));
  assert.ok(renderChangelog({ courseName: '', history: [] }).includes('未命名课程'));
});
```

- [ ] **Step 2: 跑测试确认失败**（新导出还不存在）

- [ ] **Step 3: 实现三个函数**（`collectAttachments` 用 `fs.readdir(dir, { withFileTypes: true })` + `fs.readFile` + `sha256Hex`；`buildCourseContent` 节点数组直接带引用即可）

- [ ] **Step 4: 跑测试到全绿**，`node --check lib/package.js`。

- [ ] **Step 5: 提交** `git add lib/package.js test/package.test.mjs && git commit -m "feat: render package changelog and shareable content"`

---

### Task 3: archive.py 保留自带 manifest + `backupCourse` 产出 v1 包

**Files:**
- Modify: `scripts/archive.py`
- Modify: `lib/store.js`（把 `async function atomicWrite` 改成 `export async function atomicWrite`）
- Modify: `lib/service.js`（imports + `backupCourse`）
- Create: `test/package-service.test.mjs`（共享 helper + 本任务 3 个测试）

**Interfaces (Consumes):** Task 1–2 的 `PACKAGE_FORMAT / PACKAGE_SPEC_VERSION / buildSnapshot / diffSnapshots / buildCourseContent / collectAttachments / renderChangelog / sha256Hex`，`atomicWrite`。
**Produces:** `backupCourse({ courseId }) -> ok({ path, files, bytes, courseId, name, format, version, counts, changes })`；`dataRoot/package-state/<courseId>.json`。

**archive.py：** 把无条件写默认 manifest 改成：

```python
        if not os.path.exists(os.path.join(root, MANIFEST)):
            manifest = { ...原来的那个 dict... }
            zf.writestr(MANIFEST, json.dumps(manifest, ensure_ascii=False, indent=2))
```

（后面遍历里 `if relpath == MANIFEST: continue` 不变——即不重复写进 entries，但保留自带的 manifest。）

**`backupCourse` 流程（精确字段）：**

1. `course = await this.store.readCourse(courseId)`；`pack = await this.#pack(course.packId)`。
2. `statePath = path.join(this.dataRoot, 'package-state', courseId + '.json')`；尝试 `JSON.parse(await fs.readFile(statePath,'utf8'))`，拿不到或解析失败 → `null`（看作用户首次导出）。
3. `packageId = prev?.packageId ?? newId('pkg')`；`version = (prev?.version ?? 0) + 1`；`now = new Date().toISOString()`。
4. `attachments = await collectAttachments(path.join(this.dataRoot, 'media', courseId))`；`snapshot = buildSnapshot(course, attachments)`；`{ counts, entries } = diffSnapshots(prev?.snapshot ?? null, snapshot)`；
   `history = [...(prev?.history ?? []), { version, at: now, counts, entries }]`。
5. `stats = { nodes: snapshot.nodes.length, hours: courseHours(pack, course), attachments: attachments.length, assignments: snapshot.assignments.length }`。
6. 临时目录写：`course.json`（`buildCourseContent(course)`，2 空格缩进 + `\n`）、`changelog.md`（`renderChangelog({ courseName: course.fields?.name ?? '', history })`）、`changes.json`（`{ from: version === 1 ? null : version - 1, to: version, at: now, counts, entries }`）、`attachments/<name>`（从 media 目录 copyFile）。
7. `files` 数组：对 `course.json`、`changelog.md`、`changes.json` 与每个 `attachments/<name>` 读字节得 `{ path: 用 / 的相对路径, bytes, sha256: sha256Hex(buf) }`。
8. `manifest.json`（2 空格缩进）：

```json
{
  "format": "course-package/v1", "specVersion": 1,
  "app": "dsh-edu-three-podium", "appVersion": "<package.json version>",
  "packageId": "...", "version": 1, "exportedAt": "...",
  "course": { "id": "...", "name": "...", "teacher": "...", "term": "...", "packId": "..." },
  "counts": { "nodes": 0, "hours": 0, "attachments": 0, "assignments": 0 },
  "changes": { "from": null, "to": 1, "added": 0, "updated": 0, "removed": 0 },
  "files": [ { "path": "course.json", "bytes": 0, "sha256": "..." } ]
}
```

9. 输出到 `dataRoot/backups/三尺讲台-<课程名去非法字符、截 60>-v<version>-<YYYY-MM-DD-HH-mm>.zip`，`#runArchive(['pack', stage, target])`。
10. **成功打包后** `atomicWrite(statePath, JSON.stringify({ courseId, packageId, version, exportedAt: now, snapshot, history }, null, 2) + '\n')`。
11. `finally` 删临时目录；返回 `ok({ path, files: packed.files, bytes: packed.bytes, courseId, name, format: PACKAGE_FORMAT, version, counts: stats, changes: { from: version === 1 ? null : version - 1, to: version, ...counts } })`。
12. `includeVersions` 参数弃用（忽略；UI 不再传）。

**测试 helper（`test/package-service.test.mjs` 顶部，Task 3–5 共用）：**

```js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { Store } from '../lib/store.js';
import { LessonService } from '../lib/service.js';
import { sha256Hex } from '../lib/package.js';

const bundleDir = fileURLToPath(new URL('..', import.meta.url));
const execFileAsync = promisify(execFile);
let pythonPath;
async function python() {
  if (pythonPath) return pythonPath;
  const candidates = [process.env.DSH_PYTHON, 'python', 'python3'].filter(Boolean);
  try {
    const base = path.join(os.homedir(), '.dsh', 'dsh-runtimes');
    for (const dir of await fs.readdir(base)) {
      candidates.push(path.join(base, dir, 'dependencies', 'python', 'python.exe'));
    }
  } catch {}
  for (const candidate of candidates) {
    try { await execFileAsync(candidate, ['-c', 'print(1)']); return (pythonPath = candidate); } catch {}
  }
  throw new Error('python unavailable');
}
async function unzipTo(archive, dest) {
  await execFileAsync(await python(), [path.join(bundleDir, 'scripts', 'archive.py'), 'unpack', archive, dest]);
  return dest;
}
async function zipFrom(dir, out) {
  await execFileAsync(await python(), [path.join(bundleDir, 'scripts', 'archive.py'), 'pack', dir, out]);
  return out;
}
async function freshService() {
  const dataRoot = await fs.mkdtemp(path.join(os.tmpdir(), 'lw-pkg-svc-'));
  const service = new LessonService({ store: new Store({ dataRoot }), bundleDir, dataRoot });
  await service.init();
  return { service, dataRoot };
}
async function seedCourse(service) {
  const { data: course } = await service.createCourse({
    packId: 'undergrad-lecture', fields: { name: 'C语言程序设计', term: '2026-2027第一学期' },
  });
  return course;
}
/* 建一门带 1 章 / 1 节(含正文、媒体附件) / 1 个班级 的课，返回 { course, sectionId, chapterId } */
async function seedExportableCourse(service) { /* 按下面测试里同样的手法创建，复用它 */ }
```

- [ ] **Step 1: 写 3 个失败测试**（先加 helper + 下面测试；`seedExportableCourse` 可以先在测试里内联）

```js
test('backupCourse writes course-package/v1 with manifest, content, attachments and changelog', async () => {
  const { service } = await freshService();
  const course = await seedCourse(service);
  const c1 = await service.addNode({ courseId: course.id, parentId: null, title: '第1章 概述', baseRevision: course.revision });
  const chapter = c1.data.nodes[0];
  const c2 = await service.addNode({ courseId: course.id, parentId: chapter.id, title: '1.1 C语言简介', hours: 2, baseRevision: c1.data.revision });
  const section = c2.data.nodes[0].children[0];
  const media = await service.mediaImport({ courseId: course.id, fileName: '第1章 讲义.txt', base64: Buffer.from('hello').toString('base64') });
  const c3 = await service.updateNode({ courseId: course.id, nodeId: section.id,
    patch: { content: '正文', resources: [{ id: 'r-1', name: '讲义.txt', path: media.data.path, kind: 'file' }] }, baseRevision: c2.data.revision });
  await service.addTeachingClass({ courseId: course.id, name: '软件2601', baseRevision: c3.data.revision });

  const exported = await service.backupCourse({ courseId: course.id });
  assert.equal(exported.ok, true, exported.message);
  assert.equal(exported.data.format, 'course-package/v1');
  assert.equal(exported.data.version, 1);
  assert.deepEqual(exported.data.changes, { from: null, to: 1, added: 0, updated: 0, removed: 0 });

  const tmp = await fs.mkdtemp(path.join(os.tmpdir(), 'lw-pkg-unzip-'));
  await unzipTo(exported.data.path, tmp);
  const manifest = JSON.parse(await fs.readFile(path.join(tmp, 'manifest.json'), 'utf8'));
  assert.equal(manifest.format, 'course-package/v1');
  assert.equal(manifest.specVersion, 1);
  assert.equal(manifest.version, 1);
  assert.equal(manifest.course.id, course.id);
  assert.equal(manifest.counts.nodes, 2);
  assert.equal(manifest.counts.hours, 2);
  assert.equal(manifest.counts.attachments, 1);
  assert.equal(manifest.files.some((f) => f.path === 'manifest.json'), false);
  for (const file of manifest.files) {
    const bytes = await fs.readFile(path.join(tmp, file.path));
    assert.equal(bytes.length, file.bytes, file.path);
    assert.equal(sha256Hex(bytes), file.sha256, file.path);
  }
  const content = JSON.parse(await fs.readFile(path.join(tmp, 'course.json'), 'utf8'));
  assert.equal(content.schema, 'course-package/v1');
  assert.equal(content.nodes[0].children[0].content, '正文');
  assert.equal('teachingClasses' in content, false);
  assert.equal('homework' in content, false);
  assert.equal('revision' in content, false);
  assert.equal((await fs.readdir(path.join(tmp, 'attachments'))).length, 1);
  assert.ok((await fs.readFile(path.join(tmp, 'changelog.md'), 'utf8')).includes('首次导出'));
  assert.ok(await fs.stat(path.join(tmp, 'changes.json')));
});

test('re-export bumps version, diffs against the last snapshot and accumulates the changelog', async () => {
  const { service } = await freshService();
  const course = await seedCourse(service);
  const c1 = await service.addNode({ courseId: course.id, parentId: null, title: '第1章 旧名', baseRevision: course.revision });
  const first = await service.backupCourse({ courseId: course.id });
  assert.equal(first.data.version, 1);

  const c2 = await service.updateNode({ courseId: course.id, nodeId: c1.data.nodes[0].id,
    patch: { title: '第1章 新名', content: '新的正文' }, baseRevision: c1.data.revision });
  const c3 = await service.appendNode({ courseId: course.id, nodeId: c1.data.nodes[0].id, title: '第2章 新增', baseRevision: c2.data.revision });
  const second = await service.backupCourse({ courseId: course.id });
  assert.equal(second.data.version, 2);
  assert.deepEqual(second.data.changes, { from: 1, to: 2, added: 1, updated: 1, removed: 0 });

  const tmp = await fs.mkdtemp(path.join(os.tmpdir(), 'lw-pkg-unzip2-'));
  await unzipTo(second.data.path, tmp);
  const log = await fs.readFile(path.join(tmp, 'changelog.md'), 'utf8');
  assert.ok(log.includes('第 2 版'));
  assert.ok(log.includes('第 1 版'));
  assert.ok(log.includes('- 第1章 新名：改名 第1章 旧名→第1章 新名、正文'));
  assert.ok(!log.includes('排序调整'));
  const changes = JSON.parse(await fs.readFile(path.join(tmp, 'changes.json'), 'utf8'));
  assert.equal(changes.from, 1);
  assert.equal(changes.to, 2);
  assert.equal(changes.entries.some((e) => e.changes?.includes('排序调整')), false);

  const third = await service.backupCourse({ courseId: course.id });
  assert.deepEqual(third.data.changes, { from: 2, to: 3, added: 0, updated: 0, removed: 0 });
  const tmp3 = await fs.mkdtemp(path.join(os.tmpdir(), 'lw-pkg-unzip3-'));
  await unzipTo(third.data.path, tmp3);
  assert.ok((await fs.readFile(path.join(tmp3, 'changelog.md'), 'utf8')).includes('比上一版：无变化'));
});

test('package-state persists the snapshot and history per course', async () => {
  const { service, dataRoot } = await freshService();
  const course = await seedCourse(service);
  await service.backupCourse({ courseId: course.id });
  const state = JSON.parse(await fs.readFile(path.join(dataRoot, 'package-state', `${course.id}.json`), 'utf8'));
  assert.equal(state.version, 1);
  assert.ok(state.packageId.startsWith('pkg-'));
  assert.ok(Array.isArray(state.snapshot.nodes));
  assert.equal(state.history.length, 1);
});
```

- [ ] **Step 2: 跑测试确认失败**（backupCourse 还不返回 format；archive.py 会覆盖 manifest）

- [ ] **Step 3: 改 `archive.py` + `store.js` + `service.js` 的 backupCourse（重复第 5 步后清理 temp 目录；`appVersion` 读 `path.join(this.bundleDir,'package.json')` 的 `version`，读不到用 `''`）**

- [ ] **Step 4: 跑新测试 + 既有 service 测试全绿**

```powershell
& $NODE --test --test-isolation=none test/package.test.mjs test/package-service.test.mjs test/service.test.mjs
```

- [ ] **Step 5: 提交** `git add ... && git commit -m "feat: export course packages as course-package/v1 with changelog"`

---

### Task 4: 导入 v1（校验）、`importedList` 摘要、`importedAdopt` 清理

**Files:**
- Modify: `lib/service.js`
- Modify: `test/package-service.test.mjs`

**新私有 helper（`lib/service.js` 内）：**

```
async #readV1Package(tmp) -> { manifest, content }
```
- 读 `tmp/manifest.json`；`files` 必须是数组，否则 throw `{code:'package-corrupt'}`。
- 对每个 `files[]`：`rel = String(f.path ?? '')`；`full = path.resolve(tmp, rel)`；若 `full !== path.resolve(tmp)` 且不以 `path.resolve(tmp) + path.sep` 开头 → 抛 `package-corrupt`（`课程包校验失败：<rel> 路径非法`）。
- 读文件（缺 → `package-corrupt` `课程包校验失败：缺少 <rel>`）；`buf.length !== f.bytes` 或 `sha256Hex(buf) !== f.sha256` → `package-corrupt` `课程包校验失败：<rel> 与清单不符（可能传输损坏或被改过）`。
- 读 `tmp/course.json` 并 `JSON.parse`；`Array.isArray(content.nodes)` 不成立 → `package-corrupt` `课程包校验失败：course.json 没有 nodes`。
- 返回。

**`importedImport`：** 解包后查 `tmp/manifest.json` 能不能 JSON.parse 且 `.format === PACKAGE_FORMAT`：
- 是 → 走 v1：
  - `{ manifest, content } = await this.#readV1Package(tmp)`；`now`；`id = 'imp-' + Date.now().toString(36) + random`（沿用现在生成 imp id 的写法）；
  - `record = { ...content, id, importedAt: now, importedFrom: path.basename(resolved), originId: manifest.course?.id ?? '', homework: [], exams: [], teachingClasses: [], revision: 0, packageMeta: { format: PACKAGE_FORMAT, packageId: manifest.packageId, version: manifest.version, exportedAt: manifest.exportedAt, changes: manifest.changes ?? null } }`（content 里的 `schema` 可保留）；
  - 附件：`tmp/attachments/*` → `dataRoot/imported-media/<id>/`（copyFile），再把 `record.nodes` 的 **`resources[].path` 与 `media[].path`** 按 `path.basename(...)` 命中刚拷的文件时重指到 `imported-media/<id>/<basename>`（递归 children）；没命中的保持原样。
  - 写 `imported/<id>.json`；`packages.push({ name: manifest.course?.name ?? '', version: manifest.version, added: manifest.changes?.added ?? 0, updated: manifest.changes?.updated ?? 0, removed: manifest.changes?.removed ?? 0 })`；`imported += 1`。
- 否 → 走原来的 `courses/*.json` 逻辑完全不动。
- 返回值：`ok({ imported, packages })`（`imported` 原样保留）。

**`importedList`：** 每项在原有字段基础上加（只有 raw.packageMeta 存在时）：
`version: meta.version, packageId: meta.packageId, exportedAt: meta.exportedAt, changes: meta.changes`。

**`importedAdopt`：** 生成 `course` 对象时：`teachingClasses: []`（现有只清了 homework / exams）；`origin.packageVersion = raw.packageMeta?.version`（有才加）；**不把** `packageMeta / importedAt / importedFrom / originId` 带进采用后的课程（构造时 delete 或不解构进去）。

- [ ] **Step 1: 追加失败测试**

```js
test('importedImport validates a v1 package, keeps packageMeta, repoints attachments, and adopt clears teaching records', async () => {
  const { service: sender } = await freshService();
  const course = await seedCourse(sender);
  const c1 = await sender.addNode({ courseId: course.id, parentId: null, title: '第1章', baseRevision: course.revision });
  const c2 = await sender.addNode({ courseId: course.id, parentId: c1.data.nodes[0].id, title: '1.1', hours: 1, baseRevision: c1.data.revision });
  const section = c2.data.nodes[0].children[0];
  const media = await sender.mediaImport({ courseId: course.id, fileName: '第1章 讲义 资料.txt', base64: Buffer.from('hello').toString('base64') });
  const c3 = await sender.updateNode({ courseId: course.id, nodeId: section.id,
    patch: { resources: [{ id: 'r1', name: '讲义', path: media.data.path, kind: 'file' }] }, baseRevision: c2.data.revision });
  await sender.addTeachingClass({ courseId: course.id, name: '软件2601', baseRevision: c3.data.revision });
  const exported = await sender.backupCourse({ courseId: course.id });

  const { service: learner } = await freshService();
  const imported = await learner.importedImport({ archivePath: exported.data.path });
  assert.equal(imported.ok, true, imported.message);
  assert.equal(imported.data.imported, 1);
  assert.equal(imported.data.packages[0].version, 1);
  const list = await learner.importedList();
  const item = list.data.items[0];
  assert.equal(item.version, 1);
  assert.equal(item.changes.added >= 0, true);
  const got = await learner.importedGet({ importedId: item.id });
  const record = got.data.course;
  assert.equal(record.packageMeta.version, 1);
  assert.deepEqual(record.teachingClasses, []);
  const resPath = record.nodes[0].children[0].resources[0].path;
  assert.ok(resPath.includes('imported-media'));
  assert.ok((await fs.stat(resPath)).size > 0);
  const adopted = await learner.importedAdopt({ importedId: item.id });
  assert.equal(adopted.ok, true, adopted.message);
  const after = await learner.getCourse({ courseId: adopted.data.courseId });
  assert.deepEqual(after.data.course.teachingClasses, []);
  assert.deepEqual(after.data.course.homework, []);
  assert.deepEqual(after.data.course.exams, []);
  assert.equal(after.data.course.origin.packageVersion, 1);
  assert.equal('packageMeta' in after.data.course, false);
});

test('tampered or escaping manifests are refused without changing imported/', async () => {
  const { service: sender } = await freshService();
  const course = await seedCourse(sender);
  const exported = await sender.backupCourse({ courseId: course.id });
  const tmp = await fs.mkdtemp(path.join(os.tmpdir(), 'lw-pkg-tamper-'));
  await unzipTo(exported.data.path, tmp);
  await fs.appendFile(path.join(tmp, 'course.json'), ' ');
  const tampered = await zipFrom(tmp, path.join(os.tmpdir(), `lw-tampered-${Date.now()}.zip`));
  const { service: learner } = await freshService();
  const before = await learner.importedList();
  const bad = await learner.importedImport({ archivePath: tampered });
  assert.equal(bad.ok, false);
  assert.equal(bad.code, 'package-corrupt');
  assert.match(bad.message, /course\.json/);
  assert.equal((await learner.importedList()).data.items.length, before.data.items.length);

  const tmp2 = await fs.mkdtemp(path.join(os.tmpdir(), 'lw-pkg-escape-'));
  await unzipTo(exported.data.path, tmp2);
  await fs.writeFile(path.join(os.tmpdir(), 'escape-ok.txt'), 'x');
  const manifest = JSON.parse(await fs.readFile(path.join(tmp2, 'manifest.json'), 'utf8'));
  manifest.files.push({ path: '../escape-ok.txt', bytes: 1, sha256: sha256Hex('x') });
  await fs.writeFile(path.join(tmp2, 'manifest.json'), JSON.stringify(manifest, null, 2));
  const escapeZip = await zipFrom(tmp2, path.join(os.tmpdir(), `lw-escape-${Date.now()}.zip`));
  const escape = await learner.importedImport({ archivePath: escapeZip });
  assert.equal(escape.ok, false);
  assert.equal(escape.code, 'package-corrupt');
});

test('the legacy backup layout still imports and adopt clears the sender teaching classes', async () => {
  const { service: sender } = await freshService();
  const course = await seedCourse(sender);
  const added = await sender.addTeachingClass({ courseId: course.id, name: '软件2601', baseRevision: course.revision });
  const backup = await sender.backup({ includeMedia: true });
  const { service: learner } = await freshService();
  const imported = await learner.importedImport({ archivePath: backup.data.path });
  assert.equal(imported.ok, true, imported.message);
  assert.equal(imported.data.imported, 1);
  const list = await learner.importedList();
  const adopted = await learner.importedAdopt({ importedId: list.data.items[0].id });
  assert.equal(adopted.ok, true);
  const after = await learner.getCourse({ courseId: adopted.data.courseId });
  assert.deepEqual(after.data.course.teachingClasses, []);
});
```

- [ ] **Step 2: 跑测试确认失败**

- [ ] **Step 3: 改 `importedImport / importedList / importedAdopt`（+ `#readV1Package`）**

- [ ] **Step 4: 跑 `test/package-service.test.mjs` + `test/service.test.mjs` 全绿**

- [ ] **Step 5: 提交** `git add ... && git commit -m "feat: validate and summarize v1 course packages on import"`

---

### Task 5: `restoreBackup` 接受 v1 包

**Files:**
- Modify: `lib/service.js`
- Modify: `test/package-service.test.mjs`

**规则：**
- 解包后同样检测 manifest：`format === PACKAGE_FORMAT` 才进 v1 分支，旧布局原逻辑不动（`assets` 分支也只在旧布局）。
- v1：`mode === 'assets'` → `fail('invalid-input', '课程包不是整机备份，不能只合并附件')`；
  - 校验用同一个 `#readV1Package(tmp)`；
  - `sourceId = manifest.course?.id || 'c-imported'`；`clash = existingIds 含 sourceId`；`targetId = (mode === 'replace' || !clash) ? sourceId : sourceId + '-import-' + Date.now().toString(36)`；
  - `mode === 'replace' && clash` → 先 `store.saveVersion(current, { kind:'pre-import', label:'导入覆盖前' })`；
  - `record = { ...content, id: targetId, createdAt: now, updatedAt: now }`；
  - 把 `tmp/attachments/*` 拷到 `dataRoot/media/<targetId>/`，并重写 nodes 的 `resources[].path` 与 `media[].path` 到 `dataRoot/media/<targetId>/<basename>`；
  - `const written = await this.store.writeCourse(record, {})`；返回 `ok({ mode, courses: 1, imported: [{ id: written.id, name: written.fields?.name ?? '', replaced: mode === 'replace' && clash }], files: unpacked.files })`。

- [ ] **Step 1: 追加失败测试**

```js
test('restoreBackup accepts a v1 package in copy mode; assets mode is refused', async () => {
  const { service: sender } = await freshService();
  const course = await seedCourse(sender);
  const exported = await sender.backupCourse({ courseId: course.id });
  const { service: target, dataRoot: targetRoot } = await freshService();
  const restored = await target.restoreBackup({ archivePath: exported.data.path, mode: 'copy' });
  assert.equal(restored.ok, true, restored.message);
  assert.equal(restored.data.courses, 1);
  const listed = await target.listCourses();
  assert.equal(listed.data.length, 1);
  assert.equal(listed.data[0].name, 'C语言程序设计');
  const assets = await target.restoreBackup({ archivePath: exported.data.path, mode: 'assets' });
  assert.equal(assets.ok, false);
  const again = await target.restoreBackup({ archivePath: exported.data.path, mode: 'copy' });
  assert.equal(again.ok, true);
  assert.equal((await target.listCourses()).data.length, 2);
});
```

- [ ] **Step 2: 跑测试确认失败**
- [ ] **Step 3: 加 v1 分支（`#restoreV1` 私有方法或内联）**
- [ ] **Step 4: 跑 `test/package-service.test.mjs` + `test/service.test.mjs` 全绿**
- [ ] **Step 5: 提交** `git add ... && git commit -m "feat: restore v1 course packages"`

---

### Task 6: 界面与工具描述

**Files:**
- Modify: `src/client.js`
- Modify: `lib/tool.js`

**界面改动（`src/client.js`，用带上下文唯一锚点，改完 `node --check src/client.js` + `check-scope`）：**

1. `backupOneCourse`（约 1390 行）：`call('backupcourse', { courseId: entry.id })`（去掉 `includeVersions: true`）；成功 `setNotice` 文案：
   `已导出课程包「${entry.name}」· v${d.version} · 新增 ${d.changes.added} · 修改 ${d.changes.updated} · 删除 ${d.changes.removed} · ${Math.round(d.bytes / 1024)} KB · ${d.path}`（保留 `path: d.path`）。
2. 课程卡菜单（约 3210 行）：`row('备份这门课', …)` → `row('导出课程包', …)`。
3. 「我学的课」上传结果（约 3426–3431 行）：`onNotice` 用 `result.data.packages` 拼摘要：
   有 version 的：`${p.name} 第 ${p.version} 版（+${p.added} ~${p.updated} -${p.removed}）`；最终 `已导入 ${imported} 门课程包` + `：` + 摘要。
4. 课程包卡片 chips（约 3710–3715 行）：原 term / chapters / hours 后加
   `item.version != null ? h('span', { className: 'lw-chip' }, '第 ' + item.version + ' 版') : null` 与
   `item.changes ? h('span', { className: 'lw-chip' }, '较上版 +' + item.changes.added + ' ~' + item.changes.updated + ' -' + item.changes.removed) : null`。
5. 课程包详情头部（约 3617–3620 行）：`[detail.fields?.teacher, detail.fields?.term, detail.packageMeta?.version ? '第 ' + detail.packageMeta.version + ' 版' : null, '只读'].filter(Boolean).join(' · ')`。

**`lib/tool.js` 描述更新：**
- 把「backupcourse 只打包一门课（含它的资料与版本），布局与整机备份一致，同样用 restorebackup 导入。」改为：
  `backupcourse 导出一门课的 course-package/v1 标准包（manifest.json + course.json + attachments/ + changelog.md + changes.json）：每次导出 version +1，并与上次导出 diff（changelog 累积，返回 version 与 changes: from/to/added/updated/removed）；不含班级进度、作业布置与考试安排；restorebackup 也能读。`
- 在 importedimport 那句后补：`v1 包按 manifest 的 files 逐个校验 sha256/bytes，损坏回 package-corrupt；返回额外带 packages: [{name,version,added,updated,removed}]；importedlist 的项带 version 与 changes。`

- [ ] **Step 1: 改 client.js 5 处 + tool.js 描述**（先用 `grep -n` 确认行号/上下文）
- [ ] **Step 2: `& $NODE --check src/client.js`；`& $NODE scripts/check-components.mjs`；`& $NODE scripts/check-scope.mjs`**
- [ ] **Step 3: `& $NODE scripts/build.mjs`（重建 `dist/client.js`，确认输出含「导出课程包」「第 ' + item.version」等新串）**
- [ ] **Step 4: 提交** `git add src/client.js dist/client.js lib/tool.js && git commit -m "feat: surface course package version and changelog in the UI"`

---

### Task 7: 文档、版本与终检

**Files:**
- Modify: `README.md`、`docs/DETAIL.md`、`docs/DATA.md`、`package.json`

内容：

- `package.json`：`"version": "0.5.2"` → `"0.6.0"`；README 第 9 行 `0.5.x` → `0.6.x`。
- `README.md`「我学的课（课程包）」：加「导出的是 `course-package/v1` 标准包（含 manifest 校验、版本号、`changelog.md`）；每次导出自动升版并列出自上次导出以来的增改删；导入会校验文件完整性并显示版本与变更摘要」；数据目录树加 `package-state/<courseId>.json`（上次导出快照与版本历史）。
- `docs/DETAIL.md`：「我学的课」小节加标准包/变更日志两句；「安全网」或「建课与骨架」处提到「课程卡菜单 → 导出课程包」。
- `docs/DATA.md`：数据根树加 `package-state/<课程 id>.json`；新增一小节说明 `course-package/v1` 包内 5 文件、版本规则、不含教学记录、导入校验。
- 测试数：README 的 `npm test # node:test 套件（91 个）` 改成跑完后的实际条数。
- 再跑一遍完整命令并确认全绿：

```powershell
& $NODE scripts/check-components.mjs
& $NODE scripts/check-scope.mjs
& $NODE scripts/build.mjs
& $NODE --test --test-isolation=none "test/*.test.mjs"
```

- [ ] **Step 1: 改文档与 package.json**
- [ ] **Step 2: 跑上面 4 条命令全绿**（`tests N / pass N / fail 0`）
- [ ] **Step 3: 提交** `git add README.md docs/DETAIL.md docs/DATA.md package.json dist/client.js && git commit -m "docs: document course package v1 and changelog; bump 0.6.0"`

---

## 自检记录

- 规格覆盖：5.1 包布局/Task 3；5.2 版本状态/Task 3；5.3 快照 diff/Task 1；5.4 导出/Task 3；5.5 导入/Task 4；5.6 采用/Task 4；5.7 restore/Task 5；5.8 UI/Task 6；验收/Task 7。
- 接口一致性：`buildSnapshot(course, attachments)`、`diffSnapshots(prev|null,next)`、`buildCourseContent(course)`、`collectAttachments(mediaDir)`、`renderChangelog({courseName, history})` 在 Task 1–3 一致。
- 5 条 Review Focus 均落到对应 Task 的测试。
