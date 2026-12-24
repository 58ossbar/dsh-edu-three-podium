/**
 * Shared hygiene helpers for identifiers and rich-text HTML.
 *
 * Both run in plain JS (Node service and the bundled client) so untrusted
 * course packages cannot escape `dataRoot` or inject scripts through prose.
 */

/** True when `id` is safe to use as a single path segment (file/dir name). */
export function isSafeId(id) {
  if (typeof id !== 'string' || !id || id.length > 160) return false;
  if (id === '.' || id === '..') return false;
  return !/[\\/:*?"<>|\x00-\x1f]/.test(id) && !/^\s|\s$/.test(id);
}

/** Return `id` when safe, otherwise `fallback`. */
export function safeId(id, fallback = '') {
  return isSafeId(id) ? id : fallback;
}

const DROP_CONTENT = new Set([
  'script', 'style', 'iframe', 'object', 'embed', 'svg', 'math', 'noscript',
  'template', 'textarea', 'title', 'form', 'head', 'xmp', 'applet', 'frame', 'frameset',
]);
const VOID_TAGS = new Set(['br', 'hr', 'img', 'input', 'col', 'source', 'wbr']);
const ALLOWED_TAGS = new Set([
  'p', 'br', 'hr', 'div', 'span', 'section', 'strong', 'b', 'em', 'i', 'u', 's',
  'del', 'sub', 'sup', 'mark', 'small', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6',
  'ul', 'ol', 'li', 'blockquote', 'pre', 'code', 'a', 'img', 'figure', 'figcaption',
  'table', 'thead', 'tbody', 'tfoot', 'tr', 'th', 'td', 'colgroup', 'col', 'label',
  'input', 'dl', 'dt', 'dd',
]);
const ALLOWED_ATTRS = new Set([
  'class', 'style', 'title', 'alt', 'href', 'src', 'target', 'rel', 'width', 'height',
  'colspan', 'rowspan', 'scope', 'start', 'type', 'checked', 'align',
  'data-anim', 'data-anim-preview', 'data-article-preset', 'data-type', 'data-language',
  'data-checked', 'data-font-size', 'data-color', 'data-highlight', 'data-text-align',
  'data-indent', 'data-table-width', 'data-id', 'data-label',
]);

const escapeAttr = (value) =>
  String(value ?? '').replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", colon: ':', tab: '\t', newline: '\n' };
/** Decode HTML entities before inspecting a URL so `&#106;avascript:` cannot slip through. */
function decodeEntities(value) {
  return String(value ?? '')
    .replace(/&#x([0-9a-f]+);?/gi, (_, hex) => String.fromCodePoint(parseInt(hex, 16) || 0))
    .replace(/&#(\d+);?/g, (_, dec) => String.fromCodePoint(parseInt(dec, 10) || 0))
    .replace(/&([a-z]+);?/gi, (_, name) => ENTITIES[name.toLowerCase()] ?? '');
}

/** Strip whitespace/control chars before checking a URL scheme. */
function safeUrl(value, tag) {
  const compact = decodeEntities(value).replace(/[\u0000-\u0020\u00a0]+/g, '').toLowerCase();
  if (!compact) return '';
  if (/^(https?:|mailto:|tel:|blob:)/.test(compact)) return String(value);
  if (tag === 'img' && /^data:image\/(png|jpe?g|gif|webp|bmp);base64,/i.test(compact)) return String(value);
  if (!compact.startsWith('//') && !/^[a-z][a-z0-9+.-]*:/i.test(compact)) return String(value);
  return '';
}

/** Reject inline styles that could load resources or execute script. */
function safeStyle(value) {
  const css = String(value ?? '');
  if (/url\s*\(|expression\s*\(|@import|javascript:|behavior\s*:|-moz-binding|\\/i.test(css)) return '';
  return css;
}

const TAG_RE = /<!--[\s\S]*?-->|<![^>]*>|<\/?([a-zA-Z][a-zA-Z0-9:-]*)((?:\s+[^<>]*?)?)(\/?)>/g;
const ATTR_RE = /([a-zA-Z_:][a-zA-Z0-9_.:-]*)\s*(?:=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g;

/**
 * Whitelist-sanitise rich-text HTML: keep the tags/attributes Tiptap and the
 * article presets rely on, drop script/iframe/svg and all event handlers.
 */
export function sanitizeRichHtml(html) {
  const src = String(html ?? '');
  // Remove dangerous elements together with their content first.
  let stripped = src;
  for (const tag of DROP_CONTENT) {
    stripped = stripped.replace(new RegExp(`<${tag}\\b[^>]*>[\\s\\S]*?<\\/${tag}\\s*>`, 'gi'), '');
    stripped = stripped.replace(new RegExp(`<${tag}\\b[^>]*\\/?>`, 'gi'), '');
  }
  stripped = stripped.replace(/<!--[\s\S]*?-->/g, '');

  let out = '';
  let cursor = 0;
  TAG_RE.lastIndex = 0;
  let match;
  while ((match = TAG_RE.exec(stripped)) !== null) {
    out += stripped.slice(cursor, match.index);
    cursor = TAG_RE.lastIndex;
    const raw = match[0];
    if (raw.startsWith('<!')) continue;
    const name = match[1].toLowerCase();
    if (!ALLOWED_TAGS.has(name)) continue;
    if (match[0].startsWith('</')) {
      if (!VOID_TAGS.has(name)) out += `</${name}>`;
      continue;
    }
    const attrText = match[2] ?? '';
    const attrs = [];
    ATTR_RE.lastIndex = 0;
    let attr;
    while ((attr = ATTR_RE.exec(attrText)) !== null) {
      const key = attr[1].toLowerCase();
      if (!ALLOWED_ATTRS.has(key) || key.startsWith('on')) continue;
      let value = attr[2] ?? attr[3] ?? attr[4] ?? '';
      if (key === 'href' || key === 'src') value = safeUrl(value, name);
      else if (key === 'style') value = safeStyle(value);
      if (value === '') continue;
      attrs.push(`${key}="${escapeAttr(value)}"`);
    }
    out += `<${name}${attrs.length ? ` ${attrs.join(' ')}` : ''}>`;
  }
  out += stripped.slice(cursor);
  return out;
}
