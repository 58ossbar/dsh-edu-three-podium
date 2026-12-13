import fs from 'node:fs';

const file = 'src/client.js';
let source = fs.readFileSync(file, 'utf8');
const gen = fs.readFileSync('scripts/.papergen.js', 'utf8');
const before = source;

// 1) generator next to the other homework helpers
if (!source.includes('function buildPaper(')) {
  const anchor = '    /** Inline export bar';
  const fallback = '    function HomeworkPanel(';
  const at = source.includes(anchor) ? anchor : fallback;
  if (!source.includes(at)) throw new Error('anchor missing');
  source = source.replace(at, gen + at);
}

// 2) a button in the homework head that builds and saves a paper
if (!source.includes("'AI 组卷'")) {
  const anchor = `          current ? null : h('button', {
            className: 'lw-btn lw-btn-primary',`;
  if (!source.includes(anchor)) throw new Error('new-assignment button missing');
  source = source.replace(
    anchor,
    `          h(
            'button',
            {
              className: 'lw-btn lw-btn-ghost',
              title: '用本节正文自动组一份 100 分试卷，生成后可继续改题',
              onClick: () =>
                setDialog({
                  title: 'AI 组卷',
                  hint: '从选中节的正文抽题，覆盖判断、选择、填空、简答四类，满分 100。生成后可以直接改题、导出学生版/教师版。',
                  columns: 1,
                  fields: [
                    { key: 'nodeId', label: '内容来源（节）', value: nodeChoices[0]?.value ?? '', choices: nodeChoices },
                    { key: 'total', label: '满分', value: '100' },
                  ],
                  confirm: '生成试卷',
                  onSubmit: (values) =>
                    void (async () => {
                      const node = findNode(course.nodes, values.nodeId);
                      if (!node) {
                        onNotice?.({ text: '请先选择一个有正文的节' });
                        return;
                      }
                      const paper = buildPaper({ course, node, total: Number(values.total) || 100 });
                      const updated = await mutate('assignment', { op: 'upsert', patch: paper });
                      if (!updated) return;
                      const created = (updated.assignmentLibrary ?? []).find((item) => item.title === paper.title);
                      if (created) setOpenId(created.id);
                      onNotice?.({ text: \`已生成「\${paper.title}」：\${paper.questions.length} 题，满分 \${paper.questions.reduce((sum, q) => sum + q.score, 0)} 分\` });
                    })(),
                }),
            },
            'AI 组卷',
          ),
${anchor}`,
  );
}

if (source === before) throw new Error('nothing changed');
fs.writeFileSync(file, source, 'utf8');
fs.rmSync('scripts/.papergen.js', { force: true });
console.log('AI paper builder wired');
