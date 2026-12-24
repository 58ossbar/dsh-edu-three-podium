/**
 * Parse a pasted exam / question bank into the workbench's question objects.
 *
 * Recognised (mixed) formats:
 *   一、选择题（共 36 分）     [section header, optional]
 *   1. 题干 with $F=ma$ （3 分）
 *   A. 选项一
 *   B. 选项二
 *   答案：B
 *   解析：由牛顿第二定律……
 *   评分点：要点一；要点二
 *   知识点：动力学
 *
 * Deliberately tolerant: LaTeX $...$ / $$...$$ is protected from line splitting,
 * question numbers, A–H options, answer/explain/rubric labels and score hints are
 * recognised in several common Chinese exam conventions. It never evaluates or
 * executes input; it only produces plain data structures.
 */

const KIND_SECTION = /^\s*(?:[一二三四五六七八九十]+、|\d+[、.．)）]?\s*|【|\[)?\s*(选择题|单选题|多选题|判断题|填空题|简答题|综合题|计算题|实验题|解答题)(?:】|\])?/;
const KIND_MAP = {
  选择题: 'choice', 单选题: 'choice', 多选题: 'choice',
  判断题: 'judge', 填空题: 'blank', 简答题: 'short',
  综合题: 'group', 计算题: 'short', 实验题: 'short', 解答题: 'short',
};
const QUESTION_NO = /^\s*(?:第\s*)?(?:[（(](\d{1,3})[)）]|(\d{1,3})\s*(?:题)?\s*[.、．)）:：])\s*(.*)$/;
// Exam-platform exports: "第3题（2分） 题号:5501", sometimes glued into one line.
const QUESTION_NO_EXAM = /^\s*第\s*(\d{1,3})\s*题\s*(?:[（(【\[]\s*(\d+(?:\.\d+)?)\s*分\s*[）)】\]])?\s*(.*)$/;
const NOISE_CLAUSE = /(?:试题最终得分|学生得分|学生答案|考生答案|题号)\s*[:：]\s*\S+/g;
const SECTION_SUMMARY = /^\s*[一二三四五六七八九十]+、[^\n]*共\s*\d+\s*题[^\n]*(?:共计|合计|总分)\s*[\d.]+\s*分[）)\]]?\s*$/;
// Option labels: "(A)" "（A）" "A." "A、" "A:" "A  " "【A】" "[A]" "Ａ．" "a." etc.
// Space-separated form requires 2+ spaces to avoid matching ordinary text lines.
const OPTION_LINE = /^\s*(?:[（(\[【]\s*)?([A-Ha-hＡ-Ｈ])\s*(?:[)）\]】]|[.、．:：>]|\s{2,})\s*(.*)$/;
/** Normalise fullwidth/lowercase option letters to ASCII A–H, or null. */
function optionLetter(ch) {
  const u = String(ch ?? '').toUpperCase();
  const c = u.charCodeAt(0);
  const ascii = c >= 0xFF21 && c <= 0xFF3A ? c - 0xFEE0 : c;
  return ascii >= 65 && ascii <= 72 ? String.fromCharCode(ascii) : null;
}
const LABELLED = /^\s*(?:【|\[)?(参考答案|答案|解析|答案解析|评分点|得分点|知识点|考点|难度|分值)(?:】|\])?\s*[:：]\s*(.*)$/;
const SCORE_TAIL = /[（(【\[]\s*(\d{1,3}(?:\.\d+)?)\s*分\s*[）)】\]]\s*$/;

/** Match either the classic "1. " / "（2）" style or the exam-export "第N题（X分）" style. */
function matchQuestionNo(line) {
  const exam = line.match(QUESTION_NO_EXAM);
  if (exam) return { score: exam[2] ? Number(exam[2]) : undefined, rest: exam[3] };
  const m = line.match(QUESTION_NO);
  return m ? { score: undefined, rest: m[3] } : null;
}

const blankQuestion = (kind, seq, defaultScore) => ({
  id: `q-imp-${Date.now().toString(36)}-${seq}`,
  kind,
  stem: '',
  options: kind === 'choice' ? [] : undefined,
  answer: kind === 'judge' ? 'true' : '',
  answers: kind === 'blank' ? [''] : undefined,
  points: kind === 'short' ? [] : undefined,
  children: kind === 'group' ? [] : undefined,
  explain: '',
  knowledge: '',
  difficulty: '易',
  score: defaultScore ?? (kind === 'choice' ? 2 : kind === 'judge' ? 1 : 5),
});

/** Protect display and inline math so their contents are never split as lines/options. */
function protectMath(text) {
  const store = [];
  const placeholder = (value) => {
    const token = `\u0000M${store.length}\u0000`;
    store.push(value);
    return token;
  };
  const out = String(text ?? '')
    .replace(/[\u200b-\u200d\u2060\ufeff]/g, '') // strip zero-width / BOM chars from Word/web/PDF copy-paste
    .replace(/[\uFF10-\uFF19]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xFEE0)) // fullwidth digits → ASCII
    .replace(/\r\n?/g, '\n')
    .replace(/\$\$([\s\S]+?)\$\$/g, (_, body) => placeholder(`$$${body.trim()}$$`))
    .replace(/\$([^$\n]+?)\$/g, (_, body) => placeholder(`$${body.trim()}$`));
  return { text: out, restore: (value) => value.replace(/\u0000M(\d+)\u0000/g, (_, i) => store[Number(i)] ?? '') };
}

function normaliseAnswer(question, raw) {
  const text = String(raw ?? '').trim();
  if (!text) return;
  if (question.kind === 'judge') {
    question.answer = /^(对|正确|√|✓|T|true|是)$/i.test(text)
      ? 'true'
      : /^(错|错误|×|✗|F|false|否)$/i.test(text) ? 'false' : question.answer;
  } else if (question.kind === 'choice') {
    const letter = text.match(/^[A-H]/i)?.[0]?.toUpperCase();
    question.answer = letter ?? text;
  } else if (question.kind === 'blank') {
    question.answers = text.split(/[；;]/).map((s) => s.trim()).filter(Boolean);
  } else {
    question.answer = text;
  }
}

/** Finish a parsed question: infer missing type, extract score, tidy fields. */
function finalise(question, seq) {
  if (!question.kind) {
    if (question.options.length >= 2) question.kind = 'choice';
    else if (/^(对|错|正确|错误|√|×|是|否)$/.test(question.rawAnswer)) question.kind = 'judge';
    else if (/_{2,}|＿{2,}|____/.test(question.stem)) question.kind = 'blank';
    else question.kind = 'short';
  }
  normaliseAnswer(question, question.rawAnswer);
  const stem = question.stem.trim();
  const scoreMatch = stem.match(SCORE_TAIL);
  if (scoreMatch) {
    question.score = Number(scoreMatch[1]);
    question.stem = stem.slice(0, scoreMatch.index).trim();
  } else {
    question.stem = stem;
  }
  if (question.kind === 'choice' && question.options.length < 2) question.kind = 'short';
  if (question.kind === 'blank' && (!question.answers || question.answers.length === 0)) {
    question.answers = [''];
  }
  if (question.kind === 'judge' && question.answer !== 'true' && question.answer !== 'false') {
    question.answer = 'true';
  }
  const out = blankQuestion(question.kind, seq, question.score);
  out.stem = question.stem;
  out.score = Number.isFinite(question.score) ? question.score : out.score;
  out.explain = question.explain;
  out.knowledge = question.knowledge;
  out.difficulty = question.difficulty;
  if (out.kind === 'choice') {
    out.options = question.options;
    const letter = String(question.answer || '').match(/^[A-H]/i)?.[0]?.toUpperCase();
    out.answer = letter && question.options[letter.charCodeAt(0) - 65] !== undefined ? letter : '';
  } else if (out.kind === 'judge') {
    out.answer = question.answer;
  } else if (out.kind === 'blank') {
    out.answers = question.answers;
  } else if (out.kind === 'short') {
    out.answer = question.answer;
    out.points = question.points;
  }
  return out;
}

/**
 * Parse pasted text into question objects.
 * @returns {{ questions: object[], skipped: string[] }}
 */
/** Split a line that packs "(A)… (B)…" or "A.… B.…" options together into one line each. */
function expandInlineOptions(line) {
  const patterns = [
    /[（(\[【]([A-Ha-hＡ-Ｈ])[)）\]】]/g,          // (A) [A] 【A】
    /(?:^|[\s，,；;])([A-Ha-hＡ-Ｈ])[.、．:：]/g,  // A. A、 A： at start or after separator
  ];
  for (const re of patterns) {
    const marks = [...line.matchAll(re)];
    if (marks.length < 2) continue;
    let sequential = true;
    for (let i = 1; i < marks.length; i++) {
      const prev = optionLetter(marks[i - 1][1]);
      const next = optionLetter(marks[i][1]);
      if (!prev || !next || next.charCodeAt(0) !== prev.charCodeAt(0) + 1) {
        sequential = false;
        break;
      }
    }
    if (!sequential) continue;
    const out = [];
    let rest = line;
    for (let i = marks.length - 1; i >= 0; i--) {
      const at = marks[i].index + marks[i][0].indexOf(marks[i][1]);
      out.unshift(rest.slice(at));
      rest = rest.slice(0, at);
    }
    if (rest.trim()) out.unshift(rest);
    return out;
  }
  return [line];
}

export function parseQuestionText(text) {
  const { text: protectedText, restore } = protectMath(text);
  const cleaned = protectedText
    .replace(NOISE_CLAUSE, ' ')
    .replace(/([^\n])(?=\s*第\s*\d{1,3}\s*题\s*[（(【\[])/g, '$1\n');
  const lines = cleaned.split('\n').flatMap(expandInlineOptions);
  const raw = [];
  let current = null;
  let kind = null;
  let skipped = 0;
  const orphans = [];

  const push = () => {
    if (current && (current.stem.trim() || current.options.length || current.rawAnswer)) {
      raw.push(current);
    }
    current = null;
  };

  for (const line of lines) {
    if (!line.trim() || SECTION_SUMMARY.test(line)) continue;
    const section = line.match(KIND_SECTION);
    if (section && !matchQuestionNo(line)) {
      push();
      kind = KIND_MAP[section[1]] ?? kind;
      continue;
    }
    const numbered = matchQuestionNo(line);
    if (numbered) {
      push();
      current = { kind, stem: numbered.rest, options: [], rawAnswer: '', answer: '', answers: [], points: [], explain: '', knowledge: '', difficulty: '易', score: numbered.score };
      continue;
    }
    if (!current) {
      skipped += 1;
      orphans.push(line.trim());
      continue;
    }
    const option = line.match(OPTION_LINE);
    const letter = option && optionLetter(option[1]);
    if (letter && (!kind || kind === 'choice')) {
      const idx = letter.charCodeAt(0) - 65;
      while (current.options.length <= idx) current.options.push('');
      const value = option[2].trim();
      current.options[idx] = current.options[idx] ? `${current.options[idx]} ${value}` : value;
      if (!kind) current.kind = 'choice';
      continue;
    }
    const labelled = line.match(LABELLED);
    if (labelled) {
      const key = labelled[1];
      const value = restore(labelled[2].trim());
      if (key === '答案' || key === '参考答案') current.rawAnswer = value;
      else if (key === '解析' || key === '答案解析') current.explain = current.explain ? `${current.explain}\n${value}` : value;
      else if (key === '评分点' || key === '得分点') current.points = value.split(/[；;\n]/).map((s) => s.trim()).filter(Boolean);
      else if (key === '知识点' || key === '考点') current.knowledge = value;
      else if (key === '难度') current.difficulty = /易|中|难/.exec(value)?.[0] ?? current.difficulty;
      else if (key === '分值') current.score = Number(value) || current.score;
      continue;
    }
    current.stem = current.stem ? `${current.stem}\n${line.trim()}` : line.trim();
  }
  push();
  // No question numbers at all: treat the pasted text as one editable question
  // rather than reporting "0 recognised" with a disabled import button.
  if (raw.length === 0 && orphans.length > 0) {
    raw.push({ kind, stem: orphans.join('\n'), options: [], rawAnswer: '', answer: '', answers: [], points: [], explain: '', knowledge: '', difficulty: '易', score: undefined });
    skipped = 0;
  }
  return {
    questions: raw.map((item, index) => finalise({ ...item, stem: restore(item.stem), options: item.options.map(restore) }, index)),
    skipped,
  };
}
