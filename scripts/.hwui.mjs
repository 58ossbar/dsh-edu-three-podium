import fs from 'node:fs';

const file = 'src/client.js';
let source = fs.readFileSync(file, 'utf8');
const before = source;

// ---------- 1) list rows: preview + export without opening ----------
source = source.replace(
  `                            h('button', { className: 'lw-btn lw-btn-ghost', onClick: () => setOpenId(assignment.id) }, '打开'),
                            h('button', { className: 'lw-btn lw-btn-ghost', onClick: () => openAssign(assignment) }, '布置'),`,
  `                            h('button', { className: 'lw-btn lw-btn-ghost', onClick: () => setOpenId(assignment.id) }, '打开'),
                            h('button', { className: 'lw-btn lw-btn-ghost', onClick: () => openPreview(assignment, null) }, '预览'),
                            h('button', { className: 'lw-btn lw-btn-ghost', onClick: () => openAssign(assignment) }, '布置'),
                            h('button', { className: 'lw-btn lw-btn-ghost', onClick: () => askExport(assignment, null) }, '导出'),`,
);

// ---------- 2) assigned rows: preview + export + undo ----------
source = source.replace(
  `                            h(
                              'td',
                              null,
                              h(
                                'button',
                                {
                                  className: 'lw-btn lw-btn-ghost',
                                  style: { color: '#dc2626' },
                                  onClick: () => void mutate('homework', { op: 'delete', homeworkId: item.id }),
                                },
                                '撤销',
                              ),
                            ),`,
  `                            h(
                              'td',
                              null,
                              assignment
                                ? h(
                                    'button',
                                    { className: 'lw-btn lw-btn-ghost', onClick: () => openPreview(assignment, item) },
                                    '预览',
                                  )
                                : null,
                              assignment
                                ? h(
                                    'button',
                                    { className: 'lw-btn lw-btn-ghost', onClick: () => askExport(assignment, item) },
                                    '导出',
                                  )
                                : null,
                              h(
                                'button',
                                {
                                  className: 'lw-btn lw-btn-ghost',
                                  style: { color: '#dc2626' },
                                  onClick: () => void mutate('homework', { op: 'delete', homeworkId: item.id }),
                                },
                                '撤销',
                              ),
                            ),`,
);

// ---------- 3) state + handlers inside HomeworkPanel ----------
source = source.replace(
  "      const [saving, setSaving] = useState(false);\n      const current = library.find((item) => item.id === openId) ?? null;",
  `      const [saving, setSaving] = useState(false);
      const [preview, setPreview] = useState(null);
      const current = library.find((item) => item.id === openId) ?? null;

      const openPreview = (assignment, record) => setPreview({ assignment, record, teacher: false });

      const askExport = (assignment, record) => {
        setDialog({
          title: \`导出「\${assignment.title}」\`,
          hint: record
            ? '按这次布置导出：带截止时间与班级。学生版不含答案。'
            : '导出这份作业本身；学生版不含答案与评分点。',
          columns: 1,
          fields: [
            {
              key: 'mode',
              label: '版本',
              value: 'student',
              choices: [
                { value: 'student', label: '学生版（只有题目与作答空位）' },
                { value: 'teacher', label: '教师版（含答案、评分点、解析）' },
              ],
            },
            {
              key: 'format',
              label: '格式',
              value: 'docx',
              choices: [
                { value: 'docx', label: 'Word (.docx)' },
                { value: 'md', label: 'Markdown (.md)' },
                { value: 'html', label: 'HTML（可打印成 PDF）' },
              ],
            },
          ],
          confirm: '导出',
          onSubmit: (values) => onExport(assignment, values.mode, values.format, record),
        });
      };`,
);

// ---------- 4) preview modal at the end of the panel ----------
source = source.replace(
  "        dialog ? h(PromptDialog, { dialog, onClose: () => setDialog(null) }) : null,\n      );\n    }",
  `        dialog ? h(PromptDialog, { dialog, onClose: () => setDialog(null) }) : null,
        preview
          ? h(HomeworkPreview, {
              course,
              assignment: preview.assignment,
              record: preview.record,
              teacher: preview.teacher,
              onToggleTeacher: () =>
                setPreview((current) => ({ ...current, teacher: !current.teacher })),
              onClose: () => setPreview(null),
              onExport: (mode, format) => onExport(preview.assignment, mode, format, preview.record),
            })
          : null,
      );
    }`,
);

if (source === before) {
  console.error('no replacement made');
  process.exit(1);
}
fs.writeFileSync(file, source, 'utf8');
console.log('homework panel: preview and export wired');
