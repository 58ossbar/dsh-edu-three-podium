import fs from 'node:fs';

const file = 'src/RichText.js';
let source = fs.readFileSync(file, 'utf8');
const next = fs.readFileSync('scripts/.tail.js', 'utf8');

const startMarker = '    return h(\n      \'div\',\n      { className: `lw-rich ${expanded ? \'lw-rich-max\' : \'\'}` },';
const start = source.indexOf(startMarker);
if (start < 0) {
  console.error('render marker not found');
  process.exit(1);
}
source = source.slice(0, start) + next;
fs.writeFileSync(file, source, 'utf8');
fs.rmSync('scripts/.tail.js', { force: true });
console.log('toolbar render rewritten');
