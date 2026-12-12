/**
 * Seed two demonstration courses into the workbench data directory.
 *
 *   node scripts/seed-demo.mjs
 *
 * Safe to re-run: it only adds courses, never rewrites existing ones.
 */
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

const step = async (label, promise) => {
  const result = await promise;
  if (!result.ok) throw new Error(`${label}: ${result.code} ${result.message}`);
  return result.data;
};

const text = (value) => ({ kind: 'text', value });
const rows = (list) => ({ kind: 'table', rows: list });

async function seedC() {
  let course = await step(
    'create C',
    service.createCourse({
      packId: 'undergrad-lecture',
      fields: { name: 'C语言程序设计', code: 'CS101', term: '2026-2027-1', level: '本科', credits: '4' },
    }),
  );

  const add = async (parentId, title, hours) => {
    course = await step(
      `add ${title}`,
      service.addNode({ courseId: course.id, parentId, title, hours, baseRevision: course.revision }),
    );
    const bucket = parentId === null ? course.nodes : course.nodes.flatMap(deepFind(parentId));
    return bucket[bucket.length - 1];
  };

  const chapters = [];
  for (const [title, sections] of [
    ['第1章 程序设计与C语言', [['1.1 计算机与程序设计', 4], ['1.2 C程序的构成与运行', 4]]],
    ['第2章 数据类型与运算', [['2.1 基本数据类型', 4], ['2.2 运算符与表达式', 6]]],
    ['第3章 程序控制结构', [['3.1 顺序与选择结构', 6], ['3.2 循环结构', 6]]],
    ['第4章 数组与函数', [['4.1 一维数组', 6], ['4.2 函数与参数传递', 8]]],
  ]) {
    const chapter = await add(null, title, undefined);
    const made = [];
    for (const [name, hours] of sections) made.push(await add(chapter.id, name, hours));
    chapters.push({ chapter, sections: made });
  }

  const plan = await step(
    'plan',
    service.upsertArtifact({ courseId: course.id, kind: 'plan', anchorNodeId: null, baseRevision: course.revision }),
  );
  course = plan;
  const planArtifact = plan.artifacts.find((a) => a.kind === 'plan');
  course = await step(
    'plan values',
    service.patchArtifactValues({
      courseId: course.id,
      artifactId: planArtifact.id,
      baseRevision: course.revision,
      values: {
        'goals.value': text(
          '目标1 能读懂并书写结构清晰的 C 程序；\n目标2 能用数组与函数解决中等规模的问题；\n目标3 具备调试与自测意识，能定位常见的编译与运行错误。',
        ),
        'design.value': text(
          '以“小步可运行”为主线：每个语法点都配一个能跑通的完整程序，先读后写、先改后创。\n第1—3章打基础，第4章进入问题求解，每章末安排一次上机实践。',
        ),
        'assess.rows': rows([
          { method: '课堂参与与随堂练习', weight: '20', objectives: '目标1' },
          { method: '上机实践（4 次）', weight: '40', objectives: '目标2、目标3' },
          { method: '期末机试', weight: '40', objectives: '目标1、目标2' },
        ]),
      },
    }),
  );
  course = await step('plan status', service.setStatus({ courseId: course.id, artifactId: planArtifact.id, status: 'reviewed', baseRevision: course.revision }));

  const section = chapters[1].sections[0];
  const lesson = section.children[0];
  const lessonplan = await step(
    'lessonplan',
    service.upsertArtifact({ courseId: course.id, kind: 'lessonplan', anchorNodeId: lesson.id, baseRevision: course.revision }),
  );
  course = lessonplan;
  const lessonArtifact = lessonplan.artifacts.find((a) => a.kind === 'lessonplan');
  course = await step(
    'lessonplan values',
    service.patchArtifactValues({
      courseId: course.id,
      artifactId: lessonArtifact.id,
      baseRevision: course.revision,
      values: {
        'focus.value': text('int / char / float / double 的取值范围与选用；变量的声明、初始化与命名。'),
        'difficulty.value': text('整型溢出与浮点精度：学生容易把“看起来对”当成“真的对”。'),
        'methods.value': text('演示 + 现场改错。先用 sizeof 打印各类型的字节数，再故意写一个溢出的例子让学生观察。'),
        'board.value': text('左侧板书变量三要素：类型、名字、当前值；右侧写溢出示例的二进制。'),
        'homework.value': text('把课上三处改错题重做并写明错误原因；预习 2.2 运算符优先级。'),
        'process.rows': rows([
          { time: '5 min', phase: '导入', content: '提问：为什么 32767 + 1 会变成负数？引出类型的边界。' },
          { time: '15 min', phase: '讲授', content: '四种基本类型的字节数与取值范围，用 sizeof 现场验证。' },
          { time: '15 min', phase: '练习', content: '每人声明 6 个变量并打印，观察输出与预期的差异。' },
          { time: '8 min', phase: '小结', content: '归纳选型口诀：整数用 int、小数用 double、字符用 char。' },
          { time: '2 min', phase: '作业', content: '布置改错题与预习任务。' },
        ]),
      },
    }),
  );
  course = await step('lesson status', service.setStatus({ courseId: course.id, artifactId: lessonArtifact.id, status: 'draft', baseRevision: course.revision }));

  const caseTarget = chapters[3].sections[1];
  const caseResult = await step(
    'case',
    service.upsertArtifact({ courseId: course.id, kind: 'case', anchorNodeId: caseTarget.id, title: '案例：数组越界为什么没报错', baseRevision: course.revision }),
  );
  course = caseResult;
  const caseArtifact = caseResult.artifacts.find((a) => a.kind === 'case');
  course = await step(
    'case values',
    service.patchArtifactValues({
      courseId: course.id,
      artifactId: caseArtifact.id,
      baseRevision: course.revision,
      values: {
        'background.value': text('学生写冒泡排序时把循环上界写成 i <= n，程序在部分输入下“看起来正常”，换一组数据就崩溃。'),
        'problem.value': text('让学生判断这段代码是否有问题，并说明为什么有时能跑、有时不能。'),
        'solution.value': text('先带学生看内存布局，再用边界数据（n=0、n=1、逆序）逐组测试，最后用越界写覆盖相邻变量的例子演示后果。'),
        'insight.value': text('“能编译、能跑通”不等于正确；边界条件是需要专门设计来验证的，而不是碰巧没触发。'),
      },
    }),
  );
  course = await step('case status', service.setStatus({ courseId: course.id, artifactId: caseArtifact.id, status: 'draft', baseRevision: course.revision }));
  return course.id;
}

function deepFind(id) {
  return (node) => (node.id === id ? [node] : (node.children ?? []).flatMap(deepFind(id)));
}

async function seedVocational() {
  let course = await step(
    'create vocational',
    service.createCourse({
      packId: 'vocational-task-driven',
      fields: { name: 'Web前端开发实训', code: 'WEB201', term: '2026-2027-1', level: '高职', credits: '3' },
    }),
  );
  const add = async (parentId, title, hours) => {
    course = await step(
      `add ${title}`,
      service.addNode({ courseId: course.id, parentId, title, hours, baseRevision: course.revision }),
    );
    const bucket = parentId === null ? course.nodes : course.nodes.flatMap(deepFind(parentId));
    return bucket[bucket.length - 1];
  };

  const tasks = [];
  for (const [project, list] of [
    ['项目一 静态页面搭建', [['任务1 页面结构设计', 4], ['任务2 样式与布局', 6]]],
    ['项目二 交互与数据', [['任务3 DOM 操作', 8], ['任务4 表单与校验', 6]]],
  ]) {
    const proj = await add(null, project, undefined);
    for (const [name, hours] of list) tasks.push(await add(proj.id, name, hours));
  }

  const task = tasks[0];
  const taskbook = await step(
    'taskbook',
    service.upsertArtifact({ courseId: course.id, kind: 'taskbook', anchorNodeId: task.id, baseRevision: course.revision }),
  );
  course = taskbook;
  const taskArtifact = taskbook.artifacts.find((a) => a.kind === 'taskbook');
  course = await step(
    'taskbook values',
    service.patchArtifactValues({
      courseId: course.id,
      artifactId: taskArtifact.id,
      baseRevision: course.revision,
      values: {
        'name.value': text('校园社团招新页面结构搭建'),
        'background.value': text('学院社团招新季，各社团需要一个统一的招新页面。要求一周内上线，可交付、可验收。'),
        'target.value': text('能按设计稿切出语义化 HTML 结构；能用语义标签表达区块关系；能通过标准校验。'),
        'deliverables.value': text('index.html、结构说明（一张区块标注图）、自测记录表。'),
        'steps.rows': rows([
          { step: '1', content: '分析设计稿，标注区块与层级', hours: '1' },
          { step: '2', content: '用语义标签搭建骨架', hours: '2' },
          { step: '3', content: '自测：结构校验与可访问性检查', hours: '1' },
        ]),
        'grading.rows': rows([
          { point: '结构准确', weight: '40', criteria: '区块划分与设计稿一致，无遗漏' },
          { point: '语义合理', weight: '30', criteria: '使用 header/main/section 等语义标签' },
          { point: '通过校验', weight: '30', criteria: '标准校验无错误' },
        ]),
      },
    }),
  );
  course = await step('taskbook status', service.setStatus({ courseId: course.id, artifactId: taskArtifact.id, status: 'reviewed', baseRevision: course.revision }));
  return course.id;
}

const cId = await seedC();
const vId = await seedVocational();
const list = await service.listCourses();
console.log(`dataRoot: ${dataRoot}`);
console.log(`seeded: ${cId}, ${vId}`);
console.log(`courses now: ${list.data.length} → ${list.data.map((c) => c.name).join(' / ')}`);
