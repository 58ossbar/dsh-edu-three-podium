import fs from 'node:fs';

const file = 'src/client.js';
let source = fs.readFileSync(file, 'utf8');
const clean = fs.readFileSync('scripts/.doexport.js', 'utf8');

const start = source.indexOf('      const doHomeworkExport =');
const end = source.indexOf('      const openBackup = useCallback(', start);
if (start < 0 || end < 0) throw new Error('boundaries missing');

source = source.slice(0, start) + clean + source.slice(end);
fs.writeFileSync(file, source, 'utf8');
fs.rmSync('scripts/.doexport.js', { force: true });
console.log('export handler rewritten');
