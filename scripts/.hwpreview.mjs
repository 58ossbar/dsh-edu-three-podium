import fs from 'node:fs';

const file = 'src/client.js';
let source = fs.readFileSync(file, 'utf8');
const snippet = fs.readFileSync('scripts/.hwpreview.js', 'utf8');

const marker = '    /** Reserved slot: exam papers will reuse the assignment library shape. */';
if (!source.includes(marker)) throw new Error('anchor missing');
if (source.includes('function HomeworkPreview(')) throw new Error('already inserted');
source = source.replace(marker, snippet + marker);

// styles for the paper preview
source = source.replace(
  '.lw-qselect { max-width:130px; padding:4px 8px; font-size:12px; }',
  [
    '.lw-qselect { max-width:130px; padding:4px 8px; font-size:12px; }',
    '.lw-modal-preview { width:760px; max-height:88vh; }',
    '.lw-pv-paper { background:#fff; border:1px solid var(--lw-line); border-radius:8px; padding:18px 22px; font-size:12.5px; line-height:1.75; }',
    '.lw-pv-item { padding:8px 0; border-bottom:1px dashed var(--lw-line); }',
    '.lw-pv-item:last-child { border-bottom:0; }',
    '.lw-pv-q { display:flex; gap:6px; font-weight:600; }',
    '.lw-pv-num { min-width:22px; color:var(--lw-accent); }',
    '.lw-pv-score { margin-left:auto; font-weight:400; color:var(--lw-muted); font-size:11px; }',
    '.lw-pv-opts { margin:4px 0 0 28px; color:var(--lw-text); }',
    '.lw-pv-blank { height:44px; margin-left:28px; border-bottom:1px solid var(--lw-line); }',
    '.lw-pv-answer { margin:6px 0 0 28px; color:var(--lw-accent); font-size:12px; }',
    '.lw-pv-foot { text-align:right; color:var(--lw-muted); font-size:11px; padding-top:10px; }',
  ].join('\n'),
);

fs.writeFileSync(file, source, 'utf8');
fs.rmSync('scripts/.hwpreview.js', { force: true });
console.log('HomeworkPreview inserted');
