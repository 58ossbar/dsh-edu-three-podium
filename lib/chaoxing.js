/**
 * Render 三尺讲台 assignments into 超星学习通「智能导入」format.
 *
 * The text contract follows docs/chaoxing/recommendedFormat.docx and
 * docs/chaoxing/智能导入试卷格式说明.txt: numbered questions with 【题型】
 * labels, one option per line, 答案：/难易程度：/答案解析：/知识点： fields,
 * （N 分） score tails and {{ ... }} blocks for grouped questions.
 *
 * Everything here is pure: it neither writes files nor talks to Chaoxing.
 * Chaoxing's own import action is performed by the teacher in the browser.
 */
import { zipEntries } from './archive.js';
import { escapeXml } from './xml.js';

const W = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';
const R = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const LABELS = 'ABCDEFGH';

/** Chaoxing's smart-import limit for a single upload. */
export const CHAOXING_MAX_QUESTIONS = 1000;

const KIND_LABEL = {
  choice: '单选题',
  judge: '判断题',
  blank: '填空题',
  short: '简答题',
  group: '阅读理解',
};

/** Chaoxing's built-in / commonly used custom question types. */
const KNOWN_TYPES = new Set([
  '单选题', '多选题', '判断题', '填空题', '简答题', '名词解释', '计算题', '论述题',
  '程序改错', '程序填空', '编程题', '改错题', '阅读理解', '完形填空', '完型填空',
  '共用选项题', '选词填空', '材料题', '材料分析题', '案例分析题', '综合题', '实验题',
  '证明题', '分析题', '应用题', '设计题', '翻译题', '作文题', '技能题',
]);

// Chaoxing's line parser treats "a = ..." / "b);" as options A / B even without
// a dot, and strips leading whitespace (including NBSP). U+2060 WORD JOINER is
// invisible, non-whitespace in Java (trim()/strip() keep it), and folds
// consecutive code/answer lines into one Word paragraph in chaoxingDocx.
const GUARD = '\u2060';
const OPTION_START = /^\s*(?:[A-Ha-h][.、．)）]|[（(]?\d{1,3}[)）]?[.、．)）])\s*/;
const CODE_HINT = /(?:#\s*include|#\s*define|\/\*|\*\/|\b(?:void|int|char|float|double|for|while|if|return|printf|scanf|main)\b\s*[\(*])/;

/** Keep one logical line of text safe for Chaoxing's line-based parser. */
function cleanLine(text) {
  return String(text ?? '')
    .replace(/[\u200b-\u200d\u2060\ufeff]/g, '')
    .replace(/\r\n?/g, '\n')
    .replace(/\t/g, '  ')
    .replace(/\{\{/g, '｛｛')
    .replace(/\}\}/g, '｝｝')
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)
    .join(' ');
}

/** Split a multi-line field into paragraphs, dropping blank lines and code fences. */
function cleanLines(text) {
  return String(text ?? '')
    .replace(/[\u200b-\u200d\u2060\ufeff]/g, '')
    .replace(/\r\n?/g, '\n')
    .replace(/\t/g, '  ')
    .split('\n')
    .map((line) => line.trimEnd().trimStart())
    .filter((line) => line.trim() && !/^\s*```/.test(line))
    .map((line) => line.replace(/\{\{/g, '｛｛').replace(/\}\}/g, '｝｝'));
}

/** Keep line breaks in answer / explanation fields, guarding continuation lines. */
function formatAnswerField(label, lines) {
  const clean = (Array.isArray(lines) ? lines : String(lines ?? '').split('\n'))
    .map((line) => String(line ?? '').trim())
    .filter(Boolean);
  if (clean.length === 0) return [];
  const [first, ...rest] = clean;
  return [`${label}${first}`, ...rest.map((line) => `${GUARD}${line}`)];
}

function scoreTail(score) {
  const value = Number(score);
  return Number.isFinite(value) && value > 0 ? `（${value}分）` : '';
}

function difficultyLine(difficulty) {
  const value = String(difficulty ?? '').trim();
  return ['易', '中', '难'].includes(value) ? `难易程度：${value}` : '';
}

function knowledgeLine(knowledge) {
  const raw = String(knowledge ?? '').trim();
  if (!raw) return '';
  const parts = raw.split(/[；;，,、\n]+/).map((part) => part.trim()).filter(Boolean);
  return parts.length ? `知识点：${parts.join('；')}` : '';
}

function choiceLetters(answer) {
  return [...new Set((String(answer ?? '').toUpperCase().match(/[A-H]/g) ?? []))].sort();
}

function judgeAnswer(answer) {
  const raw = String(answer ?? '').trim();
  if (raw === 'false') return '错';
  if (raw === 'true') return '对';
  if (/^(错|错误|×|✗|F|false|否)$/i.test(raw)) return '错';
  if (/^(对|正确|√|✓|T|true|是)$/i.test(raw)) return '对';
  return '';
}

function answerText(question, warnings, number, explain = '') {
  switch (question.kind) {
    case 'choice': {
      const letters = choiceLetters(question.answer);
      if (letters.length === 0) warnings.push(`第 ${number} 题缺少正确答案，导入后需在超星里补设`);
      return letters.join('，');
    }
    case 'judge': {
      const answer = judgeAnswer(question.answer);
      if (!answer) warnings.push(`第 ${number} 题缺少正确答案，导入后需在超星里补设`);
      return answer;
    }
    case 'blank': {
      const source = Array.isArray(question.answers) && question.answers.some((item) => cleanLine(item))
        ? question.answers
        : question.answer;
      const answers = (Array.isArray(source) ? source : String(source ?? '').split(/[；;]/))
        .map((item) => cleanLine(item))
        .filter(Boolean);
      if (answers.length === 0) warnings.push(`第 ${number} 题缺少填空答案，导入后需在超星里补设`);
      return answers.join('；');
    }
    case 'short': {
      const answer = cleanLines(question.answer).join('\n');
      if (answer) return answer;
      const points = (Array.isArray(question.points) ? question.points : [])
        .map((item) => cleanLine(item))
        .filter(Boolean);
      if (points.length) return points.join('；');
      // 程序改错 / 论述题等常把订正内容写在「答案解析」里；用它兜底生成答案，
      // 避免超星因缺少答案行而把题目误判为选择题并报错。
      if (!explain) warnings.push(`第 ${number} 题缺少参考答案，导入后需在超星里补设`);
      return '';
    }
    default:
      return '';
  }
}

/**
 * Pull a 【题型】 marker out of the opening lines of a stem so Chaoxing uses it
 * as the question type. 程序改错 / 编程题 pasted from Word often start with a
 * "/* ----" comment border before the "【程序改错】" line.
 */
function extractStemType(stem, kind) {
  const limit = Math.min(stem.length, 6);
  for (let i = 0; i < limit; i += 1) {
    const match = stem[i].match(/【([^】]{1,12})】/);
    if (!match) continue;
    const label = match[1].trim();
    const known = KNOWN_TYPES.has(label);
    const customShort = kind === 'short' && /^[\u4e00-\u9fa5A-Za-z]{2,8}$/.test(label);
    if (!known && !customShort) continue;
    const rest = stem[i].replace(match[0], '').trim();
    const next = [...stem];
    if (rest) next[i] = rest;
    else next.splice(i, 1);
    return { label, stem: next };
  }
  return { label: '', stem };
}

/** Indent continuation lines of code-bearing / option-like stems for Chaoxing. */
function protectStemLines(stem, isChoice) {
  if (isChoice) return stem;
  const hasCode = stem.some((line) => CODE_HINT.test(line));
  return stem.map((line, index) => (
    index === 0 ? line : hasCode || OPTION_START.test(line) ? `${GUARD}${line}` : line
  ));
}

function typeLabel(question, letters) {
  const custom = String(question.label ?? question.typeLabel ?? '').trim();
  if (custom) return custom.replace(/^【|】$/g, '');
  if (question.kind === 'choice') return letters.length >= 2 ? '多选题' : '单选题';
  return KIND_LABEL[question.kind] ?? '简答题';
}

function choiceOptionLines(question, warnings, number) {
  const seen = new Set();
  const lines = [];
  (Array.isArray(question.options) ? question.options : []).forEach((option, index) => {
    const text = cleanLine(option);
    if (!text) {
      warnings.push(`第 ${number} 题有空白选项，已跳过`);
      return;
    }
    if (seen.has(text)) warnings.push(`第 ${number} 题存在重复选项「${text}」，超星可能拒绝识别`);
    seen.add(text);
    lines.push(`${LABELS[index] ?? index + 1}.${text}`);
  });
  return lines;
}

/** Render one sub-question inside a {{ ... }} group. */
function renderSubQuestion(question, number, warnings) {
  if (question.kind === 'group' && Array.isArray(question.children) && question.children.length) {
    return question.children.flatMap((child, index) => renderSubQuestion(child, index + 1, warnings));
  }
  const extracted = extractStemType(cleanLines(question.stem), question.kind);
  const stem = extracted.stem;
  const letters = question.kind === 'choice' ? choiceLetters(question.answer) : [];
  const label = extracted.label || typeLabel(question, letters);
  const answer = answerText(question, warnings, number);
  const prefix = label === (KIND_LABEL[question.kind] ?? '简答题') ? '' : `【${label}】`;
  const lines = [`${number}.${prefix}${stem.join(' ') || '（小题题干）'}${scoreTail(question.score)}${answer ? ` 答案：${answer}` : ''}`];
  if (question.kind === 'choice') {
    lines.push(...choiceOptionLines(question, warnings, number));
  }
  const knowledge = knowledgeLine(question.knowledge);
  if (knowledge) lines.push(knowledge);
  lines.push(...formatAnswerField('答案解析：', cleanLines(question.explain)));
  return lines;
}

/** Render one top-level question as an array of lines (no blank lines inside). */
function renderQuestion(question, number, warnings) {
  const extracted = extractStemType(cleanLines(question.stem), question.kind);
  const stem = protectStemLines(extracted.stem, question.kind === 'choice');
  const letters = question.kind === 'choice' ? choiceLetters(question.answer) : [];
  const label = extracted.label || typeLabel(question, letters);
  const isGroup = question.kind === 'group';
  const head = isGroup
    ? `${number}.{{【${label}】${stem[0] ?? ''}`
    : `${number}.【${label}】${stem[0] ?? ''}`;
  const lines = [head, ...stem.slice(1)];

  if (question.kind === 'blank' && !stem.join(' ').match(/_{2,}|＿{2,}/)) {
    lines[lines.length - 1] += '____';
    warnings.push(`第 ${number} 题题干没有下划线作答处，已自动补 ____`);
  }
  lines[lines.length - 1] += scoreTail(question.score);

  const explainLines = cleanLines(question.explain);
  const answer = answerText(question, warnings, number, explainLines.join('\n'));
  if (question.kind === 'choice') {
    lines.push(...choiceOptionLines(question, warnings, number));
  }

  if (isGroup) {
    const knowledge = knowledgeLine(question.knowledge);
    if (knowledge) lines.push(knowledge);
    const children = Array.isArray(question.children) ? question.children : [];
    if (children.length === 0) {
      lines[lines.length - 1] += '}}';
      warnings.push(`第 ${number} 题是复合题但没有子题，按阅读理解导入后请检查`);
    } else {
      children.forEach((child, index) => {
        lines.push(...renderSubQuestion(child, index + 1, warnings));
      });
      lines[lines.length - 1] += '}}';
    }
    return lines;
  }

  const answerFromExplain = !answer && explainLines.length > 0;
  if (answer) lines.push(...formatAnswerField('答案：', answer));
  else if (answerFromExplain) lines.push(...formatAnswerField('答案：', explainLines));
  const difficulty = difficultyLine(question.difficulty);
  if (difficulty) lines.push(difficulty);
  if (explainLines.length > 0 && !answerFromExplain) {
    lines.push(...formatAnswerField('答案解析：', explainLines));
  }
  const knowledge = knowledgeLine(question.knowledge);
  if (knowledge) lines.push(knowledge);
  return lines;
}

/**
 * Format an array of 三尺讲台 questions for Chaoxing smart import.
 * @returns {{ text: string, count: number, warnings: string[] }}
 */
export function formatChaoxingQuestions(questions, { startNumber = 1, warnLimit = true } = {}) {
  const list = Array.isArray(questions) ? questions : [];
  const warnings = [];
  const blocks = [];
  let number = startNumber;
  for (const question of list) {
    if (!question || typeof question !== 'object') continue;
    blocks.push(renderQuestion(question, number, warnings).join('\n'));
    number += 1;
  }
  const count = number - startNumber;
  if (warnLimit && count > CHAOXING_MAX_QUESTIONS) {
    warnings.push(`共 ${count} 题，超过超星单次导入上限 ${CHAOXING_MAX_QUESTIONS} 题，请分批导入`);
  }
  return { text: blocks.join('\n\n'), count, warnings: [...new Set(warnings)] };
}

/**
 * Format multiple assignments (homework / exam papers) as one import file.
 * Question numbering runs continuously across all assignments.
 */
export function formatChaoxingAssignments(assignments, { warnLimit = true } = {}) {
  const list = Array.isArray(assignments) ? assignments : [];
  const blocks = [];
  const warnings = [];
  let start = 1;
  let count = 0;
  for (const assignment of list) {
    const result = formatChaoxingQuestions(assignment?.questions, { startNumber: start, warnLimit: false });
    if (result.count === 0) continue;
    blocks.push(result.text);
    for (const warning of result.warnings) {
      warnings.push(assignment?.title ? `「${assignment.title}」${warning}` : warning);
    }
    start += result.count;
    count += result.count;
  }
  if (warnLimit && count > CHAOXING_MAX_QUESTIONS) {
    warnings.push(`共 ${count} 题，超过超星单次导入上限 ${CHAOXING_MAX_QUESTIONS} 题，请分批导入`);
  }
  return { text: blocks.join('\n\n'), count, warnings: [...new Set(warnings)] };
}

/** Minimal plain-paragraph .docx mirroring Chaoxing's recommendedFormat.docx. */
export function chaoxingDocx(text) {
  const lines = String(text ?? '').replace(/\r\n?/g, '\n').split('\n');
  while (lines.length && lines[lines.length - 1] === '') lines.pop();
  const blocks = [];
  for (const line of lines) {
    const indented = line.startsWith(GUARD);
    if (indented && blocks.length && blocks[blocks.length - 1].indented) {
      blocks[blocks.length - 1].lines.push(line);
    } else {
      blocks.push({ indented, lines: [line] });
    }
  }
  const paragraphs = blocks
    .map((block) => `<w:p>${block.lines
      .map((line, index) => `${index ? '<w:r><w:br/></w:r>' : ''}<w:r><w:t xml:space="preserve">${escapeXml(line)}</w:t></w:r>`)
      .join('')}</w:p>`)
    .join('');
  const documentXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="${W}"><w:body>${paragraphs}<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1440" w:right="1440" w:bottom="1440" w:left="1440"/></w:sectPr></w:body></w:document>`;
  const stylesXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:styles xmlns:w="${W}"><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="宋体" w:eastAsia="宋体" w:hAnsi="宋体"/><w:sz w:val="21"/><w:szCs w:val="21"/></w:rPr></w:rPrDefault></w:docDefaults><w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/></w:style></w:styles>`;
  return zipEntries([
    { name: '[Content_Types].xml', data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/></Types>` },
    { name: '_rels/.rels', data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${R}/officeDocument" Target="word/document.xml"/></Relationships>` },
    { name: 'word/_rels/document.xml.rels', data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rIdStyles" Type="${R}/styles" Target="styles.xml"/></Relationships>` },
    { name: 'word/document.xml', data: documentXml },
    { name: 'word/styles.xml', data: stylesXml },
  ]);
}
