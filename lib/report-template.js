/**
 * School report template designer: data model, defaults and renderer.
 *
 * A template is a small JSON description of one school form (info-card fields
 * plus ordered blocks). The same definition renders both a blank Word template
 * and a grade-filled school report, so customisations never drift from the
 * PDF/Word exports. Default reports (without templateId) still use the original
 * builders in grades.js unchanged.
 */
import { escapeXml } from './xml.js';
import {
  SCHOOL_REPORT_CSS, reportMetaTable, combineGradeStats,
  buildComprehensiveConclusion, COMPREHENSIVE_CONCLUSION_KEYS, highScoreCount,
} from './grades.js';

export const REPORT_TEMPLATE_SCHEMA = 1;
export const REPORT_KINDS = ['exam-analysis', 'comprehensive-test', 'teaching-summary'];

const BAND_MAP = {
  '不及格': '59以下（不及格）', '60-69': '60-69（及格）', '70-79': '70-79（中等）',
  '80-89': '80-89（良好）', '90分以上': '90-100（优秀）',
};
const BAND_LABELS = ['不及格', '60-69', '70-79', '80-89', '90分以上'];

export const REPORT_BLOCK_TYPES = [
  { type: 'heading', label: '章节标题' },
  { type: 'paragraph', label: '正文段落' },
  { type: 'table', label: '成绩统计表' },
  { type: 'checks', label: '勾选项列表' },
  { type: 'conclusions', label: '评价结论项' },
  { type: 'blank', label: '手写空白区' },
  { type: 'sign', label: '签名栏' },
  { type: 'note', label: '注释说明' },
];

export const REPORT_DATA_FIELDS = [
  { key: 'term', label: '学期' },
  { key: 'courseName', label: '课程名称' },
  { key: 'teacher', label: '任课教师' },
  { key: 'examTitle', label: '考核名称' },
  { key: 'classes', label: '教学班级' },
  { key: 'count', label: '考试人数' },
  { key: 'avg', label: '平均分' },
  { key: 'highest', label: '最高分' },
  { key: 'lowest', label: '最低分' },
  { key: 'passRate', label: '及格率' },
  { key: 'excellentRate', label: '优秀率' },
  { key: 'weak', label: '薄弱知识点' },
  { key: 'analysis', label: '试卷情况分析' },
  { key: 'suggestion', label: '改进措施' },
  { key: 'standard', label: '课程标准执行情况' },
  { key: 'content', label: '课程教学效果' },
  { key: 'measures', label: '反思与改进措施' },
  { key: 'closing', label: '总结结尾' },
];

export const REPORT_TABLE_COLUMNS = [
  { key: 'className', label: '班级' },
  { key: 'count', label: '人数' },
  { key: 'highest', label: '最高分' },
  { key: 'lowest', label: '最低分' },
  { key: 'avg', label: '平均分' },
  { key: 'highScore', label: '85~100分人数' },
  { key: 'excellentRate', label: '优秀率' },
  { key: 'passRate', label: '及格率' },
  { key: 'band0', label: '不及格' },
  { key: 'band1', label: '60-69' },
  { key: 'band2', label: '70-79' },
  { key: 'band3', label: '80-89' },
  { key: 'band4', label: '90分以上' },
];

const KEY_LABELS = new Map(REPORT_DATA_FIELDS.map((field) => [field.key, field.label]));
const COLUMN_LABELS = new Map(REPORT_TABLE_COLUMNS.map((column) => [column.key, column.label]));
const BLOCK_TYPES = new Set(REPORT_BLOCK_TYPES.map((block) => block.type));
const CONCLUSION_KEYS = new Set(COMPREHENSIVE_CONCLUSION_KEYS.map((item) => item.key));
const MAX_TEXT = 4000;
const MAX_BLOCKS = 60;
const MAX_ITEMS = 30;

const clean = (value, limit = MAX_TEXT) => String(value ?? '').slice(0, limit);
const clone = (value) => JSON.parse(JSON.stringify(value));

const BAND_EXAM_COLUMNS = [
  { key: 'className', label: '班级' },
  { key: 'count', label: '人数' },
  { key: 'highest', label: '最高分' },
  { key: 'lowest', label: '最低分' },
  { key: 'avg', label: '平均分' },
  { key: 'band0', label: '不及格' },
  { key: 'band1', label: '60-69' },
  { key: 'band2', label: '70-79' },
  { key: 'band3', label: '80-89' },
  { key: 'band4', label: '90分以上' },
];
const BAND_COMPREHENSIVE_COLUMNS = [
  { key: 'className', label: '班级名称' },
  { key: 'highScore', label: '成绩分段人数<br>85~100分（含85分）' },
  { key: 'excellentRate', label: '优秀率' },
  { key: 'passRate', label: '及格率' },
  { key: 'count', label: '考试人数' },
];

const DEFAULT_TEMPLATES = {
  'exam-analysis': {
    kind: 'exam-analysis',
    name: '课程考核试卷分析表（默认）',
    title: '课程考核试卷分析表',
    meta: [
      { label: '学期', field: 'term' },
      { label: '课程名称', field: 'courseName' },
      { label: '考核名称', field: 'examTitle' },
      { label: '任课教师', field: 'teacher' },
      { label: '教学班级', field: 'classes' },
      { label: '成绩比例', field: '' },
      { label: '考试方式', field: '' },
      { label: '考试人数', field: 'count' },
    ],
    blocks: [
      { type: 'heading', text: '一、考试成绩统计' },
      { type: 'table', columns: BAND_EXAM_COLUMNS, showTotal: true, showPercentRow: true },
      { type: 'heading', text: '二、命题分析' },
      {
        type: 'checks',
        items: [
          '1. 试题与教学大纲的要求　( )符合　( )基本符合　( )不符合',
          '2. 试题总量与教学大纲的要求　( )偏多　( )适中　( )偏少',
          '3. 考题难易度与教学大纲的要求　( )偏难　( )适中　( )偏易',
          '4. 考题覆盖面与教学大纲的要求　( )覆盖大纲要求的80%以上　( )覆盖60%~80%　( )覆盖60%以下',
          '5. 题型结构是否合理　( )合理　( )较合理　( )不合理',
        ],
      },
      { type: 'heading', text: '三、试卷情况分析' },
      { type: 'paragraph', field: 'analysis' },
      { type: 'blank' },
      { type: 'heading', text: '四、改进措施' },
      { type: 'paragraph', field: 'suggestion' },
      { type: 'blank' },
      {
        type: 'sign',
        items: [
          '任课教师签名：____________　日期：____年__月__日',
          '　　教研室主任签名：____________　日期：____年__月__日',
        ],
      },
      {
        type: 'note',
        text: '注：1. 试题量中的“适中”是指中等水平的学生在90分钟左右答完试卷；2. 考题难易度中的“适中”是指卷面平均成绩在75左右；3. 题型结构是否合理中的“较合理”是指题型中主、客观题和综合分析应用类题型基本符合本课程的教学要求。\n本表一式三份，一份用于教务处存档，另一份学院存档，第三份随试卷存档。',
      },
    ],
  },
  'comprehensive-test': {
    kind: 'comprehensive-test',
    name: '课程综合测试试卷分析报告（默认）',
    title: '课程综合测试试卷分析报告',
    meta: [
      { label: '学期', field: 'term' },
      { label: '课程名称', field: 'courseName' },
      { label: '考核名称', field: 'examTitle' },
      { label: '教师姓名', field: 'teacher' },
    ],
    blocks: [
      { type: 'table', columns: BAND_COMPREHENSIVE_COLUMNS, showTotal: true, showPercentRow: false },
      { type: 'heading', text: '综合测试试题评价' },
      { type: 'conclusions', items: clone(COMPREHENSIVE_CONCLUSION_KEYS) },
      { type: 'blank' },
      {
        type: 'sign',
        items: ['任课教师签名：____________', '　　日期：____年__月__日'],
      },
    ],
  },
  'teaching-summary': {
    kind: 'teaching-summary',
    name: '课程教学总结（默认）',
    title: '课程教学总结',
    meta: [
      { label: '学期', field: 'term' },
      { label: '课程名称', field: 'courseName' },
      { label: '考核名称', field: 'examTitle' },
      { label: '教师姓名', field: 'teacher' },
      { label: '专业/班级', field: 'classes' },
      { label: '统计人数', field: 'count' },
    ],
    blocks: [
      { type: 'heading', text: '1. 课程标准执行情况说明' },
      { type: 'paragraph', field: 'standard' },
      { type: 'heading', text: '二. 课程教学效果（从教学内容的安排、采用的教学方法手段、课程理论与实践课时安排、所选用教材）总结' },
      { type: 'paragraph', field: 'content' },
      { type: 'heading', text: '三. 反思与改进措施' },
      { type: 'paragraph', field: 'measures' },
      { type: 'paragraph', field: 'closing' },
    ],
  },
};

/** Return an editable copy of the built-in default for one kind. */
export function defaultReportTemplate(kind) {
  const base = DEFAULT_TEMPLATES[kind] ?? DEFAULT_TEMPLATES['exam-analysis'];
  return { schemaVersion: REPORT_TEMPLATE_SCHEMA, id: '', ...clone(base) };
}

/** Sanitise and clamp a user-supplied template definition. */
export function normalizeReportTemplate(input = {}) {
  if (!input || typeof input !== 'object') throw Object.assign(new Error('模板配置无效'), { code: 'bad-template' });
  const kind = REPORT_KINDS.includes(input.kind) ? input.kind : 'exam-analysis';
  const base = defaultReportTemplate(kind);
  const name = clean(input.name ?? base.name, 80).trim() || base.name;
  const title = clean(input.title ?? base.title, 120).trim() || base.title;
  const meta = Array.isArray(input.meta) && input.meta.length > 0
    ? input.meta.slice(0, 24).map((item) => {
      const field = clean(item?.field, 40);
      return {
        label: clean(item?.label ?? KEY_LABELS.get(field) ?? '', 40),
        field: KEY_LABELS.has(field) ? field : '',
      };
    })
    : base.meta;
  const blocks = Array.isArray(input.blocks) && input.blocks.length > 0
    ? input.blocks.slice(0, MAX_BLOCKS).map((raw) => normalizeBlock(raw)).filter(Boolean)
    : base.blocks;
  return {
    schemaVersion: REPORT_TEMPLATE_SCHEMA,
    id: clean(input.id, 80),
    name,
    kind,
    title,
    updatedAt: clean(input.updatedAt, 40),
    meta,
    blocks: blocks.length > 0 ? blocks : base.blocks,
  };
}

function normalizeBlock(raw) {
  if (!raw || typeof raw !== 'object' || !BLOCK_TYPES.has(raw.type)) return null;
  const type = raw.type;
  if (type === 'heading' || type === 'note' || type === 'paragraph') {
    const block = { type, text: clean(raw.text, MAX_TEXT) };
    if (type === 'paragraph') {
      const field = clean(raw.field, 40);
      if (field) block.field = KEY_LABELS.has(field) ? field : '';
    }
    return block;
  }
  if (type === 'blank') return { type };
  if (type === 'table') {
    const columns = Array.isArray(raw.columns) ? raw.columns.slice(0, 16).map((col) => ({
      key: COLUMN_LABELS.has(col?.key) ? col.key : 'className',
      label: clean(col?.label ?? COLUMN_LABELS.get(col?.key) ?? '', 80),
    })) : clone(BAND_EXAM_COLUMNS);
    return {
      type,
      columns: columns.length > 0 ? columns : clone(BAND_EXAM_COLUMNS),
      showTotal: raw.showTotal !== false,
      showPercentRow: raw.showPercentRow === true,
    };
  }
  if (type === 'checks') {
    return {
      type,
      items: Array.isArray(raw.items) ? raw.items.slice(0, MAX_ITEMS).map((item) => clean(item, 400)) : [],
    };
  }
  if (type === 'conclusions') {
    const items = Array.isArray(raw.items) ? raw.items.slice(0, MAX_ITEMS).map((item) => ({
      key: CONCLUSION_KEYS.has(item?.key) ? item.key : 'difficulty',
      label: clean(item?.label ?? '', 120),
    })) : clone(COMPREHENSIVE_CONCLUSION_KEYS);
    return { type, items };
  }
  if (type === 'sign') {
    return {
      type,
      items: Array.isArray(raw.items) ? raw.items.slice(0, 8).map((item) => clean(item, 200)) : [],
    };
  }
  return null;
}

const bandOf = (stats, label) => (stats?.bands ?? []).find((band) => band.label === BAND_MAP[label])?.count ?? 0;

function columnValue(key, stats, item) {
  switch (key) {
    case 'className': return item?.className || '未填班级';
    case 'count': return stats?.count ?? 0;
    case 'highest': return stats?.highest ?? 0;
    case 'lowest': return stats?.lowest ?? 0;
    case 'avg': return stats?.avg ?? 0;
    case 'excellentRate': return `${stats?.excellentRate ?? 0}%`;
    case 'passRate': return `${stats?.passRate ?? 0}%`;
    case 'highScore': return highScoreCount(stats);
    case 'band0': return bandOf(stats, '不及格');
    case 'band1': return bandOf(stats, '60-69');
    case 'band2': return bandOf(stats, '70-79');
    case 'band3': return bandOf(stats, '80-89');
    case 'band4': return bandOf(stats, '90分以上');
    default: return '';
  }
}

/** Compute all bindable values from one exam's selected class grade books. */
export function buildReportContext({
  courseName = '', term = '', teacher = '', examTitle = '', items = [], combined, remarks = {},
} = {}) {
  const total = combined ?? combineGradeStats(items);
  const classes = [...new Set(items.map((item) => item.className).filter(Boolean))].join('、');
  const weak = total.knowledge?.[0];
  const weakList = (total.knowledge ?? []).slice(0, 3);
  const weakText = weakList
    .map((k) => `「${k.name}」（得分率 ${k.rate}%）`).join('、')
    || '逐题得分数据暂缺，需结合试卷实际作答情况补充';
  const lowClasses = items.filter((item) => (item.stats?.passRate ?? 0) < 70)
    .map((item) => item.className || '未填班级');
  const conclusionPassed = remarks.conclusion && typeof remarks.conclusion === 'object' ? remarks.conclusion : {};
  const fallbackConclusion = buildComprehensiveConclusion({ courseName, examTitle, items, combined: total });
  const conclusions = {
    difficulty: conclusionPassed.difficulty || remarks.evaluation || fallbackConclusion.difficulty,
    coverage: conclusionPassed.coverage || fallbackConclusion.coverage,
    quantity: conclusionPassed.quantity || fallbackConclusion.quantity,
    mastery: conclusionPassed.mastery || fallbackConclusion.mastery,
    measures: conclusionPassed.measures || remarks.suggestion || fallbackConclusion.measures,
  };
  const sections = remarks.summarySections && typeof remarks.summarySections === 'object' ? remarks.summarySections : {};
  return {
    items,
    total,
    conclusions,
    fields: {
      term: term || '____学年第__学期',
      courseName: courseName || '—',
      teacher: teacher || '____',
      examTitle: examTitle || '—',
      classes: classes || '____',
      count: `${total.count} 人`,
      avg: total.avg,
      highest: total.highest,
      lowest: total.lowest,
      passRate: `${total.passRate}%`,
      excellentRate: `${total.excellentRate}%`,
      weak: weak?.name || '____',
      analysis: remarks.analysis || (weak
        ? `本次${examTitle || '考核'}共 ${total.count} 人参加，平均 ${total.avg} 分，及格率 ${total.passRate}%，优秀率 ${total.excellentRate}%。从逐题得分看，薄弱知识点集中在「${weak.name}」（平均得分率 ${weak.rate}%），需在后续教学中加强讲解与练习。`
        : `本次${examTitle || '考核'}共 ${total.count} 人参加，平均 ${total.avg} 分，及格率 ${total.passRate}%，优秀率 ${total.excellentRate}%。请结合各班分数段分布与试卷实际作答情况补充分析。`),
      suggestion: remarks.suggestion || (weak
        ? `1、针对「${weak.name}」等薄弱知识点安排专题讲评与针对性练习；\n2、结合实际案例强化知识应用，持续跟踪各班成绩变化。`
        : '1、针对失分较多的题型安排讲评与强化训练；\n2、结合平时实践与案例训练，强化知识点的实际应用能力。'),
      standard: sections.standard || `本学期《${courseName || '____'}》课程共计____课时，其中理论教学____课时、实践教学____课时，严格按照课程标准执行教学进度。本次统计覆盖${classes || '____'}共 ${total.count} 人，平均分 ${total.avg} 分，及格率 ${total.passRate}%，优秀率 ${total.excellentRate}%，整体教学进度与既定计划基本吻合。`,
      content: sections.content || [
        `1. 教学内容安排方面：课程体系由浅入深，学生对基础内容的接受度较好；${weakList.length ? `从成绩看，${weakText}为相对薄弱点，需在后续教学中加强讲解与练习。` : '请结合课堂反馈补充教学内容安排效果。'}`,
        '2. 教学方法与手段方面：采用案例驱动、课堂演示与分层练习等方式组织教学，建议结合在线平台跟踪课后练习完成质量，缩小学生自主练习深度的差距。',
        `3. 理论与实践课时安排方面：理论与实践课时配比____:____，建议结合本课程实践性要求及${lowClasses.length ? `及格率偏低班级（${lowClasses.join('、')}）的` : ''}成绩分布，适度增加综合实训环节。`,
        '4. 选用教材方面：所选教材基本满足教学需求，针对${weakText}建议补充生活化案例与简化示例，降低理解门槛。',
        '总体来看，学生对基础与核心概念的掌握达到预期，但在高阶应用与复杂场景编码方面仍有较大提升空间。',
      ].join('\n'),
      measures: sections.measures || [
        `1. 加强前期基础夯实：针对${lowClasses.length ? `及格率偏低的${lowClasses.join('、')}及` : ''}基础薄弱学生，增设阶段性小测与作业面批，确保进入进阶内容前具备扎实基础。`,
        `2. 优化进阶内容过渡设计：对${weakText}设计阶梯式教学路径，从简单示例逐步过渡到综合应用，并课前提供预习微视频。`,
        '3. 增加实践实训比重：将部分理论讲授前置为线上自学任务，腾出课堂时间用于现场实战与小组协作项目。',
        '4. 引入项目化教学：尝试以贯穿课程的综合项目为主线，让各阶段知识点在真实情境中落地，提升综合应用能力。',
        '5. 强化课后练习与答疑机制：增设固定时间线上答疑与作业反馈，及时发现并弥补薄弱环节。',
      ].join('\n'),
      closing: `通过以上改进措施，力争在下一学期进一步提升教学质量，使学生在《${courseName || '____'}》课程中既打下扎实的理论基础，又具备较强的实践应用能力，为后续专业课程和就业实践奠定良好根基。`,
    },
  };
}

const inline = (text) => escapeXml(text ?? '').replace(/\n/g, '<br>');
const paragraphs = (text) => String(text ?? '').split(/\r?\n+/).map((line) => line.trim())
  .filter(Boolean).map((line) => `<p>${escapeXml(line)}</p>`).join('');

function interpolate(text, context, blank) {
  const source = clean(text, MAX_TEXT);
  return source.replace(/\{\{\s*([a-zA-Z]+)\s*\}\}/g, (_match, key) => {
    if (blank) return '____';
    return String(context.fields[key] ?? '');
  });
}

function tableHtml(block, context, blank) {
  const columns = block.columns ?? [];
  const head = `<thead><tr>${columns.map((col) => `<th>${String(col.label ?? COLUMN_LABELS.get(col.key) ?? '')}</th>`).join('')}</tr></thead>`;
  const bodyRows = blank
    ? `<tr>${columns.map(() => '<td>____</td>').join('')}</tr>`
    : context.items.map((item) => `<tr>${columns.map((col) => `<td>${escapeXml(columnValue(col.key, item.stats, item))}</td>`).join('')}</tr>`).join('');
  const totalRow = block.showTotal === false ? '' : `<tr class="total">${columns.map((col, index) => {
    if (index === 0) return `<th>${blank ? '合计' : escapeXml(columnValue(col.key, context.total, { className: '合计' }))}</th>`;
    return `<th>${blank ? '____' : escapeXml(columnValue(col.key, context.total, { className: '合计' }))}</th>`;
  }).join('')}</tr>`;
  const shareText = blank ? '及格率 ____%　优秀率 ____%' : `及格率 ${context.total.passRate}%　优秀率 ${context.total.excellentRate}%`;
  const fullBands = ['band0', 'band1', 'band2', 'band3', 'band4'].every((key) => columns.some((col) => col.key === key));
  const percentRow = block.showPercentRow && columns.length > 1
    ? (fullBands && columns.length === 10
      ? `<tr class="total"><td>合计百分比</td><td colspan="4">${shareText}</td>${BAND_LABELS.map((label) => `<td>${blank ? '____' : `${Math.round(bandOf(context.total, label) / (context.total.count || 1) * 1000) / 10}%`}</td>`).join('')}</tr>`
      : `<tr class="total"><td>合计百分比</td><td colspan="${columns.length - 1}">${shareText}</td></tr>`)
    : '';
  return `<table class="data">${head}<tbody>${bodyRows}${totalRow}${percentRow}</tbody></table>`;
}

/** Render the HTML body of a template (used for both PDF preview and Word export). */
export function renderReportBody(template, context, { blank = false } = {}) {
  const tpl = normalizeReportTemplate(template);
  const metaCells = [];
  for (const item of tpl.meta) {
    const value = blank || !item.field ? '____' : String(context.fields[item.field] ?? '');
    metaCells.push(item.label, value);
  }
  const parts = [`<h1>${escapeXml(tpl.title)}</h1>`];
  if (metaCells.length > 0) parts.push(reportMetaTable([metaCells]));
  for (const block of tpl.blocks) {
    if (block.type === 'heading') parts.push(`<h2>${escapeXml(block.text)}</h2>`);
    else if (block.type === 'paragraph') {
      const text = block.field ? (blank ? '____' : String(context.fields[block.field] ?? '')) : interpolate(block.text, context, blank);
      parts.push(block.field && !blank ? paragraphs(text) : `<p>${inline(text)}</p>`);
    } else if (block.type === 'table') parts.push(tableHtml(block, context, blank));
    else if (block.type === 'checks') parts.push(`<ul class="checks">${block.items.map((line) => `<li>${escapeXml(line)}</li>`).join('')}</ul>`);
    else if (block.type === 'conclusions') {
      parts.push(block.items.map((item) => `<div class="conclusion"><p>${escapeXml(item.label)}：${blank ? '____' : escapeXml(context.conclusions[item.key] ?? '')}</p></div>`).join('\n'));
    } else if (block.type === 'blank') parts.push('<div class="blank"></div>');
    else if (block.type === 'sign') parts.push(`<div class="sign">${block.items.map((line) => `<span>${escapeXml(line)}</span>`).join('')}</div>`);
    else if (block.type === 'note') parts.push(`<p class="note">${inline(block.text)}</p>`);
  }
  return parts.join('\n');
}

/** Render a complete standalone HTML document from a template definition. */
export function renderReportHtml(template, context, options = {}) {
  const tpl = normalizeReportTemplate(template);
  return `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><title>${escapeXml(tpl.title)}</title><style>${SCHOOL_REPORT_CSS}</style></head><body>\n${renderReportBody(tpl, context, options)}\n</body></html>`;
}

/** Metadata exposed to the designer UI so client and server share one vocabulary. */
export function reportTemplateCatalog() {
  return {
    schemaVersion: REPORT_TEMPLATE_SCHEMA,
    kinds: REPORT_KINDS,
    fields: REPORT_DATA_FIELDS,
    tableColumns: REPORT_TABLE_COLUMNS,
    blockTypes: REPORT_BLOCK_TYPES,
    conclusions: COMPREHENSIVE_CONCLUSION_KEYS,
    defaults: Object.fromEntries(REPORT_KINDS.map((kind) => [kind, defaultReportTemplate(kind)])),
  };
}
