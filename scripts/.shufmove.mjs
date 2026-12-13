import fs from 'node:fs';

const file = 'src/client.js';
let source = fs.readFileSync(file, 'utf8');
const before = source;
const steps = [];

// 1) drop 打开 / 安排考试 from the row menu: they are already inline buttons
const menuOpen = `                h('button', { className: 'lw-ctx-item', onClick: () => { const item = rowMenu.assignment; setRowMenu(null); setOpenId(item.id); } }, '打开'),\n`;
if (source.includes(menuOpen)) {
  source = source.replace(menuOpen, '');
  steps.push('menu-open');
}
const menuSchedule = / {16}h\(\n {18}'button',\n {20}\{\n {22}className: 'lw-ctx-item',\n {22}onClick: \(\) => \{\n {24}const item = rowMenu\.assignment;\n {24}setRowMenu\(null\);\n {24}if \(isExam\) openSchedule\(item\);\n {24}else openAssign\(item\);\n {22}\},\n {20}\},\n {18}isExam \? '安排考试' : '布置到课时',\n {16}\),\n/;
if (menuSchedule.test(source)) {
  source = source.replace(menuSchedule, '');
  steps.push('menu-schedule');
}

// 2) the two shuffle buttons leave the editor header
const shuffleButtons = /\n {16}draft && \(draft\.questions \?\? \[\]\)\.length > 0\n {18}\? h\(\n {20}'button',\n {22}\{[\s\S]*?'题目乱序',\n {18}\)\n {16}: null,\n {16}draft && \(draft\.questions \?\? \[\]\)\.some\(\(question\) => question\.kind === 'choice'\)\n {18}\? h\(\n {20}'button',\n {22}\{[\s\S]*?'选项乱序',\n {18}\)\n {16}: null,\n/;
if (shuffleButtons.test(source)) {
  source = source.replace(shuffleButtons, '\n');
  steps.push('header-buttons');
}

// 3) the paper dialog asks for the shuffle policy instead
if (!source.includes("key: 'shuffleQuestions'")) {
  source = source.replace(
    "                    { key: 'total', label: '满分', value: '100' },",
    `                    { key: 'total', label: '满分', value: '100' },
                    {
                      key: 'shuffleQuestions',
                      label: '题目顺序',
                      value: 'yes',
                      choices: [
                        { value: 'yes', label: '打乱（同一题型内）' },
                        { value: 'no', label: '按生成顺序' },
                      ],
                    },
                    {
                      key: 'shuffleOptions',
                      label: '选项顺序',
                      value: 'yes',
                      choices: [
                        { value: 'yes', label: '打乱（答案自动对应）' },
                        { value: 'no', label: '按生成顺序' },
                      ],
                    },`,
  );
  steps.push('dialog-fields');
}

// 4) apply the policy right after generation
source = source.replace(
  "                      const paper = buildPaper({ course, node: source_, total: Number(values.total) || 100 });",
  `                      let paper = buildPaper({ course, node: source_, total: Number(values.total) || 100 });
                      if (values.shuffleOptions === 'yes') {
                        paper = { ...paper, questions: shuffleOptions(paper.questions) };
                      }
                      if (values.shuffleQuestions === 'yes') {
                        paper = { ...paper, questions: shuffleQuestions(paper.questions) };
                      }`,
);

if (source === before) throw new Error('nothing changed');
fs.writeFileSync(file, source, 'utf8');
console.log('applied:', steps.join(', '));
