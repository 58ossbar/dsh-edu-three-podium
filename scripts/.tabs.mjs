import fs from 'node:fs';

const file = 'src/client.js';
let source = fs.readFileSync(file, 'utf8');
const next = fs.readFileSync('scripts/.tabs.js', 'utf8');

const startMarker = '    /** Pick a .zip from disk and hand its bytes to the host — no path typing. */';
const endMarker = '    /** Recycle bin: deleted courses wait here for 30 days unless purged. */';
const start = source.indexOf(startMarker);
const end = source.indexOf(endMarker);
if (start < 0 || end < 0 || end <= start) {
  console.error('markers not found', { start, end });
  process.exit(1);
}
source = `${source.slice(0, start)}${next}${source.slice(end)}`;
fs.writeFileSync(file, source, 'utf8');
fs.rmSync('scripts/.tabs.js', { force: true });
console.log('ImportDialog split into tabs');
