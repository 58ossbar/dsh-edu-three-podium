/**
 * Turn a pasted table of contents into a level/title list, then into nodes.
 *
 * Chinese textbooks number headings in a handful of ways; this reads the
 * common ones and treats unknown lines as "one level deeper than the last".
 */

const CHAPTER = /^(第\s*[一二三四五六七八九十百零〇两\d]+\s*[章篇部])[\s、:：.]*(.*)$/;
const SECTION = /^(第\s*[一二三四五六七八九十百零〇两\d]+\s*节)[\s、:：.]*(.*)$/;
const DOTTED = /^(\d+(?:\.\d+)+)[\s、:：.]*(.*)$/;
const NUMBERED = /^(\d+)[\s、:：.]{1,2}(?!\d)(.*)$/;
const CN_ORDINAL = /^([一二三四五六七八九十]+)[、.．]\s*(.*)$/;
const BULLET = /^[•·\-–—*]\s*(.*)$/;

const stripTail = (text) =>
  String(text ?? '')
    .replace(/[.．·…\s]{2,}\d{1,4}$/, '') // leader dots + page number
    .replace(/\s*\(\s*\d{1,4}\s*\)$/, '')
    .replace(/\s+\d{1,4}$/, '')
    .replace(/[.．·…\s]+$/, '')
    .trim();

/**
 * @returns {Array<{ level: number, title: string }>} level counts from 0
 */
export function parseOutline(text) {
  const rows = [];
  let lastLevel = 0;
  for (const raw of String(text ?? '').split(/\r?\n/)) {
    const line = raw.replace(/\t/g, '    ').trimEnd();
    const trimmed = line.trim();
    if (!trimmed) continue;
    if (/^(目\s*录|contents?)$/i.test(trimmed)) continue;
    const indent = Math.floor((line.length - line.trimStart().length) / 2);

    let level = null;
    let title = '';

    const chapter = CHAPTER.exec(trimmed);
    const section = SECTION.exec(trimmed);
    const dotted = DOTTED.exec(trimmed);
    const numbered = NUMBERED.exec(trimmed);
    const ordinal = CN_ORDINAL.exec(trimmed);
    const bullet = BULLET.exec(trimmed);

    if (chapter) {
      level = 0;
      title = trimmed;
    } else if (section) {
      level = 1;
      title = trimmed;
    } else if (dotted) {
      level = dotted[1].split('.').length - 1;
      title = trimmed;
    } else if (numbered && Number(numbered[1]) <= 40) {
      level = 0;
      title = trimmed;
    } else if (ordinal) {
      level = 1;
      title = trimmed;
    } else if (bullet) {
      level = Math.min(4, lastLevel + 1);
      title = bullet[1];
    } else {
      level = indent > 0 ? Math.min(4, lastLevel + 1) : lastLevel;
      title = trimmed;
    }

    const clean = stripTail(title);
    if (!clean) continue;
    lastLevel = level;
    rows.push({ level, title: clean });
  }
  return rows;
}

/**
 * Fit the parsed rows into the pack's level chain: rows deeper than the chain
 * are folded into their parent's title so nothing is silently dropped.
 */
export function outlineToTree(rows, levelCount) {
  const depth = Math.max(2, levelCount);
  const roots = [];
  const stack = [];

  for (const row of rows) {
    const wanted = Math.min(row.level, depth - 1);
    while (stack.length > 0 && stack[stack.length - 1].level >= wanted) stack.pop();
    const parent = stack.length > 0 ? stack[stack.length - 1].node : null;
    const node = { title: row.title, children: [] };
    if (parent) parent.children.push(node);
    else roots.push(node);
    if (wanted < depth - 1) stack.push({ level: wanted, node });
  }

  return roots;
}
