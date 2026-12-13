import fs from 'node:fs';

const file = 'src/client.js';
let source = fs.readFileSync(file, 'utf8');
const before = source;

// exam detail rows: date / time / minutes / room, no "课上节点"
source = source.replace(
  `                                            h('th', null, '班级'),
                                            h('th', null, '课上节点'),
                                            h('th', { style: { width: 210 } }, '截止'),
                                            h('th', { style: { width: 160 } }, '操作'),`,
  `                                            h('th', null, '班级'),
                                            h('th', null, isExam ? '考试时间' : '课上节点'),
                                            h('th', { style: { width: 210 } }, isExam ? '时长 · 考场' : '截止'),
                                            h('th', { style: { width: 160 } }, '操作'),`,
);

source = source.replace(
  `                                              h('td', null, record.className || '（未填班级）'),
                                              h('td', null, node?.title ?? '—'),
                                              h(
                                                'td',
                                                null,
                                                \`第 \${record.week} 周 星期\${'一二三四五六日'[Number(record.weekday) - 1] ?? ''}\${dueDateOf(record, course) ? \` · \${dueDateOf(record, course)}\` : ''}\`,
                                              ),`,
  `                                              h('td', null, record.className || '（未填班级）'),
                                              isExam
                                                ? h(
                                                    'td',
                                                    null,
                                                    record.date
                                                      ? \`\${record.date} \${record.time || ''}\`
                                                      : '时间待定',
                                                  )
                                                : h('td', null, node?.title ?? '—'),
                                              isExam
                                                ? h(
                                                    'td',
                                                    null,
                                                    \`\${record.minutes || 90} 分钟\${record.room ? \` · \${record.room}\` : ''}\`,
                                                  )
                                                : h(
                                                    'td',
                                                    null,
                                                    \`第 \${record.week} 周 星期\${'一二三四五六日'[Number(record.weekday) - 1] ?? ''}\${dueDateOf(record, course) ? \` · \${dueDateOf(record, course)}\` : ''}\`,
                                                  ),`,
);

// cancelling an exam uses the exam action
source = source.replace(
  `                                                    onClick: () => void mutate('homework', { op: 'delete', homeworkId: record.id }),
                                                  },
                                                  '撤销',`,
  `                                                    onClick: () =>
                                                      void mutate(isExam ? 'exam' : 'homework', isExam
                                                        ? { op: 'delete', examId: record.id }
                                                        : { op: 'delete', homeworkId: record.id }),
                                                  },
                                                  '撤销',`,
);

// empty-state wording
source = source.replace(
  "'还没布置给任何班级。点「布置」选择节点、周次和班级。'",
  "isExam ? '还没安排考试。点「安排」选择日期、时长和班级。' : '还没布置给任何班级。点「布置」选择节点、周次和班级。'",
);

// an 安排 button also belongs in the editor header for exam papers
source = source.replace(
  `                current && !isExam
                  ? h('button', { className: 'lw-btn', onClick: () => openAssign(current) }, '布置')
                  : null,`,
  `                current && !isExam
                  ? h('button', { className: 'lw-btn', onClick: () => openAssign(current) }, '布置')
                  : null,
                current && isExam
                  ? h('button', { className: 'lw-btn', onClick: () => openSchedule(current) }, '安排考试')
                  : null,`,
);

if (source === before) throw new Error('nothing changed');
fs.writeFileSync(file, source, 'utf8');
console.log('exam detail rows wired');
