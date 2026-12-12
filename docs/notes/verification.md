# 验证记录

状态：Host 侧已验；UI 侧待人眼确认。

## 自动化（可复现）

```
& $NODE --test "test/*.test.mjs"
→ tests 50, pass 50, fail 0
```

其中 `test/activation.test.mjs` 用假 ctx 跑通 `apply()` 全链路：注册命令与工具 → 建课 → 加章 → 加节（带学时，自动生成 2 个课时）→ 给课时建教案 → 写字段 → 陈旧 revision 被拒 → 工具读回同一门课。

## 真机（DSH 内）

| 项 | 结果 |
|---|---|
| bundle 安装 `application: applied` | ✅ |
| 右侧栏出现「备课工作台」tab | ⏳ 待人确认 |
| 面板能建课、加章节、编辑教案 | ⏳ 待人确认 |
| 聊天里 Agent 调 `lesson_workbench` 读到同一门课 | ⏳ 待人确认 |

## 已知与规格的差距

1. **自动刷新未实现**：规格要求订阅文件变更，实现改为挂载时 + 写完 + 手动刷新（`workspaceFiles.changes` 的流形态未确认，宁可不猜）。
2. **模式切换（文档为中心 ↔ 骨架为中心）未做进界面**：数据层已支持（`anchorNodeId` 可为 null，自由文档已在中间栏单列），但没有开关。
3. **OBE 对齐、docx/pptx 导出、粘贴大纲、AI 起草按钮**：属计划 2，本版未做，`DETAIL.md` 已写明。
