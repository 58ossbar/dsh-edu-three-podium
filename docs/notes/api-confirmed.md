# 宿主 API 确认记录

安装：`plugin_manager install_bundle` → `application: "applied"`（2026-12-12）。

本机限制（影响验证方式，后续每次都要记住）：

- 桌面输入不能指向 DSH 宿主窗口：`HOST_INPUT_DENIED: desktop input cannot target a DSH host executable window`。
- 浏览器通道不能开宿主地址：`WCU_POLICY_DENIED: this address belongs to the DSH host`。
- 直接 HTTP 取 GUI：`401 未经授权`（需要浏览器信任令牌）。

所以 **UI 只能由人看**（我可以截图），Host 侧靠单测与假 ctx 集成测试。

## 已在源码里确认（非猜测）

| 事实 | 来源 |
|---|---|
| 侧栏 tab 两段式注册：`ctx.sidebarRightTabs.register({ id, kind, patterns?, priority?, canOpen?, title, guide?, keepMounted? })` 返回 disposer；body 用 `ctx.slots.register({ name: 'sidebar.right.pane.tab', key: definition.id }, Body)` | `dsh-client-ui-sidebar-right/README.md` §extension-seats |
| 命令注册：`ctx.commands.register({ definitionId?, name, description, input?, handler })`；`handler(invocation)`，`invocation.rawInput` 是命令名之后的原文，返回 `{ kind: 'success' \| 'error', text }` | `dsh-command-compact/src/index.ts:87-107` |
| `commands/execute` remote：`scope.context = 'agent'`，线字段 `agentId`，参数 `(agent: SessionId, line: string, submittedAttachments: array)` | `dsh-commands/lib/typert.remote-client.js:64-135` |
| `ctx.tools.register` 要求 `output: { schema, render(args, value) → ContentBlock[] }`，缺了直接 `TypeError` | `dsh-tools/src/index.ts:128-153` |
| `@deepseek-ai/dsh-tools` 在 profile 里解析不到（`node_modules/@deepseek-ai` 里没有），bundle 又无 dependencies → **不能 import**，工具定义只能手写 | profile 目录实查 |
| `workspaceFiles` 只读：`read` / `readBytes` / `stat` / `list` / `search` / `changes`，**没有写** | `dsh-api-workspace-files/README.md` |
| `changes` 对**目录**要求在工作区内，对**具体文件**不要求 | 同上 |

## 运行时待确认（重启后校）

0. **改 Host 代码后，「重启窗口」不等于重新加载模块**：关窗只是收起界面，Host 进程仍在跑并缓存着
   `index.js` / `lib/*`。症状是客户端已经热更新、但新加的 action 报 `unknown action: xxx`。
   可靠做法：在插件管理器里把该插件关掉再打开（`set_plugin` false → true，entry 形如
   `include:lesson-workbench`），它会重新导入模块；随后用 `lesson_workbench` 工具直接验证新 action。

0. **子服务必须在 `inject` 里声明**：直接读 `ctx.remote.commands` 会抛
   `cannot get property "remote.commands" without inject` —— 声明 `['remote']` 不够，
   要写 `'remote.commands'`（同 `'remote.workspaceFiles'` 的写法）。同理 `uiSession` 要单独声明。

0b. **命令的 `input` 是描述符对象，不是字符串**：`input: '<action> <json>'` 会让注册抛
   `command "lesson" input hint must be a string`（registry 读的是 `input.hint`），
   整个命令注册失败；面板随后拿到 `{"ok":true}` 空信封，因为 `/lesson` 根本没注册。
   正确写法：`input: { hint: '<action> <json>' }`。

0c. **命令与工具要分开注册在各自的 `effect` 里**：同一个 effect 内先注册命令再注册工具，
   工具定义抛错会让整个插件激活失败，命令被一起回滚——表现成"命令不存在"，
   而不是"工具有问题"。本插件因此把每次注册的结果写到 `<数据根>/plugin-status.json`，
   在没有日志可看的环境里，读这个文件就能定位。

1. 面板能否打开、`services` 注入名（`slots` / `sidebarRightTabs` / `remote`）是否齐全。
2. `ctx.remote.commands.execute(sessionId, line, [])` 的第一个参数：当前实现按「会话 id」传，来源链 `tab.sessionId → panel.sessionId → sidebar.sessionId → tab.session.id → info.sessionId → ctx.session.current().id`。若全落空，面板会显示「拿不到当前会话标识」。
3. 命令返回值解包：当前按 `execution.result.text`（JSON 字符串）解析，取不到时退回 `execution.text`。
4. `useTabInfo` 是以 props 注入还是模块内导入：`Body` 先看 `props.useTabInfo`，没有就用 `props.tabInfo ?? {}`，两者都没有也不崩。
5. 自动刷新：`workspaceFiles.changes` 暂未接（签名与流形态未确认），改为「挂载时 + 每次写完 + 手动刷新」。这是与规格的已知差距，见 `verification.md`。
