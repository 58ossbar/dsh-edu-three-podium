/**
 * One-click article styling for the rich-text editor's "公众号排版" panel.
 *
 * Everything here is pure and string based: the editor HTML is rewritten into
 * inline-styled HTML (what the WeChat official-account editor keeps after a
 * paste), and the same function feeds the in-panel preview. No DOM is needed,
 * so the formatter is covered by plain node:test cases.
 */

export const ARTICLE_PRESETS = [
  {
    id: 'campus',
    label: '清爽校园',
    description: '蓝白配色、左侧色条标题、四色编号列表和浅色提示卡，适合课程介绍、教学总结与校园通知。',
    swatch: '#2563eb',
    accent: '#2563eb',
    accent2: '#0ea5e9',
    soft: '#f3f8ff',
    highlight: '#dbeafe',
    text: '#334155',
    muted: '#64748b',
    headingColor: '#0f172a',
    border: '#e2e8f0',
    pageBg: '#ffffff',
    fontFamily: "'PingFang SC','Microsoft YaHei','Noto Sans SC',sans-serif",
    headingFont: "'PingFang SC','Microsoft YaHei',sans-serif",
    titleAlign: 'center',
    titleRule: 'padding-bottom:12px;border-bottom:2px solid #2563eb;',
    h2Style: 'bar',
    badgeRadius: '50%',
    badgeColors: ['#f97316', '#eab308', '#10b981', '#2563eb'],
    orderedStyle: 'badge',
    quoteBg: '#f5f9ff',
    quoteColor: '#1e3a5f',
    quoteBorder: '4px solid #2563eb',
    quoteOutline: '1px solid #dbeafe',
    strongStyle: 'highlight',
    divider: '✦',
    codeBg: '#0f172a',
    codeColor: '#e2e8f0',
    tableHeadBg: '#f8fafc',
    linkColor: '#d97706',
  },
  {
    id: 'vivid',
    label: '炫酷风',
    description: '紫粉强调色、圆形编号标题、彩色步骤徽标和渐变高亮，适合活动宣传与观点类文章。',
    swatch: '#7c3aed',
    accent: '#7c3aed',
    accent2: '#ec4899',
    soft: '#f5f3ff',
    highlight: '#fbcfe8',
    text: '#334155',
    muted: '#64748b',
    headingColor: '#1e1b4b',
    border: '#ede9fe',
    pageBg: '#ffffff',
    fontFamily: "'PingFang SC','Microsoft YaHei','Noto Sans SC',sans-serif",
    headingFont: "'PingFang SC','Microsoft YaHei',sans-serif",
    titleAlign: 'left',
    titleRule: 'padding-bottom:12px;border-bottom:2px solid #c4b5fd;',
    h2Style: 'badge-line',
    h2Line: '#c4b5fd',
    h2LineWidth: 2,
    badgeRadius: '50%',
    badgeColors: ['#e11d48', '#7c3aed', '#f97316', '#0891b2'],
    orderedStyle: 'badge',
    quoteBg: '#faf5ff',
    quoteColor: '#4c1d95',
    quoteBorder: '4px solid #7c3aed',
    quoteOutline: '1px solid #ede9fe',
    strongStyle: 'highlight',
    divider: '◆',
    codeBg: '#1e1b4b',
    codeColor: '#f5f3ff',
    tableHeadBg: '#faf5ff',
    linkColor: '#7c3aed',
  },
  {
    id: 'cute',
    label: '可爱风',
    description: '粉白柔和配色、圆形编号标题、彩色列表徽标和虚线卡片，适合轻松活泼的分享与手账式记录。',
    swatch: '#ec4899',
    accent: '#ec4899',
    accent2: '#a855f7',
    soft: '#fff1f7',
    highlight: '#fbcfe8',
    text: '#4a3242',
    muted: '#9d7b8e',
    headingColor: '#831843',
    border: '#fbcfe8',
    pageBg: '#ffffff',
    fontFamily: "'PingFang SC','Microsoft YaHei','Noto Sans SC',sans-serif",
    headingFont: "'PingFang SC','Microsoft YaHei',sans-serif",
    titleAlign: 'center',
    titleRule: 'padding-bottom:10px;border-bottom:2px dashed #f9a8d4;',
    h2Style: 'badge-line',
    h2Line: '#f9a8d4',
    h2LineWidth: 1,
    h2LineDashed: true,
    badgeRadius: '50%',
    badgeColors: ['#ec4899', '#a855f7', '#fb7185', '#f472b6'],
    orderedStyle: 'badge',
    quoteBg: '#fff7fb',
    quoteColor: '#9d174d',
    quoteBorder: '3px solid #f472b6',
    quoteOutline: '1px dashed #fbcfe8',
    strongStyle: 'pill',
    divider: '✿',
    codeBg: '#3b2f3a',
    codeColor: '#fff1f7',
    tableHeadBg: '#fff7fb',
    linkColor: '#db2777',
  },
  {
    id: 'business',
    label: '商务风',
    description: '深蓝灰配色、利落色条标题、浅灰表头和克制卡片，适合教研汇报与正式通知。',
    swatch: '#1e3a8a',
    accent: '#1e3a8a',
    accent2: '#0f766e',
    soft: '#f1f5f9',
    highlight: '#cbd5e1',
    text: '#1f2937',
    muted: '#64748b',
    headingColor: '#0f172a',
    border: '#e2e8f0',
    pageBg: '#ffffff',
    fontFamily: "'PingFang SC','Microsoft YaHei','Noto Sans SC',sans-serif",
    headingFont: "'PingFang SC','Microsoft YaHei',sans-serif",
    titleAlign: 'left',
    titleRule: 'padding-left:12px;border-left:5px solid #1e3a8a;',
    h2Style: 'bar',
    badgeRadius: '4px',
    badgeColors: ['#1e3a8a', '#0f766e', '#475569', '#334155'],
    orderedStyle: 'badge',
    quoteBg: '#f8fafc',
    quoteColor: '#334155',
    quoteBorder: '4px solid #1e3a8a',
    quoteOutline: '1px solid #e2e8f0',
    strongStyle: 'color',
    divider: '●',
    codeBg: '#0f172a',
    codeColor: '#e2e8f0',
    tableHeadBg: '#f8fafc',
    linkColor: '#1e3a8a',
  },
  {
    id: 'tech',
    label: '科技风',
    description: '青蓝冷色、渐变底标题条、深色代码块和浅青提示卡，适合技术教程与产品说明。',
    swatch: '#0891b2',
    accent: '#0891b2',
    accent2: '#2563eb',
    soft: '#ecfeff',
    highlight: '#a5f3fc',
    text: '#0f172a',
    muted: '#64748b',
    headingColor: '#0c4a6e',
    border: '#cffafe',
    pageBg: '#ffffff',
    fontFamily: "'PingFang SC','Microsoft YaHei','Noto Sans SC',sans-serif",
    headingFont: "'PingFang SC','Microsoft YaHei',sans-serif",
    titleAlign: 'left',
    titleRule: 'padding-bottom:10px;border-bottom:2px solid #0891b2;',
    h2Style: 'bar-tint',
    badgeRadius: '6px',
    badgeColors: ['#0891b2', '#2563eb', '#7c3aed', '#0d9488'],
    orderedStyle: 'badge',
    quoteBg: '#ecfeff',
    quoteColor: '#155e75',
    quoteBorder: '4px solid #06b6d4',
    quoteOutline: '1px solid #cffafe',
    strongStyle: 'highlight',
    divider: '▰',
    codeBg: '#1e293b',
    codeColor: '#e2e8f0',
    tableHeadBg: '#f8fafc',
    linkColor: '#0e7490',
  },
  {
    id: 'paper',
    label: '书卷风',
    description: '暖纸底色、宋体标题、细线分隔和彩色序号，适合读书笔记、教案随笔与人文内容。',
    swatch: '#b45309',
    accent: '#b45309',
    accent2: '#d97706',
    soft: '#fffbeb',
    highlight: '#fde68a',
    text: '#44403c',
    muted: '#78716c',
    headingColor: '#292524',
    border: '#eadfcc',
    pageBg: '#fffdf8',
    fontFamily: "'Songti SC','SimSun',Georgia,serif",
    headingFont: "Georgia,'Songti SC','SimSun',serif",
    titleAlign: 'center',
    titleRule: 'padding-bottom:10px;border-bottom:1px solid #d6b98c;',
    h2Style: 'underline',
    h2Line: '#e7d3ae',
    badgeRadius: '50%',
    badgeColors: ['#b45309', '#9a3412', '#a16207', '#78350f'],
    orderedStyle: 'plain',
    quoteBg: '#fffbeb',
    quoteColor: '#78350f',
    quoteBorder: '3px solid #d97706',
    quoteOutline: '1px solid #f3e3c3',
    strongStyle: 'underline',
    divider: '❖',
    codeBg: '#292524',
    codeColor: '#fafaf9',
    tableHeadBg: '#faf6ee',
    linkColor: '#b45309',
  },
];

const VOID_TAGS = new Set(['area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'param', 'source', 'track', 'wbr']);
const BLOCK_TAGS = new Set(['blockquote', 'div', 'figcaption', 'figure', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'hr', 'li', 'ol', 'p', 'pre', 'section', 'table', 'tbody', 'td', 'tfoot', 'th', 'thead', 'tr', 'ul']);

/**
 * Block-level CSS animations teachers can attach to a paragraph, heading,
 * quote, image or list. Kept as plain `data-anim` attributes in the stored HTML
 * so no script is ever injected — the effect is pure CSS and travels with the
 * course package, exports and teaching preview.
 */
export const ARTICLE_ANIMS = [
  // Entrance effects — play once, like PowerPoint's "进入" animations.
  { id: 'fade', label: '淡入', group: 'enter', description: '由浅变深并微微放大，适合段落与图片' },
  { id: 'rise', label: '浮入', group: 'enter', description: '从下方升起，适合重点段落' },
  { id: 'fly', label: '飞入', group: 'enter', description: '从右下方大幅飞入，适合标题与卡片' },
  { id: 'slide', label: '切入', group: 'enter', description: '从左侧切入，适合步骤与列表' },
  { id: 'zoom', label: '缩放', group: 'enter', description: '由小放大并回弹，适合图片与强调内容' },
  { id: 'wipe', label: '擦除', group: 'enter', description: '自左向右展开，适合标题与金句' },
  { id: 'bounce', label: '弹跳', group: 'enter', description: '从上方落下并弹跳，适合活泼的课堂' },
  { id: 'spin', label: '旋转', group: 'enter', description: '旋转放大进入，适合插图与示意' },
  // Emphasis effects — loop, like PowerPoint's "强调" animations.
  { id: 'pulse', label: '脉冲', group: 'emphasis', description: '循环放大并泛光，适合关键结论' },
  { id: 'throb', label: '放大缩小', group: 'emphasis', description: '循环伸缩，适合重点数字与公式' },
  { id: 'swing', label: '摇摆', group: 'emphasis', description: '左右轻轻摇摆，适合提示与强调' },
  { id: 'float', label: '浮动', group: 'emphasis', description: '循环上下浮动，适合插图与示意' },
  { id: 'shine', label: '高亮扫光', group: 'emphasis', description: '光带循环扫过，适合标题与金句' },
];

export function normalizeArticleAnim(value) {
  const id = String(value ?? '').trim();
  return ARTICLE_ANIMS.some((item) => item.id === id) ? id : '';
}

const ANIM_ENTRY = {
  fade: ['1s', 'ease-out'],
  rise: ['1s', 'cubic-bezier(.22,.9,.3,1)'],
  fly: ['1.05s', 'cubic-bezier(.22,.9,.3,1)'],
  slide: ['.95s', 'cubic-bezier(.22,.9,.3,1)'],
  zoom: ['1s', 'cubic-bezier(.22,.9,.3,1)'],
  wipe: ['1.1s', 'cubic-bezier(.22,.9,.3,1)'],
  bounce: ['1.25s', 'linear'],
  spin: ['1s', 'cubic-bezier(.22,.9,.3,1)'],
};
const ANIM_LOOP = {
  pulse: ['2s', 'ease-in-out'],
  throb: ['1.6s', 'ease-in-out'],
  swing: ['2s', 'ease-in-out'],
  float: ['2.6s', 'ease-in-out'],
  shine: ['2.2s', 'linear'],
};

/** True for the looping "emphasis" effects (vs. once-only entrance effects). */
export function isArticleAnimLoop(value) {
  return Object.prototype.hasOwnProperty.call(ANIM_LOOP, String(value ?? ''));
}

/** CSS keyframes + rules for `data-anim` blocks — script-free, travels with the course package. */
export function articleAnimCss() {
  const live = ['.lw-pv-doc .lw-rich-body', '.lw-pack-content'];
  const entryRule = (id) =>
    `.lw-rich-body [data-anim="${id}"] { animation:lw-anim-${id} ${ANIM_ENTRY[id][0]} ${ANIM_ENTRY[id][1]} both; }`;
  const loopRule = (id) => {
    const [dur, ease] = ANIM_LOOP[id];
    const extra =
      id === 'shine'
        ? 'background-image:linear-gradient(110deg,transparent 28%,rgba(250,204,21,.42) 47%,rgba(250,204,21,.42) 53%,transparent 72%);background-size:220% 100%;border-radius:6px;'
        : '';
    return [
      `${live.map((scope) => `${scope} [data-anim="${id}"]`).join(',')} { ${extra}animation:lw-anim-${id} ${dur} ${ease} infinite; }`,
      // In the editor, loop only as a short, on-demand preview when a block is picked.
      `.lw-rich-body [data-anim-preview="${id}"] { ${extra}animation:lw-anim-${id} ${dur} ${ease} 2; }`,
    ].join('\n');
  };
  return `
@keyframes lw-anim-fade { from { opacity:0; transform:scale(.94); } to { opacity:1; transform:none; } }
@keyframes lw-anim-rise { from { opacity:0; transform:translateY(64px); } to { opacity:1; transform:none; } }
@keyframes lw-anim-fly { from { opacity:0; transform:translate(90px,64px); } to { opacity:1; transform:none; } }
@keyframes lw-anim-slide { from { opacity:0; transform:translateX(-100px); } to { opacity:1; transform:none; } }
@keyframes lw-anim-zoom { 0% { opacity:0; transform:scale(.3); } 70% { opacity:1; transform:scale(1.08); } 100% { opacity:1; transform:none; } }
@keyframes lw-anim-wipe { from { clip-path:inset(0 100% 0 0); } to { clip-path:inset(0 0 0 0); } }
@keyframes lw-anim-bounce { 0% { opacity:0; transform:translateY(-90px); } 55% { opacity:1; transform:translateY(0); } 72% { transform:translateY(-22px); } 86% { transform:translateY(0); } 94% { transform:translateY(-7px); } 100% { transform:translateY(0); } }
@keyframes lw-anim-spin { from { opacity:0; transform:rotate(-28deg) scale(.6); } to { opacity:1; transform:none; } }
@keyframes lw-anim-pulse { 0%,100% { transform:scale(1); filter:drop-shadow(0 0 0 rgba(37,99,235,0)); } 50% { transform:scale(1.06); filter:drop-shadow(0 0 12px rgba(37,99,235,.35)); } }
@keyframes lw-anim-throb { 0%,100% { transform:scale(1); } 50% { transform:scale(1.12); } }
@keyframes lw-anim-swing { 0%,100% { transform:rotate(-3deg); } 50% { transform:rotate(3deg); } }
@keyframes lw-anim-float { 0%,100% { transform:translateY(0); } 50% { transform:translateY(-14px); } }
@keyframes lw-anim-shine { 0%,100% { background-position:200% 0; } 50% { background-position:-40% 0; } }
${Object.keys(ANIM_ENTRY).map(entryRule).join('\n')}
${Object.keys(ANIM_LOOP).map(loopRule).join('\n')}
${live.map((scope) => `${scope} > [data-anim] { animation-delay:calc(var(--lw-anim-delay, 0) * 130ms); }`).join('\n')}
@media (prefers-reduced-motion: reduce) {
  .lw-rich-body [data-anim], ${live.map((scope) => `${scope} [data-anim]`).join(', ')} { animation:none !important; }
}
`;
}

export function getArticlePreset(id) {
  return ARTICLE_PRESETS.find((item) => item.id === id) || ARTICLE_PRESETS[0];
}

/** Return a valid preset id, or '' for the original/plain editor style. */
export function normalizeArticlePreset(value) {
  const id = String(value ?? '').trim();
  return ARTICLE_PRESETS.some((item) => item.id === id) ? id : '';
}

function badgePalette(preset) {
  return Array.isArray(preset.badgeColors) && preset.badgeColors.length
    ? preset.badgeColors
    : [preset.accent];
}

function h2Config(preset) {
  const style = preset.h2Style || 'bar';
  const line = preset.h2Line || preset.border;
  const lineWidth = preset.h2LineWidth || 2;
  const lineStyle = preset.h2LineDashed ? 'dashed' : 'solid';
  if (style === 'badge-line') {
    return {
      badge: true,
      left: '0 solid transparent',
      py: '0',
      pr: '0',
      pb: '8px',
      pl: '0',
      bg: 'transparent',
      radius: '0',
      bottom: `${lineWidth}px ${lineStyle} ${line}`,
    };
  }
  if (style === 'badge') {
    return {
      badge: true,
      left: '0 solid transparent',
      py: '0',
      pr: '0',
      pb: '0',
      pl: '0',
      bg: 'transparent',
      radius: '0',
      bottom: '0 solid transparent',
    };
  }
  if (style === 'bar-tint') {
    return {
      badge: false,
      left: `4px solid ${preset.accent}`,
      py: '5px',
      pr: '14px',
      pb: '5px',
      pl: '12px',
      bg: `linear-gradient(90deg,${preset.soft},rgba(255,255,255,0))`,
      radius: '0 8px 8px 0',
      bottom: '0 solid transparent',
    };
  }
  if (style === 'underline') {
    return {
      badge: false,
      left: '0 solid transparent',
      py: '0',
      pr: '0',
      pb: '7px',
      pl: '0',
      bg: 'transparent',
      radius: '0',
      bottom: `1px solid ${line}`,
    };
  }
  return {
    badge: false,
    left: `4px solid ${preset.accent}`,
    py: '0',
    pr: '0',
    pb: '0',
    pl: '10px',
    bg: 'transparent',
    radius: '0',
    bottom: '0 solid transparent',
  };
}

function strongVariables(preset) {
  if (preset.strongStyle === 'pill') {
    return {
      bg: preset.highlight,
      color: preset.headingColor,
      radius: '999px',
      pad: '1px 6px',
      bottom: '0',
    };
  }
  if (preset.strongStyle === 'underline') {
    return {
      bg: 'transparent',
      color: preset.text,
      radius: '0',
      pad: '0',
      bottom: `2px solid ${preset.accent2}`,
    };
  }
  if (preset.strongStyle === 'color') {
    return {
      bg: 'transparent',
      color: preset.accent,
      radius: '0',
      pad: '0',
      bottom: '0',
    };
  }
  return {
    bg: `linear-gradient(transparent 60%, ${preset.highlight} 60%)`,
    color: preset.headingColor,
    radius: '0',
    pad: '0 2px',
    bottom: '0',
  };
}

function presetCssVariables(preset) {
  const title = {};
  for (const part of preset.titleRule.split(';')) {
    const colon = part.indexOf(':');
    if (colon > 0) title[part.slice(0, colon).trim()] = part.slice(colon + 1).trim();
  }
  const h2 = h2Config(preset);
  const strong = strongVariables(preset);
  const palette = badgePalette(preset);
  return [
    `--ap-font:${preset.fontFamily};`,
    `--ap-heading-font:${preset.headingFont};`,
    `--ap-accent:${preset.accent};`,
    `--ap-accent2:${preset.accent2};`,
    `--ap-soft:${preset.soft};`,
    `--ap-highlight:${preset.highlight};`,
    `--ap-text:${preset.text};`,
    `--ap-muted:${preset.muted};`,
    `--ap-heading:${preset.headingColor};`,
    `--ap-border:${preset.border};`,
    `--ap-page:${preset.pageBg};`,
    `--ap-title-align:${preset.titleAlign};`,
    `--ap-title-pb:${title['padding-bottom'] || '0'};`,
    `--ap-title-pl:${title['padding-left'] || '0'};`,
    `--ap-title-bottom:${title['border-bottom'] || '0 solid transparent'};`,
    `--ap-title-left:${title['border-left'] || '0 solid transparent'};`,
    `--ap-h2-badge:${h2.badge ? 'inline-block' : 'none'};`,
    `--ap-h2-left:${h2.left};`,
    `--ap-h2-py:${h2.py};`,
    `--ap-h2-pr:${h2.pr};`,
    `--ap-h2-pb:${h2.pb};`,
    `--ap-h2-pl:${h2.pl};`,
    `--ap-h2-bottom:${h2.bottom};`,
    `--ap-h2-bg:${h2.bg};`,
    `--ap-h2-radius:${h2.radius};`,
    `--ap-badge-radius:${preset.badgeRadius};`,
    `--ap-badge-1:${palette[0]};`,
    `--ap-badge-2:${palette[1 % palette.length]};`,
    `--ap-badge-3:${palette[2 % palette.length]};`,
    `--ap-badge-4:${palette[3 % palette.length]};`,
    `--ap-quote-bg:${preset.quoteBg};`,
    `--ap-quote-color:${preset.quoteColor};`,
    `--ap-quote-left:${preset.quoteBorder};`,
    `--ap-quote-outline:${preset.quoteOutline || '0 solid transparent'};`,
    `--ap-strong-bg:${strong.bg};`,
    `--ap-strong-color:${strong.color};`,
    `--ap-strong-radius:${strong.radius};`,
    `--ap-strong-pad:${strong.pad};`,
    `--ap-strong-bottom:${strong.bottom};`,
    `--ap-divider:${JSON.stringify(preset.divider)};`,
    `--ap-code-bg:${preset.codeBg};`,
    `--ap-code-color:${preset.codeColor};`,
    `--ap-code-inline-bg:${preset.soft};`,
    `--ap-code-inline-color:${preset.accent};`,
    `--ap-th-bg:${preset.tableHeadBg || preset.soft};`,
    `--ap-th-color:${preset.headingColor};`,
    `--ap-link-color:${preset.linkColor || preset.accent};`,
  ].join('');
}

/**
 * CSS for the editor itself: selecting a template only toggles
 * `data-article-preset` on the ProseMirror root, so headings, paragraphs,
 * quotes, lists, tables, code and images are styled live while editing and
 * the stored HTML stays semantic.
 */
export function articleTemplateCss() {
  const presetRules = ARTICLE_PRESETS.map((preset) => {
    const base = `.lw-rich-body[data-article-preset="${preset.id}"] { ${presetCssVariables(preset)} }`;
    if (preset.orderedStyle !== 'plain') return base;
    const palette = badgePalette(preset);
    const colors = palette
      .map(
        (color, index) =>
          `.lw-rich-body[data-article-preset="${preset.id}"] ol > li:nth-child(4n+${index + 1})::before { background:transparent; color:${color}; }`,
      )
      .join('\n');
    return `${base}\n${colors}\n.lw-rich-body[data-article-preset="${preset.id}"] ol > li::before { content:counter(lw-ol) "."; padding:0; min-width:22px; height:auto; line-height:inherit; font-family:var(--ap-heading-font); font-size:14px; font-weight:700; text-align:left; }`;
  }).join('\n');
  const scope = '.lw-rich-body[data-article-preset]';
  const shared = `
${scope} { counter-reset:lw-article-h2; font-family:var(--ap-font); font-size:14px; line-height:1.9; color:var(--ap-text); background:var(--ap-page); }
${scope} h1 { font-family:var(--ap-heading-font); font-size:22px; line-height:1.4; font-weight:800; color:var(--ap-heading); text-align:var(--ap-title-align); margin:8px 0 22px; padding:0 0 var(--ap-title-pb) var(--ap-title-pl); border-bottom:var(--ap-title-bottom); border-left:var(--ap-title-left); }
${scope} h2 { counter-increment:lw-article-h2; margin:28px 0 14px; font-size:18px; line-height:1.5; font-weight:700; letter-spacing:.2px; color:var(--ap-heading); font-family:var(--ap-heading-font); border-left:var(--ap-h2-left); border-bottom:var(--ap-h2-bottom); background:var(--ap-h2-bg); border-radius:var(--ap-h2-radius); padding:var(--ap-h2-py) var(--ap-h2-pr) var(--ap-h2-pb) var(--ap-h2-pl); }
${scope} h2::before { content:counter(lw-article-h2, decimal-leading-zero); display:var(--ap-h2-badge); min-width:24px; height:24px; line-height:24px; padding:0 5px; margin-right:8px; box-sizing:border-box; border-radius:var(--ap-badge-radius); background:var(--ap-badge-1); color:#fff; font-size:12px; font-weight:700; text-align:center; vertical-align:2px; }
${scope} h2:nth-of-type(4n+1)::before { background:var(--ap-badge-1); }
${scope} h2:nth-of-type(4n+2)::before { background:var(--ap-badge-2); }
${scope} h2:nth-of-type(4n+3)::before { background:var(--ap-badge-3); }
${scope} h2:nth-of-type(4n+4)::before { background:var(--ap-badge-4); }
${scope} h3 { margin:20px 0 10px; font-size:15.5px; line-height:1.5; font-weight:700; color:var(--ap-accent); font-family:var(--ap-heading-font); border-left:3px solid var(--ap-accent); padding-left:8px; }
${scope} h4 { margin:16px 0 8px; font-size:14px; line-height:1.5; font-weight:700; color:var(--ap-heading); }
${scope} p { margin:0 0 15px; line-height:1.9; color:var(--ap-text); letter-spacing:.2px; text-align:justify; }
${scope} > p:first-child:not(.is-editor-empty) { margin:0 0 22px; padding:13px 15px; border-radius:10px; border:var(--ap-quote-outline); border-left:var(--ap-quote-left); background:var(--ap-quote-bg); color:var(--ap-quote-color); font-size:14px; line-height:1.85; text-align:left; }
${scope} blockquote { margin:0 0 18px; padding:13px 15px; border-radius:10px; border:var(--ap-quote-outline); border-left:var(--ap-quote-left); background:var(--ap-quote-bg); color:var(--ap-quote-color); }
${scope} blockquote p { margin:0; color:inherit; font-size:inherit; line-height:inherit; text-align:left; }
${scope} ul, ${scope} ol { margin:0 0 15px; padding-left:0; }
${scope} li { margin:0 0 8px; line-height:1.85; }
${scope} li p { margin:0; font-size:inherit; line-height:inherit; color:inherit; }
${scope} li > ul, ${scope} li > ol { margin:6px 0 0; }
${scope} ul { list-style:none; }
${scope} ul > li { position:relative; padding-left:18px; }
${scope} ul > li::before { content:'•'; position:absolute; left:2px; top:0; color:var(--ap-accent); font-weight:700; font-size:15px; line-height:inherit; }
${scope} ol { counter-reset:lw-ol; list-style:none; }
${scope} ol > li { position:relative; padding-left:30px; counter-increment:lw-ol; }
${scope} ol > li::before { content:counter(lw-ol); position:absolute; left:0; top:.28em; min-width:22px; height:22px; line-height:22px; padding:0 5px; box-sizing:border-box; border-radius:var(--ap-badge-radius); background:var(--ap-badge-1); color:#fff; font-size:11.5px; font-weight:700; text-align:center; }
${scope} ol > li:nth-child(4n+1)::before { background:var(--ap-badge-1); }
${scope} ol > li:nth-child(4n+2)::before { background:var(--ap-badge-2); }
${scope} ol > li:nth-child(4n+3)::before { background:var(--ap-badge-3); }
${scope} ol > li:nth-child(4n+4)::before { background:var(--ap-badge-4); }
${scope} ul[data-type="taskList"] { list-style:none; padding-left:0; }
${scope} ul[data-type="taskList"] > li { padding-left:0; }
${scope} ul[data-type="taskList"] > li::before { content:none; display:none; }
${scope} ul[data-type="taskList"] li > label { margin-top:4px; }
${scope} strong, ${scope} b { font-weight:700; color:var(--ap-strong-color); background:var(--ap-strong-bg); border-bottom:var(--ap-strong-bottom); border-radius:var(--ap-strong-radius); padding:var(--ap-strong-pad); }
${scope} em, ${scope} i { color:var(--ap-accent); }
${scope} mark { background:var(--ap-highlight); color:var(--ap-text); border-radius:4px; padding:0 3px; }
${scope} a { color:var(--ap-link-color); text-decoration:none; border-bottom:1px solid var(--ap-link-color); }
${scope} code { background:var(--ap-code-inline-bg); color:var(--ap-code-inline-color); padding:2px 6px; border-radius:5px; font-size:.88em; font-family:'SFMono-Regular',Consolas,Monaco,monospace; }
${scope} pre { background:var(--ap-code-bg); color:var(--ap-code-color); border-radius:10px; padding:14px 16px; font-size:12.5px; line-height:1.7; }
${scope} pre[data-language]::before { content:attr(data-language); display:block; margin-bottom:8px; font-size:10px; line-height:1; letter-spacing:.08em; text-transform:uppercase; color:var(--ap-code-color); opacity:.55; font-family:'SFMono-Regular',Consolas,Monaco,monospace; }
${scope} pre code { background:transparent; color:inherit; padding:0; border-radius:0; font-size:inherit; }
${scope} .lw-code-wrap { background:var(--ap-code-bg); border-radius:10px; margin:0 0 18px; overflow:hidden; }
${scope} .lw-code-langbar { display:flex; align-items:center; justify-content:space-between; padding:8px 10px 0; }
${scope} .lw-code-tag { font-size:10px; letter-spacing:.08em; text-transform:uppercase; color:var(--ap-code-color); opacity:.55; }
${scope} .lw-code-lang { background:rgba(255,255,255,.08); color:var(--ap-code-color); border-color:rgba(255,255,255,.18); }
${scope} .lw-code-lang option { background:#fff; color:#1f2937; }
${scope} .lw-code-wrap pre { margin:0; border-radius:0; background:transparent; padding:8px 14px 14px; }
${scope} table { width:100%; border-collapse:collapse; margin:14px 0 18px; font-size:13px; line-height:1.65; }
${scope} th { background:var(--ap-th-bg); color:var(--ap-th-color); border:1px solid var(--ap-border); padding:9px 11px; font-weight:600; text-align:left; }
${scope} td { border:1px solid var(--ap-border); padding:9px 11px; color:var(--ap-text); vertical-align:top; }
${scope} img.lw-inline-img { display:block; max-width:100%; margin:16px auto; border-radius:10px; }
${scope} hr { position:relative; border:0; height:18px; line-height:18px; margin:24px 0; padding:0; text-align:center; font-size:0; overflow:visible; }
${scope} hr::before { content:''; position:absolute; left:0; right:0; top:50%; height:1px; background:linear-gradient(90deg,rgba(0,0,0,0) 0%,var(--ap-border) 18%,var(--ap-border) 82%,rgba(0,0,0,0) 100%); }
${scope} hr::after { content:var(--ap-divider); position:relative; display:inline-block; padding:0 12px; background:var(--ap-page); color:var(--ap-accent); font-size:12px; letter-spacing:2px; line-height:18px; }
`;
  return `${presetRules}\n${shared}`;
}

function escapeAttr(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function stripAttr(attrs, name) {
  const re = new RegExp(`\\s${name}\\s*=\\s*(?:"[^"]*"|'[^']*'|[^\\s"'=<>]+)`, 'gi');
  return String(attrs ?? '').replace(re, ' ').replace(/\s+/g, ' ').trim();
}

function openTag(name, attrs, style, selfClosing = false) {
  const clean = stripAttr(attrs, 'style');
  const styleText = style ? ` style="${escapeAttr(style)}"` : '';
  return `<${name}${clean ? ` ${clean}` : ''}${styleText}${selfClosing ? ' /' : ''}>`;
}

function tokenize(html) {
  const tokens = [];
  const source = String(html ?? '');
  let index = 0;
  while (index < source.length) {
    const lt = source.indexOf('<', index);
    if (lt === -1) {
      tokens.push({ type: 'text', raw: source.slice(index) });
      break;
    }
    if (lt > index) tokens.push({ type: 'text', raw: source.slice(index, lt) });
    if (source.startsWith('<!--', lt)) {
      const end = source.indexOf('-->', lt + 4);
      const stop = end === -1 ? source.length : end + 3;
      tokens.push({ type: 'raw', raw: source.slice(lt, stop) });
      index = stop;
      continue;
    }
    const next = source[lt + 1];
    if (!next || !/[a-zA-Z/!]/.test(next)) {
      tokens.push({ type: 'text', raw: '<' });
      index = lt + 1;
      continue;
    }
    let cursor = lt + 1;
    let quote = null;
    for (; cursor < source.length; cursor += 1) {
      const ch = source[cursor];
      if (quote) {
        if (ch === quote) quote = null;
      } else if (ch === '"' || ch === "'") {
        quote = ch;
      } else if (ch === '>') {
        break;
      }
    }
    if (cursor >= source.length) {
      tokens.push({ type: 'text', raw: source.slice(lt) });
      break;
    }
    const raw = source.slice(lt, cursor + 1);
    const match = /^<\s*(\/?)\s*([a-zA-Z][\w:-]*)([\s\S]*?)(\/?)\s*>$/.exec(raw);
    if (!match) {
      tokens.push({ type: 'raw', raw });
    } else {
      const name = match[2];
      const closing = match[1] === '/';
      const selfClosing = match[4] === '/';
      tokens.push({
        type: 'tag',
        raw,
        name,
        lower: name.toLowerCase(),
        closing,
        selfClosing,
        attrs: match[3] ?? '',
      });
    }
    index = cursor + 1;
  }
  return tokens;
}

function strongStyle(preset) {
  const strong = strongVariables(preset);
  return `color:${strong.color};background:${strong.bg};padding:${strong.pad};${strong.bottom !== '0' ? `border-bottom:${strong.bottom};` : ''}${strong.radius !== '0' ? `border-radius:${strong.radius};` : ''}font-weight:700;`;
}

function quoteCardStyle(preset) {
  const outline = preset.quoteOutline ? `border:${preset.quoteOutline};` : '';
  return `margin:0 0 18px;padding:13px 15px;background:${preset.quoteBg};color:${preset.quoteColor};border-radius:10px;${outline}border-left:${preset.quoteBorder};`;
}

function leadParagraphStyle(preset) {
  const outline = preset.quoteOutline ? `border:${preset.quoteOutline};` : '';
  return `margin:0 0 22px;padding:13px 15px;border-radius:10px;${outline}border-left:${preset.quoteBorder};background:${preset.quoteBg};color:${preset.quoteColor};font-size:15px;line-height:1.85;`;
}

function paragraphStyle(preset, { lead = false, inList = false, inCell = false, inQuote = false } = {}) {
  if (lead) return leadParagraphStyle(preset);
  if (inCell || inList || inQuote) return 'margin:0;font-size:inherit;line-height:inherit;color:inherit;';
  return `margin:0 0 16px;font-size:16px;line-height:1.9;color:${preset.text};letter-spacing:0.3px;text-align:justify;`;
}

function h2InlineStyle(preset) {
  const h2 = h2Config(preset);
  const parts = [
    'margin:28px 0 14px',
    'font-size:18px',
    'line-height:1.5',
    'font-weight:700',
    'letter-spacing:0.2px',
    `color:${preset.headingColor}`,
    `font-family:${preset.headingFont}`,
  ];
  if (h2.left !== '0 solid transparent') parts.push(`border-left:${h2.left}`);
  if (h2.bottom !== '0 solid transparent') parts.push(`border-bottom:${h2.bottom}`);
  if (h2.bg !== 'transparent') parts.push(`background:${h2.bg}`);
  if (h2.radius !== '0') parts.push(`border-radius:${h2.radius}`);
  if (h2.py !== '0' || h2.pr !== '0' || h2.pb !== '0' || h2.pl !== '0') {
    parts.push(`padding:${h2.py} ${h2.pr} ${h2.pb} ${h2.pl}`);
  }
  return `${parts.join(';')};`;
}

function listItemStyle(preset, listContext) {
  if (!listContext) return `margin:0 0 8px;line-height:1.85;color:${preset.text};`;
  if (listContext.tag === 'ol') {
    return `list-style:none;margin:0 0 10px;line-height:1.85;color:${preset.text};padding-left:30px;text-indent:-30px;`;
  }
  if (listContext.task) return `list-style:none;margin:0 0 8px;line-height:1.85;color:${preset.text};`;
  return `list-style:none;margin:0 0 9px;line-height:1.85;color:${preset.text};padding-left:18px;text-indent:-18px;`;
}

/** Inline style for one tag. Returns null to leave the tag untouched. */
function styleForTag(name, preset, context) {
  switch (name) {
    case 'h1':
      return `margin:0 0 22px;font-size:24px;line-height:1.4;font-weight:800;color:${preset.headingColor};font-family:${preset.headingFont};text-align:${preset.titleAlign};${preset.titleRule}`;
    case 'h2':
      return h2InlineStyle(preset);
    case 'h3':
      return `margin:20px 0 10px;font-size:16px;line-height:1.5;font-weight:700;color:${preset.accent};font-family:${preset.headingFont};border-left:3px solid ${preset.accent};padding-left:8px;`;
    case 'h4':
      return `margin:16px 0 8px;font-size:15px;line-height:1.5;font-weight:700;color:${preset.headingColor};`;
    case 'p':
      return paragraphStyle(preset, context);
    case 'blockquote':
      return quoteCardStyle(preset);
    case 'ul':
    case 'ol':
      return `margin:0 0 16px;padding-left:0;list-style:none;color:${preset.text};`;
    case 'li':
      return `margin:0 0 8px;line-height:1.85;color:${preset.text};`;
    case 'pre':
      return `margin:0 0 18px;padding:14px 16px;border-radius:10px;background:${preset.codeBg};color:${preset.codeColor};overflow:auto;font-size:13px;line-height:1.7;font-family:'SFMono-Regular',Consolas,Monaco,monospace;`;
    case 'code':
      return context.inPre
        ? "background:transparent;color:inherit;padding:0;border:0;font-family:'SFMono-Regular',Consolas,Monaco,monospace;"
        : `background:${preset.soft};color:${preset.accent};padding:2px 6px;border-radius:5px;font-size:13.5px;font-family:'SFMono-Regular',Consolas,Monaco,monospace;`;
    case 'table':
      return 'width:100%;border-collapse:collapse;margin:14px 0 18px;font-size:14px;line-height:1.65;';
    case 'th':
      return `background:${preset.tableHeadBg || preset.soft};color:${preset.headingColor};border:1px solid ${preset.border};padding:9px 11px;font-weight:600;text-align:left;`;
    case 'td':
      return `border:1px solid ${preset.border};padding:9px 11px;color:${preset.text};vertical-align:top;`;
    case 'img':
      return 'display:block;max-width:100%;height:auto;margin:16px auto;border-radius:10px;';
    case 'a':
      return `color:${preset.linkColor || preset.accent};text-decoration:none;border-bottom:1px solid ${preset.linkColor || preset.accent};`;
    case 'strong':
    case 'b':
      return strongStyle(preset);
    case 'em':
    case 'i':
      return `color:${preset.accent};font-style:italic;`;
    case 'u':
      return `text-decoration:underline;text-decoration-color:${preset.accent};text-underline-offset:3px;`;
    case 's':
    case 'strike':
      return `color:${preset.muted};text-decoration:line-through;`;
    case 'mark':
      return `background:${preset.highlight};color:${preset.text};padding:1px 4px;border-radius:4px;`;
    case 'figcaption':
      return `margin:-8px 0 16px;font-size:12.5px;color:${preset.muted};text-align:center;`;
    default:
      return null;
  }
}

function headingBadgeMarkup(preset, count) {
  const number = String(count).padStart(2, '0');
  const palette = badgePalette(preset);
  const background = palette[(count - 1) % palette.length];
  return `<span style="display:inline-block;min-width:24px;height:24px;line-height:24px;padding:0 5px;margin-right:8px;border-radius:${preset.badgeRadius};background:${background};color:#ffffff;font-size:12px;font-weight:700;text-align:center;vertical-align:2px;box-sizing:border-box;">${number}</span>`;
}

function orderedBadgeMarkup(preset, count, color) {
  const palette = badgePalette(preset);
  const background = color || palette[(count - 1) % palette.length];
  if (preset.orderedStyle === 'plain') {
    return `<span style="display:inline-block;min-width:24px;margin-right:6px;color:${background};font-family:${preset.headingFont};font-size:15px;font-weight:700;text-indent:0;letter-spacing:0;">${count}.</span>`;
  }
  return `<span style="display:inline-block;min-width:22px;height:22px;line-height:22px;padding:0 5px;margin-right:8px;border-radius:${preset.badgeRadius};background:${background};color:#ffffff;font-size:12px;font-weight:700;text-align:center;text-indent:0;vertical-align:1px;box-sizing:border-box;">${count}</span>`;
}

function unorderedMarkerMarkup(preset) {
  return `<span style="display:inline-block;width:12px;margin-right:6px;color:${preset.accent};font-weight:700;text-indent:0;line-height:inherit;">•</span>`;
}

function codeLanguageLabel(attrs) {
  const match = /data-language\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i.exec(String(attrs ?? ''));
  const raw = (match && (match[1] || match[2] || match[3])) || 'text';
  const normalized = String(raw).trim().toLowerCase();
  if (!normalized || normalized === 'text') return 'TEXT';
  return String(raw).trim().toUpperCase();
}

function codeLabelMarkup(preset, attrs) {
  return `<span style="display:block;margin:0 0 8px;font-size:10px;line-height:1;letter-spacing:0.08em;color:${preset.codeColor};opacity:0.55;font-family:'SFMono-Regular',Consolas,Monaco,monospace;">${escapeAttr(codeLanguageLabel(attrs))}</span>`;
}

function dividerMarkup(preset) {
  return `<section style="margin:24px 0;text-align:center;line-height:1;font-size:0;"><span style="display:inline-block;width:36px;height:1px;background:${preset.border};vertical-align:middle;"></span><span style="display:inline-block;padding:0 10px;color:${preset.accent};font-size:12px;letter-spacing:3px;vertical-align:middle;">${preset.divider}</span><span style="display:inline-block;width:36px;height:1px;background:${preset.border};vertical-align:middle;"></span></section>`;
}

/**
 * Turn editor HTML into a paste-ready WeChat article section. All styling is
 * inline so it survives the official-account editor's paste sanitizer.
 */
export function formatArticleHtml(html, presetId) {
  const preset = getArticlePreset(presetId);
  const tokens = tokenize(html);
  const out = [];
  const stack = [];
  const listContext = [];
  let h2Count = 0;
  let firstTopBlockSeen = false;
  let pendingMarker = null;

  for (const token of tokens) {
    if (token.type !== 'tag') {
      if (pendingMarker && token.type === 'text') {
        if (token.raw.trim().length) {
          out.push(pendingMarker);
          pendingMarker = null;
          out.push(token.raw);
        } else {
          out.push(token.raw);
        }
      } else {
        if (pendingMarker) {
          out.push(pendingMarker);
          pendingMarker = null;
        }
        out.push(token.raw);
      }
      continue;
    }
    const { lower, closing, selfClosing, attrs, name } = token;
    if (closing) {
      out.push(`</${name}>`);
      for (let i = stack.length - 1; i >= 0; i -= 1) {
        if (stack[i].tag === lower) {
          stack.splice(i, 1);
          break;
        }
      }
      if (lower === 'li') pendingMarker = null;
      if (lower === 'ol' || lower === 'ul') {
        listContext.pop();
        pendingMarker = null;
      }
      continue;
    }
    if (lower === 'hr') {
      out.push(dividerMarkup(preset));
      continue;
    }
    const context = {
      inPre: stack.some((item) => item.tag === 'pre'),
      inQuote: stack.some((item) => item.tag === 'blockquote'),
      inList: stack.some((item) => item.tag === 'li'),
      inCell: stack.some((item) => item.tag === 'td' || item.tag === 'th'),
    };
    let isLead = false;
    if (stack.length === 0 && BLOCK_TAGS.has(lower)) {
      if (lower === 'p' && !firstTopBlockSeen) isLead = true;
      firstTopBlockSeen = true;
    }
    const isVoid = selfClosing || VOID_TAGS.has(lower);
    const inlineSpan = lower === 'span' || lower === 'br';
    if (inlineSpan) {
      if (pendingMarker) {
        out.push(pendingMarker);
        pendingMarker = null;
      }
      out.push(token.raw);
      if (!isVoid) stack.push({ tag: lower, attrs });
      continue;
    }
    if (lower === 'ul' || lower === 'ol') {
      const isTask = lower === 'ul' && /data-type\s*=\s*["']?\s*tasklist/i.test(attrs);
      listContext.push({ tag: lower, count: 0, task: isTask });
      pendingMarker = null;
    }
    const listItemCtx = lower === 'li' ? listContext[listContext.length - 1] || null : null;
    const style =
      lower === 'li'
        ? listItemStyle(preset, listItemCtx)
        : styleForTag(lower, preset, { ...context, lead: isLead });
    const tagHtml = openTag(name, attrs, style, isVoid);

    if (lower === 'li') {
      pendingMarker = null;
      out.push(tagHtml);
      if (listItemCtx) {
        if (listItemCtx.tag === 'ol') {
          listItemCtx.count += 1;
          const palette = badgePalette(preset);
          pendingMarker = orderedBadgeMarkup(
            preset,
            listItemCtx.count,
            palette[(listItemCtx.count - 1) % palette.length],
          );
        } else if (!listItemCtx.task) {
          pendingMarker = unorderedMarkerMarkup(preset);
        }
      }
      if (!isVoid) stack.push({ tag: lower, attrs });
      continue;
    }

    if (pendingMarker) {
      if (lower === 'ul' || lower === 'ol') {
        pendingMarker = null;
        out.push(tagHtml);
      } else if (lower === 'p') {
        out.push(tagHtml);
        out.push(pendingMarker);
        pendingMarker = null;
      } else {
        out.push(pendingMarker);
        pendingMarker = null;
        out.push(tagHtml);
      }
    } else {
      out.push(tagHtml);
    }
    if (lower === 'h2') {
      h2Count += 1;
      if (h2Config(preset).badge) out.push(headingBadgeMarkup(preset, h2Count));
    }
    if (lower === 'pre') out.push(codeLabelMarkup(preset, attrs));
    if (!isVoid) stack.push({ tag: lower, attrs });
  }

  const container = `font-family:${preset.fontFamily};font-size:16px;line-height:1.9;color:${preset.text};word-break:break-word;background-color:${preset.pageBg};`;
  return `<section style="${escapeAttr(container)}">${out.join('')}</section>`;
}

/** Plain-text alternative placed beside the rich HTML on the clipboard. */
export function articlePlainText(html) {
  return String(html ?? '')
    .replace(/<hr[^>]*>/gi, '\n\n')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|h[1-6]|li|blockquote|pre|tr)>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}
