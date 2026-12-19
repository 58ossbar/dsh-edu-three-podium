import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Store, defaultDataRoot } from './store.js';
import { LessonService } from './service.js';
import { createLessonTool } from './tool.js';

const bundleDir = path.dirname(path.dirname(fileURLToPath(import.meta.url)));

export const inject = ['tools'];

/**
 * Tool-only build of the workbench for the Agent preset. The main bundle
 * also registers the panel command; a preset child only needs the tool, so
 * it can stay inside the preset scope and remain visible to the model.
 */
export function apply(ctx, config = {}) {
  const dataRoot = config?.workspaceDir?.trim() || defaultDataRoot();
  const store = new Store({ dataRoot });
  const service = new LessonService({ store, bundleDir, dataRoot });

  return ctx.effect(() => {
    void service.init().catch(() => {});
    return ctx.tools.register(createLessonTool({ service }));
  }, 'lesson-workbench: preset tool');
}
