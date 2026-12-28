/**
 * Pure-JS Office bridge — no Python, no python-docx / python-pptx / lxml.
 *
 *   htmlToDocx(html, title, options) -> Buffer (.docx) with native editable OMML math
 *     options.examLine: add a paper exam's left binding/seal margin + page numbers
 *     options.omitTitleParagraph: skip the auto-inserted Title paragraph when HTML has its own <h1>
 *     options.reportStyles: use refined typography and fit-to-page shaded tables for school reports
 *   officeToHtml(buffer, ext) -> HTML string    for .docx / .pptx import
 *
 * Mirrors scripts/html-to-docx.py + scripts/office-to-html.py + the OMML
 * conversion in scripts/mathml_to_omml.py so exports and imports keep the same
 * behaviour without asking teachers to install a Python runtime.
 */
import fs from 'node:fs/promises';
import { zipEntries, unzipEntries } from './archive.js';
import { mathmlToOmml } from './omml.js';
import { parseXml, localName, attrOf, textOf, escapeXml, decodeXmlEntities, findByTag, findAllByTag, childrenOf } from './xml.js';

const W = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';
const R = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const HEX_COLOR = /^#[0-9a-fA-F]{6}$/;
const IMAGE_TYPES = {
  png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg',
  gif: 'image/gif', bmp: 'image/bmp', webp: 'image/webp',
};
const HTML_VOID = new Set(['br', 'img', 'hr', 'meta', 'link', 'input', 'source', 'area', 'base', 'col', 'embed', 'param', 'track', 'wbr']);
const HTML_ENTITIES = {
  ...{ amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: '\u00a0' },
  mdash: '—', ndash: '–', hellip: '…', middot: '·', times: '×', divide: '÷',
  copy: '©', reg: '®', trade: '™', laquo: '«', raquo: '»',
  lsquo: '‘', rsquo: '’', ldquo: '“', rdquo: '”', bull: '•',
};

function decodeHtml(value) {
  return String(value ?? '').replace(/&(#x[0-9a-fA-F]+|#[0-9]+|[a-zA-Z]+);/g, (full, code) => {
    if (code[0] === '#') {
      const point = code[1] === 'x' ? parseInt(code.slice(2), 16) : parseInt(code.slice(1), 10);
      return Number.isFinite(point) && point > 0 && point <= 0x10ffff ? String.fromCodePoint(point) : full;
    }
    return HTML_ENTITIES[code] ?? full;
  });
}

function parseHtmlAttrs(raw) {
  const attrs = {};
  const re = /([^\s=/>]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+))/g;
  let match;
  while ((match = re.exec(raw)) !== null) {
    attrs[match[1].toLowerCase()] = decodeHtml(match[2] ?? match[3] ?? match[4] ?? '');
  }
  return attrs;
}

/** Tolerant HTML tokenizer: emits `{ type, tag, attrs, selfClose }` events. */
function tokenize(html) {
  const events = [];
  const src = String(html ?? '');
  let i = 0;
  while (i < src.length) {
    const lt = src.indexOf('<', i);
    if (lt < 0) {
      events.push({ type: 'text', value: decodeHtml(src.slice(i)) });
      break;
    }
    if (lt > i) events.push({ type: 'text', value: decodeHtml(src.slice(i, lt)) });
    if (src.startsWith('<!--', lt)) {
      const end = src.indexOf('-->', lt + 4);
      i = end < 0 ? src.length : end + 3;
      continue;
    }
    let j = lt + 1;
    let quote = null;
    for (; j < src.length; j += 1) {
      const ch = src[j];
      if (quote) {
        if (ch === quote) quote = null;
      } else if (ch === '"' || ch === "'") quote = ch;
      else if (ch === '>') break;
    }
    const raw = src.slice(lt + 1, j);
    const selfClose = /\/\s*$/.test(raw);
    const body = selfClose ? raw.replace(/\/\s*$/, '') : raw;
    const closing = body.startsWith('/');
    const content = closing ? body.slice(1).trim() : body;
    const space = content.search(/\s/);
    const tag = (space < 0 ? content : content.slice(0, space)).toLowerCase();
    if (tag) {
      events.push({
        type: closing ? 'end' : 'start',
        tag,
        attrs: space < 0 ? {} : parseHtmlAttrs(content.slice(space)),
        selfClose: selfClose || HTML_VOID.has(tag),
      });
    }
    i = j < src.length ? j + 1 : src.length;
  }
  return events;
}

function parseStyle(attrs) {
  const props = {};
  for (const chunk of String(attrs?.style ?? '').split(';')) {
    const colon = chunk.indexOf(':');
    if (colon > 0) props[chunk.slice(0, colon).trim().toLowerCase()] = chunk.slice(colon + 1).trim();
  }
  return props;
}

function hexRgb(value) {
  return value && HEX_COLOR.test(value) ? value.slice(1).toUpperCase() : null;
}

function runXml(run) {
  if (run.raw) return run.raw;
  let props = '';
  if (run.bold) props += '<w:b/>';
  if (run.italic) props += '<w:i/>';
  if (run.underline) props += '<w:u w:val="single"/>';
  if (run.color) props += `<w:color w:val="${run.color}"/>`;
  if (run.mono) props += '<w:rFonts w:ascii="Consolas" w:hAnsi="Consolas"/><w:sz w:val="19"/><w:szCs w:val="19"/>';
  const rPr = props ? `<w:rPr>${props}</w:rPr>` : '';
  if (run.break) return `<w:r>${rPr}<w:br/></w:r>`;
  return `<w:r>${rPr}<w:t xml:space="preserve">${escapeXml(run.text)}</w:t></w:r>`;
}

function paraXml(para) {
  const pPr = para.pPr.length ? `<w:pPr>${para.pPr.join('')}</w:pPr>` : '';
  return `<w:p>${pPr}${para.runs.map(runXml).join('')}</w:p>`;
}

function tableXml(rows, styled = false) {
  const width = Math.max(...rows.map((row) => row.length));
  const widths = styled
    ? (width === 2 ? [1800, 7226] : Array.from({ length: width }, () => Math.max(600, Math.floor(9026 / width))))
    : Array.from({ length: width }, () => 4320);
  const grid = `<w:tblGrid>${widths.map((cellW) => `<w:gridCol w:w="${cellW}"/>`).join('')}</w:tblGrid>`;
  const body = rows
    .map((row, ri) =>
      `<w:tr>${Array.from({ length: width }, (_, c) => {
        const isHeader = styled && ri === 0;
        const cell = isHeader
          ? paraXml({ pPr: ['<w:jc w:val="center"/>'], runs: [{ text: row[c] ?? '', bold: true, color: '1E3A5F' }] })
          : paraXml({ pPr: [], runs: [{ text: row[c] ?? '' }] });
        const shd = styled ? `<w:shd w:val="clear" w:color="auto" w:fill="${isHeader ? 'EAF1F8' : ri % 2 === 0 ? 'F8FAFC' : 'FFFFFF'}"/>` : '';
        return `<w:tc><w:tcPr><w:tcW w:w="${widths[c]}" w:type="dxa"/>${shd}</w:tcPr>${cell}</w:tc>`;
      }).join('')}</w:tr>`,
    )
    .join('');
  return `<w:tbl><w:tblPr><w:tblStyle w:val="TableGrid"/>${styled ? '<w:tblW w:w="9026" w:type="dxa"/><w:tblLayout w:type="fixed"/>' : '<w:tblW w:w="0" w:type="auto"/>'}</w:tblPr>${grid}${body}</w:tbl>`;
}

/**
 * Convert the workbench's rich-text HTML into a .docx buffer.
 * Mirrors Converter in scripts/html-to-docx.py.
 */
export async function htmlToDocx(html, title = '', options = {}) {
  const examLine = Boolean(options.examLine);
  const omitTitleParagraph = Boolean(options.omitTitleParagraph);
  const reportStyles = Boolean(options.reportStyles);
  const blocks = [];
  let para = null;
  let bold = 0;
  let italic = 0;
  let underline = 0;
  let pre = 0;
  let listStyle = null;
  let liDepth = 0;
  let paraColor = null;
  let skipMath = 0;
  let rows = null;
  let row = null;
  let cell = null;
  const media = [];
  const rels = [];

  const flush = () => {
    if (para) blocks.push(paraXml(para));
    para = null;
    paraColor = null;
  };
  const newPara = (pPr = [], styleAttrs = null) => {
    flush();
    para = { pPr: [...pPr], runs: [] };
    if (styleAttrs) {
      const props = parseStyle(styleAttrs);
      const fill = hexRgb(props['background-color']);
      if (fill) para.pPr.push(`<w:shd w:val="clear" w:color="auto" w:fill="${fill}"/>`);
      const border = hexRgb(props['border-left-color']);
      if (border) {
        para.pPr.push(`<w:pBdr><w:left w:val="single" w:sz="18" w:space="4" w:color="${border}"/></w:pBdr>`);
      }
      paraColor = hexRgb(props.color);
    }
    return para;
  };
  const addRun = (text) => {
    if (!text) return;
    if (!para) para = { pPr: [], runs: [] };
    para.runs.push({
      text,
      bold: bold > 0,
      italic: italic > 0,
      underline: underline > 0,
      color: paraColor,
      mono: pre > 0,
    });
  };
  const addImage = async (src) => {
    if (!src || /^(https?:|data:)/i.test(src)) return;
    try {
      const filePath = src.startsWith('file:///') ? decodeURIComponent(src.slice(8)) : src;
      const ext = String(filePath).slice(String(filePath).lastIndexOf('.') + 1).toLowerCase();
      const contentType = IMAGE_TYPES[ext];
      if (!contentType) return;
      const data = await fs.readFile(filePath);
      const name = `image${media.length + 1}.${ext}`;
      const rid = `rId${rels.length + 1}`;
      media.push({ name, data, contentType });
      rels.push({ id: rid, type: `${R}/image`, target: `media/${name}` });
      if (!para) para = { pPr: [], runs: [] };
      para.runs.push({
        raw: `<w:r><w:pict><v:shape xmlns:v="urn:schemas-microsoft-com:vml" style="width:14cm"><v:imagedata r:id="${rid}" xmlns:r="${R}"/></v:shape></w:pict></w:r>`,
      });
    } catch {
      /* a broken image must not fail the export */
    }
  };
  const writeTable = () => {
    const cleaned = (rows ?? []).filter((r) => r.some((c) => c));
    if (cleaned.length) blocks.push(tableXml(cleaned, reportStyles));
    flush();
  };

  for (const event of tokenize(html)) {
    if (event.type === 'text') {
      if (skipMath > 0) continue;
      if (cell !== null) {
        cell.push(event.value);
        continue;
      }
      if (!pre && !event.value.trim() && /[\n\t]/.test(event.value)) continue;
      if (pre) {
        if (!para) para = { pPr: [], runs: [] };
        const lines = event.value.replace(/\r\n?/g, '\n').split('\n');
        lines.forEach((line, index) => {
          if (index > 0) para.runs.push({ break: true });
          addRun(line);
        });
      } else {
        addRun(event.value);
      }
      continue;
    }
    const tag = event.tag;
    if (event.type === 'end') {
      if (tag === 'strong' || tag === 'b') bold = Math.max(0, bold - 1);
      else if (tag === 'em' || tag === 'i') italic = Math.max(0, italic - 1);
      else if (tag === 'u') underline = Math.max(0, underline - 1);
      else if (tag === 'pre' || tag === 'code') {
        pre = Math.max(0, pre - 1);
        if (tag === 'pre') flush();
      }
      else if (['h1', 'h2', 'h3', 'h4', 'p', 'li', 'blockquote'].includes(tag)) {
        if (tag === 'p' && liDepth > 0) continue;
        if (tag === 'li') liDepth = Math.max(0, liDepth - 1);
        flush();
      } else if (tag === 'td' || tag === 'th') {
        if (row !== null && cell !== null) row.push(cell.join('').trim());
        cell = null;
      } else if (tag === 'tr') {
        if (rows !== null && row !== null) rows.push(row);
        row = null;
      } else if (tag === 'table') {
        writeTable();
        rows = null;
      } else if (tag === 'ul' || tag === 'ol') listStyle = null;
      else if (tag === 'span' && skipMath > 0) skipMath -= 1;
      continue;
    }
    // start tag
    if (['h1', 'h2', 'h3', 'h4'].includes(tag)) {
      newPara([`<w:pStyle w:val="Heading${tag[1]}"/>`]);
    } else if (tag === 'p') {
      if (liDepth > 0) continue;
      newPara([], event.attrs);
    } else if (tag === 'ul') listStyle = 'ListBullet';
    else if (tag === 'ol') listStyle = 'ListNumber';
    else if (tag === 'li') {
      newPara([`<w:pStyle w:val="${listStyle || 'ListBullet'}"/>`]);
      liDepth += 1;
      if (event.attrs['data-checked'] === 'true' || event.attrs['data-checked'] === 'false') {
        addRun(event.attrs['data-checked'] === 'true' ? '☑ ' : '☐ ');
      }
    } else if (tag === 'img') {
      await addImage(event.attrs.src);
    } else if (tag === 'blockquote') {
      newPara(['<w:ind w:left="360"/>']);
    } else if (tag === 'strong' || tag === 'b') bold += 1;
    else if (tag === 'em' || tag === 'i') italic += 1;
    else if (tag === 'u') underline += 1;
    else if (tag === 'pre' || tag === 'code') {
      pre += 1;
      if (tag === 'pre') newPara([]);
    } else if (tag === 'br') {
      if (para) para.runs.push({ break: true });
    } else if (tag === 'hr') {
      newPara([]);
      addRun('—'.repeat(24));
    } else if (tag === 'table') rows = [];
    else if (tag === 'tr') row = [];
    else if (tag === 'td' || tag === 'th') cell = [];
    else if (tag === 'span') {
      const mathml = event.attrs['data-math'];
      if (mathml) {
        if (!para) para = { pPr: [], runs: [] };
        const omml = mathmlToOmml(decodeXmlEntities(mathml));
        if (omml) para.runs.push({ raw: omml });
        else addRun(event.attrs['data-latex'] ?? '');
        skipMath += 1;
      }
    }
    if (event.selfClose) {
      // Void/self-closing tags never have a matching end event.
      if (tag === 'strong' || tag === 'b') bold = Math.max(0, bold - 1);
      else if (tag === 'em' || tag === 'i') italic = Math.max(0, italic - 1);
      else if (tag === 'u') underline = Math.max(0, underline - 1);
      else if (tag === 'pre' || tag === 'code') pre = Math.max(0, pre - 1);
      else if (tag === 'span' && skipMath > 0) skipMath -= 1;
    }
  }
  flush();

  // Exam papers get a paper-style binding/seal line in the left margin plus
  // "第 X 页 共 Y 页" in the footer; both live in header/footer parts so Word
  // repeats them on every page while the body stays plain editable text.
  // Exam papers get a paper-style binding line (dashed vertical rule) in the
  // left margin plus "第 X 页 共 Y 页" in the footer. Both live in header/footer
  // parts so Word repeats them on every page while the body stays plain text.
  // A single VML line avoids floating text boxes, whose vertical text was
  // unreliable across Word builds (horizontal overflow / export failures).
  const headerXml = examLine ? `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:hdr xmlns:w="${W}" xmlns:v="urn:schemas-microsoft-com:vml" xmlns:o="urn:schemas-microsoft-com:office:office"><w:p><w:pPr><w:spacing w:before="0" w:after="0"/></w:pPr>
<w:r><w:pict>
<v:line id="examSealLine" o:spid="_x0000_s1026" from="0,0" to="0,790pt" style="position:absolute;margin-left:76pt;margin-top:20pt;mso-position-horizontal-relative:page;mso-position-vertical-relative:page;z-index:251659264" strokecolor="#9ca3af" strokeweight="0.75pt"><v:stroke dashstyle="dash"/></v:line>
</w:pict></w:r>
</w:p></w:hdr>` : '';
  const pageField = (name) =>
    `<w:r><w:fldChar w:fldCharType="begin"/></w:r><w:r><w:instrText xml:space="preserve"> ${name} </w:instrText></w:r><w:r><w:fldChar w:fldCharType="separate"/></w:r><w:r><w:t>1</w:t></w:r><w:r><w:fldChar w:fldCharType="end"/></w:r>`;
  const footerXml = examLine ? `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:ftr xmlns:w="${W}"><w:p><w:pPr><w:jc w:val="center"/></w:pPr><w:r><w:rPr><w:rFonts w:ascii="宋体" w:eastAsia="宋体" w:hAnsi="宋体"/><w:sz w:val="18"/><w:color w:val="6b7280"/></w:rPr><w:t>第 </w:t></w:r>${pageField('PAGE')}<w:r><w:rPr><w:rFonts w:ascii="宋体" w:eastAsia="宋体" w:hAnsi="宋体"/><w:sz w:val="18"/><w:color w:val="6b7280"/></w:rPr><w:t> 页　共 </w:t></w:r>${pageField('NUMPAGES')}<w:r><w:rPr><w:rFonts w:ascii="宋体" w:eastAsia="宋体" w:hAnsi="宋体"/><w:sz w:val="18"/><w:color w:val="6b7280"/></w:rPr><w:t> 页</w:t></w:r></w:p></w:ftr>` : '';
  const sectRefs = examLine
    ? '<w:headerReference w:type="default" r:id="rIdHeader1"/><w:footerReference w:type="default" r:id="rIdFooter1"/>'
    : '';
  const leftMargin = examLine ? 2268 : 1440;
  const titleParagraph = omitTitleParagraph
    ? ''
    : `<w:p><w:pPr><w:pStyle w:val="Title"/></w:pPr>${runXml({ text: title })}</w:p>`;
  const body = `<w:body>${titleParagraph}${blocks.join('')}<w:sectPr>${sectRefs}<w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1440" w:right="1440" w:bottom="1440" w:left="${leftMargin}"/></w:sectPr></w:body>`;
  const documentXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="${W}" xmlns:r="${R}" xmlns:m="http://schemas.openxmlformats.org/officeDocument/2006/math" xmlns:v="urn:schemas-microsoft-com:vml" xmlns:o="urn:schemas-microsoft-com:office:office">${body}</w:document>`;

  const imageDefaults = [...new Set(media.map((item) => item.contentType))]
    .map((contentType) => `<Default Extension="${contentType.split('/')[1] === 'jpeg' ? 'jpg' : contentType.split('/')[1]}" ContentType="${contentType}"/>`)
    .join('');
  const contentTypes = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
<Default Extension="xml" ContentType="application/xml"/>
${imageDefaults}
<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
<Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/>
<Override PartName="/word/numbering.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.numbering+xml"/>
${examLine ? '<Override PartName="/word/header1.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.header+xml"/>\n<Override PartName="/word/footer1.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.footer+xml"/>' : ''}
<Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/>
<Override PartName="/docProps/app.xml" ContentType="application/vnd.openxmlformats-officedocument.extended-properties+xml"/>
</Types>`;
  const rootRels = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
<Relationship Id="rId1" Type="${R}/officeDocument" Target="word/document.xml"/>
<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/>
<Relationship Id="rId3" Type="${R}/extended-properties" Target="docProps/app.xml"/>
</Relationships>`;
  const docRels = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
<Relationship Id="rIdStyles" Type="${R}/styles" Target="styles.xml"/>
<Relationship Id="rIdNumbering" Type="${R}/numbering" Target="numbering.xml"/>
${examLine ? `<Relationship Id="rIdHeader1" Type="${R}/header" Target="header1.xml"/>\n<Relationship Id="rIdFooter1" Type="${R}/footer" Target="footer1.xml"/>` : ''}
${rels.map((item) => `<Relationship Id="${item.id}" Type="${item.type}" Target="${item.target}"/>`).join('')}
</Relationships>`;

  const entries = [
    { name: '[Content_Types].xml', data: contentTypes },
    { name: '_rels/.rels', data: rootRels },
    { name: 'docProps/core.xml', data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:title>${escapeXml(title)}</dc:title></cp:coreProperties>` },
    { name: 'docProps/app.xml', data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/extended-properties"><Application>DSH 三尺讲台</Application></Properties>` },
    { name: 'word/document.xml', data: documentXml },
    { name: 'word/_rels/document.xml.rels', data: docRels },
    { name: 'word/styles.xml', data: reportStyles ? REPORT_STYLES_XML : STYLES_XML },
    { name: 'word/numbering.xml', data: NUMBERING_XML },
    ...(examLine ? [{ name: 'word/header1.xml', data: headerXml }, { name: 'word/footer1.xml', data: footerXml }] : []),
    ...media.map((item) => ({ name: `word/${item.name}`, data: item.data })),
  ];
  return zipEntries(entries);
}

const STYLES_XML = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:styles xmlns:w="${W}">
<w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="宋体" w:eastAsia="宋体" w:hAnsi="宋体"/><w:sz w:val="21"/><w:szCs w:val="21"/></w:rPr></w:rPrDefault></w:docDefaults>
<w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:rPr><w:rFonts w:ascii="宋体" w:eastAsia="宋体" w:hAnsi="宋体"/><w:sz w:val="21"/></w:rPr></w:style>
<w:style w:type="paragraph" w:styleId="Title"><w:name w:val="Title"/><w:basedOn w:val="Normal"/><w:pPr><w:spacing w:after="240"/></w:pPr><w:rPr><w:rFonts w:ascii="黑体" w:eastAsia="黑体" w:hAnsi="黑体"/><w:b/><w:sz w:val="36"/></w:rPr></w:style>
${[1, 2, 3, 4].map((level) => `<w:style w:type="paragraph" w:styleId="Heading${level}"><w:name w:val="heading ${level}"/><w:basedOn w:val="Normal"/><w:pPr><w:keepNext/><w:outlineLvl w:val="${level - 1}"/></w:pPr><w:rPr><w:rFonts w:ascii="黑体" w:eastAsia="黑体" w:hAnsi="黑体"/><w:b/><w:sz w:val="${[32, 28, 24, 22][level - 1]}"/></w:rPr></w:style>`).join('')}
<w:style w:type="paragraph" w:styleId="ListBullet"><w:name w:val="List Bullet"/><w:basedOn w:val="Normal"/><w:pPr><w:numPr><w:ilvl w:val="0"/><w:numId w:val="1"/></w:numPr></w:pPr></w:style>
<w:style w:type="paragraph" w:styleId="ListNumber"><w:name w:val="List Number"/><w:basedOn w:val="Normal"/><w:pPr><w:numPr><w:ilvl w:val="0"/><w:numId w:val="2"/></w:numPr></w:pPr></w:style>
<w:style w:type="table" w:styleId="TableGrid"><w:name w:val="Table Grid"/><w:tblPr><w:tblBorders>${['top', 'left', 'bottom', 'right', 'insideH', 'insideV'].map((side) => `<w:${side} w:val="single" w:sz="4" w:space="0" w:color="auto"/>`).join('')}</w:tblBorders></w:tblPr></w:style>
</w:styles>`;

/** Refined school-form typography, used only when options.reportStyles is set. */
const REPORT_STYLES_XML = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:styles xmlns:w="${W}">
<w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="宋体" w:eastAsia="宋体" w:hAnsi="宋体"/><w:sz w:val="21"/><w:szCs w:val="21"/><w:color w:val="1F2937"/></w:rPr></w:rPrDefault><w:pPrDefault><w:pPr><w:spacing w:line="340" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults>
<w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:rPr><w:rFonts w:ascii="宋体" w:eastAsia="宋体" w:hAnsi="宋体"/><w:sz w:val="21"/><w:color w:val="1F2937"/></w:rPr></w:style>
<w:style w:type="paragraph" w:styleId="Title"><w:name w:val="Title"/><w:basedOn w:val="Normal"/><w:pPr><w:jc w:val="center"/><w:spacing w:before="0" w:after="200"/><w:pBdr><w:bottom w:val="single" w:sz="12" w:space="6" w:color="9DBBD9"/></w:pBdr></w:pPr><w:rPr><w:rFonts w:ascii="黑体" w:eastAsia="黑体" w:hAnsi="黑体"/><w:b/><w:sz w:val="34"/><w:color w:val="1E3A5F"/></w:rPr></w:style>
<w:style w:type="paragraph" w:styleId="Heading1"><w:name w:val="heading 1"/><w:basedOn w:val="Normal"/><w:pPr><w:keepNext/><w:outlineLvl w:val="0"/><w:jc w:val="center"/><w:spacing w:before="0" w:after="200"/><w:pBdr><w:bottom w:val="single" w:sz="12" w:space="6" w:color="9DBBD9"/></w:pBdr></w:pPr><w:rPr><w:rFonts w:ascii="黑体" w:eastAsia="黑体" w:hAnsi="黑体"/><w:b/><w:sz w:val="34"/><w:color w:val="1E3A5F"/></w:rPr></w:style>
<w:style w:type="paragraph" w:styleId="Heading2"><w:name w:val="heading 2"/><w:basedOn w:val="Normal"/><w:pPr><w:keepNext/><w:outlineLvl w:val="1"/><w:spacing w:before="220" w:after="100"/><w:shd w:val="clear" w:color="auto" w:fill="EAF1F8"/><w:pBdr><w:left w:val="single" w:sz="24" w:space="8" w:color="7FA8CF"/></w:pBdr></w:pPr><w:rPr><w:rFonts w:ascii="黑体" w:eastAsia="黑体" w:hAnsi="黑体"/><w:b/><w:sz w:val="24"/><w:color w:val="1E3A5F"/></w:rPr></w:style>
<w:style w:type="paragraph" w:styleId="Heading3"><w:name w:val="heading 3"/><w:basedOn w:val="Normal"/><w:pPr><w:keepNext/><w:outlineLvl w:val="2"/><w:spacing w:before="160" w:after="60"/></w:pPr><w:rPr><w:rFonts w:ascii="黑体" w:eastAsia="黑体" w:hAnsi="黑体"/><w:b/><w:sz w:val="22"/><w:color w:val="334155"/></w:rPr></w:style>
<w:style w:type="paragraph" w:styleId="ListBullet"><w:name w:val="List Bullet"/><w:basedOn w:val="Normal"/><w:pPr><w:numPr><w:ilvl w:val="0"/><w:numId w:val="1"/></w:numPr><w:spacing w:after="60"/></w:pPr></w:style>
<w:style w:type="paragraph" w:styleId="ListNumber"><w:name w:val="List Number"/><w:basedOn w:val="Normal"/><w:pPr><w:numPr><w:ilvl w:val="0"/><w:numId w:val="2"/></w:numPr><w:spacing w:after="60"/></w:pPr></w:style>
<w:style w:type="table" w:styleId="TableGrid"><w:name w:val="Table Grid"/><w:tblPr><w:tblBorders>${['top', 'left', 'bottom', 'right', 'insideH', 'insideV'].map((side) => `<w:${side} w:val="single" w:sz="6" w:space="0" w:color="94A3B8"/>`).join('')}</w:tblBorders></w:tblPr></w:style>
</w:styles>`;

const NUMBERING_XML = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:numbering xmlns:w="${W}">
<w:abstractNum w:abstractNumId="0"><w:lvl w:ilvl="0"><w:start w:val="1"/><w:numFmt w:val="bullet"/><w:lvlText w:val="•"/><w:lvlJc w:val="left"/><w:pPr><w:ind w:left="720" w:hanging="360"/></w:pPr></w:lvl></w:abstractNum>
<w:abstractNum w:abstractNumId="1"><w:lvl w:ilvl="0"><w:start w:val="1"/><w:numFmt w:val="decimal"/><w:lvlText w:val="%1."/><w:lvlJc w:val="left"/><w:pPr><w:ind w:left="720" w:hanging="360"/></w:pPr></w:lvl></w:abstractNum>
<w:num w:numId="1"><w:abstractNumId w:val="0"/></w:num>
<w:num w:numId="2"><w:abstractNumId w:val="1"/></w:num>
</w:numbering>`;

function escapeHtml(value) {
  return String(value ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function collectWordText(node) {
  if (!node) return '';
  const tag = localName(node.tag);
  if (tag === 'oMath' || tag === 'oMathPara') return '';
  if (tag === 't') return textOf(node);
  if (tag === 'tab') return '\t';
  if (tag === 'br' || tag === 'cr') return '\n';
  return (node.children ?? []).map(collectWordText).join('');
}

function headingLevel(style) {
  const lower = String(style ?? '').toLowerCase();
  if (!lower.startsWith('heading') && !lower.startsWith('标题')) return 0;
  const digits = (String(style).match(/\d/) ?? [])[0];
  return digits && ['1', '2', '3'].includes(digits) ? Number(digits) : 2;
}

/** Parse word/document.xml into simple HTML, mirroring docx_to_html(). */
function docxToHtml(xml) {
  const doc = parseXml(xml);
  const body = findByTag(doc, 'body') ?? doc;
  const out = [];
  for (const child of body.children ?? []) {
    const tag = localName(child.tag);
    if (tag === 'p') {
      const text = collectWordText(child).trim();
      if (!text) continue;
      const styleNode = findByTag(child, 'pStyle');
      const level = headingLevel(attrOf(styleNode, 'val'));
      out.push(level ? `<h${level}>${escapeHtml(text)}</h${level}>` : `<p>${escapeHtml(text)}</p>`);
    } else if (tag === 'tbl') {
      const htmlRows = childrenOf(child, 'tr')
        .map((tr) => {
          const cells = childrenOf(tr, 'tc')
            .map((tc) => `<td>${escapeHtml(collectWordText(tc).trim())}</td>`)
            .join('');
          return cells ? `<tr>${cells}</tr>` : '';
        })
        .filter(Boolean);
      if (htmlRows.length) out.push(`<table><tbody>${htmlRows.join('')}</tbody></table>`);
    }
  }
  return out.join('\n');
}

/** Parse ppt/slides/*.xml into simple HTML, mirroring pptx_to_html(). */
function pptxToHtml(files) {
  let slideNames = [];
  const presentation = files.get('ppt/presentation.xml');
  const presRels = files.get('ppt/_rels/presentation.xml.rels');
  if (presentation && presRels) {
    const relMap = new Map();
    for (const rel of childrenOf(parseXml(presRels), 'Relationship')) {
      const target = attrOf(rel, 'Target') ?? '';
      if (target.startsWith('slides/')) relMap.set(attrOf(rel, 'Id'), `ppt/${target.replace(/^\/+/, '')}`);
    }
    const pres = parseXml(presentation);
    for (const sldId of findAllByTag(pres, 'sldId')) {
      const rid = attrOf(sldId, 'id');
      if (relMap.has(rid)) slideNames.push(relMap.get(rid));
    }
  }
  if (slideNames.length === 0) {
    slideNames = [...files.keys()]
      .filter((name) => /^ppt\/slides\/slide\d+\.xml$/.test(name))
      .sort((a, b) => Number(a.match(/slide(\d+)/)[1]) - Number(b.match(/slide(\d+)/)[1]));
  }

  const out = [];
  slideNames.forEach((slideName, index) => {
    const xml = files.get(slideName);
    if (!xml) return;
    const slide = parseXml(xml);
    let title = null;
    const body = [];
    for (const shape of findAllByTag(slide, 'sp')) {
      const ph = findByTag(shape, 'ph');
      const phType = attrOf(ph, 'type') ?? '';
      const paragraphs = childrenOf(findByTag(shape, 'txBody') ?? shape, 'p')
        .map((p) => findAllByTag(p, 't').map(textOf).join('').trim())
        .filter(Boolean);
      if (!paragraphs.length) continue;
      const text = paragraphs.join('\n');
      if (title === null && (phType === 'title' || phType === 'ctrTitle')) title = text;
      else body.push(text);
    }
    out.push(`<h2>${escapeHtml(title || `第 ${index + 1} 页`)}</h2>`);
    for (const chunk of body) {
      for (const line of chunk.split('\n')) {
        if (line.trim()) out.push(`<p>${escapeHtml(line.trim())}</p>`);
      }
    }
  });
  return out.join('\n');
}

/** Parse a .docx / .pptx buffer into simple HTML for the workbench importer. */
export function officeToHtml(buffer, ext = 'docx') {
  const files = unzipEntries(Buffer.isBuffer(buffer) ? buffer : Buffer.from(buffer));
  const kind = String(ext).toLowerCase();
  if (kind === 'pptx') return pptxToHtml(files);
  const documentXml = files.get('word/document.xml');
  if (!documentXml) throw new Error('docx 缺少 word/document.xml');
  return docxToHtml(documentXml);
}
