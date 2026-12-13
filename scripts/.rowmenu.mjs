import fs from 'node:fs';

const file = 'src/client.js';
let lines = fs.readFileSync(file, 'utf8').split(/\r?\n/);

// 1) state for the row menu
const stateAt = lines.findIndex((line) => line.includes('const [expanded, setExpanded] = useState(null);'));
if (stateAt < 0) throw new Error('expanded state missing');
if (!lines[stateAt + 1]?.includes('rowMenu')) {
  lines.splice(stateAt + 1, 0, '      const [rowMenu, setRowMenu] = useState(null);');
}

// 2) the action cell: 打开 + 布置/安排 + ⋯
const actionsAt = lines.findIndex((line) => line.includes("h('button', { className: 'lw-btn lw-btn-ghost', onClick: () => setOpenId(assignment.id) }, '打开'),"));
if (actionsAt < 0) throw new Error('actions cell missing');
let tail = actionsAt;
while (tail < lines.length && !lines[tail].includes("'删除',")) tail += 1;
if (tail >= lines.length) throw new Error('actions tail missing');
// remove up to and including the closing ")," of that delete button
let end = tail;
while (end < lines.length && lines[end].trim() !== '),') end += 1;
end += 1;

const replacement = [
  "                              h('button', { className: 'lw-btn lw-btn-ghost', onClick: () => setOpenId(assignment.id) }, '打开'),",
  "                              h(",
  "                                'button',",
  "                                {",
  "                                  className: 'lw-btn lw-btn-ghost',",
  "                                  onClick: () => (isExam ? openSchedule(assignment) : openAssign(assignment)),",
  "                                },",
  "                                isExam ? '安排' : '布置',",
  "                              ),",
  "                              h(",
  "                                'button',",
  "                                {",
  "                                  className: 'lw-btn lw-btn-ghost',",
  "                                  title: '更多操作（也可右键这一行）',",
  "                                  onClick: (event) => {",
  "                                    const rect = event.currentTarget.getBoundingClientRect();",
  "                                    setRowMenu({ assignment, x: rect.left, y: rect.bottom + 4 });",
  "                                  },",
  "                                },",
  "                                '⋯',",
  "                              ),",
];
lines = [...lines.slice(0, actionsAt), ...replacement, ...lines.slice(end)];

// 3) the row itself opens the same menu on right click
const rowAt = lines.findIndex((line) => line.includes("{ key: assignment.id, className: open ? 'lw-row-on' : undefined },"));
if (rowAt < 0) throw new Error('row missing');
lines[rowAt] = "                            {" +
  " key: assignment.id," +
  " className: open ? 'lw-row-on' : undefined," +
  " onContextMenu: (event) => { event.preventDefault(); setRowMenu({ assignment, x: event.clientX, y: event.clientY }); }," +
  " },";

// 4) the menu itself, next to the dialogs
const dialogAt = lines.findIndex((line) => line.includes("dialog ? h(PromptDialog, { dialog, onClose: () => setDialog(null) }) : null,"));
if (dialogAt < 0) throw new Error('dialog line missing');
const menu = [
  "        rowMenu",
  "          ? h(",
  "              'div',",
  "              { className: 'lw-ctx-mask', onMouseDown: () => setRowMenu(null) },",
  "              h(",
  "                'div',",
  "                {",
  "                  className: 'lw-ctx',",
  "                  style: {",
  "                    left: Math.max(8, Math.min(rowMenu.x, (window.innerWidth || 900) - 210)),",
  "                    top: Math.max(8, Math.min(rowMenu.y, (window.innerHeight || 700) - 260)),",
  "                  },",
  "                  onMouseDown: (event) => event.stopPropagation(),",
  "                },",
  "                h('button', { className: 'lw-ctx-item', onClick: () => { const item = rowMenu.assignment; setRowMenu(null); setOpenId(item.id); } }, '打开'),",
  "                h('button', { className: 'lw-ctx-item', onClick: () => { const item = rowMenu.assignment; setRowMenu(null); openPreview(item, null); } }, '预览'),",
  "                h(",
  "                  'button',",
  "                  {",
  "                    className: 'lw-ctx-item',",
  "                    onClick: () => {",
  "                      const item = rowMenu.assignment;",
  "                      setRowMenu(null);",
  "                      if (isExam) openSchedule(item);",
  "                      else openAssign(item);",
  "                    },",
  "                  },",
  "                  isExam ? '安排考试' : '布置到课时',",
  "                ),",
  "                h(",
  "                  'button',",
  "                  {",
  "                    className: 'lw-ctx-item',",
  "                    onClick: () => {",
  "                      const item = rowMenu.assignment;",
  "                      setRowMenu(null);",
  "                      onExport(item, 'student', 'docx', null, '', false, true, '');",
  "                    },",
  "                  },",
  "                  '导出学生版',",
  "                ),",
  "                h(",
  "                  'button',",
  "                  {",
  "                    className: 'lw-ctx-item',",
  "                    onClick: () => {",
  "                      const item = rowMenu.assignment;",
  "                      setRowMenu(null);",
  "                      onExport(item, 'teacher', 'docx', null, '', false, true, '');",
  "                    },",
  "                  },",
  "                  '导出教师版',",
  "                ),",
  "                h('div', { className: 'lw-ctx-sep' }),",
  "                h(",
  "                  'button',",
  "                  {",
  "                    className: 'lw-ctx-item lw-ctx-danger',",
  "                    onClick: () => {",
  "                      const item = rowMenu.assignment;",
  "                      setRowMenu(null);",
  "                      void mutate('assignment', { op: 'delete', assignmentId: item.id });",
  "                    },",
  "                  },",
  "                  '删除',",
  "                ),",
  "              ),",
  "            )",
  "          : null,",
];
lines.splice(dialogAt, 0, ...menu);

fs.writeFileSync(file, lines.join('\n'), 'utf8');
console.log('row menu wired');
