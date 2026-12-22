import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Store, defaultDataRoot, atomicWrite } from './lib/store.js';
import { LessonService } from './lib/service.js';
import { createLessonCommand } from './lib/command.js';
import { createLessonTool } from './lib/tool.js';

const bundleDir = path.dirname(fileURLToPath(import.meta.url));

export const inject = ['commands', 'tools'];

/**
 * Host half of the lesson workbench. The service is exposed twice — as the
 * `/lesson` session command (used by the panel) and as the `lesson_workbench`
 * agent tool — but both call the same methods.
 *
 * Each registration lives in its own effect behind its own guard: a malformed
 * tool definition must not take the command down with it. Because this plugin
 * is developed in environments where the Host log is not reachable, the
 * outcome of each registration is also written to `plugin-status.json` in the
 * data directory, where a person (or an agent with file access) can read it.
 */
export function apply(ctx, config = {}) {
  const dataRoot = config?.workspaceDir?.trim() || defaultDataRoot();
  const store = new Store({ dataRoot });
  const service = new LessonService({ store, bundleDir, dataRoot });

  const status = {
    startedAt: new Date().toISOString(),
    bundleDir,
    dataRoot,
    store: 'pending',
    command: 'pending',
    tool: 'pending',
  };

  let statusWrite = Promise.resolve();
  const writeStatus = () => {
    const file = path.join(path.resolve(dataRoot), 'plugin-status.json');
    const snapshot = `${JSON.stringify(status, null, 2)}\n`;
    statusWrite = statusWrite
      .then(() => atomicWrite(file, snapshot))
      .catch(() => {});
  };

  const guard = (key, run) => {
    try {
      const disposer = run();
      status[key] = 'ok';
      return disposer ?? (() => {});
    } catch (error) {
      status[key] = `failed: ${error?.message ?? String(error)}`;
      return () => {};
    } finally {
      writeStatus();
    }
  };

  ctx.effect(() => {
    void service
      .init()
      .then((result) => {
        status.store = result.ok ? 'ok' : `failed: ${result.code} ${result.message}`;
        writeStatus();
      })
      .catch((error) => {
        status.store = `failed: ${error?.message ?? String(error)}`;
        writeStatus();
      });
    return () => {};
  }, 'lesson-workbench: store');

  ctx.effect(
    () => guard('command', () => ctx.commands.register(createLessonCommand({ service }))),
    'lesson-workbench: command',
  );

  ctx.effect(
    () => guard('tool', () => ctx.tools.register(createLessonTool({ service }))),
    'lesson-workbench: tool',
  );
}
