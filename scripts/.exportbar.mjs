import fs from 'node:fs';

const file = 'src/client.js';
let source = fs.readFileSync(file, 'utf8');
const bar = fs.readFileSync('scripts/.exportbar.js', 'utf8');
const before = source;

// 1) insert the component before HomeworkPreview
const anchor = '    /** Paper-style preview of an assignment, student or teacher version. */';
if (!source.includes(anchor)) throw new Error('anchor missing');
source = source.replace(anchor, bar + anchor);

// 2) export goes through inline state instead of a modal dialog
source = source.replace(
  `      const askExport = (assignment, record) => {
        onNotice?.({ text: \`导出「\${assignment.title}」：选好版本、文件夹和格式后点导出\` });
        setDialog({`,
  `      const askExport = (assignment, record) => {
        setExportTarget({ assignment, record });
        onNotice?.({ text: \`导出「\${assignment.title}」：在面板上方的导出条里选好后点导出\` });
      };

      const __unusedAskExport = () => {
        setDialog({`,
);

// 3) state
source = source.replace(
  "      const [preview, setPreview] = useState(null);",
  "      const [preview, setPreview] = useState(null);\n      const [exportTarget, setExportTarget] = useState(null);",
);

// 4) render the bar at the top of the panel body
const bodyAnchor = "        h('div', { className: 'lw-assets-body' },";
if (source.includes(bodyAnchor)) {
  source = source.replace(
    bodyAnchor,
    `        exportTarget
          ? h(ExportBar, {
              target: exportTarget,
              onCancel: () => setExportTarget(null),
              onExport: (mode, format, dir) => {
                onExport(exportTarget.assignment, mode, format, exportTarget.record, dir);
                setExportTarget(null);
              },
            })
          : null,
${bodyAnchor}`,
  );
} else {
  throw new Error('panel body anchor missing');
}

if (source === before) throw new Error('nothing changed');
fs.writeFileSync(file, source, 'utf8');
fs.rmSync('scripts/.exportbar.js', { force: true });

// styles
let css = fs.readFileSync(file, 'utf8');
css = css.replace(
  '.lw-mask { position:fixed;',
  [
    '.lw-export-bar { margin:0 12px 12px; padding:12px 14px; border:1px solid var(--lw-line);',
    '  border-radius:10px; background:color-mix(in srgb, var(--lw-accent) 5%, transparent); }',
    '.lw-export-head { margin-bottom:8px; }',
    '.lw-export-title { font-size:13px; font-weight:700; }',
    '.lw-export-sub { font-size:11.5px; color:var(--lw-muted); }',
    '.lw-export-fields { display:flex; gap:10px; flex-wrap:wrap; }',
    '.lw-export-field { display:flex; flex-direction:column; gap:4px; font-size:11px; color:var(--lw-muted); }',
    '.lw-export-field select, .lw-export-field input { border:1px solid var(--lw-line); border-radius:7px;',
    '  padding:6px 8px; font-size:12px; background:#fff; color:var(--lw-text); min-width:150px; }',
    '.lw-export-dir { flex:1; min-width:220px; }',
    '.lw-export-dir input { width:100%; }',
    '.lw-export-actions { display:flex; justify-content:flex-end; gap:8px; margin-top:10px; }',
    '.lw-mask { position:fixed;',
  ].join('\n'),
);
fs.writeFileSync(file, css, 'utf8');
console.log('inline export bar wired');
