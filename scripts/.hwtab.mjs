import fs from 'node:fs';

// ---- host: remember which node an assignment belongs to ----
let service = fs.readFileSync('lib/service.js', 'utf8');
if (!service.includes('nodeId: patch.nodeId')) {
  service = service.replace(
    "            questions: patch.questions ?? existing?.questions ?? [],",
    "            questions: patch.questions ?? existing?.questions ?? [],\n            nodeId: patch.nodeId !== undefined ? patch.nodeId || null : existing?.nodeId ?? null,",
  );
  fs.writeFileSync('lib/service.js', service, 'utf8');
  console.log('host: assignment.nodeId accepted');
}

// ---- client ----
let source = fs.readFileSync('src/client.js', 'utf8');
const before = source;

// 1) state
source = source.replace(
  "      const [preview, setPreview] = useState(null);\n      const current = library.find((item) => item.id === openId) ?? null;",
  `      const [preview, setPreview] = useState(null);
      const [tab, setTab] = useState('pending');
      const [pendingPage, setPendingPage] = useState(0);
      const [assignedPage, setAssignedPage] = useState(0);
      const PAGE_SIZE = 20;
      const current = library.find((item) => item.id === openId) ?? null;
      const leafNodes = flattenLeaves(course.nodes ?? []);
      const pending = library.filter((item) => !homework.some((record) => record.libraryId === item.id));
      const pendingPages = Math.max(1, Math.ceil(pending.length / PAGE_SIZE));
      const assignedPages = Math.max(1, Math.ceil(homework.length / PAGE_SIZE));
      const pendingSlice = pending.slice(pendingPage * PAGE_SIZE, pendingPage * PAGE_SIZE + PAGE_SIZE);
      const assignedSlice = homework.slice(assignedPage * PAGE_SIZE, assignedPage * PAGE_SIZE + PAGE_SIZE);
      const pager = (page, pages, setPage) =>
        pages > 1
          ? h(
              'div',
              { className: 'lw-pager', style: { padding: '10px 2px 2px' } },
              h(
                'button',
                { className: 'lw-page', disabled: page === 0, onClick: () => setPage(Math.max(0, page - 1)) },
                '上一页',
              ),
              h('span', { className: 'lw-count' }, \`第 \${page + 1} / \${pages} 页\`),
              h(
                'button',
                { className: 'lw-page', disabled: page >= pages - 1, onClick: () => setPage(Math.min(pages - 1, page + 1)) },
                '下一页',
              ),
            )
          : null;`,
);

// 2) tab bar + switch between the two tables
source = source.replace(
  `            )
          : h(
              'div',
              null,
              library.length === 0`,
  `            )
          : h(
              'div',
              null,
              h(
                'div',
                { className: 'lw-seg', style: { margin: '0 0 12px' } },
                h(
                  'button',
                  { className: \`lw-seg-item \${tab === 'pending' ? 'lw-seg-on' : ''}\`, onClick: () => setTab('pending') },
                  \`待布置 \${pending.length}\`,
                ),
                h(
                  'button',
                  { className: \`lw-seg-item \${tab === 'assigned' ? 'lw-seg-on' : ''}\`, onClick: () => setTab('assigned') },
                  \`已布置 \${homework.length}\`,
                ),
              ),
              tab === 'pending' && library.length === 0`,
);

if (source === before) throw new Error('nothing changed');
fs.writeFileSync('src/client.js', source, 'utf8');
console.log('client: tabs and pagination state added');
