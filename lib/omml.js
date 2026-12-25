/**
 * Convert KaTeX's MathML into Word OMML (native, editable equations) in pure JS.
 * Equivalent to scripts/mathml_to_omml.py, with no Python or lxml dependency.
 * Unsupported constructs degrade to their text content so an export never fails
 * because of an exotic LaTeX command.
 */
import { parseXml, localName, textOf, escapeXml, childrenOf } from './xml.js';

const M = 'http://schemas.openxmlformats.org/officeDocument/2006/math';
const NARY = new Set(['∑', '∏', '∫', '∬', '⋃', '⋂']);
const PLAIN_OPS = new Set(['+', '-', '=', '±', '×', '÷', '<', '>', '≤', '≥']);
const NARY_TAGS = new Set(['msup', 'msub', 'msubsup', 'mover', 'munder', 'munderover']);
// Top-level operators that end an nary operand (e.g. the `=` in `\int_0^1 x^2 dx = ...`).
const BOUNDARY_OPS = new Set(['=', '≠', '≈', '<', '>', '≤', '≥', '+', '-', '−', '±', '×', '÷', ',', ';', ':', '|', '∣', '→', '⇒']);

const attrsOf = (attrs = {}) =>
  Object.entries(attrs)
    .map(([key, value]) => ` m:${key}="${escapeXml(value)}"`)
    .join('');
const open = (tag, attrs) => `<m:${tag}${attrsOf(attrs)}>`;
const close = (tag) => `</m:${tag}>`;
const empty = (tag, attrs) => `<m:${tag}${attrsOf(attrs)}/>`;
const box = (tag, children, attrs) =>
  open(tag, attrs) + children.map((child) => (typeof child === 'string' ? child : emit(child))).join('') + close(tag);
const t = (value) => `<m:t xml:space="preserve">${escapeXml(value)}</m:t>`;
const run = (value, plainOp = false) =>
  open('r') + (plainOp ? open('rPr') + empty('sty', { val: 'p' }) + close('rPr') : '') + t(value) + close('r');

function nary(base, tag, kids, operands = []) {
  let npr = open('naryPr') + empty('chr', { val: base }) + empty('limLoc', { val: 'undOvr' });
  if (tag === 'msub' || tag === 'munder') npr += empty('supHide', { val: '1' });
  else if (tag === 'msup' || tag === 'mover') npr += empty('subHide', { val: '1' });
  npr += close('naryPr');

  const hasSub = tag === 'msub' || tag === 'msubsup' || tag === 'munder' || tag === 'munderover';
  const hasSup = tag === 'msup' || tag === 'msubsup' || tag === 'mover' || tag === 'munderover';
  const sub = box('sub', hasSub && kids.length > 1 ? [kids[1]] : []);
  const sup = box('sup', hasSup && kids.length > (tag === 'msubsup' || tag === 'munderover' ? 2 : 1)
    ? [kids[tag === 'msubsup' || tag === 'munderover' ? 2 : 1]]
    : []);
  return open('nary') + npr + sub + sup + box('e', operands) + close('nary');
}

function naryInfo(node) {
  if (!node) return null;
  const tag = localName(node.tag);
  if (!NARY_TAGS.has(tag)) return null;
  const kids = node.children ?? [];
  const base = textOf(kids[0]).trim();
  return NARY.has(base) ? { base, tag, kids } : null;
}

const isBoundary = (node) => localName(node.tag) === 'mo' && BOUNDARY_OPS.has(textOf(node).trim());

function emitSequence(kids) {
  const usable = kids.filter((child) => localName(child.tag) !== 'annotation');
  let out = '';
  for (let i = 0; i < usable.length; i += 1) {
    const info = naryInfo(usable[i]);
    if (!info) {
      out += emit(usable[i]);
      continue;
    }
    const operands = [];
    let j = i + 1;
    while (j < usable.length && !isBoundary(usable[j])) operands.push(usable[j++]);
    out += nary(info.base, info.tag, info.kids, operands);
    i = j - 1;
  }
  return out;
}

function emit(node) {
  const tag = localName(node.tag);
  const kids = node.children ?? [];
  if (['semantics', 'mrow', 'mstyle', 'maction', 'mphantom', 'math'].includes(tag)) {
    return emitSequence(kids);
  }
  if (['mi', 'mn', 'mo', 'mtext', 'ms'].includes(tag)) {
    const value = textOf(node);
    return run(value, tag === 'mo' && PLAIN_OPS.has(value.trim()));
  }
  if (tag === 'mspace') return '';
  if (tag === 'mfrac') {
    return (
      open('f') +
      open('fPr') + empty('type', { val: 'bar' }) + close('fPr') +
      box('num', kids.slice(0, 1)) +
      box('den', kids.slice(1, 2)) +
      close('f')
    );
  }
  if (tag === 'msqrt') {
    return (
      open('rad') +
      open('radPr') + empty('degHide', { val: '1' }) + close('radPr') +
      box('deg', []) +
      box('e', kids) +
      close('rad')
    );
  }
  if (tag === 'mroot') {
    return open('rad') + box('deg', kids.slice(1, 2)) + box('e', kids.slice(0, 1)) + close('rad');
  }
  if (['msup', 'msub', 'msubsup'].includes(tag)) {
    const base = textOf(kids[0]);
    if (NARY.has(base.trim())) return nary(base.trim(), tag, kids);
    if (tag === 'msup') return box('sSup', [box('e', kids.slice(0, 1)), box('sup', kids.slice(1, 2))]);
    if (tag === 'msub') return box('sSub', [box('e', kids.slice(0, 1)), box('sub', kids.slice(1, 2))]);
    return box('sSubSup', [
      box('e', kids.slice(0, 1)),
      box('sub', kids.slice(1, 2)),
      box('sup', kids.slice(2, 3)),
    ]);
  }
  if (['munderover', 'munder', 'mover'].includes(tag)) {
    const base = textOf(kids[0]);
    if (NARY.has(base.trim())) return nary(base.trim(), tag, kids);
    if (tag === 'munder') return box('limLow', [box('e', kids.slice(0, 1)), box('lim', kids.slice(1, 2))]);
    if (tag === 'mover') return box('limUpp', [box('e', kids.slice(0, 1)), box('lim', kids.slice(1, 2))]);
  }
  if (tag === 'mfenced') {
    return (
      open('d') +
      open('dPr') +
      empty('begChr', { val: node.attrs.open ?? '(' }) +
      empty('endChr', { val: node.attrs.close ?? ')' }) +
      close('dPr') +
      box('e', kids) +
      close('d')
    );
  }
  if (tag === 'mtable') {
    const rows = childrenOf(node, 'mtr')
      .map((row) =>
        open('mr') +
        (row.children ?? [])
          .filter((cell) => ['mtd', 'mlabeledtr'].includes(localName(cell.tag)))
          .map((cell) => box('e', cell.children ?? []))
          .join('') +
        close('mr'),
      )
      .join('');
    return open('m') + rows + close('m');
  }
  const value = textOf(node);
  return value ? run(value) : '';
}

/** Parse a MathML string and return an `<m:oMath>` XML element, or '' on failure. */
export function mathmlToOmml(mathml) {
  try {
    const root = parseXml(mathml);
    const body = (root.children ?? []).map(emit).join('');
    if (!body) return '';
    return `<m:oMath xmlns:m="${M}">${body}</m:oMath>`;
  } catch {
    return '';
  }
}

export { M as MATH_NS };
