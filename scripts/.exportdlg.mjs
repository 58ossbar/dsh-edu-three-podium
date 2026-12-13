import fs from 'node:fs';

const file = 'src/client.js';
let source = fs.readFileSync(file, 'utf8');
const dlg = fs.readFileSync('scripts/.exportdlg.js', 'utf8');
const before = source;

// 1) the dialog component itself
if (!source.includes('function ExportDialog(')) {
  const anchor = '    /** Inline export bar: no overlay, so host stacking cannot hide it. */';
  if (!source.includes(anchor)) throw new Error('anchor missing');
  source = source.replace(anchor, dlg + anchor);
}

// 2) state lives in Workbench, next to importOpen
if (!source.includes('const [exportTarget, setExportTarget] = useState(null);\n      const [importOpen')) {
  source = source.replace(
    '      const [importOpen, setImportOpen] = useState(false);',
    '      const [importOpen, setImportOpen] = useState(false);\n      const [exportTarget, setExportTarget] = useState(null);',
  );
}

// 3) mount it beside the backup dialog
if (!source.includes('h(ExportDialog, {')) {
  source = source.replace(
    `        creating
          ? h(CreateDialog, {`,
    `        exportTarget
          ? h(ExportDialog, {
              target: exportTarget,
              onClose: () => setExportTarget(null),
              onExport: (mode, format, dir, withBytes) => {
                setExportTarget(null);
                doHomeworkExport(exportTarget.assignment, mode, format, exportTarget.record, dir, withBytes);
              },
            })
          : null,
        creating
          ? h(CreateDialog, {`,
  );
}

// 4) HomeworkPanel: drop the inline bar, ask the parent to open the dialog
source = source.replace(
  `        exportTarget
          ? h(ExportBar, {
              target: exportTarget,
              onCancel: () => setExportTarget(null),
              onExport: (mode, format, dir) => {
                onExport(exportTarget.assignment, mode, format, exportTarget.record, dir, false);
                setExportTarget(null);
              },
              onSaveAs: (mode, format) => {
                onExport(exportTarget.assignment, mode, format, exportTarget.record, '', true);
                setExportTarget(null);
              },
            })
          : null,
`,
  '',
);

source = source.replace(
  `      const askExport = (assignment, record) => {
        setExportTarget({ assignment, record });
        onNotice?.({ text: \`导出「\${assignment.title}」：在上方导出条里选好后点导出\` });
      };`,
  `      const askExport = (assignment, record) => onAskExport(assignment, record);`,
);

source = source.replace(
  'function HomeworkPanel({ course, rows, mutate, onExport, onNotice }) {',
  'function HomeworkPanel({ course, rows, mutate, onExport, onNotice, onAskExport }) {',
);

if (source === before) throw new Error('nothing changed');
fs.writeFileSync(file, source, 'utf8');
fs.rmSync('scripts/.exportdlg.js', { force: true });
console.log('export dialog moved to the workbench level');
