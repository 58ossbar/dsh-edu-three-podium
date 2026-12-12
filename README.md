# 备课工作台 · Lesson Prep Workbench

一个跑在 DeepSeek Harness 里的教师备课工作台：把一学期的备课放在「章节/项目 → 课时」的骨架上推进，产出教学实施方案、任务书、教案、案例，并让 Agent 直接读写同一份数据。

> 状态：v0.1，覆盖骨架与产出编辑。OBE 对齐检查、docx/pptx 导出、粘贴大纲导入、AI 起草按钮在后续版本。

## 它解决什么

- 四份文档不再互相抄：它们都挂在同一根骨架上，改课时不会不同步。
- 骨架不写死：层级叫什么由**规范包**声明 —— 本科理论课是「章 → 节 → 课时」，高职项目化是「项目 → 任务 → 课时」，实训课是「实训项目 → 单元 → 课时」。学校可以放自己的包。
- 两个入口：右侧栏面板里点，或者在聊天里让 Agent 直接写。
- 数据是你的：纯 JSON，可备份、可同步、可进 Git。

## 安装

需要 DeepSeek Harness（桌面版或 web 版均可）。

1. 打开 **插件** 页面，选择 **添加插件** → 选择本地目录，指到本仓库根目录。
2. 插件会以 `@local/dsh-lesson-workbench` 出现在列表里，启用它。
3. **重启 DeepSeek Harness**，让 Host 侧代码加载。
4. 重启后打开右侧边栏，选「备课工作台」。

首次激活会在 `文档/备课工作台/` 下建立数据目录。

## 用法

1. **新建课程**：选一个规范包（本科理论课 / 高职项目化课程 / 实训实践课），填课程名称与开课学期。
2. **铺骨架**：按层级添加章/项目、节/任务，给最末业务层填学时 —— 课时会按学时自动生成，改小学时不会删掉已写的课时，只会标「超出学时」。
3. **写产出**：点某个课时 → 「+ 教案」→ 在右栏填教学目标、重难点、教学过程（表格可加行）。
4. **让 Agent 写**：在聊天里说「给第 3 章第 2 课时写教案」，它会调用 `lesson_workbench` 直接落盘，你点面板上的「刷新」就能看到。

也在聊天里可以直接用命令：

```
/lesson list
/lesson get {"courseId":"c-xxxx"}
```

## 数据放在哪

```
文档/备课工作台/
  index.json              课程列表
  courses/<课程>.json      一门课的全部数据
  specs/<规范包>/          你自己的规范包（覆盖内置同名包）
  exports/                导出的 Office 文件（后续版本）
```

想换位置：在 `cordis.patch.yml` 里给这一行加 `config: { workspaceDir: "D:\\课程数据" }`。

## 自定义规范包

在 `文档/备课工作台/specs/<你的包 id>/pack.json` 放一份和内置包同构的文件（参考 `packs/undergrad-lecture/pack.json`），同名会覆盖内置包。字段含义见设计文档 §8。

## 已知限制

- 面板不会自动刷新：Agent 写完要手动点「刷新」。
- 模式切换（文档为中心 ↔ 骨架为中心）数据层已支持，界面开关未做。
- 单人本地使用，不做协作、权限、云同步。

## 开发

Client 半边需要构建（用了 TipTap 富文本，不能直接当单文件加载）：

```
pnpm install          # 首次
node scripts/build.mjs # 生成 dist/client.js
node --test "test/*.test.mjs"
```

- `src/client.js` 是客户端源码，`dist/client.js` 是构建产物（已提交，装插件的人不用自己构建）
- React 不进包：运行时仍由宿主模块表提供（`require('react')`），只有 TipTap 与 ProseMirror 被打进去
- Host 半边（`index.js` / `lib/`）仍是纯 ESM，无需构建

设计文档：`docs/superpowers/specs/2026-12-12-lesson-workbench-design.md`
实现计划：`docs/superpowers/plans/2026-12-12-lesson-workbench-core.md`
数据与部署：`docs/DATA.md`

## 许可

MIT
