import fs from 'node:fs';

const path = 'src/client.js';
let source = fs.readFileSync(path, 'utf8');
const list = fs.readFileSync('scripts/.hwlist2.txt', 'utf8').replace(/\n$/, '');

// 1) state: replace the previous tab/page block with filter + expand + one pager
const oldState = /\s*const \[tab, setTab\] = useState\('pending'\);[\s\S]*?: null;\n/;
if (!oldState.test(source)) throw new Error('old state block missing');
const newState = `
      const [filter, setFilter] = useState('all');
      const [page, setPage] = useState(0);
      const [expanded, setExpanded] = useState(null);
      const PAGE_SIZE = 20;
      const pending = library.filter((item) => !homework.some((record) => record.libraryId === item.id));
      const filtered = library.filter((item) =>
        filter === 'pending'
          ? pending.includes(item)
          : filter === 'assigned'
            ? !pending.includes(item)
            : true,
      );
      const pages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
      const currentPage = Math.min(page, pages - 1);
      const visible = filtered.slice(currentPage * PAGE_SIZE, currentPage * PAGE_SIZE + PAGE_SIZE);
      const pager = (index, total, setIndex) =>
        total > 1
          ? h(
              'div',
              { className: 'lw-pager' },
              h('button', { className: 'lw-page', disabled: index === 0, onClick: () => setIndex(Math.max(0, index - 1)) }, '上一页'),
              h('span', { className: 'lw-count' }, \`第 \${index + 1} / \${total} 页\`),
              h('button', { className: 'lw-page', disabled: index >= total - 1, onClick: () => setIndex(Math.min(total - 1, index + 1)) }, '下一页'),
            )
          : null;
`;
source = source.replace(oldState, newState);

// 2) replace the whole list branch with the new one
const start = source.indexOf("          : h(\n              'div',\n              { className: 'lw-hw-list' },");
if (start < 0) throw new Error('list branch start missing');
const end = source.indexOf('        dialog ? h(PromptDialog', start);
if (end < 0) throw new Error('list branch end missing');
source = source.slice(0, start) + list + '\n' + source.slice(end);

// 3) 布置 dialog: allow several classes at once
source = source.replace(
  "            { key: 'className', label: '班级', value: '' },",
  "            { key: 'className', label: '班级（多个用逗号分隔）', value: '' },",
);
source = source.replace(
  `              await mutate('homework', {
                op: 'assign',
                patch: {
                  libraryId: assignment.id,
                  nodeId: values.nodeId,
                  week: Number(values.week) || 1,
                  weekday: Number(values.weekday) || 1,
                  extraDays: Number(values.extraDays) || 0,
                  className: values.className ?? '',
                },
              });
              onNotice?.({ text: \`已布置「\${assignment.title}」\` });`,
  `              const classes = String(values.className ?? '')
                .split(/[,，、\\s]+/)
                .map((name) => name.trim())
                .filter(Boolean);
              const targets = classes.length > 0 ? classes : [''];
              for (const className of targets) {
                await mutate('homework', {
                  op: 'assign',
                  patch: {
                    libraryId: assignment.id,
                    nodeId: values.nodeId,
                    week: Number(values.week) || 1,
                    weekday: Number(values.weekday) || 1,
                    extraDays: Number(values.extraDays) || 0,
                    className,
                  },
                });
              }
              onNotice?.({
                text: classes.length > 1
                  ? \`已布置「\${assignment.title}」给 \${classes.length} 个班：\${classes.join('、')}\`
                  : \`已布置「\${assignment.title}」\`,
              });`,
);

// 4) styles for chips, expandable rows and the nested table
if (!source.includes('.lw-chip {')) {
  source = source.replace(
    '.lw-hw-list { display:flex; flex-direction:column; gap:10px; }',
    [
      '.lw-hw-list { display:flex; flex-direction:column; gap:10px; }',
      '.lw-chip { border:1px solid var(--lw-line); background:#fff; color:var(--lw-muted); font:inherit; font-size:12px; padding:5px 12px; border-radius:999px; cursor:pointer; }',
      '.lw-chip-on { border-color:var(--lw-accent); color:var(--lw-accent); background:color-mix(in srgb, var(--lw-accent) 8%, transparent); font-weight:600; }',
      '.lw-row-open { border:0; background:transparent; color:var(--lw-muted); cursor:pointer; padding:0 6px 0 0; font-size:11px; }',
      '.lw-row-on { background:color-mix(in srgb, var(--lw-accent) 4%, transparent); }',
      '.lw-subtable { background:#fff; border:1px solid var(--lw-line); border-radius:8px; }',
      '.lw-tag { display:inline-block; margin-left:8px; padding:1px 7px; border-radius:999px; background:var(--lw-soft); color:var(--lw-muted); font-size:11px; }',
    ].join('\n'),
  );
}

fs.writeFileSync(path, source, 'utf8');
console.log('homework library redesigned');
