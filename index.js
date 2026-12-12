import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Store, defaultDataRoot } from './lib/store.js';
import { LessonService } from './lib/service.js';
import { createLessonCommand } from './lib/command.js';
import { createLessonTool } from './lib/tool.js';

const bundleDir = path.dirname(fileURLToPath(import.meta.url));

export const inject = ['commands', 'tools'];

/**
 * Host half of the lesson workbench: one service, exposed to the panel through
 * the `/lesson` command and to the agent through `lesson_workbench`.
 */
export function apply(ctx, config = {}) {
  const dataRoot = config?.workspaceDir?.trim() || defaultDataRoot();
  const store = new Store({ dataRoot });
  const service = new LessonService({ store, bundleDir, dataRoot });

  ctx.effect(() => {
    void service.init().then((result) => {
      if (!result.ok) ctx.logger?.error?.(`lesson-workbench: ${result.message}`);
    });
    const disposeCommand = ctx.commands.register(createLessonCommand({ service }));
    const disposeTool = ctx.tools.register(createLessonTool({ service }));
    return () => {
      disposeTool?.();
      disposeCommand?.();
    };
  }, 'lesson-workbench lifecycle');
}
