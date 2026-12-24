import test from 'node:test';
import assert from 'node:assert/strict';
import { renderMathHtml, renderMathInHtml, splitMath, extractMath, hasMath } from '../lib/math.js';
import { KATEX_CSS } from '../lib/katex-style.js';
import { parseQuestionText } from '../lib/question-import.js';

test('math: renders inline and display LaTeX with MathML for Word', () => {
  const html = renderMathHtml('由 $F=ma$ 得 $$E_k=\\frac{1}{2}mv^2$$');
  assert.ok(html.includes('class="katex"'));
  assert.ok(html.includes('<math'));
  assert.ok(html.includes('<annotation encoding="application/x-tex">'));
  assert.deepEqual(extractMath('已知 $a^2$ 与 $$\\sum_{i=1}^n i$$'), ['a^2', '\\sum_{i=1}^n i']);
  assert.equal(hasMath('纯文本'), false);
  assert.equal(hasMath('含 $x$ 公式'), true);
  assert.equal(splitMath('a $x$ b')[0].type, 'text');
  assert.ok(KATEX_CSS.length > 0 && KATEX_CSS.includes('data:font/woff2;base64,'));
});

test('math: renderMathInHtml renders formulas inside rich-text HTML without breaking tags/entities', () => {
  const src = '<p>牛顿第二定律 $F=ma$，且 $a&gt;0$ 与 5&gt;3</p><p>$$E_k=\\frac{1}{2}mv^2$$</p>';
  const html = renderMathInHtml(src, 'html');
  assert.ok(html.includes('<p>牛顿第二定律 <span class="katex"'));
  assert.ok(html.includes('与 5&gt;3'), 'keeps HTML entities outside formulas untouched');
  assert.ok(html.includes('class="katex-display"'), 'display math renders as block');
  assert.ok(html.includes('</p><p>'), 'tags preserved');
  assert.ok(html.includes('&gt;'), 'decoded > inside $a>0$ renders via KaTeX');

  const docx = renderMathInHtml(src, 'docx');
  assert.ok(docx.includes('<span data-math="&lt;math'), 'Word gets MathML span');
  assert.ok(docx.includes('F=ma'), 'Word keeps latex text');
  assert.ok(docx.includes('与 5&gt;3'), 'Word keeps entities outside formulas');
  assert.ok(!docx.includes('class="katex"'), 'docx mode has no KaTeX HTML');
});

test('math: escapes raw HTML outside formulas and never trusts \\href', () => {
  const html = renderMathHtml('<img src=x onerror=alert(1)> $x$');
  assert.ok(html.includes('&lt;img'));
  assert.ok(!html.includes('<img src=x'));
  const malicious = renderMathHtml('$\\href{javascript:alert(1)}{x}$');
  assert.ok(!malicious.includes('<a '), '\\href must not create a link');
  assert.ok(!malicious.includes('href="javascript:'));
});

test('import: parses mixed physics/math questions with LaTeX, answers, explanations', () => {
  const text = [
    '一、选择题（共 36 分）',
    '1. 物体受力 $F=ma$，当 $m=2\\,\\mathrm{kg}$、$a=3\\,\\mathrm{m/s^2}$ 时合力为（　）（3 分）',
    'A. $4\\,\\mathrm{N}$',
    'B. $6\\,\\mathrm{N}$',
    'C. $8\\,\\mathrm{N}$',
    'D. $12\\,\\mathrm{N}$',
    '答案：B',
    '解析：由牛顿第二定律 $F=ma=2\\times 3=6\\,\\mathrm{N}$。',
    '知识点：牛顿第二定律',
    '2. 下列说法正确的有（　）',
    'A. 标量有方向',
    'B. 位移是矢量',
    '答案：B',
    '二、填空题',
    '3. 一元二次方程 $ax^2+bx+c=0$ 的求根公式为 ____ 。',
    '答案：$x=\\frac{-b\\pm\\sqrt{b^2-4ac}}{2a}$',
    '三、判断题',
    '4. 加速度为零时速度一定为零。（　）',
    '答案：错误',
    '四、简答题',
    '5. 简述动能定理。（5 分）',
    '参考答案：合外力做功等于动能变化量。',
    '评分点：合外力做功；动能变化量',
  ].join('\n');
  const { questions } = parseQuestionText(text);
  assert.equal(questions.length, 5);
  assert.equal(questions[0].kind, 'choice');
  assert.equal(questions[0].answer, 'B');
  assert.equal(questions[0].score, 3);
  assert.equal(questions[0].options.length, 4);
  assert.ok(questions[0].stem.includes('$F=ma$'));
  assert.ok(questions[0].explain.includes('$F=ma=2\\times 3=6\\,\\mathrm{N}$'));
  assert.equal(questions[0].knowledge, '牛顿第二定律');
  assert.equal(questions[1].kind, 'choice');
  assert.equal(questions[2].kind, 'blank');
  assert.equal(questions[2].answers[0], '$x=\\frac{-b\\pm\\sqrt{b^2-4ac}}{2a}$');
  assert.equal(questions[3].kind, 'judge');
  assert.equal(questions[3].answer, 'false');
  assert.equal(questions[4].kind, 'short');
  assert.equal(questions[4].score, 5);
  assert.deepEqual(questions[4].points, ['合外力做功', '动能变化量']);
});

test('import: protects multi-line display math and tolerates mixed numbering', () => {
  const text = [
    '1. 计算积分：',
    '$$',
    '\\int_0^1 x^2\\,dx',
    '$$',
    '答案：$\\frac{1}{3}$',
    '(2) 判断 $\\pi>3$ 是否成立。',
    '答案：对',
  ].join('\n');
  const { questions } = parseQuestionText(text);
  assert.equal(questions.length, 2);
  assert.ok(questions[0].stem.includes('$$\\int_0^1 x^2\\,dx$$'));
  assert.equal(questions[0].answer, '$\\frac{1}{3}$');
  assert.equal(questions[1].kind, 'judge');
  assert.equal(questions[1].answer, 'true');
});

test('import: unnumbered pasted text falls back to one editable question', () => {
  const { questions, skipped } = parseQuestionText('$F=ma$、$\\frac{1}{2}mv^2$');
  assert.equal(questions.length, 1);
  assert.equal(skipped, 0);
  assert.equal(questions[0].stem, '$F=ma$、$\\frac{1}{2}mv^2$');
  assert.equal(questions[0].kind, 'short');
});

test('import: plain exam-platform export with 第N题（X分）, (A) options and student-answer noise', () => {
  const text = [
    '一、单选共10题（共计20.0分）学生得分：12.0分',
    '第1题（2分） 题号:5219 试题最终得分：2.0分 关于建立函数库的目的,以下正确的说法是()。',
    '(A)提高程序的可读性 (B)减少程序的篇幅 (C)减少程序文件所占内存 (D)降低程序的可读性',
    '答案：A 学生答案：B',
    '第3题（2分） 题号:5501',
    '试题最终得分：0.0分',
    '以下正确的说法是()。',
    '(A)定义函数时，形参的类型说明可以放在函数体内',
    '(B)return后边的值不能为表达式',
    '(C)如果函数值的类型与返回值类型不一致，以函数类型为准',
    '(D)如果形参与实参类型不一致，以实参类型为准',
    '答案：C',
    '学生答案：B',
    '第4题（2分） 题号:5257',
    '试题最终得分：0.0分',
    '若不定',
  ].join('\n');
  const { questions } = parseQuestionText(text);
  assert.equal(questions.length, 3);
  assert.equal(questions[0].kind, 'choice');
  assert.equal(questions[0].score, 2);
  assert.equal(questions[0].answer, 'A');
  assert.ok(questions[0].stem.includes('关于建立函数库的目的'));
  assert.ok(!questions[0].stem.includes('学生得分'));
  assert.ok(!questions[0].stem.includes('题号:5219'));
  assert.equal(questions[1].kind, 'choice');
  assert.equal(questions[1].score, 2);
  assert.equal(questions[1].answer, 'C');
  assert.equal(questions[1].options.length, 4);
  assert.ok(questions[1].options[0].includes('形参的类型说明'));
  assert.ok(!questions[1].stem.includes('学生答案'));
  assert.equal(questions[2].score, 2);
});

test('import: multi-line exam export with standalone summary/score lines has no skips and keeps options', () => {
  const text = [
    '一、单选  共 10 题（共计 20.0 分）',
    '学生得分：12.0分',
    '',
    '第1题（2分）  题号:5219',
    '试题最终得分：0.0分',
    '',
    '关于建立函数库的目的,以下正确的说法是().',
    '(A)提高程序的可读性',
    '(B)减少程序的篇幅',
    '(C)减少程序文件所占内存',
    '(D)降低程序的可读性',
    '',
    '答案：B',
    '学生答案：A',
  ].join('\n');
  const { questions, skipped } = parseQuestionText(text);
  assert.equal(skipped, 0);
  assert.equal(questions.length, 1);
  assert.equal(questions[0].kind, 'choice');
  assert.equal(questions[0].score, 2);
  assert.equal(questions[0].answer, 'B');
  assert.deepEqual(questions[0].options, ['提高程序的可读性', '减少程序的篇幅', '减少程序文件所占内存', '降低程序的可读性']);
});

test('import: tolerates option label variants (fullwidth, brackets, space, inline dotted)', () => {
  const text = [
    '1. 全角与方括号选项（　）',
    'Ａ．甲',
    '（B）乙',
    '[C] 丙',
    '【D】丁',
    '答案：A',
    '2. 行内点号选项（　）',
    'A.提高可读性 B.减少篇幅 C.减少内存 D.降低可读性',
    '答案：B',
    '3. 双空格分隔选项（　）',
    'A  甲',
    'B  乙',
    '答案：A',
  ].join('\n');
  const { questions } = parseQuestionText(text);
  assert.equal(questions.length, 3);
  assert.deepEqual(questions[0].options, ['甲', '乙', '丙', '丁']);
  assert.equal(questions[0].answer, 'A');
  assert.deepEqual(questions[1].options, ['提高可读性', '减少篇幅', '减少内存', '降低可读性']);
  assert.equal(questions[1].answer, 'B');
  assert.deepEqual(questions[2].options, ['甲', '乙']);
  assert.equal(questions[2].answer, 'A');
});

test('import: tolerates zero-width chars and fullwidth digits from copy-paste', () => {
  const zws = '\u200b';
  const text = [
    '一、选择题',
    '1. 第一题（　）',
    'A. 甲',
    'B. 乙',
    '答案：A',
    '二、填空题',
    `${zws}２. 第二题 ____ 。`,
    '答案：3',
    `${zws}３. 第三题 ____ 。`,
    '答案：4',
  ].join('\n');
  const { questions } = parseQuestionText(text);
  assert.equal(questions.length, 3);
  assert.equal(questions[1].kind, 'blank');
  assert.equal(questions[1].stem, '第二题 ____ 。');
  assert.equal(questions[2].stem, '第三题 ____ 。');
});
