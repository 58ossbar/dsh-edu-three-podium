import fs from 'node:fs';

const file = 'src/client.js';
let source = fs.readFileSync(file, 'utf8');
const steps = [];

// 1) HomeworkPanel becomes scope-aware: homework library or exam library
if (!source.includes("function HomeworkPanel({ course, rows, mutate, onExport, onNotice, scope = 'homework' })")) {
  source = source.replace(
    "function HomeworkPanel({ course, rows, mutate, onExport, onNotice }) {      const library = course.assignmentLibrary ?? [];",
    `function HomeworkPanel({ course, rows, mutate, onExport, onNotice, scope = 'homework' }) {
      const isExam = scope === 'exam';
      const library = (course.assignmentLibrary ?? []).filter(
        (item) => (item.kind ?? 'homework') === scope,
      );`,
  );
  steps.push('scope');
}

// 2) labels follow the scope
source = source.split("h('div', { className: 'lw-mid-title' }, '作业库'),").join(
  "h('div', { className: 'lw-mid-title' }, isExam ? '试卷库' : '作业库'),",
);
source = source.replace(
  "`${library.length} 份作业 · 已布置 ${homework.length} 次`",
  "`${library.length} 份${isExam ? '试卷' : '作业'} · 已布置 ${homework.length} 次`",
);
source = source.replace(
  "}, '+ 新建作业')",
  "}, isExam ? '+ 新建试卷' : '+ 新建作业')",
);
source = source.replace(
  "'作业库是空的。点「新建作业」开始攒题，题目可以反复布置给不同课时和班级。'",
  "isExam ? '试卷库是空的。点「AI 组卷」从某一节的正文生成一份 100 分试卷。' : '作业库是空的。点「新建作业」开始攒题，题目可以反复布置给不同课时和班级。'",
);

// 3) saving keeps the kind, so the two libraries stay apart
source = source.replace(
  `            patch: {
              title: nextDraft.title,
              note: nextDraft.note,
              knowledge: nextDraft.knowledge,
              difficulty: nextDraft.difficulty,
              questions: nextDraft.questions,
            },`,
  `            patch: {
              title: nextDraft.title,
              note: nextDraft.note,
              knowledge: nextDraft.knowledge,
              difficulty: nextDraft.difficulty,
              questions: nextDraft.questions,
              kind: scope,
            },`,
);
source = source.replace(
  "const fresh = { id: '', title: '未命名作业', note: '', knowledge: '', difficulty: '易', questions: [] };",
  "const fresh = { id: '', title: isExam ? '未命名试卷' : '未命名作业', note: '', knowledge: '', difficulty: '易', questions: [], kind: scope };",
);

// 4) no assignment step for an exam paper
source = source.replace(
  "h('button', { className: 'lw-btn lw-btn-ghost', onClick: () => openAssign(assignment) }, '布置'),",
  "isExam ? null : h('button', { className: 'lw-btn lw-btn-ghost', onClick: () => openAssign(assignment) }, '布置'),",
);
source = source.replace(
  `                current
                  ? h('button', { className: 'lw-btn', onClick: () => openAssign(current) }, '布置')
                  : null,`,
  `                current && !isExam
                  ? h('button', { className: 'lw-btn', onClick: () => openAssign(current) }, '布置')
                  : null,`,
);

// 5) the AI paper button writes with the right kind and default total
source = source.replace(
  "const paper = buildPaper({ course, node, total: Number(values.total) || 100 });\n                      const updated = await mutate('assignment', { op: 'upsert', patch: paper });",
  "const paper = buildPaper({ course, node, total: Number(values.total) || 100 });\n                      const updated = await mutate('assignment', { op: 'upsert', patch: { ...paper, kind: scope } });",
);
source = source.replace(
  "                      const created = (updated.assignmentLibrary ?? []).find((item) => item.title === paper.title);",
  "                      const created = (updated.assignmentLibrary ?? []).find(\n                        (item) => item.title === paper.title && (item.kind ?? 'homework') === scope,\n                      );",
);

// 6) workbench: homework tab renders scope homework, exam tab renders scope exam
source = source.replace(
  `                ? h(HomeworkPanel, {
                    course,
                    rows,
                    mutate,
                    onNotice: (value) => setNotice(value),
                    onExport: doHomeworkExport,
                  })`,
  `                ? h(HomeworkPanel, {
                    course,
                    rows,
                    mutate,
                    scope: 'homework',
                    onNotice: (value) => setNotice(value),
                    onExport: doHomeworkExport,
                  })`,
);

// 7) replace the placeholder ExamPanel with the real library
const examStart = source.indexOf("    /** Reserved slot: exam papers will reuse the assignment library shape. */");
if (examStart < 0) throw new Error('ExamPanel missing');
const examEnd = source.indexOf("    function ", source.indexOf("function ExamPanel("));
const nextBlock = `    /** Exam papers: same question model as homework, kept in their own list. */
    function ExamPanel({ course, rows, mutate, onExport, onNotice }) {
      return h(HomeworkPanel, {
        course,
        rows,
        mutate,
        scope: 'exam',
        onExport,
        onNotice,
      });
    }

`;
source = source.slice(0, examStart) + nextBlock + source.slice(examEnd);
steps.push('exam panel');

// 8) exam tab has to pass the same props
source = source.replace(
  "examMode && course ? h(ExamPanel, { course }) : null,",
  `examMode && course
                ? h(ExamPanel, {
                    course,
                    rows,
                    mutate,
                    onNotice: (value) => setNotice(value),
                    onExport: doHomeworkExport,
                  })
                : null,`,
);

fs.writeFileSync(file, source, 'utf8');
console.log('applied:', steps.join(', '));
