# 三尺讲台 · DSH Edu Three Podium

> 面向教师的备课工作台，以 DeepSeek Harness 插件形式运行。
> 一门课从骨架到课时、从教材正文到作业试卷，都在同一根骨架上推进。

[![license](https://img.shields.io/badge/license-MIT-blue)](LICENSE)

- 包名：`dsh-edu-three-podium`
- 版本：`0.5.x`
- 许可：MIT
- 面板：三尺讲台（`sidebar.panellist` + `main`）

## 安装

```bash
dsh plugin add dsh-edu-three-podium
```

装完后在 DSH 的「插件」里启用它，刷新界面，左侧栏出现「三尺讲台」。

其他安装方式：

```bash
# 跟最新提交
dsh plugin add github:58ossbar/dsh-edu-three-podium

# 本地开发
git clone https://github.com/58ossbar/dsh-edu-three-podium.git
# 然后在插件管理里以本地目录引入，或
# profile 的 package.json 里加 "dsh-edu-three-podium": "link:<仓库绝对路径>"
# 并把 dsh-edu-three-podium 加入 dsh.profile.bundles
```

环境要求：DSH 0.2.x 及以上。导出 Word 需要本机有 Python（插件自带转换脚本），
没有时可用 Markdown / HTML 导出。

## 它做什么

**建课与骨架**

- 三种结构：章 → 节 → 知识点（系统讲授）、项目 → 任务 → 子任务（任务驱动）、实训项目 → 实训单元 → 实训任务（实操），层级名称可自定义；第三档可选。
- 节 / 任务 / 单元是教学单元，**学时是它的属性**，改学时即变课时数；其下可按需挂第三档子节点。
- 粘贴教材目录自动建骨架（识别 `第1章` / `1.1` / `一、`），也可把目录拍照交给 Agent 读出。
- 树节点按当前位置自动编号：`1` → `1.1` → `1.1.1`，最多三级；增删、上移、下移后自动重排。编号只用于显示，不写进名称；允许重名，名称可随时修改。
- 编号与名称紧邻显示；选中节点后，右侧面包屑、标题、总览进度导航也带上同一编号。
- **新增节点**（树右键）是在当前节点下面新增下一级：在 `1` 上新增得到 `1.1`、再新增得到 `1.2`；在 `1.1` 上新增得到 `1.1.1`、`1.1.2`。最多三档编号，到顶后该项置灰并说明原因。
- **追加节点**（树右键）是加同级平级节点，紧挨在当前节点后面；例如在 `1.1.1` 上追加得到 `1.1.2`。右侧内容区只保留重命名、删除，不放追加或添加下级按钮。

**教材正文与资料**

- TipTap 富文本：标题、列表、表格、图片、代码块、对齐、高亮，可放大编辑。
- 导入 `md / txt / html / docx / pptx`，导出 `docx / md / html`（单节或整本）。
- 课件、教案、案例以文件挂在节点上，或从资料库关联已有文件。

**课程文档**

- 教学实施方案、任务书、教案、课件、案例，整门课各一份结构化文档，文档名可按学校口径改。

**作业库**

- 五种题型（选择、判断、填空、简答、复合题），一行一份作业。
- 布置给多个班一次完成；截止时间按「开学日期 + 第 N 周 + 星期 + 附加天数」换算。
- 导出一式两份：学生版（无答案）与教师版（含答案、评分点、解析）。

**试卷库**

- AI 组卷：选中一节生成 100 分试卷（判断 / 选择 / 填空 / 简答），题目与选项可选乱序。
- 安排考试：日期、开始时间、时长、考场、多个班。
- 导出的卷子带卷头：课程、满分、时长，以及考试时间与考场信息。

**我学的课（课程包）**

- 导入同事导出的课程备份 `.zip`，附件随包带过来，路径自动改写。
- 卡片显示**原创作者**，用和自己课程同一套封面设计，角标 `学 · 课程包`。
- 打开是**同一套课程视图**（总览 / 结构 / 资料库 / 作业库 / 考试题库），标题旁标「只读」，任何写操作都会提示而不是静默失败。
- 要上课就点「采用」：复制成我自己的课，**题库与试卷原样带过来**（只是未布置），对方的班级与考试安排记录被丢弃，卡片上记 `取自 <原作者>`。


**安全网**

- 版本历史（手动 / 每日首次 / 导入前自动留快照）、回收站保留 30 天、备份与迁移（整机或选定课程）。

**给 Agent 用**

- 同一套能力同时暴露为会话命令 `/lesson` 与工具 `lesson_workbench`，Agent 读写同一份数据。

## 数据在哪

默认 `~/Documents/备课工作台/`，纯 JSON：

```
index.json              课程索引（列表页读它）
courses/<id>.json       单门课程全量数据（骨架、正文、文档、作业与试卷、考试安排）
specs/<packId>/         用户自定义规范包
media/<courseId>/       上传的图片、音视频与资料
imported/               课程包（只读，不进 index.json）
imported-media/         课程包随带的附件
exports/<课程名>/        导出的 docx / md / html
trash/<courseId>.json   回收站（保留 30 天）
versions/<courseId>/    版本快照
backups/                备份 zip
```

## 开发

```bash
npm install
npm run build                 # 组件检查 + 作用域检查 + 打包 dist/client.js
npm test                      # node:test 套件（83 个）
node scripts/check-scope.mjs  # 静态查未定义标识符与 TDZ
```

**改完功能必须同步文档**，规则和清单见 [AGENTS.md](AGENTS.md)：用户可见功能改 `README.md` + `docs/DETAIL.md`，数据布局改 `docs/DATA.md`，工具动作改 `lib/tool.js` 的描述字符串。

- `src/client.js`（含 `src/RichText.js`）是客户端源码，`dist/client.js` 是构建产物，**已提交**，安装者不需要构建。
- React 由宿主模块表提供；TipTap 与 ProseMirror 打进包里。
- Host 侧（`index.js` / `lib/`）是纯 ESM，不需要构建；改完要在插件管理里关开一次（重启窗口不会重载 Host 模块）。

## 目录结构

```
index.js                 Host 入口（命令、工具、服务装配）
lib/                     store / model / hours / service / actions / command / tool / outline / html-to-md
src/                     客户端源码（TipTap 编辑器 + 面板）
packs/                   内置规范包（章节式 / 项目式 / 实训式）
scripts/                 构建、检查、导入导出脚本（含 python 转换器）
test/                    node:test 套件
docs/                    功能说明、数据说明、设计记录
dist/                    客户端构建产物
```

## 边界

- 单机使用：没有账号体系与云同步，数据在本机磁盘上。
- 没有学生端：作业与试卷以文件导出，提交与批改不在本插件内。
- AI 组卷从本课正文抽题，离线、不编造课外内容，题干偏原文，建议老师润色后使用。
- 不直接生成 PDF：导出 docx 后另存，或导出 HTML 用浏览器打印。

## 许可

MIT，见 [LICENSE](LICENSE)。
