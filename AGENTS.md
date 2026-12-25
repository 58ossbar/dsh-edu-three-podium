# 工作约定（给 Agent 和未来的自己）

## 一、改完功能必须同步文档（硬性）

**每次完成一个功能或修复一个行为差异，同一个提交里必须更新对应文档。** 不允许"代码先上、文档以后补"。

| 改动类型 | 必须同步 |
|---|---|
| 新的用户可见功能 | `README.md`（能做什麼）、`docs/DETAIL.md`（插件详情页） |
| 数据目录 / 字段 / 文件布局变化 | `docs/DATA.md` |
| 工具动作、参数、语义变化 | `lib/tool.js` 里的工具描述字符串 |
| 安装方式、版本号、依赖要求 | `README.md` + `docs/DETAIL.md` 的安装一节 + `package.json` |
| 新增脚本 / 构建流程 | `README.md` 的开发一节 |

提交前自查三句话：**老师会在哪里看到这个功能？文档里那句话还对吗？数据布局变了吗？**

## 二、提交前必须跑

```bash
npm run build     # check-components + check-scope + 打包
npm test          # node:test 套件（当前 91 个）
```

- `scripts/check-components.mjs`：防止 JSX 引用了不存在的组件
- `scripts/check-scope.mjs`：AST 作用域检查，抓「未定义标识符」和「先用后声明（TDZ）」
- 两者任一失败都不要提交

## 三、改客户端代码的纪律

这个项目里踩过七次同类事故，都来自"文本替换打偏"：

1. **不要用大段文本替换改 `src/client.js`**。同一段代码常在多个组件里重复出现（`取消` 按钮、`return h(...)`、`menuId === entry.id`），第一个匹配往往不是目标。
2. 优先**按行号定位**，或用带上下文唯一性的锚点。
3. 每个替换脚本必须**断言**：找不到锚点就抛错，找到后打印改了哪几行。
4. 改完立刻 `node --check src/client.js`，再跑 `check-scope.mjs`。
5. 组件作用域：父组件传给子组件的 `call` / `onNotice` / 状态，必须在子组件参数里显式解构，否则运行时 `ReferenceError` → 白屏。

## 四、版本与发布

- 版本号遵循语义化：用户可见功能 +1 minor，纯修复 +1 patch。
- `npm publish` 前确认：`package.json` 的 `dependencies` 含 `katex`（`lib/math.js` 运行时依赖），`files` 含 `lib`，`repository` 指向 GitHub（市场靠它关联）。
- 这个 npm 账号开了 2FA：publish 可能进入「分阶段发布」，卡住时换一个版本号重发即可（`npm stage` 需要 npm 11）。
- 上架渠道：`awesome-dsh-plugin`（PR 一个 YAML）+ `dsh.so`（网页提交，格式校验 + 安全扫描）。两处都要求 README 有安装说明、MIT 许可证、仓库带 `dsh-plugin` topic。

## 五、用户数据安全

- 删除课程先入回收站，**不直接删文件**。
- 恢复/导入前先存版本快照。
- 写磁盘一律走 `lib/store.js` 的原子写，不要在业务代码里直接 `fs.writeFile` 课程数据。

## 六、零回归：新增功能不得影响现有功能（硬性）

**新增功能只能增量添加；任何修改落地前必须先做影响分析，确认现有功能行为不变。**

1. **改前查全关联点**：搜索目标函数 / 组件 / CSS 类 / 数据字段的全部调用方与复用点。`src/client.js` 里同一段代码常在多个组件重复出现；公共 CSS 类可能被不同视图共用（如 `.lw-pv-item`、`.lw-cols-wide`）。
2. **区分专用与公共**：改公共函数 / 组件 / 样式 / 数据结构属高风险，须逐个确认每个现有调用路径不变；能新建专用类或专用函数就**不要动公共的**。
3. **改布局属性要覆盖所有模式**：动 `grid-column` / `display` / `flex` 前，先核对普通、折叠树（`lw-cols-wide`）、专注（`lw-cols-focus`）、预览等模式。
4. **不顺手重构无关逻辑**：清理死代码须单独证明零引用；确需改公共部分时保持向后兼容，并在回复里说明影响面与回归验证结果。
5. **改后回归**：`npm run build` + `npm test` 全通过，对照影响分析清单逐项核对，lint 无新增错误。
