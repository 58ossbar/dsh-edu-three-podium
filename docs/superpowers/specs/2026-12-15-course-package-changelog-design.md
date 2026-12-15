# 课程包标准化与变更日志 · 设计

日期：2026-12-15
状态：待确认
范围：`dsh-edu-three-podium` 的「导出课程包 / 我学的课」链路

## 一、要解决什么

对应实施计划里的两个兴奋点：**一键把整门课变成可交换的标准包**、**课程包带变更日志**。

现状：

- 「备份这门课」走 `backupCourse`：zip 里是 `courses/<id>.json` + `media/<id>/…`，另有一个
  `archive.py` 自动写的 `manifest.json`（只记 app/version/createdAt，**没有任何代码读它**）。
- 「我学的课 → 导入课程包」走 `importedImport`：解包后只认 `courses/*.json` 布局，
  **不校验文件、不知道版本、没有变更说明**。
- 采用（`importedAdopt`）按文档应当丢弃发送方的班级/布置/考试记录，但代码只清了
  `homework` / `exams`，`teachingClasses` 还在（旧包会把发送方的班级带进我的课）。

目标：让导出的课程包有可被别的工具读懂、可校验的标准结构，并带版本号与累积变更日志；
导入时能校验并展示这份包改了什么。

## 二、目标 / 非目标 / 反面目标

**目标**

1. 定义并实现 `course-package/v1`：单课程 zip 标准包，含清单、内容、附件目录、变更日志。
2. 每次导出自动生成版本号；与上一次导出版本比较，生成 `changelog.md` 与 `changes.json`；历史累积。
3. 导入时校验清单（文件存在 + sha256），损坏就拒绝并说明；显示版本与变更摘要。
4. 兼容旧备份 zip 的导入；`restoreBackup` 也能接受 v1 包。
5. 修掉「采用」后残留发送方班级记录的问题。

**非目标**

- 不做导出包签名（计划里另一条）。
- 不做选择性采用（勾选章节）。
- 不改整机备份 `backup()` 的格式。
- 不引入第三方依赖；仍用 `scripts/archive.py` 打包/解包。

**反面目标（做成这样算失败）**

- 老师要面对「备份这门课 / 导出课程包」两个几乎一样的按钮。
- v1 包打不开旧课程，或旧备份包导入变坏。
- 同一份内容导出两次，changelog 出现一堆「顺序变了」噪声。
- 把发送方的班级、作业布置、考试安排带进标准包。

## 三、约束

- 数据仍旧纯 JSON、离线；写盘走原子写（`lib/store.js`），不在业务代码里裸 `fs.writeFile` 课程文件。
- 客户单文件 `src/client.js` 的改法受 `AGENTS.md` 约束（按行号 / 唯一锚点，改完 `node --check` 与
  `check-scope.mjs`）；每次功能完成必跑 `npm run build` 与 `npm test`，同步文档。
- 状态文件只存规范化快照（正文/题目用 sha256），不重复存整门课全文。
- 保留 `backupCourse` 返回值里已有的 `path / files / bytes / courseId / name` 字段。
- 版本号跟 semver 走：用户可见功能 → `0.5.2 → 0.6.0`。

## 四、方案取舍

三个方向（已与用户确认，**选 A**）：

- **A（选）升级现有「备份这门课」为 `course-package/v1`**：复用「导出 → 我学的课 → 采用」整条链路。
  老师不用学两个概念。代价：`backupCourse` / `restoreBackup` / `importedImport` 加格式分支，保留旧包兼容。
- B 新增独立 `exportPackage` / `importPackage`：备份与交换彻底分开，但界面上两个按钮几乎一样，
  且代码面更大。被否。
- C 只扩现有 manifest 字段、目录不动：最省事，但仍是「备份相」，不算真正的标准包。被否。

## 五、设计

### 5.1 包内布局（`course-package/v1`）

```
<导出文件名>.zip
├── manifest.json    标准清单（format、版本、文件校验、概要）
├── course.json      可共享的课程内容
├── attachments/     附件原文件（平铺，文件名 = media 目录里的文件名）
├── changelog.md     累积变更日志（人读）
└── changes.json     本次相对上一版的变更（机器读）
```

`manifest.json` 形如：

```json
{
  "format": "course-package/v1",
  "specVersion": 1,
  "app": "dsh-edu-three-podium",
  "appVersion": "0.6.0",
  "packageId": "pkg-…",
  "version": 3,
  "exportedAt": "2026-12-15T04:00:00.000Z",
  "course": {
    "id": "c-…", "name": "C语言程序设计", "teacher": "朱建武",
    "term": "2026-2027第一学期", "packId": "undergrad-lecture"
  },
  "counts": { "nodes": 63, "hours": 63, "attachments": 2, "assignments": 11 },
  "changes": { "from": 2, "to": 3, "added": 1, "updated": 4, "removed": 0 },
  "files": [
    { "path": "course.json", "bytes": 12345, "sha256": "<hex>" },
    { "path": "attachments/a.md", "bytes": 100, "sha256": "<hex>" },
    { "path": "changelog.md", "bytes": 500, "sha256": "<hex>" },
    { "path": "changes.json", "bytes": 300, "sha256": "<hex>" }
  ]
}
```

- `files` 不含 `manifest.json` 自身；`sha256` 为文件原始字节的十六进制小写摘要，`bytes` 为原始字节数。
- 首次导出版本为 1：`changes = { from: null, to: 1, added: 0, updated: 0, removed: 0 }`，
  `changelog.md` 写「第 1 版 · 首次导出」。
- 此后每导出一次 `version + 1`（整数，从 1 开始）；`packageId` 首次生成后保持不变（`pkg-<随机>`）。
- `counts`：`nodes` = 全部节点数（各层都算），`hours` = 应用里算的**有效学时**
  （`courseHours(pack, course)`，即考虑 `hoursOverride` 与父级汇总），
  `attachments` = `attachments/` 文件数，`assignments` = `assignmentLibrary` 条数。
- `appVersion` 取 `package.json` 的版本。

`course.json`（可共享内容）：

```json
{
  "schema": "course-package/v1",
  "packId": "undergrad-lecture",
  "fields": { "name": "…", "teacher": "…" },
  "objectives": [ … ],
  "nodes": [ … ],
  "artifacts": [ … ],
  "artifactNames": { … },
  "assignmentLibrary": [ … ]
}
```

- `nodes` **整个节点对象原样带，不裁剪字段**：`id / levelKey / title / order / hours / content / contentHtml / resources / children`，
  以及现存的 `hoursOverride / media / orphaned`、文档里出现的 `objectiveIds` 等任何现有或未来字段都保留。
- **不含**：`id`（源课程 id 在 `manifest.course.id`）、`revision`、`createdAt / updatedAt`、`outlineDraft`、
  `homework`、`exams`、`teachingClasses`、`origin` 及导入元数据。
- 即只带课程内容（骨架、正文、课程文档、作业库），不带发送方的教学记录。
- `attachments/` = `dataRoot/media/<courseId>/` 下的所有文件。`resources[].path` 在包内保持原值
  （只作来源记录），导入端按 basename 重指到本机。

`changelog.md` 按版本倒序（最新在前）累积：

```markdown
# 课程包变更日志 · C语言程序设计

## 第 2 版 · 2026-12-15T04:00:00.000Z
比上一版：新增 1 · 修改 2 · 删除 0

### 新增
- 第2章 数据类型与表达式
### 修改
- 1.1 C语言简介：正文、学时 1→2
### 删除
- …

## 第 1 版 · 2026-12-14T02:00:00.000Z
首次导出：63 个节点 · 63 学时 · 11 份作业
```

`changes.json`：

```json
{
  "from": 1, "to": 2, "at": "…",
  "counts": { "added": 1, "updated": 2, "removed": 0 },
  "entries": [
    { "kind": "node", "action": "added", "id": "n-…", "label": "第2章 数据类型与表达式" },
    { "kind": "node", "action": "updated", "id": "n-…", "label": "1.1 C语言简介", "changes": ["正文", "学时 1→2"] },
    { "kind": "node", "action": "removed", "id": "n-…", "label": "旧章节" },
    { "kind": "artifact", "action": "added", "id": "…", "label": "…" },
    { "kind": "assignment", "action": "updated", "id": "…", "label": "…", "changes": ["题目"] },
    { "kind": "field", "action": "updated", "label": "教师", "changes": ["朱建武→张三"] }
  ]
}
```

`kind` 取值：`node | artifact | assignment | field | objective | attachment`；`action`：`added | removed | updated`。
只有顶层排序那条的 `id` 允许是 `null`。

### 5.2 本地状态与版本号

新增 `dataRoot/package-state/<courseId>.json`（首次导出时创建）：

```json
{
  "courseId": "c-…",
  "packageId": "pkg-…",
  "version": 2,
  "exportedAt": "…",
  "snapshot": { "…规范化快照…" },
  "history": [
    { "version": 1, "at": "…", "counts": { "added": 0, "updated": 0, "removed": 0 }, "entries": [] },
    { "version": 2, "at": "…", "counts": { "…": 1 }, "entries": [ "…同上 entries…" ] }
  ]
}
```

- 导出版本号 = `state.version + 1`；没有 state 则是 1。
- **先成功打 zip，再写 state**；导出失败不写状态。
- `history` 累积（不修剪）。它驱动 `changelog.md` 的渲染。
- 不动 `versions/<courseId>/`（那是课程快照，语义不同）。

### 5.3 快照与 diff 规则

`snapshot(course)` 为纯函数（新文件 `lib/package.js`，diff 与渲染同住）：

```
{
  fields: { … }, objectives: [ … ], artifactNames: { … },
  nodes: [ { id, title, levelKey, parentId, hours, hoursOverride, contentHash,
             resources: [名字排序], media: [名字排序], orphaned, extraHash } ],  // 先序
  artifacts: [ { id, kind, anchorNodeId, title, status, valuesHash } ],
  assignments: [ { id, title, questionCount, questionsHash } ],
  attachments: [ { name, sha256, bytes } ]
}
```

- `contentHash = sha256(JSON.stringify([node.content ?? '', node.contentHtml ?? '']))`
- `valuesHash = sha256(JSON.stringify(artifact.values ?? {}))`
- `questionsHash = sha256(JSON.stringify(assignment.questions ?? []))`
- `attachments` = `dataRoot/media/<courseId>/` 下全部文件（不只是被引用的），`sha256` 为文件字节摘要。
- `extraHash` = 节点上除 `id/title/levelKey/order/hours/hoursOverride/content/contentHtml/resources/media/orphaned/children`
  之外的其余字段（如 `objectiveIds`）的 sha256；有变化时节点记为 updated，`changes` 加「其他字段」。
- 一律按稳定 id 对比（不按标题）。快照里存 `parentId` 以便判断「换了上级」。

diff 行为（必须满足）：

- 节点新增 → `added`；节点删除 → `removed`（子树一起没的，只记被删的那一个根，并在 label/change 里
  注明「含 N 个子节点」）；节点更新 → `updated`，`changes` 是给人看的字符串数组，常见值：
  「改名 旧→新」「正文」「学时 1→2」「上级 <标题>」「附件 +x -y」「素材 +x -y」「其他字段」。
  快照里记到的任何节点变化，都至少体现为一条 `node` + `updated`。
- 同一父节点下**共同存在**的节点相对顺序变了 → 每个受影响的「父节点一组」只记 **1 条**：
  `kind:"node"`, `action:"updated"`, `id` = 父节点 id（顶层用 `null`），
  `label` = `「<父节点名>」下的节点顺序`（顶层 `顶层节点顺序`），`changes: ["排序调整"]`。
  `counts.updated` 按条目数 +1。新增/删除造成的 order 数值平移不算。
- `fields` 变化 → kind `field`（label = 字段中文名/键，changes = 旧→新）。
- `artifactNames` 改名 → kind `field`，label = `课程文档名：<key>`，changes = [旧→新]。
- `objectives` 变化 → kind `objective`。
- `artifacts` 增删改 → kind `artifact`；`assignmentLibrary` 增删改 → kind `assignment`。
- 附件（`attachments/` 全部文件）：新增 → kind `attachment` action `added`；删除 → `removed`；
  同名文件内容变了 → `updated`（label = 文件名）。都算进 counts。
- `counts.added / updated / removed` = entries 按 action 计数（一个节点改了三处也只算 1 个 updated）。

### 5.4 导出流程（`backupCourse`）

1. 读课程 → 读 package-state → `snapshot(course)` → 与 state.snapshot 比 → 得 version / changes / entries。
2. 建临时目录，写 `course.json`、`attachments/`、`changelog.md`、`changes.json`、`manifest.json`。
3. 改 `scripts/archive.py` 的 `pack()`：**待打包目录根已有 `manifest.json` 时保留它**，不再写默认 manifest；
   其它备份路径不受影响。
4. 打包到 `dataRoot/backups/三尺讲台-<课程名>-v<N>-<时间戳>.zip`。
5. 写 package-state。返回
   `{ path, files, bytes, courseId, name, format: 'course-package/v1', version, changes: { from, to, added, updated, removed } }`
   （保留原有字段）。
6. `includeVersions` 参数弃用（标准包不含版本快照）；旧调用传了也忽略。界面不再传。

### 5.5 导入（`importedImport`）

1. 解包后读 `manifest.json`：`format === 'course-package/v1'` → 走 v1；否则走旧布局（`courses/*.json`）逻辑不变。
2. v1 校验：`format`、`version`、`course.id`、`files` 是数组；逐个文件存在且 sha256 / bytes 相符；
   缺文件或不符 → `{ ok:false, code:'package-corrupt', message:'课程包校验失败：<文件名> 与清单不符（可能传输损坏或被改过）' }`。
   清单里的路径不允许跳出解包目录。
3. `course.json` 校验：`nodes` 是数组。
4. 生成导入记录：新 id `imp-…`，`importedAt`、`importedFrom`、`originId = manifest.course.id`，内容字段来自
   `course.json`；`homework / exams / teachingClasses` 置空；
   `packageMeta = { format, packageId, version, exportedAt, changes: manifest.changes }`（列表/详情显示用）。
5. 附件：拷 `tmp/attachments/*` → `dataRoot/imported-media/<新id>/`，把 nodes 里 `resources[].path` 按 basename
   重指到该目录（复用现有 repoint 思路）。
6. 返回值在 `{ imported }` 之外加 `packages: [{ name, version, added, updated, removed }]`。
7. `importedList` 每项加 `version`、`packageId`、`exportedAt`、`changes: { added, updated, removed }`
   （旧包没有 packageMeta 时这些字段省略或 null）。
8. 校验失败不改动 `imported/` 目录。

### 5.6 采用（`importedAdopt`）

- 采用出的新课：`teachingClasses: []`、`homework: []`、`exams: []`（发送方的班级/布置/考试记录全部丢弃；
  现有代码补上 `teachingClasses`）。
- `origin` 增加 `packageVersion`（有 `packageMeta` 时）。
- 采用后的课程不复制导入元数据（`packageMeta`、`importedAt`、`importedFrom`、`originId` 不带走）。

### 5.7 `restoreBackup` 兼容

- 解包后 manifest 是 v1：校验通过 → 取 `manifest.course.id` 为源 id，按 copy / replace 走；
  附件从 `attachments/` 拷到 `dataRoot/media/<目标 id>/` 并重写 `resources` 路径；replace 时照旧存
  `pre-import` 快照。
- v1 的 `assets` 模式：返回 `fail('invalid-input', '课程包不是整机备份，不能只合并附件')`。
- 旧备份布局：原逻辑不动。

### 5.8 工具与界面

- `lib/tool.js` 描述更新：`backupcourse` → 标准课程包（带版本、变更日志、校验）；
  `importedimport` → 校验并显示变更摘要。
- 界面：
  - 课程卡菜单「备份这门课」→「导出课程包」；成功提示带 `v3 · 新增1 修改2 删除0`。
  - 「我学的课」卡片显示版本 chip（`v3`）与变更摘要（`较上一版 +1 ~2 -0`）；旧包不显示。
  - 导入成功提示显示版本 / 摘要（取自 `importedImport` 返回的 `packages`）。
  - 导入详情头部显示版本与导出时间。
- 文档：`README.md`（能做什么）、`docs/DETAIL.md`（插件详情）、`docs/DATA.md`（`package-state/` 与
  包布局）、`lib/tool.js` 描述；`package.json` 版本 `0.5.2 → 0.6.0`。

## 六、验收（测试）

- 导出 v1：zip 有 5 项；manifest 字段完整、sha256 对；`course.json` 不含 `homework/exams/teachingClasses/revision`；
  attachments 齐全。
- 第二次导出：version = 2，changes 反映实际增删改；`changelog.md` 累积两版；
  改名 / 改正文 / 删节点 / 改学时 都能被 diff 捕捉。
- 顺序噪声：往同级插入一个节点后再导出，不应产生「排序调整」条目。
- 导入 v1：`importedList` 带 version / changes；`importedGet` 可读；采用后
  `teachingClasses / homework / exams` 为空；资源 path 指向 `imported-media`。
- 导入坏包（sha 不符）→ `package-corrupt`，且 `imported/` 数量不变。
- 旧备份 zip 导入仍成功（`backup()` 生成 → `importedImport`）。
- `restoreBackup` 接受 v1（copy 与 replace）；旧备份仍可恢复。
- `npm run build && npm test` 全绿。

## 七、留给 builder 的决定

- `lib/package.js` 里 snapshot / diff / render 的具体函数签名与内部实现。
- `history` 与 snapshot 的数据结构只要满足渲染 changelog 与计算 counts 即可（字段名可调）。
- 文案措辞可微调，但以上行为契约（版本递增、校验、字段集合、去除教学记录）不得变。
