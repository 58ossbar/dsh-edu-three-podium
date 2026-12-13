import fs from 'node:fs';

const file = 'src/client.js';
let source = fs.readFileSync(file, 'utf8');
const before = source;

// 1) exam schedules live next to homework records
if (!source.includes('const exams = course.exams ?? [];')) {
  source = source.replace(
    "      const homework = course.homework ?? [];",
    "      const homework = course.homework ?? [];\n      const exams = course.exams ?? [];",
  );
}

// 2) rows read the right collection and show what an exam row needs
source = source.replace(
  "                        const records = homework.filter((item) => item.libraryId === assignment.id);",
  `                        const records = (isExam ? exams : homework).filter(
                          (item) => item.libraryId === assignment.id,
                        );`,
);

// 3) the status cell: date for exams, classes for homework
source = source.replace(
  `                              records.length === 0
                                ? h('span', { className: 'lw-count' }, '未布置')
                                : h(
                                    'button',
                                    { className: 'lw-btn lw-btn-ghost', onClick: () => setExpanded(open ? null : assignment.id) },
                                    \`\${classes.length || 1} 个班 · \${records.length} 次\`,
                                  ),`,
  `                              records.length === 0
                                ? h('span', { className: 'lw-count' }, isExam ? '未安排' : '未布置')
                                : h(
                                    'button',
                                    { className: 'lw-btn lw-btn-ghost', onClick: () => setExpanded(open ? null : assignment.id) },
                                    isExam
                                      ? \`\${classes.length || 1} 个班 · \${records[0].date || '待定'}\`
                                      : \`\${classes.length || 1} 个班 · \${records.length} 次\`,
                                  ),`,
);

// 4) an 安排 button for exam rows
source = source.replace(
  "isExam ? null : h('button', { className: 'lw-btn lw-btn-ghost', onClick: () => openAssign(assignment) }, '布置'),",
  `isExam
                                ? h('button', { className: 'lw-btn lw-btn-ghost', onClick: () => openSchedule(assignment) }, '安排')
                                : h('button', { className: 'lw-btn lw-btn-ghost', onClick: () => openAssign(assignment) }, '布置'),`,
);

// 5) schedule dialog, right after openAssign
if (!source.includes('const openSchedule = ')) {
  const anchor = '      if (false) setOpenId(null);';
  const block = `      const openSchedule = (assignment) => {
        setDialog({
          title: \`安排考试：\${assignment.title}\`,
          hint: '一场考试可以同时安排给多个班级；日期与时长会印在试卷卷头上。',
          columns: 2,
          fields: [
            { key: 'date', label: '考试日期（如 2027-01-08）', value: '' },
            { key: 'time', label: '开始时间（如 09:00）', value: '09:00' },
            { key: 'minutes', label: '时长（分钟）', value: '90' },
            { key: 'room', label: '考场', value: '' },
            { key: 'className', label: '班级（多个用逗号分隔）', value: '', wide: true },
          ],
          confirm: '安排',
          onSubmit: (values) =>
            void (async () => {
              const classes = String(values.className ?? '')
                .split(/[,，、\\s]+/)
                .map((name) => name.trim())
                .filter(Boolean);
              await mutate('exam', {
                op: 'schedule',
                patch: {
                  libraryId: assignment.id,
                  date: values.date ?? '',
                  time: values.time ?? '',
                  minutes: Number(values.minutes) || 90,
                  room: values.room ?? '',
                  classNames: classes,
                },
              });
              onNotice?.({
                text: classes.length > 1
                  ? \`已安排「\${assignment.title}」给 \${classes.length} 个班：\${values.date || '待定'}\`
                  : \`已安排「\${assignment.title}」：\${values.date || '待定'} \${values.time || ''}\`,
              });
            })(),
        });
      };

`;
  if (!source.includes(anchor)) throw new Error('anchor missing');
  source = source.replace(anchor, block + anchor);
}

// 6) the detail table: exam columns differ from homework
source = source.replace(
  `                                  records.length === 0
                                    ? h('div', { className: 'lw-count', style: { padding: '6px 2px' } }, '还没布置给任何班级。点「布置」选择节点、周次和班级。')`,
  `                                  records.length === 0
                                    ? h(
                                        'div',
                                        { className: 'lw-count', style: { padding: '6px 2px' } },
                                        isExam
                                          ? '还没安排考试。点「安排」选择日期、时长和班级。'
                                          : '还没布置给任何班级。点「布置」选择节点、周次和班级。',
                                      )`,
);

if (source === before) throw new Error('nothing changed');
fs.writeFileSync(file, source, 'utf8');
console.log('exam schedule UI wired');
