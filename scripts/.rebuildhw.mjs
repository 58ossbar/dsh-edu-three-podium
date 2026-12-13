import fs from 'node:fs';

// Rebuild HomeworkPanel: keep the working head/editor part, replace the list part.
const clientPath = 'src/client.js';
const original = fs.readFileSync('.tmp/homework-panel.txt', 'utf8').split('\n');

// 1..222 = everything up to the editor's closing `)`, before the list branch
const head = original.slice(0, 222); // ends with "            )"
// dialog + preview + closing, from line 334 (1-based) to the end
const tail = original.slice(333);

// the "if (false) setOpenId(null);" guard is dead code from an earlier edit
const cleaned = head.filter((line) => !line.includes('if (false) setOpenId(null);'));

// 2) state + pagination helpers, injected right after `current`
const currentIndex = cleaned.findIndex((line) => line.includes('const current = library.find('));
if (currentIndex < 0) throw new Error('current line missing');
const state = [
  "      const [tab, setTab] = useState('pending');",
  "      const [pendingPage, setPendingPage] = useState(0);",
  "      const [assignedPage, setAssignedPage] = useState(0);",
  '      const PAGE_SIZE = 20;',
  '      const pending = library.filter((item) => !homework.some((record) => record.libraryId === item.id));',
  '      const pendingPages = Math.max(1, Math.ceil(pending.length / PAGE_SIZE));',
  '      const assignedPages = Math.max(1, Math.ceil(homework.length / PAGE_SIZE));',
  '      const pendingSlice = pending.slice(pendingPage * PAGE_SIZE, pendingPage * PAGE_SIZE + PAGE_SIZE);',
  '      const assignedSlice = homework.slice(assignedPage * PAGE_SIZE, assignedPage * PAGE_SIZE + PAGE_SIZE);',
  '      const pager = (page, pages, setPage) =>',
  '        pages > 1',
  '          ? h(',
  "              'div',",
  "              { className: 'lw-pager', style: { padding: '10px 2px 2px' } },",
  "              h('button', { className: 'lw-page', disabled: page === 0, onClick: () => setPage(Math.max(0, page - 1)) }, '上一页'),",
  '              h(\'span\', { className: \'lw-count\' }, `第 ${page + 1} / ${pages} 页`),',
  "              h('button', { className: 'lw-page', disabled: page >= pages - 1, onClick: () => setPage(Math.min(pages - 1, page + 1)) }, '下一页'),",
  '            )',
  '          : null;',
];
cleaned.splice(currentIndex + 1, 0, ...state);

const list = fs.readFileSync('scripts/.hwlist.txt', 'utf8').replace(/\n$/, '').split('\n');

const panel = [...cleaned, ...list, ...tail].join('\n');

// replace the panel inside client.js
const source = fs.readFileSync(clientPath, 'utf8');
const lines = source.split('\n');
const start = lines.findIndex((line) => line.includes('function HomeworkPanel('));
const end = lines.findIndex((line) => line.includes('function HomeworkPreview('));
if (start < 0 || end < 0) throw new Error('panel boundaries missing');
const next = [...lines.slice(0, start), ...panel.split('\n'), ...lines.slice(end)];
fs.writeFileSync(clientPath, next.join('\n'), 'utf8');
console.log('HomeworkPanel rebuilt:', panel.split('\n').length, 'lines');
