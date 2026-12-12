/**
 * Build the Client half into one file the DSH module loader can take.
 *
 *   node scripts/build.mjs          production build
 *   node scripts/build.mjs --watch  rebuild on change
 *
 * React comes from the loader (`require('react')`), so it is never bundled;
 * everything else (TipTap and its ProseMirror dependencies) is.
 */
import esbuild from 'esbuild';
import fs from 'node:fs/promises';

const watch = process.argv.includes('--watch');

const options = {
  entryPoints: ['src/client.js'],
  bundle: true,
  format: 'iife',
  globalName: 'LWClient',
  platform: 'browser',
  target: ['chrome120'],
  outfile: 'dist/client.js',
  charset: 'utf8',
  legalComments: 'none',
  logLevel: 'info',
  footer: {
    js: "window.__ModuleLoader__.load({ id: '@local/dsh-lesson-workbench', factory(require) { return LWClient.factory(require); } });",
  },
};

await fs.mkdir('dist', { recursive: true });

if (watch) {
  const context = await esbuild.context(options);
  await context.watch();
  console.log('watching src/ …');
} else {
  await esbuild.build(options);
  const info = await fs.stat('dist/client.js');
  console.log(`dist/client.js ${(info.size / 1024).toFixed(1)} KiB`);
}
