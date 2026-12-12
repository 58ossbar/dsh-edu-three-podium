# 备课工作台（dsh-lesson-workbench）设计文档 v2

- 日期：2026-12-12
- 状态：待批准（v2：从"一个工具"升级为"规范可插拔的平台"）
- 目标读者：能独立实现它的工程师（不熟悉本项目的人）

---

## 1. 意图

高校教师备一门课，要在"章节/项目 → 课时"的骨架上产出四类以上文档：教学实施方案、任务书、教案（文档 + 课件 PPT）、案例，还要经得起评估与专业认证查证。现实里这四份互相抄、改一处别处不同步、PPT 从教案再排一遍、评估时找不到"这个目标靠什么考核"。

做成 DSH 插件的理由：这件事一半是**结构管理**（骨架、进度、产出齐不齐、目标对齐），一半是**写作**（每份文档都要成文）。结构管理适合界面，成文适合 Agent。

## 2. 「适用所有高校」怎么才算成立

一套写死的模板不可能通用。浙大的教案和某高职的任务书不是同一个东西，同校不同院系也不同。能通用只有一种结构：**把学校的规范从课程数据里剥出来**。

于是本设计有三条地基：

1. **规范包（Spec Pack）**：层级名称、产出物类型、字段、导出模板、学时算法，全部由规范包声明。内建三套，学校可导入自己的。
2. **可配置骨架**：不是硬编码"章-节-课时"，而是规范包声明的任意层级树。
3. **模板驱动导出**：填教务处自己发的空白 docx/pptx，而不是我们排一套好看的版式。

在此之上再加一层让方案够格叫顶尖的东西：**目标-考核-证据对齐（OBE）**。评估和认证问的就是这条链。

## 3. 四个评判标准的落点

| 标准 | 落在哪 |
|---|---|
| 能过评估 / 专业认证 | OBE 对齐层：目标 → 章节/课时支撑 → 考核点 → 导出材料，带缺口检查 |
| 教研室/教务统一格式，别人拿来就能用 | 规范包：内建三套 + 导入/导出 `.json` 包 + 模板文件随包分发 |
| 效率：一学期备课时间砍一半 | AI 起草以课时/任务为单位；骨架一次导入；批量推进与状态跟踪 |
| 打开就有惊艳感 | 三栏全屏工作台、进度环、状态点、⌘K 跳转、空状态一键起步 |

## 4. 目标

1. 任意课程的骨架由规范包定义，可建、可导入（大纲/旧教案）、可逐课时推进。
2. 产出物类型由规范包定义：内建四类（实施方案/任务书/教案/案例），可增、可改名、可改字段。
3. 每份产出都是真文件：实施方案/任务书/案例/教案文档 → `.docx`；教案 → `.pptx` 课件。
4. OBE 对齐可查：每条课程目标能找到支撑的课时和考核点，找不到就报警。
5. Agent 能读写同一份数据。
6. 数据是用户的：JSON + 文件，固定目录，可备份、进 Git、随规范包迁移。

## 5. 非目标

- 不做多人协作 / 权限 / 云端同步。
- 不做在线富文本排版引擎。
- 不做课程资源库（视频、题库、素材）。
- 不替代教务系统的排课、成绩、考勤。
- v1 不做"一键生成整门课"：AI 起草以课时/任务为单位，人逐个推进并审。
- v1 不做"从学校样例文档反推规范包"（记为 v2 候选，见 §14）。

## 6. 反目标

- 硬编码"章-节-课时"或硬编码四类产出——一出本校就是死路。
- 骨架与文档两套数据各存一份，改课时要人肉同步。
- 导出的 docx 能打开但排版不能交，或导出的 PPT 要把内容再手工排一遍。
- OBE 只是个装饰性矩阵，不能真的指出"目标 3 没有考核点"。
- 面板像嵌入的第三方页面：不跟宿主主题、不跟语言、字号行距不匹配。

## 7. 约束

- 只跑在 DSH 里，作为 bundle 装到 profile，影响所有会话。
- Client 是浏览器侧：**不能写文件**。写必须经 Host。
- Remote 能力集构建期固定，插件**不能新增 Remote 方法**：
  - 读：`ctx.remote.workspaceFiles.read` / `list`（只读、分页、接受绝对路径）
  - 变更通知：`ctx.remote.workspaceFiles.changes(path)`（具体文件路径不受目录限制）
  - 写：session command（`ctx.remote.commands.execute()` → `/lesson`）
- 样式只用 `--dsw-alias-*` 令牌；不加载 Host 的 Client 包。
- 导出用随附 Python（`python-docx 1.2.0` / `python-pptx 1.0.2`）。
- 机器无 git；发布用免管理员 PortableGit。

## 8. 规范包（Spec Pack）

### 8.1 形态

一个目录 = 一个包：

```
packs/<packId>/
  pack.json
  templates/
    plan.docx        # 学校自己的空白模板（可选）
    lessonplan.docx
    lessonplan.pptx
    任务书.docx
```

`pack.json`（节选，字段名即契约）：

```json
{
  "id": "vocational-task-driven",
  "name": "高职项目化课程规范",
  "version": "1.0.0",
  "levels": [
    { "key": "project", "name": "项目",   "hours": true,  "min": 1 },
    { "key": "task",    "name": "任务",   "hours": true,  "min": 1 },
    { "key": "lesson",  "name": "课时",   "hours": false, "generated": "from-parent-hours" }
  ],
  "courseFields": [
    { "key": "name",  "name": "课程名称", "type": "text", "required": true },
    { "key": "code",  "name": "课程代码", "type": "text" },
    { "key": "term",  "name": "开课学期", "type": "text" },
    { "key": "level", "name": "层次",     "type": "select", "options": ["中职","高职","本科","其他"] }
  ],
  "obe": {
    "enabled": true,
    "objectiveKinds": ["知识", "能力", "素质"],
    "requireAssessment": true
  },
  "hours": { "lessonsPerHour": 1, "rounding": "round" },
  "artifacts": [
    {
      "key": "plan",
      "name": "教学实施方案",
      "scope": "course",
      "count": "one",
      "sections": [
        { "key": "basic",  "name": "课程基本信息", "type": "auto-kv" },
        { "key": "goals",  "name": "课程目标",     "type": "text" },
        { "key": "design", "name": "课程设计思路", "type": "text" },
        { "key": "assess", "name": "考核方式与评分", "type": "table",
          "columns": [{ "key": "method", "name": "考核方式" }, { "key": "weight", "name": "权重%" }, { "key": "objectives", "name": "对应目标" }] }
      ],
      "autoSections": ["课时分配表", "教学进度表"]
    },
    {
      "key": "lessonplan",
      "name": "教案",
      "scope": "lesson",
      "count": "per-node",
      "sections": [
        { "key": "info",    "name": "课时信息",     "type": "auto-kv" },
        { "key": "objectives", "name": "教学目标",  "type": "objectives" },
        { "key": "focus",   "name": "教学重点",     "type": "text" },
        { "key": "difficulty", "name": "教学难点",  "type": "text" },
        { "key": "process", "name": "教学过程",     "type": "table",
          "columns": [{ "key": "time", "name": "时间" }, { "key": "phase", "name": "环节" }, { "key": "content", "name": "内容" }] },
        { "key": "board",   "name": "板书与课件要点", "type": "text" },
        { "key": "homework","name": "作业与预习",   "type": "text" },
        { "key": "reflect", "name": "教学反思",     "type": "text" }
      ],
      "export": { "docx": "templates/lessonplan.docx", "pptx": "templates/lessonplan.pptx" }
    }
  ]
}
```

### 8.2 内建三套

| id | 名称 | 层级 | 产出 |
|---|---|---|---|
| `undergrad-lecture` | 本科理论课 | 章 → 节 → 课时 | 实施方案 / 教案 / 案例 |
| `vocational-task-driven` | 高职项目化课程 | 项目 → 任务 → 课时 | 实施方案 / 任务书 / 教案 / 案例 |
| `practical-training` | 实训/实践课 | 实训项目 → 实训单元 → 课时 | 实施方案 / 实训指导书 / 考核方案 |

三套都在包里带 docx/pptx 模板，装完即用。

### 8.3 包的存放与覆盖

- 内置包：`<bundle>/packs/*`，只读。
- 用户包：`<数据根>/specs/<packId>/`，同名覆盖内置。
- 导入：选目录或拖一个 `pack.json`；导出：整包 zip（v2，v1 先支持拷目录）。

## 9. 数据模型

### 9.1 存放位置

固定绝对目录，不跟随会话 cwd。默认 `<用户 Documents>/备课工作台/`，`Config.workspaceDir` 可覆盖。

```
备课工作台/
  index.json                  # 课程列表摘要
  courses/<courseId>.json     # 一门课全部数据
  specs/<packId>/             # 用户规范包
  exports/<课程名>/           # 导出的 docx / pptx
```

### 9.2 类型

```ts
type Course = {
  id: string;                 // c-<base36 时间戳>
  revision: number;           // 每次写入 +1
  packId: string;
  fields: Record<string, string>;   // 由 pack.courseFields 定义（name/code/term/level…）
  objectives: Objective[];          // OBE 课程目标
  nodes: Node[];                    // 骨架根层
  artifacts: Artifact[];
  createdAt: string; updatedAt: string;
};

type Node = {
  id: string;
  levelKey: string;           // 对应 pack.levels[i].key
  title: string;
  order: number;
  hours?: number;             // 仅当该层 hours=true；是学时的唯一手工输入点
  hoursOverride?: number | null;
  objectiveIds?: string[];    // 该节点支撑哪些课程目标
  orphaned?: boolean;         // 学时缩短后多出来的课时
  children: Node[];
};

type Objective = {
  id: string; code: string;   // 目标1
  text: string; kind: string; // 知识/能力/素质
};

type Artifact = {
  id: string;
  kind: string;               // 对应 pack.artifacts[i].key
  title: string;
  anchorNodeId: string | null;
  values: Record<string, FieldValue>;   // key = "<section>.<field>"
  status: 'empty' | 'draft' | 'reviewed' | 'exported';
  exportedAt?: string; updatedAt: string;
};

type FieldValue =
  | { kind: 'text';  value: string }
  | { kind: 'table'; rows: Record<string, string>[] }
  | { kind: 'objectiveRefs'; ids: string[] };
```

### 9.3 学时规则

- 只有 `hours=true` 的层级能手填学时（通常是最末的业务层，如"任务"）。
- 每一层的汇总学时 = `hoursOverride ?? sum(children 的学时)`；`generated` 层（课时）不填学时，由父层按 `lessonsPerHour` 生成。
- 课程总学时 = 根层汇总之和。
- 重算课时**只增不减**：多出来的标 `orphaned`，界面提示"N 个课时已超出学时"，由用户确认删除或把父层学时调回去。

### 9.4 并发

- 每次写带 `baseRevision`，与文件不符则拒绝并回传当前数据，面板提示"已在别处更新，已重新载入"。
- 改字段是**逐键 patch**，不是整表覆盖；Agent 写"教学过程"不会抹掉用户刚改的"教学重点"。
- 原子写：临时文件 + rename。

### 9.5 其他规则

- anchor 只存 `anchorNodeId`；chapter/section 这类祖先链由骨架现算，不冗余存。
- 删除节点时其产出转 `anchorNodeId = null`（自由文档），不静默删数据。
- 状态机 `empty → draft → reviewed → exported`，可前进、可手动回退。

## 10. OBE 对齐层

### 10.1 数据

- 课程目标：`Course.objectives`（编码"目标1..N"，带 knowledge/ability/quality 分类）。
- 支撑关系：`Node.objectiveIds`（哪层节点支撑哪些目标）＋ 教案的 `objectives` 区段。
- 考核关系：各产出里的考核点表格（如实施方案的"考核方式与评分"、任务书的"考核点"）。

### 10.2 派生检查（确定性，不用 AI）

| 检查 | 判据 | 严重度 |
|---|---|---|
| 目标无支撑 | 某课程目标没有任何节点 `objectiveIds` 指向它 | 高 |
| 目标无考核 | 某课程目标没有出现在任何考核点表格里 | 高 |
| 目标无产出 | 某目标只被节点支撑，但该节点下没有任何已审产出 | 中 |
| 有考核无目标 | 考核点写的目标编号不存在 | 中 |
| 学时对不上 | 各层学时汇总与课程总学时声明不一致 | 中 |
| 产出缺口 | 应有产出的节点没有产出或仍是 empty | 低 |

面板里一页"对齐"：目标 × 节点矩阵 + 缺口列表，点缺口跳到对应节点。导出时附"目标-考核对应表"。

## 11. 组件架构

### 11.1 Host（`index.js`）

service 类默认导出，`apply` 内注册全部资源与清理。

**`LessonService`（唯一实现）**
- `listCourses() / getCourse(id) / createCourse({packId, fields}) / updateCourse(id, patch, baseRevision) / deleteCourse(id)`
- `listPacks() / getPack(id) / importPack(dir)`
- `addNode(courseId, parentId|null, {title, hours}, baseRevision)` / `updateNode` / `removeNode`
- `setObjectives(courseId, objectives, baseRevision)` / `linkObjectives(courseId, nodeId, ids, baseRevision)`
- `upsertArtifact(courseId, {kind, anchorNodeId, title}, baseRevision)` / `deleteArtifact`
- `patchArtifactValues(courseId, artifactId, values, baseRevision)` / `setStatus`
- `importOutline(courseId, text)` → 解析成节点树
- `align(courseId)` → 缺口报告
- `exportArtifact(courseId, artifactId, format)` → 文件路径
- 失败一律 `{ ok:false, code, message, data? }`，不抛裸异常。

**session command** `ctx.commands.register({ name: 'lesson' })`
- `/lesson <action> <json>`，action ∈ `list|get|create|update|packs|node|objectives|artifact|patch|status|outline|align|export|draft`
- 成功 `success` + JSON 文本；失败 `error` + 原因。Client 唯一写通道。

**Agent 工具** `lesson_workbench`：`{ action, payload }`，同一批服务方法。描述里写明"先 list/get 取 courseId 与 revision，写入带 baseRevision"。

### 11.2 Client（`client.js`）

- tab 类型：`ctx.sidebarRightTabs.register({ id:'@local/dsh-lesson-workbench', kind:'lesson-workbench', title, guide })`；body 注册到 `sidebar.right.pane.tab`。
- 默认进全屏（dockkit 支持 fullscreen），三栏：

```
┌ 备课工作台                                        ⌘K  对齐 ●3  ─  ⤢ ┐
│ 《C语言程序设计》 · 高职项目化规范 · 2026-2027-1     64学时  62% ●  │
├────────────────┬─────────────────────────┬───────────────────────┤
│ 课程           │ 项目二 指针 / 任务 2.1   │ 教案 · 任务 2.1 第2课时 │
│ ○ 数据结构     │ 产出 · 2                │ 教学目标（目标2·能力）  │
│ ● C语言程序设计│ ┌教案 第2课时┐ 草稿 ●    │ 重点  ┌──────────────┐ │
│   ○ 项目一 概述│ │AI起草 导出docx/pptx    │       │              │ │
│   ● 项目二 指针│ └───────────┘           │ 教学过程（表）         │
│     任务2.1 ←  │ ┌案例 指针陷阱┐ 已审 ◉   │ 时间│环节│内容  + 行   │ │
│     任务2.2    │ └───────────┘           │                       │ │
│   ○ 项目三 数组│ + 任务书  + 案例        │                       │ │
└────────────────┴─────────────────────────┴───────────────────────┘
```

- 视觉语言（对应"惊艳感"）：单色底 + 一个强调色（取宿主 accent 令牌）；状态用圆点（空=描边、草稿=实心灰、已审=实心强调色、已导出=描边强调色），不用大片色块；树用细导引线与等宽学时数字；顶部一条进度条表示整门课备课完成度；空状态给三个一键入口（选规范包建课 / 粘贴大纲 / 导入已有文档）。
- 交互：⌘K 跳到任意节点或产出；右侧编辑器自动保存（防抖 + revision 冲突回退）；表格行可增删拖动排序。
- 文案走 Client locale `lessonWorkbench` 命名空间（zh/en）。
- 数据：读 `workspaceFiles.read/list`；订阅当前课程文件的 `changes` 自动刷新。

### 11.3 读写路径

```
读     面板 ← workspaceFiles.read/list              （只读）
变更   面板 ← workspaceFiles.changes(courseFile)     （订阅）
写     面板 → /lesson 命令 → LessonService
Agent  → lesson_workbench 工具 → 同一个 LessonService
```

### 11.4 AI 起草交接

面板「AI 起草」不自己调模型：

1. 命令登记 `pendingDraft: { artifactId, 目标区段, 规范包字段说明 }`。
2. `agent.followup()` 唤醒 Agent，附指令：课程、骨架路径、已有内容、字段与列定义、OBE 目标、输出契约（写 `values`、带 `baseRevision`）。

Agent 落稿 → 文件变 → 面板自动刷新。

### 11.5 导出

- `export_docx.py` / `export_pptx.py`，**模板优先、内建模板兜底**：
  - 包里有 `templates/*.docx|pptx` → 填占位符（`{{course.name}}`、表格区段 `{{#rows}}…{{/rows}}` 克隆行/页）
  - 包里没有 → 用随包的内建版式（A4、宋体/黑体、16:9 课件）
- 教案同时出 docx（完整教案）与 pptx（课件）；教学反思只进 docx。
- 输出 `exports/<课程名>/<产出名>-<标题>.<ext>`。
- 失败把 Python stderr 尾部带回给用户。

## 12. 分阶段交付

每阶段结束都是可安装、可点开、比上一阶段明显更好。

| 阶段 | 内容 | 验收 |
|---|---|---|
| P0 | 仓库骨架、manifest、patch、locale、icon、DETAIL、空面板（含空状态三入口） | Plugins 列表出现；右侧栏能打开工作台 |
| P1 | 规范包加载（3 套内置）+ 通用骨架模型 + LessonService + `/lesson` + `lesson_workbench` + 建课与增删节点 + revision | 用三套包各建一门课；Agent 能 list；并发写被拒 |
| P2 | 产出物（包定义的字段/表格）+ 三栏编辑器 + 状态机 + 进度 | 能给某课时写完整教案草稿并改状态；进度条正确 |
| P3 | OBE 对齐：目标、支撑、考核点、缺口报告、对齐页 | 造一个缺考核的目标，能报警并能跳转 |
| P4 | 模板驱动导出 docx/pptx（内建模板 + 包模板） | 导出文件在 Word/PPT 打开、版式可用、表格是真题 |
| P5 | 粘贴大纲 → 骨架解析；AI 起草交接 | 粘真实大纲生成骨架；点 AI 起草落稿并自动刷新 |
| P6 | 规范包导入/导出目录、README、LICENSE、GitHub 推送 | 仓库公开，README 照做能装 |

## 13. 留给实现者的决定

- 组件写法：先无构建（`React.createElement`）；若代码量撑不住再上 esbuild。
- 大纲解析：v1 用规则 + 失败提示改用 Agent。
- 模板占位符语法细节（`{{#rows}}` 克隆行的实现方式）。
- 规范包 `autoSections` 的具体渲染形态。
- 树与表格的键盘可达性细节。

## 14. v2 候选（明确不做，但架构要留口）

- **从学校样例文档反推规范包**：给一份本校已通过的实施方案/教案 docx，AI 抽字段与结构生成 `pack.json`。这是"别人拿来就能用"的终局，但依赖 P4 的模板机制成熟。
- 多教师协作、导出整包 zip、规范包市场。

## 15. 验证与发布

- 每阶段：装进 profile、真实页面点开、按验收项走一遍；观察不到的（深色主题细节等）如实标注未验证。
- 发布：PortableGit → 配 `user.name`/`user.email` 与 PAT → 公开仓库 `dsh-lesson-workbench` → MIT → 推 `main`。
- README：装什么、怎么装、三套规范包怎么选、怎么导入自己学校的包、数据放哪、怎么导出、怎么升级。
