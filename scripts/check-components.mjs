/**
 * Guard against references whose definition was deleted: esbuild bundles them
 * and they only explode at runtime ("X is not defined").
 *
 *   node scripts/check-components.mjs
 */
import fs from 'node:fs';

const source = fs.readFileSync('src/client.js', 'utf8');

const defined = new Set();
for (const match of source.matchAll(/^\s{4}function ([A-Za-z_$][\w$]*)\s*\(/gm)) defined.add(match[1]);
for (const match of source.matchAll(/^\s{4}const ([A-Za-z_$][\w$]*)\s*=/gm)) defined.add(match[1]);
for (const match of source.matchAll(/^\s{4}let ([A-Za-z_$][\w$]*)\s*=/gm)) defined.add(match[1]);
for (const match of source.matchAll(/^\s{4}class ([A-Za-z_$][\w$]*)\s+extends/gm)) defined.add(match[1]);
// Destructured hook helpers: const { a, b } = React;
for (const match of source.matchAll(/^\s{4}const \{([^}]+)\}\s*=/gm)) {
  for (const name of match[1].split(',')) {
    const trimmed = name.trim().split(':').pop().trim();
    if (/^[A-Za-z_$][\w$]*$/.test(trimmed)) defined.add(trimmed);
  }
}
// Locals: declarations anywhere (indented), so inner helpers are not flagged.
for (const match of source.matchAll(/\b(?:const|let|var|function)\s+([A-Za-z_$][\w$]*)/g)) defined.add(match[1]);
// Parameters and destructured props, coarsely.
for (const match of source.matchAll(/\(([^()]*)\)\s*=>/g)) {
  for (const part of match[1].split(',')) {
    const trimmed = part.trim().split('=')[0].trim();
    if (/^[A-Za-z_$][\w$]*$/.test(trimmed)) defined.add(trimmed);
  }
}
// Known host / platform objects.
for (const name of [
  'React',
  'window',
  'document',
  'navigator',
  'URL',
  'FileReader',
  'Blob',
  'Promise',
  'Array',
  'Object',
  'String',
  'Number',
  'Boolean',
  'Math',
  'JSON',
  'Date',
  'Error',
  'Set',
  'Map',
  'Symbol',
  'RegExp',
  'parseInt',
  'parseFloat',
  'isNaN',
  'setTimeout',
  'clearTimeout',
  'setInterval',
  'clearInterval',
  'console',
  'alert',
  'encodeURIComponent',
  'decodeURIComponent',
  'Intl',
  'Node',
  'Element',
  'TextEncoder',
  'TextDecoder',
]) {
  defined.add(name);
}

const used = new Set();
// h(Component) and h(helper)
for (const match of source.matchAll(/\bh\(([A-Za-z_$][\w$]*)/g)) used.add(match[1]);
// Bare calls of known local helpers are covered by the declaration scan; the
// high-value failures are components and shared helpers used inside JSX.
const suspicious = [...used].filter((name) => !defined.has(name));

if (suspicious.length > 0) {
  console.error(`used but never defined: ${suspicious.join(', ')}`);
  process.exit(1);
}
console.log(`ok: ${used.size} rendered identifiers, all defined`);

// Extra pass: names referenced with call syntax that look like local helpers.
const helpers = ['extOf', 'formatSize', 'relativeTime', 'mediaKind', 'mimeOf', 'hueOf', 'semesterOptions', 'buildCustomPack'];
const missingHelpers = helpers.filter((name) => source.includes(`${name}(`) && !defined.has(name));
if (missingHelpers.length > 0) {
  console.error(`helpers called but never defined: ${missingHelpers.join(', ')}`);
  process.exit(1);
}
console.log(`ok: ${helpers.length} shared helpers checked`);
