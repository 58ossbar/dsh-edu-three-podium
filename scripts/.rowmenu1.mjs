import fs from 'node:fs';

const file = 'src/client.js';
let source = fs.readFileSync(file, 'utf8');
const before = source;
const steps = [];

// 1) a right-click menu for homework/exam rows
if (!source.includes('const [rowMenu, setRowMenu]')) {
  source = source.replace(
    "      const [expanded, setExpanded] = useState(null);",
    "      const [expanded, setExpanded] = useState(null);\n      const [rowMenu, setRowMenu] = useState(null);",
  );
  steps.push('state');
}

// 2) the row keeps 打开 + 布置/安排 inline; everything else moves to the menu
if (!source.includes('const rowActions = ')) {
  const inlineAnchor = `                              h('button', { className: 'lw-btn lw-btn-ghost', onClick: () => setOpenId(assignment.id) }, '打开'),`;
  if (!source.includes(inlineAnchor)) throw new Error('inline actions anchor missing');
  source = source.replace(
    inlineAnchor,
    `                              h('button', { className: 'lw-btn lw-btn-ghost', onClick: () => setOpenId(assignment.id) }, '打开'),
                              h(
                                'button',
                                { className: 'lw-btn lw-btn-ghost', onClick: () => (isExam ? openSchedule(assignment) : openAssign(assignment)) },
                                isExam ? '安排' : '布置',
                              ),
                              h(
                                'button',
                                {
                                  className: 'lw-btn lw-btn-ghost',
                                  title: '更多操作',
                                  onClick: (event) => {
                                    const rect = event.currentTarget.getBoundingClientRect();
                                    setRowMenu({ assignment, x: rect.left, y: rect.bottom + 4 });
                                  },
                                },
                                '⋯',
                              ),`,
  );
  steps.push('inline actions');
}

if (source === before) throw new Error('nothing changed');
fs.writeFileSync(file, source, 'utf8');
console.log('applied:', steps.join(', '));
