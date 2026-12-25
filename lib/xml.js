/**
 * Tiny, dependency-free XML parser for the well-formed XML we produce or
 * consume: KaTeX MathML and Office OOXML. Not an HTML parser — rich-text HTML
 * has its own tolerant tokenizer in docx.js.
 *
 * Nodes are `{ tag, attrs, children, text }` where `text` is the concatenated
 * character data of that node and all its descendants (matching lxml's
 * `itertext()`), which is what the OMML conversion relies on.
 */

const ENTITIES = {
  amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: '\u00a0',
};

export function decodeXmlEntities(value) {
  return String(value ?? '').replace(/&(#x[0-9a-fA-F]+|#[0-9]+|[a-zA-Z]+);/g, (full, code) => {
    if (code[0] === '#') {
      const point = code[1] === 'x' ? parseInt(code.slice(2), 16) : parseInt(code.slice(1), 10);
      return Number.isFinite(point) && point > 0 && point <= 0x10ffff ? String.fromCodePoint(point) : full;
    }
    return ENTITIES[code] ?? full;
  });
}

export function escapeXml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

export function localName(tag) {
  const name = String(tag ?? '');
  const colon = name.indexOf(':');
  return colon >= 0 ? name.slice(colon + 1) : name;
}

/** Read an attribute by its local name, tolerating `w:val`, `{ns}val` and `val`. */
export function attrOf(node, name) {
  const attrs = node?.attrs ?? {};
  if (Object.prototype.hasOwnProperty.call(attrs, name)) return attrs[name];
  for (const [key, value] of Object.entries(attrs)) {
    if (localName(key.replace(/^\{[^}]+\}/, '')) === name) return value;
  }
  return undefined;
}

function parseAttributes(raw) {
  const attrs = {};
  const re = /([^\s=/>]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+))/g;
  let match;
  while ((match = re.exec(raw)) !== null) {
    attrs[match[1]] = decodeXmlEntities(match[2] ?? match[3] ?? match[4] ?? '');
  }
  return attrs;
}

export function textOf(node) {
  if (!node) return '';
  return String(node.text ?? '') + (node.children ?? []).map(textOf).join('');
}

export function parseXml(xml) {
  const src = String(xml ?? '');
  const root = { tag: '#document', attrs: {}, children: [], text: '' };
  const stack = [root];
  const top = () => stack[stack.length - 1];
  const appendText = (text) => {
    if (text) top().text += text;
  };
  let i = 0;
  const len = src.length;
  while (i < len) {
    const lt = src.indexOf('<', i);
    if (lt < 0) {
      appendText(decodeXmlEntities(src.slice(i)));
      break;
    }
    if (lt > i) appendText(decodeXmlEntities(src.slice(i, lt)));
    if (src.startsWith('<!--', lt)) {
      const end = src.indexOf('-->', lt + 4);
      i = end < 0 ? len : end + 3;
      continue;
    }
    if (src.startsWith('<![CDATA[', lt)) {
      const end = src.indexOf(']]>', lt + 9);
      appendText(end < 0 ? src.slice(lt + 9) : src.slice(lt + 9, end));
      i = end < 0 ? len : end + 3;
      continue;
    }
    if (src.startsWith('<?', lt) || src.startsWith('<!', lt)) {
      const end = src.indexOf('>', lt + 2);
      i = end < 0 ? len : end + 1;
      continue;
    }
    if (src.startsWith('</', lt)) {
      const end = src.indexOf('>', lt + 2);
      const name = src.slice(lt + 2, end < 0 ? len : end).trim();
      for (let s = stack.length - 1; s > 0; s -= 1) {
        if (stack[s].tag === name) {
          stack.length = s;
          break;
        }
      }
      i = end < 0 ? len : end + 1;
      continue;
    }
    let j = lt + 1;
    let quote = null;
    for (; j < len; j += 1) {
      const ch = src[j];
      if (quote) {
        if (ch === quote) quote = null;
      } else if (ch === '"' || ch === "'") quote = ch;
      else if (ch === '>') break;
    }
    const raw = src.slice(lt + 1, j);
    const selfClose = /\/\s*$/.test(raw);
    const body = selfClose ? raw.replace(/\/\s*$/, '') : raw;
    const space = body.search(/\s/);
    const tag = space < 0 ? body : body.slice(0, space);
    const attrs = space < 0 ? {} : parseAttributes(body.slice(space));
    const node = { tag, attrs, children: [], text: '' };
    top().children.push(node);
    if (!selfClose) stack.push(node);
    i = j < len ? j + 1 : len;
  }
  return root;
}

/** First descendant whose local tag name matches, depth-first. */
export function findByTag(node, tag) {
  if (!node) return null;
  for (const child of node.children ?? []) {
    if (localName(child.tag) === tag) return child;
    const hit = findByTag(child, tag);
    if (hit) return hit;
  }
  return null;
}

/** All descendants whose local tag name matches, depth-first. */
export function findAllByTag(node, tag, out = []) {
  if (!node) return out;
  for (const child of node.children ?? []) {
    if (localName(child.tag) === tag) out.push(child);
    findAllByTag(child, tag, out);
  }
  return out;
}

/** Direct children whose local tag name matches. */
export function childrenOf(node, tag) {
  return (node?.children ?? []).filter((child) => localName(child.tag) === tag);
}
