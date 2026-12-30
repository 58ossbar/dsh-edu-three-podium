/** Mind-map layout and rendering derived purely from the course skeleton tree.
 *
 * Shared by the browser bundle and the Node export service. No DOM or Node
 * APIs here: one `course.nodes` tree produces coordinates, SVG and a Markdown
 * outline, so the on-screen map and the exported files are always identical.
 */
import { findNode, walkNodes } from './model.js';
import { nodeNumbers } from './numbering.js';

export const MINDMAP_CARD_W = 232;
export const MINDMAP_CARD_H = 60;
export const MINDMAP_H_GAP = 64;
export const MINDMAP_V_GAP = 14;
export const MINDMAP_PAD = 28;

export const MINDMAP_COLORS = {
  accent: '#2f6feb',
  accentSoft: '#eaf1fb',
  surface: '#ffffff',
  text: '#0f172a',
  muted: '#64748b',
  line: '#cbd5e1',
  edge: '#9dbbd9',
  hit: '#fef3c7',
  rootFill: '#eaf1fb',
  done: '#15803d',
};

const escapeXml = (value) =>
  String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');

/** Rough visual width so long Chinese titles still fit inside a card. */
export function mindmapTruncate(text, maxUnits = 22) {
  const chars = Array.from(String(text ?? ''));
  let units = 0;
  let out = '';
  for (const char of chars) {
    const width = /[\u2e80-\u9fff\uff00-\uffef]/.test(char) ? 2 : 1;
    if (units + width > maxUnits - 1) return `${out}…`;
    out += char;
    units += width;
  }
  return out;
}

/**
 * Compute a left-to-right logical tree from `course.nodes`.
 *
 * @param {object} args
 * @param {Array} args.nodes course.nodes
 * @param {string} args.rootTitle course name shown as the map root when unfocused
 * @param {string|null} args.nodeId focus a single node as the root
 * @param {object} args.collapsed map of node id -> bool (hidden subtrees)
 * @param {Map<string,string>} args.numbers display ordinals from nodeNumbers()
 * @param {object} args.classColors node id -> array of class badge colors
 * @param {Set<string>|Array<string>} args.completed node ids marked as completed
 * @returns {{root: object|null, flat: Array, edges: Array, width: number, height: number, count: number}}
 */
export function mindmapLayout({
  nodes = [],
  rootTitle = '课程',
  nodeId = null,
  collapsed = {},
  numbers = null,
  classColors = {},
  completed = [],
} = {}) {
  const ordinals = numbers instanceof Map ? numbers : nodeNumbers(nodes);
  const done = completed instanceof Set ? completed : new Set(completed ?? []);
  const focus = nodeId ? findNode(nodes, nodeId)?.node ?? null : null;
  if (nodeId && !focus) return { root: null, flat: [], edges: [], width: 0, height: 0, count: 0 };

  const build = (item, depth) => {
    const childrenList = item.children ?? [];
    const isCollapsed = Boolean(collapsed?.[item.id] && childrenList.length > 0);
    const children = isCollapsed ? [] : childrenList.map((child) => build(child, depth + 1));
    return {
      id: item.id,
      title: item.title || '（未命名）',
      number: ordinals.get(item.id) ?? '',
      levelKey: item.levelKey ?? '',
      hours: item.hours ?? 0,
      keyPoint: Boolean(item.keyPoint),
      resources: (item.resources ?? []).length,
      depth,
      collapsed: isCollapsed,
      hasChildren: childrenList.length > 0,
      classColors: Array.isArray(classColors?.[item.id]) ? classColors[item.id] : [],
      completed: done.has(item.id),
      children,
      x: MINDMAP_PAD + depth * (MINDMAP_CARD_W + MINDMAP_H_GAP),
      y: 0,
      w: MINDMAP_CARD_W,
      h: MINDMAP_CARD_H,
    };
  };

  const root = focus
    ? build(focus, 0)
    : {
        id: '__course__',
        title: rootTitle || '课程',
        number: '',
        levelKey: '',
        hours: 0,
        keyPoint: false,
        resources: 0,
        depth: 0,
        collapsed: false,
        hasChildren: (nodes ?? []).length > 0,
        classColors: [],
        completed: false,
        children: (nodes ?? []).map((node) => build(node, 1)),
        x: MINDMAP_PAD,
        y: 0,
        w: MINDMAP_CARD_W,
        h: MINDMAP_CARD_H,
      };

  const measure = (item) => {
    if (item.children.length === 0) {
      item.subtreeH = item.h;
      return item.subtreeH;
    }
    const childrenH = item.children.map((child) => measure(child));
    const total = childrenH.reduce((sum, value) => sum + value, 0) + (childrenH.length - 1) * MINDMAP_V_GAP;
    item.subtreeH = Math.max(item.h, total);
    return item.subtreeH;
  };
  measure(root);

  const place = (item, top) => {
    if (item.children.length > 0) {
      const total =
        item.children.reduce((sum, child) => sum + child.subtreeH, 0) + (item.children.length - 1) * MINDMAP_V_GAP;
      let cursor = top + (item.subtreeH - total) / 2;
      for (const child of item.children) {
        place(child, cursor);
        cursor += child.subtreeH + MINDMAP_V_GAP;
      }
    }
    item.y = top + (item.subtreeH - item.h) / 2;
  };
  place(root, MINDMAP_PAD);

  const flat = [];
  const edges = [];
  const collect = (item) => {
    flat.push(item);
    for (const child of item.children) {
      const x1 = item.x + item.w;
      const y1 = item.y + item.h / 2;
      const x2 = child.x;
      const y2 = child.y + child.h / 2;
      const mid = (x1 + x2) / 2;
      edges.push({
        from: item.id,
        to: child.id,
        d: `M ${x1} ${y1} C ${mid} ${y1}, ${mid} ${y2}, ${x2} ${y2}`,
      });
      collect(child);
    }
  };
  collect(root);

  const width = flat.reduce((max, item) => Math.max(max, item.x + item.w), 0) + MINDMAP_PAD;
  const height = Math.max(root.subtreeH + MINDMAP_PAD * 2, MINDMAP_CARD_H + MINDMAP_PAD * 2);
  return { root, flat, edges, width, height, count: flat.length };
}

/** Render a self-contained SVG string from a mind-map layout. */
export function mindmapSvg(layout, { selectedId = null, query = '', colors = {} } = {}) {
  const c = { ...MINDMAP_COLORS, ...colors };
  const needle = String(query ?? '').trim().toLowerCase();
  const strokeFor = (depth) => (depth === 0 ? c.accent : depth === 1 ? c.edge : c.line);
  const fillFor = (item, isSelected) => {
    if (item.id === '__course__') return c.rootFill;
    if (isSelected) return c.accentSoft;
    return c.surface;
  };
  const edges = layout.edges
    .map(
      (edge) =>
        `<path d="${edge.d}" fill="none" stroke="${c.edge}" stroke-width="1.6" stroke-opacity="0.75" />`,
    )
    .join('');
  const cards = layout.flat
    .map((item) => {
      const isSelected = Boolean(selectedId && item.id === selectedId);
      const isHit = Boolean(needle && item.title.toLowerCase().includes(needle));
      const stroke = isHit ? '#d97706' : isSelected ? c.accent : strokeFor(item.depth);
      const strokeWidth = isSelected || isHit ? 2.2 : 1.1;
      const meta = [
        item.keyPoint ? '★' : '',
        item.number ? `第 ${item.number}` : '',
        item.hours > 0 && item.id !== '__course__' ? `${item.hours} 学时` : '',
        item.resources > 0 ? `${item.resources} 份资料` : '',
        item.completed ? '✓' : '',
      ]
        .filter(Boolean)
        .join(' · ');
      const dots = item.classColors
        .slice(0, 4)
        .map(
          (color, index) =>
            `<circle cx="${item.x + item.w - 16 - index * 11}" cy="${item.y + 14}" r="4" fill="${escapeXml(color)}" />`,
        )
        .join('');
      const toggle = item.hasChildren
        ? `<text x="${item.x + item.w - 14}" y="${item.y + item.h / 2 + 5}" text-anchor="end" font-size="15" font-weight="700" fill="${c.muted}" data-mm-toggle="${escapeXml(item.id)}">${item.collapsed ? '+' : '−'}</text>`
        : '';
      return `<g class="lw-mm-node" data-mm-id="${escapeXml(item.id)}" data-mm-depth="${item.depth}">
  <title>${escapeXml(item.title)}${item.number ? `（${item.number}）` : ''}</title>
  <rect x="${item.x}" y="${item.y}" width="${item.w}" height="${item.h}" rx="10" fill="${fillFor(item, isSelected)}" stroke="${stroke}" stroke-width="${strokeWidth}" />
  <rect x="${item.x}" y="${item.y + 10}" width="3" height="${item.h - 20}" rx="1.5" fill="${item.depth === 0 ? c.accent : c.edge}" />
  <text x="${item.x + 14}" y="${item.y + 23}" font-size="13" font-weight="650" fill="${c.text}">${escapeXml(mindmapTruncate(item.title, 22))}</text>
  <text x="${item.x + 14}" y="${item.y + 44}" font-size="11" fill="${c.muted}">${escapeXml(mindmapTruncate(meta, 30))}</text>
  ${dots}
  ${toggle}
</g>`;
    })
    .join('\n');
  return `<svg xmlns="http://www.w3.org/2000/svg" class="lw-mm-svg" width="${layout.width}" height="${layout.height}" viewBox="0 0 ${layout.width} ${layout.height}" role="img" aria-label="课程思维导图">
<g class="lw-mm-edges">${edges}</g>
${cards}
</svg>`;
}

/** Indented outline suitable for XMind / 幕布 / 学习通 outline import. */
export function mindmapMarkdown(layout) {
  if (!layout.root) return '';
  const line = (item, depth) => {
    const label = [item.number ? `${item.number} ${item.title}` : item.title];
    if (item.keyPoint) label.push('★重点');
    if (item.hours > 0 && item.id !== '__course__') label.push(`${item.hours} 学时`);
    if (item.resources > 0) label.push(`${item.resources} 份资料`);
    const prefix = depth === 0 ? '# ' : `${'  '.repeat(depth - 1)}- `;
    return `${prefix}${label.join('　')}`;
  };
  const out = [];
  const walk = (item, depth) => {
    out.push(line(item, depth));
    for (const child of item.children) walk(child, depth + 1);
  };
  walk(layout.root, 0);
  return `${out.join('\n')}\n`;
}

/** Styling wrapper for standalone SVG / PDF / PNG export. */
export function mindmapStandaloneHtml(svg, title = '课程思维导图') {
  return `<!doctype html>
<html lang="zh-CN"><head><meta charset="utf-8"><title>${escapeXml(title)}</title>
<style>
@page { size: A4 landscape; margin: 12mm; }
* { box-sizing: border-box; }
html, body { margin: 0; padding: 16px; background: #fff; font-family: "Microsoft YaHei", "PingFang SC", sans-serif; }
svg { display: block; max-width: 100%; height: auto; }
</style></head><body>${svg}</body></html>`;
}

/** Viewport calculation: fit the entire map inside the visible stage. */
export function mindmapFitView(layout, stageW, stageH) {
  if (!layout?.width || !stageW || !stageH) return { zoom: 1, pan: { x: 16, y: 16 } };
  const zoom = Math.max(0.35, Math.min(1.4, Math.round(Math.min((stageW - 32) / layout.width, (stageH - 32) / layout.height) * 100) / 100));
  return {
    zoom,
    pan: {
      x: Math.max(16, Math.round((stageW - layout.width * zoom) / 2)),
      y: Math.max(16, Math.round((stageH - layout.height * zoom) / 2)),
    },
  };
}

/** Viewport calculation: keep cards readable and centre the given node. */
export function mindmapFocusView(layout, nodeId, stageW, stageH) {
  const item = layout?.flat?.find((entry) => entry.id === nodeId);
  if (!item || !stageW || !stageH) return mindmapFitView(layout, stageW, stageH);
  const zoom = stageW < 720 ? 0.85 : 1;
  return {
    zoom,
    pan: { x: 16, y: 16 },
    scroll: {
      left: Math.max(0, Math.round((item.x + item.w / 2) * zoom - stageW / 2)),
      top: Math.max(0, Math.round((item.y + item.h / 2) * zoom - stageH / 2)),
    },
  };
}

/** Collect class progress badges for the layout without touching course data. */
export function mindmapClassBadges(classStates = []) {
  const classColors = {};
  const completed = new Set();
  for (const entry of classStates ?? []) {
    const id = entry?.progress?.currentNodeId;
    if (id && entry?.color) {
      classColors[id] = [...(classColors[id] ?? []), entry.color];
    }
    for (const doneId of entry?.progress?.completedIds ?? []) completed.add(doneId);
  }
  return { classColors, completed };
}

/** Count every node in the skeleton (used for empty-state checks). */
export function mindmapNodeCount(nodes = []) {
  let count = 0;
  walkNodes(nodes, () => {
    count += 1;
  });
  return count;
}
