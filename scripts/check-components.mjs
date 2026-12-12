/**
 * Guard against the failure this bit us twice: a component is rendered but its
 * definition was deleted, which esbuild happily bundles and which only explodes
 * at runtime with "X is not defined".
 *
 *   node scripts/check-components.mjs
 */
import fs from 'node:fs';

const source = fs.readFileSync('src/client.js', 'utf8');

const defined = new Set();
for (const match of source.matchAll(/^\s{4}function ([A-Za-z_$][\w$]*)\s*\(/gm)) {
  defined.add(match[1]);
}
for (const match of source.matchAll(/^\s{4}const ([A-Za-z_$][\w$]*)\s*=/gm)) {
  defined.add(match[1]);
}
for (const match of source.matchAll(/^\s{4}let ([A-Za-z_$][\w$]*)\s*=/gm)) {
  defined.add(match[1]);
}
for (const match of source.matchAll(/^\s{4}class ([A-Za-z_$][\w$]*)\s+extends/gm)) {
  defined.add(match[1]);
}

const used = new Set();
for (const match of source.matchAll(/\bh\(([A-Z][A-Za-z0-9_$]*)/g)) {
  used.add(match[1]);
}

const missing = [...used].filter((name) => !defined.has(name));
if (missing.length > 0) {
  console.error(`components used but never defined: ${missing.join(', ')}`);
  process.exit(1);
}
console.log(`ok: ${used.size} capitalised components, all defined`);
