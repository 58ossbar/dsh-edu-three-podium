/**
 * LaTeX math rendering shared by the client preview and the server exporters.
 *
 * Formula syntax in question text:
 *   $...$    inline math (e.g. $F=ma$)
 *   $$...$$  display math (own line)
 *
 * KaTeX renders both HTML (for screen / HTML export) and an embedded MathML
 * `<annotation>`-free `<math>` subtree, which the docx exporter turns into a
 * native Word OMML equation — editable, not a screenshot.
 */
import katex from 'katex';

const MATH_RE = /\$\$([\s\S]+?)\$\$|\$([^$\n]+?)\$/g;

export const escapeHtml = (text) =>
  String(text ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** Split plain text into literal and LaTeX segments. */
export function splitMath(text) {
  const src = String(text ?? '');
  const parts = [];
  let last = 0;
  for (const match of src.matchAll(MATH_RE)) {
    if (match.index > last) parts.push({ type: 'text', value: src.slice(last, match.index) });
    const latex = (match[1] ?? match[2] ?? '').trim();
    if (latex) parts.push({ type: 'math', latex, display: Boolean(match[1]) });
    else if (match.index > last) parts[parts.length - 1].value += match[0];
    last = match.index + match[0].length;
  }
  if (last < src.length) parts.push({ type: 'text', value: src.slice(last) });
  return parts;
}

export const hasMath = (text) => splitMath(text).some((part) => part.type === 'math');

/** Render text containing $...$ / $$...$$ into safe HTML with KaTeX + MathML. */
export function renderMathHtml(text) {
  return splitMath(text)
    .map((part) => {
      if (part.type === 'text') return escapeHtml(part.value);
      try {
        return katex.renderToString(part.latex, {
          displayMode: part.display,
          throwOnError: false,
          strict: 'ignore',
          trust: false,
          output: 'htmlAndMathml',
        });
      } catch {
        return `<code class="lw-math-err">${escapeHtml(part.latex)}</code>`;
      }
    })
    .join('');
}

/** Render text for the Word exporter: formulas become `<span data-math="…MathML…">`. */
export function renderMathForDocx(text) {
  return splitMath(text)
    .map((part) => {
      if (part.type === 'text') return escapeHtml(part.value);
      try {
        const out = katex.renderToString(part.latex, {
          displayMode: part.display,
          throwOnError: false,
          strict: 'ignore',
          trust: false,
          output: 'mathml',
        });
        const mathml = out.match(/<math[\s\S]*<\/math>/)?.[0] ?? '';
        return mathml ? `<span data-math="${escapeHtml(mathml)}">${escapeHtml(part.latex)}</span>` : escapeHtml(part.latex);
      } catch {
        return escapeHtml(part.latex);
      }
    })
    .join('');
}

/**
 * Render `$...$` / `$$...$$` inside rich-text HTML while leaving tags and HTML
 * entities untouched. `mode='html'` produces KaTeX HTML for screen/HTML export;
 * `mode='docx'` produces `<span data-math="…MathML…">` for native Word equations.
 */
const decodeMathEntities = (value) =>
  String(value ?? '')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;|&#39;/g, "'")
    .replace(/&amp;/g, '&');

export function renderMathInHtml(html, mode = 'html') {
  const src = String(html ?? '');
  const renderPart = (latex, display) => {
    const wrapped = `${display ? '$$' : '$'}${decodeMathEntities(latex)}${display ? '$$' : '$'}`;
    return mode === 'docx' ? renderMathForDocx(wrapped) : renderMathHtml(wrapped);
  };
  return src.replace(/(<[^>]*>)|([^<]+)/g, (full, tag, text) => {
    if (tag || !text || !text.includes('$')) return full;
    let out = '';
    let last = 0;
    for (const match of text.matchAll(MATH_RE)) {
      if (match.index > last) out += text.slice(last, match.index);
      const latex = (match[1] ?? match[2] ?? '').trim();
      out += latex ? renderPart(latex, Boolean(match[1])) : match[0];
      last = match.index + match[0].length;
    }
    return out + text.slice(last);
  });
}

/** Symbol palette for the visual formula editor. `insert` is LaTeX to append. */
export const MATH_PALETTE = [
  {
    group: '常用结构',
    items: [
      { label: 'a/b', hint: '分数', insert: '\\frac{a}{b}' },
      { label: '√', hint: '根号', insert: '\\sqrt{x}' },
      { label: 'ⁿ√', hint: 'n 次根', insert: '\\sqrt[n]{x}' },
      { label: 'x²', hint: '上标', insert: 'x^{2}' },
      { label: 'xₙ', hint: '下标', insert: 'x_{n}' },
      { label: '()', hint: '括号', insert: '\\left( \\right)' },
      { label: '| |', hint: '绝对值', insert: '\\left| x \\right|' },
      { label: '⃗', hint: '向量', insert: '\\vec{v}' },
      { label: '¯', hint: '平均值', insert: '\\bar{x}' },
      { label: '̂', hint: '单位向量', insert: '\\hat{n}' },
    ],
  },
  {
    group: '运算与关系',
    items: [
      { label: '+', insert: '+' }, { label: '-', insert: '-' }, { label: '=', insert: '=' },
      { label: '±', insert: '\\pm' }, { label: '×', insert: '\\times' },
      { label: '÷', insert: '\\div' }, { label: '·', insert: '\\cdot' },
      { label: '≠', insert: '\\neq' }, { label: '≈', insert: '\\approx' },
      { label: '≤', insert: '\\leq' }, { label: '≥', insert: '\\geq' },
      { label: '∝', insert: '\\propto' }, { label: '∞', insert: '\\infty' },
      { label: '→', insert: '\\to' }, { label: '⇒', insert: '\\Rightarrow' },
      { label: '∑', hint: '求和', insert: '\\sum_{i=1}^{n}' },
      { label: '∏', hint: '连乘', insert: '\\prod_{i=1}^{n}' },
      { label: '∫', hint: '积分', insert: '\\int_{a}^{b}' },
      { label: 'lim', hint: '极限', insert: '\\lim_{x \\to 0}' },
      { label: 'd/dx', hint: '导数', insert: '\\frac{d}{dx}' },
      { label: '∂', hint: '偏导', insert: '\\partial' },
    ],
  },
  {
    group: '希腊字母',
    items: [
      { label: 'α', insert: '\\alpha' }, { label: 'β', insert: '\\beta' },
      { label: 'γ', insert: '\\gamma' }, { label: 'δ', insert: '\\delta' },
      { label: 'θ', insert: '\\theta' }, { label: 'λ', insert: '\\lambda' },
      { label: 'μ', insert: '\\mu' }, { label: 'π', insert: '\\pi' },
      { label: 'ρ', insert: '\\rho' }, { label: 'σ', insert: '\\sigma' },
      { label: 'φ', insert: '\\varphi' }, { label: 'ω', insert: '\\omega' },
      { label: 'Δ', insert: '\\Delta' }, { label: 'Ω', insert: '\\Omega' },
    ],
  },
  {
    group: '物理常用',
    items: [
      { label: 'F=ma', insert: 'F=m\\vec{a}' },
      { label: 'Eₖ', hint: '动能', insert: 'E_k=\\frac{1}{2}mv^2' },
      { label: 'W', hint: '功', insert: 'W=F\\,s\\cos\\theta' },
      { label: 'P', hint: '功率', insert: 'P=\\frac{W}{t}' },
      { label: '万有引力', insert: 'F=\\frac{Gm_1m_2}{r^2}' },
      { label: '欧姆定律', insert: 'I=\\frac{U}{R}' },
      { label: '动能定理', insert: '\\Delta E_k=W_{\\text{合}}' },
      { label: '动量', insert: '\\vec{p}=m\\vec{v}' },
      { label: '波长', insert: '\\lambda=\\frac{v}{f}' },
      { label: '折射率', insert: 'n=\\frac{\\sin i}{\\sin r}' },
      { label: '的单位', hint: '正体单位', insert: '\\,\\mathrm{m/s}' },
    ],
  },
];

/** Ready-to-use formula templates for physics and math. */
export const MATH_TEMPLATES = [
  { label: '牛顿第二定律', latex: 'F=m\\vec{a}' },
  { label: '匀变速位移', latex: 's=v_0 t+\\frac{1}{2}at^2' },
  { label: '动能定理', latex: '\\frac{1}{2}mv^2-\\frac{1}{2}mv_0^2=W' },
  { label: '万有引力', latex: 'F=G\\frac{m_1m_2}{r^2}' },
  { label: '闭合电路欧姆定律', latex: 'I=\\frac{E}{R+r}' },
  { label: '一元二次方程求根', latex: 'x=\\frac{-b\\pm\\sqrt{b^2-4ac}}{2a}' },
  { label: '定积分', latex: '\\int_a^b f(x)\\,dx' },
  { label: '等差数列求和', latex: 'S_n=\\frac{n(a_1+a_n)}{2}' },
  { label: '三角恒等式', latex: '\\sin^2\\theta+\\cos^2\\theta=1' },
  { label: '正弦定理', latex: '\\frac{a}{\\sin A}=\\frac{b}{\\sin B}=\\frac{c}{\\sin C}' },
];

/** Extract every LaTeX expression from a text (for validation / tests). */
export function extractMath(text) {
  return splitMath(text).filter((part) => part.type === 'math').map((part) => part.latex);
}
