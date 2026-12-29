/**
 * Pure-JS grade table parsing, statistics and report rendering.
 * Supports .xls (OLE2/BIFF8), .xlsx (OOXML via the existing zip/XML helpers),
 * HTML-table .xls exports and .csv/.tsv text, with UTF-8 / UTF-16 / GB18030
 * decoding and no new dependencies.
 */
import { unzipEntries } from './archive.js';
import { parseXml, findAllByTag, textOf, attrOf, escapeXml } from './xml.js';

/** Decode raw bytes like the asset reader: BOMs, strict UTF-8, GB18030 fallback. */
export function decodeGradeText(buffer) {
  const buf = Buffer.isBuffer(buffer) ? buffer : Buffer.from(buffer ?? '');
  if (buf.length >= 3 && buf[0] === 0xef && buf[1] === 0xbb && buf[2] === 0xbf) {
    return buf.subarray(3).toString('utf8');
  }
  if (buf.length >= 2 && buf[0] === 0xff && buf[1] === 0xfe) {
    return new TextDecoder('utf-16le').decode(buf.subarray(2));
  }
  if (buf.length >= 2 && buf[0] === 0xfe && buf[1] === 0xff) {
    return new TextDecoder('utf-16be').decode(buf.subarray(2));
  }
  let utf8 = null;
  let bad = 0;
  try {
    utf8 = new TextDecoder('utf-8', { fatal: true }).decode(buf);
  } catch {
    utf8 = new TextDecoder('utf-8').decode(buf);
    bad = (utf8.match(/\uFFFD/g) || []).length;
  }
  if (bad === 0) return utf8;
  try {
    const gb = new TextDecoder('gb18030').decode(buf);
    if (!gb.includes('\uFFFD')) return gb;
  } catch { /* keep UTF-8 when gb18030 is unavailable */ }
  return utf8;
}

function colIndex(ref) {
  const letters = String(ref ?? '').replace(/\d/g, '').toUpperCase();
  let index = 0;
  for (const ch of letters) index = index * 26 + (ch.charCodeAt(0) - 64);
  return index - 1;
}

/** Parse one worksheet XML into a sparse-then-dense matrix of cell strings. */
function parseSheetXml(xml, shared) {
  const root = parseXml(xml);
  const rows = [];
  for (const row of findAllByTag(root, 'row')) {
    const cells = [];
    for (const cell of findAllByTag(row, 'c')) {
      const index = colIndex(attrOf(cell, 'r'));
      if (index < 0 || index > 200) continue;
      const type = attrOf(cell, 't');
      let value = '';
      if (type === 's') {
        const v = findAllByTag(cell, 'v')[0];
        const at = Number(textOf(v).trim());
        value = Number.isInteger(at) ? (shared[at] ?? '') : '';
      } else if (type === 'inlineStr') {
        value = textOf(cell);
      } else {
        const v = findAllByTag(cell, 'v')[0];
        value = v ? textOf(v) : '';
      }
      cells[index] = String(value ?? '').trim();
    }
    for (let i = 0; i < cells.length; i += 1) if (cells[i] === undefined) cells[i] = '';
    rows.push(cells);
  }
  const width = rows.reduce((max, row) => Math.max(max, row.length), 0);
  return rows.map((row) => Array.from({ length: width }, (_, i) => row[i] ?? ''));
}

/** Read the first worksheet of an in-memory .xlsx buffer. */
export function parseXlsx(buffer) {
  const files = unzipEntries(buffer);
  let shared = [];
  const sharedFile = files.get('xl/sharedStrings.xml');
  if (sharedFile) {
    const root = parseXml(sharedFile.toString('utf8'));
    shared = findAllByTag(root, 'si').map((si) => textOf(si));
  }
  const sheetNames = [...files.keys()]
    .filter((name) => /^xl\/worksheets\/sheet\d+\.xml$/i.test(name))
    .sort((a, b) => Number(a.match(/(\d+)\.xml$/)[1]) - Number(b.match(/(\d+)\.xml$/)[1]));
  if (sheetNames.length === 0) throw new Error('xlsx 里没有工作表');
  const workbookFile = files.get('xl/workbook.xml');
  const workbookRoot = workbookFile ? parseXml(workbookFile.toString('utf8')) : null;
  const sheetName = workbookRoot ? findAllByTag(workbookRoot, 'sheet')[0] : null;
  const rows = parseSheetXml(files.get(sheetNames[0]).toString('utf8'), shared);
  return {
    format: 'xlsx',
    sheet: attrOf(sheetName, 'name') || sheetNames[0],
    rows,
    headers: rows[0] ?? [],
    headerRow: 0,
  };
}

const OLE2_SIGNATURE = 'd0cf11e0a1b11ae1';
const END_OF_CHAIN = 0xFFFFFFFE;

/** Read a named stream out of an OLE2 Compound File Binary (Excel 97-2003 .xls). */
function readOle2Stream(buf, targetNames) {
  if (buf.length < 512 || buf.subarray(0, 8).toString('hex') !== OLE2_SIGNATURE) return null;
  const sectorSize = 1 << buf.readUInt16LE(30);
  const miniSize = 1 << buf.readUInt16LE(32);
  if (sectorSize !== 512 && sectorSize !== 4096) return null;
  const fatCount = buf.readUInt32LE(44);
  const firstDir = buf.readUInt32LE(48);
  const miniCutoff = buf.readUInt32LE(56);
  const firstMiniFat = buf.readUInt32LE(60);
  const firstDifat = buf.readUInt32LE(68);
  const difatCount = buf.readUInt32LE(72);
  const readSector = (sector) => {
    const start = (sector + 1) * sectorSize;
    return start >= 0 && start + sectorSize <= buf.length ? buf.subarray(start, start + sectorSize) : null;
  };
  const difat = [];
  for (let i = 0; i < 109 && difat.length < fatCount; i += 1) {
    const entry = buf.readUInt32LE(76 + i * 4);
    if (entry < END_OF_CHAIN) difat.push(entry);
  }
  const difatPerSector = sectorSize / 4 - 1;
  let difatSector = firstDifat;
  for (let n = 0; n < difatCount && difatSector < END_OF_CHAIN; n += 1) {
    const sec = readSector(difatSector);
    if (!sec) break;
    for (let i = 0; i < difatPerSector && difat.length < fatCount; i += 1) {
      const entry = sec.readUInt32LE(i * 4);
      if (entry < END_OF_CHAIN) difat.push(entry);
    }
    difatSector = sec.readUInt32LE(difatPerSector * 4);
  }
  const fat = [];
  for (const sector of difat) {
    const sec = readSector(sector);
    if (!sec) continue;
    for (let i = 0; i < sectorSize / 4; i += 1) fat.push(sec.readUInt32LE(i * 4));
  }
  const chain = (start, table, mini, size) => {
    const out = [];
    const seen = new Set();
    let sector = start;
    while (sector < END_OF_CHAIN && !seen.has(sector) && out.length < 100000) {
      seen.add(sector);
      const data = table === 'mini'
        ? (sector * size + size <= mini.buf.length ? mini.buf.subarray(sector * size, (sector + 1) * size) : null)
        : readSector(sector);
      if (!data) break;
      out.push(data);
      sector = table === 'mini' ? mini.fat[sector] : fat[sector];
      if (sector === undefined) break;
    }
    return Buffer.concat(out);
  };
  const dirBuf = chain(firstDir, 'fat', null, sectorSize);
  const entries = [];
  for (let pos = 0; pos + 128 <= dirBuf.length; pos += 128) {
    const entry = dirBuf.subarray(pos, pos + 128);
    const nameLen = entry.readUInt16LE(64);
    entries.push({
      name: nameLen >= 2 ? entry.subarray(0, nameLen - 2).toString('utf16le') : '',
      type: entry[66],
      left: entry.readUInt32LE(68),
      right: entry.readUInt32LE(70),
      child: entry.readUInt32LE(72),
      start: entry.readUInt32LE(116),
      size: Number(entry.readBigUInt64LE(120)),
    });
  }
  const root = entries[0];
  if (!root) return null;
  const miniStream = chain(root.start, 'fat', null, sectorSize).subarray(0, root.size);
  const miniFatBuf = chain(firstMiniFat, 'fat', null, sectorSize);
  const miniFat = [];
  for (let pos = 0; pos + 4 <= miniFatBuf.length; pos += 4) miniFat.push(miniFatBuf.readUInt32LE(pos));
  const mini = { buf: miniStream, fat: miniFat };
  const readEntry = (entry) =>
    chain(entry.start, entry.size < miniCutoff ? 'mini' : 'fat', mini, miniSize).subarray(0, entry.size);
  const wanted = new Set(targetNames.map((name) => name.toLowerCase()));
  // Excel often leaves Root Entry.child as NOSTREAM and stores all streams flat
  // in the directory sector chain, so scan entries directly (tree walk is optional).
  for (const entry of entries) {
    if (entry.type === 2 && wanted.has(entry.name.toLowerCase())) return readEntry(entry);
  }
  return null;
}

/** A reader spanning SST + CONTINUE record payloads. */
function makeChunkReader(chunks) {
  let ci = 0;
  let pos = 0;
  const ensure = () => {
    while (ci < chunks.length && pos >= chunks[ci].length) { ci += 1; pos = 0; }
  };
  return {
    get done() { ensure(); return ci >= chunks.length; },
    readByte() {
      ensure();
      return ci < chunks.length ? chunks[ci][pos++] : 0;
    },
    readUInt16() { return this.readByte() | (this.readByte() << 8); },
    readUInt32() { return (this.readUInt16() | (this.readUInt16() << 16)) >>> 0; },
    skip(count) { for (let i = 0; i < count && !this.done; i += 1) { ensure(); pos += 1; } },
    readChars(count, compressed, flagPerChunk = true) {
      let out = '';
      let left = count;
      let enc = compressed;
      let started = false;
      while (left > 0) {
        ensure();
        if (ci >= chunks.length) break;
        if (started && flagPerChunk) enc = (this.readByte() & 0x01) === 0; // bit0=fHighByte
        started = true;
        const chunk = chunks[ci];
        const width = enc ? 1 : 2;
        const take = Math.min(left, Math.floor((chunk.length - pos) / width));
        if (take <= 0) { ci += 1; pos = 0; continue; }
        out += chunk.subarray(pos, pos + take * width).toString(enc ? 'latin1' : 'utf16le');
        pos += take * width;
        left -= take;
      }
      return out;
    },
  };
}

function readBiffString(reader, { biff8 = true, len8 = false } = {}) {
  const cch = len8 ? reader.readByte() : reader.readUInt16();
  if (!biff8) return reader.readChars(cch, true, false);
  const flags = reader.readByte();
  const compressed = (flags & 0x01) === 0; // bit0=fHighByte: 1=UTF-16LE, 0=compressed
  const rich = Boolean(flags & 0x08);
  const phonetic = Boolean(flags & 0x04);
  const runs = rich ? reader.readUInt16() : 0;
  const ext = phonetic ? reader.readUInt32() : 0;
  const text = reader.readChars(cch, compressed);
  reader.skip(runs * 4 + ext);
  return text;
}

function decodeRk(rk) {
  const value = (rk & 0x01)
    ? (rk >> 2)
    : (() => {
      const bytes = Buffer.alloc(8);
      bytes.writeUInt32LE(0, 0);
      bytes.writeUInt32LE(rk & 0xFFFFFFFC, 4);
      return bytes.readDoubleLE(0);
    })();
  return (rk & 0x02) ? value / 100 : value;
}

function formatBiffNumber(value) {
  return String(Number(value.toFixed(10)));
}

/** Read the first worksheet of an OLE2/BIFF8 .xls buffer into a matrix of cell strings. */
export function parseXls(buffer) {
  const buf = Buffer.isBuffer(buffer) ? buffer : Buffer.from(buffer ?? '');
  const stream = readOle2Stream(buf, ['Workbook', 'Book']);
  if (!stream) throw new Error('xls 文件无法解析（未找到 OLE2 工作簿流）');
  const records = [];
  for (let pos = 0; pos + 4 <= stream.length;) {
    const id = stream.readUInt16LE(pos);
    let len = stream.readUInt16LE(pos + 2);
    const record = { id, offset: pos, data: stream.subarray(pos + 4, pos + 4 + len) };
    if (id === 0x00FC) {
      record.chunks = [record.data];
      while (pos + 4 + len + 4 <= stream.length && stream.readUInt16LE(pos + 4 + len) === 0x003C) {
        pos += 4 + len;
        len = stream.readUInt16LE(pos + 2);
        record.chunks.push(stream.subarray(pos + 4, pos + 4 + len));
      }
    }
    records.push(record);
    pos += 4 + len;
  }
  let biff8 = true;
  const sheets = [];
  const shared = [];
  for (const rec of records) {
    if (rec.id === 0x0809 && rec.data.length >= 4) {
      biff8 = rec.data.readUInt16LE(0) >= 0x0600; // BOF: vers at 0, dt at 2
    } else if (rec.id === 0x0085 && rec.data.length >= 8) {
      const offset = rec.data.readUInt32LE(0);
      const name = readBiffString(makeChunkReader([rec.data.subarray(6)]), { biff8, len8: biff8 });
      sheets.push({ offset, name });
    } else if (rec.id === 0x00FC && rec.chunks) {
      const reader = makeChunkReader(rec.chunks);
      reader.readUInt32(); // total strings
      const unique = reader.readUInt32();
      for (let i = 0; i < unique && !reader.done; i += 1) shared.push(readBiffString(reader, { biff8 }));
    } else if (rec.id === 0x000A) break; // end of workbook globals
  }
  const first = sheets[0];
  if (!first) throw new Error('xls 里没有工作表');
  const cells = [];
  const put = (row, col, value) => {
    if (row < 0 || row > 20000 || col < 0 || col > 200) return;
    if (!cells[row]) cells[row] = [];
    cells[row][col] = String(value ?? '').trim();
  };
  let formulaStringRow = -1;
  let formulaStringCol = -1;
  for (let i = 0; i < records.length; i += 1) {
    const rec = records[i];
    if (rec.offset < first.offset) continue;
    if (rec.id === 0x000A) break;
    const d = rec.data;
    try {
      if (d.length >= 6 && (rec.id === 0x00FD || rec.id === 0x0204 || rec.id === 0x0203 || rec.id === 0x027E || rec.id === 0x0201 || rec.id === 0x0205 || rec.id === 0x0006)) {
        const row = d.readUInt16LE(0);
        const col = d.readUInt16LE(2);
        if (rec.id === 0x00FD && d.length >= 10) put(row, col, shared[d.readUInt32LE(6)] ?? '');
        else if (rec.id === 0x0204) put(row, col, readBiffString(makeChunkReader([d.subarray(6)]), { biff8 }));
        else if (rec.id === 0x0203 && d.length >= 14) put(row, col, formatBiffNumber(d.readDoubleLE(6)));
        else if (rec.id === 0x027E && d.length >= 10) put(row, col, formatBiffNumber(decodeRk(d.readInt32LE(6))));
        else if (rec.id === 0x0006 && d.length >= 14) {
          const result = d.subarray(6, 14);
          if (result[6] === 0xFF && result[7] === 0xFF) {
            if (result[0] === 0) { formulaStringRow = row; formulaStringCol = col; }
            else if (result[0] === 1) put(row, col, result[2] ? 'TRUE' : 'FALSE');
            else put(row, col, '');
          } else put(row, col, formatBiffNumber(result.readDoubleLE(0)));
        } else if (rec.id === 0x0205 && d.length >= 9) put(row, col, d[7] ? '#ERROR' : (d[6] ? 'TRUE' : 'FALSE'));
      } else if (rec.id === 0x00BD && d.length >= 14) {
        const row = d.readUInt16LE(0);
        const colFirst = d.readUInt16LE(2);
        const count = Math.floor((d.length - 6) / 6);
        for (let k = 0; k < count; k += 1) put(row, colFirst + k, formatBiffNumber(decodeRk(d.readInt32LE(6 + k * 6))));
      } else if (rec.id === 0x0207 && formulaStringRow >= 0) {
        put(formulaStringRow, formulaStringCol, readBiffString(makeChunkReader([d]), { biff8 }));
        formulaStringRow = -1;
        formulaStringCol = -1;
      }
    } catch { /* skip a malformed cell record without losing the rest of the sheet */ }
  }
  const height = cells.length;
  const width = cells.reduce((max, row) => Math.max(max, row?.length ?? 0), 0);
  const rows = Array.from({ length: height }, (_, r) => Array.from({ length: width }, (_, c) => cells[r]?.[c] ?? ''));
  return { format: 'xls', sheet: first.name, rows, headers: rows[0] ?? [], headerRow: 0 };
}

/** Some school systems export ".xls" files that are really HTML tables. */
function parseHtmlTable(text) {
  const rows = [];
  for (const tr of String(text ?? '').match(/<tr\b[^>]*>[\s\S]*?<\/tr>/gi) ?? []) {
    const cells = [];
    for (const td of tr.match(/<t[dh]\b[^>]*>[\s\S]*?<\/t[dh]>/gi) ?? []) {
      const raw = td.replace(/<[^>]+>/g, '')
        .replace(/&nbsp;/gi, ' ').replace(/&amp;/gi, '&')
        .replace(/&lt;/gi, '<').replace(/&gt;/gi, '>');
      cells.push(raw.trim());
    }
    if (cells.length > 0) rows.push(cells);
  }
  return { format: 'xls', rows, headers: rows[0] ?? [], headerRow: 0 };
}

/** Parse one CSV/TSV record with quoted fields and escaped double quotes. */
function parseCsvLine(line, delimiter) {
  const out = [];
  let field = '';
  let quoted = false;
  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (quoted) {
      if (ch === '"') {
        if (line[i + 1] === '"') { field += '"'; i += 1; }
        else quoted = false;
      } else field += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === delimiter) { out.push(field.trim()); field = ''; }
    else field += ch;
  }
  out.push(field.trim());
  return out;
}

export function parseGradeCsv(text) {
  const clean = String(text ?? '').replace(/^\uFEFF/, '');
  const lines = clean.split(/\r\n|\n|\r/).filter((line) => line.trim() !== '');
  if (lines.length === 0) return { format: 'csv', rows: [], headers: [], headerRow: 0 };
  const sample = lines.slice(0, 5).join('\n');
  const delimiters = [',', '\t', ';'];
  let delimiter = ',';
  let best = -1;
  for (const candidate of delimiters) {
    const count = (sample.match(new RegExp(`\\${candidate}`, 'g')) || []).length;
    if (count > best) { best = count; delimiter = candidate; }
  }
  const rows = lines.map((line) => parseCsvLine(line, delimiter));
  return { format: 'csv', rows, headers: rows[0] ?? [], headerRow: 0 };
}

/** Detect the header row and parse either .xlsx or delimited text. */
export function parseGradeTable(buffer, { fileName = '' } = {}) {
  const buf = Buffer.isBuffer(buffer) ? buffer : Buffer.from(buffer ?? '');
  if (buf.length === 0) throw new Error('文件是空的');
  const isOle2 = buf.length >= 8 && buf.subarray(0, 8).toString('hex') === OLE2_SIGNATURE;
  const isZip = buf.length >= 4 && buf[0] === 0x50 && buf[1] === 0x4b && buf[2] === 0x03 && buf[3] === 0x04;
  const isHtml = !isOle2 && !isZip && /<table[\s>]/i.test(decodeGradeText(buf.subarray(0, Math.min(buf.length, 8192))));
  const parsed = isOle2 ? parseXls(buf)
    : isZip || /\.xlsx$/i.test(String(fileName)) ? parseXlsx(buf)
    : isHtml ? parseHtmlTable(decodeGradeText(buf))
    : /\.xls$/i.test(String(fileName)) ? parseXls(buf)
    : parseGradeCsv(decodeGradeText(buf));
  const rows = parsed.rows ?? [];
  // School grade sheets sometimes carry a title and metadata rows above the header.
  let headerRow = 0;
  for (let i = 0; i < Math.min(rows.length, 12); i += 1) {
    const row = rows[i] ?? [];
    const hits = row.filter((cell) => /学号|姓名|总分|成绩|得分|序号|班级/.test(String(cell))).length;
    if (hits >= 2) { headerRow = i; break; }
  }
  const headers = rows[headerRow] ?? [];
  const data = rows.slice(headerRow + 1).filter((row) => row.some((cell) => String(cell ?? '').trim() !== ''));
  return { ...parsed, headerRow, metaRows: rows.slice(0, headerRow), headers, rows: mergeDualColumns(headers, data) };
}

/**
 * School grade sheets often print two student blocks side by side (序号/学号/姓名/成绩/备注 ×2).
 * Fold the repeating right-hand block under the left-hand columns so one mapping sees all students.
 */
export function mergeDualColumns(headers, rows) {
  const labels = (headers ?? []).map((cell) => String(cell ?? '').trim());
  const anchor = labels.slice(0, 3).filter(Boolean);
  if (anchor.length < 2) return rows;
  let offset = -1;
  for (let i = 3; i < labels.length; i += 1) {
    if (anchor.every((label, k) => labels[i + k] === label)) { offset = i; break; }
  }
  if (offset < 0 || offset * 2 > labels.length) return rows;
  const width = offset;
  const out = [];
  for (const row of rows ?? []) {
    const left = Array.from({ length: width }, (_, i) => String(row?.[i] ?? '').trim());
    if (left.some(Boolean)) out.push(left);
    const right = Array.from({ length: Math.min(width, labels.length - offset) }, (_, i) => String(row?.[offset + i] ?? '').trim());
    if (right.some(Boolean)) out.push(right);
  }
  return out;
}

export function toNumber(value) {
  const text = String(value ?? '').trim().replace(/,/g, '').replace(/%$/, '');
  if (!text) return null;
  const num = Number(text);
  return Number.isFinite(num) ? num : null;
}

const HEADER_MATCH = {
  className: /班级|教学班|class/i,
  studentId: /学号|考号|学籍号|student\s*id/i,
  name: /姓名|学生姓名|name/i,
  total: /^(总分|总成绩|总得分|成绩|得分|分数|期末成绩|期末总分|total|score)$/i,
};

/** Infer column roles from a header row, with explicit overrides honoured. */
export function inferGradeMapping(headers, override = {}) {
  const find = (regex) => (headers ?? []).findIndex((cell) => regex.test(String(cell ?? '').trim()));
  const mapping = {
    className: find(HEADER_MATCH.className),
    studentId: find(HEADER_MATCH.studentId),
    name: find(HEADER_MATCH.name),
    total: find(HEADER_MATCH.total),
    questionCols: [],
  };
  for (const key of ['className', 'studentId', 'name', 'total']) {
    if (Number.isInteger(override[key])) mapping[key] = override[key];
  }
  if (Array.isArray(override.questionCols)) {
    mapping.questionCols = override.questionCols
      .filter((item) => Number.isInteger(item?.index) && item.index >= 0)
      .map((item) => ({ index: item.index, label: String(item.label ?? headers?.[item.index] ?? `第${item.index + 1}列`), max: toNumber(item.max) }));
    return mapping;
  }
  const used = new Set([mapping.className, mapping.studentId, mapping.name, mapping.total]);
  (headers ?? []).forEach((cell, index) => {
    if (used.has(index)) return;
    const label = String(cell ?? '').trim();
    if (/^\d{1,3}\s*[.、．)）]?$|第\s*\d{1,3}\s*题|题\s*\d{1,3}|Q\s*\d{1,3}/i.test(label)) {
      mapping.questionCols.push({ index, label, max: null });
    }
  });
  return mapping;
}

function mean(list) {
  if (list.length === 0) return 0;
  return list.reduce((sum, value) => sum + value, 0) / list.length;
}

function median(list) {
  if (list.length === 0) return 0;
  const sorted = [...list].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

function round(value, digits = 2) {
  const factor = 10 ** digits;
  return Math.round((Number(value) || 0) * factor) / factor;
}

/**
 * Compute class statistics and per-question difficulty / discrimination.
 * `knowledgeByQuestion` maps a question column index or its label to a knowledge tag.
 */
export function computeGradeStats(rows, mapping, { maxScore = 100, knowledgeByQuestion = {} } = {}) {
  const students = [];
  const totalMax = Number(maxScore) > 0 ? Number(maxScore) : 100;
  for (const row of rows ?? []) {
    const get = (index) => (Number.isInteger(index) && index >= 0 ? String(row?.[index] ?? '').trim() : '');
    const explicit = toNumber(get(mapping.total));
    const questionScores = (mapping.questionCols ?? []).map((col) => toNumber(get(col.index)));
    const sum = questionScores.every((value) => value !== null)
      ? questionScores.reduce((a, b) => a + b, 0)
      : null;
    const score = explicit !== null ? explicit : sum;
    if (score === null) continue;
    const name = get(mapping.name);
    const studentId = get(mapping.studentId);
    const className = get(mapping.className);
    if (!name && !studentId && !className) continue;
    students.push({
      name,
      studentId,
      className,
      score,
      questionScores,
    });
  }
  const scores = students.map((item) => item.score);
  const bands = [
    { label: '90-100（优秀）', low: 0.9, high: 1.01 },
    { label: '80-89（良好）', low: 0.8, high: 0.9 },
    { label: '70-79（中等）', low: 0.7, high: 0.8 },
    { label: '60-69（及格）', low: 0.6, high: 0.7 },
    { label: '59以下（不及格）', low: -1, high: 0.6 },
  ].map((band) => ({
    label: band.label,
    count: scores.filter((score) => score >= band.low * totalMax && score < band.high * totalMax).length,
  }));
  for (const band of bands) band.ratio = scores.length ? round(band.count / scores.length * 100, 1) : 0;

  const ranked = [...students].sort((a, b) => b.score - a.score);
  const groupSize = Math.max(1, Math.round(ranked.length * 0.27));
  const high = ranked.slice(0, groupSize);
  const low = ranked.slice(-groupSize);

  const questions = (mapping.questionCols ?? []).map((col, index) => {
    const values = students.map((item) => item.questionScores[index]).filter((value) => value !== null);
    const observedMax = values.length ? Math.max(...values) : 0;
    const qMax = col.max && col.max > 0 ? col.max : (observedMax > 0 ? observedMax : totalMax);
    const avg = mean(values);
    const highAvg = mean(high.map((item) => item.questionScores[index]).filter((value) => value !== null));
    const lowAvg = mean(low.map((item) => item.questionScores[index]).filter((value) => value !== null));
    return {
      label: col.label,
      max: qMax,
      count: values.length,
      avg: round(avg, 2),
      rate: qMax ? round(avg / qMax * 100, 1) : 0,
      difficulty: qMax ? round(avg / qMax, 3) : 0,
      discrimination: qMax ? round((highAvg - lowAvg) / qMax, 3) : 0,
      knowledge: knowledgeByQuestion[col.index] ?? knowledgeByQuestion[col.label] ?? '',
    };
  });

  const knowledge = new Map();
  for (const q of questions) {
    if (!q.knowledge) continue;
    const entry = knowledge.get(q.knowledge) ?? { name: q.knowledge, count: 0, rateSum: 0 };
    entry.count += 1;
    entry.rateSum += q.rate;
    knowledge.set(q.knowledge, entry);
  }
  const knowledgeStats = [...knowledge.values()].map((item) => ({
    name: item.name,
    questions: item.count,
    rate: round(item.rateSum / item.count, 1),
  })).sort((a, b) => a.rate - b.rate);

  return {
    count: students.length,
    maxScore: totalMax,
    avg: round(mean(scores), 2),
    median: round(median(scores), 2),
    highest: scores.length ? round(Math.max(...scores), 2) : 0,
    lowest: scores.length ? round(Math.min(...scores), 2) : 0,
    passRate: scores.length ? round(scores.filter((score) => score >= 0.6 * totalMax).length / scores.length * 100, 1) : 0,
    excellentRate: scores.length ? round(scores.filter((score) => score >= 0.85 * totalMax).length / scores.length * 100, 1) : 0,
    bands,
    questions,
    knowledge: knowledgeStats,
    students,
  };
}

/** Render an exam analysis report as standalone print-ready HTML. */
export function buildAnalysisHtml({ title = '试卷分析报告', courseName = '', className = '', stats, remarks = {} }) {
  const s = stats ?? {};
  const esc = (value) => escapeXml(value ?? '');
  const bands = (s.bands ?? []).map((band) => `<tr><td>${esc(band.label)}</td><td>${band.count}</td><td>${band.ratio}%</td></tr>`).join('');
  let section = 1;
  const heading = (text) => `<h2>${['一', '二', '三', '四', '五'][section - 1]}、${text}</h2>`;
  const overview = `${heading('成绩概况与分数段')}
<div class="summary">
<span>平均分：${s.avg ?? 0}</span><span>中位数：${s.median ?? 0}</span>
<span>最高分：${s.highest ?? 0}</span><span>最低分：${s.lowest ?? 0}</span>
<span>及格率：${s.passRate ?? 0}%</span><span>优秀率：${s.excellentRate ?? 0}%</span>
</div>
<table class="data"><thead><tr><th>分数段</th><th>人数</th><th>比例</th></tr></thead><tbody>${bands}</tbody></table>`;
  section += 1;
  const questions = (s.questions ?? []).length
    ? `${heading('逐题分析')}<table class="data"><thead><tr><th>题目</th><th>知识点</th><th>满分</th><th>平均分</th><th>得分率</th><th>难度</th><th>区分度</th></tr></thead><tbody>${(s.questions ?? []).map((q) =>
      `<tr><td>${esc(q.label)}</td><td>${esc(q.knowledge)}</td><td>${q.max}</td><td>${q.avg}</td><td>${q.rate}%</td><td>${q.difficulty}</td><td>${q.discrimination}</td></tr>`
    ).join('')}</tbody></table>`
    : '';
  if (questions) section += 1;
  const knowledge = (s.knowledge ?? []).length
    ? `${heading('知识点掌握情况')}<table class="data"><thead><tr><th>知识点</th><th>相关题数</th><th>平均得分率</th></tr></thead><tbody>${(s.knowledge ?? []).map((item) =>
      `<tr><td>${esc(item.name)}</td><td>${item.questions}</td><td>${item.rate}%</td></tr>`
    ).join('')}</tbody></table>`
    : '';
  if (knowledge) section += 1;
  const suggestion = remarks.suggestion || (s.knowledge?.length
    ? `薄弱知识点集中在「${esc(s.knowledge[0].name)}」（平均得分率 ${s.knowledge[0].rate}%），建议下轮教学加强讲解与练习。`
    : '结合分数段与逐题得分率，针对失分较多的题型安排讲评与强化训练。');
  return `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><title>${esc(title)}</title>
<style>${SCHOOL_REPORT_CSS}</style></head><body>
<h1>${esc(title)}</h1>
${reportMetaTable([
    ['课程名称', courseName || '—', '班级', className || '—'],
    ['考试人数', `${s.count ?? 0} 人`, '满分', `${s.maxScore ?? 100}`],
  ])}
${overview}
${questions}
${knowledge}
${heading('评价与改进措施')}
<p>${esc(remarks.evaluation || `整体平均 ${s.avg ?? 0} 分，及格率 ${s.passRate ?? 0}%，优秀率 ${s.excellentRate ?? 0}%。`)}</p>
<p>${suggestion}</p>
</body></html>`;
}

/** Render a course-summary draft from one or more gradebook statistics. */
export function buildCourseSummaryHtml({ title = '课程教学总结', courseName = '', items = [] }) {
  const esc = (value) => escapeXml(value ?? '');
  const rows = items.map((item) => `<tr><td>${esc(item.title ?? '')}</td><td>${esc(item.className ?? '')}</td><td>${item.stats?.count ?? 0}</td><td>${item.stats?.avg ?? 0}</td><td>${item.stats?.passRate ?? 0}%</td><td>${item.stats?.excellentRate ?? 0}%</td></tr>`).join('');
  const weakest = items.flatMap((item) => (item.stats?.knowledge ?? []).map((k) => ({ ...k, title: item.title ?? '' })))
    .sort((a, b) => a.rate - b.rate).slice(0, 5);
  const weakList = weakest.length
    ? `<ul>${weakest.map((item) => `<li>${esc(item.title)}：${esc(item.name)}（得分率 ${item.rate}%）</li>`).join('')}</ul>`
    : '<p>暂无逐题与知识点数据，可导入含逐题得分的成绩表获得更细的分析。</p>';
  return `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><title>${esc(title)}</title>
<style>${SCHOOL_REPORT_CSS}</style></head><body>
<h1>${esc(title)}</h1>
${reportMetaTable([['课程名称', courseName || '—', '考核记录', `${items.length} 条`]])}
<h2>一、各次考核成绩汇总</h2>
<table class="data"><thead><tr><th>考核名称</th><th>班级</th><th>人数</th><th>平均分</th><th>及格率</th><th>优秀率</th></tr></thead><tbody>${rows || '<tr><td colspan="6">暂无成绩记录</td></tr>'}</tbody></table>
<h2>二、薄弱知识点</h2>${weakList}
<h2>三、下轮教学改进要点</h2>
<p>1、针对上述得分率较低的知识点安排专题讲评与针对性练习；</p>
<p>2、结合平时实践与案例训练，强化知识点的实际应用能力；</p>
<p>3、持续跟踪各班级成绩分布，及时调整教学节奏与作业难度。</p>
</body></html>`;
}

/**
 * School form 3: 「课程教学总结」（对应课程教学总结模板.docx）.
 * Sections: 1 课程标准执行情况说明 / 二 课程教学效果 / 三 反思与改进措施.
 */
export function buildTeachingSummaryHtml({
  title = '课程教学总结', courseName = '', term = '', teacher = '', examTitle = '',
  items = [], combined, remarks = {},
} = {}) {
  const esc = (value) => escapeXml(value ?? '');
  const total = combined ?? combineGradeStats(items);
  const classes = [...new Set(items.map((item) => item.className).filter(Boolean))].join('、');
  const weak = (total.knowledge ?? []).slice(0, 3);
  const weakText = weak.length
    ? weak.map((k) => `「${k.name}」（得分率 ${k.rate}%）`).join('、')
    : '逐题得分数据暂缺，需结合试卷实际作答情况补充';
  const lowClasses = items.filter((item) => (item.stats?.passRate ?? 0) < 70).map((item) => item.className || '未填班级');
  const sections = remarks.summarySections ?? {};
  const standard = sections.standard || `本学期《${courseName || '____'}》课程共计____课时，其中理论教学____课时、实践教学____课时，严格按照课程标准执行教学进度。本次统计覆盖${classes || '____'}共 ${total.count} 人，平均分 ${total.avg} 分，及格率 ${total.passRate}%，优秀率 ${total.excellentRate}%，整体教学进度与既定计划基本吻合。`;
  const content = sections.content || [
    `1. 教学内容安排方面：课程体系由浅入深，学生对基础内容的接受度较好；${weak.length ? `从成绩看，${weakText}为相对薄弱点，需在后续教学中加强讲解与练习。` : '请结合课堂反馈补充教学内容安排效果。'}`,
    '2. 教学方法与手段方面：采用案例驱动、课堂演示与分层练习等方式组织教学，建议结合在线平台跟踪课后练习完成质量，缩小学生自主练习深度的差距。',
    `3. 理论与实践课时安排方面：理论与实践课时配比____:____，建议结合本课程实践性要求及${lowClasses.length ? `及格率偏低班级（${lowClasses.join('、')}）的` : ''}成绩分布，适度增加综合实训环节。`,
    `4. 选用教材方面：所选教材基本满足教学需求，针对${weakText}建议补充生活化案例与简化示例，降低理解门槛。`,
    '总体来看，学生对基础与核心概念的掌握达到预期，但在高阶应用与复杂场景编码方面仍有较大提升空间。',
  ].join('\n');
  const measures = sections.measures || [
    `1. 加强前期基础夯实：针对${lowClasses.length ? `及格率偏低的${lowClasses.join('、')}及` : ''}基础薄弱学生，增设阶段性小测与作业面批，确保进入进阶内容前具备扎实基础。`,
    `2. 优化进阶内容过渡设计：对${weakText}设计阶梯式教学路径，从简单示例逐步过渡到综合应用，并课前提供预习微视频。`,
    '3. 增加实践实训比重：将部分理论讲授前置为线上自学任务，腾出课堂时间用于现场实战与小组协作项目。',
    '4. 引入项目化教学：尝试以贯穿课程的综合项目为主线，让各阶段知识点在真实情境中落地，提升综合应用能力。',
    '5. 强化课后练习与答疑机制：增设固定时间线上答疑与作业反馈，及时发现并弥补薄弱环节。',
  ].join('\n');
  const para = (text) => String(text ?? '').split(/\r?\n+/).map((line) => line.trim()).filter(Boolean)
    .map((line) => `<p>${esc(line)}</p>`).join('');
  return `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><title>${esc(title)}</title><style>${SCHOOL_REPORT_CSS}</style></head><body>
<h1>${esc(title)}</h1>
${reportMetaTable([
    ['学期', term || '____学年第__学期', '课程名称', courseName || '—'],
    ['考核名称', examTitle || '—', '教师姓名', teacher || '____'],
    ['专业/班级', classes || '____', '统计人数', `${total.count} 人`],
  ])}
<h2>1. 课程标准执行情况说明</h2>${para(standard)}
<h2>二. 课程教学效果（从教学内容的安排、采用的教学方法手段、课程理论与实践课时安排、所选用教材）总结</h2>${para(content)}
<h2>三. 反思与改进措施</h2>${para(measures)}
<p>通过以上改进措施，力争在下一学期进一步提升教学质量，使学生在《${esc(courseName || '____')}》课程中既打下扎实的理论基础，又具备较强的实践应用能力，为后续专业课程和就业实践奠定良好根基。</p>
</body></html>`;
}

/** Guess the class name from school sheet metadata (e.g. 教学班级：计科2601) or the file name. */
export function detectClassName(parsed, fileName = '') {
  const rows = [...(parsed?.metaRows ?? []), ...(parsed?.rows ?? [])].slice(0, 12);
  for (const row of rows) {
    for (let i = 0; i < (row?.length ?? 0); i += 1) {
      const cell = String(row[i] ?? '').trim();
      const inline = cell.match(/(?:教学班级|班级名称|班级)\s*[:：]\s*([^\s,，;；]+)/);
      if (inline) return inline[1];
      if (/^(教学班级|班级名称|班级)$/.test(cell)) {
        const next = String(row[i + 1] ?? '').trim();
        if (next) return next;
      }
    }
  }
  const baseName = String(fileName ?? '').replace(/\.[^.]+$/, '');
  const withSuffix = baseName.match(/([\u4e00-\u9fa5]{2,8}\d{2,4}(?:-\d{1,2})?班)/)
    || baseName.match(/([\u4e00-\u9fa5A-Za-z0-9]{2,12}班)/);
  if (withSuffix) return withSuffix[1];
  const numbered = baseName.match(/([\u4e00-\u9fa5]{2,8}\d{3,4}(?:-\d{1,2})?)(?![章周次题年])/);
  return numbered ? numbered[1] : '';
}

/** Combine several class statistics of the same exam into one weighted total. */
export function combineGradeStats(items = []) {
  const list = (items ?? []).filter((item) => item?.stats);
  const total = list.reduce((sum, item) => sum + (item.stats.count ?? 0), 0);
  if (total === 0) {
    return { count: 0, maxScore: 100, avg: 0, median: 0, highest: 0, lowest: 0, passRate: 0, excellentRate: 0, bands: [], questions: [], knowledge: [] };
  }
  const weighted = (key) => round(list.reduce((sum, item) => sum + (item.stats[key] ?? 0) * (item.stats.count ?? 0), 0) / total, 2);
  const bandMap = new Map();
  const questionMap = new Map();
  const knowledgeMap = new Map();
  for (const item of list) {
    const s = item.stats;
    for (const band of s.bands ?? []) {
      const entry = bandMap.get(band.label) ?? { label: band.label, count: 0 };
      entry.count += band.count ?? 0;
      bandMap.set(band.label, entry);
    }
    for (const q of s.questions ?? []) {
      const entry = questionMap.get(q.label) ?? {
        label: q.label, knowledge: q.knowledge, max: q.max, count: 0, avgSum: 0, rateSum: 0, diffSum: 0, discSum: 0,
      };
      entry.count += q.count ?? 0;
      entry.avgSum += (q.avg ?? 0) * (q.count ?? 0);
      entry.rateSum += (q.rate ?? 0) * (q.count ?? 0);
      entry.diffSum += (q.difficulty ?? 0) * (q.count ?? 0);
      entry.discSum += (q.discrimination ?? 0) * (q.count ?? 0);
      questionMap.set(q.label, entry);
    }
    for (const k of s.knowledge ?? []) {
      const entry = knowledgeMap.get(k.name) ?? { name: k.name, questions: 0, rateSum: 0 };
      entry.questions += k.questions ?? 0;
      entry.rateSum += (k.rate ?? 0) * (k.questions ?? 0);
      knowledgeMap.set(k.name, entry);
    }
  }
  const qTotal = [...questionMap.values()].reduce((sum, q) => sum + q.count, 0) || 1;
  const kTotal = [...knowledgeMap.values()].reduce((sum, k) => sum + k.questions, 0) || 1;
  return {
    count: total,
    maxScore: Math.max(...list.map((item) => item.stats.maxScore ?? 100)),
    avg: weighted('avg'),
    median: weighted('median'),
    highest: Math.max(...list.map((item) => item.stats.highest ?? 0)),
    lowest: Math.min(...list.map((item) => item.stats.lowest ?? 0)),
    passRate: round(list.reduce((sum, item) => sum + (item.stats.passRate ?? 0) / 100 * (item.stats.count ?? 0), 0) / total * 100, 1),
    excellentRate: round(list.reduce((sum, item) => sum + (item.stats.excellentRate ?? 0) / 100 * (item.stats.count ?? 0), 0) / total * 100, 1),
    bands: [...bandMap.values()].map((band) => ({ ...band, ratio: round(band.count / total * 100, 1) })),
    questions: [...questionMap.values()].map((q) => ({
      label: q.label, knowledge: q.knowledge, max: q.max, count: q.count,
      avg: round(q.avgSum / q.count, 2), rate: round(q.rateSum / q.count, 1),
      difficulty: round(q.diffSum / q.count, 3), discrimination: round(q.discSum / q.count, 3),
    })),
    knowledge: [...knowledgeMap.values()].map((k) => ({
      name: k.name, questions: k.questions, rate: round(k.rateSum / k.questions, 1),
    })).sort((a, b) => a.rate - b.rate),
    qTotal,
    kTotal,
  };
}

/** Label/value card shared by all school forms. One pair per row so wrapped values never misalign. */
export function reportMetaTable(rows) {
  const pairs = [];
  for (const cells of rows) {
    for (let i = 0; i < cells.length; i += 2) pairs.push([cells[i], cells[i + 1] ?? '']);
  }
  return `<table class="meta-card"><tbody>${pairs.map(([label, value]) =>
    `<tr><th>${escapeXml(label ?? '')}</th><td>${escapeXml(value ?? '')}</td></tr>`
  ).join('')}</tbody></table>`;
}

/** Prefer the term embedded in the exam/grade title over the course's term field. */
export function inferReportTerm({ term = '', examTitle = '', titles = [] } = {}) {
  const parse = (text) => {
    const source = String(text ?? '');
    const span = source.match(/(\d{4})\s*[-—~]\s*(\d{4})(?:\s*[-—_/]\s*([12])\b|\s*第\s*([12一二])\s*学期)?/);
    if (!span) return '';
    const half = span[3] || span[4] || '';
    const label = half === '1' || half === '一' ? '第一学期' : half === '2' || half === '二' ? '第二学期' : '';
    return label ? `${span[1]}-${span[2]} ${label}` : '';
  };
  for (const candidate of [examTitle, ...titles]) {
    const found = parse(candidate);
    if (found) return found;
  }
  return term;
}

export const SCHOOL_REPORT_CSS = `
@page { size: A4; margin: 15mm 14mm 16mm; }
* { box-sizing: border-box; }
body { font-family: "Songti SC", "SimSun", "Noto Serif CJK SC", serif; font-size: 10.5pt; line-height: 1.75; color: #1f2937; max-width: 820px; margin: 0 auto; padding: 14px 18px 26px; background: #fff; }
h1 { font-family: "Heiti SC", "SimHei", "Microsoft YaHei", sans-serif; text-align: center; font-size: 17pt; font-weight: 700; letter-spacing: 1px; color: #1e3a5f; margin: 0 0 4px; padding: 0 0 10px; border-bottom: 2px solid #9dbbd9; }
h2 { font-family: "Heiti SC", "SimHei", "Microsoft YaHei", sans-serif; font-size: 11.5pt; font-weight: 700; color: #1e3a5f; margin: 16px 0 8px; padding: 5px 10px; background: #eaf1f8; border-left: 4px solid #7fa8cf; border-radius: 0 4px 4px 0; }
h3 { font-family: "Heiti SC", "SimHei", "Microsoft YaHei", sans-serif; font-size: 10.5pt; font-weight: 700; color: #334155; margin: 10px 0 4px; }
p { margin: 5px 0; text-indent: 2em; }
.subtitle { text-align: center; font-size: 9.5pt; color: #64748b; text-indent: 0; margin: 0 0 10px; }
.meta-card { width: 100%; border-collapse: collapse; margin: 12px 0 14px; font-size: 9.5pt; border: 1px solid #d7e0ea; background: #f8fafc; }
.meta-card th, .meta-card td { border: 1px solid #d7e0ea; padding: 6px 8px; text-align: left; text-indent: 0; vertical-align: middle; }
.meta-card th { background: #eaf1f8; color: #1e3a5f; font-weight: 700; white-space: nowrap; width: 20%; }
.meta-card td { color: #1f2937; }
table.data { width: 100%; border-collapse: collapse; margin: 8px 0 12px; font-size: 9.5pt; }
table.data thead th { background: #eaf1f8; color: #1e3a5f; font-weight: 700; padding: 6px 5px; text-align: center; border: 1px solid #94a3b8; }
table.data tbody td { border: 1px solid #cbd5e1; padding: 5px 5px; text-align: center; }
table.data tbody tr:nth-child(even) { background: #f8fafc; }
table.data tbody tr.total th, table.data tbody tr.total td { background: #eaf1f8; color: #1e3a5f; font-weight: 700; }
table.data td.left, table.data th.left { text-align: left; }
.checks { list-style: none; padding: 4px 10px; margin: 6px 0 10px; background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 4px; font-size: 9.8pt; }
.checks li { margin: 5px 0; }
.conclusion { margin: 8px 0; padding: 7px 12px; background: #f8fafc; border-left: 3px solid #94a3b8; border-radius: 0 4px 4px 0; }
.conclusion p { margin: 3px 0; }
.summary { display: flex; flex-wrap: wrap; gap: 8px 18px; margin: 8px 0 12px; padding: 8px 12px; background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 4px; font-size: 9.8pt; }
.summary span { white-space: nowrap; }
.blank { min-height: 52px; border-bottom: 1px dashed #94a3b8; margin: 10px 0 18px; }
.sign { display: flex; justify-content: space-between; gap: 24px; margin-top: 22px; padding-top: 10px; border-top: 1px solid #e2e8f0; font-size: 10pt; text-indent: 0; }
.note { margin-top: 14px; padding: 8px 10px; font-size: 9pt; color: #475569; line-height: 1.6; background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 4px; text-indent: 0; }
@media print { body { padding: 0; } h2 { break-after: avoid; } table, .conclusion { break-inside: avoid; } }
`;

/**
 * School form 1: 「课程考核试卷分析表」（对应课程考核试卷分析表模板）
 * All numbers come from the selected classes' grade sheets of one exam.
 */
export function buildExamAnalysisHtml({ title = '课程考核试卷分析表', courseName = '', term = '', teacher = '', examTitle = '', items = [], combined, remarks = {} }) {
  const esc = (value) => escapeXml(value ?? '');
  const total = combined ?? combineGradeStats(items);
  const classes = items.map((item) => item.className || '未填班级').join('、');
  const bandLabels = ['不及格', '60-69', '70-79', '80-89', '90分以上'];
  const bandOf = (stats, label) => {
    const map = {
      '不及格': '59以下（不及格）', '60-69': '60-69（及格）', '70-79': '70-79（中等）',
      '80-89': '80-89（良好）', '90分以上': '90-100（优秀）',
    };
    return (stats?.bands ?? []).find((band) => band.label === map[label])?.count ?? 0;
  };
  const rows = items.map((item) => {
    const s = item.stats ?? {};
    return `<tr><td>${esc(item.className || '未填班级')}</td><td>${s.count ?? 0}</td><td>${s.highest ?? 0}</td><td>${s.lowest ?? 0}</td><td>${s.avg ?? 0}</td>${bandLabels.map((label) => `<td>${bandOf(s, label)}</td>`).join('')}</tr>`;
  }).join('');
  const totalRow = `<tr class="total"><th>合计</th><th>${total.count}</th><th>${total.highest}</th><th>${total.lowest}</th><th>${total.avg}</th>${bandLabels.map((label) => `<th>${bandOf(total, label)}</th>`).join('')}</tr>`;
  const percentRow = `<tr class="total"><td>合计百分比</td><td colspan="4">及格率 ${total.passRate}%　优秀率 ${total.excellentRate}%</td>${bandLabels.map((label) => `<td>${round(bandOf(total, label) / (total.count || 1) * 100, 1)}%</td>`).join('')}</tr>`;
  const weak = total.knowledge?.[0];
  const analysis = remarks.analysis || (weak
    ? `本次${esc(examTitle || '考核')}共 ${total.count} 人参加，平均 ${total.avg} 分，及格率 ${total.passRate}%，优秀率 ${total.excellentRate}%。从逐题得分看，薄弱知识点集中在「${esc(weak.name)}」（平均得分率 ${weak.rate}%），需在后续教学中加强讲解与练习。`
    : `本次${esc(examTitle || '考核')}共 ${total.count} 人参加，平均 ${total.avg} 分，及格率 ${total.passRate}%，优秀率 ${total.excellentRate}%。请结合各班分数段分布与试卷实际作答情况补充分析。`);
  const suggestion = remarks.suggestion || (weak
    ? `1、针对「${esc(weak.name)}」等薄弱知识点安排专题讲评与针对性练习；\n2、结合实际案例强化知识应用，持续跟踪各班成绩变化。`
    : '1、针对失分较多的题型安排讲评与强化训练；\n2、结合平时实践与案例训练，强化知识点的实际应用能力。');
  return `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><title>${esc(title)}</title><style>${SCHOOL_REPORT_CSS}</style></head><body>
<h1>课程考核试卷分析表</h1>
${reportMetaTable([
    ['学期', term || '____学年第__学期', '课程名称', courseName || '—'],
    ['考核名称', examTitle || '—', '任课教师', teacher || '____'],
    ['教学班级', classes, '成绩比例', '平时成绩:___% / 期末成绩:___%'],
    ['考试方式', '( )笔试　( )非笔试', '考试人数', `${total.count} 人`],
  ])}
<h2>一、考试成绩统计</h2>
<table class="data"><thead><tr><th>班级</th><th>人数</th><th>最高分</th><th>最低分</th><th>平均分</th>${bandLabels.map((label) => `<th>${label}</th>`).join('')}</tr></thead>
<tbody>${rows}${totalRow}${percentRow}</tbody></table>
<h2>二、命题分析</h2>
<ul class="checks">
<li>1. 试题与教学大纲的要求　( )符合　( )基本符合　( )不符合</li>
<li>2. 试题总量与教学大纲的要求　( )偏多　( )适中　( )偏少</li>
<li>3. 考题难易度与教学大纲的要求　( )偏难　( )适中　( )偏易</li>
<li>4. 考题覆盖面与教学大纲的要求　( )覆盖大纲要求的80%以上　( )覆盖60%~80%　( )覆盖60%以下</li>
<li>5. 题型结构是否合理　( )合理　( )较合理　( )不合理</li>
</ul>
<h2>三、试卷情况分析</h2>
<p>${esc(analysis).replace(/\n/g, '<br>')}</p>
<div class="blank"></div>
<h2>四、改进措施</h2>
<p>${esc(suggestion).replace(/\n/g, '<br>')}</p>
<div class="blank"></div>
<div class="sign"><span>任课教师签名：____________　日期：____年__月__日</span><span>　　教研室主任签名：____________　日期：____年__月__日</span></div>
<p class="note">注：1. 试题量中的“适中”是指中等水平的学生在90分钟左右答完试卷；2. 考题难易度中的“适中”是指卷面平均成绩在75左右；3. 题型结构是否合理中的“较合理”是指题型中主、客观题和综合分析应用类题型基本符合本课程的教学要求。<br>本表一式三份，一份用于教务处存档，另一份学院存档，第三份随试卷存档。</p>
</body></html>`;
}

/**
 * School form 2: 「课程综合测试试卷分析报告」
 * One row per class, plus a combined row, with 85~100 segment count / excellence / pass rates.
 */
/** The five numbered conclusion items of 《课程综合测试试卷分析报告模板.docx》. */
export const COMPREHENSIVE_CONCLUSION_KEYS = [
  { key: 'difficulty', label: '1、整体难度评价' },
  { key: 'coverage', label: '2、题型安排与覆盖面评价' },
  { key: 'quantity', label: '3、题目数量与作答时间评价' },
  { key: 'mastery', label: '4、学生掌握情况与薄弱知识点' },
  { key: 'measures', label: '5、改进措施' },
];

export function highScoreCount(stats) {
  const students = stats?.students ?? [];
  if (students.length) return students.filter((s) => s.score >= 85 / 100 * (stats.maxScore ?? 100)).length;
  return Math.round((stats?.excellentRate ?? 0) / 100 * (stats?.count ?? 0));
}

/** Deterministic, data-driven conclusion from the imported grade sheets (offline fallback). */
export function buildComprehensiveConclusion({ courseName = '', examTitle = '', items = [], combined } = {}) {
  const total = combined ?? combineGradeStats(items);
  const highTotal = items.reduce((sum, item) => sum + highScoreCount(item.stats), 0);
  const ratio = total.avg / (total.maxScore || 100);
  const difficultyWord = ratio >= 0.85 ? '偏易' : ratio >= 0.7 ? '适中' : '偏难';
  const weakList = (total.knowledge ?? []).slice(0, 3);
  const failClasses = items.filter((item) => (item.stats?.passRate ?? 0) < 70).map((item) => item.className || '未填班级');
  const qCount = total.questions?.length ?? 0;
  const hasQuestions = qCount > 0;
  const failedCount = Math.round((100 - total.passRate) / 100 * total.count);
  const avgRate = round(ratio * 100, 1);
  return {
    difficulty: `共 ${total.count} 人参加${examTitle || '本次综合测试'}，平均分 ${total.avg} / ${total.maxScore}（得分率 ${avgRate}%），及格率 ${total.passRate}%，优秀率 ${total.excellentRate}%，85 分及以上 ${highTotal} 人。从卷面成绩分布看，整体难度${difficultyWord}。`,
    coverage: hasQuestions
      ? `成绩表含 ${qCount} 道逐题得分记录，覆盖 ${(total.knowledge ?? []).length} 个知识点，题目平均得分率 ${round(total.questions.reduce((sum, q) => sum + (q.rate ?? 0), 0) / qCount, 1)}%。题型结构与知识点覆盖面请结合试卷实际复核。`
      : '成绩表未包含逐题得分与知识点列，无法仅凭成绩判断题型结构与知识点覆盖面，请结合试卷实际补充说明。',
    quantity: hasQuestions
      ? `共 ${qCount} 题，建议结合 90 分钟作答时长核对题量与作答时间是否匹配；得分率偏低的题目可在讲评中重点分析。`
      : '成绩表未包含题量与作答时长信息，请结合试卷实际补充题目数量与作答时间评价。',
    mastery: weakList.length
      ? `学生整体掌握情况${total.passRate >= 80 ? '良好' : '有待提升'}；薄弱知识点依次为${weakList.map((k) => `「${k.name}」（得分率 ${k.rate}%）`).join('、')}。${failClasses.length ? `及格率偏低的班级：${failClasses.join('、')}。` : ''}`
      : `85 分及以上 ${highTotal} 人（优秀率 ${total.excellentRate}%），不及格 ${failedCount} 人；成绩表未含逐题与知识点列，具体薄弱知识点需结合试卷讲评记录补充。`,
    measures: weakList.length
      ? `1、针对${weakList.slice(0, 2).map((k) => `「${k.name}」`).join('、')}安排专题讲评与分层练习；\n2、${failClasses.length ? `对${failClasses.join('、')}加强过程性辅导与错题跟踪；\n` : ''}3、结合课程案例强化综合应用能力，并在下次测试后复测薄弱知识点得分率。`
      : `1、对不及格学生开展针对性辅导与错题订正；\n2、结合课程案例强化综合应用能力，下次测试后复测效果。`,
  };
}

/** Compact, PII-free data brief + prompt for the DSH-configured model. */
export function buildComprehensivePrompt({ courseName = '', term = '', teacher = '', examTitle = '', items = [], combined } = {}) {
  const total = combined ?? combineGradeStats(items);
  const brief = {
    课程名称: courseName || '—',
    学期: term || '—',
    教师姓名: teacher || '—',
    考核名称: examTitle || '—',
    合计: {
      人数: total.count,
      满分: total.maxScore,
      平均分: total.avg,
      及格率: `${total.passRate}%`,
      优秀率: `${total.excellentRate}%`,
      分数段: (total.bands ?? []).map((b) => ({ 分段: b.label, 人数: b.count, 比例: `${b.ratio}%` })),
    },
    各班: items.map((item) => ({
      班级: item.className || '未填班级',
      人数: item.stats?.count ?? 0,
      平均分: item.stats?.avg ?? 0,
      及格率: `${item.stats?.passRate ?? 0}%`,
      优秀率: `${item.stats?.excellentRate ?? 0}%`,
      最高分: item.stats?.highest ?? 0,
      最低分: item.stats?.lowest ?? 0,
    })),
    逐题: (total.questions ?? []).slice(0, 40).map((q) => ({
      题目: q.label, 知识点: q.knowledge || '—', 满分: q.max,
      得分率: `${q.rate}%`, 难度: q.difficulty, 区分度: q.discrimination,
    })),
    知识点: (total.knowledge ?? []).slice(0, 20).map((k) => ({ 知识点: k.name, 题数: k.questions, 得分率: `${k.rate}%` })),
  };
  return [
    '你是任课教师，请依据以下已导入的真实学生成绩统计，严格按学校《课程综合测试试卷分析报告》模板撰写「综合测试试题评价」的 5 项结论。',
    '要求：客观、具体、有数据支撑，不编造成绩数据里没有的题型、题量、作答时长或知识点；若缺少逐题或知识点数据，明确写“成绩表未包含…，需结合试卷补充”。',
    '每项 50~140 字，改进措施须对应薄弱知识点或及格率偏低班级。',
    '只输出一个 JSON 对象，不要 Markdown 代码块，不要解释，键固定为 difficulty、coverage、quantity、mastery、measures，分别对应：',
    ...COMPREHENSIVE_CONCLUSION_KEYS.map((item) => `${item.key}: ${item.label}`),
    `成绩数据：\n${JSON.stringify(brief, null, 2)}`,
  ].join('\n');
}

export function buildComprehensiveTestHtml({ title = '课程综合测试试卷分析报告', courseName = '', term = '', teacher = '', examTitle = '', items = [], combined, remarks = {} }) {
  const esc = (value) => escapeXml(value ?? '');
  const total = combined ?? combineGradeStats(items);
  const rows = items.map((item) => {
    const s = item.stats ?? {};
    return `<tr><td>${esc(item.className || '未填班级')}</td><td>${highScoreCount(s)}</td><td>${s.excellentRate ?? 0}%</td><td>${s.passRate ?? 0}%</td><td>${s.count ?? 0}</td></tr>`;
  }).join('');
  const totalRow = `<tr class="total"><th>合计</th><th>${items.reduce((sum, item) => sum + highScoreCount(item.stats), 0)}</th><th>${total.excellentRate}%</th><th>${total.passRate}%</th><th>${total.count}</th></tr>`;
  const args = { courseName, examTitle, items, combined: total };
  const fallback = buildComprehensiveConclusion(args);
  const passed = remarks.conclusion && typeof remarks.conclusion === 'object' ? remarks.conclusion : {};
  const conclusion = {
    difficulty: passed.difficulty || remarks.evaluation || fallback.difficulty,
    coverage: passed.coverage || fallback.coverage,
    quantity: passed.quantity || fallback.quantity,
    mastery: passed.mastery || fallback.mastery,
    measures: passed.measures || remarks.suggestion || fallback.measures,
  };
  const evaluationHtml = COMPREHENSIVE_CONCLUSION_KEYS.map((item) =>
    `<div class="conclusion"><p>${esc(item.label)}：${esc(conclusion[item.key] ?? '').replace(/\n/g, '<br>')}</p></div>`
  ).join('\n');
  return `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><title>${esc(title)}</title><style>${SCHOOL_REPORT_CSS}</style></head><body>
<h1>课程综合测试试卷分析报告</h1>
${reportMetaTable([
    ['学期', term || '____学年第__学期', '课程名称', courseName || '____'],
    ['考核名称', examTitle || '—', '教师姓名', teacher || '________'],
  ])}
<table class="data"><thead><tr><th>班级名称</th><th>成绩分段人数<br>85~100分（含85分）</th><th>优秀率</th><th>及格率</th><th>考试人数</th></tr></thead>
<tbody>${rows}${totalRow}</tbody></table>
<h2>综合测试试题评价</h2>
${evaluationHtml}
<div class="blank"></div>
<div class="sign"><span>任课教师签名：____________</span><span>　　日期：____年__月__日</span></div>
</body></html>`;
}
