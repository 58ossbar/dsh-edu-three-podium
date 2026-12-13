# 三尺讲台 · DSH Edu Three Podium

> 面向高校教师的三尺讲台备课工作台，以 DeepSeek Harness 插件形式运行。
> 一份数据，同时供给教材正文、课程文档、作业库与导出。

- 包名：`dsh-edu-three-podium`
- 插件面板：三尺讲台（`sidebar.panellist` + `main`）
- 许可证：MIT

## 它是什么

把一学期的备课放在「章 → 节」（或「项目 → 任务」）的骨架上推进：

- **骨架不写死**：层级叫什么由**规范包**声明。本科理论课是「章 → 节 → 课时」，高职项目化是「项目 → 任务 → 课时」，实训课是「实训项目 → 单元 → 课时」；也可以自建空白结构。
- **课时不是节点**：最细一层（节/任务/单元）就是教学单元，学时是它的属性，改学时即可。
- **课程文档**：教学实施方案、任务书、教案、课件（PPT）、案例，整门课各一份结构化文档，名字可按学校口径改。
- **教材正文**：TipTap 富文本（标题/列表/表格/图片/对齐/高亮/代码块/链接），可放大编辑，支持导入 `md / txt / html / docx / pptx`，导出 `docx / md / html`。
- **节点资料**：课件、教案、案例以文件形式挂在节点上（上传或从资料库关联），同名文件拒绝重复上传。
- **作业库**：选择题、判断题、填空题、简答题、复合题；截止时间用「开学日期 + 第 N 周 + 星期 + 附加天数」表达，换学期只改开学日期；导出学生版与教师版。
- **资料库**：任意格式上传，列表/图标两种视图，分页，可在资源管理器中定位。
- **回收站**：删除的课程保留 30 天，到期自动清理，也可立即彻底删除。
- **给 Agent 用**：同一套能力同时暴露为会话命令 `/lesson` 与 Agent 工具 `lesson_workbench`，Agent 能直接读写同一份数据。

## 安装

插件按 DSH bundle 方式安装（`dsh.bundle.patch` + `dsh.client`）：

```bash
# 在 profile 目录下
pnpm add link:/path/to/dsh-edu-three-podium
```

或在 DSH 的插件管理里以本地包方式引入，`cordis.patch.yml` 会注册面板与主视图。

要求：DSH 桌面版（Web 客户端形态的宿主）。富文本依赖已打进 `dist/client.js`，安装后无需自行构建。

## 数据在哪

默认 `~/Documents/备课工作台/`：

```
index.json              课程索引（列表页读它）
courses/<id>.json       单门课程全量数据（骨架、正文、文档、作业库、布置记录）
specs/<packId>/         用户自定义规范包
media/<courseId>/       上传的图片、音视频、任意资料
exports/<课程名>/        导出的 docx / md / html
trash/<courseId>.json   回收站（保留 30 天）
```

纯 JSON，可备份、可同步、可进 Git。导出的文件不在数据目录之外落地。

## 开发

```bash
pnpm install
node scripts/build.mjs        # 生成 dist/client.js
node --test "test/*.test.mjs"
node scripts/check-components.mjs   # 防止"引用了被删的组件"
```

- `src/client.js`（含 `src/RichText.js`）是客户端源码，`dist/client.js` 是构建产物，已提交，安装者不需要构建。
- React 不走打包，运行时由宿主模块表提供（`require('react')`）；TipTap 与 ProseMirror 打进包里。
- Host 侧（`index.js` / `lib/`）是纯 ESM，不需要构建。
- 改 Host 代码后需要让模块重新导入（在插件管理里关掉再打开），**重启窗口不会重载 Host 模块**。

## 目录结构

```
index.js                 Host 入口（命令、工具、服务装配）
lib/                     store / model / hours / service / actions / command / tool / outline / html-to-md
src/                     客户端源码（TipTap 编辑器 + 面板）
packs/                   内置规范包（章节式 / 项目式 / 实训式）
scripts/                 构建、导入、导出、检查脚本
test/                    node:test 套件
docs/                    设计、计划、数据说明
dist/                    客户端构建产物
```

## 状态

v0.1：骨架、富文本、课程文档、作业库、资料库、回收站、导入导出均已可用。
尚未做：拖拽排序、学生端提交与批改、PPT 直接生成、跨课程作业复用。

## 许可

MIT，见 [LICENSE](LICENSE)。
