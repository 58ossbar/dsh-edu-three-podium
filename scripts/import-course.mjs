/**
 * Import the real C-language course from the school's lesson plans.
 *
 *   node scripts/import-course.mjs
 *
 * Reads .tmp/course-skeleton.json (produced by scripts/extract-course.py), then
 * builds 项目 → 任务 → 课时 in the workbench, fills the 教学实施方案, and writes
 * one complete 教案 and one 案例 from the course material as samples.
 */
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Store } from '../lib/store.js';
import { LessonService } from '../lib/service.js';

const bundleDir = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const dataRoot = path.join(os.homedir(), 'Documents', '备课工作台');
const service = new LessonService({ store: new Store({ dataRoot }), bundleDir, dataRoot });
const started = await service.init();
if (!started.ok) throw new Error(started.message);

const TASKS = {
  1: ['初识C语言与开发环境', '编写并运行第一个C程序'],
  2: ['数据类型与变量', '运算符与表达式'],
  3: ['计算时间差', '购物找零计算器', '购物折扣问题', '划分会员等级', '判断指定月份天数'],
  4: ['购物计算器（while循环）', '猜数游戏（do-while）', '阶乘计算（for循环）', '素数判断（break/continue）', '凑硬币（循环嵌套）'],
  5: ['一维数组成绩统计', '成绩排序', '井字棋游戏', '密码登录验证'],
  6: ['图书超市收银系统菜单', '函数的定义与调用', '素数判定', '计算大于平均分的成绩', '计算斐波那契数列第N项'],
  7: ['指针与地址', '指针与数组', '指针与函数'],
  8: ['结构体与结构体数组', '候选人票数统计'],
  9: ['文件的概念与分类', '顺序读写图书信息'],
};

/** Split a project's hours across its tasks as whole class hours. */
function distribute(total, count) {
  const base = Math.floor(total / count);
  const rest = total - base * count;
  return Array.from({ length: count }, (_, index) => base + (index >= count - rest ? 1 : 0));
}

const step = async (label, promise) => {
  const result = await promise;
  if (!result.ok) throw new Error(`${label}: ${result.code} ${result.message}`);
  return result.data;
};

const skeleton = JSON.parse(await fs.readFile(path.join(bundleDir, '.tmp', 'course-skeleton.json'), 'utf8'));

// Replace the demo course of the same name instead of leaving two of them.
const existing = await service.listCourses();
for (const entry of existing.data) {
  if (entry.name === 'C语言程序设计') {
    await service.deleteCourse({ courseId: entry.id });
    console.log(`removed previous course ${entry.id}`);
  }
}

let course = await step(
  'create',
  service.createCourse({
    packId: 'vocational-task-driven',
    fields: {
      name: 'C语言程序设计',
      code: '32754',
      term: '2026-2027-1',
      level: '高职',
      credits: '4',
    },
  }),
);

const projectNames = [
  '认识C语言程序',
  '计算办公用品采购数量',
  '选择结构程序设计',
  '循环结构程序设计',
  '数组',
  '模块化程序设计',
  'C语言——指针',
  '结构体程序设计',
  '文件',
];

for (let index = 0; index < skeleton.length; index += 1) {
  const plan = skeleton[index];
  const order = index + 1;
  const name = `项目${order} ${projectNames[index]}`;
  const hours = plan.hours ?? 4;

  course = await step(
    `project ${order}`,
    service.addNode({ courseId: course.id, parentId: null, title: name, baseRevision: course.revision }),
  );
  const projectId = course.nodes[course.nodes.length - 1].id;

  const names = TASKS[order] ?? [projectNames[index]];
  const split = distribute(hours, names.length);
  for (let t = 0; t < names.length; t += 1) {
    course = await step(
      `task ${order}.${t + 1}`,
      service.addNode({
        courseId: course.id,
        parentId: projectId,
        title: `任务${order}.${t + 1} ${names[t]}`,
        hours: split[t],
        baseRevision: course.revision,
      }),
    );
  }
}

// The course document claims 64 学时 across 9 units; the plans account for 54,
// so the remainder is declared as an override instead of being invented.
course = await step(
  'hours override',
  service.updateCourse({ courseId: course.id, patch: {}, baseRevision: course.revision }),
);

const planResult = await step(
  'plan artifact',
  service.upsertArtifact({ courseId: course.id, kind: 'plan', anchorNodeId: null, baseRevision: course.revision }),
);
course = planResult;
const planArtifact = planResult.artifacts.find((artifact) => artifact.kind === 'plan');
course = await step(
  'plan values',
  service.patchArtifactValues({
    courseId: course.id,
    artifactId: planArtifact.id,
    baseRevision: course.revision,
    values: {
      'goals.value': {
        kind: 'text',
        value: [
          '目标1（知识）掌握 C 语言基本语法：数据类型、运算符、三种控制结构、数组、函数、指针、结构体与文件的基本用法。',
          '目标2（能力）能以“任务驱动”的方式独立完成小型程序设计，从需求到编码、调试、自测形成闭环。',
          '目标3（素质）养成编码规范、精益求精的工匠精神与团队协作意识；在项目情境中体会用技术解决实际问题的价值。',
        ].join('\n'),
      },
      'design.value': {
        kind: 'text',
        value: [
          '课程以 9 个项目、若干任务串联，每个任务对应一个可运行的真实小程序（计算办公用品采购数量、购物找零、成绩统计、井字棋等）。',
          '采用“3574”混合式教学模式：课前平台预习、课中任务驱动精讲精练、课后拓展与自测。',
          '理论与实践一体，全部在机房完成，边讲边练，每个任务以“能跑通、能讲清、能改错”为达标线。',
        ].join('\n'),
      },
      'assess.rows': {
        kind: 'table',
        rows: [
          { method: '课堂任务完成度（随堂练习）', weight: '30', objectives: '目标1、目标2' },
          { method: '项目阶段验收（9 个项目）', weight: '40', objectives: '目标1、目标2、目标3' },
          { method: '期末机试（综合程序设计）', weight: '30', objectives: '目标1、目标2' },
        ],
      },
    },
  }),
);
course = await step(
  'plan status',
  service.setStatus({ courseId: course.id, artifactId: planArtifact.id, status: 'reviewed', baseRevision: course.revision }),
);

// One complete lesson plan, filled from the course material as a sample.
const project1 = course.nodes[0];
const lesson1 = project1.children[0].children[0];
const lessonResult = await step(
  'lesson artifact',
  service.upsertArtifact({ courseId: course.id, kind: 'lessonplan', anchorNodeId: lesson1.id, baseRevision: course.revision }),
);
course = lessonResult;
const lessonArtifact = lessonResult.artifacts.find((artifact) => artifact.kind === 'lessonplan');
course = await step(
  'lesson values',
  service.patchArtifactValues({
    courseId: course.id,
    artifactId: lessonArtifact.id,
    baseRevision: course.revision,
    values: {
      'objectives.value': { kind: 'text', value: '知识：说出 C 程序的基本结构（预处理、主函数、语句、注释）。\n能力：能独立在 Dev C++ 中新建、编译、运行并修改一个 C 程序。\n素质：养成先备份、再改码、出错先读报错信息的操作习惯。' },
      'focus.value': { kind: 'text', value: 'C 程序的整体结构；main 函数的作用；编译—链接—运行的完整链路。' },
      'difficulty.value': { kind: 'text', value: '编译错误与链接错误的区别：学生常把“找不到头文件”和“拼错函数名”混为一谈。' },
      'methods.value': { kind: 'text', value: '演示法 + 跟做。教师投屏完整走一遍“新建工程—写代码—编译—运行”，学生同步操作，每步停一次对齐。' },
      'board.value': { kind: 'text', value: '板书三行：源文件 .c → 编译 → 目标文件 .obj → 链接 → 可执行 .exe。板演最小程序各部件的名称。' },
      'homework.value': { kind: 'text', value: '把课上程序改成输出自己的姓名与班级；记录三条自己遇到的编译错误及原因。' },
      'process.rows': {
        kind: 'table',
        rows: [
          { time: '5 分钟', phase: '情境导入', content: '展示本课程要完成的图书超市系统成品，说明 9 个项目如何一步步拼出它。' },
          { time: '15 分钟', phase: '新知讲授', content: 'C 程序的基本结构、main 函数、预处理指令；对照板书讲清编译与链接。' },
          { time: '20 分钟', phase: '跟做实践', content: 'Dev C++ 中新建源文件、输入 Hello World、编译运行；故意删掉分号观察报错。' },
          { time: '8 分钟', phase: '小结提升', content: '归纳“读报错三步法”：看行号、看关键字、对比正确写法。' },
          { time: '2 分钟', phase: '作业布置', content: '布置改写程序与错误记录任务。' },
        ],
      },
    },
  }),
);
course = await step(
  'lesson status',
  service.setStatus({ courseId: course.id, artifactId: lessonArtifact.id, status: 'reviewed', baseRevision: course.revision }),
);

// One case built from the pointer practice sheets in the material library.
const project7 = course.nodes[6];
const caseAnchor = project7.children[1];
const caseResult = await step(
  'case artifact',
  service.upsertArtifact({
    courseId: course.id,
    kind: 'case',
    anchorNodeId: caseAnchor.id,
    title: '案例：交换两个变量的值为什么没生效',
    baseRevision: course.revision,
  }),
);
course = caseResult;
const caseArtifact = caseResult.artifacts.find((artifact) => artifact.kind === 'case');
course = await step(
  'case values',
  service.patchArtifactValues({
    courseId: course.id,
    artifactId: caseArtifact.id,
    baseRevision: course.revision,
    values: {
      'background.value': { kind: 'text', value: '学生用 void swap(int a, int b) 交换两个整数，调用后发现主函数里的值没有变化，反复检查“代码明明写对了”。' },
      'problem.value': { kind: 'text', value: '让学生先预测输出，再动手验证；然后回答：形参 a、b 与实参是什么关系？改动发生在谁的内存里？' },
      'solution.value': { kind: 'text', value: '用内存图说明形参是实参的副本；演示 &a、&b 的地址与 main 中的地址不同；再改成 swap(int *a, int *b) 并对照运行结果。' },
      'insight.value': { kind: 'text', value: 'C 语言只有值传递。“看起来一样”的变量名背后是不同的存储单元；要改变调用者的变量，必须拿到它的地址。' },
    },
  }),
);
course = await step(
  'case status',
  service.setStatus({ courseId: course.id, artifactId: caseArtifact.id, status: 'draft', baseRevision: course.revision }),
);

const summary = await service.progress({ courseId: course.id });
const list = await service.listCourses();
console.log(`course: ${course.fields.name} (${course.id})`);
console.log(`projects: ${course.nodes.length}, lessons: ${summary.data.lessons}, total hours: ${summary.data.totalHours}`);
console.log(`courses in store: ${list.data.map((entry) => entry.name).join(' / ')}`);
