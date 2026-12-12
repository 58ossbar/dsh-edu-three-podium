import { runLessonAction } from './actions.js';

export const LESSON_TOOL_NAME = 'lesson_workbench';

export const LESSON_TOOL_DESCRIPTION = [
  '备课工作台：读写课程、章节/项目骨架与产出物（教学实施方案、任务书、教案、案例）。',
  '用法：先用 action=list 取课程列表，action=get 取某门课的完整数据（含 pack 与 revision）。',
  '任何写入都必须带 baseRevision —— 用你刚 get 到的 course.revision，写入成功后它会 +1。',
  '写入被 revision-conflict 拒绝时，说明有人在别处改过：重新 get 拿到最新数据再改，不要盲目重试。',
  'action 取值：paths|list|get|create|update|delete|packs|pack|progress|packsave|mediaimport|docimport|export，'
    + 'node（op:add|update|remove）、artifact（op:upsert|delete）、patch、status。',
  'export 接受 { courseId, scope: "node"|"course", nodeId?, format: "docx"|"md"|"html" }，'
    + '把教材正文导出到数据目录的 exports/ 下（单章或整本）。',
].join(' ');

/**
 * The agent-facing tool. It is a plain object definition: this bundle cannot
 * import `@deepseek-ai/dsh-tools`, so it satisfies the registry contract
 * (`output.schema` + `output.render`) by hand.
 */
export function createLessonTool({ service }) {
  return {
    name: LESSON_TOOL_NAME,
    description: LESSON_TOOL_DESCRIPTION,
    parameters: {
      action: {
        type: 'string',
        required: true,
        description: '要执行的动作，见工具描述中的 action 列表。',
      },
      payload: {
        type: 'object',
        additionalProperties: true,
        description: '动作参数，例如 {"courseId":"c-1","baseRevision":3}。',
      },
    },
    output: {
      schema: { type: 'object', additionalProperties: true },
      render: (_args, value) => [{ type: 'text', text: JSON.stringify(value) }],
    },
    execute: async (args) => runLessonAction(service, args?.action, args?.payload ?? {}),
  };
}
