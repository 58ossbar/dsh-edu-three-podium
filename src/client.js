/** Client half of the lesson workbench bundle.
 *
 * Built with esbuild into dist/client.js. 
equire('react') is the module
 * table's React, handed in by the loader — React is never bundled.
 */
import { createRichText } from './RichText.js';
import { articleAnimCss, articleTemplateCss } from '../lib/article-format.js';
import { sanitizeRichHtml } from '../lib/sanitize.js';
import { passwordStrength } from '../lib/password-strength.js';
import { marked } from 'marked';
import { MAX_NUMBERED_DEPTH, nodeDepth, nodeNumbers, numberedLabel } from '../lib/numbering.js';
import { CLASS_COLORS, classProgress, classProgressHours, sequenceMetrics } from '../lib/teaching-progress.js';
import { courseHours, nodeHours } from '../lib/hours.js';
import { renderMathHtml, renderMathInHtml, hasMath, escapeHtml, MATH_PALETTE, MATH_TEMPLATES } from '../lib/math.js';
import { parseQuestionText } from '../lib/question-import.js';
import { KATEX_CSS, katexCssFor } from '../lib/katex-style.js';
import { mindmapLayout, mindmapTruncate, mindmapClassBadges, mindmapFitView, mindmapFocusView } from '../lib/mindmap.js';

export function factory(require) {
    const React = require('react');
    const h = React.createElement;
    const { useCallback, useContext, useEffect, useMemo, useRef, useState } = React;
    const ThemeContext = React.createContext('light');
    const RichText = createRichText(React);
    const PANEL_ID = 'lesson-workbench';
    const STATUS = {
      empty: { label: '未开始', tone: 'idle' },
      draft: { label: '草稿', tone: 'draft' },
      reviewed: { label: '已审', tone: 'done' },
      exported: { label: '已导出', tone: 'exported' }
    };
    const NEXT_STATUS = { empty: 'draft', draft: 'reviewed', reviewed: 'reviewed', exported: 'reviewed' };
    const KIND_GLYPH = { plan: '课', taskbook: '务', lessonplan: '案', case: '例', guide: '导', assessment: '考' };
    const TEXT = {
      brand: '三尺讲台',
      newCourse: '新建课程',
      refresh: '刷新',
      welcome: '还没有课程',
      welcomeHint: '一门课从骨架开始：选一个规范包，章节、课时与四类产出都会按它的形状长出来。',
      startFromPack: '从规范包建课',
      startFromPackHint: '本科理论课 / 高职项目化 / 实训实践课',
      pasteOutline: '粘贴大纲自动拆骨架',
      openExisting: '打开已有课程',
      skeleton: '骨架',
      pickCourse: '从左侧选择一门课程',
      freeArtifacts: '课程级产出',
      noArtifacts: '这个节点还没有产出',
      noArtifactsHint: '下面挑一种开始写。',
      selectArtifact: '选中一个产出，在右侧编辑',
      auto: '由骨架自动生成',
      orphaned: '超出学时',
      saving: '保存中…',
      saved: '已保存',
      unsaved: '未保存',
      addRow: '+ 加一行',
      removeRow: '删',
      cancel: '取消',
      create: '创建'
    };
    const PREF_KEY = 'lw.preferences.v1';
    const SEC_ACTION_LABEL = {
      backup: '打包备份',
      'backup:quick': '保存到备份目录',
      'backupdir:set': '更改备份位置',
      'backupdir:open': '打开备份目录',
      backupcourse: '导出课程包',
      restorebackup: '恢复备份',
      importedimport: '导入课程包',
      importedadopt: '采用共享课程',
      delete: '删除课程',
      purge: '彻底删除课程',
      reveal: '打开文件夹',
      gradebookdelete: '删除成绩表',
      'ai-conclusion': 'AI 成绩分析',
      'security-settings': '更改安全设置',
    };
    const SEC_RESULT_LABEL = { ok: '成功', failed: '失败', blocked: '已拦截', sent: '已发送' };
    const THEMES = [
      {
        key: 'light', label: '浅色 (Light)', dark: false,
        desc: '干净通透的中性浅色，清爽百搭，日常备课首选',
        p: { bg: '#f5f7fb', surface: '#ffffff', field: '#ffffff', soft: '#eef2f8', line: '#dfe5ef', text: '#16233a', muted: '#5b6b82', accent: '#2f6feb', accentInk: '#ffffff', scheme: 'light' }
      },
      {
        key: 'dark', label: '深色 (Dark)', dark: true,
        desc: '与 DeepSeek Harness 深色一致的黑灰配色，夜间或投屏更专注',
        p: { bg: '#151517', surface: '#232324', field: '#2c2c2e', soft: '#353638', line: '#ffffff1f', text: '#f9fafb', muted: '#adb2b8', accent: '#f9fafb', accentInk: '#151517', scheme: 'dark' }
      },
      {
        key: 'wechat', label: '微信绿 (WeChat)', dark: false,
        desc: '清爽明快的微信绿，亲切自然，适合日常课件展示',
        p: { bg: '#f2faf5', surface: '#fdfffe', field: '#ffffff', soft: '#e3f5ea', line: '#c9e8d6', text: '#163024', muted: '#4f7761', accent: '#0b8043', accentInk: '#ffffff', scheme: 'light' }
      },
      {
        key: 'campus', label: '校园 (Campus)', dark: false,
        desc: '暖纸配学院赭，温润克制，久读不累',
        p: { bg: '#f5f1e8', surface: '#fffdf7', field: '#fffefa', soft: '#ebe3d3', line: '#d8cdb8', text: '#30291f', muted: '#6d6251', accent: '#8c5828', accentInk: '#ffffff', scheme: 'light' }
      },
      {
        key: 'blue', label: '蓝色 (Blue)', dark: false,
        desc: '清透雾蓝配钴蓝，理性清爽，通用备课首选',
        p: { bg: '#edf2fb', surface: '#fbfdff', field: '#ffffff', soft: '#e3ecfa', line: '#cfddf2', text: '#182a46', muted: '#566c92', accent: '#2458c4', accentInk: '#ffffff', scheme: 'light' }
      },
      {
        key: 'red', label: '红色 (Red)', dark: false,
        desc: '宣纸底配朱砂红，庄重明快，适合专题教学',
        p: { bg: '#fbf2f0', surface: '#fffbf9', field: '#ffffff', soft: '#f6e3df', line: '#eacdc7', text: '#3d2421', muted: '#875f59', accent: '#b52b2b', accentInk: '#ffffff', scheme: 'light' }
      }
    ];
    const LEGACY_THEME_MAP = {
      native: 'light', sggreen: 'wechat', mint: 'wechat',
      cream: 'campus', claude: 'campus', song: 'campus', gazette: 'campus', eink: 'campus',
      glass: 'blue', aqua: 'blue', mica: 'blue', bit8: 'dark', blueprint: 'dark', riso: 'red'
    };
    const themeCss = THEMES.map((item) => {
      const p = item.p;
      return `.lw-root[data-lw-theme='${item.key}'] { --lw-bg:${p.bg}; --lw-surface:${p.surface}; --lw-field:${p.field}; --lw-soft:${p.soft}; --lw-line:${p.line}; --lw-text:${p.text}; --lw-muted:${p.muted}; --lw-accent:${p.accent}; --lw-accent-ink:${p.accentInk}; color-scheme:${p.scheme}; }`;
    }).join('\n');
    // 深色主题的班级色板对齐宿主暗色 token，避免总览出现固定亮蓝；其余主题保持原色板不变。
    const DARK_CLASS_COLORS = ['#f9fafb', '#7aaaff', '#6ee7b7', '#fbbf24', '#c4b5fd', '#fb7185', '#67e8f9', '#bef264'];
    const classColor = (theme, index) => {
      const palette = theme === 'dark' ? DARK_CLASS_COLORS : CLASS_COLORS;
      return palette[index % palette.length];
    };
    const FONTS = [
      { key: 'yahei', label: '微软雅黑 (Microsoft YaHei)', stack: '"Microsoft YaHei", "PingFang SC", "Noto Sans CJK SC", sans-serif', desc: '系统自带、清晰稳重，投屏与打印最稳妥' },
      { key: 'sourcehan', label: '思源黑体 (Source Han Sans)', stack: '"Source Han Sans SC", "Source Han Sans CN", "Noto Sans CJK SC", "Microsoft YaHei", sans-serif', desc: '开源专业黑体，字面匀称，长文阅读舒适' },
      { key: 'harmony', label: '鸿蒙字体 (HarmonyOS Sans)', stack: '"HarmonyOS Sans SC", "HarmonyOS Sans", "MiSans", "Microsoft YaHei", sans-serif', desc: '现代轻盈，屏幕显示通透清爽' },
      { key: 'alibaba', label: '阿里普惠体 (Alibaba PuHuiTi)', stack: '"Alibaba PuHuiTi 3.0", "Alibaba PuHuiTi", "Alibaba PuHuiTi 2.0", "Microsoft YaHei", sans-serif', desc: '圆润亲和，课堂氛围更轻松' }
    ];
    const LEGACY_FONT_MAP = {
      system: 'yahei', youyuan: 'yahei', poster: 'yahei', retro98: 'yahei',
      songkai: 'sourcehan', fangsong: 'sourcehan', serif: 'sourcehan', modern: 'sourcehan'
    };
    const LEVEL_OPTIONS = ['小学', '初中', '高中', '本科', '高职', '中职', '研究生', '企业'];
    const GUIDE_STEPS = [
      {
        title: '从一门课开始',
        subtitle: '课程骨架是所有备课资料的目录，数据全在本机。',
        bullets: [
          '点左侧「三尺讲台」进入工作台，新建课程时选本科理论课、高职项目化或实训实践课规范包。',
          '章／节／知识点、项目／任务／子任务、实训三级结构自动编号，也可粘贴教材目录生成骨架。',
          '设好「开学日期」，学期与作业「第 N 周」截止日会自动换算。'
        ],
        tip: '已有课程会从本机数据目录自动读取，不需要登录或联网。'
      },
      {
        title: '活教材与教学预览',
        subtitle: '左边教材树、右边节点正文，一节一节把课上活。',
        bullets: [
          '正文支持富文本、6 套排版模板、块级动画、重点★与学时；可导入 Word/PPT/Markdown/TXT/HTML，导出 Word/Markdown/HTML。',
          '点「思维导图」按同一棵教材树展开知识结构，显示编号、学时、资料与各班进度色点，可导出 SVG/PNG/PDF/Markdown 大纲。',
          '点「教学预览」全屏投屏：书页翻页切换、字号档位、荧光笔批注、动画重播，Esc 退出。'
        ],
        tip: '思维导图与教材树同源，不另存第二套目录；改名、增删、调序与学时实时同步。'
      },
      {
        title: '资料库、模板库与白板',
        subtitle: '课件、教案、本校模板集中管理，引用不会断。',
        bullets: [
          '资料库按分类管理文件，支持显示名重命名、批量移动复制与「另存为」；同名文件不允许重复上传。',
          '节点可引用资料库文件，改一次到处是新的；资料库 .md/.txt 可「另存为 PDF」，无需安装 Markdown 软件。',
          '跨课程「模板库」存放本校 Word 模板，可「用于本课」；内置白板板书可保存 PNG 进资料库。'
        ],
        tip: '资料重命名或移动只改元数据、不动磁盘文件，课程里的引用仍然有效。'
      },
      {
        title: '多班进度、作业与试卷',
        subtitle: '一个老师带多个班，进度、作业、试卷都能按班管理。',
        bullets: [
          '添加授课班级后，右键节点标记「讲到这里」，总览按学时统计已讲／总学时与下一站，树上显示各班色条。',
          '作业库五种题型、多班布置与相对截止日，支持批量录题与 LaTeX 公式（Word 导出为原生可编辑公式）。',
          '试卷库可从正文 AI 组卷、题目与选项乱序、安排考试；学生版与教师版分开预览与导出。'
        ],
        tip: '不做学生端与在线提交批改：作业和试卷以文件出口交付，成绩从学习通／雨课堂导回本地统计。'
      },
      {
        title: '文件出口：PDF 与超星学习通',
        subtitle: '备好的材料直接变成可打印、可导入的文件。',
        bullets: [
          '作业库／试卷库与资料库 Markdown 可「打印 / 另存 PDF」直接生成同名 PDF，公式与试卷装订线一并保留。',
          '「超星导入」按学习通「智能导入」推荐格式生成 docx / txt 或复制导入文本，自动排题号、题型、答案、解析、知识点与分值。',
          '正文还支持 Word / Markdown / HTML 导出；单次导入超星上限 1000 题，超出会提示分批。'
        ],
        tip: '不连接超星账号或接口，所有文件都在本机生成后手动上传。'
      },
      {
        title: '成绩分析与期末学校材料',
        subtitle: '把学习通／雨课堂导出的成绩表带回来，自动汇总成学校材料。',
        bullets: [
          '三步向导：导入各班 .xls/.xlsx/.csv 成绩表 → 核对统计（分数段、及格率、逐题难度与区分度、薄弱知识点）→ 生成报告。',
          '由成绩生成三份学校材料：「课程考核试卷分析表」「课程综合测试试卷分析报告」「课程教学总结」，可导出 HTML/Word。',
          '「AI 分析生成结论」给出 5 项结论，未配置模型自动回退本地；模板库「设计报告模板」可按本校字段定制并自动填充。'
        ],
        tip: '「设置」面板可切换主题/字体与安全、备份目录；安全设置支持打码、导出脱敏、发给 AI 前脱敏与成绩明细本机加密。'
      },
      {
        title: '用备课模式交给 Agent',
        subtitle: '想让 Agent 基于本机资料备课，在 DSH 左上角模式下拉选「备课模式」。',
        bullets: [
          '在对话里说：“拿《数据结构》最新数据，给我第 2 章《线性表》的教学实施方案草稿”。',
          'Agent 通过 lesson_workbench 与 /lesson 读取本机课程、教材、作业、试卷、资料与本校模板，离线、本地优先。',
          '默认先给草稿，确认后再写入；带 baseRevision 冲突保护，写入前自动留快照。'
        ],
        tip: '备课模式专用 persona 与技能包不联网找资料，且不能修改安全设置与学校报告模板。'
      },
      {
        title: '备份、迁移与课程包',
        subtitle: '教师自己的资料，要能带得走、发得出、收得回。',
        bullets: [
          '「备份 / 恢复」支持整机或选定课程，必须设置密码加密为 .dshbak（AES-256-GCM）；备份目录可指向云盘客户端同步文件夹。',
          '课程包用于同事间交换，含 manifest、changelog 与导入校验，同样必须加密；导入后作为参考包查看，一键采用为「我的课程」即可自由编辑并标明来源。',
          '发给学生用「导出学生版课程包」：加密前递归剥离题库答案／解析／评分点／知识点，学生只能看教材、做练习。',
          '版本快照可在覆盖前手动留存，删除的课程在回收站保留 30 天。'
        ],
        tip: '整机备份与课程包强制加密，恢复/导入时需输入同一密码；旧明文 zip 仅作历史兼容读取。'
      }
    ];
    function readPreferences() {
      const fallback = { theme: 'light', font: 'yahei', guideSeen: false };
      try {
        const saved = JSON.parse(localStorage.getItem(PREF_KEY) ?? '{}');
        const theme = THEMES.some((item) => item.key === saved.theme)
          ? saved.theme
          : LEGACY_THEME_MAP[saved.theme] ?? fallback.theme;
        const font = FONTS.some((item) => item.key === saved.font)
          ? saved.font
          : LEGACY_FONT_MAP[saved.font] ?? fallback.font;
        return { ...fallback, ...saved, theme, font };
      } catch {
        return fallback;
      }
    }
    const SETTINGS_TABS = [
      { key: 'theme', label: '主题设置', icon: 'settings' },
      { key: 'security', label: '安全设置', icon: 'shield' },
      { key: 'backup', label: '备份设置', icon: 'backup' }
    ];
    function SettingsDialog({ tab, onTab, prefs, onPrefs, onClose, call, onBackup, onNotice }) {
      const current = SETTINGS_TABS.find((item) => item.key === tab) ?? SETTINGS_TABS[0];
      const [backupInfo, setBackupInfo] = useState(null);
      const [backupDirDraft, setBackupDirDraft] = useState('');
      const [backupKeepDraft, setBackupKeepDraft] = useState('10');
      const [backupBusy, setBackupBusy] = useState(false);
      const [backupError, setBackupError] = useState('');
      const [backupSaved, setBackupSaved] = useState(false);
      const loadBackupInfo = useCallback(async () => {
        try {
          const result = await call('backupdir', { op: 'get' });
          if (!result?.ok) {
            setBackupError(result?.message ?? '读取备份设置失败');
            return;
          }
          setBackupInfo(result.data);
          setBackupDirDraft(result.data.dir ?? '');
          setBackupKeepDraft(String(result.data.keep ?? 10));
          setBackupError('');
        } catch (failure) {
          setBackupError(failure?.message ?? '读取备份设置失败');
        }
      }, [call]);
      useEffect(() => {
        if (current.key === 'backup') void loadBackupInfo();
      }, [current.key, loadBackupInfo]);
      const saveBackupDir = async (overrideDir) => {
        setBackupBusy(true);
        setBackupError('');
        setBackupSaved(false);
        try {
          const result = await call('backupdir', {
            op: 'set',
            dir: overrideDir ?? backupDirDraft,
            keep: Number(backupKeepDraft) || 10
          });
          if (!result?.ok) {
            setBackupError(result?.message ?? '保存备份设置失败');
            return;
          }
          await loadBackupInfo();
          setBackupSaved(true);
          onNotice?.({ text: `备份目录已设为 ${result.data.dir}` });
        } finally {
          setBackupBusy(false);
        }
      };
      const openBackupDir = async () => {
        const result = await call('backupdir', { op: 'open' });
        if (!result?.ok) setBackupError(result?.message ?? '打开备份目录失败');
      };
      const [secInfo, setSecInfo] = useState(null);
      const [secEvents, setSecEvents] = useState([]);
      const [secBusy, setSecBusy] = useState(false);
      const [secError, setSecError] = useState('');
      const [secLogOpen, setSecLogOpen] = useState(false);
      const loadSecurityInfo = useCallback(async () => {
        try {
          const [info, log] = await Promise.all([
            call('security', { op: 'get' }),
            call('securitylog', { op: 'list' }),
          ]);
          if (info?.ok) setSecInfo(info.data);
          if (log?.ok) setSecEvents(log.data.events ?? []);
        } catch (failure) {
          setSecError(failure?.message ?? '读取安全设置失败');
        }
      }, [call]);
      useEffect(() => {
        if (current.key === 'security') void loadSecurityInfo();
      }, [current.key, loadSecurityInfo]);
      const setSecOption = async (patch) => {
        setSecBusy(true);
        setSecError('');
        try {
          const result = await call('security', { op: 'set', patch });
          if (!result?.ok) {
            setSecError(result?.message ?? '保存安全设置失败');
            return;
          }
          await loadSecurityInfo();
          onNotice?.({ text: '安全设置已更新' });
        } finally {
          setSecBusy(false);
        }
      };
      const clearSecLog = async () => {
        setSecBusy(true);
        try {
          await call('securitylog', { op: 'clear' });
          await loadSecurityInfo();
          onNotice?.({ text: '安全日志已清空' });
        } finally {
          setSecBusy(false);
        }
      };
      const secRow = (title, key, icon, desc) => {
        const on = !!secInfo?.[key];
        return h(
          'div',
          { className: 'lw-sec-row' },
          h('span', { className: 'lw-sec-ico', 'aria-hidden': 'true' }, h(LibIcon, { name: icon, size: 17, strokeWidth: 1.8 })),
          h(
            'div',
            { className: 'lw-sec-main' },
            h('div', { className: 'lw-sec-title' }, title),
            desc ? h('span', { className: 'lw-sec-info', title: desc, 'aria-label': desc }, 'i') : null
          ),
          h(
            'button',
            {
              type: 'button',
              role: 'switch',
              'aria-checked': on ? 'true' : 'false',
              'aria-label': title,
              title: on ? '已开启，点击关闭' : '已关闭，点击开启',
              className: `lw-sec-switch ${on ? 'lw-sec-switch-on' : ''}`,
              disabled: secBusy || !secInfo,
              onClick: () => void setSecOption({ [key]: !on })
            },
            h('span', { className: 'lw-sec-knob', 'aria-hidden': 'true' })
          )
        );
      };
      const activeTheme = THEMES.find((item) => item.key === prefs.theme) ?? THEMES[0];
      const themePreview = (item) => {
        const p = item.p;
        return h(
          'div',
          {
            className: 'lw-theme-preview',
            style: { background: p.bg, borderBottomColor: p.line }
          },
          h(
            'div',
            { className: 'lw-theme-pv-bar', style: { background: p.surface, borderBottomColor: p.line } },
            h('span', { className: 'lw-theme-pv-dot', style: { background: p.accent } }),
            h('span', { className: 'lw-theme-pv-dot', style: { background: p.line } }),
            h('span', { className: 'lw-theme-pv-dot', style: { background: p.line } }),
            h('span', { className: 'lw-theme-pv-search', style: { background: p.soft, borderColor: p.line } })
          ),
          h(
            'div',
            { className: 'lw-theme-pv-main' },
            h(
              'div',
              { className: 'lw-theme-pv-side', style: { background: p.soft, borderRightColor: p.line } },
              h('span', { style: { background: p.accent } }),
              h('span', { style: { background: p.muted, opacity: .45 } }),
              h('span', { style: { background: p.muted, opacity: .32 } }),
              h('span', { style: { background: p.muted, opacity: .32 } })
            ),
            h(
              'div',
              { className: 'lw-theme-pv-body' },
              h('div', { className: 'lw-theme-pv-line', style: { background: p.text, width: '58%' } }),
              h('div', { className: 'lw-theme-pv-line', style: { background: p.muted, width: '86%', opacity: .45 } }),
              h('div', { className: 'lw-theme-pv-line', style: { background: p.muted, width: '72%', opacity: .45 } }),
              h(
                'div',
                { className: 'lw-theme-pv-cards' },
                h('span', { style: { background: p.surface, borderColor: p.line } }),
                h('span', { style: { background: p.surface, borderColor: p.line } })
              ),
              h('div', { className: 'lw-theme-pv-btn', style: { background: p.accent, color: p.accentInk } }, '备课')
            )
          )
        );
      };
      const themeCard = (item) => {
        const on = prefs.theme === item.key;
        const match = String(item.label).match(/^(.*?)\s*\(([^)]+)\)$/);
        return h(
          'button',
          {
            key: item.key,
            type: 'button',
            className: `lw-theme-card ${on ? 'lw-theme-card-on' : ''}`,
            'aria-pressed': on ? 'true' : 'false',
            onClick: () => onPrefs({ theme: item.key })
          },
          themePreview(item),
          h(
            'div',
            { className: 'lw-theme-card-meta' },
            h(
              'div',
              { className: 'lw-theme-card-head' },
              h('span', { className: 'lw-theme-card-name' }, match ? match[1] : item.label),
              match ? h('span', { className: 'lw-theme-card-en' }, match[2].toUpperCase()) : null,
              on ? h('span', { className: 'lw-theme-card-check' }, '✓') : null
            ),
            h('div', { className: 'lw-theme-card-desc' }, item.desc)
          )
        );
      };
      const fontCard = (item) => {
        const on = prefs.font === item.key;
        return h(
          'button',
          {
            key: item.key,
            type: 'button',
            className: `lw-font-card ${on ? 'lw-font-card-on' : ''}`,
            'aria-pressed': on ? 'true' : 'false',
            onClick: () => onPrefs({ font: item.key })
          },
          h(
            'div',
            { className: 'lw-font-card-sample', style: { fontFamily: item.stack } },
            h('span', { className: 'lw-font-card-aa' }, 'Aa'),
            h('span', { className: 'lw-font-card-cn' }, '三尺讲台')
          ),
          h(
            'div',
            { className: 'lw-font-card-meta' },
            h('span', { className: 'lw-font-card-name' }, item.label),
            on ? h('span', { className: 'lw-font-card-check' }, '✓') : null
          ),
          h('div', { className: 'lw-font-card-desc' }, item.desc)
        );
      };
      return h(
        'div',
        { className: 'lw-mask', onMouseDown: onClose },
        h(
          'div',
          { className: 'lw-settings', onMouseDown: (event) => event.stopPropagation() },
          h(
            'div',
            { className: 'lw-settings-head' },
            h('span', { className: 'lw-settings-title' }, '设置'),
            h('span', { className: 'lw-grow' }),
            h('button', { className: 'lw-modal-close', title: '关闭', onClick: onClose }, '×')
          ),
          h(
            'div',
            { className: 'lw-settings-body' },
            h(
              'nav',
              { className: 'lw-settings-nav' },
              SETTINGS_TABS.map(
                (item) => h(
                  'button',
                  {
                    key: item.key,
                    className: `lw-settings-navcell ${current.key === item.key ? 'lw-settings-navcell-on' : ''}`,
                    onClick: () => onTab(item.key)
                  },
                  h(LibIcon, { name: item.icon, size: 15 }),
                  item.label
                )
              )
            ),
            h(
              'div',
              { className: 'lw-settings-content' },
              current.key === 'theme' ? h(
                'div',
                null,
                h(
                  'div',
                  { className: 'lw-theme-hero' },
                  h(
                    'div',
                    { className: 'lw-theme-hero-mark', style: { background: activeTheme.p.accent, color: activeTheme.p.accentInk } },
                    h(PodiumMark, { size: 18 })
                  ),
                  h(
                    'div',
                    { className: 'lw-theme-hero-copy' },
                    h('div', { className: 'lw-theme-hero-title' }, `当前主题 · ${activeTheme.label}`),
                    h('div', { className: 'lw-theme-hero-desc' }, activeTheme.desc)
                  ),
                  h('span', { className: 'lw-theme-hero-tag' }, activeTheme.dark ? '深色' : '浅色')
                ),
                h('div', { className: 'lw-theme-group-title', style: { marginTop: 2 } }, '界面主题'),
                h(
                  'div',
                  { className: 'lw-theme-grid' },
                  THEMES.map(themeCard)
                ),
                h(
                  'div',
                  { className: 'lw-settings-card', style: { marginTop: 18 } },
                  h('div', { className: 'lw-settings-card-title' }, '界面字体'),
                  h('div', { className: 'lw-settings-card-sub' }, '只改变工作台界面字体，导出的 Word/HTML 正文仍用文档自身字体；若本机未安装所选字体，会自动回退到微软雅黑 / 系统默认字体。'),
                  h(
                    'div',
                    { className: 'lw-font-grid' },
                    FONTS.map(fontCard)
                  )
                ),
                h('div', { className: 'lw-settings-note' }, '主题与字体保存在本机，改完立即生效，下次打开保持；不影响 DSH 宿主全局主题。')
              ) : current.key === 'backup' ? h(
                'div',
                null,
                h(
                  'div',
                  { className: 'lw-settings-card' },
                  h('div', { className: 'lw-settings-card-title' }, '本地备份目录'),
                  h('div', { className: 'lw-settings-card-sub' }, '加密备份包直接写到这里。把它设为阿里云盘、腾讯云盘、华为云盘或坚果云等客户端的同步文件夹，即可自动上云、在手机查看；插件不登录网盘账号、不上传明文。'),
                  h('input', {
                    className: 'lw-input',
                    placeholder: '例如 D:\\阿里云盘\\三尺讲台备份',
                    value: backupDirDraft,
                    onChange: (event) => { setBackupDirDraft(event.target.value); setBackupSaved(false); }
                  }),
                  h(
                    'div',
                    { className: 'lw-qrow', style: { marginTop: 10 } },
                    h('button', { className: 'lw-btn lw-btn-primary', disabled: backupBusy, onClick: () => void saveBackupDir() }, '保存目录'),
                    h('button', {
                      className: 'lw-btn lw-btn-ghost',
                      disabled: backupBusy,
                      onClick: () => void saveBackupDir(backupInfo?.defaultDir)
                    }, '恢复默认'),
                    h('span', { className: 'lw-grow' }),
                    h('button', { className: 'lw-btn lw-btn-ghost', disabled: backupBusy, onClick: () => void openBackupDir() }, '打开目录')
                  ),
                  backupError ? h('div', { className: 'lw-modal-alert', style: { marginTop: 10 } }, backupError) : null,
                  backupSaved ? h('div', { className: 'lw-grade-status-ok', style: { marginTop: 8 } }, '备份目录已保存') : null
                ),
                h(
                  'div',
                  { className: 'lw-settings-card' },
                  h('div', { className: 'lw-settings-card-title' }, '保留份数与状态'),
                  h('div', { className: 'lw-settings-card-sub' }, '只自动清理本插件生成的「三尺讲台…」备份包，目录中其它文件不动。密码不会保存在插件里，请另行记牢。'),
                  h(
                    'div',
                    { className: 'lw-qrow' },
                    h('span', { className: 'lw-label', style: { margin: 0 } }, '最多保留'),
                    h('input', {
                      type: 'number',
                      min: 1,
                      max: 50,
                      className: 'lw-input',
                      style: { width: 84 },
                      value: backupKeepDraft,
                      onChange: (event) => { setBackupKeepDraft(event.target.value); setBackupSaved(false); }
                    }),
                    h('span', { className: 'lw-count' }, '份（1–50）'),
                    h('button', { className: 'lw-btn lw-btn-ghost', disabled: backupBusy, onClick: () => void saveBackupDir() }, '保存')
                  ),
                  h(
                    'div',
                    { className: 'lw-count', style: { marginTop: 10 } },
                    `当前目录已有 ${backupInfo?.count ?? 0} 份备份${backupInfo?.lastBackupAt ? ` · 最近一次 ${new Date(backupInfo.lastBackupAt).toLocaleString('zh-CN')}` : ' · 尚未备份'}`
                  ),
                  h(
                    'div',
                    { className: 'lw-qrow', style: { marginTop: 12 } },
                    h('button', { className: 'lw-btn lw-btn-primary', onClick: () => { onClose(); onBackup?.(); } }, '立即加密备份'),
                    h('button', { className: 'lw-btn lw-btn-ghost', onClick: () => void loadBackupInfo() }, '刷新状态')
                  )
                ),
                h('div', { className: 'lw-settings-note' }, '加密备份包（.dshbak）只在备份目录与「另存为」位置落盘；恢复时需输入导出时设置的密码，忘记密码无法找回。')
              ) : current.key === 'security' ? h(
                'div',
                null,
                secError ? h('div', { className: 'lw-modal-alert' }, secError) : null,
                h('div', { className: 'lw-sec-heading' }, '总开关'),
                h(
                  'div',
                  { className: 'lw-settings-card lw-sec-card' },
                  h(
                    'div',
                    { className: 'lw-sec-grid' },
                    secRow('屏幕上自动打码', 'maskDisplay', 'eyeOff', '成绩表列表中学生姓名、学号、班级显示为掩码（如 张*明、******0101），只影响展示，不改落盘原始数据。'),
                    secRow('导出文件自动脱敏', 'maskExport', 'file', '两份学校报告（HTML 与 Word）中的教师姓名、班级名、所属单位以及手机号、身份证号自动打码，课程名保留。'),
                    secRow('发给 AI 前脱敏', 'maskAi', 'sparkles', '默认开启；发给 AI 的简报去掉教师姓名、课程名、学期、考核名称与各班级名，只发送汇总与逐题统计。'),
                    secRow('本机加密保存成绩明细', 'encryptGradeRows', 'lock', '成绩明细以 AES-256-GCM 密文保存在本机，切换时自动加密或解密；密钥单独存放在数据目录 privacy.key，请随备份一并保存。'),
                    secRow('新导入只保留统计', 'statsOnly', 'data', '新导入的成绩表不保存学生明细，只保留人数、分数段、及格率、逐题等统计；开启后无法重算明细，不删除历史已导入明细。'),
                    secRow('允许 AI 分析成绩', 'aiNetwork', 'globe', '默认开启；关闭后「AI 分析生成结论」只走本地成绩结论、完全不出网。')
                  )
                ),
                h('button', {
                  type: 'button',
                  className: 'lw-btn lw-btn-ghost lw-btn-compact',
                  disabled: secBusy,
                  onClick: () => setSecLogOpen((v) => !v),
                }, secLogOpen ? '收起操作记录' : `操作记录（${secEvents.length}）`),
                secLogOpen ? h('div', { className: 'lw-settings-card', style: { marginTop: 10 } },
                  h('div', { className: 'lw-qrow', style: { marginBottom: 8 } },
                    h('span', { className: 'lw-grow' }),
                    h('button', { className: 'lw-btn lw-btn-ghost lw-btn-compact', disabled: secBusy || secEvents.length === 0, onClick: () => void clearSecLog() }, '清空')
                  ),
                  secEvents.length === 0 ? h('div', { className: 'lw-count' }, '暂无记录') : h(
                    'div',
                    { className: 'lw-sec-log' },
                    h('table', { className: 'lw-filetable' },
                      h('thead', null, h('tr', null, h('th', { style: { width: 140 } }, '时间'), h('th', { style: { width: 130 } }, '操作'), h('th', null, '对象'), h('th', { style: { width: 80 } }, '结果'))),
                      h('tbody', null, secEvents.slice(0, 50).map((item, index) => h(
                        'tr',
                        { key: `${item.at}-${index}` },
                        h('td', null, new Date(item.at).toLocaleString('zh-CN')),
                        h('td', null, SEC_ACTION_LABEL[item.action] ?? item.action),
                        h('td', { title: [item.target, item.detail].filter(Boolean).join(' · ') }, item.target || '—'),
                        h('td', null, SEC_RESULT_LABEL[item.result] ?? item.result)
                      )))
                    )
                  )
                ) : null
              ) : h(
                'div',
                { className: 'lw-settings-empty' },
                `${current.label}即将推出，相关选项会归到这里。`
              )
            )
          )
        )
      );
    }
    function GuideDialog({ step, onStep, onClose }) {
      const current = GUIDE_STEPS[step] ?? GUIDE_STEPS[0];
      return h(
        'div',
        { className: 'lw-mask', onMouseDown: onClose },
        h(
          'div',
          { className: 'lw-modal lw-guide-modal', onMouseDown: (event) => event.stopPropagation() },
          h(
            'div',
            { className: 'lw-modal-head' },
            h('div', { className: 'lw-guide-mark' }, h(PodiumIcon)),
            h(
              'div',
              null,
              h('h3', null, '三尺讲台 · 上手引导'),
              h('div', { className: 'lw-note' }, `${GUIDE_STEPS.length} 步了解工作台、文件出口、成绩分析与数据安全边界`)
            ),
            h('div', { className: 'lw-guide-step-count' }, `${step + 1} / ${GUIDE_STEPS.length}`),
            h('button', { className: 'lw-modal-close', title: '关闭', onClick: onClose }, '×')
          ),
          h(
            'div',
            { className: 'lw-modal-body' },
            h(
              'div',
              { className: 'lw-guide-hero' },
              h('div', { className: 'lw-guide-title' }, current.title),
              h('div', { className: 'lw-guide-sub' }, current.subtitle)
            ),
            h(
              'div',
              { className: 'lw-guide-body' },
              h(
                'ul',
                { className: 'lw-guide-list' },
                current.bullets.map((line, index) => h('li', { key: index }, line))
              ),
              h('div', { className: 'lw-guide-tip' }, current.tip)
            )
          ),
          h(
            'div',
            { className: 'lw-modal-foot' },
            h(
              'div',
              { className: 'lw-guide-dots' },
              GUIDE_STEPS.map(
                (_, index) => h('button', {
                  key: index,
                  className: `lw-guide-dot ${index === step ? 'lw-guide-dot-on' : ''}`,
                  title: `第 ${index + 1} 步`,
                  onClick: () => onStep(index)
                })
              )
            ),
            h('div', { className: 'lw-grow' }),
            h('button', { className: 'lw-btn lw-btn-ghost', onClick: onClose }, '跳过'),
            step > 0 ? h('button', { className: 'lw-btn', onClick: () => onStep(step - 1) }, '上一步') : null,
            h(
              'button',
              {
                className: 'lw-btn lw-btn-solid',
                onClick: () => step + 1 < GUIDE_STEPS.length ? onStep(step + 1) : onClose()
              },
              step + 1 < GUIDE_STEPS.length ? '下一步' : '完成'
            )
          )
        )
      );
    }
    const css2 = `
.lw-root { --lw-accent: var(--dsw-alias-accent, var(--brand, #2f6feb)); --lw-accent-ink: #fff; --lw-line: var(--dsw-alias-border-subtle, var(--line, rgba(15,23,42,.09))); --lw-soft: var(--dsw-alias-bg-secondary, var(--hover, rgba(15,23,42,.035))); --lw-muted: var(--dsw-alias-text-secondary, var(--ink-2, #64748b)); --lw-text: var(--dsw-alias-text-primary, var(--ink, #0f172a)); --lw-surface: var(--dsw-alias-bg-primary, var(--surface, #fff)); --lw-field: var(--dsw-alias-bg-primary, var(--field, var(--surface, #fff)));
  display:flex; flex-direction:column; height:100%; min-height:0; color:var(--lw-text); background:var(--lw-bg, var(--app-bg, var(--lw-surface))); -webkit-font-smoothing:antialiased; }
.lw-root * { box-sizing:border-box; }
.lw-guide-modal { width:720px; max-width:94vw; }
.lw-guide-hero { display:flex; align-items:center; gap:12px; padding:18px 20px 12px; }
.lw-guide-mark { width:36px; height:36px; flex:none; border-radius:10px; display:grid; place-items:center; color:var(--lw-accent); background:color-mix(in srgb, var(--lw-accent) 10%, transparent); }
.lw-guide-step-count { margin-left:auto; font-size:11px; color:var(--lw-muted); font-variant-numeric:tabular-nums; }
.lw-guide-body { padding:4px 22px 16px; }
.lw-guide-title { font-size:18px; font-weight:680; letter-spacing:.01em; }
.lw-guide-sub { margin-top:6px; font-size:12.5px; line-height:1.7; color:var(--lw-muted); }
.lw-guide-list { display:flex; flex-direction:column; gap:9px; margin:18px 0 0; padding:0; list-style:none; }
.lw-guide-list li { position:relative; padding-left:20px; font-size:12.5px; line-height:1.7; color:var(--lw-text); }
.lw-guide-list li::before { content:'✓'; position:absolute; left:0; top:0; color:var(--lw-accent); font-weight:700; }
.lw-guide-tip { margin-top:18px; padding:10px 12px; border-radius:9px; border:1px solid color-mix(in srgb, var(--lw-accent) 24%, var(--lw-line)); background:color-mix(in srgb, var(--lw-accent) 6%, transparent); color:var(--lw-muted); font-size:12px; line-height:1.7; }
.lw-guide-dots { display:flex; align-items:center; gap:5px; }
.lw-guide-dot { width:6px; height:6px; border-radius:50%; background:var(--lw-line); border:0; padding:0; cursor:pointer; }
.lw-guide-dot-on { background:var(--lw-accent); width:16px; border-radius:4px; }
.lw-btn { display:inline-flex; align-items:center; gap:6px; border:1px solid var(--lw-line); background:transparent; color:inherit; border-radius:7px; padding:5px 11px; font:inherit; font-size:12px; line-height:1.4; cursor:pointer; white-space:nowrap; transition:background .12s ease, border-color .12s ease, color .12s ease; }
.lw-btn:hover { background:var(--lw-soft); }
.lw-btn:disabled { opacity:.45; cursor:default; }
.lw-btn:focus-visible { outline:2px solid var(--lw-accent); outline-offset:1px; }
.lw-btn-primary { border-color:var(--lw-accent); color:var(--lw-accent); }
.lw-btn-primary:hover { background:color-mix(in srgb, var(--lw-accent) 10%, transparent); }
.lw-btn-backup { border-color:color-mix(in srgb, var(--lw-accent) 50%, var(--lw-line)); background:color-mix(in srgb, var(--lw-accent) 8%, transparent); color:var(--lw-accent); font-weight:600; }
.lw-btn-backup:hover { border-color:var(--lw-accent); background:color-mix(in srgb, var(--lw-accent) 16%, transparent); }
.lw-btn-ghost { border-color:transparent; color:var(--lw-muted); }
.lw-btn-ghost:hover { color:var(--lw-text); background:var(--lw-soft); }
.lw-btn-back { border-color:color-mix(in srgb, var(--lw-accent) 55%, var(--lw-line)); background:color-mix(in srgb, var(--lw-accent) 10%, var(--lw-surface)); color:var(--lw-accent); font-weight:650; padding:7px 13px; box-shadow:0 1px 3px rgba(15,23,42,.05); }
.lw-btn-back:hover { border-color:var(--lw-accent); background:color-mix(in srgb, var(--lw-accent) 18%, var(--lw-surface)); transform:translateX(-2px); }
.lw-btn-back .lw-back-mark { display:inline-flex; align-items:center; justify-content:center; transition:transform .12s ease; }
.lw-head { display:flex; align-items:center; flex-wrap:wrap; column-gap:14px; row-gap:10px; padding:12px 24px 10px; }
.lw-head-meta { min-width:0; flex:0 1 auto; }
.lw-head-title { font-size:17px; font-weight:650; letter-spacing:.01em; line-height:1.2; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
.lw-badge-readonly { font-size:11px; font-weight:600; color:var(--lw-accent); border:1px solid color-mix(in srgb, var(--lw-accent) 40%, transparent); border-radius:6px; padding:1px 7px; background:color-mix(in srgb, var(--lw-accent) 10%, transparent); }
.lw-head-sub { margin-top:4px; font-size:12px; color:var(--lw-muted); white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
.lw-grow { flex:1; }
.lw-progress-num { font-size:11px; color:var(--lw-muted); font-variant-numeric:tabular-nums; }
.lw-rule { height:1px; background:var(--lw-line); margin:0 24px; }
.lw-cols { flex:1; min-height:0; display:grid; grid-template-columns:300px minmax(0,1fr) 520px; position:relative; }
.lw-cols-2 { grid-template-columns:310px minmax(0,1fr); }
.lw-cols-wide { grid-template-columns:minmax(0,1fr); }
.lw-tree-toggle { padding:2px 8px; font-size:14px; line-height:1; }
.lw-resizer { position:absolute; top:0; bottom:0; width:9px; cursor:col-resize; z-index:5; display:grid; place-items:center; touch-action:none; }
.lw-resizer::after { content:''; width:3px; height:34px; border-radius:3px; background:var(--lw-line); transition:background .12s ease; }
.lw-resizer:hover::after, .lw-resizer-active::after { background:var(--lw-accent); }
.lw-resizer-tree, .lw-resizer-dir { left:0; }
.lw-rich { display:flex; flex-direction:column; min-height:0; flex:1; }
.lw-root { position:relative; }
.lw-rich-max { position:absolute; inset:0; z-index:20; background-color:var(--lw-surface); box-shadow:0 0 0 1px var(--lw-line); }
.lw-tool-icon { font-size:14px; line-height:1; padding:3px 8px; }
.lw-rich-max .lw-rich-toolbar { padding:8px 20px; border-bottom:1px solid var(--lw-line); }
.lw-rich-tools { display:flex; align-items:center; gap:2px; flex:1 1 auto; flex-wrap:nowrap; min-width:0; overflow-x:auto; overflow-y:hidden; scrollbar-width:thin; padding-bottom:2px; }
.lw-rich-tools::-webkit-scrollbar { height:5px; }
.lw-rich-tools::-webkit-scrollbar-thumb { background:var(--lw-line); border-radius:4px; }
.lw-tool-group { flex:none; }
.lw-tool:disabled { opacity:.35; cursor:default; background:transparent; color:var(--lw-muted); }
.lw-rich-tail { display:flex; align-items:center; gap:6px; flex:none; margin-left:auto; padding-left:6px; }
.lw-menu-float { position:fixed; z-index:2147483000; min-width:176px; display:flex; flex-direction:column; gap:2px; padding:6px; border-radius:10px; background:var(--lw-surface); border:1px solid var(--lw-line); box-shadow:0 12px 32px rgba(15,23,42,.16); }
.lw-link-pop { position:fixed; z-index:2147483000; left:50%; top:64px; transform:translateX(-50%); width:min(420px, 90vw); background:var(--lw-surface); border:1px solid var(--lw-line); border-radius:10px; box-shadow:0 18px 44px rgba(15,23,42,.22); padding:12px; display:flex; flex-direction:column; gap:8px; }
.lw-link-title { font-size:12px; font-weight:600; color:var(--lw-muted); }
.lw-link-actions { display:flex; justify-content:flex-end; gap:6px; }
.lw-article-picker { display:inline-flex; align-items:center; gap:5px; height:26px; padding:0 4px 0 8px; border:1px solid var(--lw-line); border-radius:6px; background:var(--lw-surface); }
.lw-article-picker-label { font-size:10.5px; color:var(--lw-muted); white-space:nowrap; }
.lw-article-select { border:0; background:transparent; color:var(--lw-text); font:inherit; font-size:11.5px; outline:none; cursor:pointer; padding:2px 2px; max-width:88px; }
.lw-color-glyph { display:inline-block; font-weight:800; line-height:1; padding-bottom:1px; border-bottom:2px solid currentColor; }
.lw-color-menu { display:flex; flex-direction:column; gap:8px; min-width:204px; padding:2px; }
.lw-color-title { font-size:11px; color:var(--lw-muted); }
.lw-color-grid { display:grid; grid-template-columns:repeat(6, 26px); gap:6px; }
.lw-color-swatch { width:26px; height:26px; border-radius:7px; border:1px solid var(--lw-line); padding:0; display:grid; place-items:center; color:var(--lw-muted); font-size:11px; cursor:pointer; }
.lw-color-swatch:hover { transform:scale(1.06); }
.lw-color-swatch-on { outline:2px solid var(--lw-accent); outline-offset:1px; }
.lw-color-swatch-default { background:repeating-linear-gradient(45deg, var(--lw-surface), var(--lw-surface) 4px, var(--lw-soft) 4px, var(--lw-soft) 8px); }
.lw-color-custom { display:flex; align-items:center; justify-content:space-between; gap:8px; padding-top:7px; border-top:1px solid var(--lw-line); }
.lw-color-input { width:34px; height:24px; padding:0; border:1px solid var(--lw-line); border-radius:6px; background:transparent; cursor:pointer; }
@media (max-width: 900px) { .lw-article-picker-label { display:none; } }
.lw-rich-max .lw-rich-host { flex:1; min-height:0; overflow:auto; }
.lw-rich-max .lw-rich-host { display:block; }
.lw-rich-max .lw-rich-body { width:auto; max-width:none; padding:22px 40px 120px; }
/* Teaching preview: full-panel overlay for projecting a lesson node. */
.lw-pv { position:absolute; inset:0; z-index:60; display:flex; flex-direction:column; background:var(--lw-surface); }
.lw-pv-bar { flex:none; display:flex; align-items:center; gap:10px; flex-wrap:wrap; padding:10px 18px; border-bottom:1px solid var(--lw-line); background:var(--lw-surface); }
.lw-pv-crumb { font-size:11.5px; color:var(--lw-muted); }
.lw-pv-title { font-size:15px; font-weight:650; }
.lw-pv-tools { display:flex; align-items:center; gap:6px; flex-wrap:wrap; }
.lw-pv-label { font-size:11px; color:var(--lw-muted); }
.lw-pv-size { font:inherit; font-size:12px; color:var(--lw-text); background:var(--lw-soft); border:1px solid var(--lw-line); border-radius:7px; padding:4px 6px; cursor:pointer; }
.lw-pv-size:focus { outline:1px solid var(--lw-accent); }
.lw-pv-swatch { width:22px; height:22px; border-radius:50%; border:2px solid transparent; padding:0; cursor:pointer; }
.lw-pv-swatch-on { border-color:var(--lw-text); box-shadow:0 0 0 2px var(--lw-surface) inset; }
.lw-pv-main { flex:1; min-height:0; display:flex; }
.lw-pv-stage { flex:1; min-width:0; overflow:auto; position:relative; }
.lw-pv-page { width:100%; margin:0; padding:24px 40px 120px; position:relative; }
.lw-pv-doc { position:relative; }
.lw-pv-head { display:flex; align-items:center; gap:10px; margin-bottom:18px; padding-bottom:12px; border-bottom:1px solid var(--lw-line); }
.lw-pv-head .lw-pv-title { font-size:22px; }
.lw-pv-grow { flex:1; }
.lw-pv-doc .lw-rich-body { padding:0; min-height:0; line-height:1.9; }
.lw-pv-ink { position:absolute; inset:0; width:100%; height:100%; touch-action:none; }
.lw-pv-ink-on { cursor:crosshair; }
.lw-pv-side { width:224px; flex:none; border-left:1px solid var(--lw-line); background:var(--lw-soft); display:flex; flex-direction:column; }
.lw-pv-side-head { display:flex; align-items:center; gap:6px; padding:10px 12px; border-bottom:1px solid var(--lw-line); font-size:12px; font-weight:600; }
.lw-pv-side-list { flex:1; min-height:0; overflow:auto; padding:6px; }
.lw-pv-item { display:flex; align-items:baseline; gap:6px; width:100%; text-align:left; border:0; background:transparent; color:var(--lw-text); font:inherit; font-size:12px; line-height:1.55; padding:6px 8px; border-radius:7px; cursor:pointer; }
.lw-pv-item:hover { background:color-mix(in srgb, var(--lw-accent) 8%, transparent); }
.lw-pv-item-on { background:color-mix(in srgb, var(--lw-accent) 15%, transparent); color:var(--lw-accent); font-weight:600; }
.lw-pv-item-no { font-size:10.5px; color:var(--lw-muted); flex:none; font-variant-numeric:tabular-nums; }
.lw-pv-item-on .lw-pv-item-no { color:var(--lw-accent); }
.lw-pv-item-txt { overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
.lw-pv-side-list .lw-pv-item[data-depth='0'] { font-weight:700; color:var(--lw-text); }
.lw-pv-side-list .lw-pv-item[data-depth='0'] .lw-pv-item-no { color:var(--lw-text); font-weight:700; }
.lw-pv-side-list .lw-pv-item[data-depth='0']:not(:first-child) { margin-top:8px; padding-top:10px; border-top:1px solid var(--lw-line); border-radius:0 7px 7px 0; }
.lw-pv-side-list .lw-pv-item[data-depth='1'] { padding-left:16px; }
.lw-pv-side-list .lw-pv-item[data-depth='2'] { padding-left:28px; }
.lw-pv-side-list .lw-pv-item[data-depth='3'] { padding-left:40px; }
.lw-pv-side-list .lw-pv-item[data-depth='2'],
.lw-pv-side-list .lw-pv-item[data-depth='3'] { color:var(--lw-muted); }
.lw-pv-side-list .lw-pv-item.lw-pv-item-on,
.lw-pv-side-list .lw-pv-item.lw-pv-item-on .lw-pv-item-no { color:var(--lw-accent); font-weight:600; }
.lw-pv-side-toggle { position:absolute; top:64px; right:12px; z-index:2; }
.lw-pv-map { display:flex; flex-direction:column; height:100%; min-height:0; background:color-mix(in srgb, var(--lw-soft) 70%, var(--lw-surface)); }
.lw-pv-map-bar { flex:none; display:flex; align-items:center; gap:8px; flex-wrap:wrap; padding:8px 16px; border-bottom:1px solid var(--lw-line); background:var(--lw-surface); }
.lw-pv-map-input { border:1px solid var(--lw-line); border-radius:7px; padding:5px 9px; font:inherit; font-size:12px; color:var(--lw-text); background:var(--lw-field); outline:none; width:160px; }
.lw-pv-map-input:focus { border-color:var(--lw-accent); }
.lw-rich-toolbar { display:flex; flex-wrap:nowrap; align-items:center; gap:2px; padding:7px 16px; border-bottom:1px solid var(--lw-line); overflow:visible; background:var(--lw-surface); }
.lw-tool-group { display:flex; align-items:center; gap:2px; flex:none; }
.lw-tool { border:0; background:transparent; color:var(--lw-muted); font:inherit; font-size:12px; padding:4px 7px; border-radius:6px; cursor:pointer; line-height:1.4; }
.lw-tool:hover { background:var(--lw-soft); color:var(--lw-text); }
.lw-tool-on { background:color-mix(in srgb, var(--lw-accent) 14%, transparent); color:var(--lw-accent); }
.lw-tool-sep { width:1px; height:16px; background:var(--lw-line); margin:0 6px; flex:none; }
.lw-rich-host { flex:1; min-height:0; overflow:auto; }
.lw-menu-anchor { position:relative; display:inline-flex; }
.lw-caret { margin-left:2px; font-size:9px; opacity:.65; }
.lw-rich .lw-menu { top:calc(100% + 2px); left:0; right:auto; }
.lw-rich-body table { border-collapse:collapse; width:100%; margin:12px 0; font-size:12.5px; }
.lw-rich-body th, .lw-rich-body td { border:1px solid var(--lw-line); padding:6px 9px; vertical-align:top; }
.lw-rich-body th { background:var(--lw-soft); font-weight:600; }
.lw-rich-body img.lw-inline-img { max-width:100%; border-radius:8px; display:block; margin:12px 0; }
.lw-rich-body img.ProseMirror-selectednode { outline:2px solid var(--lw-accent); }
.lw-rich-body ul[data-type="taskList"] { list-style:none; padding-left:2px; }
.lw-rich-body ul[data-type="taskList"] li { display:flex; gap:8px; align-items:flex-start; }
.lw-rich-body ul[data-type="taskList"] li > label { margin-top:4px; }
.lw-rich-body p.is-editor-empty:first-child::before { content:attr(data-placeholder); color:var(--lw-muted); float:left; height:0; pointer-events:none; }
.lw-rich-body hr { border:0; border-top:1px solid var(--lw-line); margin:16px 0; }
.lw-rich-body mark { background:color-mix(in srgb, var(--lw-accent) 22%, transparent); border-radius:3px; padding:0 2px; }
.lw-rich-body { flex:1; min-height:300px; padding:18px 22px 80px; outline:none; font-size:13.5px; line-height:1.85; }
.lw-rich-body:empty::before { content:attr(data-placeholder); color:var(--lw-muted); }
.lw-rich-body h1 { font-size:20px; margin:18px 0 10px; }
.lw-rich-body h2 { font-size:17px; margin:16px 0 8px; }
.lw-rich-body h3 { font-size:15px; margin:14px 0 6px; }
.lw-rich-body p { margin:0 0 10px; }
.lw-rich-body ul, .lw-rich-body ol { margin:0 0 10px; padding-left:22px; }
.lw-rich-body blockquote { margin:0 0 10px; padding:6px 12px; border-left:3px solid var(--lw-line); color:var(--lw-muted); }
.lw-rich-body pre { background:var(--lw-soft); border-radius:8px; padding:10px 12px; overflow:auto; font-size:12.5px; }
.lw-rich-body pre code { font-family:Consolas, Monaco, 'Courier New', monospace; background:transparent; padding:0; }
.lw-rich-body pre[data-language]:not([data-language="text"])::before { content:attr(data-language); display:block; margin-bottom:6px; font-size:10px; letter-spacing:.06em; text-transform:uppercase; color:var(--lw-muted); opacity:.7; }
.lw-rich-body .lw-code-wrap { position:relative; }
.lw-rich-body .lw-code-langbar { display:flex; align-items:center; justify-content:space-between; gap:8px; padding:5px 8px 0; }
.lw-rich-body .lw-code-tag { font-size:10px; letter-spacing:.08em; text-transform:uppercase; color:var(--lw-muted); }
.lw-rich-body .lw-code-lang { display:inline-flex; align-items:center; gap:3px; font:inherit; font-size:11px; padding:2px 6px; border:1px solid var(--lw-line); border-radius:6px; background:var(--lw-surface); color:var(--lw-muted); cursor:pointer; }
.lw-rich-body .lw-code-lang:hover { color:var(--lw-accent); border-color:color-mix(in srgb, var(--lw-accent) 40%, var(--lw-line)); }
.lw-rich-body .lw-code-picker { position:relative; }
.lw-rich-body .lw-code-lang-menu { position:absolute; right:0; top:calc(100% + 4px); z-index:60; min-width:140px; max-height:240px; overflow:auto; padding:5px; border:1px solid var(--lw-line); border-radius:8px; background:var(--lw-surface); box-shadow:0 10px 28px rgba(15,23,42,.14); display:flex; flex-direction:column; gap:2px; }
.lw-rich-body .lw-code-lang-menu-up { top:auto; bottom:calc(100% + 4px); }
.lw-rich-body .lw-code-lang-menu[hidden] { display:none; }
.lw-rich-body .lw-code-lang-opt { text-align:left; border:0; background:transparent; color:var(--lw-text); font:inherit; font-size:12px; padding:5px 8px; border-radius:6px; cursor:pointer; white-space:nowrap; }
.lw-rich-body .lw-code-lang-opt:hover { background:var(--lw-soft); }
.lw-rich-body .lw-code-lang-opt-on { background:color-mix(in srgb, var(--lw-accent) 12%, transparent); color:var(--lw-accent); font-weight:600; }
.lw-rich-body .lw-code-wrap pre { margin:0; }
.lw-rich-body .lw-code-wrap pre::before { display:none !important; }
/* highlight.js token colours (lowlight) */
.lw-rich-body .hljs-keyword, .lw-rich-body .hljs-selector-tag, .lw-rich-body .hljs-literal, .lw-rich-body .hljs-section, .lw-rich-body .hljs-doctag { color:#c678dd; }
.lw-rich-body .hljs-string, .lw-rich-body .hljs-attr, .lw-rich-body .hljs-template-variable, .lw-rich-body .hljs-addition { color:#2aa198; }
.lw-rich-body .hljs-comment, .lw-rich-body .hljs-quote, .lw-rich-body .hljs-deletion { color:#8b949e; font-style:italic; }
.lw-rich-body .hljs-number, .lw-rich-body .hljs-symbol, .lw-rich-body .hljs-bullet, .lw-rich-body .hljs-meta { color:#d19a66; }
.lw-rich-body .hljs-title, .lw-rich-body .hljs-name, .lw-rich-body .hljs-type, .lw-rich-body .hljs-built_in, .lw-rich-body .hljs-class .hljs-title { color:#61aeee; }
.lw-rich-body .hljs-variable, .lw-rich-body .hljs-params, .lw-rich-body .hljs-attribute { color:#e5c07b; }
.lw-rich-body .hljs-emphasis { font-style:italic; }
.lw-rich-body .hljs-strong { font-weight:700; }
.lw-rich-body a { color:var(--lw-accent); }
${articleTemplateCss()}
${articleAnimCss()}
.lw-node-head { padding:16px 22px 12px; border-bottom:1px solid var(--lw-line); }
.lw-bk-switch { display:grid; grid-template-columns:1fr 1fr; gap:10px; }
.lw-bk-switch-item { display:flex; flex-direction:column; align-items:center; justify-content:center; gap:4px; min-height:76px; padding:12px 8px; border:1.5px solid var(--lw-line); border-radius:11px; background:var(--lw-surface); color:var(--lw-muted); font:inherit; cursor:pointer; transition:border-color .14s ease, background .14s ease, color .14s ease; }
.lw-bk-switch-item:hover { border-color:color-mix(in srgb, var(--lw-accent) 50%, var(--lw-line)); color:var(--lw-text); }
.lw-bk-switch-on { border-color:var(--lw-accent); background:color-mix(in srgb, var(--lw-accent) 10%, var(--lw-surface)); color:var(--lw-accent); }
.lw-bk-switch-title { font-size:13px; font-weight:700; }
.lw-bk-switch-sub { font-size:11px; color:var(--lw-muted); }
.lw-filepick { display:flex; align-items:center; gap:12px; width:100%; min-height:74px; padding:13px 15px; border:1.5px dashed color-mix(in srgb, var(--lw-accent) 45%, var(--lw-line)); border-radius:11px; background:color-mix(in srgb, var(--lw-accent) 5%, var(--lw-surface)); color:var(--lw-text); font:inherit; text-align:left; cursor:pointer; transition:border-color .14s ease, background .14s ease; }
.lw-filepick:hover { border-color:var(--lw-accent); background:color-mix(in srgb, var(--lw-accent) 11%, var(--lw-surface)); }
.lw-filepick-drop, .lw-filepick-drop:hover { border-color:var(--lw-accent); background:color-mix(in srgb, var(--lw-accent) 18%, var(--lw-surface)); box-shadow:0 0 0 3px color-mix(in srgb, var(--lw-accent) 20%, transparent); }
.lw-filepick:focus-visible { outline:2px solid var(--lw-accent); outline-offset:1px; }
.lw-filepick-icon { display:inline-flex; align-items:center; justify-content:center; width:40px; height:40px; flex:none; border-radius:10px; background:color-mix(in srgb, var(--lw-accent) 13%, transparent); color:var(--lw-accent); }
.lw-filepick-has .lw-filepick-icon { background:color-mix(in srgb, var(--lw-accent) 18%, transparent); }
.lw-filepick-main { display:flex; flex-direction:column; gap:3px; min-width:0; flex:1; }
.lw-filepick-title { font-size:13px; font-weight:700; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
.lw-filepick-sub { font-size:11px; color:var(--lw-muted); line-height:1.5; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
.lw-import-pwd-box { width:min(440px,100%); margin:12px auto 0; padding:10px 12px; border:1px solid color-mix(in srgb,var(--lw-accent) 38%,var(--lw-line)); border-radius:10px; background:color-mix(in srgb,var(--lw-accent) 6%,var(--lw-surface)); box-shadow:0 0 0 3px color-mix(in srgb,var(--lw-accent) 10%, transparent); text-align:left; transition:border-color .16s ease, background .16s ease, box-shadow .16s ease; }
.lw-import-pwd-box-alert { border-color:color-mix(in srgb,#dc2626 48%,var(--lw-line)); background:color-mix(in srgb,#dc2626 5%,var(--lw-surface)); box-shadow:0 0 0 3px color-mix(in srgb,#dc2626 12%, transparent); }
.lw-import-pwd-head { display:flex; align-items:center; gap:7px; margin-bottom:6px; font-size:11.5px; font-weight:650; color:var(--lw-text); }
.lw-import-pwd-tag { padding:1px 7px; border-radius:999px; font-size:10px; font-weight:650; line-height:1.6; background:color-mix(in srgb,var(--lw-accent) 14%, transparent); color:var(--lw-accent); }
.lw-import-pwd-tag-alert { background:color-mix(in srgb,#dc2626 14%, transparent); color:#b91c1c; }
.lw-import-pwd { display:flex; flex-wrap:wrap; align-items:center; gap:8px; }
.lw-import-pwd-input { flex:1; min-width:200px; padding:8px 10px; border:1px solid var(--lw-line); border-radius:8px; background:var(--lw-surface); color:var(--lw-text); font:inherit; font-size:12px; transition:border-color .14s ease, box-shadow .14s ease; }
.lw-import-pwd-input::placeholder { color:var(--lw-muted); }
.lw-import-pwd-lit { border-color:var(--lw-accent) !important; box-shadow:0 0 0 3px color-mix(in srgb,var(--lw-accent) 14%, transparent), 0 0 14px color-mix(in srgb,var(--lw-accent) 16%, transparent); outline:none; }
.lw-import-pwd-input:focus { outline:none; border-color:var(--lw-accent); box-shadow:0 0 0 3px color-mix(in srgb,var(--lw-accent) 20%, transparent); }
.lw-import-pwd-hint { width:100%; margin-bottom:6px; font-size:11.5px; font-weight:600; line-height:1.6; color:#b91c1c; }
.lw-import-pwd-alert { border-color:#dc2626 !important; background:color-mix(in srgb,#dc2626 6%, var(--lw-surface)) !important; box-shadow:0 0 0 3px color-mix(in srgb,#dc2626 18%, transparent), 0 0 14px color-mix(in srgb,#dc2626 20%, transparent) !important; outline:none; }
.lw-cols-focus { grid-template-columns:minmax(0,1fr); }
.lw-cols-focus .lw-col:not(.lw-col-editor) { display:none; }
.lw-cols-focus .lw-col-editor { max-width:920px; width:100%; margin:0 auto; }
.lw-chev { width:16px; height:16px; flex:none; display:grid; place-items:center; font-size:13px; font-weight:600; line-height:1; color:var(--lw-muted); border:1px solid var(--lw-line); border-radius:4px; background:var(--lw-surface); transition:background .12s ease, color .12s ease, border-color .12s ease; }
.lw-chev:hover { background:color-mix(in srgb, var(--lw-accent) 12%, transparent); color:var(--lw-accent); border-color:color-mix(in srgb, var(--lw-accent) 45%, var(--lw-line)); }
.lw-spacer-i { width:16px; flex:none; }
.lw-course-info { display:flex; align-items:center; gap:14px; flex-wrap:wrap; padding:12px 16px; border:1px solid var(--lw-line); border-radius:10px; background:var(--lw-surface); }
.lw-course-info-item { display:flex; align-items:baseline; gap:6px; min-width:0; }
.lw-course-info-label { font-size:10.5px; letter-spacing:.06em; color:var(--lw-muted); }
.lw-course-info-value { font-size:13px; font-weight:600; color:var(--lw-text); }
.lw-course-info-edit { margin-left:auto; display:inline-flex; align-items:center; gap:5px; border:1px solid var(--lw-line); border-radius:8px; background:var(--lw-soft); color:var(--lw-text); font:inherit; font-size:11.5px; padding:6px 10px; cursor:pointer; }
.lw-course-info-edit:hover { border-color:var(--lw-accent); color:var(--lw-accent); }
.lw-course-info-term { margin-left:0; border-color:color-mix(in srgb, var(--lw-accent) 45%, var(--lw-line)); color:var(--lw-accent); }
.lw-tools { display:flex; align-items:center; gap:10px; flex-wrap:wrap; margin-top:12px; }
.lw-tools-label { font-size:11px; color:var(--lw-muted); letter-spacing:.06em; }
.lw-tool-card { display:inline-flex; align-items:center; gap:6px; border:1px solid var(--lw-line); border-radius:8px; background:var(--lw-surface); color:var(--lw-text); font:inherit; font-size:12px; padding:7px 12px; cursor:pointer; }
.lw-tool-card:hover { border-color:var(--lw-accent); color:var(--lw-accent); background:color-mix(in srgb, var(--lw-accent) 8%, var(--lw-surface)); }
.lw-stat-row { display:grid; grid-template-columns:repeat(4, minmax(0,1fr)); gap:12px; margin-top:12px; }
@media (max-width:760px) { .lw-stat-row { grid-template-columns:repeat(2, minmax(0,1fr)); } }
.lw-stat { border:1px solid var(--lw-line); border-radius:10px; padding:14px 16px; background:var(--lw-surface); }
.lw-stat-num { font-size:22px; font-weight:650; font-variant-numeric:tabular-nums; line-height:1.1; }
.lw-stat-label { margin-top:6px; font-size:11px; color:var(--lw-muted); }
.lw-stat-hint { margin-top:2px; font-size:10.5px; color:var(--lw-muted); opacity:.75; }
.lw-teach-hero { display:flex; align-items:center; justify-content:space-between; gap:16px; flex-wrap:wrap; margin-top:14px; padding:16px 20px; border:1px solid color-mix(in srgb, var(--tc-color, var(--lw-accent)) 30%, var(--lw-line)); border-radius:12px; background:linear-gradient(100deg, color-mix(in srgb, var(--tc-color, var(--lw-accent)) 9%, transparent), transparent 70%), var(--lw-surface); }
.lw-teach-hero-main { min-width:0; flex:1; }
.lw-teach-hero-label { font-size:10.5px; letter-spacing:.08em; color:var(--lw-muted); text-transform:uppercase; }
.lw-teach-hero-title { display:flex; align-items:center; gap:8px; margin-top:6px; font-size:16px; font-weight:650; }
.lw-teach-hero-dot { width:9px; height:9px; border-radius:50%; background:var(--tc-color, var(--lw-accent)); flex:none; box-shadow:0 0 0 4px color-mix(in srgb, var(--tc-color, var(--lw-accent)) 16%, transparent); }
.lw-teach-hero-arrow { color:var(--lw-muted); font-weight:400; }
.lw-teach-hero-sub { margin-top:5px; font-size:11.5px; color:var(--lw-muted); }
.lw-teach-hero-actions { display:flex; gap:8px; flex:none; }
.lw-teach-empty { margin-top:14px; padding:24px 20px; border:1px dashed var(--lw-line); border-radius:12px; text-align:center; }
.lw-teach-empty-title { font-size:14px; font-weight:650; margin-bottom:6px; }
.lw-teach-empty .lw-btn { margin-top:12px; }
.lw-media { margin-top:8px; display:flex; flex-direction:column; gap:8px; }
.lw-media-item { border:1px solid var(--lw-line); border-radius:9px; padding:9px 11px; }
.lw-media-head { display:flex; align-items:center; gap:8px; margin-bottom:6px; }
.lw-media-kind { font-size:10px; color:var(--lw-muted); background:var(--lw-soft); border-radius:999px; padding:1px 7px; flex:none; }
.lw-media-name { flex:1; min-width:0; font-size:11.5px; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
.lw-media-img { max-width:100%; border-radius:7px; display:block; }
.lw-media-video { max-width:100%; border-radius:7px; display:block; }
.lw-media-audio { width:100%; }
.lw-media-miss { font-size:11px; color:var(--lw-muted); word-break:break-all; }
.lw-gallery { flex:1; min-height:0; overflow:auto; padding:20px 26px 40px; }
.lw-gallery-grid { display:grid; grid-template-columns:repeat(auto-fill, minmax(250px, 1fr)); gap:16px; max-width:1220px; margin:0; }
.lw-course { display:flex; flex-direction:column; position:relative; border:1px solid var(--lw-line); border-radius:12px; cursor:pointer; background:transparent; text-align:left; padding:0; font:inherit; color:inherit; transition:border-color .14s ease, box-shadow .14s ease, transform .14s ease; }
.lw-course:hover { border-color:color-mix(in srgb, var(--lw-accent) 45%, var(--lw-line)); box-shadow:0 8px 24px rgba(15,23,42,.09); transform:translateY(-2px); }
.lw-cover { position:relative; aspect-ratio:16 / 9; display:flex; flex-direction:column; align-items:center; justify-content:center; gap:7px; color:#fff; border-radius:11px 11px 0 0; overflow:hidden; isolation:isolate; }
.lw-cover::before { content:''; position:absolute; inset:0; z-index:0; pointer-events:none; background:radial-gradient(circle at 16% 12%, rgba(255,255,255,.28), rgba(255,255,255,0) 44%), radial-gradient(circle at 88% 92%, rgba(15,23,42,.26), rgba(15,23,42,0) 56%), repeating-linear-gradient(118deg, rgba(255,255,255,.12) 0 1px, rgba(255,255,255,0) 1px 18px); }
.lw-cover::after { content:''; position:absolute; left:-38px; bottom:-64px; width:150px; height:150px; z-index:0; pointer-events:none; border-radius:50%; border:1px solid rgba(255,255,255,.18); box-shadow:0 0 0 24px rgba(255,255,255,.055), 0 0 0 50px rgba(255,255,255,.03); }
.lw-cover-mark { position:relative; z-index:2; width:54px; height:54px; border-radius:16px; display:grid; place-items:center; background:linear-gradient(145deg, rgba(255,255,255,.28), rgba(255,255,255,.10)); border:1px solid rgba(255,255,255,.34); box-shadow:0 8px 22px rgba(15,23,42,.18), inset 0 1px 0 rgba(255,255,255,.28); transition:transform .16s ease, box-shadow .16s ease; }
.lw-cover-mark svg { display:block; width:28px; height:28px; filter:drop-shadow(0 1px 2px rgba(15,23,42,.18)); }
.lw-cover-tag { position:relative; z-index:2; font-size:10.5px; font-weight:650; letter-spacing:.22em; text-indent:.22em; line-height:1; color:rgba(255,255,255,.9); text-shadow:0 1px 2px rgba(15,23,42,.16); white-space:nowrap; }
.lw-course:hover .lw-cover-mark { transform:translateY(-1px) scale(1.03); box-shadow:0 11px 24px rgba(15,23,42,.22), inset 0 1px 0 rgba(255,255,255,.3); }
@media (prefers-reduced-motion: reduce) { .lw-cover-mark { transition:none; } .lw-course:hover .lw-cover-mark { transform:none; } }
.lw-cover-badge { position:absolute; top:0; right:0; z-index:3; display:inline-flex; align-items:center; justify-content:center; padding:4px 11px 5px 13px; border-radius:0 11px 0 11px; background:linear-gradient(135deg, color-mix(in srgb, var(--lw-accent) 78%, #ffffff) 0%, var(--lw-accent) 58%, color-mix(in srgb, var(--lw-accent) 82%, #000000) 100%); box-shadow:0 3px 9px color-mix(in srgb, var(--lw-accent) 32%, transparent), inset 0 1px 0 rgba(255,255,255,.38); }
.lw-cover-badge > i { font-style:normal; white-space:nowrap; font-size:11px; font-weight:700; letter-spacing:.08em; color:var(--lw-accent-ink, #fff); line-height:1; text-shadow:0 1px 1px color-mix(in srgb, var(--lw-accent-ink, #000) 22%, transparent); }
.lw-cover-badge-adopted { background:linear-gradient(135deg, #2dd4bf 0%, #14b8a6 52%, #0f766e 100%); box-shadow:0 3px 9px rgba(15,118,110,.32), inset 0 1px 0 rgba(255,255,255,.34); }
.lw-cover-badge-adopted > i { color:#fff; text-shadow:0 1px 1px rgba(15,118,110,.32); }
.lw-course-body { flex:1; display:flex; flex-direction:column; padding:13px 15px 15px; }
.lw-course-name { font-size:13.5px; font-weight:620; line-height:1.45; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; flex:1; min-width:0; }
.lw-course-titlerow { display:flex; align-items:center; gap:6px; }
.lw-more { flex:none; display:inline-flex; align-items:center; gap:3px; height:24px; padding:0 8px 0 10px; border:1px solid var(--lw-line); border-radius:999px; background:var(--lw-soft); color:var(--lw-text); font:inherit; font-size:11.5px; font-weight:600; line-height:1; cursor:pointer; transition:border-color .14s ease, background .14s ease, color .14s ease; }
.lw-more:hover, .lw-more[aria-expanded="true"] { border-color:color-mix(in srgb, var(--lw-accent) 45%, var(--lw-line)); background:var(--lw-surface); color:var(--lw-accent); }
.lw-more-caret { display:inline-flex; align-items:center; color:currentColor; transition:transform .14s ease; }
.lw-more[aria-expanded="true"] .lw-more-caret { transform:rotate(180deg); }
.lw-menu-wrap { position:relative; flex:none; }
.lw-menu { position:absolute; right:0; top:calc(100% + 5px); z-index:30; min-width:158px; background:var(--lw-surface); border:1px solid var(--lw-line); border-radius:9px; box-shadow:0 12px 30px rgba(15,23,42,.18); padding:5px; display:flex; flex-direction:column; gap:2px; }
.lw-menu-item { text-align:left; border:0; background:transparent; font:inherit; font-size:12px; color:inherit; padding:7px 9px; border-radius:6px; cursor:pointer; white-space:nowrap; }
.lw-menu-item:hover { background:var(--lw-soft); }
.lw-menu-heading { font-size:10.5px; font-weight:600; color:var(--lw-muted); padding:7px 9px 3px; white-space:nowrap; }
.lw-menu-danger { color:#dc2626; }
.lw-menu-mask { position:fixed; top:max(env(titlebar-area-height, 0px), 42px); right:0; bottom:0; left:0; z-index:20; }
/* A card with an open menu must paint above the dismiss mask, otherwise the
   mask swallows every click meant for the menu itself. */
.lw-course-menu-open { z-index:40; }
.lw-course-chips { display:flex; flex-wrap:wrap; gap:5px; margin-top:9px; }
.lw-course-foot { display:flex; align-items:center; gap:8px; margin-top:auto; padding-top:13px; }
.lw-search.lw-gallery-search { width:220px; flex:none; }
.lw-home { flex:1; min-height:0; display:flex; flex-direction:column; overflow:hidden; position:relative; }
.lw-brand { display:flex; align-items:center; gap:12px; padding:20px 26px 6px; }
.lw-brand-mark { width:38px; height:38px; flex:none; border-radius:11px; display:grid; place-items:center; background:color-mix(in srgb, var(--lw-accent) 11%, transparent); color:var(--lw-accent); }
.lw-brand-name { font-size:17px; font-weight:680; letter-spacing:.02em; white-space:nowrap; }
.lw-brand-sub { margin-top:3px; font-size:11.5px; color:var(--lw-muted); white-space:nowrap; overflow:hidden; text-overflow:ellipsis; max-width:440px; }
.lw-tabs { display:flex; gap:26px; padding:10px 26px 0; border-bottom:1px solid var(--lw-line); }
.lw-tab { position:relative; border:0; background:transparent; font:inherit; font-size:13.5px; font-weight:600; color:var(--lw-muted); padding:8px 0 12px; cursor:pointer; }
.lw-tab:hover { color:var(--lw-text); }
.lw-tab-on { color:var(--lw-text); }
.lw-tab-on::after { content:''; position:absolute; left:0; right:0; bottom:-1px; height:2.5px; border-radius:2px; background:var(--lw-accent); }
.lw-tab-hint { margin-left:auto; align-self:center; font-size:11.5px; color:var(--lw-muted); }
.lw-home-body { flex:1; min-height:0; overflow:auto; }
/* 课程列表：顶部栏 / 二级栏 / 卡片 / 占位引导（新增专属类，不改共享规则） */
.lw-home-top { display:flex; align-items:center; gap:14px; padding:16px 26px 8px; }
.lw-home-logo { display:flex; align-items:center; gap:10px; flex:none; min-width:0; }
.lw-home-search { flex:1; min-width:140px; max-width:420px; margin:0 auto; }
.lw-home-actions { display:flex; align-items:center; gap:8px; flex:none; margin-left:auto; }
.lw-btn-home-primary { border-color:var(--lw-accent); background:var(--lw-accent); color:var(--lw-accent-ink, #fff); font-weight:600; }
.lw-btn-home-primary:hover { background:color-mix(in srgb, var(--lw-accent) 86%, #000); color:#fff; }
.lw-home-icon-group { display:inline-flex; align-items:center; gap:5px; padding-left:8px; border-left:1px solid var(--lw-line); }
.lw-home-iconbtn { width:32px; height:32px; display:grid; place-items:center; border:1px solid transparent; border-radius:8px; background:transparent; color:var(--lw-muted); cursor:pointer; }
.lw-home-iconbtn:hover { border-color:var(--lw-line); background:var(--lw-soft); color:var(--lw-accent); }
.lw-home-sub { display:flex; align-items:center; gap:22px; padding:6px 26px 0; border-bottom:1px solid var(--lw-line); }
.lw-home-subtabs { display:flex; align-items:center; gap:22px; }
.lw-home-subhint { margin-left:auto; font-size:11.5px; color:var(--lw-muted); white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
.lw-home-subtools { display:flex; align-items:center; gap:7px; flex:none; }
.lw-home-select { border:1px solid var(--lw-line); border-radius:7px; background:var(--lw-surface); color:var(--lw-text); font:inherit; font-size:11.5px; padding:4px 8px; cursor:pointer; }
.lw-home-grid { display:grid; grid-template-columns:repeat(auto-fill, minmax(258px, 1fr)); gap:16px; width:100%; }
.lw-home-cover-wrap { position:relative; }
.lw-course .lw-cover-card { height:112px; aspect-ratio:auto; border-radius:11px 11px 0 0; }
.lw-course .lw-cover-card .lw-cover-mark { width:40px; height:40px; border-radius:12px; }
.lw-course .lw-cover-card .lw-cover-mark svg { width:22px; height:22px; }
.lw-course-start { position:absolute; right:10px; bottom:10px; z-index:4; border:0; border-radius:7px; padding:5px 11px; background:var(--lw-accent); color:var(--lw-accent-ink, #fff); font:inherit; font-size:11.5px; font-weight:600; cursor:pointer; opacity:0; transform:translateY(4px); transition:opacity .14s ease, transform .14s ease; box-shadow:0 6px 16px rgba(15,23,42,.2); }
.lw-home-cover-wrap:hover .lw-course-start, .lw-course-start:focus-visible { opacity:1; transform:translateY(0); }
.lw-course-opening { border-color:var(--lw-accent); box-shadow:0 0 0 2px color-mix(in srgb, var(--lw-accent) 22%, transparent); cursor:progress; }
.lw-course-opening .lw-course-start { opacity:1; transform:none; pointer-events:none; }
/* 管理菜单打开时不再浮出「开始备课」，避免和菜单抢注意力 */
.lw-course.lw-course-menu-open .lw-course-start { opacity:0; transform:translateY(4px); pointer-events:none; }
.lw-home-guide-link-opening { color:var(--lw-accent); font-weight:650; }
.lw-course-status { display:inline-flex; align-items:center; flex:none; border-radius:999px; padding:1px 7px; font-size:10px; font-weight:600; background:var(--lw-soft); color:var(--lw-muted); }
.lw-course-status-pinned { background:color-mix(in srgb, var(--lw-accent) 13%, transparent); color:var(--lw-accent); }
.lw-course-status-adopted { background:color-mix(in srgb, #14b8a6 13%, transparent); color:#0f766e; }
.lw-course-meta { display:flex; flex-wrap:wrap; gap:5px 10px; margin-top:9px; }
.lw-course-meta-item { display:inline-flex; align-items:center; gap:4px; font-size:11px; color:var(--lw-muted); white-space:nowrap; }
.lw-home-guide { display:grid; grid-template-columns:repeat(auto-fit, minmax(230px, 1fr)); gap:14px; margin:20px 26px 32px; }
.lw-home-guide-card { border:1px solid var(--lw-line); border-radius:12px; padding:14px 16px; background:var(--lw-surface); min-width:0; }
.lw-home-guide-head { display:flex; align-items:center; gap:7px; font-size:13px; font-weight:650; }
.lw-home-guide-list { display:flex; flex-direction:column; gap:5px; margin-top:10px; }
.lw-home-guide-link { text-align:left; border:0; background:transparent; color:var(--lw-muted); font:inherit; font-size:11.5px; cursor:pointer; padding:3px 0; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
.lw-home-guide-link:hover { color:var(--lw-accent); }
.lw-home-guide-link:disabled { opacity:.45; cursor:default; }
@media (max-width:900px) { .lw-home-top { flex-wrap:wrap; } .lw-home-search { order:3; max-width:none; flex-basis:100%; } .lw-home-sub { flex-wrap:wrap; gap:10px; } .lw-home-subhint { display:none; } }

.lw-pack-progress { flex:1; min-width:160px; margin-right:8px; }
.lw-pack-progress-text { font-size:11.5px; color:var(--lw-muted); margin-bottom:5px; }
.lw-progress-track { height:4px; border-radius:99px; background:var(--lw-soft); overflow:hidden; }
.lw-progress-bar { height:100%; width:38%; border-radius:99px; background:var(--lw-accent); animation:lw-slide 1.1s ease-in-out infinite; }
@keyframes lw-slide { 0% { transform:translateX(-40%); } 100% { transform:translateX(280%); } }
.lw-chip-origin { color:var(--lw-accent); border-color:color-mix(in srgb, var(--lw-accent) 35%, transparent); background:color-mix(in srgb, var(--lw-accent) 8%, transparent); }
.lw-chip-key { color:#a16207; border-color:color-mix(in srgb,#eab308 45%, transparent); background:color-mix(in srgb,#eab308 12%, transparent); font-weight:600; }
.lw-package-author { display:flex; align-items:center; gap:5px; margin-top:5px; font-size:11.5px; color:var(--lw-muted); }
.lw-package-author b { font-weight:600; color:var(--lw-text); }
.lw-package-author-label { color:var(--lw-muted); }
.lw-btn-compact { padding:4px 10px; font-size:11.5px; }
.lw-pack-body { display:grid; grid-template-columns:260px minmax(0,1fr); gap:16px; align-items:start; }
.lw-pack-tree { display:flex; flex-direction:column; max-height:64vh; overflow:auto; padding:2px 0; }
.lw-pack-main { min-height:120px; }
.lw-pack-content { max-height:64vh; overflow:auto; padding:0 0 20px; }
.lw-learn-empty { margin:40px auto; max-width:420px; text-align:center; }
.lw-learn-empty .lw-welcome-mark { margin:0 auto 16px; }
.lw-shared-empty { margin:30px auto 44px; max-width:580px; padding:24px 26px 22px; text-align:left; border:1px solid var(--lw-line); border-radius:16px; background:var(--lw-surface); box-shadow:0 10px 28px color-mix(in srgb, var(--lw-text) 6%, transparent), 0 1px 2px color-mix(in srgb, var(--lw-text) 5%, transparent); transition:border-color .16s ease, box-shadow .16s ease, background .16s ease; }
.lw-shared-empty-drop, .lw-shared-empty-drop:hover { border-color:var(--lw-accent); box-shadow:0 0 0 3px color-mix(in srgb, var(--lw-accent) 16%, transparent), 0 12px 30px color-mix(in srgb, var(--lw-text) 8%, transparent); }
.lw-shared-intro { display:flex; align-items:flex-start; gap:14px; }
.lw-shared-empty .lw-welcome-mark { margin:0; flex:none; width:46px; height:46px; border-radius:13px; }
.lw-shared-intro-text { flex:1; min-width:0; }
.lw-shared-empty .lw-welcome-title { font-size:13.5px; line-height:1.45; }
.lw-shared-empty .lw-welcome-sub { margin-top:6px; max-width:none; text-align:left; }
.lw-shared-drop { display:flex; align-items:center; gap:12px; width:100%; margin-top:16px; padding:13px 14px; border:1.5px dashed color-mix(in srgb, var(--lw-accent) 42%, var(--lw-line)); border-radius:12px; background:color-mix(in srgb, var(--lw-accent) 5%, var(--lw-surface)); color:var(--lw-text); font:inherit; text-align:left; cursor:pointer; transition:border-color .14s ease, background .14s ease, box-shadow .14s ease; }
.lw-shared-drop:hover:not(:disabled) { border-color:var(--lw-accent); background:color-mix(in srgb, var(--lw-accent) 10%, var(--lw-surface)); }
.lw-shared-drop:focus-visible { outline:2px solid var(--lw-accent); outline-offset:1px; }
.lw-shared-drop:disabled { opacity:.72; cursor:progress; }
.lw-shared-drop-on, .lw-shared-drop-on:hover:not(:disabled) { border-color:var(--lw-accent); border-style:solid; background:color-mix(in srgb, var(--lw-accent) 14%, var(--lw-surface)); box-shadow:0 0 0 3px color-mix(in srgb, var(--lw-accent) 18%, transparent); }
.lw-shared-drop-icon { display:inline-flex; align-items:center; justify-content:center; width:40px; height:40px; flex:none; border-radius:10px; background:color-mix(in srgb, var(--lw-accent) 13%, transparent); color:var(--lw-accent); }
.lw-shared-drop-main { display:flex; flex-direction:column; gap:3px; flex:1; min-width:0; }
.lw-shared-drop-title { font-size:12.5px; font-weight:680; line-height:1.45; }
.lw-shared-drop-sub { font-size:11px; color:var(--lw-muted); line-height:1.5; }
.lw-shared-drop-cta { flex:none; padding:6px 12px; border:1px solid color-mix(in srgb, var(--lw-accent) 38%, var(--lw-line)); border-radius:8px; background:var(--lw-surface); color:var(--lw-accent); font-size:11.5px; font-weight:650; transition:background .14s ease, color .14s ease, border-color .14s ease; }
.lw-shared-drop:hover:not(:disabled) .lw-shared-drop-cta, .lw-shared-drop-on .lw-shared-drop-cta { background:var(--lw-accent); border-color:var(--lw-accent); color:var(--lw-accent-ink, #fff); }
.lw-shared-empty .lw-import-pwd-box { width:auto; margin:12px 0 0; }
.lw-shared-steps { display:flex; flex-wrap:wrap; align-items:center; gap:6px 10px; margin-top:13px; font-size:11px; line-height:1.5; color:var(--lw-muted); }
.lw-shared-step { display:inline-flex; align-items:center; gap:6px; }
.lw-shared-step b { display:inline-flex; align-items:center; justify-content:center; width:16px; height:16px; border-radius:999px; background:color-mix(in srgb, var(--lw-accent) 12%, transparent); color:var(--lw-accent); font-size:10px; font-weight:700; }
.lw-shared-step-sep { color:var(--lw-line); }
.lw-shared-drop-banner { position:sticky; top:0; z-index:2; margin:0 0 12px; padding:10px 14px; border:1.5px dashed var(--lw-accent); border-radius:10px; background:color-mix(in srgb, var(--lw-accent) 12%, var(--lw-surface)); color:var(--lw-accent); font-size:12px; font-weight:650; text-align:center; }
.lw-modal.lw-bk-modal { width:880px; max-width:94vw; height:700px; max-height:92vh; border-radius:18px; box-shadow:0 28px 72px rgba(15,23,42,.26); }
.lw-bk-modal .lw-modal-head { padding:16px 22px 13px; align-items:center; gap:13px; }
.lw-bk-head-mark { width:42px; height:42px; flex:none; border-radius:12px; display:grid; place-items:center; background:color-mix(in srgb, var(--lw-accent) 12%, transparent); color:var(--lw-accent); }
.lw-bk-modal .lw-modal-head h3 { font-size:18px; font-weight:700; }
.lw-bk-modal .lw-modal-sub { margin:2px 0 0; line-height:1.5; font-size:12px; }
.lw-bk-modal .lw-modal-body { padding:14px 22px 16px; }
.lw-bk-modal .lw-modal-foot { padding:12px 22px; }
.lw-bk-modal .lw-bk-switch { display:grid; grid-template-columns:repeat(2, minmax(0,1fr)); gap:4px; padding:4px; margin-bottom:10px; border-radius:14px; background:color-mix(in srgb, var(--lw-line) 34%, var(--lw-surface)); }
.lw-bk-modal .lw-bk-switch-item { display:flex; flex-direction:row; align-items:center; justify-content:center; gap:11px; min-height:56px; padding:8px 14px; border:0; border-radius:11px; background:transparent; color:var(--lw-muted); text-align:left; transition:background .16s ease, color .16s ease, box-shadow .16s ease; }
.lw-bk-modal .lw-bk-switch-item:hover:not(.lw-bk-switch-on) { color:var(--lw-text); background:color-mix(in srgb, var(--lw-surface) 62%, transparent); }
.lw-bk-modal .lw-bk-switch-item > svg { box-sizing:border-box; width:38px; height:38px; flex:none; padding:8px; border-radius:10px; background:color-mix(in srgb, var(--lw-line) 22%, transparent); color:var(--lw-muted); transition:background .16s ease, color .16s ease; }
.lw-bk-modal .lw-bk-switch-text { display:flex; flex-direction:column; min-width:0; }
.lw-bk-modal .lw-bk-switch-title { font-size:15px; font-weight:700; line-height:1.3; }
.lw-bk-modal .lw-bk-switch-sub { font-size:11.5px; line-height:1.4; }
.lw-bk-modal .lw-bk-switch-on { background:var(--lw-accent); color:var(--lw-accent-ink, #fff); box-shadow:0 6px 16px color-mix(in srgb, var(--lw-accent) 30%, transparent); }
.lw-bk-modal .lw-bk-switch-on > svg { background:color-mix(in srgb, var(--lw-accent-ink, #fff) 18%, transparent); color:var(--lw-accent-ink, #fff); }
.lw-bk-modal .lw-bk-switch-on .lw-bk-switch-title { color:var(--lw-accent-ink, #fff); }
.lw-bk-modal .lw-bk-switch-on .lw-bk-switch-sub { color:color-mix(in srgb, var(--lw-accent-ink, #fff) 84%, transparent); }
.lw-bk-pane { display:flex; flex-direction:column; gap:6px; }
.lw-bk-stepper { display:grid; grid-template-columns:repeat(3, minmax(0,1fr)); gap:10px; margin-bottom:10px; }
.lw-bk-step-tab { display:flex; align-items:center; gap:10px; min-height:54px; padding:8px 14px; border:1px solid var(--lw-line); border-radius:12px; background:color-mix(in srgb, var(--lw-line) 9%, var(--lw-surface)); color:var(--lw-muted); font:inherit; text-align:left; cursor:pointer; transition:border-color .14s ease, background .14s ease, color .14s ease; }
.lw-bk-step-tab:hover:not(:disabled) { border-color:color-mix(in srgb, var(--lw-accent) 28%, var(--lw-line)); color:var(--lw-text); }
.lw-bk-step-tab:disabled { cursor:default; opacity:.72; }
.lw-bk-step-tab-no { display:inline-flex; align-items:center; justify-content:center; width:26px; height:26px; flex:none; border-radius:999px; background:color-mix(in srgb, var(--lw-line) 20%, transparent); color:var(--lw-muted); font-size:12.5px; font-weight:700; }
.lw-bk-step-tab-main { display:flex; flex-direction:column; min-width:0; }
.lw-bk-step-tab-title { font-size:13.5px; font-weight:680; line-height:1.35; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
.lw-bk-step-tab-sub { font-size:11.5px; line-height:1.4; color:var(--lw-muted); overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
.lw-bk-step-tab-on { background:var(--lw-surface); border-color:color-mix(in srgb, var(--lw-accent) 30%, var(--lw-line)); color:var(--lw-text); box-shadow:0 2px 8px rgba(15,23,42,.08); }
.lw-bk-step-tab-on .lw-bk-step-tab-no { background:var(--lw-accent); color:var(--lw-accent-ink, #fff); }
.lw-bk-step-tab-on .lw-bk-step-tab-title { color:var(--lw-accent); }
.lw-bk-step-tab-done .lw-bk-step-tab-no { background:color-mix(in srgb, var(--lw-accent) 14%, transparent); color:var(--lw-accent); }
.lw-bk-step-tab-done .lw-bk-step-tab-title { color:var(--lw-text); }
.lw-bk-section { padding:14px 18px 15px; border:1px solid var(--lw-line); border-radius:14px; background:color-mix(in srgb, var(--lw-accent) 2.5%, var(--lw-surface)); }
.lw-bk-modal .lw-modal-alert { margin:0 0 10px; padding:8px 12px; border-radius:10px; font-size:12.5px; line-height:1.5; color:color-mix(in srgb, #dc2626 68%, var(--lw-text)); }
.lw-bk-modal .lw-pwd-alert { color:color-mix(in srgb, #dc2626 68%, var(--lw-text)); }
.lw-bk-sec-head { display:flex; align-items:center; flex-wrap:wrap; gap:6px 9px; margin-bottom:12px; }
.lw-bk-sec-no { display:inline-flex; align-items:center; justify-content:center; width:22px; height:22px; flex:none; border-radius:999px; background:color-mix(in srgb, var(--lw-accent) 14%, transparent); color:var(--lw-accent); font-size:12px; font-weight:700; }
.lw-bk-sec-title { font-size:14.5px; font-weight:700; color:var(--lw-text); }
.lw-bk-sec-hint { font-size:12px; color:var(--lw-muted); }
.lw-bk-sublabel { margin:6px 0 5px; font-size:12.5px; font-weight:600; color:var(--lw-muted); }
.lw-bk-choices-row { display:grid; grid-template-columns:repeat(2, minmax(0,1fr)); gap:10px; }
.lw-bk-choices-col { display:grid; grid-template-columns:repeat(3, minmax(0,1fr)); gap:10px; }
.lw-bk-modal .lw-choice { border-color:var(--lw-line); background:var(--lw-surface); border-radius:11px; padding:10px 13px; gap:9px; align-items:flex-start; }
.lw-bk-choices-row .lw-choice { align-items:center; }
.lw-bk-modal .lw-choice-dot { width:16px; font-size:13px; line-height:1.25; }
.lw-bk-choices-row .lw-choice-dot { margin-top:0; }
.lw-bk-choices-col .lw-choice-dot { margin-top:2px; }
.lw-bk-modal .lw-choice-title { font-size:13.5px; line-height:1.4; }
.lw-bk-modal .lw-choice-sub { font-size:12px; line-height:1.5; margin-top:2px; }
.lw-bk-modal .lw-choice-on { border-color:color-mix(in srgb, var(--lw-accent) 34%, var(--lw-line)); background:color-mix(in srgb, var(--lw-accent) 4%, var(--lw-surface)); box-shadow:none; }
.lw-bk-modal .lw-choice-on .lw-choice-title { color:var(--lw-accent); }
.lw-bk-modal .lw-picklist { margin-top:0; border:1px solid var(--lw-line); border-radius:12px; padding:6px; background:var(--lw-surface); max-height:100px; overflow:auto; }
.lw-bk-modal .lw-pickrow { padding:4px 10px; font-size:13px; border-radius:8px; }
.lw-bk-modal .lw-picker-check { width:18px; font-size:14px; }
.lw-bk-modal .lw-pickrow .lw-count { font-size:11.5px; }
.lw-bk-modal .lw-filepick { min-height:76px; padding:13px 16px; gap:13px; border-radius:13px; }
.lw-bk-modal .lw-filepick-icon { width:44px; height:44px; border-radius:11px; }
.lw-bk-modal .lw-filepick-title { font-size:14px; }
.lw-bk-modal .lw-filepick-sub { font-size:12px; }
.lw-bk-pwd { padding:12px 14px; border:1px solid color-mix(in srgb, var(--lw-accent) 24%, var(--lw-line)); border-radius:12px; background:var(--lw-surface); transition:border-color .16s ease, background .16s ease, box-shadow .16s ease; }
.lw-bk-pwd-alert { border-color:color-mix(in srgb,#dc2626 48%, var(--lw-line)); background:color-mix(in srgb,#dc2626 5%, var(--lw-surface)); box-shadow:0 0 0 3px color-mix(in srgb,#dc2626 12%, transparent); }
.lw-bk-pwd .lw-input { background:var(--lw-surface); height:42px; line-height:40px; font-size:13.5px; }
.lw-bk-pwd-alert .lw-input { background:transparent; }
.lw-bk-pwd-row { display:grid; grid-template-columns:repeat(2, minmax(0,1fr)); gap:12px; }
.lw-bk-pwd-meta { margin-top:8px; }
.lw-bk-pwd-meta .lw-count { font-size:12px; }
.lw-bk-dirrow { display:flex; align-items:center; gap:10px; flex-wrap:wrap; }
.lw-bk-dir { display:flex; align-items:center; gap:10px; min-width:200px; flex:1; padding:9px 12px; border:1px solid var(--lw-line); border-radius:10px; background:var(--lw-surface); }
.lw-bk-dir-label { flex:none; font-size:12px; font-weight:650; color:var(--lw-muted); }
.lw-bk-dir-path { flex:1; min-width:0; font-size:12.5px; color:var(--lw-text); white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
.lw-bk-dirrow .lw-btn { padding:8px 14px; font-size:12.5px; border-radius:9px; }
.lw-bk-modal .lw-bk-note { margin-top:9px; font-size:12px; line-height:1.6; }
.lw-bk-pickhead { display:flex; align-items:center; justify-content:space-between; gap:8px; margin:6px 0 3px; }
.lw-bk-pickhead .lw-bk-sublabel { margin:0; }
.lw-bk-pick-actions { display:inline-flex; align-items:center; gap:4px; }
.lw-bk-linkbtn { padding:3px 8px; border:0; border-radius:7px; background:transparent; color:var(--lw-accent); font:inherit; font-size:12px; font-weight:600; cursor:pointer; }
.lw-bk-linkbtn:hover:not(:disabled) { background:color-mix(in srgb, var(--lw-accent) 9%, transparent); }
.lw-bk-linkbtn:disabled { color:var(--lw-muted); cursor:default; }
.lw-bk-checks { display:grid; grid-template-columns:repeat(2, minmax(0,1fr)); gap:10px; }
.lw-bk-check { display:grid; grid-template-columns:18px minmax(0,1fr); align-items:start; gap:10px; width:100%; padding:9px 12px; border:1px solid var(--lw-line); border-radius:11px; background:var(--lw-surface); color:inherit; font:inherit; text-align:left; cursor:pointer; transition:border-color .12s ease, background .12s ease; }
.lw-bk-check-wide { grid-column:1 / -1; }
button.lw-bk-check:hover { border-color:color-mix(in srgb, var(--lw-accent) 28%, var(--lw-line)); }
.lw-bk-check-on { border-color:color-mix(in srgb, var(--lw-accent) 30%, var(--lw-line)); background:color-mix(in srgb, var(--lw-accent) 3%, var(--lw-surface)); }
.lw-bk-check-box { display:inline-flex; align-items:center; justify-content:center; width:18px; height:18px; margin-top:1px; border:1.5px solid color-mix(in srgb, var(--lw-line) 60%, var(--lw-muted)); border-radius:5px; background:var(--lw-surface); color:transparent; font-size:12px; font-weight:700; line-height:1; }
.lw-bk-check-on .lw-bk-check-box { border-color:var(--lw-accent); background:var(--lw-accent); color:var(--lw-accent-ink, #fff); }
.lw-bk-check-locked { cursor:default; }
.lw-bk-check-title { display:flex; align-items:center; flex-wrap:wrap; gap:7px; font-size:13px; font-weight:650; line-height:1.4; color:var(--lw-text); }
.lw-bk-check-tag { padding:2px 7px; border-radius:999px; background:color-mix(in srgb, var(--lw-line) 16%, transparent); color:var(--lw-muted); font-size:10.5px; font-weight:600; }
.lw-bk-check-sub { display:block; margin-top:3px; font-size:12px; line-height:1.5; color:var(--lw-muted); }
.lw-bk-foot-sum { flex:1; min-width:0; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; font-size:12.5px; }
.lw-bk-modal .lw-bk-foot-sum-err { color:color-mix(in srgb, #dc2626 68%, var(--lw-text)); font-weight:600; }
.lw-bk-modal .lw-btn-lg { padding:9px 22px; font-size:13.5px; border-radius:10px; }
@media (max-height: 790px) {
  .lw-modal.lw-bk-modal { height:590px; }
  .lw-bk-modal .lw-modal-head { padding:10px 20px 9px; gap:11px; }
  .lw-bk-head-mark { width:36px; height:36px; border-radius:10px; }
  .lw-bk-modal .lw-modal-head h3 { font-size:16px; }
  .lw-bk-modal .lw-modal-sub { font-size:11.5px; }
  .lw-bk-modal .lw-modal-body { padding:10px 20px 10px; }
  .lw-bk-modal .lw-modal-foot { padding:8px 20px; }
  .lw-bk-modal .lw-bk-switch { margin-bottom:8px; padding:3px; border-radius:12px; }
  .lw-bk-modal .lw-bk-switch-item { min-height:46px; padding:5px 12px; gap:9px; border-radius:9px; }
  .lw-bk-modal .lw-bk-switch-item > svg { width:32px; height:32px; padding:6px; border-radius:9px; }
  .lw-bk-modal .lw-bk-switch-title { font-size:14px; }
  .lw-bk-modal .lw-bk-switch-sub { font-size:11px; }
  .lw-bk-stepper { gap:8px; margin-bottom:8px; }
  .lw-bk-step-tab { min-height:44px; padding:6px 12px; gap:8px; border-radius:10px; }
  .lw-bk-step-tab-no { width:24px; height:24px; font-size:12px; }
  .lw-bk-step-tab-title { font-size:12.5px; }
  .lw-bk-step-tab-sub { font-size:11px; }
  .lw-bk-section { padding:11px 15px 12px; border-radius:12px; }
  .lw-bk-sec-head { margin-bottom:8px; gap:5px 8px; }
  .lw-bk-sec-no { width:20px; height:20px; font-size:11.5px; }
  .lw-bk-sec-title { font-size:13.5px; }
  .lw-bk-sec-hint { font-size:11.5px; }
  .lw-bk-sublabel { margin:4px 0 4px; font-size:12px; }
  .lw-bk-choices-row, .lw-bk-choices-col { gap:8px; }
  .lw-bk-modal .lw-choice { padding:8px 11px; }
  .lw-bk-modal .lw-choice-title { font-size:13px; }
  .lw-bk-modal .lw-choice-sub { font-size:11.5px; }
  .lw-bk-pickhead { margin:7px 0 4px; }
  .lw-bk-modal .lw-picklist { max-height:56px; padding:4px; }
  .lw-bk-modal .lw-pickrow { padding:5px 9px; font-size:12.5px; }
  .lw-bk-checks { gap:8px; }
  .lw-bk-check { padding:8px 11px; gap:9px; }
  .lw-bk-check-title { font-size:12.5px; }
  .lw-bk-check-sub { font-size:11.5px; margin-top:2px; }
  .lw-bk-modal .lw-filepick { min-height:62px; padding:9px 13px; gap:11px; }
  .lw-bk-modal .lw-filepick-icon { width:38px; height:38px; }
  .lw-bk-modal .lw-filepick-title { font-size:13.5px; }
  .lw-bk-modal .lw-bk-note { margin-top:6px; font-size:11.5px; }
  .lw-bk-pwd { padding:9px 12px; }
  .lw-bk-pwd-meta { margin-top:6px; }
  .lw-bk-modal .lw-modal-alert { margin:0 0 8px; padding:6px 11px; font-size:12px; }
  .lw-bk-modal .lw-btn-lg { padding:8px 18px; font-size:13px; }
}
.lw-modal-wide { width:760px; }
.lw-form { display:grid; grid-template-columns:1fr 1fr; gap:8px 14px; margin-top:10px; }
.lw-form-item { display:flex; flex-direction:column; gap:3px; min-width:0; }
.lw-form-item-wide { grid-column:1 / -1; }
.lw-form-item .lw-label { margin-bottom:0; min-height:14px; line-height:14px; }
.lw-course:hover .lw-cover-actions { opacity:1; }
.lw-levels { margin-top:8px; display:grid; gap:5px; }
.lw-level-row { display:grid; grid-template-columns:16px minmax(0,1fr) auto; align-items:center; gap:8px; }
.lw-req { color:#dc2626; margin-left:3px; }
.lw-cover-preview { display:flex; align-items:center; gap:10px; margin-top:10px; padding-top:10px; border-top:1px solid var(--lw-line); }
.lw-cover-sm { width:104px; aspect-ratio:16 / 9; border-radius:7px; gap:3px; flex:none; }
.lw-cover-sm .lw-cover-mark { width:32px; height:32px; border-radius:10px; }
.lw-cover-sm .lw-cover-mark svg { width:18px; height:18px; }
.lw-cover-sm .lw-cover-tag { font-size:7px; letter-spacing:.16em; text-indent:.16em; }
.lw-cover-sm .lw-cover-badge { padding:2px 7px 3px 8px; border-radius:0 7px 0 7px; box-shadow:0 2px 5px color-mix(in srgb, var(--lw-accent) 30%, transparent), inset 0 1px 0 rgba(255,255,255,.32); }
.lw-cover-sm .lw-cover-badge > i { font-size:8.5px; letter-spacing:.04em; }
.lw-search { width:100%; font:inherit; font-size:11.5px; color:inherit; background:transparent; border:1px solid var(--lw-line); border-radius:6px; padding:5px 8px; }
.lw-search:focus { outline:none; border-color:var(--lw-accent); }
.lw-toolbar { display:flex; align-items:center; gap:6px; padding:0 12px 8px; }
.lw-count { font-size:10.5px; color:var(--lw-muted); font-variant-numeric:tabular-nums; }
.lw-col { min-height:0; overflow:auto; padding:16px 0; }
.lw-cols > .lw-col:first-child { padding-top:6px; }
.lw-col + .lw-col { border-left:1px solid var(--lw-line); }
.lw-book-nav { gap:4px; }
.lw-book-pos { font-size:10.5px; color:var(--lw-muted); font-variant-numeric:tabular-nums; padding:0 2px; }
/* 教学预览翻书效果：前一页纸页绕书脊翻走，露出下一节；进入预览时整页像翻书一样打开 */
.lw-pv-stage { overflow-x:hidden; }
.lw-pv-page.lw-pv-open { transform-origin:left center; animation:lw-pvopen 1.1s cubic-bezier(.25,.6,.25,1) both; }
@keyframes lw-pvopen {
  0% { opacity:.25; transform:perspective(3600px) rotateY(-44deg); }
  70% { opacity:1; }
  100% { opacity:1; transform:perspective(3600px) rotateY(0deg); }
}
.lw-pv-sheet { position:absolute; inset:0; z-index:5; overflow:hidden; pointer-events:none; padding:24px 40px 120px; background:var(--lw-surface); backface-visibility:hidden; will-change:transform; }
.lw-pv-sheet::after { content:''; position:absolute; inset:0; pointer-events:none; background:linear-gradient(90deg, rgba(15,23,42,.16), rgba(15,23,42,0) 16%, rgba(15,23,42,0) 82%, rgba(15,23,42,.1)); }
.lw-pv-sheet-next { transform-origin:left center; box-shadow:28px 0 54px rgba(15,23,42,.18); animation:lw-pvsheet-next 1.25s cubic-bezier(.38,.06,.3,1) both; }
.lw-pv-sheet-prev { transform-origin:right center; box-shadow:-28px 0 54px rgba(15,23,42,.18); animation:lw-pvsheet-prev 1.25s cubic-bezier(.38,.06,.3,1) both; }
@keyframes lw-pvsheet-next {
  0% { transform:perspective(3200px) rotateY(0deg); }
  100% { transform:perspective(3200px) rotateY(-104deg); }
}
@keyframes lw-pvsheet-prev {
  0% { transform:perspective(3200px) rotateY(0deg); }
  100% { transform:perspective(3200px) rotateY(104deg); }
}
.lw-pv-cast { position:absolute; inset:0; z-index:4; pointer-events:none; }
.lw-pv-cast-next { background:linear-gradient(90deg, rgba(15,23,42,.22), rgba(15,23,42,0) 60%); animation:lw-pvcast 1.25s ease-out both; }
.lw-pv-cast-prev { background:linear-gradient(270deg, rgba(15,23,42,.22), rgba(15,23,42,0) 60%); animation:lw-pvcast 1.25s ease-out both; }
@keyframes lw-pvcast { 0% { opacity:0; } 30% { opacity:1; } 70% { opacity:.55; } 100% { opacity:0; } }
@media (prefers-reduced-motion: reduce) { .lw-pv-page.lw-pv-open, .lw-pv-sheet-next, .lw-pv-sheet-prev, .lw-pv-cast-next, .lw-pv-cast-prev { animation:none; } .lw-pv-sheet, .lw-pv-cast { display:none; } }
.lw-cap { display:flex; align-items:center; gap:8px; padding:2px 18px 6px; font-size:11px; font-weight:600; letter-spacing:.05em; text-transform:uppercase; color:var(--lw-muted); }
.lw-item { display:flex; align-items:center; gap:8px; margin:1px 10px; padding:6px 8px; border-radius:7px; cursor:pointer; font-size:12.5px; line-height:1.45; transition:background .1s ease; }
.lw-item:hover { background:var(--lw-soft); }
.lw-item-on { background:var(--lw-soft); font-weight:600; }
.lw-item-title { flex:1; min-width:0; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
.lw-node-no { flex:none; min-width:20px; color:var(--lw-muted); font-size:10.5px; font-weight:600; line-height:1.65; text-align:right; font-variant-numeric:tabular-nums; opacity:.7; }
.lw-item-on .lw-node-no { color:var(--lw-accent); opacity:1; }
.lw-node-heading { display:flex; align-items:center; gap:2px; min-width:0; margin-top:2px; }
.lw-item-meta { font-size:10.5px; color:var(--lw-muted); font-variant-numeric:tabular-nums; white-space:nowrap; }
.lw-dot { width:6px; height:6px; border-radius:50%; flex:none; }
.lw-dot-idle { border:1.2px solid var(--lw-muted); opacity:.45; }
.lw-dot-draft { background:var(--lw-muted); }
.lw-dot-done { background:var(--lw-accent); }
.lw-dot-exported { border:1.5px solid var(--lw-accent); }
.lw-node { padding-left:var(--lw-indent, 8px); column-gap:4px; }
.lw-node .lw-node-no { min-width:14px; text-align:center; margin-right:-2px; }
.lw-node[data-depth='1'] { background:linear-gradient(to right, transparent 0, transparent 26px, var(--lw-line) 26px, var(--lw-line) 27px, transparent 27px); }
.lw-node[data-depth='2'] { background:linear-gradient(to right, transparent 0, transparent 44px, var(--lw-line) 44px, var(--lw-line) 45px, transparent 45px); }
.lw-node-orphan { opacity:.42; }
.lw-node-key { background:color-mix(in srgb, var(--lw-accent) 10%, transparent); box-shadow:inset 3px 0 0 var(--lw-accent); font-weight:600; }
.lw-node-key:hover { background:color-mix(in srgb, var(--lw-accent) 16%, transparent); }
.lw-node-key .lw-item-title { color:var(--lw-accent); }
.lw-node-key-mark { flex:none; color:#eab308; font-size:12px; line-height:1; text-shadow:0 0 6px rgba(234,179,8,.45); }
.lw-class-strip { display:flex; flex-wrap:wrap; align-items:center; gap:5px; padding:0 18px 8px; }
.lw-class-chip { display:inline-flex; align-items:center; gap:4px; max-width:100%; border:1px solid color-mix(in srgb, var(--tc-color) 30%, var(--lw-line)); background:color-mix(in srgb, var(--tc-color) 7%, transparent); color:var(--lw-text); border-radius:999px; padding:2px 8px 2px 6px; font:inherit; font-size:10.5px; line-height:1.5; cursor:pointer; }
.lw-class-chip:hover { background:color-mix(in srgb, var(--tc-color) 14%, transparent); }
.lw-class-chip-on { border-color:var(--tc-color); box-shadow:0 0 0 1px var(--tc-color); background:color-mix(in srgb, var(--tc-color) 13%, transparent); font-weight:600; }
.lw-class-chip-dot { width:7px; height:7px; border-radius:50%; background:var(--tc-color); flex:none; }
.lw-class-chip-name { font-weight:650; max-width:76px; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
.lw-class-chip-now { color:var(--lw-muted); max-width:82px; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; font-variant-numeric:tabular-nums; }
.lw-class-chip-on .lw-class-chip-now { color:var(--tc-color); }
.lw-mm { --mm-accent: var(--lw-accent); --mm-line: color-mix(in srgb, var(--lw-accent) 24%, var(--lw-line)); --mm-tint: color-mix(in srgb, var(--lw-accent) 10%, var(--lw-surface)); --mm-soft: color-mix(in srgb, var(--lw-soft) 70%, var(--lw-surface)); display:flex; flex-direction:column; height:100%; min-height:0; background:var(--mm-soft); }
.lw-mm-bar { display:flex; align-items:center; gap:8px; flex-wrap:wrap; padding:10px 18px; border-bottom:1px solid var(--lw-line); background:var(--lw-surface); }
.lw-mm-seg { display:inline-flex; border:1px solid var(--mm-line); border-radius:7px; overflow:hidden; }
.lw-mm-seg button { border:0; background:transparent; color:var(--lw-muted); padding:5px 11px; font:inherit; font-size:12px; cursor:pointer; }
.lw-mm-seg button.lw-mm-on { background:var(--mm-tint); color:var(--mm-accent); font-weight:650; }
.lw-mm-input { border:1px solid var(--lw-line); border-radius:7px; padding:5px 9px; font:inherit; font-size:12px; color:var(--lw-text); background:var(--lw-field); outline:none; width:150px; }
.lw-mm-input:focus { border-color:var(--mm-accent); }
.lw-mm-zoom { display:inline-flex; align-items:center; gap:3px; color:var(--lw-muted); font-size:11px; font-variant-numeric:tabular-nums; }
.lw-mm-stage { position:relative; flex:1; min-height:0; overflow:auto; cursor:grab; background-image:radial-gradient(color-mix(in srgb, var(--lw-accent) 18%, transparent) 1px, transparent 1px); background-size:20px 20px; }
.lw-mm-stage:active { cursor:grabbing; }
.lw-mm-canvas { transform-origin:0 0; }
.lw-mm-node { cursor:pointer; }
.lw-mm-node:hover rect:first-of-type { filter:brightness(.985); }
.lw-mm-hint { padding:6px 16px; border-top:1px solid var(--lw-line); background:var(--lw-surface); font-size:11px; color:var(--lw-muted); display:flex; gap:12px; flex-wrap:wrap; align-items:center; }
.lw-mm-legend { display:inline-flex; align-items:center; gap:4px; }
.lw-mm-legend i { width:7px; height:7px; border-radius:50%; display:inline-block; flex:none; }
.lw-class-add { border:1px dashed var(--lw-line); background:transparent; color:var(--lw-muted); border-radius:999px; padding:2px 8px; font:inherit; font-size:10.5px; line-height:1.5; cursor:pointer; white-space:nowrap; }
.lw-class-add:hover { color:var(--lw-accent); border-color:var(--lw-accent); background:color-mix(in srgb, var(--lw-accent) 7%, transparent); }
.lw-class-marks { display:inline-flex; align-items:center; gap:3px; flex:none; max-width:128px; overflow:hidden; }
.lw-class-tag { flex:none; max-width:76px; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; border-radius:999px; padding:1px 6px; font-size:9.5px; font-weight:650; line-height:1.55; color:var(--tc-color); background:color-mix(in srgb, var(--tc-color) 11%, transparent); border:1px solid color-mix(in srgb, var(--tc-color) 32%, transparent); }
.lw-item.lw-node-current { background:color-mix(in srgb, var(--lw-accent) 8%, transparent); box-shadow:inset 2px 0 0 var(--lw-accent); }
.lw-item.lw-node-current:hover, .lw-item.lw-node-current.lw-item-on { background:color-mix(in srgb, var(--lw-accent) 12%, transparent); }
.lw-progress-check { flex:none; color:var(--tc-color,#16a34a); font-size:11px; font-weight:750; line-height:1; }
.lw-class-board { margin:4px 0 20px; }
.lw-class-board-cap { display:flex; align-items:center; justify-content:space-between; gap:10px; }
.lw-class-empty { margin-top:6px; padding:11px 13px; border:1px dashed var(--lw-line); border-radius:9px; font-size:11.5px; color:var(--lw-muted); line-height:1.7; }
.lw-class-rows { display:flex; flex-direction:column; gap:7px; margin-top:6px; }
.lw-class-row { display:flex; gap:10px; align-items:flex-start; border:1px solid var(--lw-line); border-radius:10px; padding:9px 12px; cursor:pointer; background:transparent; transition:border-color .12s ease, background .12s ease; }
.lw-class-row:hover { border-color:color-mix(in srgb, var(--tc-color) 48%, var(--lw-line)); }
.lw-class-row-on { border-color:var(--tc-color); box-shadow:0 0 0 1px var(--tc-color) inset; background:color-mix(in srgb, var(--tc-color) 5%, transparent); }
.lw-class-row-dot { width:9px; height:9px; border-radius:50%; background:var(--tc-color); flex:none; margin-top:5px; box-shadow:0 0 0 3px color-mix(in srgb, var(--tc-color) 16%, transparent); }
.lw-class-row-main { flex:1; min-width:0; }
.lw-class-row-top { display:flex; align-items:center; gap:8px; flex-wrap:wrap; }
.lw-class-row-name { font-size:13px; font-weight:650; }
.lw-class-row-status { font-size:11px; color:var(--lw-muted); margin-left:auto; font-variant-numeric:tabular-nums; }
.lw-class-row-actions { display:inline-flex; gap:2px; }
.lw-class-mini { border:0; background:transparent; color:var(--lw-muted); font:inherit; font-size:10.5px; padding:1px 4px; border-radius:4px; cursor:pointer; }
.lw-class-mini:hover { color:var(--lw-text); background:var(--lw-soft); }
.lw-class-mini-danger:hover { color:#dc2626; }
.lw-class-row-track { height:5px; border-radius:999px; background:var(--lw-soft); overflow:hidden; margin-top:6px; }
.lw-class-row-track > i { display:block; height:100%; border-radius:inherit; background:var(--tc-color); transition:width .3s ease; }
.lw-class-row-now { display:flex; gap:14px; flex-wrap:wrap; margin-top:6px; font-size:11.5px; color:var(--lw-muted); line-height:1.6; }
.lw-class-row-now b { font-weight:600; color:var(--lw-text); }
.lw-class-goto { flex:none; margin-left:auto; border:1px solid color-mix(in srgb, var(--tc-color) 40%, var(--lw-line)); background:color-mix(in srgb, var(--tc-color) 7%, transparent); color:var(--tc-color); font-size:10.5px; line-height:1.5; padding:2px 8px; border-radius:999px; cursor:pointer; transition:background .12s ease; }
.lw-class-goto:hover { background:color-mix(in srgb, var(--tc-color) 16%, transparent); }
.lw-check-list { display:flex; flex-direction:column; gap:6px; margin-top:4px; max-height:240px; overflow:auto; }
.lw-check-item { display:flex; align-items:center; gap:8px; padding:7px 10px; border:1px solid var(--lw-line); border-radius:8px; cursor:pointer; font-size:12.5px; }
.lw-check-item:hover { background:var(--lw-soft); }
.lw-check-item input { accent-color:var(--lw-accent); }

.lw-empty-block { margin:22px 18px; padding:22px 16px; border:1px dashed var(--lw-line); border-radius:10px; text-align:center; font-size:12px; color:var(--lw-muted); line-height:1.7; }
.lw-mid-head { padding:2px 22px 14px; }
.lw-crumb { font-size:11px; color:var(--lw-muted); margin-bottom:6px; }
.lw-mid-title { font-size:15px; font-weight:620; }
.lw-chips { display:flex; gap:6px; margin-top:8px; flex-wrap:wrap; }
.lw-chip { font-size:10.5px; padding:2px 8px; border-radius:999px; background:var(--lw-soft); color:var(--lw-muted); font-variant-numeric:tabular-nums; }
.lw-card { display:flex; align-items:center; gap:11px; margin:0 18px 8px; padding:11px 13px; border:1px solid var(--lw-line); border-radius:9px; cursor:pointer; transition:border-color .12s ease, box-shadow .12s ease, transform .12s ease; }
.lw-card:hover { border-color:color-mix(in srgb, var(--lw-accent) 45%, var(--lw-line)); box-shadow:0 2px 10px rgba(15,23,42,.05); }
.lw-card-on { border-color:var(--lw-accent); box-shadow:0 0 0 1px var(--lw-accent) inset; }
.lw-glyph { width:28px; height:28px; flex:none; display:grid; place-items:center; border-radius:7px; background:var(--lw-soft); font-size:12px; color:var(--lw-muted); }
.lw-card-on .lw-glyph { background:color-mix(in srgb, var(--lw-accent) 12%, transparent); color:var(--lw-accent); }
.lw-card-body { flex:1; min-width:0; }
.lw-card-title { font-size:12.5px; font-weight:560; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
.lw-card-meta { margin-top:3px; font-size:10.5px; color:var(--lw-muted); }
.lw-pill { font-size:10px; padding:2px 7px; border-radius:999px; white-space:nowrap; border:1px solid transparent; }
.lw-pill-idle { color:var(--lw-muted); border-color:var(--lw-line); }
.lw-pill-draft { color:var(--lw-muted); background:var(--lw-soft); }
.lw-pill-done { color:var(--lw-accent); background:color-mix(in srgb, var(--lw-accent) 11%, transparent); }
.lw-pill-exported { color:var(--lw-accent); border-color:color-mix(in srgb, var(--lw-accent) 45%, transparent); }
.lw-actions { display:flex; flex-wrap:wrap; gap:7px; padding:6px 18px 18px; }
.lw-editor-head { display:flex; align-items:center; gap:9px; padding:4px 22px 14px; }
.lw-editor-title { font-size:13.5px; font-weight:620; flex:1; min-width:0; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
.lw-field { padding:0 22px 16px; }
.lw-label { font-size:11px; font-weight:600; letter-spacing:.02em; color:var(--lw-muted); margin-bottom:6px; display:flex; align-items:center; gap:6px; }
.lw-req { color:#dc2626; font-size:13px; font-weight:700; line-height:1; }
.lw-input, .lw-area { width:100%; font:inherit; font-size:12.5px; line-height:1.7; color:inherit; background:transparent; border:1px solid var(--lw-line); border-radius:8px; padding:8px 10px; transition:border-color .12s ease, box-shadow .12s ease; }
.lw-area { resize:vertical; min-height:78px; }
.lw-input:focus, .lw-area:focus { outline:none; border-color:var(--lw-accent); box-shadow:0 0 0 3px color-mix(in srgb, var(--lw-accent) 12%, transparent); }
.lw-input-lit { border-color:var(--lw-accent) !important; box-shadow:0 0 0 3px color-mix(in srgb,var(--lw-accent) 14%, transparent), 0 0 14px color-mix(in srgb,var(--lw-accent) 14%, transparent) !important; }
.lw-input { height:36px; padding:0 10px; line-height:34px; }
.lw-form .lw-input { font-size:12.5px; padding:5px 9px; }
.lw-table { width:100%; border-collapse:separate; border-spacing:0; font-size:11.5px; border:1px solid var(--lw-line); border-radius:8px; overflow:hidden; }
.lw-table th { text-align:left; font-weight:600; font-size:10.5px; letter-spacing:.03em; color:var(--lw-muted); padding:7px 8px; background:var(--lw-soft); border-bottom:1px solid var(--lw-line); }
.lw-table td { padding:0; border-bottom:1px solid var(--lw-line); }
.lw-table tr:last-child td { border-bottom:0; }
.lw-table input { width:100%; font:inherit; font-size:11.5px; color:inherit; background:transparent; border:0; padding:7px 8px; }
.lw-table input:focus { outline:none; background:var(--lw-soft); }
.lw-row-del { width:26px; text-align:center; color:var(--lw-muted); cursor:pointer; border:0; background:transparent; font-size:14px; line-height:1; }
.lw-row-del:hover { color:#dc2626; }
.lw-auto { font-size:11.5px; color:var(--lw-muted); background:var(--lw-soft); border-radius:8px; padding:9px 11px; }
.lw-note { font-size:12px; line-height:1.8; color:var(--lw-muted); }
.lw-err { margin:0 24px 12px; padding:10px 12px; border-radius:8px; font-size:12px; line-height:1.6; background:color-mix(in srgb, #dc2626 9%, transparent); color:#b91c1c; white-space:pre-wrap; word-break:break-word; }
.lw-notice { position:sticky; top:0; z-index:6; box-shadow:0 2px 10px rgba(15,23,42,.06); display:flex; align-items:center; gap:10px; margin:0 24px 12px; padding:9px 12px; border-radius:8px; font-size:12px; line-height:1.6; background:color-mix(in srgb, var(--lw-accent) 9%, transparent); color:var(--lw-accent); word-break:break-all; }
.lw-seg { display:inline-flex; padding:3px; gap:2px; border-radius:9px; background:var(--lw-soft); border:1px solid var(--lw-line); }
.lw-seg-item { border:0; background:transparent; color:var(--lw-muted); font:inherit; font-size:12px; font-weight:600; padding:5px 14px; border-radius:7px; cursor:pointer; transition:background .12s ease,color .12s ease; }
.lw-seg-item:hover { color:var(--lw-text); }
.lw-seg-on { background:var(--lw-surface); color:var(--lw-text); box-shadow:0 1px 3px rgba(15,23,42,.10); }
@keyframes lw-seg-pop { 0% { transform:translateY(0) scale(.96); opacity:.7; } 60% { transform:translateY(-2px) scale(1.03); } 100% { transform:translateY(-1px) scale(1); opacity:1; } }
.lw-seg-raised { display:flex; flex:0 0 auto; max-width:100%; flex-wrap:wrap; padding:4px; gap:2px; border-radius:10px;
  background:linear-gradient(180deg, color-mix(in srgb, #fff 12%, var(--lw-soft)), var(--lw-soft));
  border:1px solid var(--lw-line);
  box-shadow:0 1px 2px rgba(15,23,42,.06), 0 4px 10px rgba(15,23,42,.06), inset 0 1px 0 rgba(255,255,255,.5);
  transition:border-color .2s ease, background .2s ease, box-shadow .2s ease; }
.lw-seg-raised:hover { border-color:color-mix(in srgb, var(--lw-accent) 35%, var(--lw-line)); box-shadow:0 2px 4px rgba(15,23,42,.08), 0 6px 14px rgba(15,23,42,.08), inset 0 1px 0 rgba(255,255,255,.55); }
.lw-seg-raised .lw-seg-item { flex:none; position:relative; padding:6px 11px; border-radius:8px; white-space:nowrap;
  transition:color .18s ease, background .18s ease; }
.lw-seg-raised .lw-seg-item:hover { color:var(--lw-text); }
.lw-seg-raised .lw-seg-on, .lw-seg-raised .lw-seg-on:hover {
  background:var(--lw-surface);
  color:var(--lw-accent);
  animation:lw-seg-pop .2s ease;
  box-shadow:0 2px 5px rgba(15,23,42,.14), 0 1px 2px rgba(15,23,42,.08), inset 0 0 0 1px color-mix(in srgb, var(--lw-accent) 12%, transparent); }
.lw-ov-hint { margin-top:14px; font-size:11.5px; color:var(--lw-muted); }
.lw-overview { grid-column:2 / -1; overflow:auto; padding:20px 26px 44px; }
.lw-cols-wide .lw-overview, .lw-cols-focus .lw-overview,
.lw-cols-wide .lw-assets, .lw-cols-focus .lw-assets,
.lw-cols-wide .lw-homework, .lw-cols-focus .lw-homework { grid-column:1 / -1; }
.lw-ov-cap { font-size:11px; letter-spacing:.06em; color:var(--lw-muted); margin:18px 0 10px; }
.lw-docgrid { display:grid; grid-template-columns:repeat(auto-fill,minmax(200px,1fr)); gap:10px; }
.lw-libcard { border:1px solid var(--lw-line); border-radius:11px; padding:13px 15px; display:flex; align-items:center; gap:11px; background:var(--lw-surface); transition:border-color .12s ease, transform .12s ease, box-shadow .12s ease; }
.lw-libcard:hover { border-color:color-mix(in srgb, var(--lw-accent) 45%, var(--lw-line)); transform:translateY(-1px); box-shadow:0 4px 14px rgba(15,23,42,.06); }
.lw-libcard-icon { width:34px; height:34px; flex:none; display:grid; place-items:center; border-radius:9px; background:var(--lw-soft); color:var(--lw-accent); }
.lw-libcard-icon-btn { position:relative; border:1px solid transparent; cursor:pointer; padding:0; transition:border-color .12s ease, background .12s ease; }
.lw-libcard-icon-btn:hover { border-color:var(--lw-accent); background:color-mix(in srgb, var(--lw-accent) 16%, var(--lw-surface)); }
.lw-libcard-icon-btn::after { content:'✎'; position:absolute; right:-4px; bottom:-4px; width:14px; height:14px; display:grid; place-items:center; border-radius:50%; background:var(--lw-accent); color:var(--lw-accent-ink, #fff); font-size:9px; opacity:0; transition:opacity .12s ease; }
.lw-libcard-icon-btn:hover::after { opacity:1; }
.lw-libcard-open { flex:1; border:0; background:transparent; padding:0; text-align:left; cursor:pointer; font:inherit; color:inherit; min-width:0; }
.lw-libcard-open:hover .lw-libcard-name { color:var(--lw-accent); }
.lw-libcard-main { min-width:0; display:flex; flex-direction:column; gap:3px; }
.lw-libcard-name { font-size:13px; font-weight:600; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
.lw-libcard-count { font-size:11px; color:var(--lw-muted); }
.lw-doccard-file { font-size:12px; font-weight:600; line-height:1.5; word-break:break-all; color:var(--lw-text); }
.lw-pill-muted { background:color-mix(in srgb, var(--lw-muted) 14%, transparent); color:var(--lw-muted); }
.lw-assets { grid-column:2 / -1; overflow:auto; padding:22px 28px 48px; }
.lw-assets-head { display:flex; align-items:center; gap:12px; margin-bottom:18px; }
.lw-library { display:grid; grid-template-columns:var(--lw-dir-w, 170px) minmax(0,1fr); gap:14px; align-items:start; }
.lw-library-side { position:relative; border:1px solid var(--lw-line); border-radius:14px; padding:10px 7px; background:linear-gradient(180deg, var(--lw-soft), transparent 56%), var(--lw-surface); box-shadow:0 6px 22px rgba(15,23,42,.05); }
.lw-library-side-title { font-size:11px; font-weight:700; letter-spacing:.08em; color:var(--lw-muted); padding:4px 10px 10px; }
.lw-library-folder { position:relative; display:flex; align-items:center; gap:7px; width:100%; border:1px solid transparent; background:transparent; color:var(--lw-text); font-size:12px; padding:8px 7px; margin:2px 0; border-radius:9px; cursor:pointer; text-align:left; transition:background .12s ease, color .12s ease; }
.lw-library-folder:hover { background:color-mix(in srgb, var(--lw-accent) 7%, transparent); }
.lw-library-folder-on { background:color-mix(in srgb, var(--lw-accent) 11%, transparent); color:var(--lw-accent); font-weight:650; }
.lw-library-folder-on::before { content:''; position:absolute; left:0; top:9px; bottom:9px; width:3px; border-radius:3px; background:var(--lw-accent); }
.lw-library-folder-icon { width:20px; height:20px; display:inline-flex; align-items:center; justify-content:center; flex:none; border-radius:6px; background:color-mix(in srgb, var(--lw-accent) 12%, transparent); color:var(--lw-accent); font-size:11px; }
.lw-library-folder-on .lw-library-folder-icon { background:color-mix(in srgb, var(--lw-accent) 20%, transparent); }
.lw-icon-picker { max-width:460px; }
.lw-icon-grid { display:grid; grid-template-columns:repeat(7, minmax(0,1fr)); gap:8px; padding:16px 18px 20px; }
.lw-icon-option { display:flex; flex-direction:column; align-items:center; gap:6px; padding:10px 4px; border:1px solid var(--lw-line); border-radius:10px; background:var(--lw-surface); color:var(--lw-muted); font:inherit; cursor:pointer; transition:border-color .12s ease, background .12s ease, color .12s ease; }
.lw-icon-option:hover { border-color:color-mix(in srgb, var(--lw-accent) 45%, var(--lw-line)); color:var(--lw-accent); }
.lw-icon-option-on { border-color:var(--lw-accent); background:color-mix(in srgb, var(--lw-accent) 9%, var(--lw-surface)); color:var(--lw-accent); }
.lw-icon-option-mark { width:46px; height:46px; display:grid; place-items:center; border-radius:9px; background:var(--lw-soft); }
.lw-icon-option-label { font-size:11px; }
.lw-library-folder-count { margin-left:auto; font-size:10.5px; color:var(--lw-muted); background:var(--lw-soft); border-radius:10px; padding:1px 7px; font-variant-numeric:tabular-nums; }
.lw-library-folder-add { border-top:1px solid var(--lw-line); border-radius:0; margin-top:8px; padding-top:12px; color:var(--lw-muted); }
.lw-library-folder-add .lw-library-folder-icon { background:transparent; border:1px dashed var(--lw-line); color:var(--lw-muted); }
.lw-library-main { min-width:0; display:flex; flex-direction:column; gap:14px; }
.lw-library-panel { border:1px solid var(--lw-line); border-radius:14px; background:var(--lw-surface); box-shadow:0 6px 22px rgba(15,23,42,.05); overflow:hidden; }
.lw-library-toolbar { display:flex; align-items:center; gap:8px; flex-wrap:wrap; padding:12px 14px; border-bottom:1px solid var(--lw-line); background:color-mix(in srgb, var(--lw-soft) 55%, transparent); }
.lw-library-toolbar .lw-btn { border-radius:8px; }
.lw-library-search { position:relative; width:220px; margin-left:auto; }
.lw-library-search input { width:100%; height:32px; padding:0 12px 0 31px; border:1px solid var(--lw-line); border-radius:8px; background:var(--lw-surface); font:inherit; font-size:12px; color:inherit; }
.lw-library-search input:focus { outline:none; border-color:var(--lw-accent); box-shadow:0 0 0 3px color-mix(in srgb, var(--lw-accent) 12%, transparent); }
.lw-library-search-icon { position:absolute; left:10px; top:50%; transform:translateY(-50%); color:var(--lw-muted); font-size:13px; pointer-events:none; }
.lw-library-bar { display:flex; align-items:center; gap:8px; flex-wrap:nowrap; white-space:nowrap; padding:12px 16px 10px; border-bottom:1px solid var(--lw-line); }
.lw-library-bar-title { font-size:14px; font-weight:650; }
.lw-library-body { padding:6px 14px 14px; }
.lw-filetable { width:100%; border-collapse:separate; border-spacing:0; font-size:12.5px; }
.lw-filetable th { text-align:left; font-weight:600; font-size:11px; letter-spacing:.03em; color:var(--lw-muted); padding:9px 12px; background:var(--lw-soft); border-bottom:1px solid var(--lw-line); white-space:nowrap; }
.lw-filetable th:first-child { border-radius:8px 0 0 0; }
.lw-filetable th:last-child { border-radius:0 8px 0 0; }
.lw-file-icon + .lw-file-name { display:inline-block; max-width:calc(100% - 40px); overflow:hidden; text-overflow:ellipsis; vertical-align:middle; }
.lw-filetable td { padding:9px 12px; border-bottom:1px solid var(--lw-line); vertical-align:middle; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
.lw-filetable tbody tr:last-child td { border-bottom:0; }
.lw-filetable tr:hover td { background:color-mix(in srgb, var(--lw-accent) 5%, transparent); }
.lw-filetable .lw-btn { padding:3px 8px; font-size:11px; border-radius:6px; }
.lw-filetable-compact .lw-col-size, .lw-filetable-compact .lw-cell-size { display:none; }
.lw-filetable-compact .lw-col-time { width:150px !important; }
.lw-filetable-tight .lw-col-time, .lw-filetable-tight .lw-cell-time { display:none; }
.lw-filetable .lw-col-name { min-width:120px; }
.lw-file-icon { display:inline-flex; align-items:center; justify-content:center; width:26px; height:26px; margin-right:9px; flex:none; border-radius:7px; background:color-mix(in srgb, var(--lw-accent) 10%, transparent); color:var(--lw-accent); font-size:9px; font-weight:700; letter-spacing:.02em; vertical-align:middle; }
.lw-library-empty { margin:14px; padding:38px 20px; text-align:center; border:1px dashed var(--lw-line); border-radius:12px; color:var(--lw-muted); font-size:12.5px; line-height:1.7; }
.lw-pager { display:flex; align-items:center; gap:6px; padding:6px 0; flex-wrap:nowrap; white-space:nowrap; }
.lw-page-now { min-width:46px; text-align:center; font-variant-numeric:tabular-nums; }
.lw-pager .lw-page { min-width:24px; }
.lw-pager-bottom { margin-top:10px; }
.lw-home-pager { justify-content:center; }
.lw-page { border:1px solid var(--lw-line); background:transparent; color:var(--lw-muted); font:inherit; font-size:11.5px; min-width:26px; height:26px; border-radius:6px; cursor:pointer; }
.lw-page:hover { color:var(--lw-text); }
.lw-page-nav { display:inline-flex; align-items:center; justify-content:center; width:30px; min-width:30px; height:28px; color:var(--lw-text); }
.lw-page-nav:hover:not(:disabled) { color:var(--lw-accent); border-color:var(--lw-accent); background:color-mix(in srgb, var(--lw-accent) 8%, transparent); }
.lw-sort { display:inline-flex; align-items:center; gap:3px; border:0; background:transparent; font:inherit; font-size:11px; font-weight:600; color:var(--lw-muted); cursor:pointer; padding:2px 0; }
.lw-sort:hover { color:var(--lw-text); }
.lw-sort-on { color:var(--lw-accent); }
.lw-sort-arrow { font-size:8px; }
.lw-pagesize { width:62px; padding:2px 6px; font-size:11.5px; text-align:center; }
.lw-matbar-cap { font-size:11px; color:var(--lw-muted); margin-right:2px; }
.lw-matbtn { display:inline-flex; align-items:center; gap:5px; border:1px solid var(--lw-line); background:transparent; color:var(--lw-muted); font:inherit; font-size:12px; padding:4px 10px; border-radius:999px; cursor:pointer; }
.lw-matbtn:hover { color:var(--lw-text); border-color:color-mix(in srgb, var(--lw-accent) 40%, var(--lw-line)); }
.lw-homework { grid-column:2 / -1; overflow:auto; padding:20px 26px 44px; }
.lw-hw-editor { display:flex; flex-direction:column; gap:10px; padding:12px 0; }
.lw-qcard { border:1px solid var(--lw-line); border-radius:10px; padding:10px 12px; display:flex; flex-direction:column; gap:8px; background:var(--lw-surface); }
.lw-qcard-sub { background:var(--lw-soft); border-style:dashed; }
.lw-qcard-head { display:flex; align-items:center; gap:8px; }
.lw-qcard-kind { font-size:11.5px; font-weight:600; color:var(--lw-muted); }
.lw-qscore { width:64px; text-align:center; padding:2px 6px; }
.lw-qopts { display:flex; flex-direction:column; gap:4px; }
.lw-qopt { display:flex; align-items:center; gap:6px; }
.lw-qopt-wrap { position:relative; }
.lw-qopt-wrap .lw-qmedia-inline > .lw-qmedia-btn { position:absolute; right:36px; top:5px; }
.lw-qmedia-inline { display:flex; flex-direction:column; align-items:flex-start; gap:4px; }
.lw-qopt-label { width:20px; height:20px; flex:none; display:inline-flex; align-items:center; justify-content:center; border:1px solid var(--lw-line); border-radius:50%; background:var(--lw-soft); color:var(--lw-muted); font:inherit; font-size:11.5px; padding:0; cursor:pointer; }
.lw-qopt-label:hover { border-color:color-mix(in srgb, var(--lw-accent) 45%, var(--lw-line)); color:var(--lw-accent); }
.lw-qopt-label-on { background:color-mix(in srgb, var(--lw-accent) 15%, var(--lw-surface)); border-color:var(--lw-accent); color:var(--lw-accent); font-weight:700; }
.lw-qrow { display:flex; align-items:center; gap:6px; flex-wrap:wrap; }
.lw-qselect { max-width:100%; width:100%; padding:4px 8px; font-size:12px; }
.lw-hw-list { display:flex; flex-direction:column; gap:10px; }
.lw-title-line { display:flex; align-items:center; gap:6px; min-width:0; flex-wrap:nowrap; }
.lw-title-cell { flex:1; min-width:0; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
.lw-title-line .lw-tag { flex:none; margin-left:0; }
.lw-tag { display:inline-block; padding:1px 7px; border-radius:999px; background:var(--lw-soft); color:var(--lw-muted); font-size:11px; white-space:nowrap; }
.lw-row-open { border:0; background:transparent; color:var(--lw-muted); cursor:pointer; padding:0; font-size:11px; line-height:1; }
.lw-row-on { background:color-mix(in srgb, var(--lw-accent) 4%, transparent); }
.lw-subtable { background:var(--lw-surface); }
.lw-pager { display:flex; align-items:center; gap:10px; }
.lw-modal.lw-modal-preview { width:min(1120px,98vw); max-width:98vw; max-height:calc(94vh - max(env(titlebar-area-height, 0px), 36px)); }
.lw-modal-preview .lw-modal-body { padding:18px 24px 22px; }
.lw-pv-paper { width:min(900px,100%); margin:0 auto; padding:36px 46px 30px; background:#fff; color:#1f2937; border:1px solid #d8dde5; border-radius:4px; box-shadow:0 8px 24px rgba(15,23,42,.08); font-family:"Songti SC","SimSun",serif; font-size:15px; line-height:2; position:relative; }
.lw-pv-paper.lw-pv-exam { padding-left:100px; }
.lw-pv-seal { position:absolute; left:0; top:0; bottom:0; width:76px; border-right:1px dashed #9ca3af; display:flex; flex-direction:column; align-items:center; gap:10px; padding:36px 0; color:#6b7280; font-size:11px; }
.lw-pv-seal span { writing-mode:vertical-rl; text-orientation:upright; letter-spacing:.12em; }
.lw-pv-paper-head { text-align:center; margin-bottom:14px; padding-bottom:14px; border-bottom:2px solid #1f2937; }
.lw-pv-paper-title { font-size:20px; font-weight:700; letter-spacing:.08em; }
.lw-pv-paper-sub { margin-top:6px; font-size:12.5px; line-height:1.7; color:#4b5563; }
.lw-pv-paper-info { display:flex; flex-wrap:wrap; justify-content:space-between; gap:8px 18px; margin:10px 0 20px; font-size:13px; color:#374151; }
.lw-pv-section { margin:22px 0 6px; font-size:15px; font-weight:700; color:#111827; }
.lw-paper-q { padding:12px 0 14px; border-bottom:1px dashed #d1d5db; }
.lw-paper-q:last-child { border-bottom:0; }
.lw-pv-q { display:flex; align-items:flex-start; gap:10px; font-weight:600; font-size:15px; }
.lw-pv-num { min-width:30px; color:#1d4ed8; }
.lw-pv-score { margin-left:auto; font-weight:400; color:#6b7280; font-size:12.5px; white-space:nowrap; }
.lw-pv-opts { margin:8px 0 0 40px; display:grid; gap:6px; color:#1f2937; font-size:14.5px; }
.lw-pv-blank { height:60px; margin-left:40px; border-bottom:1px solid #9ca3af; }
.lw-pv-answer { margin:10px 0 0 40px; padding:8px 10px; border-left:3px solid #22c55e; border-radius:4px; background:#e7f6ec; color:#166534; font-size:13px; line-height:1.75; }
.lw-pv-explain { margin:8px 0 0 40px; padding:8px 10px; border-left:3px solid #3b82f6; border-radius:4px; background:#eaf2ff; color:#1e40af; font-size:13px; line-height:1.75; }
.lw-pv-foot { margin-top:20px; text-align:right; color:#6b7280; font-size:12.5px; padding-top:10px; border-top:1px solid #e5e7eb; }
.lw-paper-detail { display:flex; flex-direction:column; height:min(78vh,960px); min-height:460px; border:1px solid var(--lw-line); border-radius:10px; background:var(--lw-surface); overflow:hidden; }
.lw-paper-detail-bar { display:flex; align-items:center; gap:8px; flex-wrap:wrap; padding:10px 14px; border-bottom:1px solid var(--lw-line); }
.lw-paper-detail-title { font-size:14px; font-weight:650; max-width:38%; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
.lw-paper-detail-meta { font-size:12px; color:var(--lw-muted); white-space:nowrap; }
.lw-paper-detail-check { display:inline-flex; align-items:center; gap:5px; font-size:12.5px; cursor:pointer; }
.lw-paper-detail-body { display:flex; flex:1; min-height:0; }
.lw-paper-nav { width:248px; flex:none; overflow:auto; border-right:1px solid var(--lw-line); background:var(--lw-soft); padding:10px 8px; }
.lw-paper-nav-group { margin:10px 4px 6px; font-size:12px; font-weight:700; color:var(--lw-muted); }
.lw-paper-nav-item { display:flex; align-items:flex-start; gap:5px; width:100%; text-align:left; border:0; background:transparent; padding:6px 8px; border-radius:7px; font:inherit; font-size:12px; line-height:1.55; color:var(--lw-text); cursor:pointer; }
.lw-paper-nav-item:hover { background:color-mix(in srgb, var(--lw-accent) 8%, transparent); }
.lw-paper-nav-item-on { background:color-mix(in srgb, var(--lw-accent) 14%, transparent); color:var(--lw-accent); font-weight:600; }
.lw-paper-nav-score { flex:none; margin-left:auto; color:var(--lw-muted); font-size:11px; }
.lw-paper-main { flex:1; min-width:0; overflow:auto; padding:18px 24px 28px; }
.lw-paper-detail .lw-pv-paper { width:100%; max-width:none; }
.lw-paper-q-on { background:color-mix(in srgb, var(--lw-accent) 6%, transparent); border-radius:6px; }
.lw-paper-short-head { display:flex; align-items:center; gap:10px; margin-bottom:4px; }
.lw-paper-short-head .lw-pv-num { font-weight:700; }
.lw-paper-stem { margin:0; font-size:14.5px; line-height:1.85; }
.lw-paper-stem-html { margin:0; font-size:14.5px; line-height:1.85; }
.lw-paper-stem-html img { max-width:100%; height:auto; border-radius:4px; }
.lw-paper-stem-html pre { background:#f8fafc; border:1px solid #dbe1ea; border-radius:6px; padding:8px 12px; overflow-x:auto; font-family:Consolas,"Courier New",monospace; font-size:12.5px; }
.lw-paper-stem-line { white-space:pre-wrap; overflow-wrap:anywhere; }
.lw-paper-code-wrap { margin:10px 0; border:1px solid #dbe1ea; border-left:3px solid #94a3b8; border-radius:6px; background:#f8fafc; overflow:hidden; }
.lw-paper-code-lang { padding:4px 12px 0; color:#64748b; font-size:10.5px; font-weight:700; letter-spacing:.06em; text-transform:uppercase; }
.lw-paper-code { margin:0; padding:8px 14px 12px; color:#1f2937; font-family:Consolas,"Courier New",monospace; font-size:12.5px; line-height:1.6; white-space:pre; overflow-x:auto; font-weight:400; }
.lw-paper-short-answer { min-height:96px; margin:14px 0 0; padding:10px 14px; border:1px dashed #cbd5e1; border-radius:6px; background:#fcfdff; color:#6b7280; font-size:13.5px; line-height:1.9; white-space:pre-wrap; }
.lw-paper-detail .lw-pv-answer, .lw-paper-detail .lw-pv-explain { margin-left:0; }
.lw-paper-editor { display:flex; flex-direction:column; gap:10px; padding:8px 0 16px; }
.lw-paper-editor-top { display:flex; align-items:center; gap:8px; flex-wrap:wrap; padding:10px 12px; border:1px solid var(--lw-line); border-radius:10px; background:var(--lw-surface); }
.lw-paper-editor-title { flex:1; min-width:180px; max-width:420px; font-weight:600; }
.lw-paper-editor-field { display:inline-flex; align-items:center; gap:4px; font-size:12px; color:var(--lw-muted); white-space:nowrap; }
.lw-paper-editor-num { width:76px; text-align:center; }
.lw-paper-editor-body { display:flex; gap:12px; align-items:flex-start; min-height:560px; }
.lw-paper-editor-nav { width:300px; flex:none; max-height:calc(78vh - 80px); overflow:auto; border:1px solid var(--lw-line); border-radius:10px; background:var(--lw-soft); padding:6px 8px; }
.lw-paper-editor-nav .lw-paper-nav-group { margin:8px 4px 4px; }
.lw-paper-editor-nav .lw-paper-nav-item { padding:5px 8px; }
.lw-paper-editor-nav .lw-paper-nav-item[draggable="true"] { cursor:grab; }
.lw-paper-editor-nav .lw-paper-nav-item-drag { opacity:.45; cursor:grabbing; }
.lw-paper-editor-nav .lw-paper-nav-item-drop { box-shadow:inset 0 2px 0 var(--lw-accent); background:color-mix(in srgb, var(--lw-accent) 10%, transparent); }
.lw-paper-editor-nav .lw-paper-nav-item > span:first-child { flex:none; }
.lw-paper-editor-stem { flex:1; min-width:0; display:-webkit-box; -webkit-line-clamp:3; -webkit-box-orient:vertical; overflow:hidden; line-height:1.55; overflow-wrap:anywhere; }
.lw-paper-editor-main { flex:1; min-width:0; display:flex; flex-direction:column; gap:10px; }
.lw-paper-editor-toolbar { display:flex; align-items:center; gap:6px; flex-wrap:wrap; padding:8px 12px; border:1px solid var(--lw-line); border-radius:10px; background:var(--lw-surface); }
.lw-paper-editor-toolbar .lw-chip { font-size:12px; padding:4px 10px; }
.lw-qmedia-slot { display:flex; flex-direction:column; gap:6px; margin-top:6px; }
.lw-qmedia-bar { display:flex; align-items:center; gap:5px; flex-wrap:wrap; }
.lw-qmedia-label { font-size:11px; color:var(--lw-muted); margin-right:2px; }
.lw-qmedia-btn { border:1px solid var(--lw-line); background:var(--lw-soft); color:var(--lw-muted); border-radius:999px; padding:2px 9px; font:inherit; font-size:11px; cursor:pointer; }
.lw-qmedia-btn:hover { color:var(--lw-accent); border-color:color-mix(in srgb, var(--lw-accent) 40%, var(--lw-line)); }
.lw-qmedia-picker { display:flex; flex-wrap:wrap; gap:5px; padding:8px; border:1px dashed var(--lw-line); border-radius:8px; background:var(--lw-soft); }
.lw-qmedia-pick { border:1px solid var(--lw-line); background:var(--lw-surface); color:var(--lw-text); border-radius:6px; padding:3px 8px; font:inherit; font-size:11px; cursor:pointer; max-width:180px; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
.lw-qmedia-list { display:flex; flex-wrap:wrap; gap:8px; }
.lw-qmedia-edit-item { position:relative; }
.lw-qmedia-item { position:relative; border:1px solid var(--lw-line); border-radius:8px; padding:6px; background:var(--lw-surface); max-width:320px; display:flex; flex-direction:column; gap:4px; }
.lw-qmedia-img { max-width:280px; max-height:160px; display:block; border-radius:4px; }
.lw-qmedia-audio, .lw-qmedia-video { max-width:280px; display:block; }
.lw-qmedia-file { color:var(--lw-accent); font-size:12px; text-decoration:none; }
.lw-qmedia-name { font-size:11px; color:var(--lw-muted); max-width:280px; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
.lw-qmedia-del { position:absolute; top:2px; right:4px; border:0; background:transparent; color:var(--lw-muted); font-size:16px; line-height:1; cursor:pointer; }
.lw-qmedia-loading { font-size:11px; color:var(--lw-muted); }
.lw-qmedia-display { display:flex; flex-wrap:wrap; gap:8px; margin:6px 0 0 40px; }
@media (max-width:720px) { .lw-paper-nav { width:180px; } .lw-paper-main { padding:12px; } }
@media (max-width:900px) { .lw-paper-editor-body { flex-direction:column; } .lw-paper-editor-nav { width:100%; max-height:220px; } }
.lw-chip-link { border:0; cursor:pointer; color:var(--lw-accent); background:color-mix(in srgb, var(--lw-accent) 10%, transparent); }
.lw-ctx-mask { position:fixed; top:max(env(titlebar-area-height, 0px), 42px); right:0; bottom:0; left:0; z-index:60; }
.lw-ctx { position:fixed; z-index:61; min-width:176px; padding:6px; border-radius:10px; background:var(--lw-surface); border:1px solid var(--lw-line); box-shadow:0 12px 32px rgba(15,23,42,.16); display:flex; flex-direction:column; gap:2px; }
.lw-ctx-item { text-align:left; border:0; background:transparent; font:inherit; font-size:12.5px; padding:7px 10px; border-radius:7px; cursor:pointer; color:inherit; }
.lw-ctx-item:hover:not(:disabled) { background:var(--lw-soft); }
.lw-ctx-item:disabled { opacity:.38; cursor:default; }
.lw-ctx-danger { color:#dc2626; }
.lw-ctx-sep { height:1px; background:var(--lw-line); margin:4px 2px; }
.lw-ctx-note { font-size:11px; color:var(--lw-muted); padding:6px 10px; max-width:190px; line-height:1.5; }
.lw-print-mask { position:fixed; top:max(env(titlebar-area-height, 0px), 42px); right:0; bottom:0; left:0; z-index:70; background:rgba(15,23,42,.48); display:flex; align-items:center; justify-content:center; }
.lw-print-modal { width:min(920px,94vw); height:min(92vh,1100px); display:flex; flex-direction:column; background:var(--lw-surface); border:1px solid var(--lw-line); border-radius:12px; box-shadow:0 24px 60px rgba(15,23,42,.3); overflow:hidden; }
.lw-print-head { display:flex; align-items:center; gap:10px; padding:12px 16px; border-bottom:1px solid var(--lw-line); font-size:13px; font-weight:600; }
.lw-print-frame { flex:1; border:0; background:#fff; }
.lw-resbar { display:flex; align-items:center; gap:6px; flex-wrap:wrap; padding:8px 22px; border-bottom:1px solid var(--lw-line); }
.lw-reslist { padding:4px 22px 8px; display:flex; flex-direction:column; gap:2px; }
.lw-resrow { display:flex; align-items:center; gap:8px; padding:5px 0; border-bottom:1px solid var(--lw-line); font-size:12.5px; }
.lw-resext { font-size:10px; font-weight:700; letter-spacing:.04em; color:var(--lw-accent); min-width:34px; }
.lw-resname { overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
.lw-picker { position:fixed; z-index:2147483001; left:50%; top:50%; transform:translate(-50%,-50%); width:min(520px, 90vw); max-height:70vh; overflow:auto; background:var(--lw-surface); border:1px solid var(--lw-line); border-radius:12px; box-shadow:0 24px 60px rgba(15,23,42,.26); padding:10px 12px; }
.lw-picker-head { display:flex; align-items:center; gap:8px; padding:2px 0 8px; font-size:13px; font-weight:600; border-bottom:1px solid var(--lw-line); margin-bottom:6px; }
.lw-picker-row { display:flex; align-items:center; gap:8px; width:100%; text-align:left; border:0; background:transparent; font:inherit; font-size:12.5px; padding:7px 6px; border-radius:7px; cursor:pointer; color:inherit; }
.lw-picker-row:hover:not(:disabled) { background:var(--lw-soft); }
.lw-picker-row-on { background:color-mix(in srgb, var(--lw-accent) 10%, transparent); }
.lw-picker-row-linked { opacity:.55; cursor:default; }
.lw-picker-body { max-height:46vh; overflow:auto; min-height:120px; }
.lw-picker-check { width:16px; font-size:12px; color:var(--lw-muted); }
.lw-picker-row-on .lw-picker-check { color:var(--lw-accent); }
.lw-picker-foot { display:flex; align-items:center; gap:8px; padding:8px 2px 2px; border-top:1px solid var(--lw-line); margin-top:6px; }
.lw-modal-backup { width:560px; }
.lw-choices { display:flex; flex-direction:column; gap:6px; }
.lw-choice { display:flex; align-items:center; gap:9px; padding:9px 11px; border:1px solid var(--lw-line); border-radius:9px; background:transparent; font:inherit; color:inherit; cursor:pointer; transition:border-color .12s ease, background .12s ease; }
.lw-choice:hover { border-color:color-mix(in srgb, var(--lw-accent) 40%, var(--lw-line)); }
.lw-choice-on { border-color:var(--lw-accent); background:color-mix(in srgb, var(--lw-accent) 8%, transparent); }
.lw-choice-dot { color:var(--lw-muted); font-size:12px; width:14px; flex:none; }
.lw-choice-on .lw-choice-dot { color:var(--lw-accent); }
.lw-choice-title { display:block; font-size:12.5px; font-weight:600; }
.lw-choice-sub { display:block; font-size:11px; color:var(--lw-muted); margin-top:2px; line-height:1.5; }
.lw-picklist { display:flex; flex-direction:column; gap:2px; margin-top:8px; max-height:190px; overflow:auto; }
.lw-pickrow { display:flex; align-items:center; gap:8px; width:100%; text-align:left; border:0; background:transparent; font:inherit; font-size:12.5px; padding:7px 8px; border-radius:7px; cursor:pointer; color:inherit; }
.lw-pickrow:hover { background:var(--lw-soft); }
.lw-pickrow-on { background:color-mix(in srgb, var(--lw-accent) 8%, transparent); }
.lw-welcome { flex:1; min-height:0; overflow:auto; display:flex; flex-direction:column; align-items:center; justify-content:center; padding:32px 24px 56px; text-align:center; }
.lw-welcome-mark { width:56px; height:56px; border-radius:16px; display:grid; place-items:center; background:color-mix(in srgb, var(--lw-accent) 10%, transparent); color:var(--lw-accent); margin-bottom:20px; }
.lw-welcome-title { font-size:20px; font-weight:650; letter-spacing:.01em; }
.lw-welcome-sub { margin-top:8px; max-width:460px; font-size:12.5px; line-height:1.8; color:var(--lw-muted); }
.lw-cards3 { display:grid; grid-template-columns:repeat(3, minmax(0,1fr)); gap:12px; margin-top:30px; width:min(780px, 100%); }
.lw-pick { text-align:left; padding:16px; border:1px solid var(--lw-line); border-radius:11px; cursor:pointer; background:transparent; font:inherit; color:inherit; transition:border-color .12s ease, box-shadow .12s ease, transform .12s ease; }
.lw-pick:hover:not(:disabled) { border-color:color-mix(in srgb, var(--lw-accent) 50%, var(--lw-line)); box-shadow:0 4px 14px rgba(15,23,42,.06); transform:translateY(-1px); }
.lw-pick:disabled { opacity:.5; cursor:default; }
.lw-pick-on { border-color:var(--lw-accent); }
.lw-pick-title { font-size:13px; font-weight:600; margin-bottom:5px; }
.lw-pick-hint { font-size:11.5px; line-height:1.6; color:var(--lw-muted); }
.lw-modal-alert { margin:0 0 12px; padding:9px 11px; border:1px solid color-mix(in srgb,#dc2626 28%, transparent); border-radius:8px; font-size:12px; line-height:1.65; color:#b91c1c; background:color-mix(in srgb,#dc2626 8%, var(--lw-surface)); word-break:break-word; }
.lw-pwd-alert { display:flex; align-items:flex-start; gap:7px; margin-top:8px; padding:8px 10px; border:1px solid color-mix(in srgb,#dc2626 28%, transparent); border-radius:8px; font-size:11.5px; line-height:1.65; color:#b91c1c; background:color-mix(in srgb,#dc2626 8%, var(--lw-surface)); word-break:break-word; }
.lw-pwd-alert-dot { flex:none; width:16px; height:16px; margin-top:1px; display:grid; place-items:center; border-radius:50%; background:#dc2626; color:#fff; font-size:11px; font-weight:700; line-height:1; }
.lw-input-pwd-alert { border-color:#dc2626 !important; background:color-mix(in srgb,#dc2626 6%, var(--lw-surface)) !important; box-shadow:0 0 0 3px color-mix(in srgb,#dc2626 18%, transparent), 0 0 16px color-mix(in srgb,#dc2626 24%, transparent) !important; animation:lw-pwd-pulse .9s ease; }
@keyframes lw-pwd-pulse { 0% { box-shadow:0 0 0 0 color-mix(in srgb,#dc2626 40%, transparent); } 65% { box-shadow:0 0 0 9px color-mix(in srgb,#dc2626 0%, transparent); } 100% { box-shadow:0 0 0 3px color-mix(in srgb,#dc2626 18%, transparent), 0 0 16px color-mix(in srgb,#dc2626 24%, transparent); } }
.lw-mask { position:fixed; top:max(env(titlebar-area-height, 0px), 42px); right:0; bottom:0; left:0; background:rgba(15,23,42,.3); display:flex; align-items:center; justify-content:center; z-index:2147483000; }
.lw-modal { width:460px; max-width:92vw; max-height:88vh; overflow:hidden; display:flex; flex-direction:column; border-radius:12px; background:var(--lw-surface); border:1px solid var(--lw-line); box-shadow:0 24px 60px rgba(15,23,42,.26); }
.lw-modal-head { display:flex; align-items:flex-start; gap:12px; padding:14px 18px 10px; border-bottom:1px solid var(--lw-line); }
.lw-modal-head h3 { margin:0; font-size:15px; font-weight:650; }
.lw-modal-close { border:0; background:transparent; color:var(--lw-muted); font-size:20px; line-height:1; cursor:pointer; padding:2px 6px; border-radius:6px; }
.lw-modal-close:hover { background:var(--lw-soft); color:var(--lw-text); }
.lw-modal-body { flex:1; min-height:0; overflow:auto; padding:12px 18px 12px; }
.lw-modal-foot { display:flex; align-items:center; gap:10px; padding:10px 18px; border-top:1px solid var(--lw-line); }
.lw-settings { width:820px; max-width:94vw; height:min(680px, 88vh); display:flex; flex-direction:column; border-radius:14px; background:linear-gradient(var(--lw-surface), var(--lw-surface)), var(--lw-bg, #fff); border:1px solid var(--lw-line); box-shadow:0 24px 70px rgba(15,23,42,.32); overflow:hidden; }
.lw-settings-head { display:flex; align-items:center; gap:10px; padding:14px 18px; border-bottom:1px solid var(--lw-line); }
.lw-settings-title { font-size:15px; font-weight:650; }
.lw-settings-body { flex:1; min-height:0; display:flex; }
.lw-settings-nav { width:206px; flex:none; padding:12px; border-right:1px solid var(--lw-line); background:color-mix(in srgb, var(--lw-soft) 55%, var(--lw-surface)); overflow:auto; }
.lw-settings-navcell { display:flex; align-items:center; gap:9px; width:100%; text-align:left; border:0; background:transparent; color:var(--lw-text); font:inherit; font-size:12.5px; padding:9px 11px; border-radius:8px; cursor:pointer; }
.lw-settings-navcell:hover { background:var(--lw-soft); }
.lw-settings-navcell-on { background:color-mix(in srgb, var(--lw-accent) 10%, var(--lw-surface)); color:var(--lw-accent); font-weight:600; }
.lw-settings-content { flex:1; min-width:0; padding:20px 24px 28px; overflow:auto; }
.lw-settings-card { border:1px solid var(--lw-line); border-radius:10px; padding:14px 16px; margin-bottom:14px; }
.lw-settings-card-title { font-size:13px; font-weight:650; margin-bottom:3px; }
.lw-settings-card-sub { font-size:11.5px; color:var(--lw-muted); margin-bottom:12px; line-height:1.5; }
.lw-settings-empty { padding:36px 12px; text-align:center; color:var(--lw-muted); font-size:12.5px; line-height:1.7; }
.lw-settings-note { font-size:11.5px; color:var(--lw-muted); line-height:1.6; }
/* Theme gallery: miniature live previews */
.lw-theme-hero { display:flex; align-items:center; gap:12px; border:1px solid var(--lw-line); border-radius:12px; padding:12px 14px; margin-bottom:20px; background:color-mix(in srgb, var(--lw-accent) 5%, var(--lw-surface)); }
.lw-theme-hero-mark { width:36px; height:36px; flex:none; border-radius:10px; display:grid; place-items:center; }
.lw-theme-hero-copy { flex:1; min-width:0; }
.lw-theme-hero-title { font-size:13.5px; font-weight:680; color:var(--lw-text); line-height:1.35; }
.lw-theme-hero-desc { margin-top:3px; font-size:11.5px; color:var(--lw-muted); line-height:1.5; }
.lw-theme-hero-tag { flex:none; padding:3px 10px; border:1px solid var(--lw-line); border-radius:99px; font-size:10.5px; color:var(--lw-muted); }
.lw-theme-group-title { display:flex; align-items:center; gap:10px; font-size:11px; font-weight:700; letter-spacing:.08em; color:var(--lw-muted); margin:0 0 10px; }
.lw-theme-group-title::after { content:''; height:1px; flex:1; background:var(--lw-line); }
.lw-theme-grid { display:grid; grid-template-columns:repeat(2, minmax(0, 1fr)); gap:12px; }
.lw-theme-card { display:flex; flex-direction:column; padding:0; border:1px solid var(--lw-line); border-radius:12px; overflow:hidden; background:var(--lw-surface); color:var(--lw-text); font:inherit; text-align:left; cursor:pointer; transition:border-color .16s ease, box-shadow .16s ease, transform .16s ease; }
.lw-theme-card:hover { border-color:color-mix(in srgb, var(--lw-accent) 55%, var(--lw-line)); transform:translateY(-1px); box-shadow:0 8px 20px rgba(15,23,42,.08); }
.lw-theme-card-on { border-color:var(--lw-accent); box-shadow:0 0 0 2px color-mix(in srgb, var(--lw-accent) 22%, transparent), 0 10px 24px rgba(15,23,42,.10); }
.lw-theme-preview { height:118px; border-bottom:1px solid; overflow:hidden; display:flex; flex-direction:column; }
.lw-theme-pv-bar { height:22px; flex:none; display:flex; align-items:center; gap:4px; padding:0 8px; border-bottom:1px solid; }
.lw-theme-pv-dot { width:5px; height:5px; border-radius:50%; }
.lw-theme-pv-search { height:9px; width:54px; margin-left:auto; border:1px solid; border-radius:5px; }
.lw-theme-pv-main { flex:1; min-height:0; display:flex; }
.lw-theme-pv-side { width:42px; flex:none; display:flex; flex-direction:column; gap:6px; padding:9px 7px; border-right:1px solid; }
.lw-theme-pv-side span { height:5px; border-radius:3px; display:block; }
.lw-theme-pv-body { flex:1; min-width:0; padding:9px 10px; display:flex; flex-direction:column; gap:5px; }
.lw-theme-pv-line { height:5px; border-radius:3px; display:block; }
.lw-theme-pv-cards { display:flex; gap:6px; margin-top:2px; }
.lw-theme-pv-cards span { flex:1; height:22px; border:1px solid; border-radius:4px; }
.lw-theme-pv-btn { align-self:flex-start; margin-top:2px; padding:2px 8px; border-radius:4px; font-size:8px; font-weight:700; letter-spacing:.02em; }
.lw-theme-card-meta { padding:10px 12px 11px; }
.lw-theme-card-head { display:flex; align-items:center; gap:7px; }
.lw-theme-card-name { font-size:13px; font-weight:660; letter-spacing:.01em; }
.lw-theme-card-en { font-size:9px; font-weight:700; letter-spacing:.08em; color:var(--lw-muted); opacity:.78; }
.lw-theme-card-check { margin-left:auto; width:18px; height:18px; border-radius:50%; display:grid; place-items:center; background:var(--lw-accent); color:var(--lw-accent-ink, #fff); font-size:10px; font-weight:800; }
.lw-theme-card-desc { margin-top:4px; font-size:11px; line-height:1.5; color:var(--lw-muted); }
.lw-font-grid { display:grid; grid-template-columns:repeat(2, minmax(0, 1fr)); gap:10px; }
.lw-font-card { text-align:left; border:1px solid var(--lw-line); border-radius:10px; padding:10px 12px; background:var(--lw-surface); color:var(--lw-text); font:inherit; cursor:pointer; transition:border-color .14s ease, background .14s ease; }
.lw-font-card:hover { border-color:color-mix(in srgb, var(--lw-accent) 50%, var(--lw-line)); }
.lw-font-card-on { border-color:var(--lw-accent); background:color-mix(in srgb, var(--lw-accent) 7%, var(--lw-surface)); box-shadow:0 0 0 1px color-mix(in srgb, var(--lw-accent) 18%, transparent); }
.lw-font-card-sample { display:flex; align-items:baseline; gap:9px; color:var(--lw-text); }
.lw-font-card-aa { font-size:22px; font-weight:700; line-height:1.1; color:var(--lw-accent); }
.lw-font-card-cn { font-size:14px; line-height:1.2; }
.lw-font-card-meta { display:flex; align-items:center; gap:6px; margin-top:8px; }
.lw-font-card-name { font-size:12px; font-weight:620; }
.lw-font-card-check { margin-left:auto; color:var(--lw-accent); font-size:12px; font-weight:800; }
.lw-font-card-desc { margin-top:3px; font-size:10.5px; color:var(--lw-muted); line-height:1.45; }
@media (max-width:760px) { .lw-theme-grid, .lw-font-grid { grid-template-columns:1fr; } }
.lw-sec-heading { font-size:13px; font-weight:650; color:var(--lw-text); margin:0 0 10px 2px; }
.lw-sec-card { padding:16px 18px; }
.lw-sec-grid { display:grid; grid-template-columns:repeat(2, minmax(0, 1fr)); gap:14px 22px; }
.lw-sec-row { display:flex; align-items:center; gap:10px; min-width:0; }
.lw-sec-ico { width:46px; height:38px; flex:none; display:grid; place-items:center; border-radius:9px; border:1px solid color-mix(in srgb, var(--lw-accent) 20%, var(--lw-line)); background:linear-gradient(160deg, color-mix(in srgb, var(--lw-accent) 10%, var(--lw-surface)), color-mix(in srgb, var(--lw-accent) 5%, var(--lw-soft))); color:var(--lw-accent); }
.lw-sec-main { flex:1; min-width:0; display:flex; align-items:center; gap:5px; }
.lw-sec-title { font-size:12.5px; font-weight:600; line-height:1.4; }
.lw-sec-info { flex:none; width:15px; height:15px; display:inline-grid; place-items:center; border-radius:50%; border:1px solid color-mix(in srgb, var(--lw-muted) 55%, transparent); color:var(--lw-muted); font:italic 700 10px/1 Georgia, serif; cursor:help; }
.lw-sec-info:hover { border-color:var(--lw-accent); color:var(--lw-accent); }
.lw-sec-switch { position:relative; flex:none; width:40px; height:22px; padding:0; border:0; border-radius:999px; background:color-mix(in srgb, var(--lw-muted) 36%, var(--lw-line)); cursor:pointer; transition:background .16s ease, box-shadow .16s ease; }
.lw-sec-switch:focus-visible { outline:2px solid var(--lw-accent); outline-offset:2px; }
.lw-sec-switch:disabled { opacity:.55; cursor:not-allowed; }
.lw-sec-knob { position:absolute; top:2px; left:2px; width:18px; height:18px; border-radius:50%; background:#fff; box-shadow:0 1px 3px rgba(15,23,42,.3); transition:transform .16s ease, background .16s ease; }
.lw-sec-switch-on { background:var(--lw-accent); }
.lw-sec-switch-on .lw-sec-knob { transform:translateX(18px); background:var(--lw-accent-ink, #fff); }
@media (max-width:700px) { .lw-sec-grid { grid-template-columns:1fr; } }
.lw-sec-log { max-height:220px; overflow:auto; }
.lw-pwd-meter { display:flex; gap:4px; margin-top:7px; }
.lw-pwd-meter span { height:4px; flex:1; border-radius:2px; background:var(--lw-line); }
.lw-pwd-meter-on { background:var(--lw-accent) !important; }
.lw-pwd-meter-weak { background:#dc2626 !important; }
.lw-settings-entry { display:inline-flex; align-items:center; gap:5px; }
.lw-brand-tools { display:inline-flex; align-items:center; gap:2px; padding-left:8px; margin-left:2px; border-left:1px solid var(--lw-line); }
.lw-settings-toggle { border:0; background:transparent; color:var(--lw-muted); font:inherit; font-size:11.5px; padding:5px 8px; border-radius:6px; cursor:pointer; opacity:.8; }
.lw-settings-toggle:hover { color:var(--lw-text); background:var(--lw-soft); opacity:1; }
.lw-board { width:100vw; height:100vh; box-sizing:border-box; padding-top:env(titlebar-area-height, 0px); display:flex; flex-direction:column; border-radius:0; background:var(--lw-surface); border:0; box-shadow:none; overflow:hidden; }
.lw-board-head { display:flex; align-items:center; gap:10px; padding:12px 16px; border-bottom:1px solid var(--lw-line); background:linear-gradient(180deg, color-mix(in srgb, var(--lw-accent) 5%, var(--lw-surface)), var(--lw-surface)); -webkit-app-region:no-drag; }
.lw-board-title { display:inline-flex; align-items:center; gap:8px; font-size:14px; font-weight:700; }
.lw-board-title::before { content:''; width:4px; height:15px; border-radius:2px; background:var(--lw-accent); }
.lw-board-sub { font-size:11px; color:var(--lw-muted); }
.lw-board-actions { display:inline-flex; align-items:center; gap:2px; padding:3px; border:1px solid var(--lw-line); border-radius:10px; background:var(--lw-soft); }
.lw-board-act { display:inline-flex; align-items:center; justify-content:center; min-width:26px; height:26px; padding:0 9px; border:0; border-radius:7px; background:transparent; color:var(--lw-muted); font:inherit; font-size:11.5px; line-height:1; cursor:pointer; transition:background .12s ease, color .12s ease; }
.lw-board-act:hover { background:var(--lw-surface); color:var(--lw-text); box-shadow:0 1px 2px rgba(15,23,42,.1); }
.lw-board-act-close { padding:0 7px; font-size:16px; }
.lw-board-bar { display:flex; align-items:center; gap:6px; flex-wrap:wrap; padding:9px 14px; border-bottom:1px solid var(--lw-line); }
.lw-board-tool { display:inline-flex; align-items:center; gap:4px; border:1px solid var(--lw-line); background:transparent; color:var(--lw-muted); font:inherit; font-size:11.5px; padding:5px 9px; border-radius:7px; cursor:pointer; }
.lw-board-tool:hover { background:var(--lw-soft); color:var(--lw-text); }
.lw-board-tool-on { border-color:var(--lw-accent); color:var(--lw-accent); background:color-mix(in srgb, var(--lw-accent) 9%, transparent); }
.lw-board-glyph { font-size:13px; line-height:1; min-width:12px; text-align:center; }
.lw-board-sep { width:1px; align-self:stretch; background:var(--lw-line); margin:0 3px; }
.lw-board-color { width:20px; height:20px; flex:none; border:2px solid transparent; border-radius:50%; cursor:pointer; box-shadow:0 0 0 1px var(--lw-line) inset; }
.lw-board-color-on { border-color:var(--lw-surface); box-shadow:0 0 0 2px var(--lw-accent); }
.lw-board-field { display:inline-flex; align-items:center; gap:5px; font-size:11px; color:var(--lw-muted); }
.lw-board-field input[type='range'] { width:80px; }
.lw-board-field input[type='number'] { width:52px; padding:3px 5px; border:1px solid var(--lw-line); border-radius:6px; background:var(--lw-surface); color:inherit; font:inherit; font-size:11.5px; }
.lw-board-stage { position:relative; flex:1; min-height:0; padding:10px; background:var(--lw-soft); }
.lw-board-canvas { display:block; width:100%; height:100%; background:#fff; border-radius:8px; border:1px solid var(--lw-line); box-shadow:0 2px 10px rgba(15,23,42,.08); touch-action:none; cursor:crosshair; }
.lw-board-text-input { position:absolute; transform:translateY(-50%); padding:2px 4px; border:1px solid var(--lw-accent); border-radius:4px; background:rgba(255,255,255,.92); font-weight:600; outline:none; min-width:80px; }
.lw-board-foot { display:flex; align-items:center; gap:8px; padding:10px 16px; border-top:1px solid var(--lw-line); }
.lw-board-grow { flex:1; }
.lw-board-tip { font-size:11px; color:var(--lw-muted); }
@media (max-width: 760px) { .lw-board-sub, .lw-board-tip { display:none; } }
.lw-btn-lg { padding:7px 18px; font-size:12.5px; border-radius:8px; }
.lw-btn-solid { background:var(--lw-accent); border-color:var(--lw-accent); color:var(--lw-accent-ink, #fff); font-weight:600; }
.lw-btn-solid:hover { background:color-mix(in srgb, var(--lw-accent) 88%, #000); border-color:color-mix(in srgb, var(--lw-accent) 88%, #000); }
.lw-btn-solid:disabled { opacity:.55; }
.lw-modal h3 { margin:0 0 4px; font-size:14px; }
.lw-modal-sub { font-size:11.5px; color:var(--lw-muted); margin-bottom:4px; }
.lw-modal-actions { display:flex; justify-content:flex-end; gap:8px; margin-top:18px; }
.lw-packlist { display:grid; grid-template-columns:1fr 1fr; gap:6px; margin-bottom:2px; }
.lw-pack { display:flex; align-items:center; gap:8px; padding:7px 10px; border:1px solid var(--lw-line); border-radius:8px; cursor:pointer; }
.lw-pack-on { border-color:var(--lw-accent); box-shadow:0 0 0 1px var(--lw-accent) inset; }
.lw-pack .lw-pick-title { font-size:12px; }
.lw-pack .lw-pick-hint { font-size:11px; line-height:1.4; }
.lw-diag-pre { max-width:760px; text-align:left; white-space:pre-wrap; word-break:break-word; font-size:10.5px; line-height:1.6; background:var(--lw-soft); border-radius:8px; padding:9px 11px; margin:0; }
/* Native controls follow the host theme for scrollbars, selects and autofill. */
.lw-root { color-scheme:light; }
html[data-theme='dark'] .lw-root { color-scheme:dark; }
/* Dark theme: lift class-coloured text and keep controls legible on dark surfaces. */
html[data-theme='dark'] .lw-root .lw-class-tag,
html[data-theme='dark'] .lw-root .lw-class-chip-on .lw-class-chip-now,
html[data-theme='dark'] .lw-root .lw-progress-check,
html[data-theme='dark'] .lw-root .lw-class-goto { color:color-mix(in srgb, var(--tc-color) 60%, #fff); }
html[data-theme='dark'] .lw-root .lw-node-no { opacity:.9; }
html[data-theme='dark'] .lw-root .lw-stat-hint,
html[data-theme='dark'] .lw-root .lw-count { opacity:.9; }
/* Workbench-only themes. Generated from THEMES so cards preview the exact palette. */
${themeCss}
/* Formula editor & batch question import */
.lw-math-btn { padding:2px 8px; border:1px solid var(--lw-line); border-radius:6px; background:var(--lw-soft); color:var(--lw-accent); font-size:12px; font-weight:650; cursor:pointer; }
.lw-math-btn:hover { border-color:var(--lw-accent); }
.lw-math-row { display:flex; align-items:center; gap:6px; margin-top:6px; }
.lw-math-preview { margin-top:8px; padding:10px 12px; min-height:48px; border:1px dashed var(--lw-line); border-radius:8px; background:var(--lw-field); overflow-x:auto; font-size:15px; }
.lw-math-err { color:#dc2626; }
.lw-math-groups { display:flex; flex-direction:column; gap:8px; max-height:260px; overflow:auto; margin-top:10px; }
.lw-math-group-title { font-size:11px; color:var(--lw-muted); letter-spacing:.04em; }
.lw-math-chips { display:flex; flex-wrap:wrap; gap:5px; }
.lw-math-chip { padding:3px 8px; border:1px solid var(--lw-line); border-radius:6px; background:var(--lw-surface); color:var(--lw-text); font-size:12px; cursor:pointer; }
.lw-math-chip:hover { border-color:var(--lw-accent); color:var(--lw-accent); }
.lw-math-tpls { display:flex; flex-wrap:wrap; gap:6px; margin-top:8px; }
/* Batch import dialog — dedicated classes, never touch shared .lw-modal-wide */
.lw-batch-mask { top:max(env(titlebar-area-height, 0px), 42px); }
/* Paper preview dialog — dedicated mask class, leave the native titlebar clickable */
.lw-preview-mask { top:max(env(titlebar-area-height, 0px), 42px); }
.lw-modal.lw-batch-modal { width:min(1180px,96vw); max-width:96vw; max-height:calc(92vh - max(env(titlebar-area-height, 0px), 36px)); }
.lw-batch-modal .lw-modal-head { padding:16px 22px 14px; align-items:center; }
.lw-batch-modal .lw-modal-body { padding:0; overflow:hidden; display:flex; flex-direction:column; }
.lw-batch-modal .lw-modal-foot { padding:11px 22px; }
.lw-batch-head { display:flex; align-items:center; gap:12px; flex:1; min-width:0; }
.lw-batch-badge { width:38px; height:38px; border-radius:10px; display:flex; align-items:center; justify-content:center; font-size:18px; font-weight:700; flex-shrink:0; background:color-mix(in srgb,var(--lw-accent) 12%,var(--lw-surface)); border:1px solid color-mix(in srgb,var(--lw-accent) 24%,var(--lw-line)); color:var(--lw-accent); }
.lw-batch-head h3 { margin:0 0 3px; font-size:16px; font-weight:680; }
.lw-batch-head .lw-modal-sub { margin:0; font-size:11.5px; line-height:1.55; }
.lw-batch-grid { display:grid; grid-template-columns:minmax(0,1.05fr) minmax(0,1fr); flex:1; min-height:0; }
.lw-batch-pane { display:flex; flex-direction:column; min-height:0; min-width:0; }
.lw-batch-pane + .lw-batch-pane { border-left:1px solid var(--lw-line); }
.lw-batch-pane-head { display:flex; align-items:center; gap:8px; padding:10px 18px; border-bottom:1px solid var(--lw-line); background:color-mix(in srgb,var(--lw-soft) 55%,var(--lw-surface)); }
.lw-batch-pane-title { font-size:12.5px; font-weight:650; color:var(--lw-text); }
.lw-batch-hints { display:flex; flex-wrap:wrap; gap:6px; padding:9px 18px; border-bottom:1px solid var(--lw-line); }
.lw-batch-hint { padding:2px 9px; border:1px solid var(--lw-line); border-radius:999px; background:var(--lw-field); color:var(--lw-muted); font-size:10.5px; cursor:pointer; font-family:ui-monospace,Consolas,monospace; transition:border-color .12s,color .12s; }
.lw-batch-hint:hover { border-color:var(--lw-accent); color:var(--lw-accent); }
.lw-batch-area { flex:1; width:100%; min-height:340px; padding:14px 18px; border:0; outline:none; resize:none; background:var(--lw-field); color:var(--lw-text); font-family:ui-monospace,Consolas,monospace; font-size:12.5px; line-height:1.75; }
.lw-batch-area::placeholder { color:var(--lw-muted); }
.lw-batch-pane-foot { display:flex; align-items:center; gap:8px; padding:7px 18px; border-top:1px solid var(--lw-line); font-size:11px; color:var(--lw-muted); }
.lw-batch-summary { display:flex; align-items:center; gap:6px; flex-wrap:wrap; }
.lw-batch-stat { padding:2px 9px; border-radius:999px; font-size:11px; font-weight:600; background:color-mix(in srgb,var(--lw-accent) 12%,transparent); color:var(--lw-accent); }
.lw-batch-stat-warn { background:color-mix(in srgb,#d97706 12%,transparent); color:#b45309; }
.lw-batch-list { flex:1; overflow:auto; padding:14px 18px; display:flex; flex-direction:column; gap:10px; background:var(--lw-surface); }
.lw-batch-empty { flex:1; display:flex; flex-direction:column; align-items:center; justify-content:center; gap:8px; padding:40px 24px; text-align:center; color:var(--lw-muted); font-size:12.5px; }
.lw-batch-empty-icon { font-size:34px; opacity:.45; }
.lw-batch-item { display:flex; gap:10px; padding:11px 13px; border:1px solid var(--lw-line); border-radius:10px; background:var(--lw-field); transition:border-color .12s; }
.lw-batch-item:hover { border-color:color-mix(in srgb,var(--lw-accent) 45%,var(--lw-line)); }
.lw-batch-item-no { flex:0 0 auto; width:24px; height:24px; border-radius:7px; display:flex; align-items:center; justify-content:center; font-size:11px; font-weight:700; background:color-mix(in srgb,var(--lw-accent) 12%,var(--lw-surface)); color:var(--lw-accent); }
.lw-batch-item-main { flex:1; min-width:0; font-size:12.5px; line-height:1.65; color:var(--lw-text); }
.lw-batch-item-top { display:flex; align-items:center; gap:7px; margin-bottom:3px; }
.lw-batch-kind { padding:1px 7px; border-radius:999px; font-size:10px; font-weight:650; background:var(--lw-soft); color:var(--lw-muted); }
.lw-batch-opts { margin-top:6px; padding-left:10px; display:flex; flex-direction:column; gap:2px; font-size:12.5px; line-height:1.65; color:var(--lw-text); }
.lw-batch-answer { margin-top:8px; padding:6px 10px; border-left:3px solid #22c55e; border-radius:5px; background:#e7f6ec; color:#166534; font-size:13.5px; line-height:1.75; }
.lw-batch-explain { margin-top:6px; padding:6px 10px; border-left:3px solid #3b82f6; border-radius:5px; background:#eaf2ff; color:#1e40af; font-size:13.5px; line-height:1.75; }
@media (max-width:900px) { .lw-batch-grid { grid-template-columns:1fr; } .lw-batch-pane + .lw-batch-pane { border-left:0; border-top:1px solid var(--lw-line); } .lw-batch-area { min-height:200px; } }
.lw-root .katex-display { margin:.4em 0; }
.lw-math-src { display:none; }
.lw-math-widget { cursor:pointer; border-radius:3px; padding:0 1px; }
.lw-math-widget:hover { background:color-mix(in srgb, var(--lw-accent) 14%, transparent); }
.lw-math-widget-block { display:block; }
.lw-grade-wrap { flex:1; min-width:0; overflow:auto; padding:14px 18px 28px; }
.lw-grade-head { display:flex; align-items:center; gap:10px; flex-wrap:wrap; margin-bottom:12px; }
.lw-grade-head .lw-mid-title { flex:1; min-width:120px; }
.lw-grade-steps { display:flex; gap:10px; margin-bottom:16px; flex-wrap:wrap; }
.lw-grade-step { flex:1; min-width:180px; display:flex; align-items:center; gap:10px; padding:10px 12px; border:1px solid var(--lw-line); border-radius:10px; background:var(--lw-surface); color:var(--lw-muted); text-align:left; font:inherit; cursor:pointer; }
.lw-grade-step:hover:not(:disabled) { color:var(--lw-text); border-color:color-mix(in srgb,var(--lw-accent) 45%,var(--lw-line)); }
.lw-grade-step:disabled { opacity:.55; cursor:not-allowed; }
.lw-grade-step-on { border-color:var(--lw-accent); color:var(--lw-text); background:color-mix(in srgb,var(--lw-accent) 8%,transparent); }
.lw-grade-step-done .lw-grade-step-num { border-color:var(--lw-accent); color:var(--lw-accent); }
.lw-grade-step-num { width:24px; height:24px; flex:none; border-radius:50%; border:1px solid var(--lw-line); background:var(--lw-field); display:flex; align-items:center; justify-content:center; font-size:12px; font-weight:700; }
.lw-grade-step-on .lw-grade-step-num { background:var(--lw-accent); border-color:var(--lw-accent); color:#fff; }
.lw-grade-step-title { font-size:12.5px; font-weight:650; }
.lw-grade-step-desc { font-size:10.5px; color:var(--lw-muted); margin-top:2px; }
.lw-grade-nav { display:flex; justify-content:space-between; align-items:center; gap:10px; margin-top:14px; padding-top:12px; border-top:1px solid var(--lw-line); }
.lw-grade-section { border:1px solid var(--lw-line); border-radius:10px; padding:14px 16px; background:var(--lw-surface); margin-bottom:14px; }
.lw-grade-section h3 { margin:0 0 10px; font-size:13px; font-weight:650; }
.lw-grade-grid { display:grid; grid-template-columns:repeat(4,minmax(0,1fr)); gap:10px; margin-bottom:14px; }
@media (max-width:760px) { .lw-grade-grid { grid-template-columns:repeat(2,minmax(0,1fr)); } }
.lw-grade-kpi { border:1px solid var(--lw-line); border-radius:9px; padding:10px 12px; background:var(--lw-field); }
.lw-grade-kpi-num { font-size:19px; font-weight:650; font-variant-numeric:tabular-nums; }
.lw-grade-kpi-label { margin-top:3px; font-size:10.5px; color:var(--lw-muted); }
.lw-grade-table { width:100%; border-collapse:collapse; font-size:11.5px; }
.lw-grade-table th, .lw-grade-table td { border:1px solid var(--lw-line); padding:6px 9px; text-align:center; }
.lw-grade-table th { background:var(--lw-soft); color:var(--lw-muted); font-weight:600; font-size:10.5px; }
.lw-grade-list { display:flex; flex-wrap:wrap; gap:8px; margin-bottom:12px; }
.lw-grade-pill { border:1px solid var(--lw-line); border-radius:8px; padding:6px 10px; background:var(--lw-field); font-size:11.5px; cursor:pointer; }
.lw-grade-pill-on { border-color:var(--lw-accent); color:var(--lw-accent); background:color-mix(in srgb,var(--lw-accent) 10%,transparent); }
.lw-grade-actions { display:flex; gap:8px; flex-wrap:wrap; margin-top:10px; }
.lw-grade-hint { font-size:11px; color:var(--lw-muted); line-height:1.6; margin-top:6px; }
.lw-grade-status-ok { color:#15803d; font-size:11px; }
.lw-grade-status-err { color:#b91c1c; font-size:11px; }
.lw-grade-status-run { color:var(--lw-accent); font-size:11px; }
.lw-grade-form-card { border:1px solid var(--lw-line); border-left:3px solid var(--lw-accent); border-radius:8px; padding:11px 13px; background:var(--lw-field); margin-bottom:10px; }
.lw-grade-form-title { font-weight:650; font-size:12.5px; display:flex; align-items:center; gap:8px; }
.lw-grade-form-num { display:inline-flex; align-items:center; justify-content:center; width:20px; height:20px; border-radius:6px; background:var(--lw-accent); color:var(--lw-accent-ink, #fff); font-size:11px; flex:none; }
.lw-grade-form-card .lw-grade-actions { margin-top:8px; }
/* School report template designer — dedicated classes, titlebar-safe mask, theme-driven */
.lw-tpl-mask { top:max(env(titlebar-area-height, 0px), 42px); z-index:2147482998; }
.lw-modal.lw-tpl-modal {
  --tpl-accent: var(--lw-accent);
  --tpl-line: color-mix(in srgb, var(--lw-accent) 22%, var(--lw-line));
  --tpl-line-soft: color-mix(in srgb, var(--lw-accent) 12%, var(--lw-line));
  --tpl-tint: color-mix(in srgb, var(--lw-accent) 9%, var(--lw-surface));
  --tpl-tint-2: color-mix(in srgb, var(--lw-accent) 17%, var(--lw-surface));
  --tpl-side: color-mix(in srgb, var(--lw-soft) 65%, var(--lw-surface));
  --tpl-bg: color-mix(in srgb, var(--lw-soft) 40%, var(--lw-surface));
  --tpl-shadow: color-mix(in srgb, var(--lw-text) 10%, transparent);
  width:min(1280px,96vw); max-width:96vw; height:min(800px, calc(94vh - max(env(titlebar-area-height, 0px), 42px))); max-height:calc(94vh - max(env(titlebar-area-height, 0px), 42px)); border-radius:14px;
}
.lw-tpl-modal .lw-modal-head { align-items:center; padding:11px 20px; background:linear-gradient(90deg, var(--tpl-tint), var(--lw-surface) 62%); border-bottom:1px solid var(--tpl-line); }
.lw-tpl-badge { width:30px; height:30px; flex:none; display:grid; place-items:center; border-radius:9px; background:var(--tpl-accent); color:var(--lw-surface); font-size:13px; font-weight:700; }
.lw-tpl-modal .lw-modal-body { display:flex; padding:0; overflow:hidden; }
.lw-tpl-modal .lw-modal-foot { justify-content:space-between; padding:10px 20px; background:var(--tpl-side); }
.lw-tpl-tabs { display:flex; gap:6px; margin-left:14px; flex-wrap:wrap; }
.lw-tpl-tab { border:1px solid var(--tpl-line); border-radius:8px; padding:6px 12px; background:var(--lw-surface); font:inherit; font-size:11.5px; color:var(--lw-muted); cursor:pointer; transition:all .14s; }
.lw-tpl-tab:hover { border-color:var(--tpl-accent); color:var(--lw-text); }
.lw-tpl-tab-on { border-color:var(--tpl-accent); color:var(--tpl-accent); background:var(--tpl-tint); font-weight:650; box-shadow:0 1px 4px var(--tpl-shadow); }
.lw-tpl-save { margin-left:auto; margin-right:10px; font-size:11px; color:var(--lw-muted); white-space:nowrap; }
.lw-tpl-save-dirty::before { content:'●'; color:#d97706; margin-right:5px; }
.lw-tpl-save-clean::before { content:'✓'; color:#15803d; margin-right:5px; }
.lw-tpl-left { width:206px; flex:none; border-right:1px solid var(--tpl-line); background:var(--tpl-side); overflow:auto; padding:12px 12px 20px; }
.lw-tpl-center { flex:1; min-width:0; overflow:auto; padding:14px 20px 28px; background:var(--tpl-bg); }
.lw-tpl-right { width:268px; flex:none; border-left:1px solid var(--tpl-line); background:var(--tpl-side); overflow:auto; padding:12px 14px 20px; }
.lw-tpl-side-title { display:flex; align-items:center; gap:7px; font-size:11.5px; font-weight:700; color:var(--lw-text); margin:2px 0 8px; letter-spacing:.02em; }
.lw-tpl-side-title::before { content:''; width:3px; height:13px; border-radius:2px; background:var(--tpl-accent); }
.lw-tpl-side-title + .lw-tpl-side-title { margin-top:18px; }
.lw-tpl-side-hint { font-size:10.5px; color:var(--lw-muted); margin:-4px 0 8px; line-height:1.5; }
.lw-tpl-chip { display:flex; align-items:center; justify-content:space-between; gap:6px; width:100%; text-align:left; margin-bottom:5px; padding:7px 10px 7px 12px; border:1px solid var(--tpl-line-soft); border-left:3px solid var(--tpl-line); border-radius:7px; background:var(--lw-surface); color:var(--lw-text); font:inherit; font-size:11.5px; cursor:pointer; transition:all .12s; }
.lw-tpl-chip:hover { border-color:var(--tpl-accent); border-left-color:var(--tpl-accent); background:var(--tpl-tint); transform:translateX(1px); }
.lw-tpl-chip[draggable="true"] { cursor:grab; }
.lw-tpl-chip-dragging, .lw-tpl-block-dragging { opacity:.45; }
.lw-tpl-chip-field { border-left-color:var(--tpl-line); }
.lw-tpl-field { font-size:9.5px; color:var(--tpl-accent); font-family:ui-monospace,Consolas,monospace; white-space:nowrap; }
.lw-tpl-toolbar { display:flex; align-items:center; gap:8px; flex-wrap:wrap; max-width:780px; margin:0 auto 12px; padding:9px 12px; background:var(--lw-surface); border:1px solid var(--tpl-line); border-radius:9px; box-shadow:0 2px 8px var(--tpl-shadow); }
.lw-tpl-toolbar .lw-input, .lw-tpl-toolbar .lw-select { width:auto; min-width:0; flex:1; }
.lw-tpl-toolbar .lw-btn { flex:none; }
.lw-tpl-tip { max-width:780px; margin:0 auto 10px; padding:6px 10px; border-radius:6px; background:var(--tpl-tint); border:1px solid var(--tpl-line); color:var(--lw-text); font-size:11px; }
.lw-tpl-canvas { max-width:780px; margin:0 auto; padding:26px 30px 34px; background:var(--lw-surface); border:1px solid var(--tpl-line); border-radius:10px; box-shadow:0 8px 26px var(--tpl-shadow); }
.lw-tpl-canvas h1 { text-align:center; font-family:"Heiti SC","Microsoft YaHei",sans-serif; font-size:17pt; font-weight:700; letter-spacing:1px; color:var(--lw-text); margin:0 0 10px; padding:0 0 10px; border-bottom:2px solid var(--tpl-line); }
.lw-tpl-canvas table { width:100%; border-collapse:collapse; font-size:11px; margin:8px 0; }
.lw-tpl-canvas table th, .lw-tpl-canvas table td { border:1px solid var(--tpl-line); padding:6px 9px; text-align:left; }
.lw-tpl-canvas table th { background:var(--tpl-tint); color:var(--lw-text); }
.lw-tpl-canvas h2 { font-family:"Heiti SC","Microsoft YaHei",sans-serif; font-size:11.5pt; color:var(--lw-text); margin:14px 0 6px; padding:6px 10px; background:var(--tpl-tint); border-left:4px solid var(--tpl-accent); border-radius:0 4px 4px 0; }
.lw-tpl-canvas p { margin:5px 0; font-size:11.5px; line-height:1.75; text-indent:2em; }
.lw-tpl-canvas ul.checks, .lw-tpl-canvas .conclusion, .lw-tpl-canvas .blank, .lw-tpl-canvas .note { font-size:11px; color:var(--lw-text); margin:6px 0; padding:7px 10px; background:var(--tpl-bg); border:1px solid var(--tpl-line-soft); border-radius:4px; }
.lw-tpl-canvas ul.checks { list-style:none; padding-left:12px; }
.lw-tpl-canvas .blank { min-height:36px; border-bottom:1px dashed var(--lw-muted); }
.lw-tpl-canvas .sign { display:flex; justify-content:space-between; gap:20px; margin-top:18px; padding-top:10px; border-top:1px solid var(--tpl-line-soft); font-size:10.5px; color:var(--lw-text); }
.lw-tpl-canvas .note { font-size:10px; color:var(--lw-muted); line-height:1.65; }
.lw-tpl-meta { margin:10px 0 14px; border:1px solid var(--tpl-line); border-radius:7px; overflow:hidden; }
.lw-tpl-meta-head { display:flex; align-items:center; gap:8px; padding:6px 10px; background:var(--tpl-tint); border-bottom:1px solid var(--tpl-line); font-size:11px; font-weight:650; color:var(--lw-text); }
.lw-tpl-meta-head .lw-tpl-mini { margin-left:auto; }
.lw-tpl-meta table { margin:0; border:0; }
.lw-tpl-meta th { width:20%; white-space:nowrap; }
.lw-tpl-meta-row { cursor:pointer; }
.lw-tpl-meta-row:hover { background:var(--tpl-tint); }
.lw-tpl-meta-row-on { background:var(--tpl-tint-2) !important; }
.lw-tpl-meta-ops { display:flex; gap:3px; justify-content:flex-end; }
.lw-tpl-block { position:relative; margin:6px 0; padding:7px 9px; border:1px solid transparent; border-radius:8px; cursor:pointer; transition:border-color .12s, background .12s; }
.lw-tpl-block[draggable="true"] { cursor:grab; }
.lw-tpl-drop { height:6px; margin:0; display:flex; align-items:center; justify-content:center; border-radius:6px; font-size:10.5px; font-weight:650; color:var(--lw-text); transition:all .12s; }
.lw-tpl-drop-on { height:28px; background:var(--tpl-tint); border:1px dashed var(--tpl-accent); }
.lw-tpl-drop-on::before { content:'+'; margin-right:5px; font-size:14px; color:var(--tpl-accent); }
.lw-tpl-block:hover { border-color:var(--tpl-line); background:var(--tpl-tint); }
.lw-tpl-block-on { border-color:var(--tpl-accent) !important; background:var(--tpl-tint) !important; box-shadow:0 0 0 2px color-mix(in srgb, var(--tpl-accent) 16%, transparent); }
.lw-tpl-block-bar { display:flex; align-items:center; gap:6px; margin-bottom:4px; }
.lw-tpl-block-type { font-size:10px; font-weight:650; color:var(--tpl-accent); background:var(--tpl-tint); border:1px solid var(--tpl-line); border-radius:4px; padding:1px 7px; }
.lw-tpl-block-ops { margin-left:auto; display:flex; gap:3px; }
.lw-tpl-mini { border:1px solid var(--tpl-line); border-radius:5px; background:var(--lw-surface); color:var(--lw-muted); font:inherit; font-size:10.5px; padding:2px 7px; cursor:pointer; }
.lw-tpl-mini:hover { border-color:var(--tpl-accent); color:var(--tpl-accent); background:var(--tpl-tint); }
.lw-tpl-mini-del:hover { border-color:#dc2626; color:#dc2626; background:color-mix(in srgb, #dc2626 9%, var(--lw-surface)); }
.lw-tpl-prop-card { background:var(--lw-surface); border:1px solid var(--tpl-line-soft); border-radius:9px; padding:10px 11px; margin-bottom:10px; }
.lw-tpl-prop-card-title { font-size:11px; font-weight:700; color:var(--lw-text); padding-bottom:7px; margin-bottom:9px; border-bottom:1px solid var(--tpl-line-soft); }
.lw-tpl-prop { margin-bottom:10px; }
.lw-tpl-prop .lw-label { display:block; margin-bottom:4px; font-size:11px; }
.lw-tpl-prop textarea, .lw-tpl-prop input, .lw-tpl-prop select { width:100%; }
.lw-tpl-check { display:flex; align-items:center; gap:6px; margin:4px 0; font-size:11.5px; cursor:pointer; }
.lw-tpl-row { display:flex; align-items:center; gap:5px; margin-bottom:5px; }
.lw-tpl-row .lw-input, .lw-tpl-row .lw-select { flex:1; min-width:0; padding:4px 7px; font-size:11.5px; }
.lw-tpl-empty { padding:14px; text-align:center; font-size:11.5px; color:var(--lw-muted); background:var(--lw-surface); border:1px dashed var(--tpl-line); border-radius:8px; }
`;
    function useStyles() {
      useEffect(() => {
        const el = document.createElement('style');
        el.setAttribute('data-lw', '1');
        el.textContent = css2;
        document.head.appendChild(el);
        const katexEl = document.createElement('style');
        katexEl.setAttribute('data-lw-katex', '1');
        katexEl.textContent = KATEX_CSS;
        document.head.appendChild(katexEl);
        return () => {
          el.remove();
          katexEl.remove();
        };
      }, []);
    }
    const findNode = (nodes, id) => {
      for (const node of nodes || []) {
        if (node.id === id) return node;
        const hit = findNode(node.children, id);
        if (hit) return hit;
      }
      return null;
    };
    const pathTitles = (nodes, id, trail = [], numbers = null, skipSelf = false) => {
      const ordinals = numbers ?? nodeNumbers(nodes ?? []);
      for (const node of nodes || []) {
        const next = [...trail, numberedLabel(node.title, ordinals.get(node.id) ?? '')];
        if (node.id === id) return (skipSelf ? trail : next).join(' / ');
        const hit = pathTitles(node.children, id, next, ordinals, skipSelf);
        if (hit) return hit;
      }
      return '';
    };
    const formatHours = (value) => {
      const rounded = Math.round((Number(value) || 0) * 10) / 10;
      return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(1);
    };
    const relativeTime = (iso) => {
      if (!iso) return '';
      const diff2 = Date.now() - new Date(iso).getTime();
      if (!Number.isFinite(diff2) || diff2 < 0) return '';
      const mins = Math.floor(diff2 / 6e4);
      if (mins < 1) return '刚刚';
      if (mins < 60) return `${mins} 分钟前`;
      const hours = Math.floor(mins / 60);
      if (hours < 24) return `${hours} 小时前`;
      return `${Math.floor(hours / 24)} 天前`;
    };
    const PODIUM_LOGO = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAQAAAAEACAYAAABccqhmAAAvIUlEQVR42u2debwcVZXHv9X9shDCIokYQMISMAICghORTUUEZBnRkVWFj+M2LsgIzAyK4qjoiDoKoqKMC4qiqICIoiIQwIjsm6wS9hBfCISQEAikt/nj3kOfVKq7q7urq++tvvfzqc9L3uul6t5zfmc/JyIsl1Zkr5L9fwOotXn92sCGwMuAjYEZ9v8zgSnApvZ1G9r/p13jwAvAM8BiYCmwCFhg//aE/f+SNvdXij1H3f4MyzGCC8sNhm/F7CXL2FvbaxYwG9jE/n6aBYI8VxVYZsFhHLgfmA88aP/9kAWPVqAQACEAwMiuUhuGL1npvSOwk/25jZXknSR4EkNFPZ5zo8W/I3W1W4stINwD3AzcCtxrQSMAQgCAkZXytRiRl4FtgV2APYA5wJbA5BYMXo99JikZchCrEbvkXsotXv+4BYR5wHXAjdaUILYfBDAIAFAkpq/G/jYL2A3Y2zL+7IRzEKCIupC6Lq24RC8n3P9S4HYLCJcDtwArErSDWgCDAAC+qffV2O9eA+wLvMVK+UkJNrW8NirouWhQ0A5CWQuAq4FL7M/xoBkEAPBlD8sxSRVZRj8YOAjYoYWELzLDdwMIcQ3haeAq4ELgMkzEQYNBQ5lDYYU1NGkft3e3Az4L3JZgI1espK8n/C1cBhSr9tK/fwq4ADgEWC8BeIMQCyt3aa+JbgPg/cDcBOKtKGkfrvRXvQUYPAZ8C3gdazoPS4E8wxok44/FfjcH+Ka1VQPT5w8G8yzwTosBQTmQa1iDYvyJwKHAFTFirAb1PjcwqMT2eRz4Giaa0s48CyusrlV9WesDxwJ3Jkj7wPTDueJawUrgXGDPNucYVlhdMf5GwMnAIwnOqsCEbmkF+ne/BQ6MnWvwEYSVWtWfAZyCyVQLtr1fvgKtkV0JHBCchWG1W1rirwN8BpPLHtR8v80DDdZzgTfEzjyEDwlxfJEGY8AxmGq2wPjFBYILMEVWqHMPa8TV/bdiqtUC43dWseuWoWqxxJ1Ol35PfQj7q02DF4BvY/onJGmBYY2Iur89cHEbaTGqTF6zIFgZcPai2OxJ31UfIBDIvx8HjlPCYCTNgmiEnlMqy6YCnwBOwJTd1pVJMCorzhhpwmV1TJOP5cBzwPOWiSKadQ3P2tetY3/K316K6WcwGRNSnZri+3RtRZY1ExLJEca/0dLDXAUEtQAAxZL6cqBvB04FXqGIrMxoFd60Y/YnMFV5D2C6+jwKLMQk2zyNaQH2rGX+Rg+0Nsky/0ssEGyE6Ww0E9gcUyo9E9PCLGoDCpEChayA4IfAJ60DuDwqlYcRoyH1Nwa+AryLZvlt0VW+upLC5QRGegj4m71ux7TyeswyejeO1CR6aiTcS9q1rgWFrTBVlHLNAia0qaos9bFPol0sAD4F/GQUtYGi2vpHWinWUI6oIlfUJTkxVwLXYwppDrMa0IQO+zdmr7KKn/fTnCSKNUopJ3xP1OZ+ZlkN7nTgL9YcabSow+jFh6CTic6zIBRChh4uUemmAT9tccBFZPr47+cD3wcOB7bowOjlDFTqrDU3fW9Ja1PgX4AzMa3GGhkUZeksz3G7dyFSgD9xfSHg/awd2yhokU69haS/BdOPYJeErkORg8zeKyhECaC/s7Xhr0tg/G7BQAPq96xTM+QNeKDyR8AXCyz1k8pibwU+h2k7lrQvRU1/1YAQX9tbW/76Pqo262qv7wReG0wCt1X+LTBtpIpm69cTmH6hVX33aLEfpREjUtEQkrSD1wJft07PVslBabSB54Hjg0ngZuXegaoxR6XAVW5XAu/BhNGSmD6spnYQ1wymAkcAf4wJhzSZn/r152AiFcEkGPIByzqpRaZXURh/BSZGvWsL9T6s7sFgZ0w68FNd+An0udyGmecQQGCI9v5UTAOIoqj8cVX/SeBLmHFgoRFmdhqjFh4zMdWfC7swDQQElmK6Pge/wJDs/ZsLovLHGf9R69TbJNSx59bReTomHXh+StNAn9eJoelIPksSV3YF/lEQ5teEtAT4fMy+D7Z9vpWhUy1Dj6cwK+tK6/yuApRwXgOU/IdiClF8t/e1ybIS46V+eex5g0o5PCDYENMRankCs7fyC1xCc25B8M0MwNN/bAuvrM8Ovl8BrwqdapztCbkV8KMU/gE505uAzYJzMPvD+LRi/HoB1P1bgf0D43sDBK8H/trBLKioFOxXBhDIJrEDzPANnzv1aCffMutsmhSce945C0uYtnGL2wgjAYEnMKHGAAJ9MH+EqV7z2dmnJcXvWH14RbAT8Sr0HKnQ4S/aaANVBQK7BhDoraCnDJzvMfNrW/9J4L3BwUeRnNFgHNILWvgGtIN3/1gUK6wOkr9knWMNYJWnHn7596U0S3H7aVoRlpv+gRlKUMW1gZqqIdgvaALps7R+6bHkryrg+q/QfnpktIEPY1K243SrNYF9Ay10RtRveyr5tcp/D80qvSD1R4d2d6SZnapNAgGB5ZjWZsH/0wJJv+op8+uknvNoJoMEpB89Gp4MnJWQPCQ/F2F6FQQQiDlGPuGp2p+UEx4Ol5GvUP2QEmTV2M8FmG7II08nY2qzfIzzV5WX/8CQ0BNWzCR4vYoSVGI0cwem5mNkC4iE+Q9SjRh9Yv6KahUV6sLDakXfM4FrYzQjPy+3GvDICQ1ByFdbx0jds9x+Ue3+BGwQmD+sDnQ+hTUjW/LzR6NGP6LubESzR1vVQ8l/DjAx2HFhpaT3CPhGzNQVWvrMqICA2EcTgGs8Y36dz/+V0AAirB7rWk6KRY4EBI4YBRCQh/ueZ+E+zfynJMwgCCusbvoNHB8bQlLD9LjYscgapTz8RzwL92nmPybk8ofVJwhI2PudCVOd5mMiA4VLHhNE273LwQyuMn9YYWUhDDUIiDZ8cdGEjKDZNJpOv5pnzP+xwPxhMZgEuHcpX5iAwCeLQm/a7rnEM9Vf7vPYwPxhDVgTeLeiOaG7vYvgD5AHPM4z5hckPjUwf1g5aQL/qUqH68AjVmv21h9QVhNYKh7Z/cL8Z6gDCg6/sPIAgc+o0uEGps+AlwJI4v2TMKmyvsT7K7GND3n9YeVtKv9fDATe5yMIyM2e7pHqLwD1V0xJZ4jzhzWsIqJLlDa6HNOa3JukM3mIvbocwexCC6+HMAMhIGT4hcXQImZrA39T9DnXF41UUGxtTFKDD0U+co8rgJ1Cbn9YPaT4lq3W2+rqpvW7vG5LTFfhmk95KMI4p3mk+ss9Hhk8/mF1Ya+P9cgf5S5M6H1UPsozmOaymZsCUYbMXwPmYOqffciXr9rN/gqmm88ECwhhhdVKu63GGHU2pgXcpphpQKswDWKE0Zfa6yGrFQtfiABqBwJV4ATgf+3vfgu8VfGac9K/zOpNEX1w+l0RPP5hpdRswfR/+ADwHeDuLvxbz2H6Re7VRds40QR+qT7nMBfN1LJnhT4y0mkR8LJQ1htWCpt8bUxW6CNt0sYrCVc1wQ/2Y2D9FCan0OVU4O/2vQ8D67ikXYvnckOr+tQ8cPwJQB0U7P6wUkjgoxQDNhSzdzOotq4K4RrAXcCeKfpKiHDdFXjBvvd/XNICyrEa/6onzP/1wPxhpWD+Y2O0U8+QBuuY7L+oA0PLvZxo3/es9TcMXXOVG94phm6ux/vvwLTzCnZ/WO3o+uOKYasDMkPFDzWrDQjoTMG59j0XuqAFCPpc4YH0FxXshRDvx7XMNxeZ/2M5JbKJNvAUcHgbrVR4bQv72hrwpmHSsXzpgZ6p/icH1d/ZYRquMP8ROc+p0Lzz8Tb0Kff3Pvva61Si0dCm+N4ea57hcsjvdrVhQfUfnuQH0xX6KIc0MfGqzwDGh+DMrik6PbENCMjvLrOvPWQYe1iOtTTyIeZfA3YLqr8zUn8Spif+Fx1pgSU0ceEQaVoL0kNbaEgivGZjKgbvsnuZW1gwUgf4gAf5/rKh3w2qv3NawCRgIWYo7DCTsYT53+yAQKurHoGtBFY51j/g/XnS9ljMDql6MLV3MfDSMKrbSWfbK1k9tj2MBBe5l/NiAzuG7a+6oUWoT343GZOY9CgmqhUNeu/kCybjR7WfgNMHg+qPy7H2D9tz+uYQNIFIje96xKGmtXIPe3bQAv45Ty1APvw9Hkh/ubebVclmWO6CwK/seZ2eMwgIXeypVHCX6PfiNtESuferMWntY4PWAkSFvsUDz78g6D5B+jvvEIysiSYS+Ds5OgZ1uq9rQq1ufQGzW4CA7N229vWHD1ILiKscPkj/SwLze+UPOEBJ4M/n5NiSzz/BwUI2uZcvpMgN+HdMyfHA0oNLsVTEquMdfmqY8eNRAACvTIFvqLP8VA4gIJ99qoMAIDx2aweTSJ7h9zTDh+VBIPRrPHL8nR+kPz6mBk/B1GrUE6bkRAMEgB86Wsou/LZDG3oWU+DlwFmYxjalQQDAOY7X+9fttRJ4Rajz99YUeI2lMZnR8IkBOgblO891lLYrKduDC52/ieaU4VKWYZKNMY0z6w53+ZXN+nmQ/t6bAl9Uk3IawEkDAgHXTVuh6bNSNhABWGtUnCStEn/mBNvfe1NgEqZ2o0GzEcYZAwCBkgqluQgAYm7flkeiT7sDudPxyb5ycL8Jff0pSoXgNphuuHpy7jcyBgEREj9x2AfQwDQW3SDjRr5dD/moeRD33yuo/z1VdZYc6+IsmueHEibnnp5h2rB8zzGOa7g1WucDDBwAfuL45oj0vzZI/1Ta3FiHPXKlZFqY8zcJIPB/6nmiDIVc3WHhluvIcNnUaZgOJA2HnX8CAEeFir+WKnUS0cwAtsbMntvaXq3avUdDzBKcjqka1JVyDeBbGZy3PNd0q2a7SOcCAG/JEwBcTpFM2pzHMK2bo9Dso2XbremYDk6nAn+wBF+NtbC+ETOI4iAL/nTRx37QWYK6S4+AwMcyAAHRhv7gSDVgKwF3cB/nEPW6KX90PO9fDuurQfq3PPAt7P6Md7m348DZVvJMidWDDMMU+G4MBKTH45w+Acp1YSf3c2BeQKxj/886rP7XFWJvG+z/NcB7LeBMYFlMY6qoZpfxq6Z63uu9nk8zGSVvoI3U1Nz7YiHfBqYe/uV9nL82d592kN7lXvboEgAiNWj0Hd2ExiXt8v2eOP+uCsy/BvNvSDO5pdcGl/WEyTYXK19BaQimwG6xFvRV1SCzn9ZY8vk/c4zm5cxWWoHcjTovz/QuTAVv6jPTNpHL9n9VpUlGQf1/UT3fCJNP37C2cj3jppVPA/89hOYdcr4nx5hUfv6ij7oBeY5X9zD1J48xdrf1sNeyXz+wnzE9DQiUYqm/Lqv/kiAxPe8ECdzOpb8glkE3qBbW38rZHBAVtgT8OXY/4hT8Uh/3JPv3FYcEn9zDsT08l5hON6soWUdBKej5bselv6D+BSHxZ7Xnf0sOKqz2wp+UMwiUlF37TExSV/pgFs0w6+PGnEvxyyxNK70T9ukVNOspUk0Tkj/+3NGQSBwZ3xnU/xeJd4JS/as5EGclFoor52wKvDf2rHXl3DygRxCQZzjeAV+AfPcPe9hfEeTHqL15AlivnbYsv5xKM2Tksvr/dFD/VyOM3XNO2dYMl3cKdtzcqcZs5qcxHYe7vSedLflnB2YEPIdJAe62tL2kmoRoc/CwdsAoG/UGTwp/gvq/ZjedvLW2qgoTrpdjIpae5LMsZgrIPd1p76nbyIAwz0xMs81hNMGRMzy+BxqX+99U+fHEGXxuu88TQjrFE/X/qKD+OxG1ETo5Lmd/gBDx+xOeuxLrqtttZEA+e9+c5wTqe7+8x7J2edaPqM8TALur3ee5Xhsdj4tuFuL/q6mutw1JcxPpe9MQUrHLMVVX0+yqPrNE5fUnZhxSTZPa/hymRqOXrlayJ+cngNdzNPMJSj5lQ7Wq/IsC47/ot/nHEM9N1ORdcjbLRL3fyqq7epy31mKP7BMEvt8iFDoIIF1pNY9e9lHo4WUJfCzg8oakz5b/7O9J+O+UkPu/GopvrRw99REbvy7f9ckE2hVgeo5mr7xyD6FBgI/STI2vDEjy1+gv57/d8B65508nnZH85/MeNEYIAz/WBO5dh6y1Cb2cM4RzETt5IslhUD0efkqP6cICAq+22qeuq6hnlFPxvGL+sT4FwmUJRXxtc2fkjVc6rAEI8y/GJGsEE6D5/DNU0U/d87qMUp9AWI2ZAvr+ftVHurAw5UTgtITnr7ZJIa7HZlZUYzy23GrfWTD/Zir5p57APw9j5nu+SD/ajlzsgf0/Nzj/EonzPgcA4Oo+z6bUx/uFcU5vocVmYT7q+9odU225sEMmX7vzWIBpdrpdBqZTfNhqpY0TfScNnIKeczxp+x3s//ZJH1UPAUBo8DRMH8B+UnnXwcwZjMfvtVPwiD5oKB6aW99+3u8w47mWJezPKkx68QLgbkyfjaOVJpuFQJNisGva0IH87hD9/LIJH/TE/t8/2P9tE7h8BoBLkyRUD59zcIu9ELt4pTUX+qGjpFZrkzHVmDtZDWE3e22FibBNSXjPWAbMLzx8RAcaqCR1UkrquOJq/P/5EP9vS/g/GhIIyPfN6xMAfms/537MxOB+4uAXtdgLESQLgU0yoCVdpdgteGQ93+BPHTp4VZKqJuXN8zxwAN6hNi30/lszHr4Jpnos73p2Iazv9SlVb1H3fUWPjCKv37VNYpTOJ5mcITNGCrTK6iqpv0UDMgHTdPCS5/51/JymYPKeXXUACoGdF9T/jmrgfw5BkxPCem+PdeviXb8/VrzyjR5tdWG469pIRNmfcz33KcUr/yopBOmt8Q/ZVv3RZQD4VHAAdnSCTVaMtCrnTMB/6kGl1q25n0pw2H2whzOX1x6d0iaWAaQTPHYCp0nhr6vow2ozBA/2pP3XWwMApCKGOarP/aALWeqqNfuUHswzuedZCrDqSnJXgTf20BAzwoS2H2tjCmigebuHIKBj/8+lEOC6JmBGvMMK9o+uOrnqwAOO3+ewV92e6Y2YSTI3KRWxOqB9E2a93xJWqY/viRKYuIxpULOZZeI02kXDvm+FdYzKfbZy4NUxDUH3toAw5hkAvNVK9GoK8G3Y187QvzzTgwjAk8BLggOwK0/4ROvxrfTZIbhT44oGcHiP/hkh4h1jhTxx7e+mLlN5S2ouwsoOOS41RWM7euRnErPv9i4qQWU/D9AfdJnDJoDc0y0FZPxBls9qSbkT8GPLCHpf6xlEZhqYQpx+03gPaEOD8c6/5QG0+5bvfQTTVt11EJB7e3uXvBvPBXB+/Lfc8EUFjv+XBzSdN561ti2mm+/y2P5WugAEXcCysg/JH3fYderDJ9/58S6+T88TSEPfOp9hquP0JvRyU48A8D/yQRvgdg2A3PAZBXIACqO/UiU2ZZkZ1ilrbQvgazRrxpMcY0lXLZbHvkeGOeydEtGkkEZMwbRJQsIof03JKPL3KzHTiFwEATnLN/cguOPNRtkux3BRPwDwXwUCgJJKVrnaque7JoBE1mAQB4LNMa2jzgKuB5akOI/H7P3Oyug85H4u7EJNP6sLLUDu7+Nd+LkqCSBQdmzoa2Sdvd2a7vLa3xGbje46ALyzYCHASGlgv7TP+DdrT++QQ+poEkFPx+SwH4upqjvNXqdblXE/YN0MC1h0EtC9KaSZdjqmnZUn97gJ3c26rKiMRJdAIG2OQycA+It84JGOdwGW+9q7gFmAmoGOVgT6gtUMPoTpThuXmFmBQckSVC9NM0sZdzSqdEnAN3ShIZViWka39vL16hzGHKCXDTAt4HoZXlJTnZzXAvgPx5uAyrVjQZ2A2lG3JaYbrN6DZ6wD9Eh78IP0F+i++ElX1rMAyyqO3Y0QSixrTfE9b+zDZl4A7NxHQ5GsQn5lmkVT1T7C6sukGOp/PegCvMo6ropcBTimnu/kWFac7Mc4ZtjjgbFUzijnQZ1ZP/MpXeahSLHT36z5EKVkoDFMHny3IFBN6NwT5aiNRm2GofR6rQJeBaaPm+sAsJgOY40KVtUnvhmd0x931N4HfE5JpazV8zy92Rf14cw6LKUWIH//QI/0rht3HqP2eNDAq5n/mxkn7O0D8BtPAGDdEcoCHFNt2s+MoXYlQXpdg+kEu16Cr8B1J+hkq153G4aWjMafpvQN6db3S3oMe+tswmtVjcKgfAMaXE7LsMBL6OdtxLqcuuoAvHcEC4A0Qe9Dc8xzQzWgjEuCh4Ev0JyLN8jcgqyIe58e6U9e/1C8yWUOw2+1sDxD+WayMsX0xKsypiw6S8kvIHaJLwBwG4xsiW9ZScqTac57q8b2Sf9/pZWMeztsHshz/bIP4hb62D2lFiDOu0My0Hp15uQjmF4IUUKotZsMz3h4dscOPf765atrAB51OAuwpnq6E4p7AJO49fsWTJOkFdyASYLZNEUeQN6+jq0xFYS9NqOVZ/1sSjVcGPElfZgBre6hgck2PJjm1OpWIdd4ZCUOzJtZx+jKAZnnwlfvgOGOlAoA0JtaiFILV3UY3d1QYZ/vt3Aa5u1XkZr7s/pUbasqTp+2sCreP7GSEZ1qJl1svfWHYbIt05qvu1in/LIBjyITvnpXhGmOuLH9ReRoffvfVB4AQRt4kcl/YYms0qaRRV3Vx6PSQM/A5Bwkfe6gHZxVTDjtt30mdzXUM24P3GPppZ6it8S+mPbc9QzNonpCqPp5q2Xfh4nqrLR8JmcyU83z20u9rzagAjHNV+9CDTZweRjI1aETcGJSSEnZ0Ku6qN2X6zrg3zAdePNwGook3MpKyXoGvieR4Cd0aQZMUdpvbQDRq2qP0rua4xTid7oOAKPuBEzTS6DM6qOgeyGycasR7NrCbu1XEkVKQ9kMk4aaFeMJk/25CyEhGscPcmiEU1cmQqXNVc2RB180AXwBgOADaO9MK6sMsVV92K4NTIXZsTQzL1s5suKtrqOYZqJTimW9FhO2y9K21TMjtkoJAnJPhzreC3PQfHVIAIDigMAY6UpqGymdhiswceL3WG/9pD7u8SVWRX92wF7ttAM2BSC2cbwb9qCv3XxJrglNQDs7dGrWIXg28O4unUg630AYYW1Mm64DrFax0DqybsHMt7vXSvNVCcy+Dqat1iY26nC4dTTL55cHtAcv79JZd781R2Y76gQfNN1UfAGACSm8u6MOApFl+qOAx63E7cWTXFKgW1f1+lvYaz/12iUWACL1nvUwhUrx76wp82BQaxbdRVMqNnIwe4SEjADdc8DiMU+aZkzH9GhbrkIoYSUfbBlT4v0kpiNwo8dQVxQLHepLbP1pHUBJXp9X4tGsLjRGoa07MDnxo0ZTzwDLSqHFduFAoG5t4FOt/V7NQHuKYo69sgLiVpd+/aDDtyXVY7GsNKI0ZuU1IxZiFjpYKABQ9eCm1wszAboCgaplvB8D/2zRXvwEgwhFJl3D0BRnYQZeNLpghJutZlkaMS1gKdAoWSRw3dE2kdV70YXVeQkIXIopW11kpWONYuZEyMSbl6cUFGLKLKE5cao+IgIC4Akf1J5IqXPTgwbQMwjcAuyJ8eIXFQTkmXbuMiFIMiJHLdq0SDZpseMPL/f10gAAfYHA/Rhn15PKTi7i2rqH99wwgrS1VABgmScqy6aBl/sGgXsw2W8vFFjiTeiBtu4fwVqTx+IagOtrk8DHmYDAVcD7lFOwUcDR6KQ0c0QLuht4akRCzKU4ACzy5MZnhqzATEBgAnAuZtDHmCdRoEFqAJFl/jtHwBGosx2fFABY6Lj9E6kqMkI2YGaawKcwvfEmFBAEuhEUkqB014gIGMkCXBTXAEqOA8BMTCiwERyBfTOGpOX+K6bXQhE0AWHcVT0KtOtHwBEoe/Q4Jvz5og+g4kE68DRgoxAJyJQQXsA4BedbEKgxmnUUYAaG6NBgkZ/1Osvz5RKmGcTTDqs/kaogmxU6A2VKDGVMQsjbMJ1tfS640oNGu6Fled0jYhePwJIGO5GEAV3PBRCifFXgW7JOnhnDeMEPi3XoGbUiqmWYMGmR/UyRArsXJWnNagE+OEC2D5EABhUZuAH47wJnCpLCEXhtwelLNOeH5TnlF/Mdf/CS6okfIgGDAYEy8GWaTsFR9AfcUWAfk+4DsKAVALiuusym2cI8+AGyJQ6JDhyN8QmNUt8FESg3YqIIRXQEyvOMYwuBNAA86EEuQB3TynnbEAkYqFPwUeAjAyofdn09W+Bnbij1vyLlz1oDqDuOfILSrwsAwKCdgj/H9BIYK2iSUCvmeBbTO6HIz3iPNqu1U+AJTx5kj+AHGDgIlDCtwR+wIFAvYAZg0lphQaDIjsA7iTnXStYxMN9xxhKw2gHTH7AetICBOouWY1qK+RIabCiHZq8aYrnAY+gTU551l9a7PIgENDDZgDuHhKBcTIG/4F9osB/6rVjgKyqor4gLes1At3jU9WXP4AfIDQS+RPFDgw3VVn1pAU0A3fdgsY7w6EaIt8amyOJwOHCf4AfIrcNw3ZoCy1Q0pshrAsWud1iNx3Xu9z2YXOjIg4Sgf7KmQPAD5BMafBj4cMGHs0S6VVZB192t7OqStQ/uclyyipq2NiYaEDmusRQtNHiOw6aAMPDkHlX41RplFMwEKMUAoBH/g/yc58HDy70dPIKFKy6EBuc7qgk01MSb4B9afV9Kdl9ujAv4UmzzrvVg80Ti74cZGFILh51rxdwxju53Q6Xz0odmuKqg9v/dmFyfKEkDqKv2yMsczwgUM2A6sFcwA3LVAsrAnyyduJoq3C8trFXQDMCrkvanFFMTlgC3e+BhF9X/HcEMGIqdfbbD9zgeRtEn2v9/bvfH+AtdZyoZTrlvMAOGkodxkbUpXdQUnw7HlGj/35Qk2EsJyHe5mgaL42bAhsD+wQzIlaDKmEayF3XRfz9P7eTR0DQmcQDq4iTnbanFixd5NC31aJW0ElZ+6zuO9WUQbWRBAIA1hPplrVLnSwnovsI6DBqOp37Kvb8J2NICQKgNyC8keC2mu2zkAJ3oEODiAABrgOIfWvn1Si3mvV8ypDnv3ap8VWAScFQoDhoK+J7pCI0Isy/A9rsP68Us2fk0W511BIC63cy5mLpo11sjyf0fZYEgOAPz0wIi4AJMmvCwpw3rbjc1j8zXPOz/S9U0KNIAQAn4B82swLrjAFDDzAvY34NipqI5A1cC33VA5ZbvXpiBJhgVTEu7oN35lFr8Lur0RgfXMaFCcCgS5mxMDb0LUvfODJ/L97MpWY3ounbPVWqh3jWA32M6BY15kBNQx2QFzglaQO6VgouBXwzZGViOpQH3Qq/ynrULcjYN4HeY8W9d87AAwx/th1VVcpCLV8X+/GlG6aBhdUcnW1lhUVfEl9clAmsRZnhsP2p8hBmb1fCA5tPsyRt75Ycx5VzzYTOE8F4AtgmJQUORvj+JgXFel9DmpX3Y/wIY61qNphHrhegj89+HmZPYNppX6pDy+XtMgwTXowGifk4EjgsjxIey/6dbZiwNuQqwl++X92yJmULt8+AZsfXPJ8WQk1IHL+8STE4AHvSDkwc9AthEhYPCIpeQ4M1WCpdyniWQRS8LERbbFKDrkfjEfpbGqZmGQX7oSZKN9KtbB/hc0AKGkof/9ZxppaHa2mfR1Xpzz7MIBYyvwURE+gYzsaXv9MQuqtt7fAHY2oOipiI6BOfl6DgWerypT+ef+DF+PiQ/Rtb+kKNjvryeNQDpB3+2JzFS6XYyMWgBQwOA7+S457rbba/RHx2+fIXHKeU6LJtZpaYc5MaYIqFhhHl6lQx1YJcQFswVfCNMf4ZxpZHlIfHek1bitaHx6cBTOd33IEPhZ2RN8/JB53ikHglhXBkAYCghwW/nRCt1+x2v6kNyyz3v7Xn4T8yu7bLWYmSDXqNsbJ/soUMCCOQOAHOUFjZo+/8e9b29mB6iNRzvsf1fVZl/A6F1QZO5HmVJCQE+jIkMlII/IFdT4MYBOwOFUc/uk+jlfed6DAAChm/udi9KXdpJp3nmlKoBmwGfVE6SsPLJx/hxTlOm5vUh/cUBuBbwOk8dgBL6u9UK6IF1a5ZJwrd4Uh+g7aLnB2EbhdVWWGyImbIzCKdaPWP7f47Hzj/hw0N7cYSWunxt3XoZI8+IcRImPBUmxpBbcs5i4HoGEz6W8O6D1gfQ63cILezkSbYrLcp+HwAu7qUis9SDqnEeZsywLymTksuwJ2bAZa3HcFFY3dFVpOLzDQaX/1/rw7STz3m95xObTsUkvw28ZkcY532elUxK9GI5pntQMAXyiQa8fUB0Io66D2YQ/5+McRT7FgIUJ/eD1oeRSw9PSa2dZNUOH8OC8xTRBHNgsFmBm2ISyLK2r8X+3zED+39PT+1/oecP9QGCfaH7Oz1snCCS46S8N22EnYE3Z0wnInDuV+fXa/w/Aj7rYfhPpP/dVoPJNcQdqYjA7R5FBHRUoALsFhKEyMNc/FrGDCafc26f5ydawx88FGRVVfo+FBqWLzzQw80TCTIfmBoShAYOAP+SMY1kkf8/aBMlD+a/0T57edh23hUeI+gvgikwcBNg4wyZTN6/wn5ur/a/z+m/Qrt7D1uDLasYatXDJopy6CcEEBg4CFyTkZddaOyPfUZyIk8bgMp9/sYV81Vu4HseagHiSa4D+wR/wEDNgK9nJGnl/cf0Adpyxq/LoWBpUFmtr3Sl2Y04AyXts+ZpLHUxsEUAgYEBwLEZAIAw6vP0l8sxlnPJctbS/1TX6FRu5COeVlPJxt6GGQpRCklCmdNGFrX28t5bY2p8L+r/ROsE9iX5RwTVIzha2Vq2182eDlWQ+71YPU+IDGTnA9gU07izH0egCJbT+lD/5T1v84xO5dkPc1VL1VVV4hCse+oUPDNkCmYOAFMwo7v7kbjyvj37YALR7H7nYXeri103UcuqZ4CvjRVW2Z+fss8yIfBwZuHiy/qQusL8D1r1vZfsP1Gbt1XOX19qWJ6xPiqnu1xLC/G1rX1V98whGNcEjg/hwUwdgd/pQzAIw36zDylY9tD5l0XUYyhawF4K7X0zBXRq8+FBE8gMAD7eB+OJINm9RwAQh+HLgGWedLcWGpzrm19KDvx0j02BugppHhZAIBN6OKJHE0Bef3UfKrDcwwme0KQuX9/KtwE3YgpMojlRqOo5CBwSQGBooUChnbf1qAYL80y29OiDaSoA9T5fzVA59J3tw1Q97bdWUwQTQKA/Wnh1D3QgjHqv3fdeYv9jsTyVqifMf77vPii58eM8n7dWU0Dw0RAi7DkKsDmmbVU3uQBCMx/rU/qvDzzmgfTXCT/TfE9Ki9SBXeI5CGjCOS4WVgorHQBsZB1waQFAHHVLLDP0EvoT7eMUD6R/XfHH3kVJSxcEmwY8VJDRSw3gKzEJE1bnZKC1rBROSwPxzL9yj3H/LTFZiK4X/sjzfrJo4Wc5uN09zhJMQumf0ExKCQVEnQFgIvD3LgCgjin86XVir5zJ+R5I/0os269wJuaY5wVDrQ7sKqvahoShdCAwLyUzyv7+ukeAldfv6wHz6w5VLylyMdpYrHfAqoKAwP3Aa4NzMBVDXpiSIYUp3qTCyt2GocuYnpUum53iW3qOZofjcpGlQBkTzrnG4/yAJBB4Fjg6+AU6AsCPUpy7mIi39LiXImhOcpzGtDl5xKhokdoj/FBBQEBLl9MUsQeTYE2m/FIKE1Do4eAeJKJP+SeyB58ZNXrRiSHLPS4aahUhmAfMDn0FEgHgyx0AoNqH7S8a5mTgDsdVf3n+H42qsJAHPsgeks+RgaSDXQIclQB6AQBaA4DOf9+0B/VfvuNUxx3Ncl+XW3N4ZIWEHNiHYiWfvoOANml+jMlCG3VtIA0AyO8+2ofqv4fjoWahjTusx3/k/UWSV/+JgoQHk0yC+4D9R1wb6AQAoqrfYBmiG7AsqfkDCxw2KYUeFqjQccgfUcTx1YKEB5OkWgMT/nxpLEMyAEATLKvWL9RN0o9I0LWAmxx2KgsgLQK2D8yf7LyBZreWIoGAbpX+CM1w4SjlDbQDAGHYL3fpENN0c57DGqSc/XJgh8D87Q+zBPyyYOZAkjZwKSZUxYj4B1oBgOTnP4BpHNpNgZV85hcdFhrC/CsxWYkhPJxy6vCvCqgJxH0DL2C6Jm00AkDQCgBkL/btUjLK5x3msAO5pgaZ7BeYv7sKrjLNIo6iaQJxO3UR8B+YScVFNQ3ifp5KQuOLbpn/tZgMzKrDzL9SOYBDI5kuNYEI+FaBQaAee675wL/FpERRgECe6XNK+xHw27wLp6iAxCuAhY4m+wi4PwHsGiR/fyAAphV0kfIE2pkFDUwO/Acw7dU1A5UKAACfVabdKuD1XXj95TUbAvc46vGvKObfOTB/dtGBT8ecRo0CXrUYQf8d0w9+WsIItsjT9O+L1DN20/BSBMIk4FpHtcKK0uReGZg/exA4tkUBTtGB4DFMS6tZCVK15FEvgMk0C8C+2oVdrGng144z/03AZoH5B6dCHkpzyGS1wCCQBATPAj+zHuVyTDV2GQzkvrazz/FDTHegNJpMpEDiTAeZX/txLgHWC3F+Bp42vCvwjwI7Bzs5C2WU+UnA1gnM5hoYCJNvDryxx6ayJzrK/KKJflcxfegFkYMmsAXNUeSjAALaWajNn5XA74EPAjNbMJBrPoM0yT76NSc7OGZOa2YnhkYww3EoTQXOTUi3HYWrlgB8z1g19P0WIJP2bZiAkLa1V0nd7/ccNPdk35eyetOS0PdhCHYlqvXTKPgFWmkF8ed+DtN27XOYUNt6bVRsDQqRI+C+ntVsXNLwtCl2G2bMeHD2ORIhOBAYHzGTIC0YNKzP5CJM2fUerB5apIUfYUyFHUsZAkSk1OWy0kwmqDj/tY6lgmvt8hxg3cD8bvoFrhpRk6AVGLRKnnoS+AtwBvBeYBfM6Oyoy4EvYymvUkrbfzuaswMqjqn8zwPHF62vQ1Qgv0DNPs8XrFmAZYKA0quP42plry7HpNc+ZJnwQUwOwjiw2P59md3TfgF7XWAdK+03wrQA2xJ4D7CBPcuyI3tWBu6yQHmD/b/sZQAAx/wCgtr7YeLGW1piCnP8WgNCGifWKkwewlJ7rbAS8R/2fQ27x8/az11XAXIDmIEp951izY/1rBN3UsJ31R3wpmvB8X0r+Z+xv6sG8vHDJJgG/LRFPX64Wse1q6pab9Cht3rs++oOJV+NA4eHxq5+hwoBjoxVjtUCs/fEqHW1f9UY43a6quqqqc9ztWHLecAmIcRXnCjBxgnaQD0wdrhiBWaPEtq5F1obeLvyMo9i3kC4WqdY/8A6JYPUL7g2MBUTKVgZzILA+Naz/6Yg9UdPG9geM49dawMBCIp9aY3vceA45TQOUn+EtAGdG/BW4NbgHyg849dVO7JvW79QkPqMdj1BSYUOj8EkvwQgKBbja63uAmAn1gwZhxXMAsBkp30Gk/kWgKA4jD8XeMMIzWEIq0+zYAamDdcTMSAIPgL36x80WF8JHBBj/FCzH1bqmvWNMA0pHmnTqitc7nVM+i2mQpTQrCOsLIBgfUxT0jsTsseCeTA8Nb8a6450LrBnD01IwgorlWkwEdOY9IoWxBjAIB9pr/d5HPgaMDvm4A2MH9bAgABgDmZoyXiCVhB8BYNvdDIP0/4saW5CWGEN1DTQHuQNLCHOTSDSAAbZMv1jmHFxr2PNSE6w8cMi7zyCckJHm89iesYlVZsFM6FzKW6c6Z/CxO8PYfXehlEI54WGIC5pBTXVYCOyJsLBwEHADrH31FQTjWhEz6Fdl6KnMe3dLgQuwwwR1dJe3htWAAAnswursd+9BtgXeIsFhkkJHWgoOCBohk+aBrwAuBrT2vxq61uJJ2sVphVXAIDi72uUAAZgZvztBuyNacY5O+EcREOIYleRWo4tBW7HOPMux0xFXpEAprXA9AEAigIGcWIuY/rL74Jp1z0H08dwMsm98uqxz2SI4BC34TvF3R/HjPWeB1wH3IjJtCRI+gAAo2gmiOMr/reZwI6YopUdgW0wXXOndPjcJKaJejznRot/p9VGFmPGZN+DGeF2K3Avpqtwq70ITB8AYKS1gyRAECaZgRkEurU1IWZjetbNwMTB1yb/rrnLLKOPA/dbhn/Q/vshTBddAsMHAAirN0CgDSjIWhvTxuplmPr2Gfb/M63GsCnNaTtTuriPcUzd/DOWyZdiPPEL7N+esP9f0ub+SrHnCAzv4Pp/JnSCA9UqZR8AAAAASUVORK5CYII=';
    function PodiumMark({ size = 26 }) {
      return h(
        'svg',
        { viewBox: '0 0 256 256', width: size, height: size, 'aria-hidden': true, style: { display: 'block' } },
        h(
          'defs',
          null,
          h(
            'filter',
            { id: 'podium-tint-mark', colorInterpolationFilters: 'sRGB' },
            h('feFlood', { floodColor: 'currentColor', result: 'ink' }),
            h('feComposite', { in: 'ink', in2: 'SourceGraphic', operator: 'in' })
          )
        ),
        h('image', { href: PODIUM_LOGO, width: 256, height: 256, filter: 'url(#podium-tint-mark)' })
      );
    }
    const FILE_TYPE_ICONS = {
      word: { abbr: 'W', color: '#2b579a', label: 'Word 文档' },
      pdf: { abbr: 'PDF', color: '#d24726', label: 'PDF 文档' },
      excel: { abbr: 'X', color: '#217346', label: 'Excel 表格' },
      ppt: { abbr: 'P', color: '#c43e1c', label: 'PPT 演示' },
      txt: { abbr: 'T', color: '#5b6573', label: '纯文本' },
      zip: { abbr: 'ZIP', color: '#a67c00', label: '压缩包' }
    };
    const FOLDER_ICONS = [
      { key: 'folder', label: '文件夹' },
      { key: 'book', label: '书本' },
      { key: 'file', label: '文档' },
      { key: 'image', label: '图片' },
      { key: 'video', label: '视频' },
      { key: 'audio', label: '音频' },
      { key: 'code', label: '代码' },
      { key: 'data', label: '数据' },
      { key: 'calendar', label: '日历' },
      { key: 'task', label: '任务' },
      { key: 'star', label: '星标' },
      { key: 'heart', label: '收藏' },
      { key: 'tag', label: '标签' },
      { key: 'grid', label: '网格' },
      { key: 'word', label: 'Word' },
      { key: 'pdf', label: 'PDF' },
      { key: 'excel', label: 'Excel' },
      { key: 'ppt', label: 'PPT' },
      { key: 'txt', label: '文本' },
      { key: 'zip', label: '压缩包' }
    ];
    function LibIcon({ name, size = 15, strokeWidth = 1.7 }) {
      const fileType = FILE_TYPE_ICONS[name];
      if (fileType) {
        const abbreviation = fileType.abbr;
        const fontSize = abbreviation.length > 2 ? 9 : abbreviation.length > 1 ? 11.5 : 14;
        return h(
          'svg',
          {
            viewBox: '0 0 24 24',
            width: size,
            height: size,
            'aria-hidden': true,
            style: { display: 'block', flex: 'none' }
          },
          h('path', {
            d: 'M5 2.5H14L20.5 8V19A2.5 2.5 0 0 1 18 21.5H5A2.5 2.5 0 0 1 2.5 19V5A2.5 2.5 0 0 1 5 2.5Z',
            fill: fileType.color
          }),
          h('path', { d: 'M14 2.5V8H20.5', fill: 'none', stroke: 'rgba(255,255,255,.6)', strokeWidth: 1.1, strokeLinejoin: 'round' }),
          h('rect', { x: 3.5, y: 11, width: 16, height: 8.5, rx: 2.5, fill: 'rgba(255,255,255,.96)' }),
          h(
            'text',
            {
              x: 11.5,
              y: 15.25,
              'text-anchor': 'middle',
              'dominant-baseline': 'central',
              fill: fileType.color,
              'font-size': fontSize,
              'font-weight': 800,
              'font-family': 'system-ui, -apple-system, Segoe UI, Arial, sans-serif'
            },
            abbreviation
          )
        );
      }
      const shapes = {
        folder: 'M3 6.5A1.5 1.5 0 0 1 4.5 5h4.2l1.6 1.8h9.2A1.5 1.5 0 0 1 21 8.3v9.2a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 17.5z',
        grid: 'M4 4h6.5v6.5H4zM13.5 4H20v6.5h-6.5zM4 13.5h6.5V20H4zM13.5 13.5H20V20h-6.5z',
        plus: 'M12 5v14M5 12h14',
        search: 'M10.8 17.6a6.8 6.8 0 1 0 0-13.6 6.8 6.8 0 0 0 0 13.6zM15.8 15.8 21 21',
        left: 'M14.5 5.5 8 12l6.5 6.5',
        right: 'M9.5 5.5 16 12l-6.5 6.5',
        collapse: 'M11 6l-6 6 6 6M18 6l-6 6 6 6M4 5v14',
        backup: 'M4 8a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2zM4 11h16M10 4h4',
        book: 'M4 5.5A1.5 1.5 0 0 1 5.5 4H11a1 1 0 0 1 1 1v14a1 1 0 0 0-1-1H5.5A1.5 1.5 0 0 0 4 19.5zM20 5.5A1.5 1.5 0 0 0 18.5 4H13a1 1 0 0 0-1 1v14a1 1 0 0 1 1-1h5.5a1.5 1.5 0 0 1 1.5 1.5z',
        file: 'M6 3.5A1.5 1.5 0 0 1 7.5 2h7L19 6.5v14A1.5 1.5 0 0 1 17.5 22h-10A1.5 1.5 0 0 1 6 20.5zM14.5 2v5H19M9 12h6M9 16h6',
        image: 'M4 5.5A1.5 1.5 0 0 1 5.5 4h13A1.5 1.5 0 0 1 20 5.5v13a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 18.5zM4 16l5-5 4 4 3-3 4 4M8.5 9a1 1 0 1 0 0-2 1 1 0 0 0 0 2z',
        video: 'M3 7.5A1.5 1.5 0 0 1 4.5 6h11A1.5 1.5 0 0 1 17 7.5v9a1.5 1.5 0 0 1-1.5 1.5h-11A1.5 1.5 0 0 1 3 16.5zM17 10l4-2.5v9L17 14z',
        audio: 'M9 17V5l11-2v12M9 17a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0zM20 15a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0z',
        code: 'M8.5 7.5 4 12l4.5 4.5M15.5 7.5 20 12l-4.5 4.5M13.5 5l-3 14',
        data: 'M4 5.5A1.5 1.5 0 0 1 5.5 4h13A1.5 1.5 0 0 1 20 5.5v13a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 18.5zM4 9.5h16M4 14.5h16M10 4v16',
        calendar: 'M4 6.5A1.5 1.5 0 0 1 5.5 5h13A1.5 1.5 0 0 1 20 6.5v13a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 19.5zM4 10h16M8 3v4M16 3v4',
        task: 'M4 6.5A1.5 1.5 0 0 1 5.5 5h13A1.5 1.5 0 0 1 20 6.5v13a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 19.5zM8 12l2.5 2.5L16 9',
        star: 'M12 3.5l2.7 5.5 6 .9-4.3 4.2 1 6-5.4-2.8-5.4 2.8 1-6L3.3 9.9l6-.9z',
        heart: 'M12 20s-7.5-4.7-7.5-10A4.5 4.5 0 0 1 12 7.2 4.5 4.5 0 0 1 19.5 10c0 5.3-7.5 10-7.5 10z',
        tag: 'M3.5 11.5V4.5A1 1 0 0 1 4.5 3.5h7l9 9-8 8zM8 8h.01',
        settings: 'M12 8.6a3.4 3.4 0 1 0 0 6.8 3.4 3.4 0 0 0 0-6.8zM19.4 14.5a1.6 1.6 0 0 0 .32 1.77l.06.06a1.9 1.9 0 1 1-2.69 2.69l-.06-.06a1.6 1.6 0 0 0-1.77-.32 1.6 1.6 0 0 0-.97 1.47V21a1.9 1.9 0 1 1-3.8 0v-.11a1.6 1.6 0 0 0-.97-1.47 1.6 1.6 0 0 0-1.77.32l-.06.06a1.9 1.9 0 1 1-2.69-2.69l.06-.06a1.6 1.6 0 0 0 .32-1.77 1.6 1.6 0 0 0-1.47-.97H3a1.9 1.9 0 1 1 0-3.8h.11a1.6 1.6 0 0 0 1.47-.97 1.6 1.6 0 0 0-.32-1.77l-.06-.06a1.9 1.9 0 1 1 2.69-2.69l.06.06a1.6 1.6 0 0 0 1.77.32H9a1.6 1.6 0 0 0 .97-1.47V3a1.9 1.9 0 1 1 3.8 0v.11a1.6 1.6 0 0 0 .97 1.47 1.6 1.6 0 0 0 1.77-.32l.06-.06a1.9 1.9 0 1 1 2.69 2.69l-.06.06a1.6 1.6 0 0 0-.32 1.77V9a1.6 1.6 0 0 0 1.47.97H21a1.9 1.9 0 1 1 0 3.8h-.11a1.6 1.6 0 0 0-1.47.97z',
        shield: 'M12 3l7.5 3v5.5c0 4.6-3.1 8.4-7.5 9.5-4.4-1.1-7.5-4.9-7.5-9.5V6z',
        trash: 'M4 7h16M9 7V5a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2M6 7l1 12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-12M10 11v6M14 11v6',
        help: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM9.5 9.2a2.6 2.6 0 0 1 5 .9c0 1.8-2.5 2.2-2.5 3.9M12 17.2h.01',
        chevronDown: 'M5.5 8.5 12 15l6.5-6.5',
        eyeOff: 'M3 3l18 18M10.6 5.2A9.8 9.8 0 0 1 12 5c5 0 8.5 4.2 9.5 7-.5 1.3-1.7 3-3.4 4.4M6.4 6.9C4.6 8.2 3.3 9.8 2.5 12c1 2.8 4.5 7 9.5 7 1.4 0 2.7-.3 3.9-.8M9.9 9.9a3 3 0 0 0 4.2 4.2',
        lock: 'M7 10.5V8a5 5 0 0 1 10 0v2.5M5.5 10.5h13A1.5 1.5 0 0 1 20 12v7a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 19v-7a1.5 1.5 0 0 1 1.5-1.5zM12 14.5v3',
        sparkles: 'M12 3l1.6 4.4L18 9l-4.4 1.6L12 15l-1.6-4.4L6 9l4.4-1.6zM18.5 14l.8 2.2 2.2.8-2.2.8-.8 2.2-.8-2.2-2.2-.8 2.2-.8zM5.5 14.5l.6 1.6 1.6.6-1.6.6-.6 1.6-.6-1.6-1.6-.6 1.6-.6z',
        globe: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM3 12h18M12 3c2.5 2.6 3.8 5.6 3.8 9s-1.3 6.4-3.8 9c-2.5-2.6-3.8-5.6-3.8-9S9.5 5.6 12 3z'
      };
      return h(
        'svg',
        {
          viewBox: '0 0 24 24',
          width: size,
          height: size,
          fill: name === 'grid' ? 'currentColor' : 'none',
          stroke: 'currentColor',
          strokeWidth,
          strokeLinecap: 'round',
          strokeLinejoin: 'round',
          'aria-hidden': true,
          style: { display: 'block', flex: 'none' }
        },
        h('path', { d: shapes[name] ?? shapes.folder })
      );
    }
    function IconPicker({ name, icon, onPick, onClose }) {
      return h(
        'div',
        { className: 'lw-mask', onMouseDown: onClose },
        h(
          'div',
          {
            className: 'lw-modal lw-icon-picker',
            onMouseDown: (event) => event.stopPropagation(),
            onClick: (event) => event.stopPropagation()
          },
          h(
            'div',
            { className: 'lw-modal-head' },
            h(
              'div',
              null,
              h('div', { className: 'lw-mid-title' }, name ? `为「${name}」选图标` : '选择图标'),
              h('div', { className: 'lw-count' }, '选一个图标代表这个分类，方便在目录和总览里辨认。')
            ),
            h('button', { className: 'lw-btn lw-btn-ghost', onClick: onClose }, '关闭')
          ),
          h(
            'div',
            { className: 'lw-icon-grid' },
            FOLDER_ICONS.map(
              (item) => h(
                'button',
                {
                  key: item.key,
                  className: `lw-icon-option ${icon === item.key ? 'lw-icon-option-on' : ''}`,
                  title: item.label,
                  onClick: () => onPick(item.key)
                },
                h('span', { className: 'lw-icon-option-mark' }, h(LibIcon, { name: item.key, size: 30 })),
                h('span', { className: 'lw-icon-option-label' }, item.label)
              )
            )
          )
        )
      );
    }
    function Resizer({ className, style: style2, onStart, onLive, onDone }) {
      const drag = React.useRef(null);
      return h('div', {
        className: `lw-resizer ${className ?? ''}`,
        style: style2,
        title: '拖动调整宽度',
        onPointerDown: (event) => {
          event.preventDefault();
          event.currentTarget.setPointerCapture(event.pointerId);
          drag.current = { x: event.clientX, width: onStart?.() ?? 0 };
          event.currentTarget.classList.add('lw-resizer-active');
        },
        onPointerMove: (event) => {
          if (!drag.current) return;
          const dx = event.clientX - drag.current.x;
          if (!dx) return;
          onLive?.(drag.current.width + dx);
        },
        onPointerUp: (event) => {
          if (!drag.current) return;
          const width = drag.current.width + (event.clientX - drag.current.x);
          drag.current = null;
          try {
            event.currentTarget.releasePointerCapture(event.pointerId);
          } catch {
          }
          event.currentTarget.classList.remove('lw-resizer-active');
          onDone?.(width);
        }
      });
    }
    function buildTreeRows(nodes, out = [], depth = 0, numbers = null) {
      const ordinals = numbers ?? nodeNumbers(nodes);
      for (const node of nodes || []) {
        out.push({ node, depth, number: ordinals.get(node.id) ?? '' });
        buildTreeRows(node.children, out, depth + 1, ordinals);
      }
      return out;
    }
    const saveAssetToDisk = async (call, asset, onNotice) => {
      const tell = (text2, path2) => onNotice?.({ text: text2, ...path2 ? { path: path2 } : {} });
      tell('正在打开另存为…');
      const watchdog = setTimeout(() => {
        tell('另存为窗口可能被挡住：请在任务栏找一下「另存为」对话框');
      }, 3e4);
      try {
        const result = await call('assetsaveas', { path: asset.path });
        if (!result.ok) {
          tell(`另存为失败：${result.message ?? result.code}`);
          return;
        }
        if (result.data?.cancelled) {
          tell('已取消另存为');
          return;
        }
        tell(`已另存到：${result.data.path}`, result.data.path);
      } catch (error) {
        tell(`另存为失败：${error?.message ?? error}`);
      } finally {
        clearTimeout(watchdog);
      }
    };
    // Actions that never change a course document. Any other action invalidates
    // the client-side course read cache so a following open re-reads from disk.
    const COURSE_READ_ACTIONS = new Set([
      'paths', 'list', 'get', 'packs', 'pack', 'assets', 'library', 'assetread', 'assetbinary',
      'templates', 'progress', 'importedlist', 'importedget', 'importedassets', 'trash', 'versions',
      'gradebooklist', 'gradebookreport', 'gradebookconclusion', 'reporttemplates',
      'homeworkexport', 'chaoxingexport', 'export', 'templateexport', 'pdfsave', 'reveal',
      'assetsaveas', 'backup', 'backupdir', 'backupcourse',
    ]);
    function Workbench({ ctx }) {
      useStyles();
      const [prefs, setPrefs] = useState(readPreferences);
      const [settingsOpen, setSettingsOpen] = useState(false);
      const [settingsTab, setSettingsTab] = useState('theme');
      const [guideOpen, setGuideOpen] = useState(false);
      const [guideStep, setGuideStep] = useState(0);
      const [sessionId, setSessionId] = useState(null);
      const [packs, setPacks] = useState([]);
      const [courses, setCourses] = useState([]);
      const [course, setCourse] = useState(null);
      const courseRef = useRef(null);
      const coursesRef = useRef([]);
      const packRef = useRef(null);
      const courseCacheRef = useRef(new Map());
      const assetsCacheRef = useRef(new Map());
      const [openingId, setOpeningId] = useState(null);
      const openingRef = useRef(null);
      const deferredLoadFor = useRef(null);
      const templatesLoaded = useRef(false);
      const lastHomeRefreshRef = useRef(0);
      const writeQueue = useRef(Promise.resolve());
      const [pack, setPack] = useState(null);
      const [progress, setProgress] = useState(null);
      const [nodeId, setNodeId] = useState(null);
      const [artifactId, setArtifactId] = useState(null);
      const [error, setError] = useState(null);
      const [busy, setBusy] = useState(false);
      const [creating, setCreating] = useState(false);
      const [collapsed, setCollapsed] = useState(() => {
        try {
          return JSON.parse(localStorage.getItem('lw.collapsed') ?? '{}') ?? {};
        } catch {
          return {};
        }
      });
      const [query, setQuery] = useState('');
      const [activeClassId, setActiveClassId] = useState(null);
      const [focusMode, setFocusMode] = useState(false);
      const [collapsedSides] = useState(() => {
        try {
          return JSON.parse(localStorage.getItem('lw.collapsedSides.v2') ?? '{}') ?? {};
        } catch {
          return {};
        }
      });
      const [treeCollapsed, setTreeCollapsed] = useState(collapsedSides.tree !== false);
      const [dirCollapsed, setDirCollapsed] = useState(Boolean(collapsedSides.dir));
      const [layoutWidths, setLayoutWidths] = useState(() => {
        try {
          return { tree: 310, dir: 170, ...JSON.parse(localStorage.getItem('lw.widths.v2') ?? '{}') };
        } catch {
          return { tree: 310, dir: 170 };
        }
      });
      const colsRef = useRef(null);
      const [notice, setNotice] = useState(null);
      const [printDoc, setPrintDoc] = useState(null);
      const [assetsMode, setAssetsMode] = useState(false);
      const [templatesMode, setTemplatesMode] = useState(false);
      const [templates, setTemplates] = useState([]);
      const [templateFolders, setTemplateFolders] = useState([]);
      const [reportTemplates, setReportTemplates] = useState([]);
      const [reportCatalog, setReportCatalog] = useState(null);
      const [reportDesignerOpen, setReportDesignerOpen] = useState(false);
      const [reportDesignerKind, setReportDesignerKind] = useState('');
      const [homeworkMode, setHomeworkMode] = useState(false);
      const [examMode, setExamMode] = useState(false);
      const [gradesMode, setGradesMode] = useState(false);
      const [gradeBooks, setGradeBooks] = useState([]);
      const [nodeMenu, setNodeMenu] = useState(null);
      const [trashMode, setTrashMode] = useState(false);
      const [versionsMode, setVersionsMode] = useState(false);
      const [importOpen, setImportOpen] = useState(false);
      const [boardOpen, setBoardOpen] = useState(false);
      const [previewOpen, setPreviewOpen] = useState(false);
      const [mindMapOpen, setMindMapOpen] = useState(false);
      const [packHint, setPackHint] = useState('');
      const [importedInfo, setImportedInfo] = useState(null);
      const [versionsFor, setVersionsFor] = useState(null);
      const [versionList, setVersionList] = useState([]);
      const [trashItems, setTrashItems] = useState([]);
      const [assets, setAssets] = useState([]);
      const [libraryFolders, setLibraryFolders] = useState([]);
      const [libraryStartFolder, setLibraryStartFolder] = useState('');
      const [galleryQuery, setGalleryQuery] = useState('');
      const [dialog, setDialog] = useState(null);
      const [missingFileIds, setMissingFileIds] = useState([]);
      useEffect(() => {
        if (!error) return void 0;
        const timer = setTimeout(() => setError(null), 8e3);
        return () => clearTimeout(timer);
      }, [error]);
      useEffect(() => {
        const pick = (snapshot) => {
          const id = snapshot?.key ?? snapshot?.id ?? snapshot?.sessionId;
          return typeof id === 'string' && id.length > 0 ? id : null;
        };
        const read = () => {
          const source2 = ctx?.uiSession?.adapter?.current;
          if (!source2) {
            setSessionId(null);
            return;
          }
          setSessionId(pick(typeof source2.getSnapshot === 'function' ? source2.getSnapshot() : source2.value));
        };
        read();
        const timer = setTimeout(read, 700);
        const unsubscribe = ctx?.uiSession?.adapter?.current?.subscribe?.(read);
        return () => {
          clearTimeout(timer);
          if (typeof unsubscribe === 'function') unsubscribe();
        };
      }, [ctx]);
      useEffect(() => {
        coursesRef.current = courses;
      }, [courses]);
      useEffect(() => {
        packRef.current = pack;
      }, [pack]);
      const rememberCourseRead = useCallback((data) => {
        const course = data?.course;
        if (!course?.id || !course?.revision) return;
        const cache = courseCacheRef.current;
        cache.set(course.id, { revision: course.revision, data });
        while (cache.size > 4) cache.delete(cache.keys().next().value);
      }, []);
      const seedCourseCache = useCallback((course, totalHours) => {
        if (!course?.id || !course?.revision) return;
        const cache = courseCacheRef.current;
        const previous = cache.get(course.id)?.data;
        cache.set(course.id, {
          revision: course.revision,
          data: {
            course,
            pack: packRef.current ?? previous?.pack ?? null,
            totalHours: totalHours ?? previous?.totalHours ?? 0,
            missingFileIds: previous?.missingFileIds ?? [],
          },
        });
        while (cache.size > 4) cache.delete(cache.keys().next().value);
      }, []);
      const applyCourseEnvelope = useCallback((data) => {
        const next = data.course;
        setImportedInfo(null);
        courseRef.current = next;
        packRef.current = data.pack ?? null;
        setCourse(next);
        setPack(data.pack ?? null);
        setActiveClassId((current) => current && (next.teachingClasses ?? []).some((item) => item.id === current) ? current : null);
        setNodeId((current) => current && findNode(next.nodes ?? [], current) ? current : null);
        setArtifactId((current) => current && (next.artifacts ?? []).some((item) => item.id === current) ? current : null);
        setMissingFileIds(data.missingFileIds ?? []);
        // getCourse 已带回 totalHours，无需再发 progress / list 命令。
        setProgress({ totalHours: data.totalHours ?? 0 });
      }, []);
      const call = useCallback(
        async (action, payload) => {
          let commands = null;
          try {
            commands = ctx?.remote?.commands ?? null;
          } catch {
            commands = null;
          }
          if (!commands || typeof commands.execute !== 'function' || !sessionId) {
            return { ok: false, code: 'no-transport', message: '暂时拿不到与后台的连接（会话标识或命令通道缺失）。' };
          }
          try {
            const execution = await commands.execute(sessionId, `/lesson ${action} ${JSON.stringify(payload ?? {})}`, []);
            const enveloped = execution?.value ?? execution;
            const result = enveloped?.result ?? enveloped;
            let parsed;
            if (result && typeof result.text === 'string') {
              try {
                parsed = JSON.parse(result.text);
              } catch {
                parsed = { ok: result.kind !== 'error', data: result.text, message: result.text };
              }
            } else if (result && typeof result === 'object' && 'ok' in result) {
              parsed = result;
            } else {
              parsed = {
                ok: false,
                code: 'bad-result',
                message: `后台返回了无法识别的结果：${String(JSON.stringify(execution)).slice(0, 300)}`
              };
            }
            // 宿主会把整条命令结果文本记入会话日志，重复 get 大课程会让日志越积越大、
            // 后续切课越来越慢。读结果进缓存、写操作使缓存失效，避免无谓的重复 get。
            if (action === 'get' && parsed.ok) rememberCourseRead(parsed.data);
            else if (action === 'library' && parsed.ok) assetsCacheRef.current.set(payload?.courseId ?? '', parsed.data);
            else if (!COURSE_READ_ACTIONS.has(action)) {
              const courseId = payload?.courseId;
              if (courseId) {
                courseCacheRef.current.delete(courseId);
                assetsCacheRef.current.delete(courseId);
              } else {
                courseCacheRef.current.clear();
                assetsCacheRef.current.clear();
              }
            }
            return parsed;
          } catch (failure) {
            return { ok: false, code: 'transport-failed', message: `调用后台失败：${failure?.message ?? String(failure)}` };
          }
        },
        [ctx, sessionId, rememberCourseRead]
      );
      const openCourse = useCallback(
        async (courseId, { force = false } = {}) => {
          if (!courseId || openingRef.current === courseId) return;
          const known = coursesRef.current.find((item) => item.id === courseId);
          const cached = force ? null : courseCacheRef.current.get(courseId);
          // 列表修订号一致时直接同步切换，零命令等待；修订号由后台刷新维护，
          // 不会因为逐次点击而发 list/get 命令阻塞界面。
          if (cached && known && known.revision === cached.revision) {
            applyCourseEnvelope(cached.data);
            return;
          }
          // 先给可见反馈并阻止同一门课的重复点击堆积命令；只等待 get 就把视图切进课程。
          openingRef.current = courseId;
          setOpeningId(courseId);
          try {
            const result = await call('get', { courseId });
            if (!result.ok) {
              setError(result.message ?? '读取课程失败');
              return;
            }
            const course = result.data.course;
            if (course?.revision) {
              const nextList = coursesRef.current.map((item) =>
                item.id === course.id ? { ...item, revision: course.revision } : item
              );
              coursesRef.current = nextList;
              setCourses(nextList);
            }
            applyCourseEnvelope(result.data);
          } finally {
            if (openingRef.current === courseId) openingRef.current = null;
            setOpeningId((current) => current === courseId ? null : current);
          }
        },
        [applyCourseEnvelope, call]
      );
      const openPackage = useCallback(
        async (item) => {
          const result = await call('importedget', { importedId: item.id });
          if (!result.ok) {
            setError(result.message ?? '打不开这个课程包');
            return;
          }
          const next = result.data.course;
          courseRef.current = next;
          setCourse(next);
          setImportedInfo({
            teacher: next.fields?.teacher || item.teacher || '',
            term: next.fields?.term || item.term || '',
            name: next.fields?.name || item.name || '',
            id: item.id,
            source: item.importedFrom ?? ''
          });
          setNodeId(null);
          setArtifactId(null);
          const pack2 = next.packId ? await call('pack', { packId: next.packId }) : null;
          setPack(pack2?.ok ? pack2.data : null);
          setProgress(null);
        },
        [call]
      );
      const bootstrap = useCallback(async () => {
        setBusy(true);
        setError(null);
        const [packList2, courseList] = await Promise.all([call('packs', {}), call('list', {})]);
        const packsData = Array.isArray(packList2?.data) ? packList2.data : [];
        setPacks(packsData);
        const list = Array.isArray(courseList?.data) ? courseList.data : [];
        setCourses(list);
        if (!courseList?.ok) setError(courseList?.message ?? '读取课程列表失败');
        setBusy(false);
      }, [call]);
      useEffect(() => {
        if (sessionId) void bootstrap();
      }, [sessionId]);
      const adoptPackage = useCallback(
        async (item) => {
          const result = await call('importedadopt', { importedId: item.id });
          if (!result.ok) {
            setError(result.message ?? '采用失败');
            return;
          }
          setNotice({
            text: result.data.alreadyAdopted ? `这门课这个学期已经采用过了，已为你打开原来的「${result.data.name}」，没有重复新建。` : `已采用为我的课：${result.data.name}（来源：${result.data.origin?.teacher || '未署名'}）`
          });
          setImportedInfo(null);
          await bootstrap();
          await openCourse(result.data.courseId);
        },
        [call, bootstrap, openCourse]
      );
      const mutateRaw = useCallback(
        (action, payload) => {
          const run3 = async () => {
            const current = courseRef.current;
            if (!current) return null;
            setError(null);
            setBusy(true);
            try {
              const result = await call(action, {
                courseId: current.id,
                baseRevision: current.revision,
                ...payload
              });
              if (!result.ok) {
                if (result.code === 'revision-conflict') {
                  setError('这份内容刚在别处被改动过，已重新载入最新版本。');
                  await openCourse(current.id, { force: true });
                } else {
                  setError(result.message ?? '操作没有成功');
                }
                return null;
              }
              const updated = result.data ?? current;
              courseRef.current = updated;
              // 写操作已经返回最新课程文档，播种缓存并同步列表修订号，
              // 让紧随其后的 openCourse 直接命中缓存，不再发一次整课 get。
              const hours = packRef.current
                ? courseHours(packRef.current, updated)
                : coursesRef.current.find((item) => item.id === updated.id)?.hours;
              seedCourseCache(updated, hours);
              const nextList = coursesRef.current.map((item) =>
                item.id === updated.id ? { ...item, revision: updated.revision, name: updated.fields?.name ?? item.name } : item
              );
              coursesRef.current = nextList;
              setCourses(nextList);
              await openCourse(current.id);
              return result.data;
            } finally {
              setBusy(false);
            }
          };
          const queued = writeQueue.current.then(run3, run3);
          writeQueue.current = queued.catch(() => null);
          return queued;
        },
        [call, openCourse, seedCourseCache]
      );
      const mutate = useCallback(
        async (action, payload) => {
          if (!importedInfo) return mutateRaw(action, payload);
          setNotice({ text: '这是同事分享的参考包，不会改动原包；点右上角「采用为我的课」后即可编辑。' });
          return null;
        },
        [importedInfo, mutateRaw]
      );
      const loadMedia = useCallback(
        async (filePath) => {
          let files = null;
          try {
            files = ctx?.remote?.workspaceFiles ?? null;
          } catch {
            files = null;
          }
          if (!files?.readBytes || !sessionId || !filePath) return null;
          try {
            const response = await files.readBytes(sessionId, filePath, {});
            const payload = response?.value ?? response;
            const raw = payload?.data ?? payload?.bytes ?? payload?.content;
            if (!raw) return null;
            let bytes = null;
            if (raw instanceof Uint8Array) bytes = raw;
            else if (raw instanceof ArrayBuffer) bytes = new Uint8Array(raw);
            else if (Array.isArray(raw)) bytes = new Uint8Array(raw);
            else if (raw?.type === 'Buffer' && Array.isArray(raw.data)) bytes = new Uint8Array(raw.data);
            else if (typeof raw === 'string') {
              const binary = atob(raw);
              bytes = new Uint8Array(binary.length);
              for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index);
            }
            if (!bytes) return null;
            return URL.createObjectURL(new Blob([bytes], { type: payload?.mediaType ?? mimeOf(filePath) }));
          } catch {
            return null;
          }
        },
        [ctx, sessionId]
      );
      const addMedia = useCallback(
        (target) => {
          setDialog({
            title: '插入媒体',
            hint: '填本机文件的完整路径；图片会直接显示，音频和视频带播放器。',
            fields: [
              { key: 'path', label: '文件路径', placeholder: "G:\\教学课件库\\…\\图.png" },
              { key: 'caption', label: '说明（可选）' }
            ],
            confirm: '插入',
            onSubmit: (values) => {
              const path2 = (values.path ?? '').trim();
              if (!path2) return;
              const media = [...target.media ?? [], { kind: mediaKind(path2), path: path2, caption: (values.caption ?? '').trim() }];
              void mutate('node', { op: 'update', nodeId: target.id, patch: { media } });
            }
          });
        },
        [mutate]
      );
      const uploadMedia = useCallback(
        (target) => {
          const input = document.createElement('input');
          input.type = 'file';
          input.accept = 'image/*,video/*,audio/*';
          input.onchange = async () => {
            const file = input.files && input.files[0];
            if (!file) return;
            setBusy(true);
            try {
              const base64 = await fileToBase64(file);
              const result = await call('mediaimport', { courseId: course?.id, fileName: file.name, base64 });
              if (!result.ok) {
                setError(result.message ?? '上传失败');
                return;
              }
              const media = [
                ...target.media ?? [],
                { kind: mediaKind(file.name), path: result.data.path, caption: '' }
              ];
              await mutate('node', { op: 'update', nodeId: target.id, patch: { media } });
            } catch (failure) {
              setError(`上传失败：${failure?.message ?? failure}`);
            } finally {
              setBusy(false);
            }
          };
          input.click();
        },
        [call, course, mutate]
      );
      const convertImport = useCallback(
        async (file) => {
          const name = file?.name ?? '';
          const ext = name.slice(name.lastIndexOf('.') + 1).toLowerCase();
          const clean = (html) => sanitizeRichHtml(html);
          try {
            if (ext === 'md' || ext === 'markdown') return clean(marked.parse(await file.text()));
            if (ext === 'txt') return textToHtml2(await file.text());
            if (ext === 'html' || ext === 'htm') return clean(await file.text());
            if (ext === 'docx' || ext === 'pptx') {
              const base64 = await fileToBase64(file);
              const result = await call('docimport', { fileName: name, base64 });
              if (!result.ok) {
                setError(result.message ?? '文档转换失败');
                return null;
              }
              return clean(result.data.html);
            }
            setError(`暂不支持 .${ext}：支持 md / txt / html / docx / pptx`);
            return null;
          } catch (failure) {
            setError(`导入失败：${failure?.message ?? failure}`);
            return null;
          }
        },
        [call]
      );
      const uploadFile = useCallback(
        async (file) => {
          try {
            const base64 = await fileToBase64(file);
            const result = await call('mediaimport', { courseId: course?.id, fileName: file.name, base64 });
            if (!result.ok) {
              setError(result.message ?? '上传失败');
              return null;
            }
            return result.data.path;
          } catch (failure) {
            setError(`上传失败：${failure?.message ?? failure}`);
            return null;
          }
        },
        [call, course]
      );
      const removeMedia = useCallback(
        (target, index) => {
          const media = (target.media ?? []).filter((_, position) => position !== index);
          void mutate('node', { op: 'update', nodeId: target.id, patch: { media } });
        },
        [mutate]
      );
      const openCreate = useCallback(async () => {
        setError(null);
        const loaded = Array.isArray(packs) ? packs : [];
        if (loaded.length > 0) {
          setCreating(true);
          return;
        }
        const result = await call('packs', {});
        if (result.ok && Array.isArray(result.data) && result.data.length > 0) {
          setPacks(result.data);
          setCreating(true);
          return;
        }
        setError(`读取规范包失败：${result.message ?? result.code ?? '未知原因'}`);
      }, [call, packs]);
      const loadAssets = useCallback(async (force = false) => {
        if (!course) return;
        const cached = force ? null : assetsCacheRef.current.get(course.id);
        if (cached) {
          setAssets(Array.isArray(cached.files) ? cached.files : []);
          setLibraryFolders(Array.isArray(cached.folders) ? cached.folders : []);
          return;
        }
        const result = await call('library', { courseId: course.id });
        if (result.ok) {
          assetsCacheRef.current.set(course.id, result.data);
          setAssets(Array.isArray(result.data?.files) ? result.data.files : []);
          setLibraryFolders(Array.isArray(result.data?.folders) ? result.data.folders : []);
        }
      }, [call, course]);
      const refreshCourses = useCallback(async () => {
        const result = await call('list', {});
        if (result.ok && Array.isArray(result.data)) {
          coursesRef.current = result.data;
          setCourses(result.data);
        }
      }, [call]);
      const promptText = useCallback((title, hint, initial, onSubmit) => {
        setDialog({
          title,
          hint,
          fields: [{ key: 'value', label: '名称', value: initial ?? '' }],
          confirm: '确定',
          onSubmit: (values) => {
            const value = String(values.value ?? '').trim();
            if (value) onSubmit(value);
          }
        });
      }, []);
      const confirmText = useCallback((title, hint, label, onSubmit) => {
        setDialog({ title, hint, fields: [], confirm: label, danger: true, onSubmit: () => onSubmit() });
      }, []);
      const libraryAction = useCallback(
        async (action, payload) => {
          const result = await call(action, payload);
          if (!result.ok) setNotice({ text: `操作失败：${result.message ?? result.code}` });
          await loadAssets();
          await refreshCourses();
        },
        [call, loadAssets, refreshCourses]
      );
      const onFolderAdd = useCallback(
        (name) => libraryAction('libraryfolderadd', { courseId: course?.id, name }),
        [libraryAction, course]
      );
      const onFolderRename = useCallback(
        (folderId, name) => libraryAction('libraryfolderrename', { courseId: course?.id, folderId, name }),
        [libraryAction, course]
      );
      const onFolderIcon = useCallback(
        (folderId, icon) => libraryAction('libraryfoldericon', { courseId: course?.id, folderId, icon }),
        [libraryAction, course]
      );
      const onFolderDelete = useCallback(
        (folderId) => libraryAction('libraryfolderdelete', { courseId: course?.id, folderId }),
        [libraryAction, course]
      );
      const onFolderMove = useCallback(
        (folderId, direction) => libraryAction('libraryfoldermove', { courseId: course?.id, folderId, direction }),
        [libraryAction, course]
      );
      const onRenameAsset = useCallback((asset, name) => libraryAction('libraryrename', { path: asset.path, name }), [libraryAction]);
      const onMoveAssets = useCallback((paths, folderId) => libraryAction('librarymove', { paths, folderId }), [libraryAction]);
      const onCopyAssets = useCallback((paths, folderId) => libraryAction('librarycopy', { paths, folderId }), [libraryAction]);
      const splitUploadNames = (list, files) => {
        const lower = (name) => String(name ?? '').trim().toLowerCase();
        const label = (asset) => asset.label || String(asset.name ?? '').replace(/^[a-z0-9]+-/, '');
        const seen = new Set((Array.isArray(list) ? list : []).map((item) => lower(label(item))));
        const accepted = [];
        const blocked = [];
        for (const file of files) {
          const key = lower(file.name);
          if (seen.has(key)) blocked.push(file.name);
          else {
            seen.add(key);
            accepted.push(file);
          }
        }
        return { accepted, blocked };
      };
      const uploadAssets = useCallback((folderId = '') => {
        const input = document.createElement('input');
        input.type = 'file';
        input.multiple = true;
        input.onchange = async () => {
          const files = Array.from(input.files ?? []);
          if (files.length === 0) return;
          const { accepted, blocked } = splitUploadNames(assets, files);
          if (blocked.length > 0) {
            setError(`同名文件已存在，不允许上传：${blocked.join('、')}。请改名后上传，或先在资料库里删除旧的。`);
          }
          if (accepted.length === 0) return;
          setBusy(true);
          try {
            for (const file of accepted) {
              const base64 = await fileToBase64(file);
              const result = await call('mediaimport', { courseId: course?.id, fileName: file.name, base64, folderId });
              if (!result.ok) setError(result.message ?? `上传失败：${file.name}`);
            }
            await loadAssets();
            await refreshCourses();
          } catch (failure) {
            setError(`上传失败：${failure?.message ?? failure}`);
          } finally {
            setBusy(false);
          }
        };
        input.click();
      }, [call, course, assets, loadAssets, refreshCourses]);
      const loadTemplates = useCallback(async () => {
        const result = await call('templates');
        if (result.ok) {
          templatesLoaded.current = true;
          setTemplates(Array.isArray(result.data?.files) ? result.data.files : []);
          setTemplateFolders(Array.isArray(result.data?.folders) ? result.data.folders : []);
        }
      }, [call]);
      const loadReportTemplates = useCallback(async () => {
        const result = await call('reporttemplates');
        if (result?.ok) {
          setReportTemplates(Array.isArray(result.data?.templates) ? result.data.templates : []);
          setReportCatalog(result.data?.catalog ?? null);
        }
      }, [call]);
      const loadGradeBooks = useCallback(async (courseId) => {
        if (!courseId) return void setGradeBooks([]);
        const result = await call('gradebooklist', { courseId });
        setGradeBooks(result.ok && Array.isArray(result.data) ? result.data : []);
      }, [call]);
      const templateAction = useCallback(
        async (action, payload) => {
          const result = await call(action, payload);
          if (!result.ok) setNotice({ text: `操作失败：${result.message ?? result.code}` });
          await loadTemplates();
        },
        [call, loadTemplates]
      );
      const uploadTemplates = useCallback((folderId = '') => {
        const input = document.createElement('input');
        input.type = 'file';
        input.multiple = true;
        input.accept = '.doc,.docx,.pdf,.ppt,.pptx,.xls,.xlsx,.txt';
        input.onchange = async () => {
          const files = Array.from(input.files ?? []);
          if (files.length === 0) return;
          const { accepted, blocked } = splitUploadNames(templates, files);
          if (blocked.length > 0) {
            setNotice({ text: `同名模板已存在，不允许上传：${blocked.join('、')}。请改名后上传，或先在模板库里删除旧的。` });
          }
          if (accepted.length === 0) return;
          setBusy(true);
          try {
            for (const file of accepted) {
              const base64 = await fileToBase64(file);
              const result = await call('templateimport', { fileName: file.name, base64, folderId });
              if (!result.ok) setNotice({ text: result.message ?? `上传失败：${file.name}` });
            }
            await loadTemplates();
          } catch (failure) {
            setNotice({ text: `上传失败：${failure?.message ?? failure}` });
          } finally {
            setBusy(false);
          }
        };
        input.click();
      }, [call, templates, loadTemplates]);
      const uploadDocFile = useCallback(
        (definition) => {
          if (importedInfo) {
            setNotice({ text: '这是同事分享的参考包，不会改动原包；点右上角「采用为我的课」后即可编辑。' });
            return;
          }
          const input = document.createElement('input');
          input.type = 'file';
          input.onchange = async () => {
            const file = input.files?.[0];
            if (!file) return;
            setBusy(true);
            try {
              const base64 = await fileToBase64(file);
              const result = await call('mediaimport', { courseId: course?.id, fileName: file.name, base64 });
              if (!result.ok) {
                setError(result.message ?? `上传失败：${file.name}`);
                return;
              }
              const linked = await mutate('artifactfile', { kind: definition.key, path: result.data.path });
              if (linked) setNotice({ text: `已关联「${file.name}」` });
              await loadAssets();
            } catch (failure) {
              setError(`上传失败：${failure?.message ?? failure}`);
            } finally {
              setBusy(false);
            }
          };
          input.click();
        },
        [call, course, mutate, loadAssets, importedInfo]
      );
      const deleteAsset = useCallback(
        async (asset) => {
          const result = await call('assetdelete', { path: asset.path });
          if (!result.ok) {
            setError(result.message ?? '删除失败');
            return;
          }
          if (course?.id) await openCourse(course.id);
          await loadAssets();
        },
        [call, course, loadAssets, openCourse]
      );
      const saveOutlineDraft = useCallback(
        async (text2) => {
          if (!course) return;
          const result = await call('outlinedraft', { courseId: course.id, text: text2, source: 'manual', baseRevision: course.revision });
          if (!result.ok) {
            setError(result.message ?? '保存草稿失败');
            return;
          }
          await openCourse(course.id);
          setNotice({ text: text2?.trim() ? '目录已存为草稿，确认后再生成骨架' : '目录草稿已丢弃' });
        },
        [call, course, openCourse]
      );
      const openDraft = () => {
        if (!course?.outlineDraft) return;
        setDialog({
          title: '目录草稿（待确认）',
          hint: `来自${course.outlineDraft.source === 'photo' ? '拍照识别' : '手动录入'} · ${relativeTime(course.outlineDraft.savedAt)}。改完再生成骨架。`,
          columns: 1,
          fields: [
            { key: 'text', label: '目录文字（可编辑）', multiline: true, rows: 14, value: course.outlineDraft.text }
          ],
          confirm: '生成骨架',
          extras: [
            { label: '存为草稿', onClick: (values) => void saveOutlineDraft(values.text) },
            { label: '丢弃草稿', danger: true, onClick: () => void saveOutlineDraft('') }
          ],
          onSubmit: (values) => void (async () => {
            const result = await call('outlineimport', {
              courseId: course.id,
              text: values.text,
              clearDraft: true,
              replace: false,
              baseRevision: course.revision
            });
            if (!result.ok) {
              setError(result.message ?? '生成骨架失败');
              return;
            }
            await openCourse(course.id);
            setNotice({ text: '已按目录草稿生成骨架' });
          })()
        });
      };
      const importFromDraft = useCallback(async () => {
        if (!course) return;
        const result = await call('outlineimport', {
          courseId: course.id,
          fromDraft: true,
          replace: false,
          baseRevision: course.revision
        });
        if (!result.ok) {
          setError(result.message ?? '生成骨架失败');
          return;
        }
        await openCourse(course.id);
        setNotice({ text: '已按目录草稿生成骨架' });
      }, [call, course, openCourse]);
      const openOutlineImport = () => {
        if (!course) return;
        setDialog({
          title: '导入目录',
          hint: '把教材目录粘进来（一行一条）。「第1章」「1.1」「一、」这类编号都能识别；也可以把目录拍成照片发到对话里，我直接生成。',
          columns: 1,
          fields: [
            {
              key: 'text',
              label: '目录文字（可直接改）',
              multiline: true,
              rows: 12,
              value: course.outlineDraft?.text ?? '',
              placeholder: "第1章 C语言概述\n1.1 学习目标\n1.2 C语言简介\n第2章 数据类型"
            },
            {
              key: 'replace',
              label: '与现有骨架的关系',
              value: 'append',
              choices: [
                { value: 'append', label: '追加到现有节点后面' },
                { value: 'replace', label: '清空并覆盖现有骨架' }
              ]
            }
          ],
          confirm: '生成骨架',
          extras: [
            {
              label: '先存为草稿',
              onClick: (values) => void saveOutlineDraft(values.text)
            }
          ],
          onSubmit: (values) => {
            if (!String(values.text ?? '').trim()) {
              setError('请先粘贴目录文字');
              return;
            }
            void (async () => {
              const result = await call('outlineimport', {
                courseId: course.id,
                text: values.text,
                replace: values.replace === 'replace',
                baseRevision: course.revision
              });
              if (!result.ok) {
                setError(result.message ?? '生成骨架失败');
                return;
              }
              await openCourse(course.id);
              setNotice({ text: '目录已导入，左侧骨架已更新' });
            })();
          }
        });
      };
      const togglePin = useCallback(
        async (entry) => {
          const result = await call('update', {
            courseId: entry.id,
            patch: { pinned: !entry.pinned },
            baseRevision: entry.revision
          });
          if (!result.ok) {
            setError(result.message ?? '置顶失败');
            return;
          }
          await refreshCourses();
        },
        [call, refreshCourses]
      );
      const openEdit = useCallback(
        (entry) => {
          setDialog({
            title: '编辑课程',
            hint: '课程名称改动后，封面颜色会跟着变。',
            columns: 2,
            coverPreview: true,
            fields: [
              { key: 'name', label: '课程名称', value: entry.name ?? '', wide: true },
              { key: 'teacher', label: '课程教师', value: entry.teacher ?? '' },
              { key: 'school', label: '所属单位', value: entry.school ?? '' },
              { key: 'department', label: '所属院系', value: entry.department ?? '' },
              { key: 'level', label: '面向层次', value: entry.level ?? '', options: ['', ...LEVEL_OPTIONS] },
              { key: 'term', label: '选择学期', value: entry.term ?? '', options: semesterOptions() },
              { key: 'credits', label: '学分', value: entry.credits ?? '' }
            ],
            confirm: '保存',
            onSubmit: (values) => {
              void (async () => {
                const result = await call('update', {
                  courseId: entry.id,
                  patch: { fields: values },
                  baseRevision: entry.revision
                });
                if (!result.ok) {
                  setError(result.message ?? '保存失败');
                  return;
                }
                await refreshCourses();
              })();
            }
          });
        },
        [call, refreshCourses]
      );
      const deleteCourseEntry = useCallback(
        (entry) => {
          setDialog({
            title: '删除课程',
            hint: `「${entry.name}」会移入回收站，保留 30 天，期间可以恢复；到期自动彻底删除。`,
            fields: [],
            confirm: '移入回收站',
            danger: true,
            onSubmit: () => {
              void (async () => {
                const result = await call('delete', { courseId: entry.id });
                if (!result.ok) {
                  setError(result.message ?? '删除失败');
                  return;
                }
                if (course?.id === entry.id) {
                  courseRef.current = null;
                  setCourse(null);
                  setPack(null);
                  setProgress(null);
                }
                await refreshCourses();
                setNotice({ text: `「${entry.name}」已移入回收站，30 天内可恢复` });
              })();
            }
          });
        },
        [call, course, refreshCourses]
      );
      const loadVersions = useCallback(async (target) => {
        const result = await call('versions', { courseId: target.id });
        setVersionList(result.ok ? result.data.versions : []);
      }, [call]);
      const openVersions = useCallback(
        async (entry) => {
          setVersionsFor(entry);
          setVersionsMode(true);
          await loadVersions(entry);
        },
        [call, loadVersions]
      );
      const closeVersions = useCallback(() => {
        setVersionsMode(false);
        setVersionsFor(null);
      }, []);
      const saveVersionNow = useCallback(async () => {
        if (!versionsFor) return;
        setBusy(true);
        try {
          const result = await call('versionsave', { courseId: versionsFor.id, label: '手动保存' });
          if (!result.ok) {
            setError(result.message ?? '存版本失败');
            return;
          }
          await loadVersions(versionsFor);
          setNotice({ text: '已存一个版本' });
        } finally {
          setBusy(false);
        }
      }, [call, versionsFor, loadVersions]);
      const restoreVersion = useCallback(
        async (item) => {
          if (!versionsFor) return;
          setBusy(true);
          try {
            const fresh = await call('get', { courseId: versionsFor.id });
            const revision = fresh.ok ? fresh.data.course.revision : void 0;
            const result = await call('versionrestore', {
              courseId: versionsFor.id,
              versionId: item.id,
              baseRevision: revision
            });
            if (!result.ok) {
              setError(result.message ?? '恢复失败');
              return;
            }
            await loadVersions(versionsFor);
            await refreshCourses();
            setNotice({ text: '已恢复到该版本；恢复前的状态也留了一份快照' });
          } finally {
            setBusy(false);
          }
        },
        [call, versionsFor, loadVersions, refreshCourses]
      );
      const deleteVersionItem = useCallback(
        async (item) => {
          if (!versionsFor) return;
          setBusy(true);
          try {
            await call('versiondelete', { courseId: versionsFor.id, versionId: item.id });
            await loadVersions(versionsFor);
          } finally {
            setBusy(false);
          }
        },
        [call, versionsFor, loadVersions]
      );
      const backupOneCourse = useCallback(
        (entry, studentEdition = false) => {
          setDialog({
            title: studentEdition ? '导出学生版课程包' : '导出教师版课程包',
            hint: studentEdition ? `「${entry.name}」会导出成加密的学生版 .dshbak 课程包：保留教材结构、正文、附件与练习题，但会彻底剥离题库的答案、解析、评分点与知识点，也不含班级进度、作业布置与考试安排。学生导入后只能看教材、做练习，无法查看教师版答案；恢复或导入时需输入同一密码。` : `「${entry.name}」会导出成加密的 .dshbak 课程包（含教材结构、正文、附件与变更日志；不含班级进度、作业布置与考试安排），恢复或导入时需输入同一密码。`,
            fields: [
              { key: 'password', label: '加密密码', type: 'password', placeholder: '必须设置密码（建议至少 8 位，混合字母与数字）' },
              { key: 'passwordConfirm', label: '确认加密密码', type: 'password', placeholder: '再次输入同一密码' }
            ],
            confirm: '导出并加密',
            onSubmit: (values) => {
              const password = String(values.password ?? '');
              if (!password.trim()) {
                setError('课程包必须设置加密密码');
                return;
              }
              if (password !== String(values.passwordConfirm ?? '')) {
                setError('两次输入的加密密码不一致，请重新输入');
                return;
              }
              const strength = passwordStrength(password);
              if (strength.score < 2) {
                setNotice({ text: `课程包密码强度为「${strength.label}」：${strength.hint}` });
              }
              void (async () => {
                setBusy(true);
                try {
                  const result = await call('backupcourse', { courseId: entry.id, password, withBytes: true, studentEdition });
                  if (!result.ok) {
                    setError(result.message ?? '打包这门课失败');
                    return;
                  }
                  const d = result.data;
                  const ch2 = d.changes ?? { added: 0, updated: 0, removed: 0 };
                  if (d.base64 && d.fileName) {
                    const binary = atob(d.base64);
                    const buffer = new Uint8Array(binary.length);
                    for (let index = 0; index < binary.length; index += 1) buffer[index] = binary.charCodeAt(index);
                    const url = URL.createObjectURL(new Blob([buffer], { type: 'application/octet-stream' }));
                    const link = document.createElement('a');
                    link.href = url;
                    link.download = d.fileName;
                    document.body.appendChild(link);
                    link.click();
                    link.remove();
                    setTimeout(() => URL.revokeObjectURL(url), 4e3);
                  }
                  setNotice({
                    text: `已导出加密${studentEdition ? '学生版' : ''}课程包「${entry.name}」· v${d.version} · 新增 ${ch2.added} · 修改 ${ch2.updated} · 删除 ${ch2.removed} · ${Math.round(d.bytes / 1024)} KB · ${d.path}（已加密，恢复/导入时需密码）`,
                    path: d.path
                  });
                } finally {
                  setBusy(false);
                }
              })();
            }
          });
        },
        [call]
      );
      const doHomeworkExport = (assignment, mode, format = 'docx', record = null, targetDir = '', withBytes = false, pick = false, examId = '') => {
        setNotice({ text: '正在生成文档…' });
        const watchdog = setTimeout(() => {
          setNotice({ text: '导出窗口可能被挡住：请在任务栏找一下「导出到」对话框' });
        }, 3e4);
        void (async () => {
          try {
            const result = await call('homeworkexport', {
              courseId: course.id,
              libraryId: assignment.id,
              homeworkId: record?.id ?? void 0,
              examId: String(examId || '').trim() || void 0,
              mode,
              format,
              targetDir: String(targetDir || '').trim() || void 0,
              withBytes,
              pick
            });
            if (!result.ok) {
              const reason = result.message?.trim() || (result.code ? `导出失败（${result.code}）` : '导出失败');
              setError(reason);
              setNotice({ text: `导出失败：${reason}` });
              return;
            }
            const label = format === 'docx' ? 'Word' : format === 'md' ? 'Markdown' : 'HTML';
            if (result.data?.base64 && result.data?.fileName) {
              const binary = atob(result.data.base64);
              const buffer = new Uint8Array(binary.length);
              for (let index = 0; index < binary.length; index += 1) buffer[index] = binary.charCodeAt(index);
              const url = URL.createObjectURL(new Blob([buffer], { type: 'application/octet-stream' }));
              const link = document.createElement('a');
              link.href = url;
              link.download = result.data.fileName;
              document.body.appendChild(link);
              link.click();
              link.remove();
              setTimeout(() => URL.revokeObjectURL(url), 4e3);
              setNotice({
                text: `已生成${mode === 'teacher' ? '教师版' : '学生版'}（${label}）${result.data.fileName}`
              });
              return;
            }
            setNotice({
              text: `已导出${mode === 'teacher' ? '教师版' : '学生版'}（${label}）：${result.data.path}`,
              path: result.data.path
            });
            void call('reveal', { path: result.data.path, mode: 'folder' });
          } catch (error2) {
            setNotice({ text: `导出失败：${error2?.message ?? error2}` });
          } finally {
            clearTimeout(watchdog);
          }
        })();
      };
      const summarizeChaoxingWarnings = (warnings) => {
        if (!Array.isArray(warnings) || warnings.length === 0) return { tail: '', detail: '' };
        const counts = new Map();
        const parts = [];
        for (const warning of warnings) {
          const msg = String(warning).replace(/^「[^」]+」/, '').replace(/^第\s*\d+\s*题/, '').trim();
          const label =
            msg.includes('没有下划线作答处') ? '题已补填空下划线' :
            msg.includes('缺少正确答案') ? '题缺答案' :
            msg.includes('缺少参考答案') ? '题缺参考答案' :
            msg.includes('缺少填空答案') ? '题缺填空答案' :
            msg.includes('空白选项') ? '处空选项已跳过' :
            msg.includes('重复选项') ? '题有重复选项' :
            msg.includes('复合题但没有子题') ? '题复合题无子题' :
            null;
          if (label) counts.set(label, (counts.get(label) ?? 0) + 1);
          else if (msg.includes('超过超星单次导入上限')) parts.push('超过 1000 题上限，请分批导入');
          else parts.push(msg);
        }
        for (const [label, amount] of counts) parts.push(`${amount} ${label}`);
        const shown = parts.slice(0, 2);
        if (parts.length > 2) shown.push(`另有 ${parts.length - 2} 项`);
        return {
          tail: shown.length ? ` · 提醒：${shown.join('、')}` : '',
          detail: warnings.join('\n')
        };
      };
      const doChaoxingExport = (assignment, options = {}) => {
        const { scope = 'assignment', format = 'docx' } = options;
        const isCurrent = scope === 'current' || scope === 'assignment';
        if (isCurrent && !assignment?.id) {
          setError('请先选择一份作业或试卷');
          return;
        }
        setNotice({ text: '正在生成超星学习通导入文件…' });
        void (async () => {
          try {
            const result = await call('chaoxingexport', {
              courseId: course.id,
              libraryId: isCurrent ? assignment.id : void 0,
              scope: isCurrent ? 'assignment' : scope,
              format,
              withBytes: format !== 'text'
            });
            if (!result.ok) {
              const reason = result.message?.trim() || (result.code ? `导出失败（${result.code}）` : '导出失败');
              setError(reason);
              setNotice({ text: `超星导入导出失败：${reason}` });
              return;
            }
            const d = result.data ?? {};
            const count = d.count ?? 0;
            const { tail, detail } = summarizeChaoxingWarnings(d.warnings);
            const withNotice = (text) => (detail ? { text, detail } : { text });
            if (format === 'text') {
              let copied = false;
              try {
                if (navigator.clipboard?.writeText) {
                  await navigator.clipboard.writeText(d.text ?? '');
                  copied = true;
                }
              } catch {
                copied = false;
              }
              if (!copied) {
                const area = document.createElement('textarea');
                area.value = d.text ?? '';
                area.style.position = 'fixed';
                area.style.opacity = '0';
                document.body.appendChild(area);
                area.select();
                copied = Boolean(document.execCommand?.('copy'));
                area.remove();
              }
              setNotice(withNotice(
                copied
                  ? `已复制 ${count} 题的超星导入文本，去超星「智能导入」粘贴即可${tail}`
                  : `无法自动复制，请改用「导出 TXT」后粘贴${tail}`
              ));
              return;
            }
            if (d.base64 && d.fileName) {
              const binary = atob(d.base64);
              const buffer = new Uint8Array(binary.length);
              for (let index = 0; index < binary.length; index += 1) buffer[index] = binary.charCodeAt(index);
              const url = URL.createObjectURL(new Blob([buffer], { type: 'application/octet-stream' }));
              const link = document.createElement('a');
              link.href = url;
              link.download = d.fileName;
              document.body.appendChild(link);
              link.click();
              link.remove();
              setTimeout(() => URL.revokeObjectURL(url), 4e3);
              setNotice(withNotice(`已生成超星导入文件（${format === 'txt' ? 'TXT' : 'Word'}）${d.fileName} · ${count} 题${tail}`));
              return;
            }
            setNotice({ ...withNotice(`已导出超星导入文件：${d.path} · ${count} 题${tail}`), path: d.path });
            void call('reveal', { path: d.path, mode: 'folder' });
          } catch (error2) {
            setNotice({ text: `超星导入导出失败：${error2?.message ?? error2}` });
          }
        })();
      };
      const doPrintPdf = (assignment, mode = 'student', record = null, examId = '') => {
        setNotice({ text: '正在准备打印预览…' });
        void (async () => {
          try {
            const result = await call('homeworkexport', {
              courseId: course.id,
              libraryId: assignment.id,
              homeworkId: record?.id ?? void 0,
              examId: String(examId || '').trim() || void 0,
              mode,
              format: 'html',
              withBytes: true
            });
            if (!result.ok) {
              const reason = result.message?.trim() || (result.code ? `生成失败（${result.code}）` : '生成失败');
              setNotice({ text: `打印预览失败：${reason}` });
              return;
            }
            const d = result.data ?? {};
            if (!d.base64) return;
            const binary = atob(d.base64);
            const buffer = new Uint8Array(binary.length);
            for (let index = 0; index < binary.length; index += 1) buffer[index] = binary.charCodeAt(index);
            const html = new TextDecoder('utf-8').decode(buffer);
            setNotice(null);
            const fileName = String(assignment.title ?? '').replace(/[\\/:*?"<>|]/g, '_').trim() || '打印文档';
            setPrintDoc({ html, title: assignment.title, fileName });
          } catch (error2) {
            setNotice({ text: `打印预览失败：${error2?.message ?? error2}` });
          }
        })();
      };
      const doMarkdownPdf = (asset) => {
        setNotice({ text: '正在生成 Markdown 打印预览…' });
        void (async () => {
          try {
            const result = await call('assetread', { path: asset.path });
            if (!result.ok) {
              setNotice({ text: `生成 PDF 预览失败：${result.message ?? result.code}` });
              return;
            }
            const body = sanitizeRichHtml(renderMathInHtml(marked.parse(result.data.text ?? '')));
            const rawName = String(asset.label ?? result.data.name ?? asset.name ?? 'Markdown 文档');
            const title = rawName.replace(/[&<>]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[ch]));
            const fileName = rawName.replace(/\.(md|markdown|txt)$/i, '').replace(/[\\/:*?"<>|]/g, '_').trim() || 'Markdown 文档';
            const html = `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><title>${title}</title><style>
${katexCssFor(body)}
@page { size: A4; margin: 18mm; }
body { font-family: "Songti SC", SimSun, "Microsoft YaHei", serif; font-size: 11pt; line-height: 1.8; color: #1f2937; max-width: 820px; margin: 0 auto; padding: 24px 32px; }
h1,h2,h3,h4,h5,h6 { font-family: "Heiti SC", SimHei, sans-serif; margin: 1.2em 0 .5em; }
h1 { font-size: 20pt; } h2 { font-size: 16pt; border-bottom: 1px solid #e5e7eb; padding-bottom: .3em; } h3 { font-size: 13pt; }
p { margin: .5em 0; }
pre { background: #f3f4f6; border: 1px solid #e5e7eb; border-radius: 6px; padding: 10px 14px; overflow: auto; font-family: Consolas, "Courier New", monospace; font-size: 9.5pt; line-height: 1.5; white-space: pre-wrap; }
code { font-family: Consolas, "Courier New", monospace; background: #f3f4f6; padding: 1px 4px; border-radius: 3px; font-size: .92em; }
pre code { background: transparent; padding: 0; }
blockquote { margin: .8em 0; padding: 4px 14px; border-left: 3px solid #93c5fd; color: #4b5563; background: #f8fafc; }
table { border-collapse: collapse; width: 100%; margin: .8em 0; }
th, td { border: 1px solid #d1d5db; padding: 6px 10px; text-align: left; }
th { background: #f3f4f6; }
img { max-width: 100%; }
a { color: #2563eb; }
</style></head><body>${body}</body></html>`;
            setNotice(null);
            setPrintDoc({ html, title, fileName });
          } catch (error2) {
            setNotice({ text: `生成 PDF 预览失败：${error2?.message ?? error2}` });
          }
        })();
      };
      const openBackup = useCallback(() => {
        setError(null);
        setNotice(null);
        setImportOpen(true);
      }, []);
      const saveAssetAs = useCallback(
        (asset) => saveAssetToDisk(call, asset, setNotice),
        [call]
      );
      const doBackup = useCallback(
        async ({ includeMedia, courseIds, password }) => {
          if (!password || !String(password).trim()) {
            return { ok: false, code: 'password-required', message: '备份压缩包必须设置加密密码' };
          }
          setBusy(true);
          setPackHint('正在收集课程与附件…');
          const stage1 = setTimeout(() => setPackHint('正在打包压缩…'), 900);
          const stage2 = setTimeout(() => setPackHint(password ? '正在加密备份…' : '正在准备下载…'), 4e3);
          try {
            const result = await call('backup', {
              includeMedia,
              includeExports: false,
              withBytes: true,
              courseIds,
              password: password || void 0
            });
            if (!result.ok) {
              return result;
            }
            const data = result.data;
            if (data.base64 && data.fileName) {
              const binary = atob(data.base64);
              const buffer = new Uint8Array(binary.length);
              for (let index = 0; index < binary.length; index += 1) buffer[index] = binary.charCodeAt(index);
              const url = URL.createObjectURL(new Blob([buffer], { type: data.encrypted ? 'application/octet-stream' : 'application/zip' }));
              const link = document.createElement('a');
              link.href = url;
              link.download = data.fileName;
              document.body.appendChild(link);
              link.click();
              link.remove();
              setTimeout(() => URL.revokeObjectURL(url), 4e3);
              setNotice({
                text: `已打包 ${data.files} 个文件（${Math.round(data.bytes / 1024)} KB）${data.fileName}${data.encrypted ? '（已加密，恢复时需密码）' : ''}，请在「另存为」里选择保存位置`,
                path: data.path
              });
            } else {
              setNotice({
                text: `已打包 ${data.files} 个文件（${Math.round(data.bytes / 1024)} KB）：${data.path}`,
                path: data.path
              });
            }
            setImportOpen(false);
            return result;
          } finally {
            clearTimeout(stage1);
            clearTimeout(stage2);
            setPackHint('');
            setBusy(false);
          }
        },
        [call]
      );
      const doQuickBackup = useCallback(
        async ({ includeMedia, courseIds, password }) => {
          setBusy(true);
          setPackHint('正在加密备份到目录…');
          try {
            const result = await call('backupdir', {
              op: 'quick',
              includeMedia,
              includeExports: false,
              courseIds,
              password
            });
            if (!result.ok) return result;
            setImportOpen(false);
            setNotice({
              text: `已加密备份 ${result.data.files} 个文件（${Math.round(result.data.bytes / 1024)} KB）到备份目录：${result.data.path}${result.data.pruned?.length ? `，已清理 ${result.data.pruned.length} 份旧备份` : ''}`,
              path: result.data.path
            });
            return result;
          } finally {
            setPackHint('');
            setBusy(false);
          }
        },
        [call]
      );
      const doImport = useCallback(
        async ({ archivePath, fileName, archiveBase64, mode, password }) => {
          setBusy(true);
          setPackHint(password ? '正在解密并解包…' : '正在解包并合并课程…');
          try {
            const result = await call('restorebackup', {
              archivePath,
              fileName,
              archiveBase64,
              mode,
              password: password || void 0
            });
            if (!result.ok) {
              return result;
            }
            setImportOpen(false);
            await refreshCourses();
            setNotice({ text: `已导入 ${result.data.courses ?? 0} 门课程` });
            return result;
          } finally {
            setBusy(false);
          }
        },
        [call, refreshCourses]
      );
      const openTrash = useCallback(async () => {
        const result = await call('trash', {});
        setTrashItems(result.ok && Array.isArray(result.data) ? result.data : []);
        setTrashMode(true);
      }, [call]);
      const closeTrash = useCallback(() => {
        setTrashMode(false);
        void refreshCourses();
      }, [refreshCourses]);
      const restoreFromTrash = useCallback(
        async (entry) => {
          setBusy(true);
          try {
            const result = await call('restore', { courseId: entry.id });
            if (!result.ok) {
              setError(result.message ?? '恢复失败');
              return;
            }
            setNotice({ text: `已恢复「${entry.name}」` });
            const fresh = await call('trash', {});
            setTrashItems(fresh.ok && Array.isArray(fresh.data) ? fresh.data : []);
            await refreshCourses();
          } finally {
            setBusy(false);
          }
        },
        [call, refreshCourses]
      );
      const purgeFromTrash = useCallback(
        async (entry) => {
          setBusy(true);
          try {
            const result = await call('purge', { courseId: entry.id });
            if (!result.ok) {
              setError(result.message ?? '彻底删除失败');
              return;
            }
            const fresh = await call('trash', {});
            setTrashItems(fresh.ok && Array.isArray(fresh.data) ? fresh.data : []);
            setNotice({ text: `「${entry.name}」已彻底删除` });
          } finally {
            setBusy(false);
          }
        },
        [call]
      );
      const purgeAllTrash = useCallback(async () => {
        setBusy(true);
        try {
          const result = await call('purge', { all: true });
          if (!result.ok) {
            setError(result.message ?? '清空失败');
            return;
          }
          setTrashItems([]);
          setNotice({ text: `回收站已清空（${result.data?.purged ?? 0} 门课程）` });
        } finally {
          setBusy(false);
        }
      }, [call]);
      const createCourse = useCallback(
        async (packId, fields) => {
          setCreating(false);
          const result = await call('create', { packId, fields });
          if (!result.ok) {
            setError(result.message ?? '新建课程失败');
            return;
          }
          const list = await call('list', {});
          if (list.ok) setCourses(list.data);
          await openCourse(result.data.id);
        },
        [call, openCourse]
      );
      const rows = useMemo(() => buildTreeRows(course?.nodes ?? []), [course?.nodes]);
      const teachingClasses = useMemo(
        () => Array.isArray(course?.teachingClasses) ? course.teachingClasses : [],
        [course?.teachingClasses]
      );
      const progressMetrics = useMemo(() => sequenceMetrics(course?.nodes ?? []), [course?.nodes]);
      const classStates = useMemo(
        () => teachingClasses.map((cls, index) => ({
          cls,
          color: classColor(prefs.theme, index),
          progress: classProgress(course?.nodes ?? [], cls.currentNodeId, progressMetrics)
        })),
        [teachingClasses, progressMetrics, course?.nodes, prefs.theme]
      );
      const nodeLabels = useMemo(
        () => new Map(rows.map(({ node: item, number }) => [item.id, numberedLabel(item.title, number)])),
        [rows]
      );
      const activeClass = activeClassId ? classStates.find((item) => item.cls.id === activeClassId) ?? null : null;
      const tickClasses = activeClass ? [activeClass] : classStates.filter((item) => item.progress.started);
      const courseRows = Array.isArray(courses) ? courses : [];
      const packList = Array.isArray(packs) ? packs : [];
      const visibleCourses = useMemo(() => {
        const needle = galleryQuery.trim().toLowerCase();
        if (!needle) return courseRows;
        return courseRows.filter((entry) => `${entry.name ?? ''} ${entry.term ?? ''}`.toLowerCase().includes(needle));
      }, [courseRows, galleryQuery]);
      useEffect(() => {
        try {
          localStorage.setItem('lw.collapsed', JSON.stringify(collapsed));
        } catch {
        }
      }, [collapsed]);
      useEffect(() => {
        const timer = setTimeout(() => {
          try {
            localStorage.setItem('lw.widths.v2', JSON.stringify(layoutWidths));
          } catch {
          }
        }, 200);
        return () => clearTimeout(timer);
      }, [layoutWidths]);
      useEffect(() => {
        try {
          localStorage.setItem('lw.collapsedSides.v2', JSON.stringify({ tree: treeCollapsed, dir: dirCollapsed }));
        } catch {
        }
      }, [treeCollapsed, dirCollapsed]);
      useEffect(() => {
        try {
          localStorage.setItem(PREF_KEY, JSON.stringify(prefs));
        } catch {
        }
      }, [prefs]);
      useEffect(() => {
        if (!prefs.guideSeen) setGuideOpen(true);
      }, [prefs.guideSeen]);
      const setDirWidth = (delta) => setLayoutWidths((current) => ({ ...current, dir: Math.max(150, Math.min(360, current.dir + delta)) }));
      const visibleRows = useMemo(() => {
        if (!course) return [];
        const needle = query.trim().toLowerCase();
        if (needle) {
          return rows.filter(({ node: item, number }) => (item.title || '').toLowerCase().includes(needle) || String(number).includes(needle));
        }
        const out = [];
        const numbers = new Map(rows.map(({ node: item, number }) => [item.id, number]));
        const walk = (list, depth) => {
          for (const item of list ?? []) {
            out.push({ node: item, depth, number: numbers.get(item.id) ?? '' });
            if (!collapsed[item.id]) walk(item.children, depth + 1);
          }
        };
        walk(course.nodes, 0);
        return out;
      }, [course?.nodes, rows, query, collapsed]);
      const toggleCollapse = useCallback((id) => {
        setCollapsed((current) => {
          const next = { ...current };
          if (next[id]) delete next[id];
          else next[id] = true;
          return next;
        });
      }, []);
      const selectNode = useCallback(
        (id) => {
          setNodeId(id);
          setArtifactId(null);
          setTreeCollapsed(false);
          setAssetsMode(false);
          setTemplatesMode(false);
          setHomeworkMode(false);
          setExamMode(false);
          setGradesMode(false);
          const ancestors = [];
          const walk = (list, trail) => {
            for (const item of list ?? []) {
              if (item.id === id) {
                ancestors.push(...trail);
                return true;
              }
              if (walk(item.children, [...trail, item.id])) return true;
            }
            return false;
          };
          walk(course?.nodes ?? [], []);
          if (ancestors.length > 0) {
            setCollapsed((current) => {
              const next = { ...current };
              for (const ancestor of ancestors) delete next[ancestor];
              return next;
            });
          }
        },
        [course]
      );
      const node = course ? findNode(course.nodes, nodeId) : null;
      const nodeCrumb = course && node ? pathTitles(course.nodes, node.id, [], null, true) : '';
      const openExport = useCallback(() => {
        if (!course) return;
        setDialog({
          title: '导出',
          hint: '导出的是「教材正文」的内容：当前章节只含这一节，整本按骨架顺序合并。',
          columns: 2,
          fields: [
            {
              key: 'scope',
              label: '范围',
              value: node ? 'node' : 'course',
              choices: [
                { value: 'node', label: '当前章节' },
                { value: 'course', label: '整本教材' }
              ]
            },
            {
              key: 'targetDir',
              label: '保存到（留空 = 默认导出目录）',
              value: '',
              placeholder: "例如 D:\\作业\\第7周"
            },
            {
              key: 'format',
              label: '格式',
              value: 'docx',
              choices: [
                { value: 'docx', label: 'Word (.docx)' },
                { value: 'md', label: 'Markdown (.md)' },
                { value: 'html', label: 'HTML（可打印成 PDF）' }
              ]
            }
          ],
          confirm: '导出',
          onSubmit: (values) => {
            void (async () => {
              const result = await call('export', {
                courseId: course.id,
                scope: values.scope,
                nodeId: node?.id ?? nodeId,
                format: values.format
              });
              if (!result.ok) {
                setError(result.message ?? '导出失败');
                setNotice(null);
                return;
              }
              setNotice({
                text: `已导出 ${result.data.chapters} 节 · ${(result.data.bytes / 1024).toFixed(0)} KB · ${result.data.path}`,
                path: result.data.path
              });
            })();
          }
        });
      }, [call, course, node, nodeId]);
      const openMindMap = useCallback(() => setMindMapOpen(true), []);
      const openMindMapExport = useCallback(({ scope, collapsed }) => {
        if (!course) return;
        setDialog({
          title: '导出思维导图',
          hint: '导图与教材骨架同源，导出节点标题、编号、学时与授课进度，不含学生姓名与成绩。',
          fields: [
            {
              key: 'format',
              label: '格式',
              value: 'svg',
              choices: [
                { value: 'svg', label: 'SVG 矢量图（可插入 Word / PPT）' },
                { value: 'png', label: 'PNG 图片' },
                { value: 'pdf', label: 'PDF（A4 横向）' },
                { value: 'md', label: 'Markdown 大纲（可导入 XMind / 幕布）' }
              ]
            },
            {
              key: 'scope',
              label: '范围',
              value: scope === 'node' && node ? 'node' : 'all',
              choices: [
                { value: 'all', label: '整本教材' },
                { value: 'node', label: '聚焦当前节子树' }
              ]
            },
            { key: 'targetDir', label: '保存到（留空 = 默认导出目录）', value: '', placeholder: '例如 D:\\备课\\导图' },
            {
              key: 'options',
              label: '同时处理',
              type: 'checks',
              value: [],
              choices: [
                { value: 'library', label: '存入资料库「思维导图」分类' },
                { value: 'attach', label: '关联到当前节点资料' }
              ]
            }
          ],
          confirm: '导出',
          onSubmit: (values) => {
            void (async () => {
              const picked = Array.isArray(values.options) ? values.options : [];
              const result = await call('mindmapexport', {
                courseId: course.id,
                nodeId: node?.id ?? null,
                scope: values.scope,
                format: values.format,
                collapsed,
                targetDir: values.targetDir || undefined,
                saveToLibrary: picked.includes('library') || picked.includes('attach')
              });
              if (!result.ok) {
                setError(result.message ?? '导出失败');
                setNotice(null);
                return;
              }
              if (picked.includes('attach') && result.data.libraryPath && node) {
                await mutate('node', {
                  op: 'update',
                  nodeId: node.id,
                  patch: {
                    resources: [
                      ...(node.resources ?? []),
                      {
                        id: `r-${Date.now().toString(36)}`,
                        name: result.data.libraryName,
                        path: result.data.libraryPath,
                        kind: 'file',
                        addedAt: (/* @__PURE__ */ new Date()).toISOString()
                      }
                    ]
                  }
                });
              }
              setNotice({
                text: `已导出 ${result.data.fileName} · ${result.data.nodes} 个节点 · ${result.data.path}`,
                path: result.data.path
              });
            })();
          }
        });
      }, [call, course, node, mutate]);
      const nodeArtifacts = (course?.artifacts ?? []).filter((a) => a.anchorNodeId === nodeId);
      const freeArtifacts = (course?.artifacts ?? []).filter((a) => a.anchorNodeId == null);
      const artifact = (course?.artifacts ?? []).find((a) => a.id === artifactId) ?? null;
      const levelIndex = node ? (pack?.levels ?? []).findIndex((l3) => l3.key === node.levelKey) : -1;
      const rootLevel = pack?.levels?.[0] ?? null;
      const addChildState = (parent) => {
        if (!pack) return { level: null, reason: '' };
        if (!parent) return rootLevel ? { level: rootLevel, reason: '' } : { level: null, reason: '这门课还没有可新增的层级' };
        const levels = pack.levels ?? [];
        const index = levels.findIndex((level) => level.key === parent.levelKey);
        const own = levels[index];
        if (own?.generated) return { level: null, reason: `${own.name}由学时自动生成，不能手工新增下级节点` };
        if (nodeDepth(course?.nodes ?? [], parent.id) + 1 >= MAX_NUMBERED_DEPTH) {
          return { level: null, reason: '最多三级编号（1 → 1.1 → 1.1.1），不能再新增下级节点' };
        }
        const next = levels[index + 1];
        if (!next) return { level: null, reason: '已经是最后一级，不能再新增节点' };
        if (next.generated) return { level: null, reason: `${next.name}由学时自动生成，改上级学时即可` };
        return { level: next, reason: '' };
      };
      const showPortal = Boolean(course && !node && !artifact && !assetsMode && !templatesMode && !homeworkMode && !examMode && !gradesMode);
      const showTextbook = Boolean(course && node && !artifact && !assetsMode && !templatesMode && !homeworkMode && !examMode && !gradesMode);
      React.useEffect(() => {
        if (!course) return;
        if (showTextbook) setTreeCollapsed(false);
        else if (showPortal) setTreeCollapsed(true);
        if (!showTextbook) setMindMapOpen(false);
      }, [course?.id, showPortal, showTextbook]);
      React.useEffect(() => {
        if (!showPortal || !course || deferredLoadFor.current === course.id) return;
        // 进入课程只等 get；资料库目录按课延后加载，模板库跨课共享只拉一次。
        const timer = setTimeout(() => {
          deferredLoadFor.current = course.id;
          void loadAssets();
          if (!templatesLoaded.current) void loadTemplates();
        }, 180);
        return () => clearTimeout(timer);
      }, [showPortal, course?.id]);
      const openAddNode = (parent = node) => {
        if (!pack) return;
        const state = addChildState(parent);
        const level = state.level;
        if (!level) {
          setError(state.reason || '这里不能新增节点');
          return;
        }
        const fields = [
          { key: 'title', label: `${level.name}名称`, placeholder: '输入节点名称，编号会自动生成' }
        ];
        if (level?.hours) fields.push({ key: 'hours', label: '学时数', placeholder: '留空表示暂无' });
        setDialog({
          title: '新增节点',
          hint: parent ? `将在「${parent.title || '（未命名）'}」下面新增下一级${level.name}，编号按新位置自动生成` : `将新增为一级${level.name}，编号自动生成`,
          fields,
          confirm: '创建',
          onSubmit: (values) => {
            const title = String(values.title ?? '').trim();
            if (!title) return;
            const hours = values.hours ? Number(values.hours) : void 0;
            void mutate('node', {
              op: 'add',
              parentId: parent ? parent.id : null,
              title,
              ...Number.isFinite(hours) ? { hours } : {}
            });
          }
        });
      };
      const openAppendNode = (target = node) => {
        if (!pack || !target) return;
        const level = (pack.levels ?? []).find((entry) => entry.key === target.levelKey);
        if (!level || level.generated) {
          setError('这一层由学时自动生成，不能手工新增同级节点。');
          return;
        }
        const fields = [
          { key: 'title', label: `${level.name}名称`, placeholder: '输入节点名称，编号会自动生成' }
        ];
        if (level.hours) fields.push({ key: 'hours', label: '学时数', placeholder: '留空表示暂无' });
        setDialog({
          title: '追加节点',
          hint: `将在「${target.title || '（未命名）'}」后面追加一个同级的${level.name}，编号按新位置自动生成`,
          fields,
          confirm: '创建',
          onSubmit: (values) => {
            const title = String(values.title ?? '').trim();
            if (!title) return;
            const hours = values.hours ? Number(values.hours) : void 0;
            void mutate('node', {
              op: 'append',
              nodeId: target.id,
              title,
              ...Number.isFinite(hours) ? { hours } : {}
            });
          }
        });
      };
      const openAddClass = (markNodeId = null) => {
        const label = markNodeId ? nodeLabels.get(markNodeId) ?? '' : '';
        setDialog({
          title: '添加授课班级',
          hint: markNodeId ? `添加后把「${label}」记为这个班的当前授课进度` : '每个班单独记录讲到哪；名称可以稍后修改，进度互不影响',
          fields: [{ key: 'name', label: '班级名称', placeholder: '例如 计科2601' }],
          confirm: '添加',
          onSubmit: (values) => {
            const name = String(values.name ?? '').trim();
            if (!name) return;
            void mutate('classes', { op: 'add', name, ...markNodeId ? { nodeId: markNodeId } : {} });
          }
        });
      };
      const openRenameClass = (target) => {
        if (!target) return;
        setDialog({
          title: '修改班级名称',
          hint: '只改名称，这个班已记录的授课进度保持不变。',
          fields: [{ key: 'name', label: '班级名称', value: target.name }],
          confirm: '保存',
          onSubmit: (values) => {
            const name = String(values.name ?? '').trim();
            if (!name) return;
            void mutate('classes', { op: 'rename', classId: target.id, name });
          }
        });
      };
      const openRemoveClass = (target) => {
        if (!target) return;
        setDialog({
          title: '移除授课班级',
          hint: `将移除「${target.name}」的进度记录；课程骨架、正文、作业、试卷和其他班级都不受影响。`,
          fields: [],
          confirm: '移除',
          danger: true,
          onSubmit: () => void mutate('classes', { op: 'remove', classId: target.id })
        });
      };
      const openMarkProgress = (target = node) => {
        if (!target || !course) return;
        if (teachingClasses.length === 0) {
          setNotice({ text: '先添加一个授课班级；创建后会自动把当前节点记为该班的授课进度。' });
          openAddClass(target.id);
          return;
        }
        const label = nodeLabels.get(target.id) ?? target.title ?? '（未命名）';
        const atNode = teachingClasses.filter((item) => item.currentNodeId === target.id).map((item) => item.id);
        setDialog({
          title: '标记授课进度',
          hint: `勾选已经讲到「${label}」的班级；取消勾选会清除该班在这个节点上的进度，其他班级的进度不受影响。`,
          fields: [
            {
              key: 'classIds',
              type: 'checks',
              choices: teachingClasses.map((item) => ({ value: item.id, label: item.name })),
              value: atNode
            }
          ],
          confirm: '保存进度',
          onSubmit: (values) => {
            const classIds = Array.isArray(values.classIds) ? values.classIds : [];
            void mutate('classes', { op: 'progress', nodeId: target.id, classIds });
          }
        });
      };
      const openRenameNode = (target = node) => {
        if (!target) return;
        setDialog({
          title: '重命名节点',
          fields: [{ key: 'title', label: '名称', value: target.title ?? '' }],
          confirm: '保存',
          onSubmit: (values) => {
            if (!values.title?.trim()) return;
            void mutate('node', { op: 'update', nodeId: target.id, patch: { title: values.title } });
          }
        });
      };
      const openRemoveNode = (target = node) => {
        if (!target) return;
        setDialog({
          title: '删除节点',
          hint: `将删除「${target.title}」及其下所有课时；挂在它上面的产出会保留为自由文档。`,
          fields: [],
          confirm: '删除',
          danger: true,
          onSubmit: async () => {
            const removesSelection = nodeId === target.id || Boolean(findNode(target.children ?? [], nodeId));
            let fallbackId = null;
            if (removesSelection) {
              const strip = (list) => (list ?? []).filter((item) => item.id !== target.id).map((item) => ({ ...item, children: strip(item.children) }));
              const remaining = buildTreeRows(strip(course?.nodes ?? []));
              fallbackId = remaining[0]?.node.id ?? null;
              if (fallbackId) setNodeId(fallbackId);
            }
            const next = await mutate('node', { op: 'remove', nodeId: target.id });
            if (next && fallbackId && !findNode(next.nodes ?? [], fallbackId)) {
              const remaining = buildTreeRows(next.nodes ?? []);
              if (remaining.length > 0) setNodeId(remaining[0].node.id);
            }
          }
        });
      };
      const openEditHours = (target) => {
        if (!target) return;
        const level = (pack?.levels ?? []).find((entry) => entry.key === target.levelKey);
        const aggregate = Boolean(level && !level.hours && (target.children ?? []).length > 0);
        const currentHours = nodeHours(pack, target);
        setDialog({
          title: '修改学时',
          hint: aggregate ? '这是汇总节点：设置后会把学时按比例分配到下级，子节点合计等于这里。' : '课时数由学时自动生成，改这里就会按规则增删课时。',
          columns: 1,
          fields: [{ key: 'hours', label: '学时数', value: String(currentHours || 2) }],
          confirm: '保存',
          onSubmit: (values) => {
            const hours = Number(values.hours);
            if (!Number.isFinite(hours) || hours < 0) return;
            void mutate('node', { op: 'hours', nodeId: target.id, hours: Math.round(hours) });
          }
        });
      };
      const moveNode = (target, direction) => {
        if (!target) return;
        void mutate('node', { op: 'move', nodeId: target.id, direction });
      };
      const welcome = h(
        'div',
        { className: 'lw-welcome' },
        h('div', { className: 'lw-welcome-mark' }, h(PodiumMark, { size: 30 })),
        h('div', { className: 'lw-welcome-title' }, TEXT.welcome),
        h('div', { className: 'lw-welcome-sub' }, TEXT.welcomeHint),
        sessionId ? null : h('div', { className: 'lw-pick-hint', style: { marginTop: 12 } }, '（正在连接当前会话…）'),
        h(
          'div',
          { className: 'lw-cards3' },
          h(
            'button',
            { className: 'lw-pick lw-pick-on', onClick: () => setCreating(true) },
            h('div', { className: 'lw-pick-title' }, TEXT.startFromPack),
            h('div', { className: 'lw-pick-hint' }, TEXT.startFromPackHint)
          ),
          h(
            'button',
            { className: 'lw-pick', disabled: true },
            h('div', { className: 'lw-pick-title' }, TEXT.pasteOutline),
            h('div', { className: 'lw-pick-hint' }, TEXT.pasteOutlineHint)
          ),
          h(
            'button',
            { className: 'lw-pick', disabled: true },
            h('div', { className: 'lw-pick-title' }, TEXT.openExisting),
            h('div', { className: 'lw-pick-hint' }, TEXT.openExistingHint)
          )
        )
      );
      const currentFont = FONTS.find((item) => item.key === prefs.font) ?? FONTS[0];
      return h(ThemeContext.Provider, { value: prefs.theme }, h(
        'div',
        {
          className: 'lw-root',
          'data-lw-theme': prefs.theme,
          'data-lw-font': prefs.font,
          style: { fontFamily: currentFont.stack }
        },
        h(
          'div',
          { className: 'lw-head', style: course ? void 0 : { display: 'none' } },
          course ? h(
            'button',
            {
              className: 'lw-btn lw-btn-back',
              title: importedInfo ? '返回课程包列表' : '返回课程列表',
              onClick: () => {
                courseRef.current = null;
                setCourse(null);
                setPack(null);
                setNodeId(null);
                setArtifactId(null);
                setProgress(null);
                // 低频率后台刷新列表修订号，用来发现 Agent 在外部的改动；不阻塞退回首页。
                const now = Date.now();
                if (now - lastHomeRefreshRef.current > 30000) {
                  lastHomeRefreshRef.current = now;
                  void refreshCourses();
                }
              }
            },
            h('span', { className: 'lw-back-mark' }, h(LibIcon, { name: 'left', size: 15, strokeWidth: 2 })),
            importedInfo ? '返回课程包' : '返回课程'
          ) : null,
          course ? h(
            'button',
            {
              className: 'lw-btn lw-btn-ghost lw-tree-toggle',
              title: treeCollapsed ? '展开左侧结构树' : '收起左侧结构树',
              onClick: () => setTreeCollapsed((current) => !current)
            },
            '☰'
          ) : null,
          h(
            'div',
            { className: 'lw-head-meta' },
            h(
              'div',
              { style: { display: 'flex', alignItems: 'center', gap: 8 } },
              h('div', { className: 'lw-head-title' }, course?.fields?.name || '活教材'),
              importedInfo ? h('span', { className: 'lw-badge-readonly', title: '同事分享的参考课程包，点「采用为我的课」后复制一份到「我的课程」即可编辑' }, '参考包') : null
            ),
            h(
              'div',
              { className: 'lw-head-sub' },
              course ? [
                importedInfo ? '原创作者：' + (importedInfo.teacher || '未署名') + ' · 参考包（采用后进入「我的课程」可编辑）' : null,
                pack?.name,
                course.fields?.term,
                `${progress?.totalHours ?? 0} 学时`
              ].filter(Boolean).join(' · ') : courseRows.length > 0 ? `共 ${courseRows.length} 门课 · 点一张卡片开始备课` : '教师的本地备课工作台'
            )
          ),
          h('div', { className: 'lw-grow' }),
          course ? null : h('input', {
            className: 'lw-search lw-gallery-search',
            placeholder: '搜索课程…',
            value: galleryQuery,
            onChange: (event) => setGalleryQuery(event.target.value)
          }),
          course ? h(
            'div',
            { className: 'lw-seg lw-seg-raised' },
            h(
              'button',
              {
                className: `lw-seg-item ${showPortal ? 'lw-seg-on' : ''}`,
                onClick: () => {
                  setNodeId(null);
                  setArtifactId(null);
                  setAssetsMode(false);
                  setTemplatesMode(false);
                  setHomeworkMode(false);
                  setExamMode(false);
                  setGradesMode(false);
                }
              },
              '总览'
            ),
            h(
              'button',
              {
                className: `lw-seg-item ${showTextbook ? 'lw-seg-on' : ''}`,
                title: '活教材：左边教材树，右边查看与编辑选中节的正文',
                onClick: () => {
                  setArtifactId(null);
                  setAssetsMode(false);
                  setTemplatesMode(false);
                  setHomeworkMode(false);
                  setExamMode(false);
                  setGradesMode(false);
                  if (!node) {
                    const first2 = (course?.nodes ?? [])[0];
                    if (first2) selectNode(first2.id);
                  }
                }
              },
              '活教材'
            ),
            h(
              'button',
              {
                className: `lw-seg-item ${assetsMode ? 'lw-seg-on' : ''}`,
                onClick: () => {
                  setTemplatesMode(false);
                  setHomeworkMode(false);
                  setExamMode(false);
                  setGradesMode(false);
                  setLibraryStartFolder('');
                  setAssetsMode(true);
                  void loadAssets();
                }
              },
              '资料库'
            ),
            h(
              'button',
              {
                className: `lw-seg-item ${homeworkMode ? 'lw-seg-on' : ''}`,
                onClick: () => {
                  setAssetsMode(false);
                  setTemplatesMode(false);
                  setExamMode(false);
                  setGradesMode(false);
                  setNodeId(null);
                  setArtifactId(null);
                  setHomeworkMode(true);
                }
              },
              '作业库'
            ),
            h(
              'button',
              {
                className: `lw-seg-item ${examMode ? 'lw-seg-on' : ''}`,
                title: '试卷库：组卷、安排考试、导出学生版与教师版',
                onClick: () => {
                  setAssetsMode(false);
                  setTemplatesMode(false);
                  setHomeworkMode(false);
                  setGradesMode(false);
                  setNodeId(null);
                  setArtifactId(null);
                  setExamMode(true);
                }
              },
              '考试题库'
            ),
            h(
              'button',
              {
                className: `lw-seg-item ${gradesMode ? 'lw-seg-on' : ''}`,
                title: '成绩分析：导入各班成绩表，统计分数段与逐题难度，由成绩生成课程考核试卷分析表、课程综合测试试卷分析报告与课程教学总结',
                onClick: () => {
                  setAssetsMode(false);
                  setTemplatesMode(false);
                  setHomeworkMode(false);
                  setExamMode(false);
                  setNodeId(null);
                  setArtifactId(null);
                  setGradesMode(true);
                  void loadGradeBooks(course?.id);
                  void loadReportTemplates();
                }
              },
              '成绩分析'
            ),
            h(
              'button',
              {
                className: `lw-seg-item ${templatesMode ? 'lw-seg-on' : ''}`,
                title: '本校模板库：上传本校的 Word 模板，按分类整理，供本校教师共用',
                onClick: () => {
                  setAssetsMode(false);
                  setHomeworkMode(false);
                  setExamMode(false);
                  setGradesMode(false);
                  setTemplatesMode(true);
                  void loadTemplates();
                  void loadReportTemplates();
                }
              },
              '模板库'
            )
          ) : null,
          importedInfo ? h('button', {
            className: 'lw-btn lw-btn-primary',
            title: '复制一份到「我的课程」，之后可以自由编辑、布置作业、安排考试',
            onClick: () => void adoptPackage(importedInfo)
          }, '采用为我的课') : null,
          h('button', { className: 'lw-btn lw-btn-ghost', onClick: () => void bootstrap(), disabled: busy }, TEXT.refresh),
          course ? null : h('button', { className: 'lw-btn lw-btn-primary', onClick: () => void openCreate() }, TEXT.newCourse)
        ),
        course ? h('div', { className: 'lw-rule' }) : null,
        error ? h(
          'div',
          { className: 'lw-err', style: { display: 'flex', alignItems: 'flex-start', gap: 10 } },
          h('span', { style: { flex: 1 } }, error),
          h('button', { className: 'lw-btn lw-btn-ghost', onClick: () => setError(null) }, '关闭')
        ) : null,
        notice ? h(
          'div',
          { className: 'lw-notice' },
          h('span', {
            style: { flex: 1 },
            title: typeof notice === 'object' && notice?.detail ? notice.detail : void 0
          }, typeof notice === 'string' ? notice : notice.text),
          typeof notice === 'object' && notice?.path ? h(
            'button',
            {
              className: 'lw-btn lw-btn-ghost',
              onClick: () => void call('reveal', { path: notice.path, mode: 'folder' })
            },
            '打开文件夹'
          ) : null,
          typeof notice === 'object' && notice?.path ? h(
            'button',
            {
              className: 'lw-btn lw-btn-ghost',
              onClick: () => void call('reveal', { path: notice.path, mode: 'file' })
            },
            '打开文件'
          ) : null,
          h('button', { className: 'lw-btn lw-btn-ghost', onClick: () => setNotice(null) }, '关闭')
        ) : null,
        printDoc ? h(PrintPreviewDialog, { doc: printDoc, onClose: () => setPrintDoc(null), call, onNotice: setNotice }) : null,
        reportDesignerOpen ? h(ReportTemplateDialog, {
          call,
          catalog: reportCatalog,
          templates: reportTemplates,
          initialKind: reportDesignerKind,
          onClose: () => setReportDesignerOpen(false),
          onPreview: (doc) => setPrintDoc(doc),
          onNotice: setNotice,
          onReload: loadReportTemplates,
        }) : null,
        !course ? versionsMode && versionsFor ? h(VersionsPanel, {
          course: versionsFor,
          versions: versionList,
          busy,
          onBack: closeVersions,
          onSave: () => void saveVersionNow(),
          onRestore: (item) => void restoreVersion(item),
          onRemove: (item) => void deleteVersionItem(item)
        }) : trashMode ? h(TrashPanel, {
          items: trashItems,
          busy,
          onBack: closeTrash,
          onRestore: (entry) => void restoreFromTrash(entry),
          onPurge: (entry) => void purgeFromTrash(entry),
          onPurgeAll: () => void purgeAllTrash()
        }) : h(Home, {
          call,
          openingId,
          onNotice: (value) => setNotice(value),
          onOpenPackage: (item) => void openPackage(item),
          onAdoptPackage: (item) => void adoptPackage(item),
          courses: visibleCourses,
          query: galleryQuery,
          onQuery: setGalleryQuery,
          onOpen: (id) => void openCourse(id),
          onPin: (entry) => void togglePin(entry),
          onEdit: (entry) => openEdit(entry),
          onDelete: (entry) => deleteCourseEntry(entry),
          onNew: () => void openCreate(),
          onTrash: () => void openTrash(),
          onBackup: () => openBackup(),
          onVersions: (entry) => void openVersions(entry),
          onBackupCourse: (entry, studentEdition) => void backupOneCourse(entry, studentEdition),
          onOpenSettings: () => setSettingsOpen(true),
          onOpenGuide: () => {
            setGuideStep(0);
            setGuideOpen(true);
          },
          canNew: true,
          connecting: !sessionId
        }) : h(
          'div',
          {
            ref: colsRef,
            className: `lw-cols lw-cols-2 ${focusMode ? 'lw-cols-focus' : ''} ${treeCollapsed ? 'lw-cols-wide' : ''}`,
            style: treeCollapsed || focusMode ? { gridTemplateColumns: 'minmax(0,1fr)' } : { gridTemplateColumns: `${layoutWidths.tree}px minmax(0,1fr)` }
          },
          !treeCollapsed && !focusMode && course ? h(Resizer, {
            className: 'lw-resizer-tree',
            style: { left: layoutWidths.tree },
            onStart: () => layoutWidths.tree,
            onLive: (width) => {
              const next = Math.max(200, Math.min(560, Math.round(width)));
              if (colsRef.current) colsRef.current.style.gridTemplateColumns = `${next}px minmax(0,1fr)`;
              const handle = colsRef.current?.querySelector('.lw-resizer-tree');
              if (handle) handle.style.left = `${next}px`;
            },
            onDone: (width) => setLayoutWidths((current) => ({ ...current, tree: Math.max(200, Math.min(560, Math.round(width))) }))
          }) : null,
          treeCollapsed ? null : h(
            'div',
            { className: 'lw-col' },
            course ? h(
              'div',
              null,
              h(
                'div',
                { className: 'lw-cap' },
                (pack?.levels ?? []).map((level) => level.name).join(' / ') || TEXT.skeleton
              ),
              h(
                'div',
                { className: 'lw-class-strip' },
                classStates.map(({ cls, color, progress: progress2 }) => {
                  const nowLabel = progress2.started ? nodeLabels.get(progress2.currentNodeId) ?? '（节点已删除）' : '未开始';
                  const isActive2 = activeClassId === cls.id;
                  return h(
                    'button',
                    {
                      key: cls.id,
                      className: `lw-class-chip ${isActive2 ? 'lw-class-chip-on' : ''}`,
                      style: { '--tc-color': color },
                      title: `${cls.name}：${progress2.started ? '当前讲到 ' + nowLabel : '尚未开始'}。${isActive2 ? '点击恢复显示全部班级' : '点击只突出这个班的进度'}`,
                      onClick: () => setActiveClassId((current) => current === cls.id ? null : cls.id)
                    },
                    h('span', { className: 'lw-class-chip-dot' }),
                    h('span', { className: 'lw-class-chip-name' }, cls.name),
                    h('span', { className: 'lw-class-chip-now' }, nowLabel)
                  );
                }),
                h(
                  'button',
                  { className: 'lw-class-add', title: '添加一个授课班级', onClick: () => openAddClass() },
                  classStates.length === 0 ? '＋ 添加授课班级' : '＋ 班级'
                )
              ),
              h(
                'div',
                { className: 'lw-toolbar' },
                h('input', {
                  className: 'lw-search',
                  placeholder: '搜索章节 / 课时…',
                  value: query,
                  onChange: (event) => setQuery(event.target.value)
                }),
                h(
                  'button',
                  {
                    className: 'lw-btn lw-btn-ghost',
                    title: '粘贴教材目录，一键生成章节骨架',
                    onClick: () => openOutlineImport()
                  },
                  '导入目录'
                ),
                course?.outlineDraft ? h(
                  'button',
                  {
                    className: 'lw-btn lw-btn-primary',
                    title: '拍照识别得到的目录草稿，确认后生成骨架',
                    onClick: () => openDraft()
                  },
                  '确认目录草稿'
                ) : null,
                h(
                  'button',
                  {
                    className: 'lw-btn lw-btn-ghost',
                    title: '全部展开',
                    onClick: () => setCollapsed({})
                  },
                  '展开'
                ),
                h(
                  'button',
                  {
                    className: 'lw-btn lw-btn-ghost',
                    title: '全部折叠',
                    onClick: () => {
                      const next = {};
                      for (const item of rows) {
                        if ((item.node.children ?? []).length > 0) next[item.node.id] = true;
                      }
                      setCollapsed(next);
                    }
                  },
                  '折叠'
                )
              ),
              visibleRows.map(({ node: row, depth, number: rowNumber }) => {
                const children = row.children ?? [];
                const open2 = !collapsed[row.id];
                const currentClasses = classStates.filter(({ cls }) => cls.currentNodeId === row.id);
                const shownClasses = activeClass ? currentClasses.filter(({ cls }) => cls.id === activeClass.cls.id) : currentClasses;
                const rowIsCurrent = shownClasses.length > 0;
                const rowIsDone = tickClasses.some((item) => item.progress.completedIds.has(row.id));
                const rowHours = nodeHours(pack, row);
                return h(
                  'div',
                  {
                    key: row.id,
                    className: `lw-item lw-node ${row.id === nodeId ? 'lw-item-on' : ''} ${row.orphaned ? 'lw-node-orphan' : ''} ${rowIsCurrent ? 'lw-node-current' : ''} ${rowIsDone ? 'lw-node-done' : ''} ${row.keyPoint ? 'lw-node-key' : ''}`,
                    style: { '--lw-indent': `${8 + depth * 18}px`, ...activeClass ? { '--tc-color': activeClass.color } : {} },
                    'data-depth': depth,
                    onClick: () => selectNode(row.id),
                    onContextMenu: (event) => {
                      event.preventDefault();
                      setNodeMenu({ nodeId: row.id, x: event.clientX, y: event.clientY });
                    }
                  },
                  children.length > 0 ? h(
                    'span',
                    {
                      className: 'lw-chev',
                      role: 'button',
                      tabIndex: 0,
                      title: open2 ? '收起' : '展开',
                      onClick: (event) => {
                        event.stopPropagation();
                        toggleCollapse(row.id);
                      }
                    },
                    open2 ? '−' : '+'
                  ) : h('span', { className: 'lw-spacer-i' }),
                  rowNumber ? h('span', { className: 'lw-node-no', title: '按当前位置自动编号', 'aria-label': `序号 ${rowNumber}` }, rowNumber) : null,
                  row.keyPoint ? h('span', { className: 'lw-node-key-mark', title: '重点节点' }, '★') : null,
                  h('span', { className: 'lw-item-title', title: row.title || '' }, row.title || '（未命名）'),
                  rowIsDone ? h(
                    'span',
                    {
                      className: 'lw-progress-check',
                      title: `${activeClass?.cls.name ?? tickClasses[0]?.cls.name ?? '班级'} 已讲到这里`
                    },
                    '✓'
                  ) : null,
                  shownClasses.length > 0 ? h(
                    'span',
                    { className: 'lw-class-marks' },
                    shownClasses.map(
                      ({ cls, color }) => h(
                        'span',
                        {
                          key: cls.id,
                          className: 'lw-class-tag',
                          style: { '--tc-color': color },
                          title: `${cls.name}：当前讲到 ${(nodeLabels.get(row.id) ?? row.title) || '（未命名）'}`
                        },
                        cls.name
                      )
                    )
                  ) : null,
                  rowHours > 0 ? h(
                    'span',
                    {
                      className: 'lw-item-meta',
                      title: (() => {
                        const level = (pack?.levels ?? []).find((entry) => entry.key === row.levelKey);
                        return level && !level.hours && (row.children ?? []).length > 0 ? '由下级节点课时汇总' : '本节点学时';
                      })()
                    },
                    `${rowHours} 学时`
                  ) : null,
                  row.orphaned ? h('span', { className: 'lw-item-meta' }, TEXT.orphaned) : null
                );
              }),
              h(
                'div',
                { style: { padding: '10px 18px 4px' } },
                h('button', { className: 'lw-btn', onClick: () => openAddNode(null), title: '新增一级节点（课程下面最外层的节点）' }, `+ 新增一级${rootLevel?.name ?? '节点'}`)
              )
            ) : null
          ),
          h(
            'div',
            {
              className: 'lw-col',
              style: {
                ...treeCollapsed ? { width: '100%', maxWidth: 'none' } : null,
                ...showPortal || node || assetsMode || templatesMode || homeworkMode || examMode || gradesMode || artifact && !node ? { display: 'none' } : null
              }
            },
            !course ? h('div', { className: 'lw-empty-block' }, TEXT.pickCourse) : !node ? h(
              'div',
              null,
              h('div', { className: 'lw-mid-head' }, h('div', { className: 'lw-mid-title' }, TEXT.freeArtifacts)),
              freeArtifacts.length === 0 ? h('div', { className: 'lw-empty-block' }, '课程级产出会出现在这里，比如整门课的教学实施方案。') : freeArtifacts.map((item) => artifactCard(item, setArtifactId, artifactId)),
              h(
                'div',
                { className: 'lw-actions' },
                (pack?.artifacts ?? []).filter((definition) => definition.scope === 'course').filter((definition) => !freeArtifacts.some((item) => item.kind === definition.key)).map(
                  (definition) => h(
                    'button',
                    {
                      key: definition.key,
                      className: 'lw-btn',
                      onClick: () => void mutate('artifact', { op: 'upsert', kind: definition.key, anchorNodeId: null })
                    },
                    `+ ${definition.name}`
                  )
                )
              )
            ) : h(
              'div',
              null,
              h(
                'div',
                { className: 'lw-mid-head' },
                nodeCrumb ? h('div', { className: 'lw-crumb' }, nodeCrumb) : null,
                h('div', { className: 'lw-mid-title' }, node.title || '（未命名）'),
                h(
                  'div',
                  { className: 'lw-chips' },
                  node.hours !== void 0 ? h(
                    'button',
                    { className: 'lw-chip lw-chip-link', onClick: () => openEditHours?.(node), title: '修改学时，课时数会自动重算' },
                    `${node.hours} 学时`
                  ) : null,
                  h('span', { className: 'lw-chip' }, `${nodeArtifacts.length} 份产出`)
                ),
                h(
                  'div',
                  { style: { display: 'flex', gap: 6, marginTop: 10 } },
                  h('button', { className: 'lw-btn', onClick: () => openRenameNode() }, '重命名'),
                  h('button', { className: 'lw-btn lw-btn-ghost', onClick: () => openRemoveNode() }, '删除')
                )
              ),
              nodeArtifacts.length === 0 ? h('div', { className: 'lw-empty-block' }, TEXT.noArtifacts, h('div', null, TEXT.noArtifactsHint)) : nodeArtifacts.map((item) => artifactCard(item, setArtifactId, artifactId)),
              h(
                'div',
                { className: 'lw-actions' },
                (pack?.artifacts ?? []).filter((definition) => definition.scope === node.levelKey).filter((definition) => !nodeArtifacts.some((item) => item.kind === definition.key)).map(
                  (definition) => h(
                    'button',
                    {
                      key: definition.key,
                      className: 'lw-btn',
                      onClick: () => void mutate('artifact', { op: 'upsert', kind: definition.key, anchorNodeId: node.id })
                    },
                    `+ ${definition.name}`
                  )
                )
              )
            )
          ),
          h(
            'div',
            { className: 'lw-col lw-col-editor', style: showPortal || assetsMode || templatesMode || homeworkMode || examMode || !(node || artifact) ? { display: 'none' } : void 0 },
            mindMapOpen && showTextbook && node ? h(MindMapView, {
              course,
              node,
              classStates,
              onSelectNode: selectNode,
              onBack: () => setMindMapOpen(false),
              onExport: openMindMapExport
            }) : node && pack ? h(NodePanelMemo, {
              course,
              node,
              pack,
              mutate,
              onMindMap: openMindMap,
              onSelectNode: selectNode,
              onRename: () => openRenameNode(),
              onRemove: () => openRemoveNode(),
              onMarkProgress: (target) => openMarkProgress(target),
              onPreview: () => setPreviewOpen(true),
              loadMedia,
              onAddMedia: addMedia,
              onRemoveMedia: removeMedia,
              onUploadMedia: uploadMedia,
              onUploadFile: uploadFile,
              onImportFile: convertImport,
              onExport: openExport,
              onLoadAssets: async () => {
                const result = await call('assets', { courseId: course.id });
                return result.ok && Array.isArray(result.data) ? result.data : [];
              },
              onReveal: (target) => void call('reveal', { path: target, mode: 'file' }),
              onEditHours: openEditHours,
              onOpenHomework: () => {
                setNodeId(null);
                setArtifactId(null);
                setGradesMode(false);
                setHomeworkMode(true);
              }
            }) : artifact && pack ? h(CourseDocPanel, {
              course,
              artifact,
              definition: (pack.artifacts ?? []).find((entry) => entry.key === artifact.kind),
              mutate,
              onBack: () => setArtifactId(null),
              onOpenFile: (filePath) => void call('reveal', { path: filePath, mode: 'file' }),
              missingFileIds,
              onUploadDocFile: uploadDocFile,
              onClearDocFile: (definition) => void mutate('artifactfile', { kind: definition.key, path: null })
            }) : h('div', { className: 'lw-empty-block', style: { marginTop: 26 } }, TEXT.selectArtifact)
          ),
          homeworkMode && course ? h(HomeworkPanel, {
            course,
            rows,
            mutate,
            call,
            assets,
            uploadFile,
            loadMedia,
            scope: 'homework',
            onNotice: (value) => setNotice(value),
            onExport: doHomeworkExport,
            onChaoxing: doChaoxingExport,
            onPrintPdf: doPrintPdf
          }) : null,
          examMode && course ? h(ExamPanel, {
            course,
            rows,
            mutate,
            call,
            assets,
            uploadFile,
            loadMedia,
            onNotice: (value) => setNotice(value),
            onExport: doHomeworkExport,
            onChaoxing: doChaoxingExport,
            onPrintPdf: doPrintPdf
          }) : null,
          gradesMode && course ? h(GradesPanel, {
            course,
            books: gradeBooks,
            call,
            onNotice: (value) => setNotice(value),
            onReload: () => loadGradeBooks(course.id),
            onPreview: (doc) => setPrintDoc(doc),
            onConfirm: confirmText,
            reportTemplates,
            onDesignReport: (nextKind) => {
              setReportDesignerKind(nextKind ?? '');
              void loadReportTemplates();
              setReportDesignerOpen(true);
            },
          }) : null,
          templatesMode ? h(LibraryPanel, {
            templateMode: true,
            assets: templates,
            folders: templateFolders,
            dirWidth: layoutWidths.dir,
            onDirWidth: setDirWidth,
            dirCollapsed,
            onToggleDir: () => setDirCollapsed((value) => !value),
            onUpload: uploadTemplates,
            onDelete: (asset) => void templateAction('templatedelete', { path: asset.path }),
            onOpen: (asset) => void call('reveal', { path: asset.path, mode: 'file' }),
            onExport: (asset) => void (async () => {
              try {
                const result = await call('templateexport', { path: asset.path });
                if (!result?.ok || !result.data?.base64) {
                  setNotice({ text: `导出失败：${result?.message ?? result?.code ?? '未知错误'}` });
                  return;
                }
                const binary = atob(result.data.base64);
                const bytes = new Uint8Array(binary.length);
                for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
                const url = URL.createObjectURL(new Blob([bytes], { type: 'application/octet-stream' }));
                const link = document.createElement('a');
                link.href = url;
                link.download = result.data.fileName || asset.label || asset.name;
                document.body.appendChild(link);
                link.click();
                link.remove();
                setTimeout(() => URL.revokeObjectURL(url), 4e3);
                setNotice({ text: `已导出模板：${link.download}` });
              } catch (error) {
                setNotice({ text: `导出失败：${error?.message ?? error}` });
              }
            })(),
            onRename: (asset, name) => void templateAction('templaterename', { path: asset.path, name }),
            onFolderAdd: (name) => void templateAction('templatefolderadd', { name }),
            onFolderRename: (id, name) => void templateAction('templatefolderrename', { folderId: id, name }),
            onFolderDelete: (id) => void templateAction('templatefolderdelete', { folderId: id }),
            onFolderMove: (id, direction) => void templateAction('templatefoldermove', { folderId: id, direction }),
            onMove: (paths, folderId) => void templateAction('templatemove', { paths, folderId }),
            onDesignReport: () => { setReportDesignerKind(''); void loadReportTemplates(); setReportDesignerOpen(true); },
            onUse: (asset) => void (async () => {
              const result = await call('templateuse', { path: asset.path, courseId: course?.id });
              setNotice(result.ok ? { text: `已把模板复制进「${course?.fields?.name || '本课'}」的资料库，可据此新建文档` } : { text: `使用失败：${result.message ?? result.code}` });
              void loadAssets();
              void refreshCourses();
            })(),
            onPrompt: promptText,
            onConfirm: confirmText
          }) : null,
          assetsMode && course ? h(LibraryPanel, {
            assets,
            folders: libraryFolders,
            startFolderId: libraryStartFolder,
            dirWidth: layoutWidths.dir,
            onDirWidth: setDirWidth,
            dirCollapsed,
            onToggleDir: () => setDirCollapsed((value) => !value),
            onUpload: uploadAssets,
            onDelete: (asset) => void deleteAsset(asset),
            onOpen: (asset) => void call('reveal', { path: asset.path, mode: 'file' }),
            onSaveAs: (asset) => void saveAssetAs(asset),
            onMarkdownPdf: (asset) => doMarkdownPdf(asset),
            onRename: (asset, name) => void onRenameAsset(asset, name),
            onFolderAdd: (name) => void onFolderAdd(name),
            onFolderRename: (id, name) => void onFolderRename(id, name),
            onFolderIcon: (id, icon) => void onFolderIcon(id, icon),
            onFolderDelete: (id) => void onFolderDelete(id),
            onFolderMove: (id, direction) => void onFolderMove(id, direction),
            onMove: (paths, folderId) => void onMoveAssets(paths, folderId),
            onCopy: (paths, folderId) => void onCopyAssets(paths, folderId),
            onPrompt: promptText,
            onConfirm: confirmText
          }) : null,
          showPortal ? h(Overview, {
            course,
            pack,
            progress,
            activeClassId,
            onSelectClass: (id) => setActiveClassId((current) => current === id ? null : id),
            onOpenClass: () => openAddClass(),
            onRenameClass: openRenameClass,
            onRemoveClass: openRemoveClass,
            onOpenNode: selectNode,
            onBackup: () => openBackup(),
            onOpenAssets: (folderId) => {
              setLibraryStartFolder(folderId || '');
              setGradesMode(false);
              setAssetsMode(true);
              void loadAssets();
            },
            onOpenGrades: () => {
              setAssetsMode(false);
              setTemplatesMode(false);
              setHomeworkMode(false);
              setExamMode(false);
              setNodeId(null);
              setArtifactId(null);
              setGradesMode(true);
              void loadGradeBooks(course?.id);
            },
            onFolderIcon: (id, icon) => void onFolderIcon(id, icon),
            onSetStartDate: (adoptTerm) => {
              if (adoptTerm) {
                void mutate('update', {
                  patch: { fields: { ...course.fields ?? {}, term: adoptTerm } }
                });
                return;
              }
              setDialog({
                title: '开学日期',
                hint: '设置开学日期后，学期会自动推导（8 月及以后为第一学期，其余为第二学期）；它也用于把作业/考试的「第 N 周」换算成具体截止日期。',
                columns: 1,
                fields: [
                  { key: 'startDate', label: '开学日期', value: course.fields?.startDate ?? '', type: 'date' }
                ],
                confirm: '保存',
                onSubmit: (values) => {
                  const term = termFromStartDate(values.startDate);
                  void mutate('update', {
                    patch: {
                      fields: {
                        ...course.fields ?? {},
                        startDate: values.startDate,
                        ...term ? { term } : {}
                      }
                    }
                  });
                }
              });
            },
            tools: [
              {
                key: 'whiteboard',
                label: '白板',
                icon: 'grid',
                hint: '内置本地白板：打开即全屏，画笔、形状、文字板书随手就用，保存到课程资料',
                run: () => {
                  try {
                    if (document.documentElement?.requestFullscreen) {
                      Promise.resolve(document.documentElement.requestFullscreen()).catch(() => {
                      });
                    }
                  } catch {
                  }
                  setBoardOpen(true);
                }
              },
              {
                key: 'draw',
                label: '绘图',
                icon: 'image',
                hint: 'draw.io：免费开源的流程图 / 示意图工具',
                run: () => window.open('https://app.diagrams.net/', '_blank', 'noopener')
              },
              {
                key: 'record',
                label: '录视频',
                icon: 'video',
                hint: '免费在线录屏，录制讲解视频（浏览器按提示授权屏幕）',
                run: () => window.open('https://www.screencastify.com/', '_blank', 'noopener')
              }
            ],
            assets,
            folders: libraryFolders,
            templates
          }) : null
        ),
        nodeMenu && course ? (() => {
          const target = findNode(course.nodes ?? [], nodeMenu.nodeId);
          if (!target) return null;
          const levels = pack?.levels ?? [];
          const levelIndex2 = levels.findIndex((level) => level.key === target.levelKey);
          const targetGenerated = Boolean(levels[levelIndex2]?.generated);
          const addChild = addChildState(target);
          const childBlockedReason = addChild.reason;
          const walk = (list) => {
            if ((list ?? []).some((item) => item.id === target.id)) return list;
            for (const item of list ?? []) {
              const found2 = walk(item.children ?? []);
              if (found2) return found2;
            }
            return null;
          };
          const siblings = walk(course.nodes ?? []) ?? [];
          const at2 = siblings.findIndex((item) => item.id === target.id);
          const close3 = () => setNodeMenu(null);
          return h(
            'div',
            { className: 'lw-ctx-mask', onMouseDown: close3 },
            h(
              'div',
              {
                className: 'lw-ctx',
                style: {
                  left: Math.max(8, Math.min(nodeMenu.x, (window.innerWidth || 900) - 210)),
                  top: Math.max(8, Math.min(nodeMenu.y, (window.innerHeight || 700) - 300))
                },
                onMouseDown: (event) => event.stopPropagation()
              },
              h(
                'button',
                {
                  className: 'lw-ctx-item',
                  disabled: Boolean(childBlockedReason),
                  title: childBlockedReason || `在「${target.title || '（未命名）'}」下面新增下一级${addChild.level?.name ?? '节点'}`,
                  onClick: () => {
                    close3();
                    openAddNode(target);
                  }
                },
                '新增节点'
              ),
              childBlockedReason && !targetGenerated ? h('div', { className: 'lw-ctx-note' }, childBlockedReason) : null,
              !targetGenerated ? h(
                'button',
                {
                  className: 'lw-ctx-item',
                  title: '在选中节点正下方追加一个同级节点',
                  onClick: () => {
                    close3();
                    openAppendNode(target);
                  }
                },
                '追加节点'
              ) : null,
              h(
                'button',
                {
                  className: 'lw-ctx-item',
                  title: '选择已经讲到这个节点的班级；各班进度独立保存',
                  onClick: () => {
                    close3();
                    openMarkProgress(target);
                  }
                },
                '标记授课进度…'
              ),
              h(
                'button',
                {
                  className: 'lw-ctx-item',
                  title: target.keyPoint ? '取消后节点恢复普通显示' : '把节点标为重点，在结构树中突出显示',
                  onClick: () => {
                    close3();
                    void mutate('node', {
                      op: 'update',
                      nodeId: target.id,
                      patch: { keyPoint: !target.keyPoint }
                    });
                  }
                },
                target.keyPoint ? '★ 取消重点' : '☆ 标为重点'
              ),
              h('button', { className: 'lw-ctx-item', onClick: () => {
                close3();
                openRenameNode(target);
              } }, '重命名'),
              levels[levelIndex2]?.hours ? h(
                'button',
                { className: 'lw-ctx-item', onClick: () => {
                  close3();
                  openEditHours(target);
                } },
                `修改学时（当前 ${nodeHours(pack, target)}）`
              ) : null,
              h(
                'button',
                { className: 'lw-ctx-item', disabled: at2 <= 0, onClick: () => {
                  close3();
                  moveNode(target, 'up');
                } },
                '上移'
              ),
              h(
                'button',
                {
                  className: 'lw-ctx-item',
                  disabled: at2 < 0 || at2 >= siblings.length - 1,
                  onClick: () => {
                    close3();
                    moveNode(target, 'down');
                  }
                },
                '下移'
              ),
              h('div', { className: 'lw-ctx-sep' }),
              levels[levelIndex2]?.generated ? h('div', { className: 'lw-ctx-note' }, '课时由学时生成，改上级学时即可') : h(
                'button',
                { className: 'lw-ctx-item lw-ctx-danger', onClick: () => {
                  close3();
                  openRemoveNode(target);
                } },
                '删除'
              )
            )
          );
        })() : null,
        importOpen ? h(ImportDialog, {
          busy,
          call,
          courses: visibleCourses,
          onClose: () => setImportOpen(false),
          onImport: (payload) => doImport(payload),
          onBackup: (options) => doBackup(options),
          onQuickBackup: (options) => doQuickBackup(options)
        }) : null,
        creating ? h(CreateDialog, {
          packs: packList,
          onCancel: () => setCreating(false),
          onCreate: createCourse,
          onSavePack: async (pack2) => call('packsave', { pack: pack2 }),
          onLoadPack: async (id) => {
            const result = await call('pack', { packId: id });
            return result.ok ? result.data : null;
          }
        }) : null,
        dialog ? h(PromptDialog, { dialog, onClose: () => setDialog(null) }) : null,
        settingsOpen ? h(SettingsDialog, {
          tab: settingsTab,
          onTab: setSettingsTab,
          prefs,
          call,
          onPrefs: (patch) => setPrefs((current) => ({ ...current, ...patch })),
          onBackup: openBackup,
          onNotice: setNotice,
          onClose: () => setSettingsOpen(false)
        }) : null,
        guideOpen ? h(GuideDialog, {
          step: guideStep,
          onStep: setGuideStep,
          onClose: () => {
            setGuideOpen(false);
            setPrefs((current) => ({ ...current, guideSeen: true }));
          }
        }) : null,
        boardOpen && course ? h(Whiteboard, {
          courseId: course.id,
          call,
          onClose: () => setBoardOpen(false),
          onNotice: (value) => setNotice(value),
          onSaved: () => {
            void loadAssets();
            void refreshCourses();
          }
        }) : null,
        previewOpen && showTextbook && node ? h(TextbookPreview, {
          course,
          pack,
          node,
          classStates,
          onSelectNode: selectNode,
          onClose: () => setPreviewOpen(false),
          loadMedia
        }) : null
      ));
    }
    function Whiteboard({ courseId, call, onClose, onNotice, onSaved }) {
      const canvasRef = useRef(null);
      const wrapRef = useRef(null);
      const drawingRef = useRef(null);
      const historyRef = useRef([]);
      const indexRef = useRef(-1);
      const [tool, setTool] = useState('pen');
      const [color, setColor] = useState('#22272e');
      const [size, setSize] = useState(3);
      const [textSize, setTextSize] = useState(28);
      const [textValue, setTextValue] = useState('');
      const [textAt, setTextAt] = useState(null);
      const textCommittedRef = useRef(false);
      const [busy, setBusy] = useState(false);
      const closingRef = useRef(false);
      const onCloseRef = useRef(onClose);
      onCloseRef.current = onClose;
      const closeBoard = useCallback(() => {
        if (closingRef.current) return;
        closingRef.current = true;
        try {
          if (document.fullscreenElement && document.exitFullscreen) {
            Promise.resolve(document.exitFullscreen()).catch(() => {
            });
          }
        } catch {
        }
        onCloseRef.current?.();
      }, []);
      const [, setHistoryVersion] = useState(0);
      const snapshot = useCallback(() => {
        const canvas = canvasRef.current;
        return canvas ? canvas.toDataURL('image/png') : null;
      }, []);
      const pushHistory = useCallback(() => {
        const data = snapshot();
        if (!data) return;
        const history2 = historyRef.current.slice(0, indexRef.current + 1);
        history2.push(data);
        if (history2.length > 50) history2.shift();
        historyRef.current = history2;
        indexRef.current = history2.length - 1;
        setHistoryVersion((v) => v + 1);
      }, [snapshot]);
      const restore = useCallback((data) => {
        const canvas = canvasRef.current;
        if (!canvas || !data) return;
        const ctx = canvas.getContext('2d');
        const image = new Image();
        image.onload = () => {
          ctx.clearRect(0, 0, canvas.width, canvas.height);
          ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
        };
        image.src = data;
      }, []);
      useEffect(() => {
        const canvas = canvasRef.current;
        if (!canvas) return void 0;
        const rect = canvas.getBoundingClientRect();
        const dpr = window.devicePixelRatio || 1;
        canvas.width = Math.max(320, Math.round((rect.width || 1e3) * dpr));
        canvas.height = Math.max(200, Math.round((rect.height || 600) * dpr));
        const ctx = canvas.getContext('2d');
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        historyRef.current = [];
        indexRef.current = -1;
        pushHistory();
        return void 0;
      }, [pushHistory]);
      const fitCanvas = useCallback(
        () => requestAnimationFrame(() => {
          const canvas = canvasRef.current;
          if (!canvas) return;
          const rect = canvas.getBoundingClientRect();
          const dpr = window.devicePixelRatio || 1;
          const nextW = Math.max(320, Math.round((rect.width || 1e3) * dpr));
          const nextH = Math.max(200, Math.round((rect.height || 600) * dpr));
          if (canvas.width === nextW && canvas.height === nextH) return;
          const backup = document.createElement('canvas');
          backup.width = canvas.width;
          backup.height = canvas.height;
          backup.getContext('2d').drawImage(canvas, 0, 0);
          canvas.width = nextW;
          canvas.height = nextH;
          const ctx = canvas.getContext('2d');
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(0, 0, nextW, nextH);
          if (backup.width > 0 && backup.height > 0) ctx.drawImage(backup, 0, 0, nextW, nextH);
          ctx.lineCap = 'round';
          ctx.lineJoin = 'round';
        }),
        []
      );
      useEffect(() => {
        const frame = fitCanvas();
        const onFullscreenChange = () => {
          if (document.fullscreenElement) fitCanvas();
          else closeBoard();
        };
        document.addEventListener('fullscreenchange', onFullscreenChange);
        return () => {
          cancelAnimationFrame(frame);
          document.removeEventListener('fullscreenchange', onFullscreenChange);
        };
      }, [fitCanvas, closeBoard]);
      const point = (event) => {
        const canvas = canvasRef.current;
        const rect = canvas.getBoundingClientRect();
        return {
          x: (event.clientX - rect.left) / rect.width * canvas.width,
          y: (event.clientY - rect.top) / rect.height * canvas.height
        };
      };
      const strokeStyle = () => {
        const ctx = canvasRef.current.getContext('2d');
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.strokeStyle = color;
        ctx.fillStyle = color;
        ctx.lineWidth = size;
      };
      const onDown = (event) => {
        if (busy || textAt) return;
        event.currentTarget.setPointerCapture(event.pointerId);
        const p = point(event);
        if (tool === 'text') {
          textCommittedRef.current = false;
          setTextValue('');
          setTextAt(p);
          return;
        }
        const ctx = canvasRef.current.getContext('2d');
        strokeStyle();
        const baseData = ctx.getImageData(0, 0, canvasRef.current.width, canvasRef.current.height);
        drawingRef.current = { tool, start: p, last: p, base: baseData };
        if (tool === 'pen' || tool === 'eraser') {
          ctx.beginPath();
          ctx.moveTo(p.x, p.y);
        }
      };
      const onMove = (event) => {
        const draw = drawingRef.current;
        if (!draw) return;
        const canvas = canvasRef.current;
        const ctx = canvas.getContext('2d');
        const p = point(event);
        if (draw.tool === 'pen') {
          strokeStyle();
          ctx.lineTo(p.x, p.y);
          ctx.stroke();
        } else if (draw.tool === 'eraser') {
          ctx.save();
          ctx.strokeStyle = '#ffffff';
          ctx.lineWidth = Math.max(40, size * 12);
          ctx.beginPath();
          ctx.moveTo(draw.last.x, draw.last.y);
          ctx.lineTo(p.x, p.y);
          ctx.stroke();
          ctx.restore();
        } else {
          ctx.putImageData(draw.base, 0, 0);
          strokeStyle();
          const a = draw.start;
          if (draw.tool === 'line' || draw.tool === 'arrow') {
            ctx.beginPath();
            ctx.moveTo(a.x, a.y);
            ctx.lineTo(p.x, p.y);
            ctx.stroke();
            if (draw.tool === 'arrow') {
              const angle = Math.atan2(p.y - a.y, p.x - a.x);
              const head = Math.max(12, size * 4);
              ctx.beginPath();
              ctx.moveTo(p.x, p.y);
              ctx.lineTo(p.x - head * Math.cos(angle - Math.PI / 6), p.y - head * Math.sin(angle - Math.PI / 6));
              ctx.moveTo(p.x, p.y);
              ctx.lineTo(p.x - head * Math.cos(angle + Math.PI / 6), p.y - head * Math.sin(angle + Math.PI / 6));
              ctx.stroke();
            }
          } else if (draw.tool === 'rect') {
            ctx.strokeRect(a.x, a.y, p.x - a.x, p.y - a.y);
          } else if (draw.tool === 'ellipse') {
            ctx.beginPath();
            ctx.ellipse((a.x + p.x) / 2, (a.y + p.y) / 2, Math.abs(p.x - a.x) / 2, Math.abs(p.y - a.y) / 2, 0, 0, Math.PI * 2);
            ctx.stroke();
          } else if (draw.tool === 'triangle') {
            ctx.beginPath();
            ctx.moveTo((a.x + p.x) / 2, a.y);
            ctx.lineTo(p.x, p.y);
            ctx.lineTo(a.x, p.y);
            ctx.closePath();
            ctx.stroke();
          }
        }
        draw.last = p;
      };
      const onUp = () => {
        if (!drawingRef.current) return;
        drawingRef.current = null;
        pushHistory();
      };
      const onDoubleClick = (event) => {
        if (busy || textAt) return;
        const p = point(event);
        textCommittedRef.current = false;
        setTextValue('');
        setTextAt(p);
      };
      const commitText = () => {
        if (!textAt || textCommittedRef.current) return;
        textCommittedRef.current = true;
        const value = textValue.trim();
        setTextAt(null);
        if (!value) return;
        const ctx = canvasRef.current.getContext('2d');
        ctx.save();
        ctx.fillStyle = color;
        ctx.font = `600 ${textSize}px system-ui, -apple-system, Segoe UI, sans-serif`;
        ctx.textBaseline = 'top';
        ctx.fillText(value, textAt.x, textAt.y);
        ctx.restore();
        pushHistory();
      };
      const undo2 = () => {
        if (indexRef.current <= 0) return;
        indexRef.current -= 1;
        restore(historyRef.current[indexRef.current]);
        setHistoryVersion((v) => v + 1);
      };
      const redo2 = () => {
        if (indexRef.current >= historyRef.current.length - 1) return;
        indexRef.current += 1;
        restore(historyRef.current[indexRef.current]);
        setHistoryVersion((v) => v + 1);
      };
      const clear = () => {
        const canvas = canvasRef.current;
        const ctx = canvas.getContext('2d');
        ctx.save();
        ctx.globalCompositeOperation = 'source-over';
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.restore();
        pushHistory();
      };
      const save = async () => {
        if (textAt) commitText();
        const data = snapshot();
        if (!data || busy) return;
        setBusy(true);
        try {
          const base64 = data.slice(data.indexOf(',') + 1);
          const fileName = `白板-${(/* @__PURE__ */ new Date()).toISOString().slice(0, 10)}-${Date.now().toString(36)}.png`;
          const result = await call('mediaimport', { courseId, fileName, base64 });
          if (!result.ok) {
            onNotice?.({ text: `保存失败：${result.message ?? result.code}` });
            return;
          }
          onNotice?.({ text: `白板已保存到课程资料：${fileName}` });
          await onSaved?.();
        } finally {
          setBusy(false);
        }
      };
      const tools = [
        ['pen', '画笔', '✎'],
        ['line', '直线', '╱'],
        ['arrow', '箭头', '➜'],
        ['rect', '矩形', '▭'],
        ['ellipse', '椭圆', '◯'],
        ['triangle', '三角形', '△'],
        ['text', '文字', 'T'],
        ['eraser', '橡皮', '⌫']
      ];
      const colors = ['#22272e', '#d24726', '#2b6cb0', '#217346', '#a67c00', '#8b5cf6'];
      const canUndo = indexRef.current > 0;
      const canRedo = indexRef.current < historyRef.current.length - 1;
      const textPos = textAt ? (() => {
        const canvas = canvasRef.current;
        const stage = wrapRef.current;
        if (!canvas || !stage) return { left: '0px', top: '0px' };
        const canvasRect = canvas.getBoundingClientRect();
        const stageRect = stage.getBoundingClientRect();
        return {
          left: `${canvasRect.left - stageRect.left + textAt.x / (canvas.width || 1) * canvasRect.width}px`,
          top: `${canvasRect.top - stageRect.top + textAt.y / (canvas.height || 1) * canvasRect.height}px`
        };
      })() : null;
      return h(
        'div',
        { className: 'lw-mask', onMouseDown: closeBoard },
        h(
          'div',
          { className: 'lw-board', onMouseDown: (event) => event.stopPropagation() },
          h(
            'div',
            { className: 'lw-board-head' },
            h('div', { className: 'lw-board-title' }, '白板 · 本地板书'),
            h('span', { className: 'lw-board-sub' }, '画笔 / 形状 / 文字随手板书，保存后进入课程资料库'),
            h('span', { className: 'lw-grow' }),
            h(
              'div',
              { className: 'lw-board-actions' },
              h('button', { className: 'lw-board-act lw-board-act-close', title: '关闭白板（Esc）', onClick: closeBoard }, '×')
            )
          ),
          h(
            'div',
            { className: 'lw-board-bar' },
            ...tools.map(
              ([key, label, glyph]) => h(
                'button',
                {
                  key,
                  className: `lw-board-tool ${tool === key ? 'lw-board-tool-on' : ''}`,
                  title: label,
                  onClick: () => setTool(key)
                },
                h('span', { className: 'lw-board-glyph' }, glyph),
                h('span', null, label)
              )
            ),
            h('span', { className: 'lw-board-sep' }),
            ...colors.map(
              (c2) => h('button', {
                key: c2,
                className: `lw-board-color ${color === c2 ? 'lw-board-color-on' : ''}`,
                style: { background: c2 },
                title: '笔触颜色',
                onClick: () => setColor(c2)
              })
            ),
            h(
              'label',
              { className: 'lw-board-field' },
              '粗细',
              h('input', {
                type: 'range',
                min: 1,
                max: 16,
                value: size,
                onChange: (event) => setSize(Number(event.target.value))
              })
            ),
            h(
              'label',
              { className: 'lw-board-field' },
              '字号',
              h('input', {
                type: 'number',
                min: 12,
                max: 96,
                value: textSize,
                onChange: (event) => setTextSize(Math.min(96, Math.max(12, Number(event.target.value) || 28)))
              })
            )
          ),
          h(
            'div',
            { className: 'lw-board-stage', ref: wrapRef },
            h('canvas', {
              ref: canvasRef,
              className: 'lw-board-canvas',
              onPointerDown: onDown,
              onPointerMove: onMove,
              onPointerUp: onUp,
              onPointerCancel: onUp,
              onDoubleClick
            }),
            textAt ? h('input', {
              className: 'lw-board-text-input',
              style: {
                ...textPos,
                fontSize: `${textSize / (window.devicePixelRatio || 1)}px`,
                color
              },
              value: textValue,
              autoFocus: true,
              placeholder: '输入文字，回车确认',
              onChange: (event) => setTextValue(event.target.value),
              onKeyDown: (event) => {
                if (event.key === 'Enter') commitText();
                if (event.key === 'Escape') {
                  textCommittedRef.current = true;
                  setTextAt(null);
                }
              },
              onBlur: () => commitText()
            }) : null
          ),
          h(
            'div',
            { className: 'lw-board-foot' },
            h('button', { className: 'lw-btn lw-btn-compact', disabled: !canUndo, onClick: undo2 }, '撤销'),
            h('button', { className: 'lw-btn lw-btn-compact', disabled: !canRedo, onClick: redo2 }, '重做'),
            h('button', { className: 'lw-btn lw-btn-ghost lw-btn-compact', onClick: clear }, '清空'),
            h('span', { className: 'lw-board-grow' }),
            h('span', { className: 'lw-board-tip' }, '双击图形可加文字；保存后白板 PNG 会出现在课程资料库中'),
            h('button', { className: 'lw-btn lw-btn-ghost', onClick: closeBoard }, '关闭'),
            h(
              'button',
              { className: 'lw-btn lw-btn-solid', disabled: busy, onClick: () => void save() },
              busy ? '保存中…' : '保存到资料库'
            )
          )
        )
      );
    }
    function PromptDialog({ dialog, onClose }) {
      const [values, setValues] = useState(
        () => Object.fromEntries((dialog.fields ?? []).map((field) => [field.key, field.value ?? '']))
      );
      const submit = () => {
        dialog.onSubmit?.(values);
        onClose();
      };
      return h(
        'div',
        { className: 'lw-mask' },
        h(
          'div',
          { className: 'lw-modal', onClick: (event) => event.stopPropagation() },
          h(
            'div',
            { className: 'lw-modal-head' },
            h(
              'div',
              { style: { flex: 1, minWidth: 0 } },
              h('h3', null, dialog.title),
              dialog.hint ? h('div', { className: 'lw-modal-sub' }, dialog.hint) : null
            ),
            h('button', { className: 'lw-modal-close', title: '关闭', onClick: onClose }, '×')
          ),
          h(
            'div',
            { className: 'lw-modal-body' },
            dialog.coverPreview ? h(
              'div',
              { className: 'lw-cover-preview', style: { marginTop: 0, paddingTop: 0, borderTop: 0, marginBottom: 16 } },
              h(CourseCover, { name: values.name, className: 'lw-cover lw-cover-sm', badge: '原创' }),
              h(
                'div',
                null,
                h('div', { className: 'lw-pick-title' }, '课程封面'),
                h('div', { className: 'lw-pick-hint' }, '按课程名自动生成，改名后颜色和主题图标会跟着变。')
              )
            ) : null,
            (dialog.fields ?? []).length === 0 ? null : h(
              'div',
              {
                className: dialog.columns === 2 ? 'lw-form' : void 0,
                style: dialog.columns === 2 ? { marginTop: 0 } : void 0
              },
              (dialog.fields ?? []).map(
                (field, fieldIndex) => h(
                  'div',
                  {
                    key: field.key,
                    className: dialog.columns === 2 ? `lw-form-item ${field.wide ? 'lw-form-item-wide' : ''}` : 'lw-field',
                    style: dialog.columns === 2 ? void 0 : { padding: '10px 0 0' }
                  },
                  h('div', { className: 'lw-label' }, field.label),
                  field.type === 'checks' && Array.isArray(field.choices) ? h(
                    'div',
                    { className: 'lw-check-list' },
                    field.choices.map((choice) => {
                      const picked = Array.isArray(values[field.key]) ? values[field.key] : [];
                      return h(
                        'label',
                        { key: choice.value, className: 'lw-check-item' },
                        h('input', {
                          type: 'checkbox',
                          checked: picked.includes(choice.value),
                          onChange: (event) => setValues((current) => {
                            const before = Array.isArray(current[field.key]) ? current[field.key] : [];
                            const next = event.target.checked ? [.../* @__PURE__ */ new Set([...before, choice.value])] : before.filter((value) => value !== choice.value);
                            return { ...current, [field.key]: next };
                          })
                        }),
                        h('span', null, choice.label)
                      );
                    })
                  ) : Array.isArray(field.choices) ? h(
                    'select',
                    {
                      className: 'lw-input',
                      value: values[field.key] ?? '',
                      onChange: (event) => setValues((current) => ({ ...current, [field.key]: event.target.value }))
                    },
                    field.choices.map(
                      (choice) => h('option', { key: choice.value, value: choice.value }, choice.label)
                    )
                  ) : field.multiline ? h('textarea', {
                    className: 'lw-area',
                    rows: field.rows ?? 8,
                    value: values[field.key] ?? '',
                    placeholder: field.placeholder ?? '',
                    onChange: (event) => setValues((current) => ({ ...current, [field.key]: event.target.value }))
                  }) : Array.isArray(field.options) ? h(
                    'select',
                    {
                      className: 'lw-input',
                      value: values[field.key] ?? '',
                      onChange: (event) => setValues((current) => ({ ...current, [field.key]: event.target.value }))
                    },
                    field.options.map((option) => h('option', { key: option, value: option }, option))
                  ) : h('input', {
                    className: 'lw-input',
                    type: field.type ?? 'text',
                    autoFocus: fieldIndex === 0 && field.autoFocus !== false,
                    value: values[field.key] ?? '',
                    placeholder: field.placeholder ?? '',
                    onChange: (event) => setValues((current) => ({ ...current, [field.key]: event.target.value })),
                    onKeyDown: (event) => {
                      if (event.key === 'Enter') {
                        event.preventDefault();
                        submit();
                      }
                    }
                  })
                )
              )
            )
          ),
          h(
            'div',
            { className: 'lw-modal-foot' },
            h('div', { className: 'lw-grow' }),
            (dialog.extras ?? []).map(
              (extra, index) => h(
                'button',
                {
                  key: `extra-${index}`,
                  className: 'lw-btn lw-btn-ghost lw-btn-lg',
                  style: extra.danger ? { color: '#dc2626' } : void 0,
                  onClick: () => {
                    extra.onClick?.(values);
                    onClose();
                  }
                },
                extra.label
              )
            ),
            h('button', { className: 'lw-btn lw-btn-ghost lw-btn-lg', onClick: onClose }, '取消'),
            h(
              'button',
              {
                className: 'lw-btn lw-btn-solid lw-btn-lg',
                style: dialog.danger ? { background: '#dc2626', borderColor: '#dc2626' } : void 0,
                onClick: submit
              },
              dialog.confirm ?? '确定'
            )
          )
        )
      );
    }
    function PrintPreviewDialog({ doc, onClose, call, onNotice }) {
      const frameRef = useRef(null);
      const wanted = String(doc.fileName ?? doc.title ?? '打印文档').replace(/[\\/:*?"<>|]/g, '_').trim() || '打印文档';
      // The system print dialog only reads the top-level document title; keep
      // it pinned while the "系统打印" fallback is available.
      useEffect(() => {
        const original = document.title;
        const keep = () => {
          if (document.title !== wanted) document.title = wanted;
        };
        keep();
        const timer = setInterval(keep, 100);
        window.addEventListener('beforeprint', keep);
        return () => {
          clearInterval(timer);
          window.removeEventListener('beforeprint', keep);
          if (document.title === wanted) document.title = original;
        };
      }, [wanted]);
      const print = () => {
        const win = frameRef.current?.contentWindow;
        if (!win) return;
        document.title = wanted;
        win.focus();
        win.print();
      };
      const savePdf = () => {
        onNotice?.({ text: '正在生成 PDF…' });
        void (async () => {
          try {
            const result = await call('pdfsave', { html: doc.html, fileName: wanted });
            if (!result.ok) {
              onNotice?.({ text: `直接生成 PDF 失败：${result.message ?? result.code}，已打开系统打印窗口` });
              print();
              return;
            }
            const d = result.data ?? {};
            if (d.base64 && d.fileName) {
              const binary = atob(d.base64);
              const buffer = new Uint8Array(binary.length);
              for (let index = 0; index < binary.length; index += 1) buffer[index] = binary.charCodeAt(index);
              const url = URL.createObjectURL(new Blob([buffer], { type: 'application/pdf' }));
              const link = document.createElement('a');
              link.href = url;
              link.download = d.fileName;
              document.body.appendChild(link);
              link.click();
              link.remove();
              setTimeout(() => URL.revokeObjectURL(url), 4e3);
            }
            onNotice?.({ text: `已生成 PDF：${d.fileName ?? wanted}`, path: d.path });
          } catch (error2) {
            onNotice?.({ text: `生成 PDF 失败：${error2?.message ?? error2}` });
          }
        })();
      };
      return h(
        'div',
        { className: 'lw-print-mask', onMouseDown: onClose },
        h(
          'div',
          { className: 'lw-print-modal', onMouseDown: (event) => event.stopPropagation() },
          h(
            'div',
            { className: 'lw-print-head' },
            h('span', { style: { flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' } }, `打印 / 另存 PDF：${doc.title}`),
            h('button', { className: 'lw-btn lw-btn-ghost', onClick: onClose }, '关闭'),
            h('button', { className: 'lw-btn lw-btn-ghost', onClick: print }, '系统打印'),
            h('button', { className: 'lw-btn lw-btn-solid', onClick: savePdf }, '另存为 PDF')
          ),
          h('iframe', { ref: frameRef, className: 'lw-print-frame', title: '打印预览', srcDoc: doc.html })
        )
      );
    }
    const MEDIA_EXT = {
      image: ['png', 'jpg', 'jpeg', 'gif', 'webp', 'svg', 'bmp'],
      video: ['mp4', 'webm', 'mov', 'mkv', 'avi'],
      audio: ['mp3', 'wav', 'm4a', 'aac', 'ogg', 'flac']
    };
    const mediaKind = (filePath) => {
      const ext = String(filePath).slice(String(filePath).lastIndexOf('.') + 1).toLowerCase();
      for (const [kind, list] of Object.entries(MEDIA_EXT)) {
        if (list.includes(ext)) return kind;
      }
      return 'file';
    };
    const fileToBase64 = (file) => new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        const result = String(reader.result ?? '');
        resolve(result.slice(result.indexOf(',') + 1));
      };
      reader.onerror = () => reject(reader.error);
      reader.readAsDataURL(file);
    });
    const MEDIA_TYPE = {
      png: 'image/png',
      jpg: 'image/jpeg',
      jpeg: 'image/jpeg',
      gif: 'image/gif',
      webp: 'image/webp',
      svg: 'image/svg+xml',
      bmp: 'image/bmp',
      mp4: 'video/mp4',
      webm: 'video/webm',
      mov: 'video/quicktime',
      mkv: 'video/x-matroska',
      mp3: 'audio/mpeg',
      wav: 'audio/wav',
      m4a: 'audio/mp4',
      aac: 'audio/aac',
      ogg: 'audio/ogg',
      flac: 'audio/flac'
    };
    const mimeOf = (filePath) => {
      const ext = String(filePath).slice(String(filePath).lastIndexOf('.') + 1).toLowerCase();
      return MEDIA_TYPE[ext] ?? 'application/octet-stream';
    };
    function MediaSection({ node, media, loadMedia, onAdd, onRemove, onUpload, showActions = false }) {
      const [urls, setUrls] = useState({});
      const [failed, setFailed] = useState({});
      useEffect(() => {
        let alive = true;
        for (const item of media) {
          if (urls[item.path]) continue;
          loadMedia(item.path).then((url) => {
            if (!alive) return;
            if (url) setUrls((current) => current[item.path] ? current : { ...current, [item.path]: url });
            else setFailed((current) => ({ ...current, [item.path]: true }));
          });
        }
        return () => {
          alive = false;
        };
      }, [media, loadMedia]);
      return h(
        'div',
        { className: 'lw-media' },
        media.map(
          (item, index) => h(
            'div',
            { key: `${item.path}-${index}`, className: 'lw-media-item' },
            h(
              'div',
              { className: 'lw-media-head' },
              h('span', { className: 'lw-media-kind' }, { image: '图', video: '视频', audio: '音频', file: '文件' }[item.kind ?? mediaKind(item.path)] ?? '文件'),
              h('span', { className: 'lw-media-name', title: item.path }, item.caption || item.path.split(/[\\/]/).pop()),
              h('button', { className: 'lw-btn lw-btn-ghost', onClick: () => onRemove?.(node, index) }, '移除')
            ),
            urls[item.path] ? mediaKind(item.path) === 'image' ? h('img', { className: 'lw-media-img', src: urls[item.path], alt: item.caption ?? '' }) : mediaKind(item.path) === 'video' ? h('video', { className: 'lw-media-video', src: urls[item.path], controls: true }) : mediaKind(item.path) === 'audio' ? h('audio', { className: 'lw-media-audio', src: urls[item.path], controls: true }) : h('div', { className: 'lw-media-miss' }, item.path) : failed[item.path] ? h('div', { className: 'lw-media-miss' }, `无法读取：${item.path}`) : h('div', { className: 'lw-media-miss' }, '读取中…')
          )
        ),
        media.length === 0 && !showActions ? null : h(
          'div',
          { style: { display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 6 } },
          media.length === 0 ? h('span', { className: 'lw-count' }, '还没有素材') : null,
          showActions ? h(
            'span',
            { style: { display: 'flex', gap: 6 } },
            h('button', { className: 'lw-btn lw-btn-primary', onClick: () => onUpload?.(node) }, '+ 上传素材'),
            h('button', { className: 'lw-btn lw-btn-ghost', onClick: () => onAdd?.(node) }, '用路径引用')
          ) : null
        )
      );
    }
    const hueOf = (text2) => {
      let hash = 0;
      for (const char of String(text2 ?? '')) hash = (hash * 31 + char.codePointAt(0)) % 360;
      return hash;
    };
    // Well-separated hues (≥120° apart) so neighbouring course cards never
    // blend into the same green/blue gradient.
    const COVER_HUES = [216, 14, 150, 276, 38, 190, 334, 96];
    const coverSlotOf = (name) => hueOf(name) % COVER_HUES.length;
    const coverHuesFor = (names) => {
      const used = new Set();
      const map = new Map();
      for (const name of names) {
        let slot = coverSlotOf(name);
        while (used.has(slot)) slot = (slot + 1) % COVER_HUES.length;
        used.add(slot);
        map.set(name, COVER_HUES[slot]);
      }
      return map;
    };
    const COVER_SUBJECTS = [
      { key: 'code', label: '计算机', keywords: ['计算机', '程序', 'c语言', 'python', 'java', '前端', '后端', '网页', 'web', '数据库', '数据结构', '算法', '软件', '网络', '人工智能', '机器学习', '大数据', '物联网', '操作系统', '编译'] },
      { key: 'physics', label: '物理', keywords: ['物理', '力学', '电磁', '光学', '热学', '量子', '相对论', '声学', '天文'] },
      { key: 'chemistry', label: '化学', keywords: ['化学', '有机', '无机', '化工', '材料'] },
      { key: 'biology', label: '生物', keywords: ['生物', '植物', '动物', '细胞', '遗传', '生态', '微生物'] },
      { key: 'medicine', label: '医学', keywords: ['医学', '护理', '临床', '药理', '解剖', '生理', '病理', '中医', '药学'] },
      { key: 'math', label: '数学', keywords: ['数学', '高数', '微积分', '线性代数', '概率', '统计', '几何', '代数', '运筹'] },
      { key: 'language', label: '语言文学', keywords: ['英语', '语文', '语言', '写作', '文学', '翻译', '日语', '韩语', '法语', '德语', '俄语', '口语', '听说', '阅读', '应用文'] },
      { key: 'art', label: '艺术体育', keywords: ['艺术', '音乐', '美术', '绘画', '视觉', '平面设计', '产品设计', '环境设计', '服装设计', '动画', '舞蹈', '书法', '摄影', '体育', '运动', '健身', '声乐', '器乐', '雕塑', '影视', '戏剧', '戏曲'] },
      { key: 'business', label: '经济管理', keywords: ['经济', '管理', '会计', '财务', '金融', '营销', '市场', '商务', '贸易', '电商', '物流', '创业', '创新', '工商', '行政', '人力', '旅游', '酒店'] },
      { key: 'engineering', label: '工程技术', keywords: ['工程', '机械', '电子', '电路', '电工', '自动化', '控制', '建筑', '制图', '制造', '数控', '机电', '汽车', '能源', '土木', '测绘', '电气'] },
      { key: 'humanities', label: '人文社科', keywords: ['历史', '哲学', '法律', '法学', '思政', '道德', '马克思', '毛泽东', '思想', '政治', '军事', '职业', '劳动', '教育', '心理', '社会', '文化', '礼仪', '安全', '就业', '指导'] },
      { key: 'general', label: '', keywords: [] }
    ];
    const coverSubjectOf = (name) => {
      const text = String(name ?? '').toLowerCase();
      return COVER_SUBJECTS.find((item) => item.keywords.some((word) => text.includes(word))) ?? COVER_SUBJECTS[COVER_SUBJECTS.length - 1];
    };
    function CoverGlyph({ kind }) {
      const base = {
        viewBox: '0 0 24 24',
        fill: 'none',
        stroke: 'currentColor',
        strokeWidth: 1.55,
        strokeLinecap: 'round',
        strokeLinejoin: 'round',
        'aria-hidden': 'true',
        focusable: 'false'
      };
      if (kind === 'physics') {
        return h(
          'svg',
          base,
          h('circle', { cx: 12, cy: 12, r: 1.6, fill: 'currentColor', stroke: 'none' }),
          h('ellipse', { cx: 12, cy: 12, rx: 9.2, ry: 3.9 }),
          h('ellipse', { cx: 12, cy: 12, rx: 9.2, ry: 3.9, transform: 'rotate(60 12 12)' }),
          h('ellipse', { cx: 12, cy: 12, rx: 9.2, ry: 3.9, transform: 'rotate(120 12 12)' })
        );
      }
      if (kind === 'code') {
        return h(
          'svg',
          base,
          h('path', { d: 'M8.5 7.5 4 12l4.5 4.5M15.5 7.5 20 12l-4.5 4.5M13.6 5.5l-3.2 13' })
        );
      }
      if (kind === 'math') {
        return h(
          'svg',
          base,
          h('path', { d: 'M4 20h16M5 20V4' }),
          h('path', { d: 'M7 16c2.2-6.5 4.2-9.5 6-9.5 1.6 0 2.6 1.6 4 4.4 1 2 2 3 3.2 3' })
        );
      }
      if (kind === 'chemistry') {
        return h(
          'svg',
          base,
          h('path', { d: 'M9 3h6M10 3v6l-4.8 8.6A2 2 0 0 0 6.9 21h10.2a2 2 0 0 0 1.7-3.4L14 9V3' }),
          h('path', { d: 'M8.2 15h7.6' })
        );
      }
      if (kind === 'biology') {
        return h(
          'svg',
          base,
          h('path', { d: 'M5 19c.4-7.4 4.3-12.7 14-13 .3 8.7-4.2 13-11.6 13H5z' }),
          h('path', { d: 'M5 19c2.5-5.2 5.7-8 10.5-10' })
        );
      }
      if (kind === 'medicine') {
        return h(
          'svg',
          base,
          h('path', { d: 'M12 20.5S4.5 15.5 4.5 9.8A4.2 4.2 0 0 1 12 7a4.2 4.2 0 0 1 7.5 2.8c0 5.7-7.5 10.7-7.5 10.7z' }),
          h('path', { d: 'M7 12h2.5l1.5-2.4 2 4 1.4-2.1H17' })
        );
      }
      if (kind === 'language') {
        return h(
          'svg',
          base,
          h('path', { d: 'M4 5.5h16V16H9.5L4 20V5.5z' }),
          h('path', { d: 'M8 9h8M8 12.5h5' })
        );
      }
      if (kind === 'art') {
        return h(
          'svg',
          base,
          h('path', { d: 'M12 3.5a8.5 8.5 0 1 0 0 17c1.2 0 1.7-.8 1.7-1.6 0-1.2-.8-1.6-.8-2.4 0-.9.7-1.5 1.7-1.5h1.9a3.5 3.5 0 0 0 3.5-3.5c0-4.4-3.5-8-8-8z' }),
          h('circle', { cx: 8.5, cy: 10, r: .9, fill: 'currentColor', stroke: 'none' }),
          h('circle', { cx: 11.5, cy: 7.8, r: .9, fill: 'currentColor', stroke: 'none' }),
          h('circle', { cx: 15, cy: 9.2, r: .9, fill: 'currentColor', stroke: 'none' }),
          h('circle', { cx: 8.8, cy: 13.5, r: .9, fill: 'currentColor', stroke: 'none' })
        );
      }
      if (kind === 'business') {
        return h(
          'svg',
          base,
          h('path', { d: 'M4 20h16M7 17v-5M12 17V7M17 17v-8' }),
          h('path', { d: 'M6.5 8.5 12 5l4.5 2' })
        );
      }
      if (kind === 'engineering') {
        return h(
          'svg',
          base,
          h('rect', { x: 6.5, y: 6.5, width: 11, height: 11, rx: 2 }),
          h('rect', { x: 10, y: 10, width: 4, height: 4, rx: .8 }),
          h('path', { d: 'M9 3v3.5M15 3v3.5M9 21v-3.5M15 21v-3.5M3 9h3.5M3 15h3.5M21 9h-3.5M21 15h-3.5' })
        );
      }
      if (kind === 'humanities') {
        return h(
          'svg',
          base,
          h('path', { d: 'M4 9.5 12 4l8 5.5M5.5 9.5h13M6.5 10v7M10 10v7M14 10v7M17.5 10v7M4 20h16' })
        );
      }
      return h(
        'svg',
        base,
        h('path', { d: 'M12 6.5C10 5 7.8 4.4 4.5 4.5v13c3.3-.1 5.5.5 7.5 2 2-1.5 4.2-2.1 7.5-2v-13c-3.3-.1-5.5.5-7.5 2z' }),
        h('path', { d: 'M12 6.5v13' })
      );
    }
    function CourseCover({ name, hue: hueProp, className = 'lw-cover', badge, badgeClassName, badgeTitle, onClick }) {
      const raw = name == null ? '' : String(name);
      const title = raw.trim() || '课';
      const hue = hueProp ?? COVER_HUES[coverSlotOf(title)];
      const subject = coverSubjectOf(title);
      return h(
        'div',
        {
          className,
          onClick,
          style: {
            background: `linear-gradient(135deg, hsl(${hue} 58% 54%), hsl(${(hue + 36) % 360} 64% 38%))`
          }
        },
        h('span', { className: 'lw-cover-mark', 'aria-hidden': 'true' }, h(CoverGlyph, { kind: subject.key })),
        subject.label ? h('span', { className: 'lw-cover-tag' }, subject.label) : null,
        badge ? h(
          'span',
          {
            className: badgeClassName ? `lw-cover-badge ${badgeClassName}` : 'lw-cover-badge',
            title: badgeTitle
          },
          h('i', null, badge)
        ) : null
      );
    }
    const semesterOptions = () => {
      const now = /* @__PURE__ */ new Date();
      const current = now.getMonth() >= 7 ? now.getFullYear() : now.getFullYear() - 1;
      const list = [];
      for (let offset = -2; offset <= 2; offset += 1) {
        const year = current + offset;
        list.push(`${year}-${year + 1}第一学期`, `${year}-${year + 1}第二学期`);
      }
      return list;
    };
    const termFromStartDate = (value) => {
      if (!value || !/^\d{4}-\d{2}-\d{2}/.test(value)) return '';
      const year = Number(value.slice(0, 4));
      const month = Number(value.slice(5, 7));
      const first2 = month >= 8;
      const startYear = first2 ? year : year - 1;
      return `${startYear}-${startYear + 1}${first2 ? '第一学期' : '第二学期'}`;
    };
    const buildCustomPack = (levelNames, template) => {
      const names = levelNames.map((name) => name.trim()).filter(Boolean);
      if (names.length < 2) return null;
      let seed = 0;
      for (const char of names.join('/')) seed = (seed * 31 + char.codePointAt(0)) % 1000003;
      const keys2 = names.map((_, index) => `level${index + 1}`);
      const last = names.length - 1;
      const sectionsOf = (key) => {
        const found2 = (template?.artifacts ?? []).find((artifact) => artifact.key === key);
        return found2 ? found2.sections : [];
      };
      return {
        id: `custom-${seed}`,
        name: names.join(' → '),
        version: '1.0.0',
        description: '自定义结构',
        levels: names.map((name, index) => ({
          key: keys2[index],
          name,
          plural: name,
          hours: index === last - 1,
          ...index === last ? { generated: 'from-parent-hours' } : {}
        })),
        courseFields: [
          { key: 'name', name: '课程名称', type: 'text', required: true },
          { key: 'teacher', name: '课程教师', type: 'text' },
          { key: 'school', name: '所属单位', type: 'text' },
          { key: 'department', name: '所属院系', type: 'text' },
          { key: 'level', name: '面向层次', type: 'select', options: LEVEL_OPTIONS },
          { key: 'term', name: '选择学期', type: 'text', required: true },
          { key: 'credits', name: '学分', type: 'text' }
        ],
        obe: { enabled: true, objectiveKinds: ['知识', '能力', '素质'], requireAssessment: true },
        hours: { lessonsPerHour: 1, rounding: 'round' },
        artifacts: [
          { ...template?.artifacts?.find((a) => a.key === 'plan') ?? { key: 'plan', name: '教学实施方案' }, scope: 'course', count: 'one', sections: sectionsOf('plan') },
          { ...template?.artifacts?.find((a) => a.key === 'taskbook') ?? { key: 'taskbook', name: '任务书' }, scope: keys2[last - 1], count: 'per-node', sections: sectionsOf('taskbook') },
          { ...template?.artifacts?.find((a) => a.key === 'lessonplan') ?? { key: 'lessonplan', name: '教案' }, scope: keys2[last], count: 'per-node', sections: sectionsOf('lessonplan') },
          { ...template?.artifacts?.find((a) => a.key === 'case') ?? { key: 'case', name: '案例' }, scope: keys2[Math.max(0, last - 1)], count: 'many', sections: sectionsOf('case') }
        ]
      };
    };
    const HOME_PAGE_SIZE = 10;
    function Gallery({ courses, onOpen, onPin, onEdit, onDelete, onVersions, onBackupCourse, openingId }) {
      const [menu, setMenu] = useState(null);
      const [page, setPage] = useState(0);
      const pageSize = HOME_PAGE_SIZE;
      const totalPages = Math.max(1, Math.ceil(courses.length / pageSize));
      const current = Math.min(page, totalPages - 1);
      const visible = courses.slice(current * pageSize, (current + 1) * pageSize);
      if (courses.length === 0) {
        return h('div', { className: 'lw-gallery' }, h('div', { className: 'lw-empty-block' }, '没有匹配的课程'));
      }
      return h(
        'div',
        { className: 'lw-gallery' },
        menu ? h('div', { className: 'lw-menu-mask', onClick: () => setMenu(null) }) : null,
        menu ? (() => {
          const entry = courses.find((item) => item.id === menu.id);
          if (!entry) return null;
          const row = (label, run3, danger) => h(
            'button',
            {
              className: danger ? 'lw-menu-item lw-menu-danger' : 'lw-menu-item',
              onClick: () => {
                setMenu(null);
                run3();
              }
            },
            label
          );
          const width = window.innerWidth || 1200;
          const height = window.innerHeight || 800;
          const gap = 6;
          const top = Math.max(8, Math.min(menu.bottom + gap, height - 220));
          const right = Math.max(8, Math.min(width - menu.right, width - 160));
          return h(
            'div',
            { className: 'lw-menu', style: { position: 'fixed', top, right, left: 'auto', width: 'max-content', minWidth: 0, zIndex: 2147483e3 } },
            row(entry.pinned ? '取消置顶' : '置顶到最前', () => onPin?.(entry)),
            row('编辑信息', () => onEdit?.(entry)),
            row('版本历史', () => onVersions?.(entry)),
            row('导出教师版课程包', () => onBackupCourse?.(entry)),
            row('导出学生版课程包', () => onBackupCourse?.(entry, true)),
            row('删除课程', () => onDelete?.(entry), true)
          );
        })() : null,
        h(
          'div',
          { className: 'lw-home-grid' },
          (() => {
            const coverHues = coverHuesFor(visible.map((entry) => entry.name));
            return visible.map((entry) => {
            const status = entry.pinned ? { text: '置顶', cls: 'lw-course-status-pinned' } : entry.origin ? { text: '采用', cls: 'lw-course-status-adopted' } : null;
            const meta = [
              { icon: 'calendar', text: entry.term || '未定学期', title: '学期' },
              { icon: 'grid', text: `${entry.units ?? 0} 单元`, title: '单元数' },
              { icon: 'task', text: `${entry.hours ?? entry.lessons ?? 0} 课时`, title: '课程总学时' },
              { icon: 'file', text: `${entry.materials ?? 0} 份资料`, title: '资料库文件数' }
            ];
            return h(
              'div',
              {
                key: entry.id,
                className: `lw-course ${menu?.id === entry.id ? 'lw-course-menu-open' : ''} ${openingId === entry.id ? 'lw-course-opening' : ''}`,
                onClick: () => onOpen(entry.id)
              },
              h(
                'div',
                { className: 'lw-home-cover-wrap' },
                h(CourseCover, {
                  name: entry.name,
                  hue: coverHues.get(entry.name),
                  className: 'lw-cover lw-cover-card',
                  badge: entry.origin ? '采用' : '原创',
                  badgeClassName: entry.origin ? 'lw-cover-badge-adopted' : '',
                  badgeTitle: entry.origin ? `采用自：${entry.origin.name || entry.origin.from || '共享课程'}${entry.origin.teacher ? `（${entry.origin.teacher}）` : ''}` : entry.pinned ? '原创 · 置顶' : '自建原创'
                }),
                h('button', {
                  className: 'lw-course-start',
                  type: 'button'
                }, openingId === entry.id ? '正在打开…' : '开始备课')
              ),
              h(
                'div',
                { className: 'lw-course-body' },
                h(
                  'div',
                  { className: 'lw-course-titlerow' },
                  h('div', { className: 'lw-course-name' }, entry.name || entry.id),
                  status ? h('span', { className: `lw-course-status ${status.cls}` }, status.text) : null,
                  h(
                    'div',
                    { className: 'lw-menu-wrap', onClick: (event) => event.stopPropagation() },
                    h(
                      'button',
                      {
                        className: 'lw-more',
                        title: '更多操作：置顶、编辑信息、版本历史、导出、删除',
                        'aria-label': '更多操作',
                        'aria-haspopup': 'menu',
                        'aria-expanded': menu?.id === entry.id ? 'true' : 'false',
                        onClick: (event) => {
                          const rect = event.currentTarget.getBoundingClientRect();
                          setMenu(
                            menu?.id === entry.id ? null : { id: entry.id, right: rect.right, bottom: rect.bottom }
                          );
                        }
                      },
                      '管理',
                      h('span', { className: 'lw-more-caret', 'aria-hidden': 'true' }, h(LibIcon, { name: 'chevronDown', size: 12, strokeWidth: 2.4 }))
                    )
                  )
                ),
                h(
                  'div',
                  { className: 'lw-course-meta' },
                  meta.map((item) => h(
                    'span',
                    { key: item.icon, className: 'lw-course-meta-item', title: item.title },
                    h(LibIcon, { name: item.icon, size: 12 }),
                    item.text
                  )),
                  entry.origin ? h(
                    'span',
                    {
                      className: 'lw-course-meta-item lw-chip-origin',
                      title: `采用自 ${entry.origin.name || entry.origin.from || '共享课程'}${entry.origin.teacher ? ` · ${entry.origin.teacher}` : ''}${entry.origin.adoptedAt ? ` · ${String(entry.origin.adoptedAt).slice(0, 10)}` : ''}`
                    },
                    h(LibIcon, { name: 'tag', size: 12 }),
                    `采用·${entry.origin.name || entry.origin.teacher || '共享'}`
                  ) : null
                )
              )
            );
            });
          })()
        ),
        courses.length > pageSize ? h(
          'div',
          { className: 'lw-pager lw-pager-bottom lw-home-pager' },
          h('button', { className: 'lw-page', disabled: current === 0, onClick: () => {
            setMenu(null);
            setPage(current - 1);
          } }, '上一页'),
          h('span', { className: 'lw-count lw-page-now' }, `第 ${current + 1} / ${totalPages} 页`),
          h('button', { className: 'lw-page', disabled: current >= totalPages - 1, onClick: () => {
            setMenu(null);
            setPage(current + 1);
          } }, '下一页')
        ) : null
      );
    }
    function Home({ call, onNotice, onOpenPackage, onAdoptPackage, courses, query, onQuery, onOpen, onNew, onTrash, onBackup, canNew, connecting, onPin, onEdit, onDelete, onVersions, onBackupCourse, onOpenSettings, onOpenGuide, openingId }) {
      const [tab, setTab] = useState('teach');
      const [sortBy, setSortBy] = useState('updated');
      const [filterBy, setFilterBy] = useState('all');
      const shown = useMemo(() => {
        let list = (Array.isArray(courses) ? courses : []).filter((entry) =>
          filterBy === 'original' ? !entry.origin
            : filterBy === 'adopted' ? Boolean(entry.origin)
            : filterBy === 'pinned' ? Boolean(entry.pinned)
            : true
        );
        if (sortBy === 'name') list = [...list].sort((a, b) => String(a.name || '').localeCompare(String(b.name || ''), 'zh-CN'));
        else if (sortBy === 'hours') list = [...list].sort((a, b) => (b.hours ?? b.lessons ?? 0) - (a.hours ?? a.lessons ?? 0));
        else if (sortBy === 'materials') list = [...list].sort((a, b) => (b.materials ?? 0) - (a.materials ?? 0));
        return list;
      }, [courses, sortBy, filterBy]);
      const guide = h(
        'div',
        { className: 'lw-home-guide' },
        h(
          'div',
          { className: 'lw-home-guide-card' },
          h('div', { className: 'lw-home-guide-head' }, h(LibIcon, { name: 'task', size: 14 }), '最近动态'),
          h(
            'div',
            { className: 'lw-home-guide-list' },
            (courses ?? []).slice(0, 3).map((entry) => h(
              'button',
              {
                key: entry.id,
                className: `lw-home-guide-link ${openingId === entry.id ? 'lw-home-guide-link-opening' : ''}`,
                title: `${entry.name || entry.id} · ${entry.term || '未定学期'} · ${entry.units ?? 0} 单元`,
                onClick: () => onOpen(entry.id)
              },
              `${entry.name || entry.id} · ${entry.units ?? 0} 单元 · ${entry.hours ?? entry.lessons ?? 0} 课时`
            )),
            (courses ?? []).length === 0 ? h('div', { className: 'lw-count' }, '还没有课程动态，先建一门课吧。') : null
          )
        ),
        h(
          'div',
          { className: 'lw-home-guide-card' },
          h('div', { className: 'lw-home-guide-head' }, h(LibIcon, { name: 'help', size: 14 }), '快速上手'),
          h(
            'div',
            { className: 'lw-home-guide-list' },
            h('button', { className: 'lw-home-guide-link', onClick: onOpenGuide }, '打开 8 步上手引导'),
            h('button', { className: 'lw-home-guide-link', onClick: onNew, disabled: !canNew }, '新建一门课程'),
            h('button', { className: 'lw-home-guide-link', onClick: onBackup }, '备份 / 恢复与迁移')
          )
        ),
        h(
          'div',
          { className: 'lw-home-guide-card' },
          h('div', { className: 'lw-home-guide-head' }, h(LibIcon, { name: 'backup', size: 14 }), '导入课程'),
          h(
            'div',
            { className: 'lw-home-guide-list' },
            h('button', { className: 'lw-home-guide-link', onClick: () => setTab('learn') }, '导入同事的共享课程包'),
            h('button', { className: 'lw-home-guide-link', onClick: onBackup }, '从加密备份包恢复课程')
          )
        )
      );
      return h(
        'div',
        { className: 'lw-home' },
        h(
          'div',
          { className: 'lw-home-top' },
          h(
            'div',
            { className: 'lw-home-logo' },
            h('span', { className: 'lw-brand-mark' }, h(PodiumMark, { size: 21 })),
            h(
              'div',
              null,
              h('div', { className: 'lw-brand-name' }, '三尺讲台'),
              h('div', { className: 'lw-brand-sub' }, '教师的本地备课工作台')
            )
          ),
          h('input', {
            className: 'lw-search lw-home-search',
            placeholder: '搜索课程…',
            value: query,
            onChange: (event) => onQuery(event.target.value)
          }),
          h(
            'div',
            { className: 'lw-home-actions' },
            h('button', { className: 'lw-btn lw-btn-home-primary', onClick: onNew, disabled: !canNew }, h(LibIcon, { name: 'plus', size: 13 }), '新建课程'),
            h('button', { className: 'lw-btn lw-btn-backup', onClick: onBackup, title: '把工作台打包备份，或从备份文件恢复课程' }, h(LibIcon, { name: 'backup', size: 13 }), '备份 / 恢复'),
            h(
              'div',
              { className: 'lw-home-icon-group' },
              h('button', { className: 'lw-home-iconbtn', onClick: onTrash, title: '回收站：删除的课程保留 30 天', 'aria-label': '回收站' }, h(LibIcon, { name: 'trash', size: 15 })),
              h('button', { className: 'lw-home-iconbtn', onClick: onOpenGuide, title: '打开三尺讲台上手引导', 'aria-label': '上手引导' }, h(LibIcon, { name: 'help', size: 15 })),
              h('button', { className: 'lw-home-iconbtn', onClick: onOpenSettings, title: '设置：主题、安全、备份等偏好', 'aria-label': '设置' }, h(LibIcon, { name: 'settings', size: 15 }))
            )
          )
        ),
        h(
          'div',
          { className: 'lw-home-sub' },
          h(
            'div',
            { className: 'lw-home-subtabs' },
            [
              ['teach', '我的课程', '自己编的 + 采用同事的，都是我的课，可直接编辑上课'],
              ['learn', '共享课程', '同事分享、还没采用的参考课程包，采用后成为我的课']
            ].map(
              ([key, label, hint]) => h(
                'button',
                { key, title: hint, className: `lw-tab ${tab === key ? 'lw-tab-on' : ''}`, onClick: () => setTab(key) },
                label
              )
            )
          ),
          h('span', { className: 'lw-home-subhint' }, tab === 'teach' ? '自己编的 + 采用同事的，都能直接上课' : '同事发来、还没采用的参考课程包，点「采用」成为我的课'),
          h(
            'div',
            { className: 'lw-home-subtools' },
            tab === 'teach' ? h(
              'select',
              {
                className: 'lw-home-select',
                'aria-label': '筛选课程',
                title: '按来源筛选课程',
                value: filterBy,
                onChange: (event) => setFilterBy(event.target.value)
              },
              h('option', { value: 'all' }, '全部课程'),
              h('option', { value: 'original' }, '原创'),
              h('option', { value: 'adopted' }, '采用'),
              h('option', { value: 'pinned' }, '置顶')
            ) : null,
            tab === 'teach' ? h(
              'select',
              {
                className: 'lw-home-select',
                'aria-label': '排序课程',
                title: '课程排序方式',
                value: sortBy,
                onChange: (event) => setSortBy(event.target.value)
              },
              h('option', { value: 'updated' }, '最近更新'),
              h('option', { value: 'name' }, '按名称'),
              h('option', { value: 'hours' }, '按课时'),
              h('option', { value: 'materials' }, '按资料数')
            ) : null,
            tab === 'learn' ? h(
              'button',
              {
                className: 'lw-btn lw-btn-primary lw-btn-compact',
                onClick: () => document.getElementById('lw-import-file')?.click()
              },
              '导入课程包'
            ) : null
          )
        ),
        h(
          'div',
          { className: 'lw-home-body' },
          tab === 'teach' ? h(
            'div',
            null,
            shown.length > 0 ? h(Gallery, { courses: shown, onOpen, onPin, onEdit, onDelete, onVersions, onBackupCourse, openingId }) : h(
              'div',
              { className: 'lw-gallery' },
              h(
                'div',
                { className: 'lw-learn-empty' },
                h('div', { className: 'lw-welcome-mark' }, h(PodiumMark, { size: 26 })),
                h('div', { className: 'lw-welcome-title' }, courses.length > 0 ? '没有符合筛选条件的课程' : '还没有课程'),
                h(
                  'div',
                  { className: 'lw-welcome-sub' },
                  courses.length > 0 ? '换一个筛选条件，或清空搜索关键词再看。' : '选一个规范包建课：章节、课时与四类材料都会按它的形状长出来。'
                ),
                h(
                  'div',
                  { style: { marginTop: 18 } },
                  h('button', { className: 'lw-btn lw-btn-primary', onClick: onNew, disabled: !canNew }, '新建课程')
                )
              )
            ),
            shown.length <= HOME_PAGE_SIZE ? guide : null
          ) : h(ImportedPackages, { call, onNotice: onNotice ?? (() => {
          }), onOpenPackage: onOpenPackage ?? null, onAdopt: onAdoptPackage ?? null }),
          connecting ? h('div', { className: 'lw-pick-hint', style: { textAlign: 'center', marginTop: 8 } }, '（正在连接当前会话…）') : null
        )
      );
    }
    const escapeHtml2 = (text2) => String(text2 ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    const textToHtml2 = (text2) => String(text2 ?? '').split(/\n{2,}/).map((block) => `<p>${escapeHtml2(block).replace(/\n/g, '<br>')}</p>`).join('');
    function ImportedPackages({ call, onNotice, onOpenPackage, onAdopt }) {
      const [items, setItems] = useState(null);
      const [page, setPage] = useState(0);
      const [busy, setBusy] = useState(false);
      const [detail, setDetail] = useState(null);
      const [nodeId, setNodeId] = useState(null);
      const [password, setPassword] = useState('');
      const [needPassword, setNeedPassword] = useState('');
      const [dragOverShared, setDragOverShared] = useState(false);
      const inputRef = useRef(null);
      const pwdInputRef = useRef(null);
      const pulseSharedPassword = ({ error = false, select = false } = {}) => {
        const focus2 = () => {
          const input = pwdInputRef.current;
          if (!input) return;
          input.focus();
          if (select && input.value && typeof input.select === 'function') input.select();
          input.scrollIntoView?.({ block: 'center', behavior: 'smooth' });
          const rgb = error ? '220,38,38' : '37,99,235';
          input.animate?.(
            [
              { boxShadow: `0 0 0 0 rgba(${rgb},.42)` },
              { boxShadow: `0 0 0 9px rgba(${rgb},0)` }
            ],
            { duration: 650, easing: 'ease-out' }
          );
        };
        focus2();
        window.setTimeout(focus2, 60);
      };
      const focusSharedPassword = () => pulseSharedPassword({ error: true, select: true });
      const lightSharedPassword = () => pulseSharedPassword({ error: false });
      const load = async () => {
        const result = await call('importedlist', {});
        if (result.ok) setItems(result.data.items ?? []);
        else setItems([]);
      };
      useEffect(() => {
        void load();
      }, []);
      const pick = () => {
        lightSharedPassword();
        inputRef.current?.click();
      };
      const pendingRef = useRef(null);
      const importFile = async (file, pwd) => {
        setBusy(true);
        try {
          const base64 = await new Promise((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = () => resolve(String(reader.result ?? '').split(',')[1] ?? '');
            reader.onerror = () => reject(reader.error ?? new Error('读取文件失败'));
            reader.readAsDataURL(file);
          });
          const result = await call('importedimport', { fileName: file.name, archiveBase64: base64, password: pwd || void 0 });
          if (!result.ok) {
            if (result.code === 'password-required' || result.code === 'password-wrong') {
              pendingRef.current = file;
              setNeedPassword(
                result.code === 'password-wrong' ? '密码不正确，请重新输入导出时设置的密码' : '备份包已加密，请输入导出时设置的密码'
              );
              focusSharedPassword();
              return;
            }
            onNotice({ text: result.message ?? '导入失败' });
            return;
          }
          pendingRef.current = null;
          setNeedPassword('');
          setPassword('');
          const packs = result.data.packages ?? [];
          const brief = packs.filter((p) => p.version != null).map((p) => `${p.name} 第 ${p.version} 版（+${p.added} ~${p.updated} -${p.removed}）`).join('；');
          onNotice({ text: `已导入 ${result.data.imported} 门课程包${brief ? `：${brief}` : ''}` });
          await load();
        } catch (error) {
          onNotice({ text: `导入失败：${error?.message ?? error}` });
        } finally {
          setBusy(false);
          if (inputRef.current) inputRef.current.value = '';
          await load();
        }
      };
      const upload = (file) => {
        if (!file) return;
        pendingRef.current = null;
        setNeedPassword('');
        lightSharedPassword();
        void importFile(file, password);
      };
      const retryWithPassword = () => {
        const file = pendingRef.current;
        if (!file || !password) return;
        void importFile(file, password);
      };
      const dragHasFiles = (event) => {
        const types = event.dataTransfer?.types;
        if (!types) return true;
        return Array.from(types).includes('Files');
      };
      const sharedDragEnter = (event) => {
        if (!dragHasFiles(event)) return;
        event.preventDefault();
        event.stopPropagation();
        if (!busy) setDragOverShared(true);
      };
      const sharedDragOver = (event) => {
        if (!dragHasFiles(event)) return;
        event.preventDefault();
        event.stopPropagation();
        if (event.dataTransfer) event.dataTransfer.dropEffect = 'copy';
        if (!busy && !dragOverShared) setDragOverShared(true);
      };
      const sharedDragLeave = (event) => {
        if (!dragHasFiles(event)) return;
        event.preventDefault();
        event.stopPropagation();
        if (!event.currentTarget.contains(event.relatedTarget)) setDragOverShared(false);
      };
      const sharedDrop = (event) => {
        if (!dragHasFiles(event)) return;
        event.preventDefault();
        event.stopPropagation();
        setDragOverShared(false);
        if (busy) return;
        const dropped = event.dataTransfer && event.dataTransfer.files && event.dataTransfer.files[0];
        if (dropped) upload(dropped);
      };
      const open2 = async (item) => {
        if (onOpenPackage) {
          onOpenPackage(item);
          return;
        }
        try {
          const result = await call('importedget', { importedId: item.id });
          if (!result.ok) {
            onNotice({ text: result.message ?? '打不开这个课程包' });
            return;
          }
          setDetail(result.data.course);
          setNodeId(result.data.course.nodes?.[0]?.id ?? null);
        } catch (error) {
          onNotice({ text: `打不开：${error?.message ?? error}` });
        }
      };
      const remove = async (item) => {
        try {
          const result = await call('importeddelete', { importedId: item.id });
          if (!result.ok) {
            onNotice({ text: result.message ?? '移除失败' });
            return;
          }
          onNotice({ text: `已移除「${item.name}」` });
        } finally {
          await load();
        }
      };
      const fileInput = h('input', {
        id: 'lw-import-file',
        ref: inputRef,
        type: 'file',
        accept: '.dshbak',
        style: { display: 'none' },
        onChange: (event) => upload(event.target.files?.[0])
      });
      const passwordField = h(
        'div',
        { className: `lw-import-pwd-box ${needPassword ? 'lw-import-pwd-box-alert' : ''}` },
        h(
          'div',
          { className: 'lw-import-pwd-head' },
          h('span', null, '解密密码'),
          h(
            'span',
            { className: `lw-import-pwd-tag ${needPassword ? 'lw-import-pwd-tag-alert' : ''}` },
            needPassword ? '必填' : '备份包必填'
          )
        ),
        needPassword ? h('div', { className: 'lw-import-pwd-hint' }, needPassword) : null,
        h(
          'div',
          { className: 'lw-import-pwd' },
          h('input', {
            ref: pwdInputRef,
            type: 'password',
            className: `lw-import-pwd-input ${needPassword ? 'lw-import-pwd-alert' : 'lw-import-pwd-lit'}`,
            value: password,
            placeholder: '请输入导出时设置的解密密码',
            'aria-invalid': needPassword ? 'true' : void 0,
            onChange: (event) => setPassword(event.target.value),
            onKeyDown: (event) => {
              if (event.key === 'Enter' && needPassword) retryWithPassword();
            }
          }),
          needPassword && pendingRef.current ? h('button', { className: 'lw-btn lw-btn-primary lw-btn-compact', disabled: busy || !password, onClick: retryWithPassword }, '用密码重试') : null
        )
      );
      const [tab, setTab] = useState('overview');
      const [pack, setPack] = useState(null);
      const [assets, setAssets] = useState([]);
      useEffect(() => {
        if (!detail) return;
        setTab('overview');
        void (async () => {
          const packId = detail.packId;
          if (packId) {
            const result = await call('pack', { packId });
            if (result.ok) setPack(result.data);
          }
          const listed = await call('importedassets', { importedId: detail.id });
          if (listed.ok) setAssets(listed.data ?? []);
        })();
      }, [detail?.id]);
      if (detail) {
        const flat = [];
        const flatNumbers = nodeNumbers(detail.nodes ?? []);
        const walk = (nodes, depth) => {
          for (const node of nodes ?? []) {
            flat.push({ node, depth, number: flatNumbers.get(node.id) ?? '' });
            walk(node.children, depth + 1);
          }
        };
        walk(detail.nodes, 0);
        const active = flat.find((entry) => entry.node.id === nodeId)?.node ?? null;
        const readOnly = () => onNotice({ text: '这是同事分享的参考包，打开只是查看；点「采用」复制成「我的课程」后即可编辑。' });
        const readonlyMutate = async () => {
          readOnly();
          return null;
        };
        const body = (() => {
          if (tab === 'overview') {
            return h(Overview, {
              course: detail,
              pack,
              progress: null,
              readOnly: true,
              onCreateDoc: readOnly,
              onOpenDoc: () => setTab('outline'),
              onOpenNode: (id) => {
                setNodeId(id);
                setTab('outline');
              },
              onRenameDoc: readOnly,
              onBackup: readOnly
            });
          }
          if (tab === 'assets') {
            return h(LibraryPanel, {
              assets,
              folders: [],
              readOnly: true,
              onUpload: readOnly,
              onDelete: readOnly,
              onOpen: (asset) => void call('reveal', { path: asset.path, mode: 'file' }),
              onSaveAs: (asset) => void saveAssetToDisk(call, asset, onNotice),
              onRename: readOnly,
              onFolderAdd: readOnly,
              onFolderRename: readOnly,
              onFolderIcon: readOnly,
              onFolderDelete: readOnly,
              onFolderMove: readOnly,
              onMove: readOnly,
              onCopy: readOnly,
              onPrompt: () => {
              },
              onConfirm: () => {
              }
            });
          }
          if (tab === 'homework') {
            return h(HomeworkPanel, {
              course: detail,
              rows: flat,
              scope: 'homework',
              mutate: readonlyMutate,
              onExport: readOnly,
              onChaoxing: null,
              onPrintPdf: null,
              onNotice
            });
          }
          if (tab === 'exam') {
            return h(HomeworkPanel, {
              course: detail,
              rows: flat,
              scope: 'exam',
              mutate: readonlyMutate,
              onExport: readOnly,
              onChaoxing: null,
              onPrintPdf: null,
              onNotice
            });
          }
          return h(
            'div',
            { className: 'lw-pack-body' },
            h(
              'div',
              { className: 'lw-pack-tree' },
              flat.map(
                (entry) => h(
                  'div',
                  {
                    key: entry.node.id,
                    role: 'button',
                    tabIndex: 0,
                    className: `lw-item lw-node ${entry.node.id === nodeId ? 'lw-item-on' : ''} ${entry.node.keyPoint ? 'lw-node-key' : ''}`,
                    style: { '--lw-indent': `${8 + entry.depth * 18}px` },
                    onClick: () => setNodeId(entry.node.id)
                  },
                  entry.number ? h('span', { className: 'lw-node-no', title: '按当前位置自动编号' }, entry.number) : null,
                  entry.node.keyPoint ? h('span', { className: 'lw-node-key-mark', title: '重点节点' }, '★') : null,
                  h('span', { className: 'lw-item-title' }, entry.node.title || '（未命名）'),
                  entry.node.hours ? h('span', { className: 'lw-item-meta' }, `${entry.node.hours} 学时`) : null
                )
              )
            ),
            h(
              'div',
              { className: 'lw-pack-main' },
              active ? h(
                'div',
                null,
                h('div', { className: 'lw-mid-title', style: { marginBottom: 10 } }, active.title || '（未命名）'),
                h('div', {
                  className: 'lw-rich-body lw-pack-content',
                  'data-article-preset': active.articlePreset || void 0,
                  dangerouslySetInnerHTML: { __html: active.contentHtml ? renderMathInHtml(sanitizeRichHtml(active.contentHtml), 'html') : '<p class="lw-count">这一节没有正文</p>' }
                }),
                (active.resources ?? []).length > 0 ? h('div', { className: 'lw-ov-hint' }, '资料：' + active.resources.map((item) => item.name).join('、')) : null
              ) : h('div', { className: 'lw-empty-block' }, '左侧选一节看看')
            )
          );
        })();
        return h(
          'div',
          { className: 'lw-home' },
          h(
            'div',
            { className: 'lw-assets-head' },
            h(
              'div',
              null,
              h('div', { className: 'lw-mid-title' }, detail.fields?.name ?? '课程包'),
              h('div', { className: 'lw-count' }, [detail.fields?.teacher, detail.fields?.term, detail.packageMeta?.version ? '第 ' + detail.packageMeta.version + ' 版' : null, detail.packageMeta?.exportedAt ? '导出于 ' + String(detail.packageMeta.exportedAt).replace('T', ' ').slice(0, 16) : null, '参考包 · 采用后可编辑'].filter(Boolean).join(' · '))
            ),
            h(
              'div',
              { className: 'lw-seg lw-seg-raised' },
              [
                ['overview', '总览'],
                ['outline', '结构'],
                ['assets', '资料库'],
                ['homework', '作业库'],
                ['exam', '考试题库']
              ].map(
                ([key, label]) => h(
                  'button',
                  { key, className: `lw-seg-item ${tab === key ? 'lw-seg-on' : ''}`, onClick: () => setTab(key) },
                  label
                )
              )
            ),
            h('div', { className: 'lw-grow' }),
            h(
              'button',
              {
                className: 'lw-btn lw-btn-primary lw-btn-compact',
                title: '复制一份到「我的课程」，之后可以自由编辑、布置作业、安排考试',
                onClick: () => onAdopt ? onAdopt({ id: detail.id }) : onNotice({ text: '采用功能未连接' })
              },
              '采用为我的课'
            ),
            h(
              'button',
              { className: 'lw-btn lw-btn-back', onClick: () => setDetail(null), title: '返回课程包列表' },
              h('span', { className: 'lw-back-mark' }, h(LibIcon, { name: 'left', size: 15, strokeWidth: 2 })),
              '返回课程包'
            )
          ),
          h('div', { className: 'lw-home-body' }, body)
        );
      }
      const list = items ?? [];
      const pageSize = 10;
      const totalPages = Math.max(1, Math.ceil(list.length / pageSize));
      const current = Math.min(page, totalPages - 1);
      const visible = list.slice(current * pageSize, (current + 1) * pageSize);
      return h(
        'div',
        {
          className: `lw-gallery lw-shared-gallery ${dragOverShared ? 'lw-shared-gallery-drop' : ''}`,
          onDragEnter: sharedDragEnter,
          onDragOver: sharedDragOver,
          onDragLeave: sharedDragLeave,
          onDrop: sharedDrop
        },
        fileInput,
        dragOverShared && list.length > 0 ? h('div', { className: 'lw-shared-drop-banner' }, '松开即可导入加密课程包（.dshbak）') : null,
        list.length === 0 ? h(
          'div',
          { className: `lw-learn-empty lw-shared-empty ${dragOverShared ? 'lw-shared-empty-drop' : ''}` },
          h(
            'div',
            { className: 'lw-shared-intro' },
            h('div', { className: 'lw-welcome-mark' }, h(PodiumMark, { size: 26 })),
            h(
              'div',
              { className: 'lw-shared-intro-text' },
              h('div', { className: 'lw-welcome-title' }, '还没有共享课程'),
              h(
                'div',
                { className: 'lw-welcome-sub' },
                '同事把教过的课打包成加密备份包（.dshbak）发给你，导入后作为参考包查看；点「采用」就复制一份到「我的课程」，之后可以自由编辑、上课、布置作业和考试。备份包必须输入导出时设置的密码。'
              )
            )
          ),
          h(
            'button',
            {
              type: 'button',
              className: `lw-shared-drop ${dragOverShared ? 'lw-shared-drop-on' : ''}`,
              disabled: busy,
              onClick: pick,
              title: '点击选择，或把 .dshbak 加密课程包拖到这里'
            },
            h('span', { className: 'lw-shared-drop-icon' }, h(LibIcon, { name: 'backup', size: 21 })),
            h(
              'span',
              { className: 'lw-shared-drop-main' },
              h('span', { className: 'lw-shared-drop-title' }, dragOverShared ? '松开即可导入加密课程包' : busy ? '正在导入课程包…' : '把加密课程包拖到这里，或点击选择'),
              h(
                'span',
                { className: 'lw-shared-drop-sub' },
                dragOverShared ? '松开即可导入；加密包需输入导出时设置的密码' : '支持 .dshbak 加密课程包 · 点击选择或直接拖入'
              )
            ),
            h('span', { className: 'lw-shared-drop-cta' }, busy ? '导入中…' : '选择文件')
          ),
          passwordField,
          h(
            'div',
            { className: 'lw-shared-steps', 'aria-hidden': true },
            h('span', { className: 'lw-shared-step' }, h('b', null, '1'), '拖入或选择 .dshbak'),
            h('span', { className: 'lw-shared-step-sep' }, '→'),
            h('span', { className: 'lw-shared-step' }, h('b', null, '2'), '输入导出时设置的密码'),
            h('span', { className: 'lw-shared-step-sep' }, '→'),
            h('span', { className: 'lw-shared-step' }, h('b', null, '3'), '查看参考包 / 采用为我的课')
          )
        ) : h(
          'div',
          null,
          h(
            'div',
            { className: 'lw-gallery-grid' },
            (() => {
              const coverHues = coverHuesFor(visible.map((item) => item.name));
              return visible.map((item) => {
              return h(
                'div',
                { key: item.id, className: 'lw-course' },
                h(CourseCover, {
                  name: item.name,
                  hue: coverHues.get(item.name),
                  badge: '参考包',
                  badgeTitle: '同事分享、尚未采用的参考课程包；点「采用」复制为「我的课程」后可编辑',
                  onClick: () => void open2(item)
                }),
                h(
                  'div',
                  { className: 'lw-course-body', onClick: () => void open2(item) },
                  h('div', { className: 'lw-course-titlerow' }, h('div', { className: 'lw-course-name' }, item.name || '未命名课程')),
                  h(
                    'div',
                    { className: 'lw-package-author' },
                    h('span', { className: 'lw-package-author-label' }, '原创作者'),
                    h('b', null, item.teacher || '未署名')
                  ),
                  h(
                    'div',
                    { className: 'lw-course-chips' },
                    h('span', { className: 'lw-chip' }, item.term || '未定学期'),
                    h('span', { className: 'lw-chip' }, `${item.chapters} 章`),
                    h('span', { className: 'lw-chip' }, `${item.hours} 学时`),
                    item.version != null ? h('span', { className: 'lw-chip' }, '第 ' + item.version + ' 版') : null,
                    item.changes?.from != null ? h('span', { className: 'lw-chip' }, '较上版 +' + item.changes.added + ' ~' + item.changes.updated + ' -' + item.changes.removed) : null
                  ),
                  h(
                    'div',
                    { className: 'lw-course-foot', onClick: (event) => event.stopPropagation() },
                    h('button', { className: 'lw-btn lw-btn-primary lw-btn-compact', onClick: () => void open2(item) }, '打开'),
                    h(
                      'button',
                      {
                        className: 'lw-btn lw-btn-ghost lw-btn-compact',
                        onClick: () => onAdopt ? onAdopt(item) : onNotice({ text: '采用功能未连接' }),
                        title: '复制一份到「我的课程」，之后可以自由编辑、布置作业、安排考试'
                      },
                      '采用'
                    ),
                    h('div', { className: 'lw-grow' }),
                    h(
                      'button',
                      { className: 'lw-btn lw-btn-ghost lw-btn-compact', style: { color: '#dc2626' }, onClick: () => void remove(item) },
                      '移除'
                    )
                  )
                )
              );
              });
            })()
          ),
          list.length > pageSize ? h(
            'div',
            { className: 'lw-pager lw-pager-bottom lw-home-pager' },
            h('button', { className: 'lw-page', disabled: current === 0, onClick: () => setPage(current - 1) }, '上一页'),
            h('span', { className: 'lw-count lw-page-now' }, `第 ${current + 1} / ${totalPages} 页`),
            h('button', { className: 'lw-page', disabled: current >= totalPages - 1, onClick: () => setPage(current + 1) }, '下一页')
          ) : null,
          passwordField
        )
      );
    }
    const PV_FONT_SIZES = [16, 20, 28, 32, 36, 48, 72];
    const PV_FLIP_MS = 1250;
    const PV_OPEN_MS = 1100;
    const PV_INK_COLORS = [
      { key: 'yellow', label: '黄色荧光笔', color: '#facc15', width: 20, alpha: 0.45 },
      { key: 'green', label: '绿色荧光笔', color: '#4ade80', width: 20, alpha: 0.45 },
      { key: 'pink', label: '粉色荧光笔', color: '#f472b6', width: 20, alpha: 0.45 },
      { key: 'red', label: '红色标注', color: '#ef4444', width: 4, alpha: 0.9 },
      { key: 'blue', label: '蓝色标注', color: '#2563eb', width: 4, alpha: 0.9 }
    ];
    function TextbookPreview({ course, pack, node, classStates = [], onSelectNode, onClose, loadMedia }) {
      const [fontSize, setFontSize] = useState(16);
      const [inkOn, setInkOn] = useState(false);
      const [inkKey, setInkKey] = useState('yellow');
      const [sideOpen, setSideOpen] = useState(true);
      const [inkRev, setInkRev] = useState(0);
      const [animRev, setAnimRev] = useState(0);
      const [fullScreen, setFullScreen] = useState(false);
      const [pvTurn, setPvTurn] = useState({ active: false, dir: 'next', snapshot: '', seq: 0 });
      const [pvOpening, setPvOpening] = useState(true);
      const [mapOpen, setMapOpen] = useState(false);
      const [mapCollapsed, setMapCollapsed] = useState({});
      const [mapQuery, setMapQuery] = useState('');
      const [mapZoom, setMapZoom] = useState(1);
      const [mapPan, setMapPan] = useState({ x: 16, y: 16 });
      const mapStageRef = useRef(null);
      const mapOpenRef = useRef(mapOpen);
      mapOpenRef.current = mapOpen;
      const docRef = useRef(null);
      const pageRef = useRef(null);
      const stageRef = useRef(null);
      const contentRef = useRef(null);
      const canvasRef = useRef(null);
      const strokesRef = useRef({});
      const drawingRef = useRef(null);
      const pvTurnTimer = useRef(null);
      const onCloseRef = useRef(onClose);
      onCloseRef.current = onClose;
      const fontSizeRef = useRef(fontSize);
      fontSizeRef.current = fontSize;
      const scale = fontSize / 16;
      const stepFontSize = (dir) => {
        const index = PV_FONT_SIZES.indexOf(fontSizeRef.current);
        const next = PV_FONT_SIZES[Math.max(0, Math.min(PV_FONT_SIZES.length - 1, (index < 0 ? 0 : index) + dir))];
        if (next !== fontSizeRef.current) setFontSize(next);
      };
      const closePreview = () => {
        try {
          if (document.fullscreenElement && document.exitFullscreen) {
            Promise.resolve(document.exitFullscreen()).catch(() => {
            });
          }
        } catch {
        }
        onCloseRef.current?.();
      };
      const ordinals = useMemo(() => nodeNumbers(course?.nodes ?? []), [course?.nodes]);
      const flat = useMemo(() => {
        const rows = [];
        const walk = (list, depth) => {
          for (const item of list ?? []) {
            rows.push({ ...item, depth });
            walk(item.children ?? [], depth + 1);
          }
        };
        walk(course?.nodes ?? [], 0);
        return rows;
      }, [course?.nodes]);
      useEffect(() => {
        const timer = setTimeout(() => setPvOpening(false), PV_OPEN_MS + 120);
        return () => clearTimeout(timer);
      }, []);
      useEffect(() => () => {
        if (pvTurnTimer.current) clearTimeout(pvTurnTimer.current);
      }, []);
      const nodeNumber = ordinals.get(node?.id) ?? '';
      const crumb = useMemo(
        () => pathTitles(course?.nodes ?? [], node?.id, [], ordinals, true),
        [course?.nodes, node?.id, ordinals]
      );
      const displayHtml = useMemo(
        () => node?.contentHtml ? renderMathInHtml(sanitizeRichHtml(node.contentHtml), 'html') : '<p class="lw-count">这一节还没有正文</p>',
        [node?.contentHtml]
      );
      const mapBadges = useMemo(() => mindmapClassBadges(classStates), [classStates]);
      const mapLayout = useMemo(
        () => mapOpen
          ? mindmapLayout({
              nodes: course?.nodes ?? [],
              rootTitle: course?.fields?.name || '课程',
              collapsed: mapCollapsed,
              numbers: ordinals,
              classColors: mapBadges.classColors,
              completed: mapBadges.completed,
            })
          : null,
        [mapOpen, course?.nodes, course?.fields?.name, mapCollapsed, ordinals, mapBadges]
      );
      const applyMapView = (view) => {
        setMapZoom(view.zoom);
        setMapPan(view.pan);
        if (view.scroll) {
          requestAnimationFrame(() => mapStageRef.current?.scrollTo({ left: view.scroll.left, top: view.scroll.top, behavior: 'smooth' }));
        }
      };
      const fitMap = () => {
        const stage = mapStageRef.current;
        if (!stage || !mapLayout?.width) return;
        applyMapView(mindmapFitView(mapLayout, stage.clientWidth, stage.clientHeight));
      };
      const focusMap = (id) => {
        const stage = mapStageRef.current;
        if (!stage || !mapLayout?.width) return;
        applyMapView(mindmapFocusView(mapLayout, id ?? node?.id ?? mapLayout.root?.id, stage.clientWidth, stage.clientHeight));
      };
      useEffect(() => {
        if (mapOpen) focusMap(node?.id ?? null);
      }, [mapOpen]);
      const adjustMapZoom = (delta) => setMapZoom((current) => Math.max(0.3, Math.min(2.2, Math.round((current + delta) * 100) / 100)));
      const locateMapQuery = (event) => {
        if (event.key !== 'Enter') return;
        const needle = mapQuery.trim().toLowerCase();
        if (!needle || !mapLayout) return;
        const hit = mapLayout.flat.find((item) => item.id !== '__course__' && item.title.toLowerCase().includes(needle));
        if (hit) focusMap(hit.id);
      };
      const ink = PV_INK_COLORS.find((item) => item.key === inkKey) ?? PV_INK_COLORS[0];
      const strokes = strokesRef.current[node?.id] ?? [];
      const repaint = () => {
        const canvas = canvasRef.current;
        const page = pageRef.current;
        if (!canvas || !page) return;
        const w = page.clientWidth;
        const h4 = page.clientHeight;
        if (canvas.width !== w || canvas.height !== h4) {
          canvas.width = w;
          canvas.height = h4;
        }
        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        ctx.clearRect(0, 0, w, h4);
        for (const stroke of strokesRef.current[node?.id] ?? []) {
          drawStroke(ctx, stroke);
        }
        if (drawingRef.current) drawStroke(ctx, drawingRef.current);
      };
      useEffect(() => {
        repaint();
      }, [node?.id, inkRev, fontSize, mapOpen]);
      useEffect(() => {
        const page = pageRef.current;
        if (!page || typeof ResizeObserver === 'undefined') return void 0;
        const observer = new ResizeObserver(() => repaint());
        observer.observe(page);
        return () => observer.disconnect();
      }, [node?.id, mapOpen]);
      useEffect(() => {
        const onKey = (event) => {
          if (event.key === 'Escape') {
            if (mapOpenRef.current) setMapOpen(false);
            else closePreview();
          } else if ((event.ctrlKey || event.metaKey) && (event.key === '=' || event.key === '+')) {
            event.preventDefault();
            if (mapOpenRef.current) adjustMapZoom(0.1);
            else stepFontSize(1);
          } else if ((event.ctrlKey || event.metaKey) && event.key === '-') {
            event.preventDefault();
            if (mapOpenRef.current) adjustMapZoom(-0.1);
            else stepFontSize(-1);
          }
        };
        document.addEventListener('keydown', onKey);
        return () => document.removeEventListener('keydown', onKey);
      }, []);
      useEffect(() => {
        try {
          if (document.documentElement?.requestFullscreen) {
            Promise.resolve(document.documentElement.requestFullscreen()).catch(() => {
            });
          }
        } catch {
        }
        let entered = false;
        const onFullscreenChange = () => {
          const active = Boolean(document.fullscreenElement);
          setFullScreen(active);
          if (active) entered = true;
          else if (entered) onCloseRef.current?.();
        };
        document.addEventListener('fullscreenchange', onFullscreenChange);
        return () => document.removeEventListener('fullscreenchange', onFullscreenChange);
      }, []);
      useEffect(() => {
        const stage = stageRef.current;
        if (!stage) return void 0;
        const onWheel = (event) => {
          if (mapOpenRef.current || (!event.ctrlKey && !event.altKey)) return;
          event.preventDefault();
          stepFontSize(event.deltaY < 0 ? 1 : -1);
        };
        stage.addEventListener('wheel', onWheel, { passive: false });
        return () => stage.removeEventListener('wheel', onWheel);
      }, []);
      useEffect(() => {
        const root = contentRef.current;
        if (!root || !loadMedia) return;
        for (const img of root.querySelectorAll('img[src]')) {
          const src = img.getAttribute('src');
          if (!src || /^(blob:|data:|https?:)/i.test(src)) continue;
          void Promise.resolve(loadMedia(src)).then((url) => {
            if (url && img.getAttribute('src') === src) img.setAttribute('src', url);
          });
        }
      }, [node?.id, node?.contentHtml, mapOpen]);
      useEffect(() => {
        const root = contentRef.current;
        if (!root) return;
        const blocks = root.querySelectorAll('[data-anim]');
        let order = 0;
        for (const block of blocks) {
          block.style.setProperty('--lw-anim-delay', String(order));
          order += 1;
          block.style.animation = 'none';
          void block.offsetWidth;
          block.style.animation = '';
        }
      }, [node?.id, node?.contentHtml, animRev, mapOpen]);
      const pointOf = (event) => {
        const rect = canvasRef.current?.getBoundingClientRect();
        return rect ? { x: event.clientX - rect.left, y: event.clientY - rect.top } : null;
      };
      const onDown = (event) => {
        if (!inkOn) return;
        const point = pointOf(event);
        if (!point) return;
        event.preventDefault();
        canvasRef.current?.setPointerCapture?.(event.pointerId);
        drawingRef.current = { color: ink.color, width: ink.width, alpha: ink.alpha, points: [point] };
        repaint();
      };
      const onMove = (event) => {
        if (!drawingRef.current) return;
        const point = pointOf(event);
        if (!point) return;
        drawingRef.current.points.push(point);
        repaint();
      };
      const onUp = () => {
        if (!drawingRef.current) return;
        const key = node?.id;
        if (key) {
          const list = strokesRef.current[key] ?? [];
          strokesRef.current[key] = [...list, drawingRef.current];
        }
        drawingRef.current = null;
        setInkRev((value) => value + 1);
      };
      const undoInk = () => {
        const key = node?.id;
        if (!key) return;
        const list = strokesRef.current[key] ?? [];
        if (!list.length) return;
        strokesRef.current[key] = list.slice(0, -1);
        setInkRev((value) => value + 1);
      };
      const clearInk = () => {
        const key = node?.id;
        if (!key) return;
        strokesRef.current[key] = [];
        setInkRev((value) => value + 1);
      };
      const goNode = (id) => {
        setMapOpen(false);
        if (!id || id === node?.id) return;
        const from = flat.findIndex((item) => item.id === node?.id);
        const to = flat.findIndex((item) => item.id === id);
        const dir = from >= 0 && to >= 0 && to < from ? 'prev' : 'next';
        const snapshot = docRef.current ? docRef.current.innerHTML : '';
        if (pvTurnTimer.current) clearTimeout(pvTurnTimer.current);
        setPvOpening(false);
        setPvTurn((current) => ({ active: true, dir, snapshot, seq: current.seq + 1 }));
        pvTurnTimer.current = setTimeout(() => {
          setPvTurn((current) => ({ ...current, active: false }));
        }, PV_FLIP_MS + 120);
        if (stageRef.current) stageRef.current.scrollTop = 0;
        onSelectNode(id);
      };
      const step = (dir) => {
        const index = flat.findIndex((item) => item.id === node?.id);
        const next = flat[index + dir];
        if (next) goNode(next.id);
      };
      return h(
        'div',
        { className: 'lw-pv' },
        h(
          'div',
          { className: 'lw-pv-bar' },
          h('div', { className: 'lw-pv-crumb' }, crumb ? `${course?.fields?.name || '活教材'} / ${crumb}` : course?.fields?.name || '活教材'),
          h('div', { className: 'lw-pv-grow' }),
          h(
            'div',
            { className: 'lw-pv-tools' },
            h('button', { className: 'lw-btn lw-btn-ghost lw-btn-compact', disabled: !flat.findIndex((item) => item.id === node?.id), title: '上一节', onClick: () => step(-1) }, '上一节'),
            h('button', { className: 'lw-btn lw-btn-ghost lw-btn-compact', disabled: flat.findIndex((item) => item.id === node?.id) < 0 || flat.findIndex((item) => item.id === node?.id) >= flat.length - 1, title: '下一节', onClick: () => step(1) }, '下一节'),
            mapOpen ? null : h(
              React.Fragment,
              null,
              h('span', { className: 'lw-tool-sep' }),
              h('span', { className: 'lw-pv-label' }, '字号'),
              h(
                'select',
                {
                  className: 'lw-pv-size',
                  value: fontSize,
                  title: '正文字号（按住 Ctrl 或 Alt 滚动鼠标滚轮也可调节）',
                  onChange: (event) => setFontSize(Number(event.target.value))
                },
                PV_FONT_SIZES.map((size) => h('option', { key: size, value: size }, `${size}px`))
              ),
              h('button', { className: 'lw-btn lw-btn-ghost lw-btn-compact', title: '按顺序重播本节的块级动画', onClick: () => setAnimRev((value) => value + 1) }, '重播动画'),
              h('span', { className: 'lw-tool-sep' }),
              h('span', { className: 'lw-pv-label' }, '标注'),
              h('button', { className: `lw-btn lw-btn-compact ${inkOn ? 'lw-btn-primary' : ''}`, title: inkOn ? '关闭标注，恢复滚动阅读' : '在正文上画荧光笔/标注线', onClick: () => setInkOn((value) => !value) }, inkOn ? '标注中' : '开启标注'),
              ...PV_INK_COLORS.map(
                (item) => h('button', {
                  key: item.key,
                  className: `lw-pv-swatch ${inkKey === item.key ? 'lw-pv-swatch-on' : ''}`,
                  style: { background: item.color },
                  title: item.label,
                  'aria-label': item.label,
                  onClick: () => {
                    setInkKey(item.key);
                    setInkOn(true);
                  }
                })
              ),
              h('button', { className: 'lw-btn lw-btn-ghost lw-btn-compact', disabled: !strokes.length, title: '撤销最后一笔', onClick: undoInk }, '撤销'),
              h('button', { className: 'lw-btn lw-btn-ghost lw-btn-compact', disabled: !strokes.length, title: '清空本节标注', onClick: clearInk }, '清空')
            ),
            h('span', { className: 'lw-tool-sep' }),
            h('button', {
              className: `lw-btn lw-btn-compact ${mapOpen ? 'lw-btn-primary' : 'lw-btn-ghost'}`,
              title: mapOpen ? '返回当前节正文（Esc）' : '以知识结构图查看整门课，点节点直接翻到该节正文',
              onClick: () => setMapOpen((value) => !value)
            }, mapOpen ? '返回正文' : '思维导图'),
            h('button', { className: 'lw-btn lw-btn-ghost lw-btn-compact', title: sideOpen ? '收起章节栏' : '展开章节栏', onClick: () => setSideOpen((value) => !value) }, sideOpen ? '隐藏章节' : '章节'),
            fullScreen ? null : h('button', {
              className: 'lw-btn lw-btn-ghost lw-btn-compact',
              title: '全屏显示（Esc 退出）',
              onClick: () => {
                try {
                  Promise.resolve(document.documentElement?.requestFullscreen?.()).catch(() => {
                  });
                } catch {
                }
              }
            }, '全屏'),
            h('button', { className: 'lw-btn lw-btn-primary lw-btn-compact', title: '退出预览（Esc）', onClick: closePreview }, '退出预览')
          )
        ),
        h(
          'div',
          { className: 'lw-pv-main' },
          h(
            'div',
            { className: 'lw-pv-stage', ref: stageRef },
            mapOpen && mapLayout ? h(
              'div',
              { className: 'lw-pv-map' },
              h(
                'div',
                { className: 'lw-pv-map-bar' },
                h('span', { className: 'lw-pv-label' }, '教材知识结构'),
                h('input', {
                  className: 'lw-pv-map-input',
                  placeholder: '搜索节点，回车定位…',
                  value: mapQuery,
                  onChange: (event) => setMapQuery(event.target.value),
                  onKeyDown: locateMapQuery
                }),
                h('div', { className: 'lw-grow' }),
                h('button', { className: 'lw-btn lw-btn-ghost lw-btn-compact', title: '定位并居中当前节', onClick: () => focusMap(null) }, '定位当前'),
                h('button', { className: 'lw-btn lw-btn-ghost lw-btn-compact', title: '适应画布，显示整张导图', onClick: fitMap }, '适应全图'),
                h('button', { className: 'lw-btn lw-btn-ghost lw-btn-compact', title: '缩小', onClick: () => adjustMapZoom(-0.1) }, '−'),
                h('span', { className: 'lw-pv-label' }, `${Math.round(mapZoom * 100)}%`),
                h('button', { className: 'lw-btn lw-btn-ghost lw-btn-compact', title: '放大', onClick: () => adjustMapZoom(0.1) }, '+')
              ),
              h(MindMapStage, {
                stageRef: mapStageRef,
                layout: mapLayout,
                selectedId: node?.id,
                query: mapQuery,
                zoom: mapZoom,
                pan: mapPan,
                onZoom: setMapZoom,
                onPan: setMapPan,
                onSelect: goNode,
                onToggle: (id) => setMapCollapsed((before) => ({ ...before, [id]: !before[id] }))
              }),
              h(
                'div',
                { className: 'lw-mm-hint' },
                h('span', null, `共 ${mapLayout.count} 个节点 · 点节点翻到该节正文 · 点 ± 折叠`),
                classStates.map(({ cls, color }) => h('span', {
                  key: cls.id,
                  className: 'lw-mm-legend',
                  title: `${cls.name}：当前讲到的位置`
                }, h('i', { style: { background: color } }), cls.name))
              )
            ) : h(
              'div',
              { className: `lw-pv-page${pvOpening ? ' lw-pv-open' : ''}`, ref: pageRef },
              pvTurn.active ? h('div', { className: `lw-pv-cast lw-pv-cast-${pvTurn.dir}`, 'aria-hidden': 'true' }) : null,
              h(
                'div',
                { className: 'lw-pv-doc', ref: docRef, style: { zoom: scale } },
                h(
                  'div',
                  { className: 'lw-pv-head' },
                  nodeNumber ? h('span', { className: 'lw-node-no' }, nodeNumber) : null,
                  h('span', { className: 'lw-pv-title' }, node?.title || '（未命名）')
                ),
                h('div', {
                  ref: contentRef,
                  className: 'lw-rich-body',
                  'data-article-preset': node?.articlePreset || void 0,
                  dangerouslySetInnerHTML: { __html: displayHtml }
                })
              ),
              h('canvas', {
                ref: canvasRef,
                className: `lw-pv-ink ${inkOn ? 'lw-pv-ink-on' : ''}`,
                style: { pointerEvents: inkOn ? 'auto' : 'none' },
                onPointerDown: onDown,
                onPointerMove: onMove,
                onPointerUp: onUp,
                onPointerCancel: onUp
              }),
              pvTurn.active && pvTurn.snapshot ? h(
                'div',
                { key: pvTurn.seq, className: `lw-pv-sheet lw-pv-sheet-${pvTurn.dir}`, 'aria-hidden': 'true' },
                h('div', {
                  className: 'lw-pv-doc',
                  style: { zoom: scale },
                  dangerouslySetInnerHTML: { __html: pvTurn.snapshot }
                })
              ) : null
            )
          ),
          sideOpen ? h(
            'aside',
            { className: 'lw-pv-side' },
            h('div', { className: 'lw-pv-side-head' }, `章节目录 · ${flat.length} 节`, h('span', { className: 'lw-grow' }), h('button', { className: 'lw-btn lw-btn-ghost lw-btn-compact', title: '收起', onClick: () => setSideOpen(false) }, '×')),
            h(
              'div',
              { className: 'lw-pv-side-list' },
              flat.map(
                (item) => h(
                  'button',
                  {
                    key: item.id,
                    className: `lw-pv-item ${item.id === node?.id ? 'lw-pv-item-on' : ''}`,
                    'data-depth': Math.min(item.depth ?? 0, 3),
                    title: item.title || '（未命名）',
                    onClick: () => goNode(item.id)
                  },
                  h('span', { className: 'lw-pv-item-no' }, ordinals.get(item.id) ?? ''),
                  h('span', { className: 'lw-pv-item-txt' }, item.title || '（未命名）')
                )
              )
            )
          ) : h('button', { className: 'lw-btn lw-pv-side-toggle', title: '展开章节目录', onClick: () => setSideOpen(true) }, '章节目录')
        )
      );
    }
    function drawStroke(ctx, stroke) {
      const points = stroke?.points ?? [];
      if (!points.length) return;
      ctx.save();
      ctx.strokeStyle = stroke.color;
      ctx.fillStyle = stroke.color;
      ctx.globalAlpha = stroke.alpha ?? 0.5;
      ctx.lineWidth = stroke.width ?? 4;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      if (points.length === 1) {
        ctx.beginPath();
        ctx.arc(points[0].x, points[0].y, (stroke.width ?? 4) / 2, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.beginPath();
        ctx.moveTo(points[0].x, points[0].y);
        for (let i3 = 1; i3 < points.length; i3 += 1) ctx.lineTo(points[i3].x, points[i3].y);
        ctx.stroke();
      }
      ctx.restore();
    }
    function NodePanel({ course, node, pack, mutate, onRename, onRemove, onMarkProgress, onPreview, onMindMap, onSelectNode, loadMedia, onUploadFile, onImportFile, onExport, onOpenHomework, onEditHours, onLoadAssets, onReveal }) {
      const [pickerOpen, setPickerOpen] = useState(false);
      const [pickerQuery, setPickerQuery] = useState('');
      const [picked, setPicked] = useState([]);
      const [library, setLibrary] = useState([]);
      const [picking, setPicking] = useState(false);
      const [formulaInsert, setFormulaInsert] = useState(null);
      const nodeHomework = useMemo(
        () => (course.homework ?? []).filter((item) => item.nodeId === node.id),
        [course.homework, node.id]
      );
      const resources = node.resources ?? [];
      const levelName = (pack?.levels ?? []).find((level) => level.key === node.levelKey)?.name ?? '节点';
      const hoursValue = nodeHours(pack, node);
      const nodeOrdinals = useMemo(() => nodeNumbers(course.nodes ?? []), [course.nodes]);
      const nodeNumber = nodeOrdinals.get(node.id) ?? '';
      const crumb = useMemo(
        () => pathTitles(course.nodes, node.id, [], nodeOrdinals, true),
        [course.nodes, node.id, nodeOrdinals]
      );
      const flatRows = useMemo(
        () => buildTreeRows(course?.nodes ?? [], [], 0, nodeOrdinals),
        [course?.nodes, nodeOrdinals]
      );
      const flatAt = flatRows.findIndex((entry) => entry.node.id === node.id);
      const prevRow = flatAt > 0 ? flatRows[flatAt - 1] : null;
      const nextRow = flatAt >= 0 && flatAt < flatRows.length - 1 ? flatRows[flatAt + 1] : null;
      const gotoFlat = (entry) => {
        if (entry) onSelectNode?.(entry.node.id);
      };
      const saveResources = (next) => void mutate('node', { op: 'update', nodeId: node.id, patch: { resources: next } });
      const attachPath = (name, filePath) => {
        if (resources.some((item) => item.path === filePath)) return;
        saveResources([
          ...resources,
          { id: `r-${Date.now().toString(36)}`, name, path: filePath, kind: 'file', addedAt: (/* @__PURE__ */ new Date()).toISOString() }
        ]);
      };
      const uploadResource = () => {
        const input = document.createElement('input');
        input.type = 'file';
        input.onchange = async () => {
          const file = input.files && input.files[0];
          if (!file) return;
          const stored = await onUploadFile?.(file);
          if (stored) attachPath(file.name, stored);
        };
        input.click();
      };
      const openLibrary = async () => {
        setPicking(true);
        setPickerQuery('');
        setPicked([]);
        try {
          const list = await onLoadAssets?.();
          setLibrary(Array.isArray(list) ? list : []);
          setPickerOpen(true);
        } finally {
          setPicking(false);
        }
      };
      return h(
        'div',
        { style: { display: 'flex', flexDirection: 'column', height: '100%', minHeight: 0 } },
        h(
          'div',
          { className: 'lw-node-head' },
          crumb ? h('div', { className: 'lw-crumb' }, crumb) : null,
          h(
            'div',
            { className: 'lw-node-heading' },
            nodeNumber ? h('span', { className: 'lw-node-no', title: '按当前位置自动编号' }, nodeNumber) : null,
            h('div', { className: 'lw-mid-title' }, node.title || '（未命名）')
          ),
          h(
            'div',
            { className: 'lw-chips' },
            hoursValue > 0 ? h(
              'button',
              {
                className: 'lw-chip lw-chip-link',
                onClick: () => onEditHours?.(node),
                title: node.hoursOverride !== void 0 ? '章课时（下级合计，可修改）' : '修改学时'
              },
              `${hoursValue} 学时`
            ) : null,
            h('span', { className: 'lw-chip' }, `${levelName}级`),
            h('span', { className: 'lw-chip' }, `${resources.length} 份资料`),
            node.keyPoint ? h('span', { className: 'lw-chip lw-chip-key', title: '已在结构树中突出显示' }, '★ 重点') : null,
            nodeHomework.length > 0 ? h(
              'button',
              { className: 'lw-chip lw-chip-link', onClick: onOpenHomework, title: '查看这份作业的布置情况' },
              `已布置 ${nodeHomework.length} 项作业`
            ) : null
          ),
          h(
            'div',
            { style: { display: 'flex', gap: 6, marginTop: 10, flexWrap: 'wrap' } },
            onSelectNode && flatRows.length > 1 ? h(
              'div',
              { style: { display: 'inline-flex', alignItems: 'center', gap: 4 } },
              h(
                'button',
                {
                  className: 'lw-btn lw-book-nav',
                  disabled: !prevRow,
                  title: prevRow ? `上一节：${numberedLabel(prevRow.node.title || '（未命名）', prevRow.number)}` : '已经是第一节',
                  onClick: () => gotoFlat(prevRow)
                },
                '↑ 上一节'
              ),
              h('span', { className: 'lw-book-pos', title: '当前节在整个教材中的位置' }, `${flatAt + 1} / ${flatRows.length}`),
              h(
                'button',
                {
                  className: 'lw-btn lw-book-nav',
                  disabled: !nextRow,
                  title: nextRow ? `下一节：${numberedLabel(nextRow.node.title || '（未命名）', nextRow.number)}` : '已经是最后一节',
                  onClick: () => gotoFlat(nextRow)
                },
                '下一节 ↓'
              )
            ) : null,
            onMarkProgress ? h(
              'button',
              {
                className: 'lw-btn lw-btn-primary',
                title: '把已经讲到这个节点的授课班级勾选出来；各班进度独立保存',
                onClick: () => onMarkProgress(node)
              },
              '标记本班讲到这里'
            ) : null,
            onPreview ? h(
              'button',
              {
                className: 'lw-btn lw-btn-backup',
                title: '教学预览：最大化当前节正文，右侧切换章节，支持放大字号与荧光笔标注',
                onClick: () => onPreview(node)
              },
              '教学预览'
            ) : null,
            onMindMap ? h(
              'button',
              {
                className: 'lw-btn lw-btn-backup',
                title: '思维导图：按教材骨架查看整门课的知识结构，支持聚焦、折叠与导出',
                onClick: () => onMindMap()
              },
              '思维导图'
            ) : null,
            h('button', { className: 'lw-btn', onClick: () => onRename?.() }, '重命名'),
            h('button', { className: 'lw-btn lw-btn-ghost', onClick: () => onRemove?.() }, '删除')
          )
        ),
        h(
          'div',
          { className: 'lw-resbar' },
          h('span', { className: 'lw-matbar-cap' }, '本节点资料'),
          h(
            'button',
            { className: 'lw-matbtn', onClick: uploadResource, title: '上传课件、教案、案例等文件' },
            '+ 上传资料'
          ),
          h(
            'button',
            { className: 'lw-matbtn', onClick: () => void openLibrary(), title: '从资料库里挑已有文件' },
            picking ? '读取中…' : '从资料库关联'
          ),
          resources.length === 0 ? h('span', { className: 'lw-count' }, '课件、教案、案例以文件形式挂在这里，正文只写你自己的话') : null
        ),
        resources.length > 0 ? h(
          'div',
          { className: 'lw-reslist' },
          resources.map(
            (item) => h(
              'div',
              { key: item.id, className: 'lw-resrow' },
              h('span', { className: 'lw-resext' }, extOf(item.name)),
              h('span', { className: 'lw-resname', title: item.path }, item.name),
              h('span', { className: 'lw-grow' }),
              h('button', { className: 'lw-btn lw-btn-ghost', onClick: () => onReveal?.(item.path) }, '打开'),
              h(
                'button',
                {
                  className: 'lw-btn lw-btn-ghost',
                  style: { color: '#dc2626' },
                  onClick: () => saveResources(resources.filter((entry) => entry.id !== item.id))
                },
                '移除'
              )
            )
          )
        ) : null,
        h(
          'div',
          { style: { display: 'flex', flexDirection: 'column', flex: 1, minHeight: 0, overflow: 'hidden' } },
          h(RichText, {
            key: node.id,
            nodeId: node.id,
            html: node.contentHtml,
            plain: node.content,
            articlePreset: node.articlePreset ?? '',
            onSave: (value, preset) => mutate('node', {
              op: 'update',
              nodeId: node.id,
              patch: { contentHtml: value, articlePreset: preset ?? '' }
            }),
            onUploadFile,
            resolveUrl: loadMedia,
            onImport: onImportFile,
            onUploadMedia: () => onUploadFile,
            onAddMediaPath: null,
            onExport,
            onFormula: (insert, opts) => setFormulaInsert({ insert, initial: opts?.initial ?? '', display: opts?.display ?? false })
          })
        ),
        formulaInsert ? h(MathDialog, {
          initial: formulaInsert.initial,
          initialDisplay: formulaInsert.display,
          onApply: (latex) => {
            formulaInsert.insert(latex);
            setFormulaInsert(null);
          },
          onClose: () => setFormulaInsert(null)
        }) : null,
        pickerOpen ? h(
          'div',
          { className: 'lw-ctx-mask', onMouseDown: () => setPickerOpen(false) },
          h(
            'div',
            { className: 'lw-picker', onMouseDown: (event) => event.stopPropagation() },
            h(
              'div',
              { className: 'lw-picker-head' },
              h('span', null, '从资料库关联'),
              h('span', { className: 'lw-count' }, `${library.length} 个文件`),
              h('span', { className: 'lw-grow' }),
              h('button', { className: 'lw-btn lw-btn-ghost', onClick: () => setPickerOpen(false) }, '关闭')
            ),
            h('input', {
              className: 'lw-input',
              placeholder: '搜索文件名…',
              value: pickerQuery,
              onChange: (event) => setPickerQuery(event.target.value)
            }),
            h(
              'div',
              { className: 'lw-picker-body' },
              (() => {
                const query = pickerQuery.trim().toLowerCase();
                const rows = library.filter(
                  (asset) => !query || asset.name.toLowerCase().includes(query.replace(/^[a-z0-9]+-/, ''))
                );
                if (library.length === 0) {
                  return h('div', { className: 'lw-empty-block' }, '资料库还是空的：先在「资料库」里上传文件。');
                }
                if (rows.length === 0) {
                  return h('div', { className: 'lw-empty-block' }, '没有匹配的文件。');
                }
                return rows.map((asset) => {
                  const name = asset.name.replace(/^[a-z0-9]+-/, '');
                  const linked = resources.some((item) => item.path === asset.path);
                  const checked = picked.includes(asset.path);
                  return h(
                    'button',
                    {
                      key: asset.path,
                      className: `lw-picker-row ${linked ? 'lw-picker-row-linked' : ''} ${checked ? 'lw-picker-row-on' : ''}`,
                      disabled: linked,
                      title: linked ? '已经关联过这一份' : '点击选择 / 取消',
                      onClick: () => setPicked(
                        (current) => current.includes(asset.path) ? current.filter((path2) => path2 !== asset.path) : [...current, asset.path]
                      )
                    },
                    h('span', { className: 'lw-picker-check' }, linked ? '✓' : checked ? '☑' : '☐'),
                    h('span', { className: 'lw-resext' }, extOf(name)),
                    h('span', { className: 'lw-resname' }, name),
                    h('span', { className: 'lw-grow' }),
                    linked ? h('span', { className: 'lw-pill lw-pill-muted' }, '已关联') : h('span', { className: 'lw-count' }, formatSize(asset.size))
                  );
                });
              })()
            ),
            h(
              'div',
              { className: 'lw-picker-foot' },
              h('span', { className: 'lw-count' }, `已选 ${picked.length} 个`),
              h('span', { className: 'lw-grow' }),
              h(
                'button',
                {
                  className: 'lw-btn lw-btn-primary',
                  disabled: picked.length === 0,
                  onClick: () => {
                    const additions = picked.map((path2) => library.find((asset) => asset.path === path2)).filter(Boolean).filter((asset) => !resources.some((item) => item.path === asset.path)).map((asset, index) => ({
                      id: `r-${Date.now().toString(36)}-${index}`,
                      name: asset.name.replace(/^[a-z0-9]+-/, ''),
                      path: asset.path,
                      kind: 'file',
                      addedAt: (/* @__PURE__ */ new Date()).toISOString()
                    }));
                    if (additions.length > 0) saveResources([...resources, ...additions]);
                    setPicked([]);
                    setPickerOpen(false);
                  }
                },
                picked.length > 0 ? `关联所选（${picked.length}）` : '关联所选'
              )
            )
          )
        ) : null
      );
    }
    const NodePanelMemo = React.memo(NodePanel, (prev, next) =>
      prev.course === next.course &&
      prev.node === next.node &&
      prev.pack === next.pack &&
      prev.mutate === next.mutate &&
      prev.onSelectNode === next.onSelectNode &&
      prev.loadMedia === next.loadMedia &&
      prev.onExport === next.onExport &&
      prev.onMindMap === next.onMindMap &&
      prev.onUploadFile === next.onUploadFile &&
      prev.onImportFile === next.onImportFile
    );
    function MindMapSvg({ layout, selectedId = null, query = '' }) {
      const needle = query.trim().toLowerCase();
      const accent = 'var(--lw-accent)';
      const edge = 'color-mix(in srgb, var(--lw-accent) 45%, var(--lw-line))';
      const muted = 'var(--lw-muted)';
      const cardFill = (item) => {
        if (item.id === '__course__') return 'color-mix(in srgb, var(--lw-accent) 9%, var(--lw-surface))';
        if (item.id === selectedId) return 'color-mix(in srgb, var(--lw-accent) 11%, var(--lw-surface))';
        return 'var(--lw-surface)';
      };
      return h(
        'svg',
        {
          className: 'lw-mm-svg',
          width: layout.width,
          height: layout.height,
          viewBox: `0 0 ${layout.width} ${layout.height}`,
          role: 'img',
          'aria-label': '课程思维导图'
        },
        h('g', null, layout.edges.map((line) => h('path', {
          key: `${line.from}>${line.to}`,
          d: line.d,
          fill: 'none',
          stroke: edge,
          strokeWidth: 1.6,
          strokeOpacity: 0.75
        }))),
        layout.flat.map((item) => {
          const isSelected = item.id === selectedId;
          const isHit = Boolean(needle && item.title.toLowerCase().includes(needle));
          const stroke = isHit ? '#d97706' : isSelected ? accent : item.depth === 0 ? accent : item.depth === 1 ? edge : 'var(--lw-line)';
          const meta = [
            item.keyPoint ? '★' : '',
            item.number ? `第 ${item.number}` : '',
            item.hours > 0 && item.id !== '__course__' ? `${item.hours} 学时` : '',
            item.resources > 0 ? `${item.resources} 份资料` : '',
            item.completed ? '✓' : '',
          ].filter(Boolean).join(' · ');
          return h(
            'g',
            { key: item.id, className: 'lw-mm-node', 'data-mm-id': item.id, 'data-mm-depth': item.depth },
            h('title', null, item.number ? `${item.title}（${item.number}）` : item.title),
            h('rect', {
              x: item.x, y: item.y, width: item.w, height: item.h, rx: 10,
              fill: cardFill(item), stroke, strokeWidth: isSelected || isHit ? 2.2 : 1.1
            }),
            h('rect', {
              x: item.x, y: item.y + 10, width: 3, height: item.h - 20, rx: 1.5,
              fill: item.depth === 0 ? accent : edge
            }),
            h('text', {
              x: item.x + 14, y: item.y + 23, fontSize: 13, fontWeight: 650, fill: 'var(--lw-text)'
            }, mindmapTruncate(item.title, 22)),
            h('text', {
              x: item.x + 14, y: item.y + 44, fontSize: 11, fill: muted
            }, mindmapTruncate(meta, 30)),
            item.classColors.slice(0, 4).map((color, index) => h('circle', {
              key: `${item.id}-dot-${index}`,
              cx: item.x + item.w - 16 - index * 11,
              cy: item.y + 14,
              r: 4,
              fill: color
            })),
            item.hasChildren ? h('text', {
              x: item.x + item.w - 14,
              y: item.y + item.h / 2 + 5,
              textAnchor: 'end',
              fontSize: 15,
              fontWeight: 700,
              fill: muted,
              'data-mm-toggle': item.id
            }, item.collapsed ? '+' : '−') : null
          );
        })
      );
    }
    function MindMapStage({ stageRef, layout, selectedId = null, query = '', zoom, pan, onZoom, onPan, onSelect, onToggle }) {
      const dragRef = useRef(null);
      useEffect(() => {
        const stage = stageRef?.current;
        if (!stage) return void 0;
        const wheel = (event) => {
          if (!event.ctrlKey && !event.metaKey) return;
          event.preventDefault();
          onZoom((current) => Math.max(0.3, Math.min(2.2, Math.round((current + (event.deltaY < 0 ? 0.1 : -0.1)) * 100) / 100)));
        };
        stage.addEventListener('wheel', wheel, { passive: false });
        return () => stage.removeEventListener('wheel', wheel);
      }, [stageRef, onZoom]);
      const onMouseDown = (event) => {
        if (event.button !== 0 || event.target.closest('[data-mm-id]')) return;
        dragRef.current = { x: event.clientX, y: event.clientY, pan };
      };
      const onMouseMove = (event) => {
        const drag = dragRef.current;
        if (!drag) return;
        onPan({ x: drag.pan.x + (event.clientX - drag.x), y: drag.pan.y + (event.clientY - drag.y) });
      };
      const onMouseUp = () => { dragRef.current = null; };
      const onClick = (event) => {
        const toggle = event.target.closest('[data-mm-toggle]');
        if (toggle) {
          onToggle?.(toggle.getAttribute('data-mm-toggle'));
          return;
        }
        const card = event.target.closest('[data-mm-id]');
        const id = card?.getAttribute('data-mm-id');
        if (id && id !== '__course__') onSelect?.(id);
      };
      return h(
        'div',
        {
          ref: stageRef,
          className: 'lw-mm-stage',
          onMouseDown,
          onMouseMove,
          onMouseUp,
          onMouseLeave: onMouseUp,
          onClick
        },
        h(
          'div',
          {
            className: 'lw-mm-canvas',
            style: {
              width: layout.width * zoom,
              height: layout.height * zoom,
              marginLeft: pan.x,
              marginTop: pan.y,
              transform: `scale(${zoom})`,
              transformOrigin: '0 0'
            }
          },
          h(MindMapSvg, { layout, selectedId, query })
        )
      );
    }
    function MindMapView({ course, node, classStates = [], onSelectNode, onBack, onExport }) {
      const [scope, setScope] = useState('all');
      const [collapsed, setCollapsed] = useState({});
      const [query, setQuery] = useState('');
      const [zoom, setZoom] = useState(1);
      const [pan, setPan] = useState({ x: 16, y: 16 });
      const stageRef = useRef(null);
      const ordinals = useMemo(() => nodeNumbers(course?.nodes ?? []), [course?.nodes]);
      const badges = useMemo(() => mindmapClassBadges(classStates), [classStates]);
      const layout = useMemo(
        () => mindmapLayout({
          nodes: course?.nodes ?? [],
          rootTitle: course?.fields?.name || '课程',
          nodeId: scope === 'node' && node ? node.id : null,
          collapsed,
          numbers: ordinals,
          classColors: badges.classColors,
          completed: badges.completed,
        }),
        [course?.nodes, course?.fields?.name, scope, node?.id, collapsed, ordinals, badges]
      );
      const applyView = (view) => {
        setZoom(view.zoom);
        setPan(view.pan);
        if (view.scroll) {
          requestAnimationFrame(() => stageRef.current?.scrollTo({ left: view.scroll.left, top: view.scroll.top, behavior: 'smooth' }));
        }
      };
      const fit = () => {
        const stage = stageRef.current;
        if (!stage) return;
        applyView(mindmapFitView(layout, stage.clientWidth, stage.clientHeight));
      };
      const focusNode = (id) => {
        const stage = stageRef.current;
        if (!stage) return;
        applyView(mindmapFocusView(layout, id ?? node?.id ?? layout.root?.id, stage.clientWidth, stage.clientHeight));
      };
      useEffect(() => {
        focusNode(node?.id ?? null);
      }, [course?.id, scope]);
      const adjustZoom = (delta) => setZoom((current) => Math.max(0.3, Math.min(2.2, Math.round((current + delta) * 100) / 100)));
      const locateQuery = (event) => {
        if (event.key !== 'Enter') return;
        const needle = query.trim().toLowerCase();
        if (!needle) return;
        const hit = layout.flat.find((item) => item.id !== '__course__' && item.title.toLowerCase().includes(needle));
        if (hit) focusNode(hit.id);
      };
      const openNode = (id) => {
        onSelectNode?.(id);
        onBack?.();
      };
      return h(
        'div',
        { className: 'lw-mm' },
        h(
          'div',
          { className: 'lw-mm-bar' },
          h('button', { className: 'lw-btn lw-btn-back', onClick: onBack }, '← 返回正文'),
          h(
            'div',
            { className: 'lw-mm-seg' },
            h('button', { className: scope === 'all' ? 'lw-mm-on' : '', onClick: () => setScope('all') }, '整本教材'),
            h('button', { className: scope === 'node' ? 'lw-mm-on' : '', disabled: !node, onClick: () => setScope('node') }, '聚焦当前节')
          ),
          h('input', {
            className: 'lw-mm-input',
            placeholder: '搜索节点，回车定位…',
            value: query,
            onChange: (event) => setQuery(event.target.value),
            onKeyDown: locateQuery
          }),
          h('div', { className: 'lw-grow' }),
          h('button', { className: 'lw-btn lw-btn-ghost', title: '定位并居中当前节', onClick: () => focusNode(node?.id ?? null) }, '定位当前'),
          h('button', { className: 'lw-btn lw-btn-ghost', title: '适应画布，显示整张导图', onClick: fit }, '适应全图'),
          h('div', { className: 'lw-mm-zoom' },
            h('button', { className: 'lw-btn lw-btn-ghost', title: '缩小', onClick: () => adjustZoom(-0.1) }, '−'),
            h('span', { style: { minWidth: 40, textAlign: 'center' } }, `${Math.round(zoom * 100)}%`),
            h('button', { className: 'lw-btn lw-btn-ghost', title: '放大', onClick: () => adjustZoom(0.1) }, '+')
          ),
          h('button', {
            className: 'lw-btn lw-btn-primary',
            title: '导出 SVG / PNG / PDF / Markdown 大纲，可存入资料库「思维导图」分类',
            onClick: () => onExport?.({ scope, collapsed })
          }, '导出')
        ),
        h(MindMapStage, {
          stageRef,
          layout,
          selectedId: node?.id,
          query,
          zoom,
          pan,
          onZoom: setZoom,
          onPan: setPan,
          onSelect: openNode,
          onToggle: (id) => setCollapsed((before) => ({ ...before, [id]: !before[id] }))
        }),
        h(
          'div',
          { className: 'lw-mm-hint' },
          h('span', null, `共 ${layout.count} 个节点`),
          h('span', null, '单击节点打开正文 · 点 ± 折叠子树 · Ctrl+滚轮缩放 · 拖空白处平移'),
          classStates.map(({ cls, color }) => h('span', {
            key: cls.id,
            className: 'lw-mm-legend',
            title: `${cls.name}：当前讲到的位置`
          }, h('i', { style: { background: color } }), cls.name))
        )
      );
    }
    const formatSize = (bytes) => {
      if (!Number.isFinite(bytes)) return '';
      if (bytes < 1024) return `${bytes} B`;
      if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
      return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
    };
    const extOf = (name) => {
      const text2 = String(name ?? '');
      const dot = text2.lastIndexOf('.');
      return dot < 0 ? '—' : text2.slice(dot + 1).toUpperCase();
    };
    const QUESTION_TYPES = [
      { key: 'choice', name: '选择题' },
      { key: 'judge', name: '判断题' },
      { key: 'blank', name: '填空题' },
      { key: 'short', name: '简答题' },
      { key: 'group', name: '复合题' }
    ];
    const OPTION_LABELS = 'ABCDEFGH'.split('');
    const newQuestion = (kind, counter) => ({
      id: `q-${Date.now().toString(36)}-${counter}`,
      kind,
      stem: '',
      options: kind === 'choice' ? ['', '', '', ''] : void 0,
      answer: kind === 'judge' ? 'true' : '',
      answers: kind === 'blank' ? [''] : void 0,
      points: kind === 'short' ? [] : void 0,
      children: kind === 'group' ? [] : void 0,
      explain: '',
      knowledge: '',
      difficulty: '易',
      score: kind === 'choice' ? 2 : kind === 'judge' ? 1 : 5
    });
    const scoreOf = (question) => Number(question.score ?? 0) + (Array.isArray(question.children) ? question.children.reduce((sum, child) => sum + scoreOf(child), 0) : 0);
    const countQuestions = (questions) => (questions ?? []).reduce((sum, question) => sum + 1 + (Array.isArray(question.children) ? countQuestions(question.children) : 0), 0);
    const dueDateOf = (homework, course) => {
      if (!homework) return '';
      if (homework.dueDate) return homework.dueDate;
      if (homework.date) return homework.date;
      const start = course?.fields?.startDate;
      if (!start) return '';
      const week = Number(homework.week);
      const weekday = Number(homework.weekday);
      if (!Number.isFinite(week) || !Number.isFinite(weekday)) return '';
      const base2 = new Date(start);
      if (Number.isNaN(base2.getTime())) return '';
      base2.setDate(base2.getDate() + (week - 1) * 7 + (weekday - 1) + Number(homework.extraDays || 0));
      if (Number.isNaN(base2.getTime())) return '';
      return base2.toISOString().slice(0, 10);
    };
    function MathDialog({ initial = '', initialDisplay = false, onApply, onClose }) {
      const [latex, setLatex] = useState(initial.replace(/^\$+|\$+$/g, ''));
      const [display, setDisplay] = useState(initialDisplay);
      const preview = useMemo(() => renderMathHtml(`${display ? '$$' : '$'}${latex || 'x^2'}${display ? '$$' : '$'}`), [latex, display]);
      const append2 = (snippet) => setLatex((prev) => prev + snippet);
      return h(
        'div',
        { className: 'lw-mask', onMouseDown: onClose },
        h(
          'div',
          {
            className: 'lw-modal lw-modal-wide',
            onMouseDown: (event) => event.stopPropagation(),
            onClick: (event) => event.stopPropagation()
          },
          h(
            'div',
            { className: 'lw-modal-head' },
            h(
              'div',
              null,
              h('h3', null, '插入公式（LaTeX）'),
              h('div', { className: 'lw-modal-sub' }, '可直接输入或粘贴 LaTeX，点符号快速插入；导出 Word 会转成可编辑的原生公式。')
            ),
            h('button', { className: 'lw-modal-close', title: '关闭', onClick: onClose }, '×')
          ),
          h(
            'div',
            { className: 'lw-modal-body' },
            h('input', {
              className: 'lw-input',
              placeholder: "例如 F=\\frac{Gm_1m_2}{r^2}，或直接粘贴 LaTeX",
              value: latex,
              onChange: (event) => setLatex(event.target.value),
              style: { fontFamily: 'ui-monospace, Consolas, monospace' }
            }),
            h(
              'div',
              { className: 'lw-math-row' },
              h('span', { className: 'lw-count' }, '显示方式'),
              h(
                'button',
                { className: `lw-btn lw-btn-ghost ${display ? '' : 'lw-btn-primary'}`, onClick: () => setDisplay(false) },
                '行内 $...$'
              ),
              h(
                'button',
                { className: `lw-btn lw-btn-ghost ${display ? 'lw-btn-primary' : ''}`, onClick: () => setDisplay(true) },
                '独占一行 $$...$$'
              )
            ),
            h('div', { className: 'lw-math-preview', dangerouslySetInnerHTML: { __html: preview } }),
            h(
              'div',
              { className: 'lw-math-groups' },
              MATH_PALETTE.map(
                (group) => h(
                  'div',
                  { key: group.group },
                  h('div', { className: 'lw-math-group-title' }, group.group),
                  h(
                    'div',
                    { className: 'lw-math-chips' },
                    group.items.map(
                      (item, at2) => h(
                        'button',
                        { key: at2, className: 'lw-math-chip', title: item.hint || item.insert, onClick: () => append2(item.insert) },
                        item.label
                      )
                    )
                  )
                )
              )
            ),
            h('div', { className: 'lw-math-group-title', style: { marginTop: 12 } }, '常用公式模板'),
            h(
              'div',
              { className: 'lw-math-tpls' },
              MATH_TEMPLATES.map(
                (tpl) => h('button', { key: tpl.label, className: 'lw-math-chip', onClick: () => setLatex(tpl.latex) }, tpl.label)
              )
            )
          ),
          h(
            'div',
            { className: 'lw-modal-foot' },
            h('span', { className: 'lw-grow' }),
            h('button', { className: 'lw-btn lw-btn-ghost', onClick: onClose }, TEXT.cancel),
            h(
              'button',
              {
                className: 'lw-btn lw-btn-primary',
                onClick: () => {
                  const clean = latex.trim();
                  if (clean) onApply(`${display ? '$$' : '$'}${clean}${display ? '$$' : '$'}`);
                  onClose();
                }
              },
              '插入公式'
            )
          )
        )
      );
    }
    /** Convert a legacy plain stem (with fenced code / LaTeX) into editable HTML. */
    const htmlFromPlainStem = (text) => {
      const src = String(text ?? '');
      if (!src.trim()) return '<p></p>';
      if (src.includes('```')) {
        return src.split(/(```[^\n]*\r?\n[\s\S]*?```)/g).map((part) => {
          const fence = part.match(/^```[^\n]*\r?\n([\s\S]*?)```$/);
          if (fence) return `<pre><code>${escapeHtml(fence[1].replace(/\r?\n$/, ''))}</code></pre>`;
          return part.trim() ? `<p>${escapeHtml(part).replace(/\n/g, '<br>')}</p>` : '';
        }).join('') || '<p></p>';
      }
      return src.split('\n').map((line) => `<p>${escapeHtml(line) || '<br>'}</p>`).join('');
    };
    /** Derive the plain-text stem kept for search, navigation and legacy exports. */
    const plainFromStemHtml = (html) => String(html ?? '')
      .replace(/<(?:br|\/p|\/div|\/li|\/h[1-6]|\/pre|\/tr)[^>]*>/gi, '\n')
      .replace(/<[^>]+>/g, '')
      .replace(/&nbsp;/g, ' ')
      .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'")
      .replace(/&amp;/g, '&')
      .replace(/\n{3,}/g, '\n\n')
      .trim();
    /** Fill-in answers may live in `answers` (editor) or `answer` (imported papers). */
    const blankAnswers = (question) => {
      const source = Array.isArray(question?.answers) && question.answers.some((item) => String(item ?? '').trim())
        ? question.answers
        : question?.answer;
      const list = Array.isArray(source) ? source : String(source ?? '').split(/[；;]/);
      return list.map((item) => String(item ?? '').trim()).filter(Boolean);
    };
    /** Split a stem into prose and fenced code blocks, preserving line breaks. */
    const parseStemBlocks = (text) => {
      const src = String(text ?? '');
      const blocks = [];
      const fence = /```([^\n`]*)\n?([\s\S]*?)```/g;
      let last = 0;
      for (const match of src.matchAll(fence)) {
        const prose = src.slice(last, match.index).trimEnd();
        if (prose.trim()) blocks.push({ type: 'text', value: prose });
        const code = match[2].replace(/\n$/, '');
        if (code.trim()) blocks.push({ type: 'code', lang: (match[1] || '').trim(), value: code });
        last = match.index + match[0].length;
      }
      const tail = src.slice(last).trimEnd();
      if (tail.trim()) blocks.push({ type: 'text', value: tail });
      return blocks.length ? blocks : [{ type: 'text', value: src }];
    };
    const renderStemBlocks = (text, mathHtml) => h(
      'div',
      { className: 'lw-paper-stem' },
      parseStemBlocks(text).map((block, index) => block.type === 'code'
        ? h(
            'div',
            { key: index, className: 'lw-paper-code-wrap' },
            block.lang ? h('div', { className: 'lw-paper-code-lang' }, block.lang) : null,
            h('pre', { className: 'lw-paper-code' }, h('code', { dangerouslySetInnerHTML: { __html: escapeHtml2(block.value) } }))
          )
        : String(block.value).split('\n').map((line, li) => h(
            'div',
            { key: `${index}-${li}`, className: 'lw-paper-stem-line', ...mathHtml(line || ' ') }
          )))
    );
    function QuestionStemRich({ question, onChange, onUploadFile, resolveUrl, onFormula }) {
      return h(RichText, {
        key: `${question.id}:stem`,
        nodeId: question.id,
        html: question.stemHtml || htmlFromPlainStem(question.stem),
        plain: '',
        articlePreset: '',
        compactToolbar: true,
        onSave: (nextHtml) => {
          const clean = sanitizeRichHtml(nextHtml);
          onChange({ ...question, stemHtml: clean, stem: plainFromStemHtml(clean) });
        },
        onUploadFile,
        resolveUrl,
        onUploadMedia: () => onUploadFile,
        onFormula
      });
    }
    function MathField({ value, onChange, placeholder, rows, multiline, style: style2 }) {
      const [open2, setOpen] = useState(false);
      const ref = useRef(null);
      const sel = useRef(null);
      const remember = () => {
        const el = ref.current;
        if (el) sel.current = { start: el.selectionStart, end: el.selectionEnd };
      };
      const insert = (snippet) => {
        const text2 = String(value ?? '');
        const pos = sel.current;
        const start = pos ? Math.min(pos.start, text2.length) : text2.length;
        const end = pos ? Math.min(Math.max(pos.end, start), text2.length) : text2.length;
        onChange(text2.slice(0, start) + snippet + text2.slice(end));
        sel.current = null;
      };
      const props = {
        className: multiline ? 'lw-area' : 'lw-input',
        placeholder,
        value: value ?? '',
        ref,
        style: style2 ?? (multiline ? void 0 : { flex: 1, minWidth: 0 }),
        onSelect: remember,
        onBlur: remember,
        onChange: (event) => onChange(event.target.value)
      };
      if (multiline) props.rows = rows ?? 2;
      return h(
        'div',
        { className: 'lw-math-field', style: { flex: 1, minWidth: 0 } },
        h(
          'div',
          { style: { display: 'flex', alignItems: 'flex-start', gap: 6, flex: 1, minWidth: 0 } },
          multiline ? h('textarea', props) : h('input', props),
          h('button', { type: 'button', className: 'lw-math-btn', title: '插入物理/数学公式', onClick: () => setOpen(true) }, 'fx')
        ),
        hasMath(value) ? h('div', { className: 'lw-math-preview', style: { margin: '4px 0 0', padding: '4px 8px', minHeight: 0 }, dangerouslySetInnerHTML: { __html: renderMathHtml(value) } }) : null,
        open2 ? h(MathDialog, { initial: '', onApply: insert, onClose: () => setOpen(false) }) : null
      );
    }
    const BATCH_SAMPLE = [
      '一、选择题',
      "1. 质量为 $m=2\\,\\mathrm{kg}$ 的物体在合力作用下产生 $a=3\\,\\mathrm{m/s^2}$ 的加速度，则所受合力大小为（　）（3 分）",
      "A. $3\\,\\mathrm{N}$",
      "B. $6\\,\\mathrm{N}$",
      "C. $9\\,\\mathrm{N}$",
      "D. $12\\,\\mathrm{N}$",
      '答案：B',
      "解析：由牛顿第二定律 $F=ma=2\\times 3=6\\,\\mathrm{N}$，故选 B。",
      '知识点：牛顿第二定律',
      "2. 质量 $m=2\\,\\mathrm{kg}$、速度 $v=4\\,\\mathrm{m/s}$ 的物体，其动能为（　）（3 分）",
      "A. $8\\,\\mathrm{J}$",
      "B. $16\\,\\mathrm{J}$",
      "C. $32\\,\\mathrm{J}$",
      "D. $64\\,\\mathrm{J}$",
      '答案：B',
      "解析：$E_k=\\frac{1}{2}mv^2=\\frac{1}{2}\\times 2\\times 4^2=16\\,\\mathrm{J}$。",
      '二、填空题',
      "3. 一元二次方程 $ax^2+bx+c=0\\ (a\\neq 0)$ 的求根公式为 ____ 。（4 分）",
      "答案：$x=\\frac{-b\\pm\\sqrt{b^2-4ac}}{2a}$",
      "4. 计算定积分 $\\int_0^1 x^2\\,dx=$ ____ 。（4 分）",
      "答案：$\\frac{1}{3}$",
      '三、判断题',
      '5. 物体加速度为零时，速度一定为零。（　）（2 分）',
      '答案：错误',
      '解析：匀速直线运动中加速度为零，但速度不为零。',
      '四、简答题',
      '6. 由牛顿第二定律推导匀加速直线运动的速度—位移关系。（8 分）',
      "参考答案：由 $v=v_0+at$ 与 $s=v_0t+\\frac{1}{2}at^2$ 消去 $t$，得",
      '$$v^2-v_0^2=2as$$',
      '评分点：写出速度公式；写出位移公式；消去时间 $t$；得出 $v^2-v_0^2=2as$',
      "解析：也可由动能定理 $W=\\Delta E_k$ 直接导出。"
    ].join("\n");
    const BATCH_HINTS = [
      { label: '1.', insert: '1. ', title: '新题题号' },
      { label: 'A.', insert: 'A. ', title: '选项' },
      { label: '答案：', insert: '答案：', title: '答案' },
      { label: '解析：', insert: '解析：', title: '解析' },
      { label: '$...$', insert: '$ $', title: '行内公式' },
      { label: '$$...$$', insert: "$$\n\n$$", title: '独立公式' }
    ];
    function BatchImportDialog({ onImport, onClose }) {
      const [raw, setRaw] = useState('');
      const areaRef = useRef(null);
      const parsed = useMemo(() => parseQuestionText(raw), [raw]);
      const stats = useMemo(() => {
        const counts = {};
        for (const q of parsed.questions) {
          const name = QUESTION_TYPES.find((t) => t.key === q.kind)?.name ?? q.kind;
          counts[name] = (counts[name] ?? 0) + 1;
        }
        return Object.entries(counts);
      }, [parsed]);
      const insert = (snippet) => {
        const el = areaRef.current;
        const text2 = String(raw ?? '');
        const start = el ? Math.min(el.selectionStart, text2.length) : text2.length;
        const end = el ? Math.min(Math.max(el.selectionEnd, start), text2.length) : text2.length;
        setRaw(text2.slice(0, start) + snippet + text2.slice(end));
        const pos = start + snippet.length;
        setTimeout(() => {
          if (el) {
            el.focus();
            el.setSelectionRange(Math.min(pos, el.value.length), Math.min(pos, el.value.length));
          }
        }, 0);
      };
      return h(
        'div',
        { className: 'lw-mask lw-batch-mask', onMouseDown: onClose },
        h(
          'div',
          {
            className: 'lw-modal lw-batch-modal',
            onMouseDown: (event) => event.stopPropagation(),
            onClick: (event) => event.stopPropagation()
          },
          h(
            'div',
            { className: 'lw-modal-head' },
            h(
              'div',
              { className: 'lw-batch-head' },
              h('div', { className: 'lw-batch-badge' }, '∑'),
              h(
                'div',
                null,
                h('h3', null, '批量录入题目'),
                h('div', { className: 'lw-modal-sub' }, '粘贴整段题目，边贴边核对识别结果；公式支持 $...$ 与 $$...$$。题目前加 1. / 2. 拆成多题，只贴一段也会作为 1 题导入。')
              )
            ),
            h('button', { className: 'lw-modal-close', title: '关闭', onClick: onClose }, '×')
          ),
          h(
            'div',
            { className: 'lw-modal-body' },
            h(
              'div',
              { className: 'lw-batch-grid' },
              h(
                'div',
                { className: 'lw-batch-pane' },
                h(
                  'div',
                  { className: 'lw-batch-pane-head' },
                  h('span', { className: 'lw-batch-pane-title' }, '粘贴题目'),
                  h('span', { className: 'lw-grow' }),
                  h('button', { className: 'lw-btn lw-btn-ghost', onClick: () => setRaw(BATCH_SAMPLE) }, '填入示例'),
                  raw ? h('button', { className: 'lw-btn lw-btn-ghost', onClick: () => setRaw('') }, '清空') : null
                ),
                h(
                  'div',
                  { className: 'lw-batch-hints' },
                  BATCH_HINTS.map(
                    (hint) => h('button', { key: hint.label, className: 'lw-batch-hint', title: hint.title, onClick: () => insert(hint.insert) }, hint.label)
                  )
                ),
                h('textarea', {
                  ref: areaRef,
                  className: 'lw-batch-area',
                  placeholder: "一、选择题\n1. 物体受力 $F=ma$，合力为（　）\nA. $2\\,\\mathrm{N}$\nB. $6\\,\\mathrm{N}$\n答案：B\n解析：由牛顿第二定律……",
                  value: raw,
                  onChange: (event) => setRaw(event.target.value)
                }),
                h('div', { className: 'lw-batch-pane-foot' }, h('span', null, `${raw.length} 字符 · ${raw ? raw.split("\n").length : 0} 行`))
              ),
              h(
                'div',
                { className: 'lw-batch-pane' },
                h(
                  'div',
                  { className: 'lw-batch-pane-head' },
                  h('span', { className: 'lw-batch-pane-title' }, '识别预览'),
                  h('span', { className: 'lw-grow' }),
                  h(
                    'div',
                    { className: 'lw-batch-summary' },
                    h('span', { className: 'lw-batch-stat' }, `共 ${parsed.questions.length} 题`),
                    stats.map(([name, count]) => h('span', { key: name, className: 'lw-batch-stat' }, `${name} ${count}`)),
                    parsed.skipped ? h('span', { className: 'lw-batch-stat lw-batch-stat-warn' }, `跳过 ${parsed.skipped} 行`) : null
                  )
                ),
                parsed.questions.length ? h(
                  'div',
                  { className: 'lw-batch-list' },
                  parsed.questions.map((q, at2) => {
                    const answers = [];
                    if (q.kind === 'choice') answers.push(`答案：${q.answer || '—'}`);
                    if (q.kind === 'judge') answers.push(`答案：${q.answer === 'true' ? '正确' : '错误'}`);
                    if (q.kind === 'blank') answers.push(`答案：${blankAnswers(q).join('；') || '—'}`);
                    if (q.kind === 'short' && q.answer) answers.push(`参考答案：${q.answer}`);
                    if ((q.points ?? []).length > 0) answers.push(`评分点：${q.points.join('；')}`);
                    return h(
                      'div',
                      { key: at2, className: 'lw-batch-item' },
                      h('div', { className: 'lw-batch-item-no' }, String(at2 + 1)),
                      h(
                        'div',
                        { className: 'lw-batch-item-main' },
                        h(
                          'div',
                          { className: 'lw-batch-item-top' },
                          h('span', { className: 'lw-batch-kind' }, QUESTION_TYPES.find((t) => t.key === q.kind)?.name ?? q.kind),
                          q.score ? h('span', { className: 'lw-count' }, `${q.score} 分`) : null
                        ),
                        h('div', { dangerouslySetInnerHTML: { __html: renderMathHtml(q.stem.slice(0, 180)) } }),
                        q.kind === 'choice' && (q.options ?? []).length > 0 ? h(
                          'div',
                          { className: 'lw-batch-opts' },
                          q.options.map(
                            (option, oi) => h('div', { key: oi, dangerouslySetInnerHTML: { __html: renderMathHtml(`${'ABCDEFGH'[oi] ?? oi + 1}. ${option || '—'}`) } })
                          )
                        ) : null,
                        answers.length > 0 ? h('div', { className: 'lw-batch-answer', dangerouslySetInnerHTML: { __html: renderMathHtml(answers.join('　')) } }) : null,
                        q.explain ? h('div', { className: 'lw-batch-explain', dangerouslySetInnerHTML: { __html: renderMathHtml(`解析：${q.explain}`) } }) : null
                      )
                    );
                  })
                ) : h(
                  'div',
                  { className: 'lw-batch-empty' },
                  h('div', { className: 'lw-batch-empty-icon' }, '∑'),
                  h('div', null, raw.trim() ? '未识别到题目，试试在题目前加「1.」' : '在左侧粘贴题目，这里会实时显示识别结果'),
                  h('div', { style: { fontSize: 11 } }, '点「填入示例」可一键试用')
                )
              )
            )
          ),
          h(
            'div',
            { className: 'lw-modal-foot' },
            h('span', { className: 'lw-count' }, parsed.questions.length ? `将导入 ${parsed.questions.length} 道题，导入后可继续编辑` : '等待粘贴题目'),
            h('span', { className: 'lw-grow' }),
            h('button', { className: 'lw-btn lw-btn-ghost', onClick: onClose }, TEXT.cancel),
            h(
              'button',
              {
                className: 'lw-btn lw-btn-primary',
                disabled: parsed.questions.length === 0,
                onClick: () => {
                  if (parsed.questions.length) onImport(parsed.questions);
                  onClose();
                }
              },
              `导入 ${parsed.questions.length} 题`
            )
          )
        )
      );
    }
    const MEDIA_ACCEPT = 'image/*,audio/*,video/*,.pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.txt,.md,.zip';
    const mediaUrlCache = new Map();
    const mediaId = () => `m-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
    function RichStemView({ html, resolveUrl, className }) {
      const [resolved, setResolved] = useState(() => renderMathInHtml(sanitizeRichHtml(html), 'html'));
      useEffect(() => {
        let alive = true;
        const clean = sanitizeRichHtml(html);
        if (!resolveUrl) {
          setResolved(renderMathInHtml(clean, 'html'));
          return () => { alive = false; };
        }
        const holder = document.createElement('div');
        holder.innerHTML = clean;
        const images = Array.from(holder.querySelectorAll('img[src]'))
          .filter((img) => !/^(?:data:|blob:|https?:|\/)/i.test(img.getAttribute('src') || ''));
        Promise.all(images.map(async (img) => {
          const url = await resolveUrl(img.getAttribute('src'));
          if (url) img.setAttribute('src', url);
        })).then(() => {
          if (alive) setResolved(renderMathInHtml(holder.innerHTML, 'html'));
        }).catch(() => {});
        return () => { alive = false; };
      }, [html, resolveUrl]);
      return h('div', { className, dangerouslySetInnerHTML: { __html: resolved } });
    }
    function MediaView({ item, call, resolveUrl }) {
      const [url, setUrl] = useState(() => mediaUrlCache.get(item?.path) ?? '');
      useEffect(() => {
        const target = item?.path;
        if (!target) return;
        if (mediaUrlCache.has(target)) {
          setUrl(mediaUrlCache.get(target));
          return;
        }
        let alive = true;
        Promise.resolve(resolveUrl?.(target)).then((blobUrl) => {
          if (blobUrl) {
            if (alive) setUrl(blobUrl);
            return blobUrl;
          }
          return call?.('assetbinary', { path: target });
        }).then((outcome) => {
          if (!alive || !outcome) return;
          if (typeof outcome === 'string') return;
          if (!outcome?.ok) return;
          const dataUrl = `data:${outcome.data?.mime || 'application/octet-stream'};base64,${outcome.data?.base64 || ''}`;
          mediaUrlCache.set(target, dataUrl);
          setUrl(dataUrl);
        }).catch(() => {});
        return () => { alive = false; };
      }, [item?.path, call, resolveUrl]);
      const kind = mediaKind(item?.name || item?.path || '');
      const label = item?.name || String(item?.path ?? '').replace(/^[a-z0-9]+-/, '') || '附件';
      return h(
        'div',
        { className: `lw-qmedia-item lw-qmedia-${kind}` },
        kind === 'image' ? (url ? h('img', { src: url, alt: label, className: 'lw-qmedia-img' }) : h('span', { className: 'lw-qmedia-loading' }, '图片加载中…'))
          : kind === 'audio' ? (url ? h('audio', { src: url, controls: true, className: 'lw-qmedia-audio' }) : h('span', { className: 'lw-qmedia-loading' }, '音频加载中…'))
          : kind === 'video' ? (url ? h('video', { src: url, controls: true, className: 'lw-qmedia-video' }) : h('span', { className: 'lw-qmedia-loading' }, '视频加载中…'))
          : h('a', {
            className: 'lw-qmedia-file',
            href: url || void 0,
            download: label,
            title: url ? label : '文件超过 8 MB，请在资料库中打开'
          }, `📎 ${label}`),
        h('span', { className: 'lw-qmedia-name', title: label }, label)
      );
    }
    function MediaDisplay({ question, slot, call, resolveUrl }) {
      const items = (question?.media ?? []).filter((item) => item.slot === slot);
      return items.length ? h('div', { className: 'lw-qmedia-display' }, items.map((item) => h(MediaView, { key: item.id || item.path, item, call, resolveUrl }))) : null;
    }
    function MediaSlot({ question, slot, label, call, courseId, assets, onChange, onError, compact, inline, resolveUrl }) {
      const items = (question.media ?? []).filter((item) => item.slot === slot);
      const [busy2, setBusy2] = useState(false);
      const [pickerOpen, setPickerOpen] = useState(false);
      const upload = (accept) => {
        const input = document.createElement('input');
        input.type = 'file';
        input.multiple = true;
        if (accept !== '*') input.accept = accept || MEDIA_ACCEPT;
        input.onchange = async () => {
          const files = Array.from(input.files ?? []);
          if (files.length === 0) return;
          setBusy2(true);
          const added = [];
          try {
            for (const file of files) {
              // Reuse the same file in this course's library instead of failing duplicate-name checks.
              const existing = (assets ?? []).find((asset) => asset.label === file.name && asset.size === file.size);
              let savedPath = existing?.path;
              if (!savedPath) {
                const base64 = await fileToBase64(file);
                const result = await call('mediaimport', { courseId, fileName: file.name, base64 });
                if (!result?.ok) {
                  onError?.(result?.message ?? `上传失败：${file.name}`);
                  continue;
                }
                savedPath = result.data.path;
              }
              added.push({ id: mediaId(), slot, kind: mediaKind(file.name), name: file.name, path: savedPath, mime: file.type || '', size: file.size });
            }
            if (added.length) onChange([...(question.media ?? []), ...added]);
          } catch (failure) {
            onError?.(`上传失败：${failure?.message ?? failure}`);
          } finally {
            setBusy2(false);
          }
        };
        input.click();
      };
      const addExisting = (asset) => {
        onChange([...(question.media ?? []), {
          id: mediaId(), slot, kind: mediaKind(asset.label), name: asset.label, path: asset.path, size: asset.size
        }]);
        setPickerOpen(false);
      };
      const remove = (id) => onChange((question.media ?? []).filter((item) => item.id !== id));
      const choices = (assets ?? []).filter((asset) => !items.some((item) => item.path === asset.path)).slice(0, 40);
      const itemList = items.length ? h(
        'div',
        { className: 'lw-qmedia-list' },
        items.map((item) => h(
          'div',
          { key: item.id || item.path, className: 'lw-qmedia-edit-item' },
          h(MediaView, { item, call, resolveUrl }),
          h('button', { type: 'button', className: 'lw-qmedia-del', title: '移除附件', onClick: () => remove(item.id) }, '×')
        ))
      ) : null;
      if (inline) return h(
        'div',
        { className: 'lw-qmedia-inline' },
        h('button', { type: 'button', className: 'lw-qmedia-btn', disabled: busy2, title: `${label || '添加附件'}`, onClick: () => upload('*') }, '📎'),
        itemList
      );
      return h(
        'div',
        { className: 'lw-qmedia-slot' },
        h(
          'div',
          { className: 'lw-qmedia-bar' },
          ...(compact
            ? [h('button', { key: 'add', type: 'button', className: 'lw-qmedia-btn', disabled: busy2, onClick: () => upload('*') }, `+ ${label || '附件'}`)]
            : [
              h('span', { key: 'label', className: 'lw-qmedia-label' }, `${label || '附件'}：`),
              h('button', { key: 'img', type: 'button', className: 'lw-qmedia-btn', disabled: busy2, onClick: () => upload('image/*') }, '+ 图片'),
              h('button', { key: 'audio', type: 'button', className: 'lw-qmedia-btn', disabled: busy2, onClick: () => upload('audio/*') }, '+ 音频'),
              h('button', { key: 'video', type: 'button', className: 'lw-qmedia-btn', disabled: busy2, onClick: () => upload('video/*') }, '+ 视频'),
              h('button', { key: 'file', type: 'button', className: 'lw-qmedia-btn', disabled: busy2, onClick: () => upload('*') }, '+ 文件')
            ]),
          assets?.length ? h('button', { key: 'lib', type: 'button', className: 'lw-qmedia-btn', onClick: () => setPickerOpen(!pickerOpen) }, '资料库') : null
        ),
        pickerOpen ? h(
          'div',
          { className: 'lw-qmedia-picker' },
          h('span', { className: 'lw-count' }, '从课程资料库选择：'),
          choices.map((asset) => h('button', { key: asset.path, type: 'button', className: 'lw-qmedia-pick', title: asset.label, onClick: () => addExisting(asset) }, asset.label))
        ) : null,
        itemList
      );
    }
    function QuestionEditor({ question, index, onChange, onRemove, depth = 0, call, courseId, assets, onError, onUploadFile, resolveUrl, onFormula }) {
      const patch = (next) => onChange({ ...question, ...next });
      const mediaProps = (slot, label) => ({
        question, slot, label, call, courseId, assets, onError, resolveUrl,
        onChange: (media) => patch({ media })
      });
      const label = depth === 0 ? `${index + 1}.` : '';
      return h(
        'div',
        { className: `lw-qcard ${depth > 0 ? 'lw-qcard-sub' : ''}` },
        h(
          'div',
          { className: 'lw-qcard-head' },
          h('span', { className: 'lw-qcard-kind' }, label, QUESTION_TYPES.find((type) => type.key === question.kind)?.name ?? question.kind),
          h('span', { className: 'lw-grow' }),
          h('input', {
            className: 'lw-input lw-qscore',
            type: 'number',
            min: 0,
            value: question.score ?? 0,
            onChange: (event) => patch({ score: Number(event.target.value) }),
            title: '分值'
          }),
          h('span', { className: 'lw-count' }, '分'),
          h('button', { className: 'lw-btn lw-btn-ghost', onClick: onRemove }, '删除')
        ),
        h(QuestionStemRich, {
          question, onChange, onUploadFile, resolveUrl, onFormula
        }),
        h(MediaSlot, { ...mediaProps('stem', '题干附件（音频/视频/文件）'), compact: true }),
        question.kind === 'choice' ? h(
          'div',
          { className: 'lw-qopts' },
          (question.options ?? []).map(
            (option, optionIndex) => {
              const optionLabel = OPTION_LABELS[optionIndex] ?? String(optionIndex + 1);
              const isAnswer = (question.answer ?? '') === optionLabel;
              return h(
                'div',
                { key: optionIndex, className: 'lw-qopt-wrap' },
                h(
                  'div',
                  { className: 'lw-qopt' },
                  h(
                    'button',
                    {
                      type: 'button',
                      className: 'lw-qopt-label' + (isAnswer ? ' lw-qopt-label-on' : ''),
                      title: isAnswer ? '取消正确答案' : `将 ${optionLabel} 设为正确答案`,
                      'aria-label': isAnswer ? `取消 ${optionLabel} 正确答案` : `将 ${optionLabel} 设为正确答案`,
                      onMouseDown: (event) => event.preventDefault(),
                      onClick: () => patch({ answer: isAnswer ? '' : optionLabel })
                    },
                    optionLabel
                  ),
                  h(MathField, {
                    placeholder: `选项 ${optionLabel}`,
                    value: option,
                    onChange: (value) => {
                      const options = [...question.options ?? []];
                      options[optionIndex] = value;
                      patch({ options });
                    }
                  }),
                  h(
                    'button',
                    {
                      className: 'lw-btn lw-btn-ghost',
                      onClick: () => {
                        const options = (question.options ?? []).filter((_, at2) => at2 !== optionIndex);
                        let answer = question.answer ?? '';
                        if (answer === optionLabel) answer = '';
                        else if (OPTION_LABELS.includes(answer)) {
                          const answerIndex = OPTION_LABELS.indexOf(answer);
                          if (answerIndex > optionIndex) answer = OPTION_LABELS[answerIndex - 1];
                        }
                        patch({ options, answer });
                      }
                    },
                    '−'
                  )
                ),
                h(MediaSlot, { ...mediaProps(`option:${optionIndex}`, `${optionLabel} 选项附件`), inline: true })
              );
            }
          ),
          h('button', { className: 'lw-btn lw-btn-ghost', onClick: () => patch({ options: [...question.options ?? [], ''] }) }, '+ 选项'),
          h(
            'div',
            { className: 'lw-qrow' },
            h('span', { className: 'lw-count' }, '正确答案'),
            h(
              'select',
              {
                className: 'lw-input lw-qselect',
                value: question.answer ?? '',
                onChange: (event) => patch({ answer: event.target.value })
              },
              ['', ...(question.options ?? []).map((_, at2) => OPTION_LABELS[at2] ?? String(at2 + 1))].map(
                (label2) => h('option', { key: label2 || 'empty', value: label2 }, label2 || '未选择')
              )
            )
          ),
          h(MediaSlot, mediaProps('answer', '答案附件（可传图片/文件）'))
        ) : null,
        question.kind === 'judge' ? h(
          'div',
          { className: 'lw-qrow' },
          h('span', { className: 'lw-count' }, '正确答案'),
          h(
            'select',
            {
              className: 'lw-input lw-qselect',
              value: question.answer ?? 'true',
              onChange: (event) => patch({ answer: event.target.value })
            },
            h('option', { value: 'true' }, '正确'),
            h('option', { value: 'false' }, '错误')
          ),
          h(MediaSlot, mediaProps('answer', '答案附件（可传图片/文件）'))
        ) : null,
      question.kind === 'blank' ? h(
        'div',
        null,
        h(MathField, {
          placeholder: '各空答案，用中文分号分隔',
          value: blankAnswers(question).join('；'),
          onChange: (value) => patch({ answers: value.split('；'), answer: '' })
        }),
        h(MediaSlot, mediaProps('answer', '答案附件（可传图片/文件）'))
      ) : null,
      question.kind === 'short' ? h(
        'div',
        null,
        h(MathField, {
          multiline: true,
          rows: 3,
          placeholder: '参考答案',
          value: question.answer ?? '',
          onChange: (value) => patch({ answer: value })
        }),
        h(MediaSlot, mediaProps('answer', '答案附件（可传图片/文件）')),
        h('textarea', {
          className: 'lw-area',
          rows: 2,
          placeholder: '评分点，一行一条',
          value: (question.points ?? []).join("\n"),
          onChange: (event) => patch({ points: event.target.value.split("\n") })
        })
      ) : null,
        question.kind === 'group' ? h(
          'div',
          null,
          (question.children ?? []).map(
            (child, childIndex) => h(QuestionEditorMemo, {
              key: child.id,
              question: child,
              index: childIndex,
              depth: depth + 1,
              call,
              courseId,
              assets,
              onError,
              onUploadFile,
              resolveUrl,
              onFormula,
              onChange: (next) => {
                const children = [...question.children ?? []];
                children[childIndex] = next;
                patch({ children });
              },
              onRemove: () => patch({ children: (question.children ?? []).filter((_, at2) => at2 !== childIndex) })
            })
          ),
          h(
            'div',
            { className: 'lw-qrow' },
            ['choice', 'judge', 'blank', 'short'].map(
              (kind, at2) => h(
                'button',
                {
                  key: kind,
                  className: 'lw-btn lw-btn-ghost',
                  onClick: () => patch({ children: [...question.children ?? [], newQuestion(kind, at2)] })
                },
                `+ 子题（${QUESTION_TYPES.find((type) => type.key === kind)?.name}）`
              )
            )
          )
        ) : null,
        h(
          'div',
          { className: 'lw-qrow' },
          h('input', {
            className: 'lw-input',
            placeholder: '知识点',
            style: { maxWidth: 150 },
            value: question.knowledge ?? '',
            onChange: (event) => patch({ knowledge: event.target.value })
          }),
          h(
            'select',
            {
              className: 'lw-input lw-qselect',
              value: question.difficulty ?? '易',
              onChange: (event) => patch({ difficulty: event.target.value })
            },
            ['易', '中', '难'].map((level) => h('option', { key: level, value: level }, level))
          ),
          h(MathField, {
            placeholder: '解析（教师版可见）',
            value: question.explain ?? '',
            onChange: (value) => patch({ explain: value })
          })
        ),
        h(MediaSlot, mediaProps('explain', '解析附件'))
      );
    }
    const QuestionEditorMemo = React.memo(QuestionEditor, (prev, next) =>
      prev.question === next.question && prev.index === next.index && prev.depth === next.depth
      && prev.assets === next.assets && prev.call === next.call
      && prev.onUploadFile === next.onUploadFile && prev.resolveUrl === next.resolveUrl
    );
    function shuffleList(list) {
      const copy2 = [...list];
      for (let index = copy2.length - 1; index > 0; index -= 1) {
        const swap = Math.floor(Math.random() * (index + 1));
        [copy2[index], copy2[swap]] = [copy2[swap], copy2[index]];
      }
      return copy2;
    }
    function shuffleQuestions(questions) {
      const order = [];
      const buckets = /* @__PURE__ */ new Map();
      for (const question of questions) {
        if (!buckets.has(question.kind)) {
          buckets.set(question.kind, []);
          order.push(question.kind);
        }
        buckets.get(question.kind).push(question);
      }
      return order.flatMap((kind) => shuffleList(buckets.get(kind)));
    }
    function shuffleOptions(questions) {
      return questions.map((question) => {
        if (question.kind !== 'choice' || !Array.isArray(question.options) || question.options.length < 2) {
          return question;
        }
        const labels = 'ABCDEFGH';
        const correctIndex = Math.max(0, labels.indexOf(String(question.answer ?? 'A').toUpperCase()));
        const correctText = question.options[correctIndex] ?? question.options[0];
        const options = shuffleList(question.options);
        const answer = labels[Math.max(0, options.indexOf(correctText))] ?? 'A';
        return { ...question, options, answer };
      });
    }
    function buildPaper({ course, node, total = 100 }) {
      const text2 = String(node?.contentHtml ?? '').replace(/<style[\s\S]*?<\/style>/gi, ' ').replace(/<script[\s\S]*?<\/script>/gi, ' ').replace(/<\/(p|div|li|h[1-6]|tr|blockquote|pre)>/gi, "\n").replace(/<[^>]+>/g, '').replace(/&nbsp;/g, ' ').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&').replace(/\r/g, '');
      const sentences = text2.split(/[。！？\n]/).map((line) => line.replace(/\s+/g, ' ').trim()).filter((line) => line.length >= 12 && line.length <= 90 && !/^[-|:\s]+$/.test(line));
      const unique = [...new Set(sentences)];
      const knowledge = node?.title || course.fields?.name || '综合';
      const negate = (sentence) => {
        if (sentence.includes('不是')) return sentence.replace('不是', '是');
        if (sentence.includes('不能')) return sentence.replace('不能', '能');
        if (sentence.includes('不支持')) return sentence.replace('不支持', '支持');
        if (sentence.includes('不支持') === false && sentence.includes('支持')) return sentence.replace('支持', '不支持');
        if (sentence.includes('是')) return sentence.replace('是', '不是');
        if (sentence.includes('能')) return sentence.replace('能', '不能');
        return null;
      };
      const pool = [...unique];
      for (let index = 0; pool.length < 18 && unique.length > 0; index += 1) {
        const sentence = unique[index % unique.length];
        pool.push(index % 2 === 0 ? `在 ${knowledge} 中，${sentence}` : `${sentence}（见 ${knowledge}）`);
      }
      const take = (from2, count) => pool.length === 0 ? [] : Array.from({ length: count }, (_, offset) => pool[(from2 + offset) % pool.length]);
      const questions = [];
      let cursor = 0;
      const judgeSource = take(cursor, 6);
      cursor += 6;
      const judges = [];
      judgeSource.forEach((sentence, index) => {
        if (judges.length >= 4) return;
        const shouldFlip = index % 2 === 1;
        const flipped = shouldFlip ? negate(sentence) : null;
        const stem = flipped ?? sentence;
        judges.push({
          id: `gen-j${index}`,
          kind: 'judge',
          stem: stem.endsWith('。') ? stem : `${stem}。`,
          answer: flipped ? 'false' : 'true',
          score: 5,
          knowledge,
          explain: `原文：${sentence}`
        });
      });
      questions.push(...judges);
      const choices = [];
      for (let index = 0; index < 6 && pool.length >= 4; index += 1) {
        const correct = pool[index * 3 % pool.length];
        const options = [correct];
        for (let step = 1; options.length < 4 && step < pool.length; step += 1) {
          const candidate = pool[(index * 3 + step) % pool.length];
          if (!options.includes(candidate)) options.push(candidate);
        }
        if (options.length < 4) break;
        choices.push({
          id: `gen-c${index}`,
          kind: 'choice',
          stem: `关于「${knowledge}」，下列说法正确的是：`,
          options: options.map((option) => option.length > 60 ? `${option.slice(0, 58)}…` : option),
          answer: 'A',
          score: 5,
          knowledge,
          explain: `正确表述：${correct}`
        });
      }
      questions.push(...choices);
      const STOP = /* @__PURE__ */ new Set(['什么', '可以', '应当', '因此', '因为', '如果', '其中', '这种', '一个', '我们']);
      const termOf = (sentence) => {
        const candidates = sentence.match(/[\u4e00-\u9fa5]{2,10}/g) ?? [];
        const ranked = candidates.filter((word) => !STOP.has(word)).sort((left, right) => right.length - left.length);
        return ranked[0] ?? null;
      };
      const blanks = [];
      for (let index = 0; index < 20 && blanks.length < 4; index += 1) {
        const sentence = pool[(cursor + index) % pool.length];
        if (!sentence) continue;
        const term = termOf(sentence);
        if (!term || !sentence.includes(term)) continue;
        const stem = sentence.replace(term, '＿＿＿＿＿＿');
        if (stem === sentence || stem.includes('＿＿＿＿＿＿＿＿＿＿＿＿＿')) continue;
        blanks.push({
          id: `gen-b${index}`,
          kind: 'blank',
          stem: stem.endsWith('。') ? stem : `${stem}。`,
          answers: [term],
          score: 5,
          knowledge
        });
      }
      questions.push(...blanks);
      const used = questions.reduce((sum2, question) => sum2 + question.score, 0);
      const shortCount = 3;
      const shortScore = Math.max(6, Math.round((total - used) / shortCount));
      for (let index = 0; index < shortCount; index += 1) {
        const sentence = pool[(cursor + index * 2) % pool.length] ?? '';
        questions.push({
          id: `gen-s${index}`,
          kind: 'short',
          stem: index === 0 ? `简述「${knowledge}」的主要内容与要点。` : index === 1 ? `结合「${knowledge}」，说明 ${sentence.slice(0, 16) || '核心概念'} 的含义与作用。` : `举例说明「${knowledge}」在实际问题中的应用，并写出关键步骤。`,
          answer: sentence,
          points: ['观点准确', '条理清楚', '结合实例'],
          score: shortScore,
          knowledge
        });
      }
      const sum = questions.reduce((acc, question) => acc + question.score, 0);
      if (sum !== total && questions.length > 0) {
        questions[questions.length - 1].score += total - sum;
      }
      return {
        title: `${course.fields?.name || '本课程'}·${knowledge} 试卷`,
        knowledge,
        difficulty: '中',
        note: `由本节内容自动组卷：判断题 ${judges.length} 题、选择题 ${choices.length} 题、填空题 ${blanks.length} 题、简答题 ${shortCount} 题，满分 ${total} 分。`,
        questions
      };
    }
    const GRADE_CONCLUSION_FIELDS = [
      { key: 'difficulty', label: '1、整体难度评价' },
      { key: 'coverage', label: '2、题型安排与覆盖面评价' },
      { key: 'quantity', label: '3、题目数量与作答时间评价' },
      { key: 'mastery', label: '4、学生掌握情况与薄弱知识点' },
      { key: 'measures', label: '5、改进措施' },
    ];
    function GradesPanel({ course, books, call, onNotice, onReload, onPreview, onConfirm, reportTemplates = [], onDesignReport }) {
      const [step, setStep] = useState('import');
      const [exam, setExam] = useState('');
      const [openExam, setOpenExam] = useState('');
      const [activeId, setActiveId] = useState(null);
      const [checkedIds, setCheckedIds] = useState([]);
      const [busy, setBusy] = useState(false);
      const [title, setTitle] = useState('');
      const [className, setClassName] = useState('');
      const [maxScore, setMaxScore] = useState('100');
      const [mappingJson, setMappingJson] = useState('');
      const [showAdvanced, setShowAdvanced] = useState(false);
      const [showRecalc, setShowRecalc] = useState(false);
      const [pendingFiles, setPendingFiles] = useState([]);
      const [conclusion, setConclusion] = useState(null);
      const [conclusionSource, setConclusionSource] = useState('');
      const [conclusionError, setConclusionError] = useState('');
      const [reportTemplateIds, setReportTemplateIds] = useState({});
      const exams = useMemo(() => [...new Set((books ?? []).map((item) => item.title).filter(Boolean))], [books]);
      const currentExam = exams.includes(exam) ? exam : (exams[exams.length - 1] ?? '');
      const examBooks = (books ?? []).filter((item) => item.title === currentExam);
      const steps = [
        { key: 'import', num: 1, name: '导入各班成绩', desc: '一次考核可多选多个班' },
        { key: 'stats', num: 2, name: '核对成绩统计', desc: '查看各班与逐题指标' },
        { key: 'report', num: 3, name: '生成学校报告', desc: '三份学校材料' },
      ];
      const stepIndex = steps.findIndex((item) => item.key === step);
      const canGo = (key) => key === 'import' || (books ?? []).length > 0;
      const stepper = h('div', { className: 'lw-grade-steps' },
        steps.map((item, index) =>
          h('button', {
            key: item.key,
            className: `lw-grade-step ${step === item.key ? 'lw-grade-step-on' : ''} ${index < stepIndex ? 'lw-grade-step-done' : ''}`,
            disabled: !canGo(item.key),
            onClick: () => setStep(item.key),
          },
            h('span', { className: 'lw-grade-step-num' }, index < stepIndex ? '✓' : item.num),
            h('span', null,
              h('div', { className: 'lw-grade-step-title' }, `${item.num}. ${item.name}`),
              h('div', { className: 'lw-grade-step-desc' }, item.desc)
            )
          )
        )
      );
      const wizardNav = h('div', { className: 'lw-grade-nav' },
        stepIndex > 0
          ? h('button', { className: 'lw-btn lw-btn-ghost', onClick: () => setStep(steps[stepIndex - 1].key) }, `← 上一步：${steps[stepIndex - 1].name}`)
          : h('span', null, (books ?? []).length > 0 ? `已导入 ${exams.length} 次考核、${books.length} 条班级成绩` : ''),
        stepIndex < steps.length - 1
          ? h('button', {
            className: 'lw-btn lw-btn-primary',
            disabled: !canGo(steps[stepIndex + 1].key),
            onClick: () => setStep(steps[stepIndex + 1].key),
          }, `下一步：${steps[stepIndex + 1].name} →`)
          : h('span')
      );
      const current = examBooks.find((item) => item.id === activeId) ?? examBooks[examBooks.length - 1] ?? null;
      const stats = current?.stats ?? null;
      const reportBooks = examBooks.filter((item) => checkedIds.includes(item.id));
      const chosenBooks = reportBooks.length > 0 ? reportBooks : examBooks;
      const totalCount = chosenBooks.reduce((sum, item) => sum + (item.stats?.count ?? 0), 0);
      const totalAvg = totalCount
        ? (chosenBooks.reduce((sum, item) => sum + (item.stats?.avg ?? 0) * (item.stats?.count ?? 0), 0) / totalCount).toFixed(2)
        : 0;
      React.useEffect(() => {
        setCheckedIds(examBooks.map((item) => item.id));
      }, [currentExam, books]);
      const booksKey = (books ?? []).map((item) => item.id).join(',');
      React.useEffect(() => {
        setConclusion(null);
        setConclusionSource('');
        setConclusionError('');
      }, [booksKey]);
      const guardCall = (action, payload, ms = 60000) => Promise.race([
        call(action, payload),
        new Promise((_, reject) => window.setTimeout(() => reject(new Error(`${action} 超时，请点刷新后重试`)), ms)),
      ]);
      const guardFile = (file) => Promise.race([
        fileToBase64(file),
        new Promise((_, reject) => window.setTimeout(() => reject(new Error(`读取「${file.name}」超时，请重试`)), 30000)),
      ]);
      const parseMapping = () => {
        if (!mappingJson.trim()) return void 0;
        try { return JSON.parse(mappingJson); }
        catch { onNotice?.({ text: '列映射 JSON 格式不对，留空即可自动识别' }); return null; }
      };
      const addFiles = (files) => {
        const list = Array.from(files ?? []);
        if (list.length === 0) return;
        setPendingFiles((before) => {
          const seen = new Set(before.map((item) => `${item.name}|${item.size}`));
          const added = list
            .filter((file) => !seen.has(`${file.name}|${file.size}`))
            .map((file) => ({
              id: `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`,
              file,
              name: file.name,
              size: file.size,
              className: className.trim(),
              status: 'pending',
              message: '',
            }));
          return [...before, ...added];
        });
      };
      const updatePending = (id, patch) => setPendingFiles((before) => before.map((item) => item.id === id ? { ...item, ...patch } : item));
      const removePending = (id) => setPendingFiles((before) => before.filter((item) => item.id !== id));
      const importQueue = () => {
        const queue = pendingFiles;
        if (queue.length === 0 || busy) return;
        setBusy(true);
        void (async () => {
          try {
            const mapping = parseMapping();
            if (mapping === null) return;
            const examName = title.trim() || queue[0].name.replace(/\.(xls|xlsx|csv|tsv|txt)$/i, '');
            let okCount = 0;
            for (const item of queue) {
              if (item.status === 'done') continue;
              updatePending(item.id, { status: 'running', message: '' });
              try {
                const base64 = await guardFile(item.file);
                const result = await guardCall('gradebookimport', {
                  courseId: course.id,
                  fileName: item.name,
                  base64,
                  title: examName,
                  ...(item.className.trim() ? { className: item.className.trim() } : {}),
                  maxScore: Number(maxScore) || 100,
                  ...(mapping ? { mapping } : {}),
                });
                if (!result.ok) {
                  updatePending(item.id, { status: 'error', message: result.message ?? result.code ?? '导入失败' });
                  continue;
                }
                okCount += 1;
                updatePending(item.id, {
                  status: 'done',
                  message: `已导入${result.data.className ? ` · ${result.data.className}` : ''}：${result.data.stats.count} 人，平均 ${result.data.stats.avg} 分`,
                });
                setExam(examName);
                setActiveId(result.data.id);
              } catch (error) {
                updatePending(item.id, { status: 'error', message: error?.message ?? String(error) });
              }
            }
            if (okCount > 0) {
              setTitle('');
              setClassName('');
              setMappingJson('');
              setShowAdvanced(false);
              await onReload?.();
              onNotice?.({ text: `已导入 ${okCount} / ${queue.length} 个成绩表到「${examName}」；失败明细见下方清单` });
            }
          } catch (error) {
            onNotice?.({ text: `导入中断：${error?.message ?? error}` });
          } finally {
            setBusy(false);
          }
        })();
      };
      const recalc = () => {
        const mapping = parseMapping();
        if (mapping === null) return;
        setBusy(true);
        void (async () => {
          try {
            const result = await guardCall('gradebookrecalc', {
              courseId: course.id,
              gradeBookId: current?.id,
              maxScore: Number(maxScore) || 100,
              ...(mapping ? { mapping } : {}),
            });
            if (!result.ok) { onNotice?.({ text: `重算失败：${result.message ?? result.code}` }); return; }
            onNotice?.({ text: '已按新的满分与列映射重新统计' });
            await onReload?.();
          } catch (error) {
            onNotice?.({ text: `重算失败：${error?.message ?? error}` });
          } finally { setBusy(false); }
        })();
      };
      const removeBooks = (payload, hint, label, done) => {
        if (busy) return;
        const run = () => {
          setBusy(true);
          void (async () => {
            try {
              const result = await guardCall('gradebookdelete', { courseId: course.id, ...payload });
              if (!result.ok) { onNotice?.({ text: `删除失败：${result.message ?? result.code}` }); return; }
              if (result.data?.removed === false) {
                onNotice?.({ text: '未找到这份成绩表，可能已被删除，正在刷新列表' });
              } else {
                onNotice?.({ text: `已删除 ${result.data?.count ?? 1} 条成绩表` });
              }
              await onReload?.();
              done?.();
            } catch (error) {
              onNotice?.({ text: `删除失败：${error?.message ?? error}` });
            } finally { setBusy(false); }
          })();
        };
        if (onConfirm) onConfirm('删除成绩记录', hint, label, run);
        else run();
      };
      const remove = (book) => {
        if (!book) return;
        removeBooks(
          { gradeBookId: book.id },
          `将删除「${book.title}」${book.className ? ` · ${book.className}` : ''}的成绩表，删除后无法恢复。`,
          '删除成绩表',
          () => { if (activeId === book.id) setActiveId(null); }
        );
      };
      const removeExam = (name) => {
        const count = (books ?? []).filter((item) => item.title === name).length;
        removeBooks(
          { examTitle: name },
          `将删除「${name}」下全部 ${count} 条班级成绩，删除后无法恢复。`,
          '删除本次考核',
          () => { if (currentExam === name) { setExam(''); setActiveId(null); } }
        );
      };
      const removeAll = () => {
        const ids = (books ?? []).map((item) => item.id);
        if (ids.length === 0) return;
        removeBooks(
          { gradeBookIds: ids },
          `将清空本课程全部 ${ids.length} 条成绩表（含 ${exams.length} 次考核），删除后无法恢复。`,
          '清空全部成绩',
          () => { setExam(''); setActiveId(null); setConclusion(null); setOpenExam(''); }
        );
      };
      const downloadDocx = (data) => {
        const binary = atob(data.base64);
        const bytes = new Uint8Array(binary.length);
        for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
        const base = String(data.fileName ?? '学校报告').trim() || '学校报告';
        const fileName = /\.docx$/i.test(base) ? base : `${base}.docx`;
        const url = URL.createObjectURL(new Blob([bytes], { type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' }));
        const link = document.createElement('a');
        link.href = url;
        link.download = fileName;
        document.body.appendChild(link);
        link.click();
        link.remove();
        setTimeout(() => URL.revokeObjectURL(url), 4e3);
        return fileName;
      };
      const reportPayload = (kind) => ({
        courseId: course.id,
        examTitle: currentExam,
        gradeBookIds: chosenBooks.map((item) => item.id),
        ...(reportTemplateIds[kind] ? { templateId: reportTemplateIds[kind] } : {}),
        ...(conclusion ? { remarks: { conclusion } } : {}),
      });
      const report = (kind, format) => {
        if (chosenBooks.length === 0) return;
        setBusy(true);
        void (async () => {
          try {
            const result = await guardCall('gradebookreport', { ...reportPayload(kind), kind, format });
            if (!result.ok) { onNotice?.({ text: `生成失败：${result.message ?? result.code}` }); return; }
            if (format === 'docx') {
              const fileName = downloadDocx(result.data);
              onNotice?.({ text: `已生成 Word：${fileName}` });
            } else {
              onPreview?.({ html: result.data.html, title: result.data.title, fileName: result.data.fileName });
            }
          } catch (error) {
            onNotice?.({ text: `生成失败：${error?.message ?? error}` });
          } finally { setBusy(false); }
        })();
      };
      const generateConclusion = (mode) => {
        if (chosenBooks.length === 0) return;
        setBusy(true);
        void (async () => {
          try {
            const result = await guardCall('gradebookconclusion', {
              courseId: course.id,
              examTitle: currentExam,
              gradeBookIds: chosenBooks.map((item) => item.id),
              mode,
            });
            if (!result.ok) { onNotice?.({ text: `结论生成失败：${result.message ?? result.code}` }); return; }
            setConclusion(result.data.conclusion);
            setConclusionSource(result.data.source);
            setConclusionError(result.data.error ?? '');
            onNotice?.({ text: result.data.source === 'ai' ? '已用 DSH 模型根据导入成绩生成 5 项结论，可编辑后生成报告' : (result.data.error || '已按导入成绩生成本地结论，可编辑后生成报告') });
          } catch (error) {
            onNotice?.({ text: `结论生成失败：${error?.message ?? error}` });
          } finally { setBusy(false); }
        })();
      };
      const bandRows = (stats?.bands ?? []).map((band) =>
        h('tr', { key: band.label }, h('td', null, band.label), h('td', null, band.count), h('td', null, `${band.ratio}%`))
      );
      const questionRows = (stats?.questions ?? []).map((q, index) =>
        h('tr', { key: `${q.label}-${index}` },
          h('td', null, q.label), h('td', null, q.knowledge || '—'), h('td', null, q.max),
          h('td', null, q.avg), h('td', null, `${q.rate}%`), h('td', null, q.difficulty), h('td', null, q.discrimination)
        )
      );
      const knowledgeRows = (stats?.knowledge ?? []).map((item) =>
        h('tr', { key: item.name }, h('td', null, item.name), h('td', null, item.questions), h('td', null, `${item.rate}%`))
      );
      const examPicker = exams.length > 0 ? h('div', { className: 'lw-grade-list' },
        exams.map((name) =>
          h('button', {
            key: name,
            className: `lw-grade-pill ${currentExam === name ? 'lw-grade-pill-on' : ''}`,
            onClick: () => { setExam(name); setActiveId(null); },
          }, name)
        )
      ) : null;
      return h(
        'div',
        { className: 'lw-grade-wrap' },
        h('div', { className: 'lw-grade-head' },
          h('div', { className: 'lw-mid-title' }, '成绩分析'),
          h('span', { className: 'lw-count' }, '一个考核可导入多个班的成绩；由学生成绩生成课程考核试卷分析表、课程综合测试试卷分析报告与课程教学总结')
        ),
        stepper,
        step === 'import' ? h('div', null,
          exams.length > 0 ? h('div', { className: 'lw-grade-section' },
            h('div', { style: { display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8 } },
              h('h3', { style: { margin: 0 } }, `成绩分析历史（${exams.length} 次考核、${books.length} 条班级成绩）`),
              h('span', { className: 'lw-grow' }),
              h('button', { className: 'lw-btn lw-btn-ghost lw-btn-compact', disabled: busy, onClick: removeAll }, '清空全部成绩')
            ),
            h('table', { className: 'lw-grade-table' },
              h('thead', null, h('tr', null,
                ['考核名称', '班级成绩', '最近导入', '操作'].map((label) => h('th', { key: label }, label))
              )),
              h('tbody', null, exams.flatMap((name) => {
                const items = (books ?? []).filter((item) => item.title === name);
                const people = items.reduce((sum, item) => sum + (item.stats?.count ?? 0), 0);
                const latest = items.map((item) => item.importedAt).filter(Boolean).sort().pop() || '';
                const expanded = openExam === name;
                const main = h('tr', { key: name },
                  h('td', { style: { textAlign: 'left' } }, name),
                  h('td', null, `${items.length} 个班 / ${people} 人`),
                  h('td', null, latest ? new Date(latest).toLocaleString('zh-CN') : '—'),
                  h('td', null,
                    h('button', { className: 'lw-btn lw-btn-compact', onClick: () => { setExam(name); setActiveId(null); setStep('stats'); } }, '核对统计'),
                    ' ',
                    h('button', { className: 'lw-btn lw-btn-compact', onClick: () => { setExam(name); setStep('report'); } }, '生成报告'),
                    ' ',
                    h('button', { className: 'lw-btn lw-btn-ghost lw-btn-compact', disabled: busy, onClick: () => setOpenExam(expanded ? '' : name) }, expanded ? '收起明细' : '明细'),
                    ' ',
                    h('button', { className: 'lw-btn lw-btn-ghost lw-btn-compact', disabled: busy, onClick: () => removeExam(name) }, '删除')
                  )
                );
                if (!expanded) return [main];
                return [main, h('tr', { key: `${name}-detail` },
                  h('td', { colSpan: 4, style: { textAlign: 'left', padding: '8px 10px' } },
                    h('table', { className: 'lw-grade-table' },
                      h('thead', null, h('tr', null,
                        ['班级', '成绩表文件', '人数', '导入时间', '操作'].map((label) => h('th', { key: label }, label))
                      )),
                      h('tbody', null, items.map((book) =>
                        h('tr', { key: book.id },
                          h('td', null, book.className || '未填班级'),
                          h('td', { style: { textAlign: 'left' } }, book.fileName || '—'),
                          h('td', null, book.stats?.count ?? 0),
                          h('td', null, book.importedAt ? new Date(book.importedAt).toLocaleString('zh-CN') : '—'),
                          h('td', null,
                            h('button', { className: 'lw-btn lw-btn-ghost lw-btn-compact', disabled: busy, onClick: () => remove(book) }, '删除')
                          )
                        )
                      ))
                    )
                  )
                )];
              }))
            ),
            h('div', { className: 'lw-grade-hint', style: { marginTop: 8 } }, '同一次考核的多个班共用一个考核名称；要补充班级，在下方沿用该考核名称继续导入即可。')
          ) : null,
          h('div', { className: 'lw-grade-section' },
            h('h3', null, '第 1 步：导入各班成绩表（.xls / .xlsx / .csv）'),
            h('div', { className: 'lw-grade-hint', style: { marginTop: 0, marginBottom: 10 } },
              '一次选中多个文件后会先列在下方清单，核对班级并点「开始导入」；每份文件的成功或失败原因都会显示在清单里，导入完成后点「下一步」核对统计。'
            ),
            h('div', { className: 'lw-form' },
              h('div', { className: 'lw-form-item lw-form-item-wide' },
                h('div', { className: 'lw-label' }, '考核名称（同一考试的多班请保持一致）'),
                h('input', { className: 'lw-input', value: title, placeholder: '如：2025-2026-1 期末考试', onChange: (e) => setTitle(e.target.value) }),
                exams.length > 0 ? h('div', { className: 'lw-grade-actions', style: { marginTop: 5 } },
                  exams.map((name) => h('button', {
                    key: name,
                    className: 'lw-btn lw-btn-compact',
                    onClick: () => setTitle(name),
                  }, name))
                ) : null
              ),
              h('div', { className: 'lw-form-item' },
                h('div', { className: 'lw-label' }, '默认班级（可留空，清单里可逐个修改）'),
                h('input', { className: 'lw-input', value: className, placeholder: '如：计科2601', onChange: (e) => setClassName(e.target.value) })
              ),
              h('div', { className: 'lw-form-item' },
                h('div', { className: 'lw-label' }, '满分'),
                h('input', { className: 'lw-input', type: 'number', value: maxScore, onChange: (e) => setMaxScore(e.target.value) })
              ),
              h('div', { className: 'lw-form-item lw-form-item-wide' },
                h('div', { className: 'lw-label' }, '选择成绩表（可多选多个班）'),
                h('input', {
                  type: 'file',
                  multiple: true,
                  accept: '.xls,.xlsx,.csv,.tsv,.txt',
                  disabled: busy,
                  style: { fontSize: 12, padding: '6px 0' },
                  onChange: (e) => {
                    addFiles(e.target.files);
                    e.target.value = '';
                  }
                })
              )
            ),
            h('div', { className: 'lw-grade-actions' },
              h('button', { className: 'lw-btn lw-btn-ghost lw-btn-compact', onClick: () => setShowAdvanced((v) => !v) },
                showAdvanced ? '收起高级列映射' : '高级：列映射（自动识别不准时再用）')
            ),
            showAdvanced ? h('div', { className: 'lw-form', style: { marginTop: 8 } },
              h('div', { className: 'lw-form-item lw-form-item-wide' },
                h('div', { className: 'lw-label' }, '列映射 JSON'),
                h('textarea', {
                  className: 'lw-area',
                  rows: 2,
                  value: mappingJson,
                  placeholder: '{"className":0,"studentId":1,"name":2,"total":3,"questionCols":[{"index":4,"label":"第1题","max":20}]}',
                  onChange: (e) => setMappingJson(e.target.value)
                })
              )
            ) : null
          ),
          pendingFiles.length > 0 ? h('div', { className: 'lw-grade-section' },
            h('h3', null, `待导入文件清单（${pendingFiles.length} 个）`),
            h('div', { className: 'lw-grade-hint', style: { marginTop: 0, marginBottom: 8 } }, '核对文件与班级后点「开始导入」；不需要的文件可直接删除，失败原因会逐条列在状态列。'),
            h('table', { className: 'lw-grade-table' },
              h('thead', null, h('tr', null,
                ['文件', '大小', '班级（留空自动识别）', '状态', '操作'].map((label) => h('th', { key: label }, label))
              )),
              h('tbody', null, pendingFiles.map((item) =>
                h('tr', { key: item.id },
                  h('td', { style: { textAlign: 'left' } }, item.name),
                  h('td', null, `${(item.size / 1024).toFixed(1)} KB`),
                  h('td', null,
                    h('input', {
                      className: 'lw-input',
                      style: { width: 110, padding: '3px 6px' },
                      value: item.className,
                      disabled: busy || item.status === 'done',
                      placeholder: '自动识别',
                      onChange: (e) => updatePending(item.id, { className: e.target.value }),
                    })
                  ),
                  h('td', { style: { textAlign: 'left' } },
                    item.status === 'done' ? h('span', { className: 'lw-grade-status-ok' }, item.message)
                      : item.status === 'error' ? h('span', { className: 'lw-grade-status-err' }, `失败：${item.message}`)
                      : item.status === 'running' ? h('span', { className: 'lw-grade-status-run' }, '导入中…')
                      : h('span', { className: 'lw-grade-hint' }, '待导入')
                  ),
                  h('td', null,
                    h('button', { className: 'lw-btn lw-btn-ghost lw-btn-compact', disabled: busy, onClick: () => removePending(item.id) }, '删除'),
                    item.status === 'done' ? h('button', {
                      className: 'lw-btn lw-btn-ghost lw-btn-compact',
                      disabled: busy,
                      onClick: () => updatePending(item.id, { status: 'pending', message: '' }),
                    }, '重新导入') : null
                  )
                )
              ))
            ),
            h('div', { className: 'lw-grade-actions' },
              h('button', {
                className: 'lw-btn lw-btn-primary',
                disabled: busy || pendingFiles.every((item) => item.status === 'done'),
                onClick: importQueue,
              }, busy ? '导入中…' : `开始导入（${pendingFiles.filter((item) => item.status !== 'done').length} 个）`),
              h('button', { className: 'lw-btn lw-btn-ghost', disabled: busy, onClick: () => setPendingFiles([]) }, '清空清单')
            )
          ) : null,
          wizardNav
        ) : null,
        step === 'stats' ? h('div', null,
          books.length === 0 ? h('div', { className: 'lw-empty-block' },
            h('div', null, '还没有成绩表。请在「第 1 步：导入各班成绩表」上传学习通/雨课堂或学校成绩单，一次考试可导入多个班。'),
            h('button', { className: 'lw-btn lw-btn-primary', style: { marginTop: 12 }, onClick: () => setStep('import') }, '返回第 1 步导入')
          ) : h('div', null,
            h('div', { className: 'lw-grade-section' },
              h('h3', null, '第 2 步：核对各班成绩统计'),
              h('div', { className: 'lw-grade-hint', style: { marginTop: 0, marginBottom: 8 } }, '先选考核，再核对各班人数、平均分、分数段与逐题指标；无误后进入下一步生成报告。'),
              h('button', {
                className: 'lw-btn lw-btn-ghost lw-btn-compact',
                disabled: busy,
                style: { marginBottom: 8 },
                onClick: () => void (async () => {
                  setBusy(true);
                  try { await onReload?.(); } finally { setBusy(false); }
                })(),
              }, '刷新成绩表'),
              examPicker
            ),
            h('div', { className: 'lw-grade-section' },
              h('h3', null, `${currentExam} · 各班成绩（共 ${examBooks.reduce((sum, item) => sum + (item.stats?.count ?? 0), 0)} 人）`),
              h('table', { className: 'lw-grade-table' },
                h('thead', null, h('tr', null,
                  ['班级', '人数', '平均分', '最高/最低', '及格率', '优秀率', '操作'].map((label) => h('th', { key: label }, label))
                )),
                h('tbody', null, examBooks.map((book) =>
                  h('tr', {
                    key: book.id,
                    style: current?.id === book.id ? { background: 'color-mix(in srgb, var(--lw-accent) 8%, transparent)' } : void 0,
                  },
                    h('td', null, book.className || '未填班级'),
                    h('td', null, book.stats?.count ?? 0),
                    h('td', null, book.stats?.avg ?? 0),
                    h('td', null, `${book.stats?.highest ?? 0} / ${book.stats?.lowest ?? 0}`),
                    h('td', null, `${book.stats?.passRate ?? 0}%`),
                    h('td', null, `${book.stats?.excellentRate ?? 0}%`),
                    h('td', null,
                      h('button', { className: 'lw-btn lw-btn-compact', onClick: () => setActiveId(book.id) }, '详情'),
                      ' ',
                      h('button', { className: 'lw-btn lw-btn-ghost lw-btn-compact', disabled: busy, onClick: () => remove(book) }, '删除')
                    )
                  )
                ))
              )
            ),
            stats ? h('div', null,
              h('div', { className: 'lw-grade-grid' },
                [
                  { label: `${current.className || '所选班级'} · 人数`, num: stats.count },
                  { label: '平均分', num: stats.avg },
                  { label: '及格率', num: `${stats.passRate}%` },
                  { label: '优秀率', num: `${stats.excellentRate}%` },
                ].map((item) => h('div', { key: item.label, className: 'lw-grade-kpi' },
                  h('div', { className: 'lw-grade-kpi-num' }, item.num),
                  h('div', { className: 'lw-grade-kpi-label' }, item.label)
                ))
              ),
              h('div', { className: 'lw-grade-section' },
                h('h3', null, `分数段分布 · 最高 ${stats.highest} / 最低 ${stats.lowest} / 中位数 ${stats.median} / 满分 ${stats.maxScore}`),
                h('table', { className: 'lw-grade-table' },
                  h('thead', null, h('tr', null, h('th', null, '分数段'), h('th', null, '人数'), h('th', null, '比例'))),
                  h('tbody', null, bandRows)
                )
              ),
              questionRows.length > 0 ? h('div', { className: 'lw-grade-section' },
                h('h3', null, '逐题分析（难度 = 平均得分 / 满分，区分度 = 高分组与低分组得分差 / 满分）'),
                h('table', { className: 'lw-grade-table' },
                  h('thead', null, h('tr', null,
                    ['题目', '知识点', '满分', '平均分', '得分率', '难度', '区分度'].map((label) => h('th', { key: label }, label))
                  )),
                  h('tbody', null, questionRows)
                )
              ) : null,
              knowledgeRows.length > 0 ? h('div', { className: 'lw-grade-section' },
                h('h3', null, '薄弱知识点（按平均得分率升序）'),
                h('table', { className: 'lw-grade-table' },
                  h('thead', null, h('tr', null, h('th', null, '知识点'), h('th', null, '题数'), h('th', null, '平均得分率'))),
                  h('tbody', null, knowledgeRows)
                )
              ) : null,
              h('div', { className: 'lw-grade-actions' },
                h('button', {
                  className: 'lw-btn lw-btn-ghost lw-btn-compact',
                  onClick: () => { setMaxScore(String(current.stats?.maxScore ?? 100)); setShowRecalc((v) => !v); },
                }, showRecalc ? '收起修正口径' : '修正这个班的统计口径')
              ),
              showRecalc ? h('div', { className: 'lw-grade-section', style: { marginTop: 8 } },
                h('div', { className: 'lw-form' },
                  h('div', { className: 'lw-form-item' },
                    h('div', { className: 'lw-label' }, '满分'),
                    h('input', { className: 'lw-input', type: 'number', value: maxScore, onChange: (e) => setMaxScore(e.target.value) })
                  ),
                  h('div', { className: 'lw-form-item lw-form-item-wide' },
                    h('div', { className: 'lw-label' }, '列映射 JSON（一般不用改）'),
                    h('textarea', {
                      className: 'lw-area',
                      rows: 2,
                      value: mappingJson,
                      placeholder: JSON.stringify(current.mapping ?? {}),
                      onChange: (e) => setMappingJson(e.target.value)
                    })
                  )
                ),
                h('div', { className: 'lw-grade-actions' },
                  h('button', { className: 'lw-btn lw-btn-primary', disabled: busy, onClick: recalc }, '重新统计')
                )
              ) : null
            ) : null
          ),
          wizardNav
        ) : null,
        step === 'report' ? h('div', null,
          books.length === 0 ? h('div', { className: 'lw-empty-block' },
            h('div', null, '先导入学生成绩表，才能由成绩生成三份学校材料。'),
            h('button', { className: 'lw-btn lw-btn-primary', style: { marginTop: 12 }, onClick: () => setStep('import') }, '返回第 1 步导入')
          ) : h('div', null,
            h('div', { className: 'lw-grade-section' },
              h('h3', null, '第 3 步：由学生成绩生成学校表单报告'),
              h('div', { className: 'lw-grade-hint', style: { marginTop: 0, marginBottom: 8 } }, '按考核选择并勾选班级，同一考核的多个班成绩会自动合并为一份报告。'),
              examPicker
            ),
            h('div', { className: 'lw-grade-section' },
              h('h3', null, `勾选班级（当前考核共 ${examBooks.length} 条成绩，已选 ${chosenBooks.length} 个班 / ${totalCount} 人，平均 ${totalAvg} 分）`),
              h('div', { className: 'lw-grade-list' },
                examBooks.map((book) => {
                  const on = checkedIds.includes(book.id);
                  return h('label', { key: book.id, className: `lw-grade-pill ${on ? 'lw-grade-pill-on' : ''}`, style: { display: 'inline-flex', alignItems: 'center', gap: 6, cursor: 'pointer' } },
                    h('input', {
                      type: 'checkbox',
                      checked: on,
                      onChange: () => setCheckedIds((before) => on ? before.filter((id) => id !== book.id) : [...before, book.id]),
                    }),
                    `${book.className || '未填班级'}（${book.stats?.count ?? 0} 人）`
                  );
                })
              )
            ),
            h('div', { className: 'lw-grade-section' },
              h('h3', null, '综合测试试题评价结论（按模板 5 项，可编辑）'),
              h('div', { className: 'lw-grade-hint', style: { marginTop: 0, marginBottom: 8 } },
                '依据已导入成绩生成；「AI 分析生成结论」使用 DSH 已配置模型，未配置或调用失败时自动回退本地成绩结论。生成后可直接修改文字，再导出下方的《课程综合测试试卷分析报告》。'
              ),
              h('div', { className: 'lw-grade-actions' },
                h('button', { className: 'lw-btn lw-btn-primary', disabled: busy || chosenBooks.length === 0, onClick: () => generateConclusion('ai') }, 'AI 分析生成结论'),
                h('button', { className: 'lw-btn', disabled: busy || chosenBooks.length === 0, onClick: () => generateConclusion('local') }, '用本地成绩生成'),
                conclusion ? h('button', {
                  className: 'lw-btn lw-btn-ghost',
                  onClick: () => { setConclusion(null); setConclusionSource(''); setConclusionError(''); },
                }, '清空结论') : null
              ),
              conclusionSource ? h('div', { className: 'lw-grade-hint' }, `结论来源：${conclusionSource === 'ai' ? 'DSH 模型 AI 分析' : '本地成绩统计'}`) : null,
              conclusionError ? h('div', { className: 'lw-grade-hint', style: { color: '#b91c1c' } }, conclusionError) : null,
              conclusion ? h('div', { style: { marginTop: 10 } },
                GRADE_CONCLUSION_FIELDS.map((field) =>
                  h('div', { key: field.key, style: { marginBottom: 8 } },
                    h('div', { className: 'lw-label' }, field.label),
                    h('textarea', {
                      className: 'lw-area',
                      rows: 2,
                      value: conclusion[field.key] ?? '',
                      onChange: (e) => setConclusion((before) => ({ ...(before ?? {}), [field.key]: e.target.value })),
                    })
                  )
                )
              ) : null
            ),
            h('div', { className: 'lw-grade-section' },
              h('h3', null, '学校产出文件（均由学生成绩得出）'),
              [
                {
                  kind: 'exam-analysis',
                  name: '课程考核试卷分析表',
                  desc: '按《课程考核试卷分析表模板》结构：各班与合计成绩统计、分数段人数与百分比、命题分析、试卷情况分析、改进措施、签名栏。',
                },
                {
                  kind: 'comprehensive-test',
                  name: '课程综合测试试卷分析报告',
                  desc: '按《课程综合测试试卷分析报告模板》结构：各班 85~100 分段人数、优秀率、及格率、考试人数，以及「综合测试试题评价」下按模板 5 项填写的结论（默认取上方已编辑的结论）。',
                },
                {
                  kind: 'teaching-summary',
                  name: '课程教学总结',
                  desc: '按《课程教学总结模板》结构：课程标准执行情况说明、课程教学效果（4 个方面）、反思与改进措施（5 项），按成绩自动生成。',
                },
              ].map((form, index) => h('div', { key: form.kind, className: 'lw-grade-form-card' },
                h('div', { className: 'lw-grade-form-title' },
                  h('span', { className: 'lw-grade-form-num' }, index + 1),
                  form.name
                ),
                h('div', { className: 'lw-grade-hint', style: { marginTop: 4 } }, form.desc),
                h('div', { className: 'lw-tpl-row', style: { marginTop: 8 } },
                  h('span', { style: { fontSize: 11, color: 'var(--lw-muted)', flex: 'none' } }, '使用模板'),
                  h('select', {
                    className: 'lw-select',
                    value: reportTemplateIds[form.kind] ?? '',
                    onChange: (e) => setReportTemplateIds((before) => ({ ...before, [form.kind]: e.target.value })),
                  },
                    h('option', { value: '' }, '系统默认'),
                    reportTemplates.filter((item) => item.kind === form.kind).map((item) =>
                      h('option', { key: item.id, value: item.id }, item.name))
                  ),
                  onDesignReport ? h('button', {
                    className: 'lw-tpl-mini',
                    title: '按本校表格定制这份学校材料',
                    onClick: () => onDesignReport(form.kind),
                  }, '设计模板') : null
                ),
                h('div', { className: 'lw-grade-actions' },
                  h('button', { className: 'lw-btn lw-btn-primary', disabled: busy || chosenBooks.length === 0, onClick: () => report(form.kind, 'html') }, 'PDF 预览 / 另存'),
                  h('button', { className: 'lw-btn', title: '生成并下载 Word 文件', disabled: busy || chosenBooks.length === 0, onClick: () => report(form.kind, 'docx') }, '生成')
                )
              ))
            ),
            wizardNav
          )
        ) : null
      );
    }
    const REPORT_KIND_NAMES = {
      'exam-analysis': '课程考核试卷分析表',
      'comprehensive-test': '课程综合测试试卷分析报告',
      'teaching-summary': '课程教学总结',
    };
    function ReportTemplateDialog({ call, catalog, templates, onClose, onPreview, onNotice, onReload, initialKind }) {
      const kinds = catalog?.kinds ?? ['exam-analysis', 'comprehensive-test', 'teaching-summary'];
      const startKind = kinds.includes(initialKind) ? initialKind : kinds[0];
      const fields = catalog?.fields ?? [];
      const tableColumns = catalog?.tableColumns ?? [];
      const blockTypes = catalog?.blockTypes ?? [];
      const conclusions = catalog?.conclusions ?? [];
      const [kind, setKind] = useState(startKind);
      const [draft, setDraft] = useState(() => {
        const found = (templates ?? []).find((item) => item.kind === startKind);
        return JSON.parse(JSON.stringify(found ?? catalog?.defaults?.[startKind] ?? {}));
      });
      const [selected, setSelected] = useState({ area: 'title', index: -1 });
      const [busy, setBusy] = useState(false);
      const [error, setError] = useState('');
      const [hint, setHint] = useState('');
      const [dirty, setDirty] = useState(false);
      const [dragging, setDragging] = useState(null);
      const [dragOverIndex, setDragOverIndex] = useState(null);
      const savedOfKind = (templates ?? []).filter((item) => item.kind === kind);
      const fieldLabel = (key) => fields.find((item) => item.key === key)?.label ?? key;
      const edit = (fn) => {
        setDraft(fn);
        setDirty(true);
        setHint('');
      };
      const loadKind = (next, preferSaved = true) => {
        const found = preferSaved ? (templates ?? []).find((item) => item.kind === next) : null;
        setKind(next);
        setDraft(JSON.parse(JSON.stringify(found ?? catalog?.defaults?.[next] ?? {})));
        setSelected({ area: 'title', index: -1 });
        setError('');
        setHint('');
        setDirty(false);
      };
      const updateMeta = (index, patch) => edit((before) => ({
        ...before,
        meta: before.meta.map((item, i) => i === index ? { ...item, ...patch } : item),
      }));
      const moveMeta = (index, delta) => edit((before) => {
        const meta = [...before.meta];
        const to = index + delta;
        if (to < 0 || to >= meta.length) return before;
        [meta[index], meta[to]] = [meta[to], meta[index]];
        return { ...before, meta };
      });
      const addMeta = () => {
        setDraft((before) => ({ ...before, meta: [...before.meta, { label: '自定义字段', field: '' }] }));
        setSelected({ area: 'meta', index: draft.meta.length });
        setDirty(true);
        setHint('');
      };
      const removeMeta = (index) => {
        setSelected({ area: 'title', index: -1 });
        edit((before) => ({ ...before, meta: before.meta.filter((_, i) => i !== index) }));
      };
      const updateBlock = (index, patch) => edit((before) => ({
        ...before,
        blocks: before.blocks.map((item, i) => i === index ? { ...item, ...patch } : item),
      }));
      const moveBlock = (index, delta) => edit((before) => {
        const blocks = [...before.blocks];
        const to = index + delta;
        if (to < 0 || to >= blocks.length) return before;
        [blocks[index], blocks[to]] = [blocks[to], blocks[index]];
        return { ...before, blocks };
      });
      const duplicateBlock = (index) => {
        const source = draft.blocks[index];
        if (!source) return;
        setDraft((before) => {
          const blocks = [...before.blocks];
          blocks.splice(index + 1, 0, JSON.parse(JSON.stringify(source)));
          return { ...before, blocks };
        });
        setSelected({ area: 'block', index: index + 1 });
        setDirty(true);
        setHint('');
      };
      const removeBlock = (index) => {
        setSelected({ area: 'title', index: -1 });
        edit((before) => ({ ...before, blocks: before.blocks.filter((_, i) => i !== index) }));
      };
      const makeBlock = (type) => {
        if (type === 'heading') return { type, text: '新章节标题' };
        if (type === 'paragraph') return { type, text: '在此填写正文，可插入 {{课程名称}} 等字段' };
        if (type === 'table') return {
          type,
          columns: tableColumns.slice(0, 5).map((col) => ({ key: col.key, label: col.label })),
          showTotal: true,
          showPercentRow: false,
        };
        if (type === 'checks') return { type, items: ['1. 检查项　( )符合　( )不符合'] };
        if (type === 'conclusions') return { type, items: JSON.parse(JSON.stringify(conclusions)) };
        if (type === 'sign') return { type, items: ['任课教师签名：____________', '日期：____年__月__日'] };
        if (type === 'note') return { type, text: '注：' };
        return { type: 'blank' };
      };
      const addBlock = (type) => {
        setDraft((before) => ({ ...before, blocks: [...before.blocks, makeBlock(type)] }));
        setSelected({ area: 'block', index: draft.blocks.length });
        setDirty(true);
        setHint('');
      };
      const clearDrag = () => { setDragging(null); setDragOverIndex(null); };
      const handleDrop = (insertAt, event) => {
        event.preventDefault();
        event.stopPropagation();
        const paletteType = event.dataTransfer.getData('application/x-lw-tpl-block');
        const moveFrom = event.dataTransfer.getData('application/x-lw-tpl-move');
        clearDrag();
        if (paletteType && blockTypes.some((item) => item.type === paletteType)) {
          setDraft((before) => {
            const blocks = [...before.blocks];
            blocks.splice(insertAt, 0, makeBlock(paletteType));
            return { ...before, blocks };
          });
          setSelected({ area: 'block', index: insertAt });
          setDirty(true);
          setHint('');
          return;
        }
        if (moveFrom !== '') {
          const from = Number(moveFrom);
          if (!Number.isInteger(from) || from < 0 || from >= draft.blocks.length) return;
          const to = insertAt > from ? insertAt - 1 : insertAt;
          if (to === from) return;
          setDraft((before) => {
            const blocks = [...before.blocks];
            const [moved] = blocks.splice(from, 1);
            blocks.splice(to, 0, moved);
            return { ...before, blocks };
          });
          setSelected({ area: 'block', index: to });
          setDirty(true);
          setHint('');
        }
      };
      const dropZone = (insertAt) => h('div', {
        key: `drop-${insertAt}`,
        className: `lw-tpl-drop ${dragOverIndex === insertAt ? 'lw-tpl-drop-on' : ''}`,
        onDragOver: (event) => {
          event.preventDefault();
          event.dataTransfer.dropEffect = dragging?.source === 'canvas' ? 'move' : 'copy';
          if (dragOverIndex !== insertAt) setDragOverIndex(insertAt);
        },
        onDrop: (event) => handleDrop(insertAt, event),
      }, dragOverIndex === insertAt ? '松手放在这里' : null);
      const save = async (asNew = false) => {
        setBusy(true);
        setError('');
        try {
          const payload = { ...draft, kind };
          if (asNew) {
            payload.id = '';
            payload.name = `${draft.name || REPORT_KIND_NAMES[kind]} 副本`;
          }
          const result = await call('reporttemplatesave', payload);
          if (!result?.ok) { setError(`保存失败：${result?.message ?? result?.code}`); return null; }
          setDraft(result.data.template);
          setDirty(false);
          onNotice?.({ text: `已保存学校模板：${result.data.template.name}` });
          await onReload?.();
          return result.data.template;
        } catch (failure) {
          setError(`保存失败：${failure?.message ?? failure}`);
          return null;
        } finally { setBusy(false); }
      };
      const exportBlank = async () => {
        const saved = await save(false);
        if (!saved) return;
        setBusy(true);
        try {
          const result = await call('reporttemplateexport', { id: saved.id, format: 'docx', saveToLibrary: true });
          if (!result?.ok) { setError(`生成模板文件失败：${result?.message ?? result?.code}`); return; }
          onNotice?.({ text: `已生成空白 Word 模板到模板库「学校报告模板」：${result.data.saved?.name || result.data.fileName}` });
          await onReload?.();
        } catch (failure) {
          setError(`生成模板文件失败：${failure?.message ?? failure}`);
        } finally { setBusy(false); }
      };
      const previewBlank = async () => {
        setBusy(true);
        setError('');
        try {
          const saved = draft.id ? draft : await save(false);
          if (!saved) return;
          const result = await call('reporttemplateexport', { id: saved.id, format: 'html' });
          if (!result?.ok) { setError(`预览失败：${result?.message ?? result?.code}`); return; }
          onPreview?.({ html: result.data.html, title: `${saved.name}（空白模板预览）`, fileName: saved.name });
        } catch (failure) {
          setError(`预览失败：${failure?.message ?? failure}`);
        } finally { setBusy(false); }
      };
      const removeSaved = async () => {
        if (!draft.id) return;
        setBusy(true);
        try {
          const result = await call('reporttemplatedelete', { id: draft.id });
          if (!result?.ok) { setError(`删除失败：${result?.message ?? result?.code}`); return; }
          onNotice?.({ text: `已删除学校模板：${draft.name}` });
          loadKind(kind, false);
          await onReload?.();
        } finally { setBusy(false); }
      };
      const insertField = (key) => {
        if (selected.area === 'meta') {
          updateMeta(selected.index, { field: key, label: fieldLabel(key) });
          return;
        }
        if (selected.area === 'block') {
          const block = draft.blocks[selected.index];
          if (block && ['paragraph', 'note'].includes(block.type)) {
            const patch = { text: `${block.text ?? ''}{{${key}}}` };
            if (block.field) patch.field = '';
            updateBlock(selected.index, patch);
            return;
          }
        }
        setHint(`请先点选画布中的「信息卡字段」或「正文段落 / 注释」，再点「${fieldLabel(key)}」即可绑定或插入。`);
      };
      const resetDefault = () => {
        setDraft(JSON.parse(JSON.stringify(catalog?.defaults?.[kind] ?? {})));
        setSelected({ area: 'title', index: -1 });
        setDirty(true);
        setError('');
        setHint('已恢复为系统默认版式，点「保存模板」后可覆盖当前学校模板。');
      };
      const activeBlock = selected.area === 'block' ? draft.blocks[selected.index] : null;
      const activeMeta = selected.area === 'meta' ? draft.meta[selected.index] : null;
      return h(
        'div',
        { className: 'lw-mask lw-tpl-mask', onClick: onClose },
        h(
          'div',
          { className: 'lw-modal lw-tpl-modal', onClick: (event) => event.stopPropagation() },
          h(
            'div',
            { className: 'lw-modal-head' },
            h('span', { className: 'lw-tpl-badge' }, '模'),
            h('h3', null, '学校报告模板设计'),
            h('div', { className: 'lw-tpl-tabs' },
              kinds.map((item) => h('button', {
                key: item,
                className: `lw-tpl-tab ${kind === item ? 'lw-tpl-tab-on' : ''}`,
                onClick: () => loadKind(item),
              }, REPORT_KIND_NAMES[item] ?? item))
            ),
            h('span', { className: `lw-tpl-save ${dirty ? 'lw-tpl-save-dirty' : 'lw-tpl-save-clean'}` }, dirty ? '有未保存修改' : (draft.id ? '已保存' : '系统默认')),
            h('button', { className: 'lw-modal-close', title: '关闭', onClick: onClose }, '×')
          ),
          h(
            'div',
            { className: 'lw-modal-body' },
            h('div', { className: 'lw-tpl-left' },
              h('div', { className: 'lw-tpl-side-title' }, '添加表单块'),
              h('div', { className: 'lw-tpl-side-hint' }, '拖到画布指定位置，或点一下加到末尾'),
              blockTypes.map((item) => h('button', {
                key: item.type,
                className: `lw-tpl-chip ${dragging?.source === 'palette' && dragging.type === item.type ? 'lw-tpl-chip-dragging' : ''}`,
                draggable: true,
                title: '点击或拖到右侧画布指定位置',
                onClick: () => addBlock(item.type),
                onDragStart: (event) => {
                  event.dataTransfer.setData('application/x-lw-tpl-block', item.type);
                  event.dataTransfer.effectAllowed = 'copy';
                  setDragging({ source: 'palette', type: item.type });
                },
                onDragEnd: clearDrag,
              }, item.label, h('span', { className: 'lw-tpl-field' }, '⋮⋮'))),
              h('div', { className: 'lw-tpl-side-title' }, '绑定成绩字段'),
              h('div', { className: 'lw-tpl-side-hint' }, '先点信息卡行或正文段，再点字段'),
              fields.map((item) => h('button', {
                key: item.key,
                className: 'lw-tpl-chip lw-tpl-chip-field',
                onClick: () => insertField(item.key),
              }, item.label, h('span', { className: 'lw-tpl-field' }, `{{${item.key}}}`)))
            ),
            h('div', { className: 'lw-tpl-center' },
              h('div', { className: 'lw-tpl-toolbar' },
                h('input', {
                  className: 'lw-input',
                  value: draft.name ?? '',
                  placeholder: '模板名称（如：XX学院-课程考核试卷分析表）',
                  onChange: (e) => edit((before) => ({ ...before, name: e.target.value })),
                }),
                h('select', {
                  className: 'lw-select',
                  value: draft.id ?? '',
                  onChange: (e) => {
                    const found = savedOfKind.find((item) => item.id === e.target.value);
                    setDraft(JSON.parse(JSON.stringify(found ?? catalog?.defaults?.[kind] ?? {})));
                    setSelected({ area: 'title', index: -1 });
                    setError('');
                    setHint('');
                    setDirty(false);
                  },
                },
                  h('option', { value: '' }, '系统默认模板'),
                  savedOfKind.map((item) => h('option', { key: item.id, value: item.id }, item.name))
                ),
                h('button', { className: 'lw-btn lw-btn-ghost', title: '用系统默认版式重新开始', onClick: resetDefault }, '恢复默认')
              ),
              hint ? h('div', { className: 'lw-tpl-tip' }, hint) : null,
              error ? h('div', { className: 'lw-modal-alert' }, error) : null,
              h('div', {
                className: 'lw-tpl-canvas',
                onDragLeave: (event) => {
                  if (!event.currentTarget.contains(event.relatedTarget)) setDragOverIndex(null);
                },
              },
                h('h1', {
                  style: { cursor: 'pointer' },
                  onClick: () => setSelected({ area: 'title', index: -1 }),
                }, draft.title || REPORT_KIND_NAMES[kind]),
                h('div', { className: 'lw-tpl-meta' },
                  h('div', { className: 'lw-tpl-meta-head' },
                    '信息卡字段',
                    h('button', { className: 'lw-tpl-mini', onClick: addMeta }, '+ 添加字段')
                  ),
                  h('table', null,
                    h('tbody', null,
                      (draft.meta ?? []).map((item, index) => {
                        const on = selected.area === 'meta' && selected.index === index;
                        return h('tr', {
                          key: index,
                          className: `lw-tpl-meta-row ${on ? 'lw-tpl-meta-row-on' : ''}`,
                          onClick: () => setSelected({ area: 'meta', index }),
                        },
                          h('th', null, item.label),
                          h('td', null, item.field ? fieldLabel(item.field) : '____'),
                          h('td', { style: { width: 96 } },
                            h('div', { className: 'lw-tpl-meta-ops' },
                              h('button', { className: 'lw-tpl-mini', title: '上移', onClick: (e) => { e.stopPropagation(); moveMeta(index, -1); } }, '↑'),
                              h('button', { className: 'lw-tpl-mini', title: '下移', onClick: (e) => { e.stopPropagation(); moveMeta(index, 1); } }, '↓'),
                              h('button', { className: 'lw-tpl-mini lw-tpl-mini-del', title: '删除字段', onClick: (e) => { e.stopPropagation(); removeMeta(index); } }, '×')
                            )
                          )
                        );
                      })
                    )
                  )
                ),
                (draft.blocks ?? []).length === 0 ? h('div', { className: 'lw-tpl-empty' }, '还没有表单块，从左侧点一下或拖拽表单块到这里') : null,
                dropZone(0),
                (draft.blocks ?? []).map((block, index) => {
                  const on = selected.area === 'block' && selected.index === index;
                  const isDragging = dragging?.source === 'canvas' && dragging.index === index;
                  const typeLabel = blockTypes.find((item) => item.type === block.type)?.label ?? block.type;
                  return [
                    h('div', {
                      key: `block-${index}`,
                      className: `lw-tpl-block ${on ? 'lw-tpl-block-on' : ''} ${isDragging ? 'lw-tpl-block-dragging' : ''}`,
                      draggable: true,
                      title: '可拖动调整顺序',
                      onClick: () => setSelected({ area: 'block', index }),
                      onDragStart: (event) => {
                        event.dataTransfer.setData('application/x-lw-tpl-move', String(index));
                        event.dataTransfer.effectAllowed = 'move';
                        setDragging({ source: 'canvas', index });
                      },
                      onDragEnd: clearDrag,
                    },
                      h('div', { className: 'lw-tpl-block-bar' },
                        h('span', { className: 'lw-tpl-block-type' }, typeLabel),
                        h('div', { className: 'lw-tpl-block-ops' },
                          h('button', { className: 'lw-tpl-mini', title: '上移', onClick: (e) => { e.stopPropagation(); moveBlock(index, -1); } }, '↑'),
                          h('button', { className: 'lw-tpl-mini', title: '下移', onClick: (e) => { e.stopPropagation(); moveBlock(index, 1); } }, '↓'),
                          h('button', { className: 'lw-tpl-mini', title: '复制这一块', onClick: (e) => { e.stopPropagation(); duplicateBlock(index); } }, '复制'),
                          h('button', { className: 'lw-tpl-mini lw-tpl-mini-del', title: '删除', onClick: (e) => { e.stopPropagation(); removeBlock(index); } }, '×')
                        )
                      ),
                      block.type === 'heading' ? h('h2', null, block.text)
                        : block.type === 'paragraph' ? h('p', null, block.field ? `[${fieldLabel(block.field)}]` : (block.text || '（空段落）'))
                          : block.type === 'table' ? h('table', null,
                            h('thead', null, h('tr', null, (block.columns ?? []).map((col) => h('th', { key: col.key }, col.label)))),
                            h('tbody', null, h('tr', null, (block.columns ?? []).map((col) => h('td', { key: col.key }, '____'))))
                          )
                            : block.type === 'checks' ? h('ul', { className: 'checks' }, (block.items ?? []).map((line, i) => h('li', { key: i }, line)))
                              : block.type === 'conclusions' ? h('div', { className: 'conclusion' }, (block.items ?? []).map((item, i) => h('div', { key: i }, `${item.label}：____`)))
                                : block.type === 'blank' ? h('div', { className: 'blank' }, '（手写空白区）')
                                  : block.type === 'sign' ? h('div', { className: 'sign' }, (block.items ?? []).map((line, i) => h('span', { key: i }, line)))
                                    : h('div', { className: 'note' }, block.text)
                    ),
                    dropZone(index + 1),
                  ];
                })
              )
            ),
            h('div', { className: 'lw-tpl-right' },
              h('div', { className: 'lw-tpl-side-title' }, '属性面板'),
              selected.area === 'title' ? h('div', { className: 'lw-tpl-prop-card' },
                h('div', { className: 'lw-tpl-prop-card-title' }, '表头与信息卡'),
                h('div', { className: 'lw-tpl-prop' },
                  h('label', { className: 'lw-label' }, '表头标题'),
                  h('input', { className: 'lw-input', value: draft.title ?? '', onChange: (e) => edit((before) => ({ ...before, title: e.target.value })) })
                ),
                h('div', { className: 'lw-grade-hint', style: { marginTop: 0 } }, '点画布中的「信息卡字段」行可直接改名、绑定成绩字段；点标题可回到这里。')
              ) : null,
              activeMeta ? h('div', { className: 'lw-tpl-prop-card' },
                h('div', { className: 'lw-tpl-prop-card-title' }, `信息卡字段 · 第 ${selected.index + 1} 行`),
                h('div', { className: 'lw-tpl-prop' },
                  h('label', { className: 'lw-label' }, '字段显示名'),
                  h('input', { className: 'lw-input', value: activeMeta.label ?? '', onChange: (e) => updateMeta(selected.index, { label: e.target.value }) })
                ),
                h('div', { className: 'lw-tpl-prop' },
                  h('label', { className: 'lw-label' }, '绑定成绩字段（也可点左侧字段快速绑定）'),
                  h('select', { className: 'lw-select', value: activeMeta.field ?? '', onChange: (e) => updateMeta(selected.index, { field: e.target.value }) },
                    h('option', { value: '' }, '手填（空白）'),
                    fields.map((item) => h('option', { key: item.key, value: item.key }, item.label))
                  )
                ),
                h('div', { className: 'lw-tpl-row' },
                  h('button', { className: 'lw-tpl-mini', onClick: () => moveMeta(selected.index, -1) }, '↑ 上移'),
                  h('button', { className: 'lw-tpl-mini', onClick: () => moveMeta(selected.index, 1) }, '↓ 下移'),
                  h('button', { className: 'lw-tpl-mini lw-tpl-mini-del', onClick: () => removeMeta(selected.index) }, '删除')
                )
              ) : null,
              activeBlock ? h('div', { className: 'lw-tpl-prop-card' },
                h('div', { className: 'lw-tpl-prop-card-title' }, `${blockTypes.find((item) => item.type === activeBlock.type)?.label ?? activeBlock.type} · 第 ${selected.index + 1} 块`),
                (activeBlock.type === 'heading' || activeBlock.type === 'note') ? h('div', { className: 'lw-tpl-prop' },
                  h('label', { className: 'lw-label' }, activeBlock.type === 'heading' ? '章节标题' : '注释内容'),
                  h('textarea', {
                    className: 'lw-area',
                    rows: activeBlock.type === 'note' ? 5 : 2,
                    value: activeBlock.text ?? '',
                    onChange: (e) => updateBlock(selected.index, { text: e.target.value }),
                  })
                ) : null,
                activeBlock.type === 'paragraph' ? h('div', null,
                  h('div', { className: 'lw-tpl-prop' },
                    h('label', { className: 'lw-label' }, '绑定成绩字段（选「自定义文字」则使用下方文本）'),
                    h('select', { className: 'lw-select', value: activeBlock.field ?? '', onChange: (e) => updateBlock(selected.index, { field: e.target.value }) },
                      h('option', { value: '' }, '自定义文字'),
                      fields.map((item) => h('option', { key: item.key, value: item.key }, item.label))
                    )
                  ),
                  h('div', { className: 'lw-tpl-prop' },
                    h('label', { className: 'lw-label' }, '段落文字（支持 {{字段名}}）'),
                    h('textarea', { className: 'lw-area', rows: 4, value: activeBlock.text ?? '', onChange: (e) => updateBlock(selected.index, { text: e.target.value }) })
                  )
                ) : null,
                activeBlock.type === 'table' ? h('div', null,
                  h('div', { className: 'lw-label' }, '统计表列（勾选并改列名）'),
                  tableColumns.map((col) => {
                    const found = (activeBlock.columns ?? []).find((item) => item.key === col.key);
                    const colIndex = (activeBlock.columns ?? []).findIndex((item) => item.key === col.key);
                    return h('div', { key: col.key },
                      h('label', { className: 'lw-tpl-check' },
                        h('input', {
                          type: 'checkbox',
                          checked: Boolean(found),
                          onChange: () => {
                            const next = found
                              ? (activeBlock.columns ?? []).filter((_, i) => i !== colIndex)
                              : [...(activeBlock.columns ?? []), { key: col.key, label: col.label }];
                            updateBlock(selected.index, { columns: next });
                          },
                        }),
                        col.label
                      ),
                      found ? h('input', {
                        className: 'lw-input',
                        style: { fontSize: 11, padding: '3px 6px', marginBottom: 4 },
                        value: found.label ?? '',
                        onChange: (e) => updateBlock(selected.index, {
                          columns: activeBlock.columns.map((item, i) => i === colIndex ? { ...item, label: e.target.value } : item),
                        }),
                      }) : null
                    );
                  }),
                  h('label', { className: 'lw-tpl-check' },
                    h('input', { type: 'checkbox', checked: activeBlock.showTotal !== false, onChange: (e) => updateBlock(selected.index, { showTotal: e.target.checked }) }),
                    '显示合计行'
                  ),
                  h('label', { className: 'lw-tpl-check' },
                    h('input', { type: 'checkbox', checked: activeBlock.showPercentRow === true, onChange: (e) => updateBlock(selected.index, { showPercentRow: e.target.checked }) }),
                    '显示合计百分比行'
                  )
                ) : null,
                activeBlock.type === 'checks' || activeBlock.type === 'sign' ? h('div', { className: 'lw-tpl-prop' },
                  h('label', { className: 'lw-label' }, '每行一项'),
                  h('textarea', {
                    className: 'lw-area',
                    rows: 6,
                    value: (activeBlock.items ?? []).join('\n'),
                    onChange: (e) => updateBlock(selected.index, { items: e.target.value.split('\n') }),
                  })
                ) : null,
                activeBlock.type === 'conclusions' ? h('div', null,
                  h('div', { className: 'lw-label' }, '评价结论项标题（内容由成绩结论自动填入）'),
                  (activeBlock.items ?? []).map((item, i) => h('input', {
                    key: item.key,
                    className: 'lw-input',
                    style: { marginBottom: 5, fontSize: 11.5 },
                    value: item.label ?? '',
                    onChange: (e) => updateBlock(selected.index, {
                      items: activeBlock.items.map((row, j) => j === i ? { ...row, label: e.target.value } : row),
                    }),
                  }))
                ) : null,
                activeBlock.type === 'blank' ? h('div', { className: 'lw-grade-hint' }, '用于教师手写补充意见，可上下移动或删除。') : null
              ) : null
            )
          ),
          h(
            'div',
            { className: 'lw-modal-foot' },
            h('div', { className: 'lw-grade-actions', style: { marginTop: 0 } },
              h('button', { className: 'lw-btn lw-btn-ghost', disabled: busy, onClick: () => void save(true) }, '另存为新模板'),
              draft.id ? h('button', { className: 'lw-btn lw-btn-ghost lw-ctx-danger', disabled: busy, onClick: () => void removeSaved() }, '删除模板') : null
            ),
            h('div', { className: 'lw-grade-actions', style: { marginTop: 0 } },
              h('button', { className: 'lw-btn', disabled: busy, onClick: () => void save(false) }, '保存模板'),
              h('button', { className: 'lw-btn', disabled: busy, onClick: () => void previewBlank() }, '预览空白模板'),
              h('button', { className: 'lw-btn lw-btn-primary', disabled: busy, onClick: () => void exportBlank() }, '生成模板文件（Word）'),
              h('button', { className: 'lw-btn lw-btn-ghost', onClick: onClose }, '关闭')
            )
          )
        )
      );
    }
    function HomeworkPanel({ course, rows, mutate, call, assets, uploadFile, loadMedia, onExport, onChaoxing, onPrintPdf, onNotice, scope = 'homework' }) {
      const isExam = scope === 'exam';
      const library = useMemo(
        () => (course.assignmentLibrary ?? []).filter((item) => (item.kind ?? 'homework') === scope),
        [course.assignmentLibrary, scope]
      );
      const homework = course.homework ?? [];
      const exams = course.exams ?? [];
      const [openId, setOpenId] = useState(null);
      const [detail, setDetail] = useState(false);
      const [draft, setDraft] = useState(null);
      const [activeIndex, setActiveIndex] = useState(0);
      const [dragQuestion, setDragQuestion] = useState(null);
      const [dropQuestion, setDropQuestion] = useState(null);
      const [dialog, setDialog] = useState(null);
      const [saving, setSaving] = useState(false);
      const [preview, setPreview] = useState(null);
      const [batchOpen, setBatchOpen] = useState(false);
      const current = library.find((item) => item.id === openId) ?? null;
      const [filter, setFilter] = useState('all');
      const [page, setPage] = useState(0);
      const [expanded, setExpanded] = useState(null);
      const [rowMenu, setRowMenu] = useState(null);
      const [formulaInsert, setFormulaInsert] = useState(null);
      const PAGE_SIZE = 20;
      const releases = isExam ? exams : homework;
      const scheduledPapers = new Set(releases.map((item) => item.libraryId)).size;
      const pending = library.filter((item) => !releases.some((record) => record.libraryId === item.id));
      const filtered = library.filter(
        (item) => filter === 'pending' ? pending.includes(item) : filter === 'assigned' ? !pending.includes(item) : true
      );
      const pages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
      const currentPage = Math.min(page, pages - 1);
      const visible = filtered.slice(currentPage * PAGE_SIZE, currentPage * PAGE_SIZE + PAGE_SIZE);
      const pager = (index, total, setIndex) => total > 1 ? h(
        'div',
        { className: 'lw-pager' },
        h('button', { className: 'lw-page', disabled: index === 0, onClick: () => setIndex(Math.max(0, index - 1)) }, '上一页'),
        h('span', { className: 'lw-count' }, `第 ${index + 1} / ${total} 页`),
        h('button', { className: 'lw-page', disabled: index >= total - 1, onClick: () => setIndex(Math.min(total - 1, index + 1)) }, '下一页')
      ) : null;
      const openPreview = (assignment, record) => setPreview({ assignment, record, teacher: false });
      useEffect(() => {
        if (openId === 'new') return;
        setDraft(current ? JSON.parse(JSON.stringify(current)) : null);
        setActiveIndex(0);
      }, [openId, current?.updatedAt]);
      const save = async (nextDraft) => {
        setSaving(true);
        try {
          const updated = await mutate('assignment', {
            op: 'upsert',
            assignmentId: nextDraft.id || void 0,
            patch: {
              title: nextDraft.title,
              note: nextDraft.note,
              knowledge: nextDraft.knowledge,
              difficulty: nextDraft.difficulty,
              questions: nextDraft.questions,
              durationMinutes: nextDraft.durationMinutes,
              totalScore: nextDraft.totalScore,
              kind: scope
            }
          });
          if (!updated) return;
          if (!nextDraft.id) {
            const list = updated.assignmentLibrary ?? [];
            const created = list[list.length - 1];
            if (created) {
              setOpenId(created.id);
              setDetail(isExam);
            }
          }
          onNotice?.({ text: `已保存「${nextDraft.title}」` });
        } finally {
          setSaving(false);
        }
      };
      const ordinals = useMemo(() => nodeNumbers(course.nodes ?? []), [course.nodes]);
      const nodeChoices = useMemo(
        () => rows.slice(0, 400).map(({ node, depth, number }) => ({ value: node.id, label: `${'　'.repeat(depth)}${numberedLabel(node.title, number)}` })),
        [rows]
      );
      const openSchedule = (assignment) => {
        setDialog({
          title: `安排考试：${assignment.title}`,
          hint: '一场考试可以同时安排给多个班级；日期与时长会印在试卷卷头上。',
          columns: 2,
          fields: [
            { key: 'date', label: '考试日期', value: '', type: 'date' },
            { key: 'time', label: '开始时间', value: '09:00', type: 'time' },
            { key: 'minutes', label: '时长（分钟）', value: String(assignment?.durationMinutes || 90) },
            { key: 'room', label: '考场', value: '' },
            { key: 'className', label: '班级（多个用逗号分隔）', value: '', wide: true }
          ],
          confirm: '安排',
          onSubmit: (values) => void (async () => {
            const classes = String(values.className ?? '').split(/[,，、\s]+/).map((name) => name.trim()).filter(Boolean);
            await mutate('exam', {
              op: 'schedule',
              patch: {
                libraryId: assignment.id,
                date: values.date ?? '',
                time: values.time ?? '',
                minutes: Number(values.minutes) || 90,
                room: values.room ?? '',
                classNames: classes
              }
            });
            onNotice?.({
              text: classes.length > 1 ? `已安排「${assignment.title}」给 ${classes.length} 个班：${values.date || '待定'}` : `已安排「${assignment.title}」：${values.date || '待定'} ${values.time || ''}`
            });
          })()
        });
      };
      const openAssign = (assignment) => {
        setDialog({
          title: `布置：${assignment.title}`,
          hint: '截止时间按「开学日期 + 周次 + 星期 + 附加天数」计算，换学期只改开学日期。',
          columns: 2,
          fields: [
            { key: 'nodeId', label: '布置到', value: nodeChoices[0]?.value ?? '', choices: nodeChoices },
            { key: 'week', label: '第几周', value: '1' },
            { key: 'weekday', label: '星期几', value: '1', choices: [1, 2, 3, 4, 5, 6, 7].map((d) => ({ value: String(d), label: `星期${'一二三四五六日'[d - 1]}` })) },
            { key: 'extraDays', label: '再延后（天）', value: '7' },
            { key: 'className', label: '班级（多个用逗号分隔）', value: '' }
          ],
          confirm: '布置',
          onSubmit: (values) => void (async () => {
            const classes = String(values.className ?? '').split(/[,，、\s]+/).map((name) => name.trim()).filter(Boolean);
            await mutate('homework', {
              op: 'assign',
              patch: {
                libraryId: assignment.id,
                nodeId: values.nodeId,
                week: Number(values.week) || 1,
                weekday: Number(values.weekday) || 1,
                extraDays: Number(values.extraDays) || 0,
                className: classes[0] ?? '',
                classNames: classes.length > 0 ? classes : null
              }
            });
            onNotice?.(classes.length > 1 ? { text: `已布置「${assignment.title}」给 ${classes.length} 个班：${classes.join('、')}` } : { text: `已布置「${assignment.title}」` });
          })()
        });
      };
      const openChaoxingDialog = (assignment = null) => {
        if (!onChaoxing) return;
        const scopeChoices = [
          ...(assignment ? [{ value: 'current', label: `当前这份：${assignment.title}` }] : []),
          { value: 'homework', label: '作业库全部' },
          { value: 'exam', label: '试卷库全部' },
          { value: 'bank', label: '全部题库（作业库 + 试卷库）' }
        ];
        setDialog({
          title: '导出到超星学习通',
          hint: '按超星「智能导入」推荐格式生成（题号、【题型】、选项、答案、难度、解析、知识点、分值）。生成后在超星题库或试卷里点「智能导入」上传即可；也可直接复制文本粘贴。',
          columns: 2,
          fields: [
            { key: 'scope', label: '导出范围', value: assignment ? 'current' : scope, choices: scopeChoices },
            { key: 'format', label: '文件格式', value: 'docx', choices: [
              { value: 'docx', label: 'Word (.docx，推荐)' },
              { value: 'txt', label: '纯文本 (.txt)' }
            ] }
          ],
          confirm: '生成导入文件',
          extras: [
            { label: '复制导入文本', onClick: (values) => onChaoxing(values.scope === 'current' ? assignment : null, { scope: values.scope, format: 'text' }) }
          ],
          onSubmit: (values) => onChaoxing(values.scope === 'current' ? assignment : null, {
            scope: values.scope,
            format: values.format
          })
        });
      };
      return h(
        'div',
        { className: 'lw-homework' },
        h(
          'div',
          { className: 'lw-assets-head' },
          h(
            'div',
            null,
            h('div', { className: 'lw-mid-title' }, isExam ? '试卷库' : '作业库'),
            h('div', { className: 'lw-count', style: { marginTop: 4 } }, isExam ? `${library.length} 份试卷 · 已安排 ${scheduledPapers} 场（${releases.length} 个班）` : `${library.length} 份作业 · 已布置 ${releases.length} 次`)
          ),
          h('div', { className: 'lw-grow' }),
          h(
            'button',
            {
              className: 'lw-btn lw-btn-ghost',
              title: '用本节正文自动组一份 100 分试卷，生成后可继续改题',
              onClick: () => setDialog({
                title: 'AI 组卷',
                hint: '从选中节的正文抽题，覆盖判断、选择、填空、简答四类，满分 100。生成后可以直接改题、导出学生版/教师版。',
                columns: 1,
                fields: [
                  { key: 'nodeId', label: '内容来源（节）', value: nodeChoices[0]?.value ?? '', choices: nodeChoices },
                  { key: 'total', label: '满分', value: '100' },
                  {
                    key: 'shuffleQuestions',
                    label: '题目顺序',
                    value: 'yes',
                    choices: [
                      { value: 'yes', label: '打乱（同一题型内）' },
                      { value: 'no', label: '按生成顺序' }
                    ]
                  },
                  {
                    key: 'shuffleOptions',
                    label: '选项顺序',
                    value: 'yes',
                    choices: [
                      { value: 'yes', label: '打乱（答案自动对应）' },
                      { value: 'no', label: '按生成顺序' }
                    ]
                  }
                ],
                confirm: '生成试卷',
                onSubmit: (values) => void (async () => {
                  const node = findNode(course.nodes, values.nodeId);
                  if (!node) {
                    onNotice?.({ text: '请先选择一个有正文的节' });
                    return;
                  }
                  const collectHtml = (target) => [target.contentHtml ?? '', ...(target.children ?? []).map(collectHtml)].join("\n");
                  const source_ = { ...node, contentHtml: collectHtml(node) };
                  let paper = buildPaper({ course, node: source_, total: Number(values.total) || 100 });
                  if (values.shuffleOptions === 'yes') {
                    paper = { ...paper, questions: shuffleOptions(paper.questions) };
                  }
                  if (values.shuffleQuestions === 'yes') {
                    paper = { ...paper, questions: shuffleQuestions(paper.questions) };
                  }
                  const objective = paper.questions.filter((question) => question.kind !== 'short').length;
                  if (objective === 0) {
                    onNotice?.({
                      text: `「${node.title}」还没有可用的正文（判断/选择/填空都抽不出来）。先在这一节写点教材正文，再来组卷。`
                    });
                    return;
                  }
                  const updated = await mutate('assignment', { op: 'upsert', patch: { ...paper, kind: scope } });
                  if (!updated) return;
                  const created = (updated.assignmentLibrary ?? []).find(
                    (item) => item.title === paper.title && (item.kind ?? 'homework') === scope
                  );
                  if (created) setOpenId(created.id);
                  onNotice?.({ text: `已生成「${paper.title}」：${paper.questions.length} 题，满分 ${paper.questions.reduce((sum, q) => sum + q.score, 0)} 分` });
                })()
              })
            },
            'AI 组卷'
          ),
          h('button', {
            className: 'lw-btn lw-btn-ghost',
            title: '粘贴整段题目批量导入，支持物理/数学公式',
            onClick: () => setBatchOpen(true)
          }, '批量录入'),
          onChaoxing ? h('button', {
            className: 'lw-btn lw-btn-ghost',
            title: '按超星学习通「智能导入」格式导出题库／作业，可直接上传',
            onClick: () => openChaoxingDialog()
          }, '超星导入') : null,
          current ? null : h('button', {
            className: 'lw-btn lw-btn-primary',
            onClick: () => {
              const fresh = {
                id: '', title: isExam ? '未命名试卷' : '未命名作业', note: '', knowledge: '', difficulty: '易',
                durationMinutes: isExam ? 90 : '', totalScore: isExam ? 100 : '',
                questions: [], kind: scope
              };
              setDraft(fresh);
              setActiveIndex(0);
              setDetail(false);
              setOpenId('new');
            }
          }, isExam ? '+ 新建试卷' : '+ 新建作业')
        ),
        current || openId === 'new' ? h(
          'div',
          null,
          current && detail ? h(PaperDetail, {
            key: current.id,
            course,
            call,
            resolveUrl: loadMedia,
            assignment: current,
            record: (isExam ? exams : homework).find((item) => item.libraryId === current.id) ?? null,
            onBack: () => { setOpenId(null); setDetail(false); },
            onEdit: () => setDetail(false),
            onExport: (mode, format) => onExport(current, mode, format, null),
            onPrintPdf: onPrintPdf ? () => onPrintPdf(current, 'student') : null
          }) : draft ? (() => {
            const list = draft.questions ?? [];
            const index = Math.min(activeIndex, Math.max(0, list.length - 1));
            const active = list[index];
            const total = list.reduce((sum, q) => sum + scoreOf(q), 0);
            const patchDraft = (next) => setDraft((prev) => prev ? { ...prev, ...next } : prev);
            const addQuestion = (kind, at2) => {
              setDraft((prev) => prev ? { ...prev, questions: [...prev.questions ?? [], newQuestion(kind, at2)] } : prev);
              setActiveIndex(list.length);
            };
            const updateQuestion = (at2, next) => setDraft((prev) => {
              if (!prev) return prev;
              const questions = [...prev.questions ?? []];
              questions[at2] = next;
              return { ...prev, questions };
            });
            const removeQuestion = (at2) => {
              setDraft((prev) => prev ? { ...prev, questions: (prev.questions ?? []).filter((_, at2_) => at2_ !== at2) } : prev);
              setActiveIndex((prev) => Math.max(0, Math.min(prev, Math.max(0, list.length - 2))));
            };
            const moveQuestion = (from, to) => {
              if (!Number.isInteger(from) || !Number.isInteger(to) || from === to || from < 0 || to < 0) return;
              const insertAt = from < to ? to - 1 : to;
              setDraft((prev) => {
                if (!prev) return prev;
                const questions = [...(prev.questions ?? [])];
                if (from >= questions.length || to >= questions.length) return prev;
                const [moved] = questions.splice(from, 1);
                questions.splice(insertAt, 0, moved);
                return { ...prev, questions };
              });
              setActiveIndex(insertAt);
            };
            const countApplied = (questions, scope) => (questions ?? []).reduce((sum, q) => {
              if (q.kind === 'group' && (q.children ?? []).length > 0) return sum + countApplied(q.children, scope);
              return sum + (scope === 'all' || q.kind === scope ? 1 : 0);
            }, 0);
            const openBatchScore = () => {
              if (list.length === 0) return;
              const scopeChoices = [
                { value: 'all', label: `全部题目（${countApplied(list, 'all')} 题）` },
                ...QUESTION_TYPES.map((type) => ({ value: type.key, label: `${type.name}（${countApplied(list, type.key)} 题）` }))
                  .filter((choice) => !choice.label.includes('（0 题）'))
              ];
              setDialog({
                title: '批量设置分值',
                hint: '按题型统一设置分值；复合题的总分由其子题累计，会一并设置。',
                columns: 1,
                fields: [
                  { key: 'scope', label: '应用范围', value: 'all', choices: scopeChoices },
                  { key: 'score', label: '每题分值', value: '2', type: 'number' }
                ],
                confirm: '应用',
                onSubmit: (values) => {
                  const score = Number(values.score);
                  if (!Number.isFinite(score) || score < 0 || score > 1000) {
                    onNotice?.({ text: '请输入 0–1000 之间的分值' });
                    return;
                  }
                  const apply = (question) => {
                    if (question.kind === 'group' && (question.children ?? []).length > 0) {
                      return { ...question, score: 0, children: question.children.map(apply) };
                    }
                    return values.scope === 'all' || question.kind === values.scope ? { ...question, score } : question;
                  };
                  const count = countApplied(list, values.scope);
                  setDraft((prev) => prev ? { ...prev, questions: (prev.questions ?? []).map(apply) } : prev);
                  onNotice?.({ text: `已把 ${count} 道题的分值设为 ${score} 分` });
                }
              });
            };
            const editorStemBrief = (item) => {
              const raw = item.stemHtml ? plainFromStemHtml(item.stemHtml) : String(item.stem ?? '');
              return raw.replace(/```[^\n`]*/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 90) || '（未填写题干）';
            };
            return h(
              'div',
              { className: 'lw-paper-editor' },
              h(
                'div',
                { className: 'lw-paper-editor-top' },
                h('button', { className: 'lw-btn lw-btn-ghost', onClick: () => { setOpenId(null); setDetail(false); } }, '← 返回列表'),
                h('input', {
                  className: 'lw-input lw-paper-editor-title',
                  placeholder: isExam ? '试卷标题' : '作业标题',
                  value: draft.title ?? '',
                  onChange: (event) => patchDraft({ title: event.target.value })
                }),
                isExam ? h(
                  'label',
                  { className: 'lw-paper-editor-field' },
                  '考试时长',
                  h('input', {
                    className: 'lw-input lw-paper-editor-num',
                    type: 'number',
                    min: 1,
                    max: 600,
                    placeholder: '90',
                    value: draft.durationMinutes ?? '',
                    onChange: (event) => patchDraft({ durationMinutes: event.target.value })
                  }),
                  '分钟'
                ) : null,
                isExam ? h(
                  'label',
                  { className: 'lw-paper-editor-field' },
                  '总分',
                  h('input', {
                    className: 'lw-input lw-paper-editor-num',
                    type: 'number',
                    min: 0,
                    max: 1000,
                    placeholder: String(total || 100),
                    value: draft.totalScore ?? '',
                    onChange: (event) => patchDraft({ totalScore: event.target.value })
                  }),
                  '分'
                ) : null,
                h('span', { className: 'lw-grow' }),
                h('span', { className: 'lw-count' }, `${list.length} 题 · ${isExam ? '题目合计' : '共'} ${total} 分`),
                h(
                  'button',
                  { className: 'lw-btn lw-btn-primary', disabled: saving, onClick: () => void save(draft) },
                  saving ? '保存中…' : isExam ? '保存试卷' : '保存作业'
                )
              ),
              h(
                'div',
                { className: 'lw-paper-editor-body' },
                h(
                  'aside',
                  { className: 'lw-paper-editor-nav' },
                  h('div', { className: 'lw-paper-nav-group' }, `题量 ${list.length}，${isExam ? '题目合计' : '总分'} ${total} 分${list.length > 1 ? ' · 同题型内可拖拽排序' : ''}`),
                  list.length === 0 ? h('div', { className: 'lw-empty-block' }, '点右侧「添加题目」开始录题') : (() => {
                    const groups = [];
                    list.forEach((question, at2) => {
                      const kind = question.kind ?? 'short';
                      let group = groups.find((entry) => entry.kind === kind);
                      if (!group) {
                        group = { kind, label: QUESTION_TYPES.find((type) => type.key === kind)?.name ?? kind, items: [] };
                        groups.push(group);
                      }
                      group.items.push({ question, at2 });
                    });
                    return groups.map((group) => h(
                      'div',
                      { key: group.kind },
                      h('div', { className: 'lw-paper-nav-group' }, `${group.label}（${group.items.length} 题）`),
                      group.items.map(({ question, at2 }) => {
                        const brief = editorStemBrief(question);
                        const kind = question.kind ?? 'short';
                        return h(
                          'button',
                          {
                            key: question.id,
                            draggable: true,
                            className: 'lw-paper-nav-item'
                              + (at2 === index ? ' lw-paper-nav-item-on' : '')
                              + (dragQuestion?.from === at2 ? ' lw-paper-nav-item-drag' : '')
                              + (dropQuestion === at2 ? ' lw-paper-nav-item-drop' : ''),
                            title: `${brief} · 拖动可调整同题型顺序`,
                            onClick: () => setActiveIndex(at2),
                            onDragStart: (event) => {
                              event.dataTransfer.setData('application/x-lw-question-move', String(at2));
                              event.dataTransfer.effectAllowed = 'move';
                              setDragQuestion({ from: at2, kind });
                            },
                            onDragOver: (event) => {
                              if (!dragQuestion || dragQuestion.from === at2 || dragQuestion.kind !== kind) return;
                              event.preventDefault();
                              event.dataTransfer.dropEffect = 'move';
                              if (dropQuestion !== at2) setDropQuestion(at2);
                            },
                            onDragLeave: () => setDropQuestion((prev) => prev === at2 ? null : prev),
                            onDrop: (event) => {
                              event.preventDefault();
                              event.stopPropagation();
                              const raw = event.dataTransfer.getData('application/x-lw-question-move');
                              const from = raw !== '' ? Number(raw) : dragQuestion?.from;
                              setDragQuestion(null);
                              setDropQuestion(null);
                              if (!Number.isInteger(from) || from < 0 || from === at2 || from >= list.length) return;
                              if ((list[from].kind ?? 'short') !== kind) return;
                              moveQuestion(from, at2);
                            },
                            onDragEnd: () => { setDragQuestion(null); setDropQuestion(null); }
                          },
                          h('span', null, `${at2 + 1}.`),
                          h('span', { className: 'lw-paper-editor-stem' }, brief),
                          h('span', { className: 'lw-paper-nav-score' }, scoreOf(question) ? `(${scoreOf(question)}分)` : '')
                        );
                      })
                    ));
                  })()
                ),
                h(
                  'div',
                  { className: 'lw-paper-editor-main' },
                  h(
                    'div',
                    { className: 'lw-paper-editor-toolbar' },
                    h('span', { className: 'lw-count' }, '添加题目'),
                    QUESTION_TYPES.map((type, at2) => h('button', {
                      key: type.key, className: 'lw-chip', onClick: () => addQuestion(type.key, at2)
                    }, type.name)),
                    h('button', {
                      key: 'batch-score', className: 'lw-btn lw-btn-ghost', disabled: list.length === 0,
                      title: '按题型批量统一设置题目分值', onClick: openBatchScore
                    }, '批量设分'),
                    h('span', { className: 'lw-grow' }),
                    active && index > 0 ? h('button', { className: 'lw-btn lw-btn-ghost', onClick: () => setActiveIndex(index - 1) }, '← 上一题') : null,
                    active && index < list.length - 1 ? h('button', { className: 'lw-btn lw-btn-ghost', onClick: () => setActiveIndex(index + 1) }, '下一题 →') : null
                  ),
                  active ? h(QuestionEditorMemo, {
                    key: active.id,
                    question: active,
                    index,
                    call,
                    courseId: course?.id,
                    assets,
                    onError: (message) => onNotice?.({ text: message }),
                    onUploadFile: uploadFile,
                    resolveUrl: loadMedia,
                    onFormula: (insert, opts) => setFormulaInsert({ insert, initial: opts?.initial ?? '', display: opts?.display ?? false }),
                    onChange: (next) => updateQuestion(index, next),
                    onRemove: () => removeQuestion(index)
                  }) : h('div', { className: 'lw-empty-block' }, '还没有题目，点上方「添加题目」开始录题。'),
                  h('textarea', {
                    className: 'lw-area',
                    rows: 2,
                    placeholder: '说明 / 要求（试卷说明）',
                    value: draft.note ?? '',
                    onChange: (event) => patchDraft({ note: event.target.value })
                  })
                )
              )
            );
          })() : null
        ) : h(
          'div',
          { className: 'lw-hw-list' },
          h(
            'div',
            { className: 'lw-qrow', style: { marginBottom: 10 } },
            ['all', 'pending', 'assigned'].map(
              (key) => h(
                'button',
                {
                  key,
                  className: `lw-chip ${filter === key ? 'lw-chip-on' : ''}`,
                  onClick: () => setFilter(key)
                },
                key === 'all' ? `全部 ${library.length}` : key === 'pending' ? `${isExam ? '未安排' : '未布置'} ${pending.length}` : `${isExam ? '已安排' : '已布置'} ${library.length - pending.length}`
              )
            ),
            h('span', { className: 'lw-grow' }),
            h('span', { className: 'lw-count' }, `共 ${filtered.length} 份 · 第 ${page + 1} / ${pages} 页`)
          ),
          filtered.length === 0 ? h(
            'div',
            { className: 'lw-empty-block' },
            library.length === 0 ? isExam ? '试卷库是空的。点「AI 组卷」从某一节的正文生成一份 100 分试卷。' : '作业库是空的。点「新建作业」开始攒题，题目可以反复布置给不同课时和班级。' : '这个筛选下没有作业，切到「全部」看看。'
          ) : h(
            'table',
            { className: 'lw-filetable' },
            h(
              'thead',
              null,
              h(
                'tr',
                null,
                h('th', null, '作业'),
                h('th', { style: { width: 64 } }, '题数'),
                h('th', { style: { width: 64 } }, '总分'),
                h('th', { style: { width: 168 } }, '关联节点'),
                h('th', { style: { width: 140 } }, isExam ? '安排情况' : '布置情况'),
                h('th', { style: { width: 120 } }, '操作')
              )
            ),
            h(
              'tbody',
              null,
              visible.map((assignment) => {
                const records = releases.filter((item) => item.libraryId === assignment.id);
                const open2 = expanded === assignment.id;
                const classes = [...new Set(records.map((item) => item.className).filter(Boolean))];
                return [
                  h(
                    'tr',
                    { key: assignment.id, className: open2 ? 'lw-row-on' : void 0, onContextMenu: (event) => {
                      event.preventDefault();
                      setRowMenu({ assignment, x: event.clientX, y: event.clientY });
                    } },
                    h(
                      'td',
                      null,
                      h(
                        'div',
                        { className: 'lw-title-line' },
                        h(
                          'button',
                          {
                            className: 'lw-row-open',
                            onClick: () => setExpanded(open2 ? null : assignment.id)
                          },
                          open2 ? '▾' : '▸'
                        ),
                        h(
                          'span',
                          { className: 'lw-title-cell', title: assignment.title },
                          assignment.title
                        )
                      )
                    ),
                    h('td', null, String(countQuestions(assignment.questions))),
                    h('td', null, String((assignment.questions ?? []).reduce((sum, q) => sum + scoreOf(q), 0))),
                    h(
                      'td',
                      null,
                      h(
                        'select',
                        {
                          className: 'lw-qselect',
                          title: '把作业挂到某个节：翻章节时能看到它',
                          value: assignment.nodeId ?? '',
                          onChange: (event) => void mutate('assignment', {
                            op: 'upsert',
                            assignmentId: assignment.id,
                            patch: { nodeId: event.target.value || null }
                          })
                        },
                        h('option', { value: '' }, '未关联'),
                        nodeChoices.map((choice) => h('option', { key: choice.value, value: choice.value }, choice.label))
                      )
                    ),
                    h(
                      'td',
                      null,
                      records.length === 0 ? h('span', { className: 'lw-count' }, isExam ? '未安排' : '未布置') : h(
                        'button',
                        { className: 'lw-btn lw-btn-ghost', onClick: () => setExpanded(open2 ? null : assignment.id) },
                        isExam ? `${classes.length || 1} 个班 · ${records.length} 场 · ${records[0].date || '待定'}` : `${classes.length || 1} 个班 · ${records.length} 次`
                      )
                    ),
                    h(
                      'td',
                      { style: { whiteSpace: 'nowrap' } },
                      h(
                        'div',
                        { className: 'lw-row-actions' },
                        h('button', { className: 'lw-btn lw-btn-ghost', onClick: () => {
                          setOpenId(assignment.id);
                          setDetail(isExam);
                        } }, '打开'),
                        h(
                          'button',
                          {
                            className: 'lw-btn lw-btn-ghost',
                            onClick: () => isExam ? openSchedule(assignment) : openAssign(assignment)
                          },
                          isExam ? '安排' : '布置'
                        ),
                        h(
                          'button',
                          {
                            className: 'lw-btn lw-btn-ghost',
                            title: '更多操作（也可右键这一行）',
                            onClick: (event) => {
                              const rect = event.currentTarget.getBoundingClientRect();
                              const panel = event.currentTarget.closest('.lw-root')?.getBoundingClientRect();
                              setRowMenu({
                                assignment,
                                x: rect.left,
                                y: rect.bottom + 4,
                                bounds: panel ? { left: panel.left, top: panel.top, right: panel.right, bottom: panel.bottom } : null
                              });
                            }
                          },
                          '⋯'
                        )
                      )
                    )
                  ),
                  open2 ? h(
                    'tr',
                    { key: assignment.id + '-detail' },
                    h(
                      'td',
                      { colSpan: 6, style: { padding: '0 0 10px' } },
                      records.length === 0 ? h('div', { className: 'lw-count', style: { padding: '6px 2px' } }, isExam ? '还没安排考试。点「安排」选择日期、时长和班级。' : '还没布置给任何班级。点「布置」选择节点、周次和班级。') : h(
                        'table',
                        { className: 'lw-filetable lw-subtable' },
                        h(
                          'thead',
                          null,
                          h(
                            'tr',
                            null,
                            h('th', null, '班级'),
                            h('th', null, isExam ? '考试时间' : '课上节点'),
                            h('th', { style: { width: 210 } }, isExam ? '时长 · 考场' : '截止'),
                            h('th', { style: { width: 160 } }, '操作')
                          )
                        ),
                        h(
                          'tbody',
                          null,
                          records.map((record) => {
                            const node = findNode(course.nodes, record.nodeId);
                            return h(
                              'tr',
                              { key: record.id },
                              h('td', null, record.className || '（未填班级）'),
                              isExam ? h(
                                'td',
                                null,
                                record.date ? `${record.date} ${record.time || ''}` : '时间待定'
                              ) : h('td', null, node ? numberedLabel(node.title, ordinals.get(node.id) ?? '') : '—'),
                              isExam ? h(
                                'td',
                                null,
                                `${record.minutes || assignment.durationMinutes || 90} 分钟${record.room ? ` · ${record.room}` : ''}`
                              ) : h(
                                'td',
                                null,
                                `第 ${record.week} 周 星期${'一二三四五六日'[Number(record.weekday) - 1] ?? ''}${dueDateOf(record, course) ? ` · ${dueDateOf(record, course)}` : ''}`
                              ),
                              h(
                                'td',
                                null,
                                h('button', { className: 'lw-btn lw-btn-ghost', onClick: () => openPreview(assignment, record) }, '预览'),
                                h(
                                  'button',
                                  {
                                    className: 'lw-btn lw-btn-ghost',
                                    onClick: () => onExport(
                                      assignment,
                                      'student',
                                      'docx',
                                      isExam ? null : record,
                                      '',
                                      false,
                                      true,
                                      isExam ? record.id : ''
                                    )
                                  },
                                  '导出'
                                ),
                                h(
                                  'button',
                                  {
                                    className: 'lw-btn lw-btn-ghost',
                                    style: { color: '#dc2626' },
                                    onClick: () => void mutate(isExam ? 'exam' : 'homework', isExam ? { op: 'delete', examId: record.id } : { op: 'delete', homeworkId: record.id })
                                  },
                                  '撤销'
                                )
                              )
                            );
                          })
                        )
                      )
                    )
                  ) : null
                ];
              })
            )
          ),
          pager(page, pages, setPage)
        ),
        rowMenu ? h(
          'div',
          { className: 'lw-ctx-mask', onMouseDown: () => setRowMenu(null) },
          h(
            'div',
            {
              className: 'lw-ctx',
              style: {
                left: Math.max(
                  rowMenu.bounds ? rowMenu.bounds.left + 8 : 8,
                  Math.min(rowMenu.x, (rowMenu.bounds ? rowMenu.bounds.right : window.innerWidth || 900) - 218)
                ),
                top: Math.max(
                  rowMenu.bounds ? rowMenu.bounds.top + 8 : 8,
                  Math.min(rowMenu.y, (rowMenu.bounds ? rowMenu.bounds.bottom : window.innerHeight || 700) - 332)
                )
              },
              onMouseDown: (event) => event.stopPropagation()
            },
            h('button', { className: 'lw-ctx-item', onClick: () => {
              const item = rowMenu.assignment;
              setRowMenu(null);
              openPreview(item, null);
            } }, '预览'),
            h('button', { className: 'lw-ctx-item', onClick: () => {
              const item = rowMenu.assignment;
              setRowMenu(null);
              setOpenId(item.id);
              setDetail(false);
            } }, '编辑'),
            h(
              'button',
              {
                className: 'lw-ctx-item',
                onClick: () => {
                  const item = rowMenu.assignment;
                  setRowMenu(null);
                  onExport(item, 'student', 'docx', null, '', false, true, '');
                }
              },
              '导出学生版'
            ),
            course?.studentEdition ? null : h(
              'button',
              {
                className: 'lw-ctx-item',
                onClick: () => {
                  const item = rowMenu.assignment;
                  setRowMenu(null);
                  onExport(item, 'teacher', 'docx', null, '', false, true, '');
                }
              },
              '导出教师版'
            ),
            onChaoxing ? h(
              'button',
              {
                className: 'lw-ctx-item',
                onClick: () => {
                  const item = rowMenu.assignment;
                  setRowMenu(null);
                  openChaoxingDialog(item);
                }
              },
              '导出到超星学习通'
            ) : null,
            onPrintPdf ? h(
              'button',
              {
                className: 'lw-ctx-item',
                onClick: () => {
                  const item = rowMenu.assignment;
                  setRowMenu(null);
                  onPrintPdf(item, 'student');
                }
              },
              '打印 / 另存 PDF'
            ) : null,
            h('div', { className: 'lw-ctx-sep' }),
            h(
              'button',
              {
                className: 'lw-ctx-item lw-ctx-danger',
                onClick: () => {
                  const item = rowMenu.assignment;
                  setRowMenu(null);
                  void mutate('assignment', { op: 'delete', assignmentId: item.id });
                }
              },
              '删除'
            )
          )
        ) : null,
        dialog ? h(PromptDialog, { dialog, onClose: () => setDialog(null) }) : null,
        batchOpen ? h(BatchImportDialog, {
          onImport: (imported) => {
            const base2 = draft && (openId === 'new' || current)
              ? draft
              : {
                  id: '', title: isExam ? '未命名试卷' : '未命名作业', note: '', knowledge: '', difficulty: '易',
                  durationMinutes: isExam ? 90 : '', totalScore: isExam ? 100 : '',
                  questions: [], kind: scope
                };
            setDraft({ ...base2, questions: [...base2.questions ?? [], ...imported] });
            setActiveIndex(Math.max(0, (base2.questions ?? []).length));
            setDetail(false);
            setOpenId('new');
            onNotice?.({ text: `已导入 ${imported.length} 道题，可继续编辑或保存` });
          },
          onClose: () => setBatchOpen(false)
        }) : null,
        formulaInsert ? h(MathDialog, {
          initial: formulaInsert.initial,
          initialDisplay: formulaInsert.display,
          onApply: (latex) => formulaInsert.insert(latex),
          onClose: () => setFormulaInsert(null)
        }) : null,
        preview ? h(HomeworkPreview, {
          course,
          call,
          resolveUrl: loadMedia,
          assignment: preview.assignment,
          record: preview.record,
          teacher: preview.teacher,
          onToggleTeacher: () => setPreview((current2) => ({ ...current2, teacher: !current2.teacher })),
          onClose: () => setPreview(null),
          onExport: (mode, format) => onExport(preview.assignment, mode, format, preview.record),
          onChaoxing: onChaoxing ? () => openChaoxingDialog(preview.assignment) : null,
          onPrintPdf: onPrintPdf ? () => onPrintPdf(preview.assignment, preview.teacher ? 'teacher' : 'student', preview.record) : null
        }) : null
      );
    }
    function ImportDialog({ busy, hint, call, courses, onClose, onImport, onBackup, onQuickBackup }) {
      const [tab, setTab] = useState('backup');
      const [backupStep, setBackupStep] = useState(1);
      const [restoreStep, setRestoreStep] = useState(1);
      const [dest, setDest] = useState('file');
      const [dirInfo, setDirInfo] = useState(null);
      const [file, setFile] = useState(null);
      const [mode, setMode] = useState('copy');
      const [scope, setScope] = useState('all');
      const [media, setMedia] = useState(true);
      const [backupPassword, setBackupPassword] = useState('');
      const [backupPassword2, setBackupPassword2] = useState('');
      const [restorePassword, setRestorePassword] = useState('');
      const [picked, setPicked] = useState([]);
      const [reading, setReading] = useState(false);
      const [localError, setLocalError] = useState(null);
      const [pwdAlert, setPwdAlert] = useState(null);
      const [dragOverFile, setDragOverFile] = useState(false);
      const backupPwdRef = useRef(null);
      const restorePwdRef = useRef(null);
      const list = Array.isArray(courses) ? courses : [];
      const loadDirBackups = useCallback(async () => {
        try {
          const info = await call('backupdir', { op: 'get' });
          if (info?.ok) setDirInfo(info.data);
        } catch {
          // Keep the dialog usable even when the folder is temporarily unavailable.
        }
      }, [call]);
      useEffect(() => {
        if (!busy) void loadDirBackups();
      }, [busy, loadDirBackups, tab]);
      useEffect(() => {
        const target = tab === 'backup'
          ? (backupStep === 2 ? backupPwdRef.current : null)
          : (restoreStep === 3 ? restorePwdRef.current : null);
        if (!target) return;
        target.focus();
        const timer = window.setTimeout(() => target.focus(), 60);
        return () => window.clearTimeout(timer);
      }, [tab, backupStep, restoreStep]);
      const focusRestorePassword = () => {
        const focus2 = () => {
          const input = restorePwdRef.current;
          if (!input) return;
          input.focus();
          if (input.value && typeof input.select === 'function') input.select();
          input.scrollIntoView?.({ block: 'center', behavior: 'smooth' });
          input.animate?.(
            [
              { boxShadow: '0 0 0 0 rgba(220,38,38,.42)' },
              { boxShadow: '0 0 0 9px rgba(220,38,38,0)' }
            ],
            { duration: 650, easing: 'ease-out' }
          );
        };
        focus2();
        window.setTimeout(focus2, 60);
      };
      const toggle = (id) => {
        setLocalError(null);
        setPicked((current) => current.includes(id) ? current.filter((item) => item !== id) : [...current, id]);
      };
      const acceptRestoreFile = (chosen) => {
        if (!chosen) return;
        if (chosen.size > 100 * 1024 * 1024) {
          setLocalError(`这个文件有 ${(chosen.size / 1024 / 1024).toFixed(0)}MB，超过 100MB 上限。`);
          return;
        }
        setLocalError(null);
        setPwdAlert(null);
        setFile(chosen);
        setRestoreStep(2);
      };
      const pickFile2 = () => {
        const input = document.createElement('input');
        input.type = 'file';
        input.accept = '.dshbak';
        input.onchange = () => acceptRestoreFile(input.files && input.files[0]);
        input.click();
      };
      const submit = async () => {
        if (!file) return;
        setReading(true);
        setLocalError(null);
        setPwdAlert(null);
        try {
          let outcome;
          if (file.path) {
            outcome = await onImport({ archivePath: file.path, mode, password: restorePassword });
          } else {
            let base64;
            try {
              base64 = await fileToBase64(file);
            } catch (failure) {
              setLocalError(`读取文件失败：${failure?.message ?? failure}`);
              return;
            }
            outcome = await onImport({ fileName: file.name, archiveBase64: base64, mode, password: restorePassword });
          }
          if (outcome && outcome.ok === false) {
            if (outcome.code === 'password-required' || outcome.code === 'password-wrong') {
              setPwdAlert({
                code: outcome.code,
                message: outcome.message || (outcome.code === 'password-wrong' ? '密码不正确，请重新输入导出时设置的密码' : '备份包已加密，请输入导出时设置的密码')
              });
              focusRestorePassword();
            } else {
              setLocalError(outcome.message ?? '导入失败');
            }
          }
        } catch (failure) {
          setLocalError(`导入失败：${failure?.message ?? failure}`);
        } finally {
          setReading(false);
        }
      };
      const pwdStrength = passwordStrength(backupPassword);
      const pwdMismatch = Boolean(backupPassword2) && backupPassword !== backupPassword2;
      const canBackup = (scope === 'all' || picked.length > 0) && Boolean(backupPassword.trim())
        && backupPassword === backupPassword2;
      const startBackup = async () => {
        setLocalError(null);
        setPwdAlert(null);
        try {
          const outcome = await onBackup({
            includeMedia: media,
            courseIds: scope === 'part' ? picked : void 0,
            password: backupPassword
          });
          if (outcome && outcome.ok === false) setLocalError(outcome.message ?? '打包失败');
        } catch (failure) {
          setLocalError(`打包失败：${failure?.message ?? failure}`);
        }
      };
      const startQuickBackup = async () => {
        setLocalError(null);
        setPwdAlert(null);
        try {
          const outcome = await onQuickBackup({
            includeMedia: media,
            courseIds: scope === 'part' ? picked : void 0,
            password: backupPassword
          });
          if (outcome && outcome.ok === false) setLocalError(outcome.message ?? '备份失败');
        } catch (failure) {
          setLocalError(`备份失败：${failure?.message ?? failure}`);
        }
      };
      const backupStepReady = (next) => {
        if (next > 1 && scope === 'part' && picked.length === 0) {
          setLocalError('请至少勾选一门要备份的课程');
          setBackupStep(1);
          return false;
        }
        if (next > 2) {
          if (!backupPassword.trim()) {
            setLocalError('请设置加密密码（必填）');
            setBackupStep(2);
            return false;
          }
          if (backupPassword !== backupPassword2) {
            setLocalError('两次输入的密码不一致，请重新确认');
            setBackupStep(2);
            return false;
          }
        }
        return true;
      };
      const goBackupStep = (next) => {
        setLocalError(null);
        setPwdAlert(null);
        if (!backupStepReady(next)) return;
        setBackupStep(next);
      };
      const goRestoreStep = (next) => {
        setLocalError(null);
        if (next > 1 && !file) {
          setLocalError('请先选择要导入的加密备份包（.dshbak）');
          setRestoreStep(1);
          return;
        }
        setRestoreStep(next);
      };
      const choice = (active, label, onClick, sub2) => h(
        'button',
        {
          className: `lw-choice ${active ? 'lw-choice-on' : ''}`,
          onClick,
          type: 'button'
        },
        h('span', { className: 'lw-choice-dot' }, active ? '●' : '○'),
        h(
          'span',
          { style: { flex: 1, minWidth: 0, textAlign: 'left' } },
          h('span', { className: 'lw-choice-title' }, label),
          sub2 ? h('span', { className: 'lw-choice-sub' }, sub2) : null
        )
      );
      const secHead = (no, title, hint) => h(
        'div',
        { className: 'lw-bk-sec-head' },
        h('span', { className: 'lw-bk-sec-no' }, String(no)),
        h('span', { className: 'lw-bk-sec-title' }, title),
        hint ? h('span', { className: 'lw-bk-sec-hint' }, hint) : null
      );
      const stepper = (items, current, onJump) => h(
        'div',
        { className: 'lw-bk-stepper', role: 'tablist', 'aria-label': '操作步骤' },
        items.map((item, index) => {
          const no = index + 1;
          const state2 = no === current ? ' lw-bk-step-tab-on' : no < current ? ' lw-bk-step-tab-done' : '';
          return h(
            'button',
            {
              key: no,
              type: 'button',
              role: 'tab',
              'aria-selected': no === current ? 'true' : 'false',
              className: `lw-bk-step-tab${state2}`,
              disabled: busy,
              onClick: () => onJump(no)
            },
            h('span', { className: 'lw-bk-step-tab-no' }, no < current ? '✓' : String(no)),
            h(
              'span',
              { className: 'lw-bk-step-tab-main' },
              h('span', { className: 'lw-bk-step-tab-title' }, item.title),
              h('span', { className: 'lw-bk-step-tab-sub' }, item.sub)
            )
          );
        })
      );
      const contentCheck = (active, label, sub2, onClick, tag, locked, wide) => {
        const inner = [
          h('span', { key: 'box', className: 'lw-bk-check-box' }, '✓'),
          h(
            'span',
            { key: 'main' },
            h('span', { className: 'lw-bk-check-title' }, label, tag ? h('span', { className: 'lw-bk-check-tag' }, tag) : null),
            h('span', { className: 'lw-bk-check-sub' }, sub2)
          )
        ];
        const className = `lw-bk-check ${active ? 'lw-bk-check-on' : ''} ${locked ? 'lw-bk-check-locked' : ''} ${wide ? 'lw-bk-check-wide' : ''}`;
        if (locked) return h('div', { className }, inner);
        return h('button', {
          type: 'button',
          className,
          'aria-pressed': active ? 'true' : 'false',
          onClick
        }, inner);
      };
      const step = tab === 'backup' ? backupStep : restoreStep;
      const stepItems = tab === 'backup'
        ? [{ title: '选择备份内容', sub: '范围与要带的内容' }, { title: '设置加密密码', sub: '必填 · 二次确认' }, { title: '保存备份', sub: '另存为文件或存入目录' }]
        : [{ title: '选择备份包', sub: '.dshbak 加密备份包' }, { title: '选择导入方式', sub: '新建 / 覆盖 / 附件' }, { title: '输入密码并导入', sub: '解密并恢复课程' }];
      const stepJump = tab === 'backup' ? goBackupStep : goRestoreStep;
      const footSummary = tab === 'backup'
        ? backupStep === 1
          ? scope === 'part'
            ? picked.length > 0 ? `已选 ${picked.length} / ${list.length} 门课程 · ${media ? '含资料文件' : '不含资料文件'}` : '请至少勾选一门课程'
            : `整机备份 · 全部 ${list.length} 门课程 · ${media ? '含资料文件' : '不含资料文件'}`
          : backupStep === 2
            ? '密码必填，恢复时需要输入同一密码'
            : dest === 'dir' ? '加密打包后直接写入备份目录' : '加密打包后另存为 .dshbak 文件'
        : restoreStep === 1
          ? file ? `已选择：${file.name}` : '请先选择备份包文件'
          : restoreStep === 2
            ? mode === 'copy' ? '导入后将新建课程，不覆盖现有课程' : mode === 'replace' ? '同名课程会被覆盖，导入前自动存快照' : '只合并资料库附件，不改动课程结构'
            : '输入导出时设置的密码后开始导入';
      const goPrev = () => {
        setLocalError(null);
        setPwdAlert(null);
        if (tab === 'backup') setBackupStep((current) => Math.max(1, current - 1));
        else setRestoreStep((current) => Math.max(1, current - 1));
      };
      const goNext = () => {
        if (tab === 'backup') goBackupStep(Math.min(3, backupStep + 1));
        else goRestoreStep(Math.min(3, restoreStep + 1));
      };
      const backupPanel = backupStep === 1 ? h(
        'div',
        { className: 'lw-bk-pane' },
        h(
          'section',
          { className: 'lw-bk-section' },
          secHead(1, '选择备份范围与内容', '勾选要打包的课程与内容，未选的不进入备份'),
          h(
            'div',
            { className: 'lw-bk-choices-row' },
            choice(
              scope === 'all',
              '全部工作台',
              () => {
                setScope('all');
                setLocalError(null);
              },
              `当前 ${list.length} 门课程，连同模板库、共享课程包一起打包`
            ),
            choice(
              scope === 'part',
              '仅选定的课程',
              () => {
                setScope('part');
                setLocalError(null);
              },
              '只打包勾选的课程及其资料，适合迁移或发给同事'
            )
          ),
          scope === 'part' ? h(
            React.Fragment,
            null,
            h(
              'div',
              { className: 'lw-bk-pickhead' },
              h('span', { className: 'lw-bk-sublabel' }, `选择课程（已选 ${picked.length} / ${list.length}）`),
              h(
                'span',
                { className: 'lw-bk-pick-actions' },
                h('button', {
                  type: 'button',
                  className: 'lw-bk-linkbtn',
                  disabled: list.length === 0 || picked.length === list.length,
                  onClick: () => {
                    setLocalError(null);
                    setPicked(list.map((entry) => entry.id));
                  }
                }, '全选'),
                h('button', {
                  type: 'button',
                  className: 'lw-bk-linkbtn',
                  disabled: picked.length === 0,
                  onClick: () => {
                    setLocalError(null);
                    setPicked([]);
                  }
                }, '清空')
              )
            ),
            h(
              'div',
              { className: 'lw-picklist' },
              list.length === 0 ? h('div', { className: 'lw-count' }, '还没有课程。') : list.map(
                (entry) => h(
                  'button',
                  {
                    key: entry.id,
                    type: 'button',
                    className: `lw-pickrow ${picked.includes(entry.id) ? 'lw-pickrow-on' : ''}`,
                    onClick: () => toggle(entry.id)
                  },
                  h('span', { className: 'lw-picker-check' }, picked.includes(entry.id) ? '☑' : '☐'),
                  h('span', { className: 'lw-resname' }, entry.name || entry.id),
                  h('span', { className: 'lw-grow' }),
                  h('span', { className: 'lw-count' }, `${entry.units ?? 0} 章 · ${entry.lessons ?? 0} 节`)
                )
              )
            )
          ) : null,
          h('div', { className: 'lw-bk-sublabel', style: { marginTop: 8 } }, '备份内容'),
          h(
            'div',
            { className: 'lw-bk-checks' },
            contentCheck(true, '课程与教学数据', '课程结构、活教材、作业与试卷、成绩、班级进度', null, '必需', true),
            contentCheck(media, '资料库文件', '课件、讲义、图片、音视频与题目附件（体积较大）', () => {
              setLocalError(null);
              setMedia((current) => !current);
            }),
            scope === 'all'
              ? contentCheck(true, '模板库与共享课程包', '本校模板、同事分享的参考课程包及随包附件', null, '随整机打包', true, true)
              : null
          )
        )
      ) : backupStep === 2 ? h(
        'div',
        { className: 'lw-bk-pane' },
        h(
          'section',
          { className: 'lw-bk-section' },
          secHead(2, '设置加密密码', '必填 · 恢复时必须输入同一密码'),
          h(
            'div',
            { className: 'lw-bk-pwd' },
            h(
              'div',
              { className: 'lw-bk-pwd-row' },
              h('input', {
                ref: backupPwdRef,
                type: 'password',
                className: 'lw-input lw-input-lit',
                placeholder: '设置加密密码（必填）',
                value: backupPassword,
                autoFocus: true,
                onChange: (event) => {
                  setBackupPassword(event.target.value);
                  setLocalError(null);
                }
              }),
              h('input', {
                type: 'password',
                className: `lw-input ${pwdMismatch ? 'lw-input-pwd-alert' : ''}`,
                placeholder: '再次输入确认密码',
                value: backupPassword2,
                onChange: (event) => {
                  setBackupPassword2(event.target.value);
                  setLocalError(null);
                }
              })
            ),
            backupPassword ? h(
              'div',
              { className: 'lw-bk-pwd-meta' },
              h('div', { className: 'lw-pwd-meter' }, [0, 1, 2].map((i) => h('span', { key: i, className: i < pwdStrength.score ? (pwdStrength.score < 2 ? 'lw-pwd-meter-weak' : 'lw-pwd-meter-on') : '' }))),
              h('div', { className: 'lw-count', style: { marginTop: 5 } }, `密码强度：${pwdStrength.label} · ${pwdStrength.hint}`),
              pwdMismatch ? h('div', { className: 'lw-count', style: { marginTop: 4, color: '#b91c1c' } }, '两次输入的密码不一致') : null
            ) : null
          ),
          h('div', { className: 'lw-note lw-bk-note' }, '备份包会用这个密码做 AES-256-GCM 加密；密码不保存、忘记无法找回，请妥善保管。')
        )
      ) : h(
        'div',
        { className: 'lw-bk-pane' },
        h(
          'section',
          { className: 'lw-bk-section' },
          secHead(3, '保存到哪里', '可另存为文件，或直接写入备份目录'),
          h(
            'div',
            { className: 'lw-bk-choices-row' },
            choice(
              dest === 'file',
              '另存为文件',
              () => {
                setDest('file');
                setLocalError(null);
              },
              '打包后选择保存位置，适合发给同事或拷到 U 盘'
            ),
            choice(
              dest === 'dir',
              '存入备份目录',
              () => {
                setDest('dir');
                setLocalError(null);
              },
              '直接写入本地备份目录，可设为云盘同步文件夹'
            )
          ),
          dest === 'dir' ? h(
            React.Fragment,
            null,
            h(
              'div',
              { className: 'lw-bk-dirrow', style: { marginTop: 8 } },
              h(
                'div',
                { className: 'lw-bk-dir' },
                h('span', { className: 'lw-bk-dir-label' }, '备份目录'),
                h('span', { className: 'lw-bk-dir-path', title: dirInfo?.dir ?? '' }, dirInfo?.dir ?? '读取中…')
              ),
              h('button', {
                className: 'lw-btn lw-btn-ghost',
                disabled: busy,
                onClick: () => void call('backupdir', { op: 'open' })
              }, '打开目录')
            ),
            h('div', { className: 'lw-note lw-bk-note' }, '写入备份目录后，设为云盘同步文件夹即可自动上云；保留份数与目录可在「设置 → 备份设置」修改。')
          ) : h('div', { className: 'lw-note lw-bk-note' }, '加密打包后另存为 .dshbak 文件，可用来迁移到新电脑或发给同事。')
        )
      );
      const restorePanel = restoreStep === 1 ? h(
        'div',
        { className: 'lw-bk-pane' },
        h(
          'section',
          { className: 'lw-bk-section' },
          secHead(1, '选择加密备份包', '点击选择，或把 .dshbak 直接拖到这里'),
          h(
            'button',
            {
              className: `lw-filepick ${file ? 'lw-filepick-has' : ''} ${dragOverFile ? 'lw-filepick-drop' : ''}`,
              onClick: pickFile2,
              title: file ? file.name : '点击选择，或直接把加密备份包拖到这里',
              onDragEnter: (event) => {
                event.preventDefault();
                event.stopPropagation();
                setDragOverFile(true);
              },
              onDragOver: (event) => {
                event.preventDefault();
                event.stopPropagation();
                event.dataTransfer.dropEffect = 'copy';
                if (!dragOverFile) setDragOverFile(true);
              },
              onDragLeave: (event) => {
                event.preventDefault();
                event.stopPropagation();
                if (!event.currentTarget.contains(event.relatedTarget)) setDragOverFile(false);
              },
              onDrop: (event) => {
                event.preventDefault();
                event.stopPropagation();
                setDragOverFile(false);
                const dropped = event.dataTransfer && event.dataTransfer.files && event.dataTransfer.files[0];
                if (dropped) acceptRestoreFile(dropped);
              }
            },
            h('span', { className: 'lw-filepick-icon' }, h(LibIcon, { name: file ? 'file' : 'folder', size: 22 })),
            h(
              'span',
              { className: 'lw-filepick-main' },
              h('span', { className: 'lw-filepick-title' }, dragOverFile ? '松开即可使用此备份包' : file ? file.name : '选择加密备份包（.dshbak）'),
              h(
                'span',
                { className: 'lw-filepick-sub' },
                dragOverFile ? '支持 .dshbak 加密备份包，最大 100MB' : file ? `${(file.size / 1024).toFixed(0)} KB · 点击或拖入可重新选择` : '点击选择，或直接把 .dshbak 加密备份包拖到这里'
              )
            )
          ),
          h('div', { className: 'lw-note lw-bk-note' }, '选好文件会自动进入下一步：「选择导入方式」。')
        )
      ) : restoreStep === 2 ? h(
        'div',
        { className: 'lw-bk-pane' },
        h(
          'section',
          { className: 'lw-bk-section' },
          secHead(2, '选择导入方式', '不确定时保持「新建课程」即可'),
          h(
            'div',
            { className: 'lw-bk-choices-col' },
            choice(mode === 'copy', '新建课程', () => setMode('copy'), '冲突时自动改名，不覆盖现有'),
            choice(mode === 'replace', '覆盖同名课程', () => setMode('replace'), '按课程名覆盖，导入前存快照'),
            choice(mode === 'assets', '只合并资料库附件', () => setMode('assets'), '只合并附件，不动课程结构')
          ),
          h('div', { className: 'lw-note lw-bk-note' }, '覆盖同名课程会先自动保存一份快照，误覆盖可以在版本历史里找回。')
        )
      ) : h(
        'div',
        { className: 'lw-bk-pane' },
        h(
          'section',
          { className: 'lw-bk-section' },
          secHead(3, '输入解密密码', pwdAlert ? '密码不正确，请重新输入导出时设置的密码' : '输入导出时设置的密码，必填'),
          h(
            'div',
            { className: `lw-bk-pwd ${pwdAlert ? 'lw-bk-pwd-alert' : ''}` },
            h('input', {
              ref: restorePwdRef,
              type: 'password',
              className: `lw-input ${pwdAlert ? 'lw-input-pwd-alert' : 'lw-input-lit'}`,
              placeholder: '请输入导出时设置的密码',
              value: restorePassword,
              autoFocus: true,
              'aria-invalid': pwdAlert ? 'true' : void 0,
              onChange: (event) => {
                setRestorePassword(event.target.value);
                if (localError) setLocalError(null);
              },
              onKeyDown: (event) => {
                if (event.key === 'Enter' && file && !reading) void submit();
              }
            }),
            pwdAlert ? h(
              'div',
              { className: 'lw-pwd-alert', role: 'alert' },
              h('span', { className: 'lw-pwd-alert-dot' }, '!'),
              h('span', null, pwdAlert.message)
            ) : null
          ),
          h('div', { className: 'lw-note lw-bk-note' }, '密码与导出备份时设置的一致；旧的不加密 zip 备份可以直接导入。')
        )
      );
      const footWarn = Boolean(localError) && tab === 'backup' && backupStep === 1 && scope === 'part' && picked.length === 0;
      const bodyAlert = localError && !footWarn ? localError : null;
      return h(
        'div',
        { className: 'lw-mask' },
        h(
          'div',
          { className: 'lw-modal lw-modal-backup lw-bk-modal', onClick: (event) => event.stopPropagation() },
          h(
            'div',
            { className: 'lw-modal-head lw-bk-head' },
            h('div', { className: 'lw-bk-head-mark' }, h(LibIcon, { name: tab === 'backup' ? 'backup' : 'folder', size: 20 })),
            h(
              'div',
              { style: { flex: 1, minWidth: 0 } },
              h('h3', null, '备份 / 恢复'),
              h(
                'div',
                { className: 'lw-modal-sub' },
                tab === 'backup'
                  ? '把工作台加密打包成 .dshbak，可另存为文件或直接存入备份目录；恢复时需输入同一密码。'
                  : '选择或拖入加密备份包（.dshbak），输入导出时设置的密码后导入课程。'
              )
            ),
            h('button', { className: 'lw-modal-close', title: '关闭', onClick: onClose }, '×')
          ),
          h(
            'div',
            { className: 'lw-modal-body lw-bk-body' },
            bodyAlert ? h('div', { className: 'lw-modal-alert' }, bodyAlert) : null,
            h(
              'div',
              { className: 'lw-bk-switch' },
              h(
                'button',
                {
                  type: 'button',
                  className: `lw-bk-switch-item ${tab === 'backup' ? 'lw-bk-switch-on' : ''}`,
                  onClick: () => {
                    setTab('backup');
                    setLocalError(null);
                    setPwdAlert(null);
                  }
                },
                h(LibIcon, { name: 'backup', size: 20 }),
                h(
                  'span',
                  { className: 'lw-bk-switch-text' },
                  h('span', { className: 'lw-bk-switch-title' }, '打包备份'),
                  h('span', { className: 'lw-bk-switch-sub' }, '把工作台加密打包并导出')
                )
              ),
              h(
                'button',
                {
                  type: 'button',
                  className: `lw-bk-switch-item ${tab === 'restore' ? 'lw-bk-switch-on' : ''}`,
                  onClick: () => {
                    setTab('restore');
                    setLocalError(null);
                    setPwdAlert(null);
                  }
                },
                h(LibIcon, { name: 'folder', size: 20 }),
                h(
                  'span',
                  { className: 'lw-bk-switch-text' },
                  h('span', { className: 'lw-bk-switch-title' }, '恢复课程'),
                  h('span', { className: 'lw-bk-switch-sub' }, '从加密备份包导入课程')
                )
              )
            ),
            stepper(stepItems, step, stepJump),
            tab === 'backup' ? backupPanel : restorePanel
          ),
          h(
            'div',
            { className: 'lw-modal-foot' },
            h('span', { className: `lw-count lw-bk-foot-sum${footWarn ? ' lw-bk-foot-sum-err' : ''}`, title: footSummary }, footSummary),
            busy ? h(
              'div',
              { className: 'lw-pack-progress' },
              h('div', { className: 'lw-pack-progress-text' }, hint || '正在处理…'),
              h('div', { className: 'lw-progress-track' }, h('div', { className: 'lw-progress-bar' }))
            ) : null,
            step > 1 ? h('button', { className: 'lw-btn lw-btn-ghost lw-btn-lg', disabled: busy, onClick: goPrev }, '上一步') : null,
            h('button', { className: 'lw-btn lw-btn-ghost lw-btn-lg', onClick: onClose }, '取消'),
            step < 3 ? h(
              'button',
              { className: 'lw-btn lw-btn-solid lw-btn-lg', disabled: busy, onClick: goNext },
              '下一步'
            ) : tab === 'restore' ? h(
              'button',
              { className: 'lw-btn lw-btn-solid lw-btn-lg', disabled: !file || reading, onClick: () => void submit() },
              reading ? '导入中…' : '开始导入'
            ) : h(
              'button',
              {
                className: 'lw-btn lw-btn-solid lw-btn-lg',
                disabled: busy || !canBackup,
                onClick: () => void (dest === 'dir' ? startQuickBackup() : startBackup())
              },
              busy ? (dest === 'dir' ? '备份中…' : '打包中…') : (dest === 'dir' ? '加密备份到目录' : '开始打包')
            )
          )
        )
      );
    }
    function HomeworkPreview({ course, assignment, record, teacher: allowTeacher, onToggleTeacher, onClose, onExport, onChaoxing, onPrintPdf, call, resolveUrl }) {
      const teacher = Boolean(allowTeacher) && !course?.studentEdition;
      const total = (assignment.questions ?? []).reduce((sum, question2) => sum + scoreOf(question2), 0);
      const due = record ? dueDateOf(record, course) : '';
      const examNote = record?.date ? `${record.date} ${record.time || ''}${record.minutes || assignment.durationMinutes ? ` · ${record.minutes || assignment.durationMinutes} 分钟` : ''}${record.room ? ` · ${record.room}` : ''}`.trim() : '';
      const isExamPaper = assignment.kind === 'exam' || Boolean(record?.date);
      const paperLabel = isExamPaper ? '试卷' : '作业';
      const sectionLabels = { choice: '选择题', judge: '判断题', blank: '填空题', short: '简答题', group: '综合题' };
      const sections = [];
      for (const item of assignment.questions ?? []) {
        const kind = item.kind ?? 'short';
        let section = sections.find((entry) => entry.kind === kind);
        if (!section) {
          section = { kind, label: sectionLabels[kind] ?? '其他题目', items: [] };
          sections.push(section);
        }
        section.items.push(item);
      }
      const sectionNumber = (index) => ['一', '二', '三', '四', '五', '六', '七', '八', '九', '十'][index] ?? String(index + 1);
      const mathHtml = (text2) => ({ dangerouslySetInnerHTML: { __html: renderMathHtml(text2) } });
      const question = (item, number) => {
        const stem = item.stem || '（未填写题干）';
        const richStem = Boolean(item.stemHtml) || /```|\n/.test(stem);
        const head = richStem
          ? h(
              'div',
              { className: 'lw-paper-short-head' },
              h('span', { className: 'lw-pv-num' }, number),
              h('span', { className: 'lw-pv-score' }, scoreOf(item) ? `${scoreOf(item)} 分` : '')
            )
          : h(
              'div',
              { className: 'lw-pv-q' },
              h('span', { className: 'lw-pv-num' }, number),
              h('div', mathHtml(stem)),
              h('span', { className: 'lw-pv-score' }, scoreOf(item) ? `${scoreOf(item)} 分` : '')
            );
        const blocks = [head];
        if (item.stemHtml) blocks.push(h(RichStemView, { html: item.stemHtml, resolveUrl }));
        else if (richStem) blocks.push(renderStemBlocks(stem, mathHtml));
        blocks.push(h(MediaDisplay, { question: item, slot: 'stem', call, resolveUrl }));
        if (item.kind === 'choice') {
          blocks.push(
            h(
              'div',
              { className: 'lw-pv-opts' },
              (item.options ?? []).map(
                (option, index) => h('div', { key: index, ...mathHtml(`${'ABCDEFGH'[index] ?? index + 1}. ${option || '—'}`) })
              )
            )
          );
          (item.options ?? []).forEach((_, index) => blocks.push(h(MediaDisplay, { question: item, slot: `option:${index}`, call, resolveUrl })));
        }
        if (item.kind === 'judge') blocks.push(h('div', { className: 'lw-pv-opts' }, '（　）正确　　（　）错误'));
        if (item.kind === 'blank') blocks.push(h('div', { className: 'lw-pv-opts' }, '答：____________________'));
        if (item.kind === 'short') blocks.push(h('div', { className: 'lw-pv-blank' }));
        if (teacher) {
          const answers = [];
          if (item.kind === 'choice') answers.push(`答案：${item.answer || '—'}`);
          if (item.kind === 'judge') answers.push(`答案：${item.answer === 'true' ? '正确' : '错误'}`);
          if (item.kind === 'blank') answers.push(`答案：${blankAnswers(item).join('；') || '—'}`);
          if (item.kind === 'short' && item.answer) answers.push(`参考答案：${item.answer}`);
          if ((item.points ?? []).length > 0) answers.push(`评分点：${item.points.join('；')}`);
          if (answers.length > 0) {
            blocks.push(h('div', { className: 'lw-pv-answer', ...mathHtml(answers.join('　')) }));
            blocks.push(h(MediaDisplay, { question: item, slot: 'answer', call, resolveUrl }));
          }
          if (item.explain) {
            blocks.push(h('div', { className: 'lw-pv-explain', ...mathHtml(`解析：${item.explain}`) }));
            blocks.push(h(MediaDisplay, { question: item, slot: 'explain', call, resolveUrl }));
          }
        }
        if (item.kind === 'group') {
          (item.children ?? []).forEach((child, index) => {
            blocks.push(question(child, `${number}.${index + 1}`));
          });
        }
        return h('div', { key: item.id ?? number, className: 'lw-paper-q' }, blocks);
      };
      return h(
        'div',
        { className: 'lw-mask lw-preview-mask', onClick: onClose },
        h(
          'div',
          { className: 'lw-modal lw-modal-preview', onClick: (event) => event.stopPropagation() },
          h(
            'div',
            { className: 'lw-modal-head' },
            h(
              'div',
              { style: { flex: 1, minWidth: 0 } },
              h('h3', null, assignment.title || `未命名${paperLabel}`),
              h(
                'div',
                { className: 'lw-modal-sub' },
                [
                  course.fields?.name,
                  examNote ? `考试 ${examNote}` : due ? `截止 ${due}` : null,
                  record?.className ? `班级 ${record.className}` : null,
                  `${total} 分`,
                  teacher ? '教师版' : '学生版'
                ].filter(Boolean).join(' · ')
              )
            ),
            h('button', { className: 'lw-modal-close', title: '关闭', onClick: onClose }, '×')
          ),
          h(
            'div',
            { className: 'lw-modal-body' },
            course?.studentEdition ? null : h(
              'div',
              { className: 'lw-qrow', style: { marginBottom: 12 } },
              h(
                'button',
                { className: 'lw-seg-item ' + (teacher ? '' : 'lw-seg-on'), onClick: () => teacher && onToggleTeacher() },
                '学生版'
              ),
              h(
                'button',
                { className: 'lw-seg-item ' + (teacher ? 'lw-seg-on' : ''), onClick: () => teacher ? null : onToggleTeacher() },
                '教师版'
              )
            ),
            h(
              'div',
              { className: 'lw-pv-paper' + (isExamPaper ? ' lw-pv-exam' : '') },
              isExamPaper ? h('div', { className: 'lw-pv-seal' }) : null,
              h(
                'div',
                { className: 'lw-pv-paper-head' },
                h('div', { className: 'lw-pv-paper-title' }, assignment.title || `未命名${paperLabel}`),
                h(
                  'div',
                  { className: 'lw-pv-paper-sub' },
                  [
                    course.fields?.name,
                    examNote ? `考试时间：${examNote}` : due ? `截止：${due}` : null,
                    `满分：${total} 分`,
                    teacher ? '教师版（含答案）' : null
                  ].filter(Boolean).join('　·　')
                )
              ),
              h(
                'div',
                { className: 'lw-pv-paper-info' },
                h('span', null, record?.className ? `班级：${record.className}` : '班级：____________'),
                h('span', null, '姓名：____________'),
                h('span', null, '学号：____________'),
                h('span', null, '得分：____________')
              ),
              sections.length === 0 ? h('div', { className: 'lw-empty-block' }, `这份${paperLabel}还没有题目。`) : sections.map(
                (section, sectionIndex) => h(
                  'div',
                  { key: section.kind },
                  h('div', { className: 'lw-pv-section' }, `${sectionNumber(sectionIndex)}、${section.label}（共 ${section.items.length} 题）`),
                  section.items.map((item, index) => question(item, `${index + 1}.`))
                )
              ),
              h('div', { className: 'lw-pv-foot' }, `共 ${(assignment.questions ?? []).length} 题 · 满分 ${total} 分`)
            )
          ),
          h(
            'div',
            { className: 'lw-modal-foot' },
            h('div', { className: 'lw-grow' }),
            h('button', { className: 'lw-btn lw-btn-ghost lw-btn-lg', onClick: onClose }, '关闭'),
            onChaoxing ? h(
              'button',
              { className: 'lw-btn lw-btn-ghost lw-btn-lg', title: '按超星「智能导入」格式导出，可直接上传', onClick: onChaoxing },
              '超星导入'
            ) : null,
            onPrintPdf ? h(
              'button',
              { className: 'lw-btn lw-btn-ghost lw-btn-lg', title: '打开打印预览，在系统打印窗口选「另存为 PDF」', onClick: onPrintPdf },
              '导出 PDF'
            ) : null,
            h(
              'button',
              { className: 'lw-btn lw-btn-lg', onClick: () => onExport('student', 'docx') },
              '导出学生版'
            ),
            course?.studentEdition ? null : h(
              'button',
              { className: 'lw-btn lw-btn-solid lw-btn-lg', onClick: () => onExport('teacher', 'docx') },
              '导出教师版'
            )
          )
        )
      );
    }
    function PaperDetail({ course, assignment, record, onBack, onEdit, onExport, onPrintPdf, call, resolveUrl }) {
      const [showAnswer, setShowAnswer] = useState(false);
      const [activeKey, setActiveKey] = useState('');
      const qRefs = useRef({});
      const questions = assignment.questions ?? [];
      const total = questions.reduce((sum, item) => sum + scoreOf(item), 0);
      const declaredTotal = Number(assignment.totalScore) || 0;
      const minutes = Number(assignment.durationMinutes) || Number(record?.minutes) || 0;
      const examNote = record?.date ? `${record.date} ${record.time || ''}${record.minutes || assignment.durationMinutes ? ` · ${record.minutes || assignment.durationMinutes} 分钟` : ''}${record.room ? ` · ${record.room}` : ''}`.trim() : '';
      const sectionLabels = { choice: '选择题', judge: '判断题', blank: '填空题', short: '简答题', group: '综合题' };
      const sections = [];
      questions.forEach((item, index) => {
        const kind = item.kind ?? 'short';
        let section = sections.find((entry) => entry.kind === kind);
        if (!section) {
          section = { kind, label: sectionLabels[kind] ?? '其他题目', items: [] };
          sections.push(section);
        }
        section.items.push({ item, key: `q-${index}`, number: String(index + 1) });
      });
      const sectionNumber = (index) => ['一', '二', '三', '四', '五', '六', '七', '八', '九', '十'][index] ?? String(index + 1);
      const mathHtml = (text2) => ({ dangerouslySetInnerHTML: { __html: renderMathHtml(text2) } });
      /** Split a stem into prose and fenced code blocks, preserving line breaks. */
      const parseStemBlocks = (text2) => {
        const src = String(text2 ?? '');
        const blocks = [];
        const fence = /```([^\n`]*)\n?([\s\S]*?)```/g;
        let last = 0;
        for (const match of src.matchAll(fence)) {
          const prose = src.slice(last, match.index).trimEnd();
          if (prose.trim()) blocks.push({ type: 'text', value: prose });
          const code = match[2].replace(/\n$/, '');
          if (code.trim()) blocks.push({ type: 'code', lang: (match[1] || '').trim(), value: code });
          last = match.index + match[0].length;
        }
        const tail = src.slice(last).trimEnd();
        if (tail.trim()) blocks.push({ type: 'text', value: tail });
        return blocks.length ? blocks : [{ type: 'text', value: src }];
      };
      const plainStem = (text2) => {
        const raw = String(text2 ?? '').replace(/```[^\n]*/g, ' ');
        const commentEnd = raw.indexOf('*/');
        const head = commentEnd >= 0 && commentEnd < 600 ? raw.slice(0, commentEnd) : raw;
        return head.split('\n')
          .map((line) => line.trim().replace(/^\/\*+/, ''))
          .filter((line) => line && !/^[-_*=\s]+$/.test(line))
          .slice(0, commentEnd >= 0 && commentEnd < 600 ? 2 : 1)
          .join(' ')
          .replace(/[-_*=]{6,}/g, ' ')
          .replace(/\s+/g, ' ')
          .trim();
      };
      const renderStem = (text2) => h(
        'div',
        { className: 'lw-paper-stem' },
        parseStemBlocks(text2).map((block, index) => block.type === 'code'
          ? h(
              'div',
              { key: index, className: 'lw-paper-code-wrap' },
              block.lang ? h('div', { className: 'lw-paper-code-lang' }, block.lang) : null,
              h('pre', { className: 'lw-paper-code' }, h('code', { dangerouslySetInnerHTML: { __html: escapeHtml(block.value) } }))
            )
          : String(block.value).split('\n').map((line, li) => h(
              'div',
              { key: `${index}-${li}`, className: 'lw-paper-stem-line', ...mathHtml(line || ' ') }
            )))
      );
      const jumpTo = (key) => {
        setActiveKey(key);
        qRefs.current[key]?.scrollIntoView?.({ behavior: 'smooth', block: 'start' });
      };
      const renderQuestion = (item, number, key, topLevel) => {
        const stem = item.stem || '（未填写题干）';
        const richStem = Boolean(item.stemHtml) || item.kind === 'short' || /```|\n/.test(stem);
        const head = richStem
          ? h(
              'div',
              { className: 'lw-paper-short-head' },
              h('span', { className: 'lw-pv-num' }, number),
              h('span', { className: 'lw-pv-score' }, scoreOf(item) ? `${scoreOf(item)} 分` : '')
            )
          : h(
              'div',
              { className: 'lw-pv-q' },
              h('span', { className: 'lw-pv-num' }, number),
              h('span', mathHtml(stem)),
              h('span', { className: 'lw-pv-score' }, scoreOf(item) ? `${scoreOf(item)} 分` : '')
            );
        const stemBody = item.stemHtml
          ? h(RichStemView, { html: item.stemHtml, resolveUrl, className: 'lw-paper-stem-html' })
          : richStem ? renderStem(stem) : null;
        const blocks = [head, stemBody, h(MediaDisplay, { question: item, slot: 'stem', call, resolveUrl })].filter(Boolean);
        if (item.kind === 'choice') {
          blocks.push(
            h(
              'div',
              { className: 'lw-pv-opts' },
              (item.options ?? []).map((option, index) => h('div', { key: index, ...mathHtml(`${'ABCDEFGH'[index] ?? index + 1}. ${option || '—'}`) }))
            )
          );
          (item.options ?? []).forEach((_, index) => blocks.push(h(MediaDisplay, { question: item, slot: `option:${index}`, call, resolveUrl })));
        }
        if (item.kind === 'judge') blocks.push(h('div', { className: 'lw-pv-opts' }, '（　）正确　　（　）错误'));
        if (item.kind === 'blank') blocks.push(h('div', { className: 'lw-pv-opts' }, '答：____________________'));
        if (item.kind === 'short') blocks.push(h('div', { className: 'lw-paper-short-answer' }, '答：'));
        if (showAnswer && !course?.studentEdition) {
          const answers = [];
          if (item.kind === 'choice') answers.push(`答案：${item.answer || '—'}`);
          if (item.kind === 'judge') answers.push(`答案：${item.answer === 'true' ? '正确' : '错误'}`);
          if (item.kind === 'blank') answers.push(`答案：${blankAnswers(item).join('；') || '—'}`);
          if (item.kind === 'short' && item.answer) answers.push(`参考答案：${item.answer}`);
          if ((item.points ?? []).length > 0) answers.push(`评分点：${item.points.join('；')}`);
          if (answers.length > 0) {
            blocks.push(h('div', { className: 'lw-pv-answer', ...mathHtml(answers.join('　')) }));
            blocks.push(h(MediaDisplay, { question: item, slot: 'answer', call, resolveUrl }));
          }
          if (item.explain) {
            blocks.push(h('div', { className: 'lw-pv-explain', ...mathHtml(`解析：${item.explain}`) }));
            blocks.push(h(MediaDisplay, { question: item, slot: 'explain', call, resolveUrl }));
          }
        }
        if (item.kind === 'group') {
          (item.children ?? []).forEach((child, index) => blocks.push(renderQuestion(child, `${number}.${index + 1}`, `${key}.${index}`, false)));
        }
        return h(
          'div',
          {
            key,
            className: 'lw-paper-q' + (topLevel && activeKey === key ? ' lw-paper-q-on' : ''),
            ...(topLevel ? { ref: (el) => { qRefs.current[key] = el; } } : {})
          },
          blocks
        );
      };
      return h(
        'div',
        { className: 'lw-paper-detail' },
        h(
          'div',
          { className: 'lw-paper-detail-bar' },
          h('button', { className: 'lw-btn lw-btn-ghost', onClick: onBack }, '← 返回列表'),
          h('div', { className: 'lw-paper-detail-title', title: assignment.title }, assignment.title || '未命名试卷'),
          h('span', { className: 'lw-paper-detail-meta' }, `总题量 ${countQuestions(questions)} · 总分 ${declaredTotal || total} 分${declaredTotal && declaredTotal !== total ? `（题目合计 ${total} 分）` : ''}${minutes ? ` · 时长 ${minutes} 分钟` : ''}`),
          h('span', { className: 'lw-grow' }),
          course?.studentEdition ? null : h(
            'label',
            { className: 'lw-paper-detail-check' },
            h('input', { type: 'checkbox', checked: showAnswer, onChange: (event) => setShowAnswer(event.target.checked) }),
            '显示答案'
          ),
          h('button', { className: 'lw-btn lw-btn-ghost', onClick: onEdit }, '编辑'),
          onPrintPdf ? h('button', { className: 'lw-btn lw-btn-ghost', onClick: onPrintPdf }, '导出 PDF') : null,
          h('button', { className: 'lw-btn lw-btn-ghost', onClick: () => onExport('student', 'docx') }, '导出学生版'),
          course?.studentEdition ? null : h('button', { className: 'lw-btn lw-btn-solid', onClick: () => onExport('teacher', 'docx') }, '导出教师版')
        ),
        h(
          'div',
          { className: 'lw-paper-detail-body' },
          h(
            'div',
            { className: 'lw-paper-nav' },
            sections.map((section, sectionIndex) => {
              const sectionScore = section.items.reduce((sum, entry) => sum + scoreOf(entry.item), 0);
              return h(
                'div',
                { key: section.kind },
                h('div', { className: 'lw-paper-nav-group' }, `${sectionNumber(sectionIndex)}、${section.label}（共 ${countQuestions(section.items.map((entry) => entry.item))} 题，${sectionScore} 分）`),
                section.items.map((entry) => h(
                  'button',
                  {
                    key: entry.key,
                    className: 'lw-paper-nav-item' + (activeKey === entry.key ? ' lw-paper-nav-item-on' : ''),
                    title: plainStem(entry.item.stem),
                    onClick: () => jumpTo(entry.key)
                  },
                  h('span', null, `${entry.number}.`),
                  h('span', null, plainStem(entry.item.stem).slice(0, 16) || '（未填写题干）'),
                  h('span', { className: 'lw-paper-nav-score' }, scoreOf(entry.item) ? `(${scoreOf(entry.item)}分)` : '')
                ))
              );
            })
          ),
          h(
            'div',
            { className: 'lw-paper-main' },
            h(
              'div',
              { className: 'lw-pv-paper' },
              h(
                'div',
                { className: 'lw-pv-paper-head' },
                h('div', { className: 'lw-pv-paper-title' }, assignment.title || '未命名试卷'),
                h('div', { className: 'lw-pv-paper-sub' }, [course.fields?.name, examNote, `总分：${declaredTotal || total} 分`, examNote.includes('分钟') ? null : minutes ? `考试时长：${minutes} 分钟` : null].filter(Boolean).join('　·　'))
              ),
              sections.length === 0 ? h('div', { className: 'lw-empty-block' }, '这份试卷还没有题目，点右上角「编辑」添加。') : sections.map((section, sectionIndex) => {
                const sectionScore = section.items.reduce((sum, entry) => sum + scoreOf(entry.item), 0);
                return h(
                  'div',
                  { key: section.kind },
                  h('div', { className: 'lw-pv-section' }, `${sectionNumber(sectionIndex)}、${section.label}（共 ${countQuestions(section.items.map((entry) => entry.item))} 题，${sectionScore} 分）`),
                  section.items.map((entry) => renderQuestion(entry.item, entry.number, entry.key, true))
                );
              }),
              h('div', { className: 'lw-pv-foot' }, `共 ${countQuestions(questions)} 题 · 满分 ${total} 分`)
            )
          )
        )
      );
    }
    function ExamPanel({ course, rows, mutate, call, assets, uploadFile, loadMedia, onExport, onChaoxing, onPrintPdf, onNotice }) {
      return h(HomeworkPanel, {
        course,
        rows,
        mutate,
        call,
        assets,
        uploadFile,
        loadMedia,
        scope: 'exam',
        onExport,
        onChaoxing,
        onPrintPdf,
        onNotice
      });
    }
    function TrashPanel({ items, onBack, onRestore, onPurge, onPurgeAll, busy }) {
      return h(
        'div',
        { className: 'lw-assets' },
        h(
          'div',
          { className: 'lw-assets-head' },
          h(
            'div',
            null,
            h('div', { className: 'lw-mid-title' }, '回收站'),
            h(
              'div',
              { className: 'lw-count', style: { marginTop: 4 } },
              `${items.length} 门课程 · 删除后保留 30 天，到期自动彻底删除`
            )
          ),
          h('div', { className: 'lw-grow' }),
          items.length > 0 ? h('button', { className: 'lw-btn lw-btn-ghost', style: { color: '#dc2626' }, disabled: busy, onClick: onPurgeAll }, '清空回收站') : null,
          h('button', { className: 'lw-btn lw-btn-ghost', onClick: onBack }, '← 返回课程')
        ),
        items.length === 0 ? h(
          'div',
          { className: 'lw-empty-block' },
          '回收站是空的。删除课程后会先放到这里，30 天内随时可以恢复。'
        ) : h(
          'table',
          { className: 'lw-filetable' },
          h(
            'thead',
            null,
            h(
              'tr',
              null,
              h('th', null, '课程'),
              h('th', { style: { width: 150 } }, '学期'),
              h('th', { style: { width: 150 } }, '删除时间'),
              h('th', { style: { width: 110 } }, '剩余保留'),
              h('th', { style: { width: 120 } }, '操作')
            )
          ),
          h(
            'tbody',
            null,
            items.map(
              (item) => h(
                'tr',
                { key: item.id },
                h('td', { title: item.name }, item.name || item.id),
                h('td', null, item.term || '—'),
                h('td', null, relativeTime(item.deletedAt)),
                h('td', null, item.daysLeft <= 0 ? '即将清理' : `${item.daysLeft} 天`),
                h(
                  'td',
                  null,
                  h(
                    'button',
                    { className: 'lw-btn lw-btn-ghost', disabled: busy, onClick: () => onRestore(item) },
                    '恢复'
                  ),
                  h(
                    'button',
                    {
                      className: 'lw-btn lw-btn-ghost',
                      style: { color: '#dc2626' },
                      disabled: busy,
                      onClick: () => onPurge(item)
                    },
                    '彻底删除'
                  )
                )
              )
            )
          )
        )
      );
    }
    const VERSION_KIND = {
      manual: '手动',
      daily: '每日',
      'pre-import': '导入前',
      'pre-restore': '恢复前'
    };
    function VersionsPanel({ course, versions, busy, onBack, onSave, onRestore, onRemove }) {
      return h(
        'div',
        { className: 'lw-assets' },
        h(
          'div',
          { className: 'lw-assets-head' },
          h(
            'div',
            null,
            h('div', { className: 'lw-mid-title' }, `版本历史 · ${course.fields?.name ?? '课程'}`),
            h(
              'div',
              { className: 'lw-count', style: { marginTop: 4 } },
              `${versions.length} 个快照 · 自动在「导入前 / 恢复前 / 每天首次打开」留存，保留 30 份或 90 天`
            )
          ),
          h('div', { className: 'lw-grow' }),
          h('button', { className: 'lw-btn lw-btn-primary', disabled: busy, onClick: onSave }, '存一个版本'),
          h('button', { className: 'lw-btn lw-btn-ghost', onClick: onBack }, '← 返回课程')
        ),
        versions.length === 0 ? h('div', { className: 'lw-empty-block' }, '还没有快照。改过内容后回来，会自动留下「每日」快照；也可以手动存一个。') : h(
          'table',
          { className: 'lw-filetable' },
          h(
            'thead',
            null,
            h(
              'tr',
              null,
              h('th', { style: { width: 160 } }, '时间'),
              h('th', { style: { width: 90 } }, '来源'),
              h('th', null, '备注'),
              h('th', { style: { width: 80 } }, '版本号'),
              h('th', { style: { width: 90 } }, '大小'),
              h('th', { style: { width: 170 } }, '操作')
            )
          ),
          h(
            'tbody',
            null,
            versions.map(
              (item) => h(
                'tr',
                { key: item.id },
                h('td', null, relativeTime(item.savedAt)),
                h('td', null, VERSION_KIND[item.kind] ?? item.kind),
                h('td', { title: item.label }, item.label || '—'),
                h('td', null, `r${item.revision ?? 0}`),
                h('td', null, formatSize(item.bytes)),
                h(
                  'td',
                  null,
                  h('button', { className: 'lw-btn lw-btn-ghost', disabled: busy, onClick: () => onRestore(item) }, '恢复'),
                  h(
                    'button',
                    {
                      className: 'lw-btn lw-btn-ghost',
                      style: { color: '#dc2626' },
                      disabled: busy,
                      onClick: () => onRemove(item)
                    },
                    '删除'
                  )
                )
              )
            )
          )
        )
      );
    }
    function LibraryPanel({ assets, folders, startFolderId = '', onUpload, onDelete, onOpen, onSaveAs, onExport, onMarkdownPdf, onRename, onFolderAdd, onFolderRename, onFolderIcon, onFolderDelete, onFolderMove, onMove, onCopy, onPrompt, onConfirm, readOnly, dirWidth = 170, onDirWidth, dirCollapsed = false, onToggleDir, templateMode = false, onUse, onDesignReport }) {
      const [folderId, setFolderId] = React.useState(startFolderId);
      const [folderMenu, setFolderMenu] = React.useState(null);
      const [iconPicker, setIconPicker] = React.useState(null);
      const [query, setQuery] = React.useState('');
      const [sort, setSort] = React.useState({ key: 'updatedAt', dir: 'desc' });
      const [selected, setSelected] = React.useState([]);
      const [targetOp, setTargetOp] = React.useState(null);
      const [page, setPage] = React.useState(0);
      const [sizeText, setSizeText] = React.useState('30');
      const [rowMenu, setRowMenu] = React.useState(null);
      const [compact, setCompact] = React.useState(false);
      const [tight, setTight] = React.useState(false);
      const panelRef = React.useRef(null);
      const libraryRef = React.useRef(null);
      React.useEffect(() => {
        const node = panelRef.current;
        if (!node || typeof ResizeObserver === 'undefined') return void 0;
        const measure = () => {
          const width = node.clientWidth;
          setCompact(width < 720);
          setTight(width < 480);
        };
        measure();
        const observer = new ResizeObserver(measure);
        observer.observe(node);
        return () => observer.disconnect();
      }, []);
      const list = Array.isArray(assets) ? assets : [];
      const dirs = Array.isArray(folders) ? folders : [];
      const label = {
        title: templateMode ? '模板库' : '资料库',
        hint: templateMode ? '上传本校的 Word 模板，按分类整理，供本校教师共用' : '任意格式都可以上传',
        dir: templateMode ? '模板分类' : '资料库目录',
        upload: templateMode ? '上传模板' : '上传文件',
        addFolder: templateMode ? '新建分类' : '新建文件夹',
        empty: templateMode ? '这个分类还没有模板。上传本校的 Word 模板到这里，或换个分类看看。' : '这个目录还没有文件。上传课件、视频、PDF 到这里，或换个分类看看。'
      };
      const fileLabel = (asset) => asset.label || String(asset.name ?? '').replace(/^[a-z0-9]+-/, '');
      const formatTime = (value) => {
        const date = new Date(value);
        if (Number.isNaN(date.getTime())) return '';
        const pad2 = (number) => String(number).padStart(2, '0');
        return `${date.getFullYear()}/${pad2(date.getMonth() + 1)}/${pad2(date.getDate())} ${pad2(date.getHours())}:${pad2(date.getMinutes())}`;
      };
      const countIn = (id) => id ? list.filter((asset) => (asset.folderId || '') === id).length : list.length;
      const sorted = React.useMemo(() => {
        const text2 = query.trim().toLowerCase();
        const value = (asset) => {
          if (sort.key === 'name') return fileLabel(asset).toLowerCase();
          if (sort.key === 'ext') return extOf(fileLabel(asset)).toLowerCase();
          if (sort.key === 'size') return Number(asset.size) || 0;
          return String(asset.updatedAt ?? '');
        };
        const rows = list.filter(
          (asset) => (!folderId || (asset.folderId || '') === folderId) && (!text2 || fileLabel(asset).toLowerCase().includes(text2))
        );
        rows.sort((a, b) => {
          const left = value(a);
          const right = value(b);
          return left === right ? 0 : left < right ? -1 : 1;
        });
        return sort.dir === 'asc' ? rows : rows.reverse();
      }, [list, folderId, query, sort]);
      const pageSize = Math.min(500, Math.max(1, Math.round(Number(sizeText) || 30)));
      const perPage = pageSize;
      const totalPages = Math.max(1, Math.ceil(sorted.length / perPage));
      const current = Math.min(page, totalPages - 1);
      const slice2 = sorted.slice(current * perPage, current * perPage + perPage);
      const chosen = selected.filter((id) => sorted.some((asset) => asset.path === id));
      const slicePaths = slice2.map((asset) => asset.path);
      const selectedOnPage = slicePaths.filter((id) => chosen.includes(id)).length;
      const allOnPage = slice2.length > 0 && selectedOnPage === slice2.length;
      const someOnPage = selectedOnPage > 0 && !allOnPage;
      const selectAllRef = React.useRef(null);
      React.useEffect(() => {
        if (selectAllRef.current) selectAllRef.current.indeterminate = someOnPage;
      }, [someOnPage]);
      const toggleAllOnPage = () => {
        setSelected((before) => {
          const next = new Set(before);
          if (allOnPage) slicePaths.forEach((id) => next.delete(id));
          else slicePaths.forEach((id) => next.add(id));
          return [...next];
        });
      };
      const toggle = (asset) => {
        setSelected(
          (before) => before.includes(asset.path) ? before.filter((item) => item !== asset.path) : [...before, asset.path]
        );
      };
      const toggleSort = (key) => setSort((before) => ({ key, dir: before.key === key && before.dir === 'asc' ? 'desc' : 'asc' }));
      const head = (key, title, width, colClass) => h(
        'th',
        { className: colClass, style: width ? { width } : void 0 },
        h(
          'button',
          {
            className: `lw-sort ${sort.key === key ? 'lw-sort-on' : ''}`,
            onClick: () => toggleSort(key),
            title: '按这一列排序'
          },
          title,
          h('span', { className: 'lw-sort-arrow' }, sort.key === key ? sort.dir === 'asc' ? '▲' : '▼' : '')
        )
      );
      const folderButton = (id, name, count, icon = 'folder', extraClass = '') => h(
        'button',
        {
          key: id || 'all',
          className: `lw-library-folder ${folderId === id ? 'lw-library-folder-on' : ''} ${extraClass}`,
          onClick: () => {
            setFolderId(id);
            setPage(0);
            setSelected([]);
          },
          onContextMenu: !readOnly && id ? (event) => {
            event.preventDefault();
            setFolderMenu({ folderId: id, name, icon, x: event.clientX, y: event.clientY });
          } : void 0
        },
        h('span', { className: 'lw-library-folder-icon' }, h(LibIcon, { name: icon || 'folder', size: 14 })),
        name,
        count === void 0 ? null : h('span', { className: 'lw-library-folder-count' }, String(count))
      );
      const applyTarget = (id) => {
        if (!chosen.length) return;
        (targetOp === 'copy' ? onCopy : onMove)(chosen, id);
        setSelected([]);
        setTargetOp(null);
      };
      const batchDelete = () => {
        for (const target of chosen) {
          const asset = list.find((item) => item.path === target);
          if (asset) onDelete(asset);
        }
        setSelected([]);
      };
      const folderMenuNode = folderMenu ? (() => {
        const index = dirs.findIndex((folder) => folder.id === folderMenu.folderId);
        const close3 = () => setFolderMenu(null);
        return h(
          'div',
          { className: 'lw-ctx-mask', onMouseDown: close3 },
          h(
            'div',
            {
              className: 'lw-ctx',
              style: {
                left: Math.max(8, Math.min(folderMenu.x, (window.innerWidth || 900) - 190)),
                top: Math.max(8, Math.min(folderMenu.y, (window.innerHeight || 700) - 150))
              },
              onMouseDown: (event) => event.stopPropagation()
            },
            h('button', {
              className: 'lw-ctx-item',
              onClick: () => {
                const item = folderMenu;
                close3();
                onPrompt('重命名目录', '只改显示名，不影响里面的文件。', item.name, (name) => onFolderRename(item.folderId, name));
              }
            }, '重命名'),
            h('button', {
              className: 'lw-ctx-item',
              onClick: () => {
                const item = folderMenu;
                close3();
                setIconPicker({ folderId: item.folderId, name: item.name, icon: item.icon || 'folder' });
              }
            }, '更改图标'),
            h('button', {
              className: 'lw-ctx-item',
              disabled: index <= 0,
              onClick: () => {
                const id = folderMenu.folderId;
                close3();
                onFolderMove(id, 'up');
              }
            }, '上移'),
            h('button', {
              className: 'lw-ctx-item',
              disabled: index < 0 || index >= dirs.length - 1,
              onClick: () => {
                const id = folderMenu.folderId;
                close3();
                onFolderMove(id, 'down');
              }
            }, '下移'),
            h('button', {
              className: 'lw-ctx-item lw-ctx-danger',
              onClick: () => {
                const item = folderMenu;
                close3();
                onConfirm('删除目录', `确定删除「${item.name}」吗？只删除这个分类，里面的文件不会删除，会回到「全部」。`, '删除', () => onFolderDelete(item.folderId));
              }
            }, '删除')
          )
        );
      })() : null;
      const iconPickerNode = iconPicker ? h(IconPicker, {
        name: iconPicker.name,
        icon: iconPicker.icon,
        onClose: () => setIconPicker(null),
        onPick: (icon) => {
          const picked = iconPicker;
          setIconPicker(null);
          if (picked.icon !== icon) onFolderIcon?.(picked.folderId, icon);
        }
      }) : null;
      const actionDefs = (asset) => {
        const defs = [{ key: 'open', label: '打开', run: () => onOpen(asset) }];
        if (!readOnly) {
          defs.push({ key: 'delete', label: '删除', danger: true, run: () => onDelete(asset) });
          defs.push({
            key: 'rename',
            label: '重命名',
            run: () => onPrompt('重命名', templateMode ? '只改模板库里显示的名字，磁盘文件名不变。' : '改资料库里显示的名字；磁盘上的文件名不变，课程里的引用也不会断。', fileLabel(asset), (name) => onRename(asset, name))
          });
        }
        if (templateMode) {
          defs.push({ key: 'use', label: '用于本课', run: () => onUse?.(asset) });
          defs.push({ key: 'export', label: '导出', run: () => onExport?.(asset) });
        } else {
          defs.push({ key: 'saveas', label: '另存为', run: () => onSaveAs(asset) });
          if (onMarkdownPdf && /\.(md|markdown|txt)$/i.test(asset.name ?? asset.path ?? '')) {
            defs.push({ key: 'savepdf', label: '另存为 PDF', run: () => onMarkdownPdf(asset) });
          }
        }
        return defs;
      };
      const primaryCount = compact ? 1 : 2;
      const actionSplit = (asset) => {
        const defs = actionDefs(asset);
        return { primary: defs.slice(0, primaryCount), more: defs.slice(primaryCount) };
      };
      const rowMenuNode = rowMenu ? (() => {
        const asset = list.find((item) => item.path === rowMenu.path);
        const close3 = () => setRowMenu(null);
        if (!asset) return null;
        return h(
          'div',
          { className: 'lw-ctx-mask', onMouseDown: close3 },
          h(
            'div',
            {
              className: 'lw-ctx',
              style: {
                left: Math.max(8, Math.min(rowMenu.x, (window.innerWidth || 900) - 190)),
                top: Math.max(8, Math.min(rowMenu.y, (window.innerHeight || 700) - 196))
              },
              onMouseDown: (event) => event.stopPropagation()
            },
            actionSplit(asset).more.map(
              (action) => h(
                'button',
                {
                  key: action.key,
                  className: `lw-ctx-item ${action.danger ? 'lw-ctx-danger' : ''}`,
                  onClick: () => {
                    close3();
                    action.run();
                  }
                },
                action.label
              )
            )
          )
        );
      })() : null;
      const targetModal = targetOp ? h(
        'div',
        { className: 'lw-mask', onClick: () => setTargetOp(null) },
        h(
          'div',
          { className: 'lw-modal', onClick: (event) => event.stopPropagation() },
          h(
            'div',
            { className: 'lw-modal-head' },
            h('h3', null, targetOp === 'copy' ? '复制到文件夹' : '移动到文件夹'),
            h('button', { className: 'lw-modal-close', onClick: () => setTargetOp(null) }, '×')
          ),
          h(
            'div',
            { className: 'lw-modal-body' },
            h(
              'button',
              { className: 'lw-library-folder', onClick: () => applyTarget(null) },
              '全部（不归类）'
            ),
            dirs.map(
              (folder) => h(
                'button',
                { key: folder.id, className: 'lw-library-folder', onClick: () => applyTarget(folder.id) },
                h('span', { className: 'lw-library-folder-icon' }, h(LibIcon, { name: 'folder', size: 14 })),
                folder.name
              )
            )
          )
        )
      ) : null;
      return h(
        'div',
        { className: 'lw-assets' },
        h(
          'div',
          { className: 'lw-assets-head' },
          h('div', { className: 'lw-mid-title' }, label.title),
          h('div', { className: 'lw-grow' }),
          h('div', { className: 'lw-count' }, label.hint)
        ),
        h(
          'div',
          {
            ref: libraryRef,
            className: 'lw-library',
            style: { '--lw-dir-w': `${dirWidth}px` }
          },
          h(
            'div',
            { className: 'lw-library-side' },
            h('div', { className: 'lw-library-side-title' }, label.dir),
            folderButton('', '全部', void 0, 'grid'),
            dirs.map((folder) => folderButton(folder.id, folder.name, countIn(folder.id), folder.icon)),
            readOnly ? null : h(
              'button',
              {
                className: 'lw-library-folder lw-library-folder-add',
                onClick: () => onPrompt(label.addFolder, '分类只用于整理，不会改动磁盘上的文件。', '', (name) => onFolderAdd(name))
              },
              h('span', { className: 'lw-library-folder-icon' }, h(LibIcon, { name: 'plus', size: 14 })),
              label.addFolder
            ),
            onDirWidth ? h(Resizer, {
              className: 'lw-resizer-dir',
              style: { left: '100%', transform: 'translateX(-50%)' },
              onStart: () => dirWidth,
              onLive: (width) => {
                const next = Math.max(150, Math.min(360, Math.round(width)));
                if (libraryRef.current) libraryRef.current.style.setProperty('--lw-dir-w', `${next}px`);
              },
              onDone: (width) => onDirWidth(Math.round(width) - dirWidth)
            }) : null
          ),
          h(
            'div',
            { className: 'lw-library-main lw-library-panel', ref: panelRef },
            h(
              'div',
              { className: 'lw-library-toolbar' },
              readOnly ? null : h('button', { className: 'lw-btn lw-btn-primary', onClick: () => onUpload?.(folderId || '') }, label.upload),
              templateMode && onDesignReport ? h('button', {
                className: 'lw-btn',
                title: '按本校表格设计学校报告模板，生成空白 Word 模板并用于成绩分析报告',
                onClick: onDesignReport,
              }, '设计报告模板') : null,
              templateMode ? null : h('button', { className: 'lw-btn lw-btn-ghost', disabled: !chosen.length, onClick: () => setTargetOp('copy') }, '复制到'),
              h('button', { className: 'lw-btn lw-btn-ghost', disabled: !chosen.length, onClick: () => setTargetOp('move') }, '移动到'),
              h(
                'button',
                { className: 'lw-btn lw-btn-ghost', style: { color: '#dc2626' }, disabled: !chosen.length || readOnly, onClick: batchDelete },
                '删除'
              ),
              h(
                'div',
                { className: 'lw-library-search' },
                h('span', { className: 'lw-library-search-icon' }, h(LibIcon, { name: 'search', size: 14 })),
                h('input', {
                  placeholder: templateMode ? '搜索模板' : '搜索文件',
                  value: query,
                  onChange: (event) => {
                    setQuery(event.target.value);
                    setPage(0);
                    setSelected([]);
                  }
                })
              )
            ),
            h(
              'div',
              { className: 'lw-library-bar' },
              h('span', { className: 'lw-library-bar-title' }, folderId ? dirs.find((folder) => folder.id === folderId)?.name || '全部' : '全部'),
              h('span', { className: 'lw-count' }, `共 ${sorted.length} 个`),
              chosen.length ? h('span', { className: 'lw-count' }, `· 已选 ${chosen.length} 个`) : null,
              h('span', { className: 'lw-grow' }),
              h('span', { className: 'lw-count' }, '每页'),
              h('input', {
                className: 'lw-input lw-pagesize',
                type: 'number',
                min: 1,
                max: 500,
                value: sizeText,
                onChange: (event) => {
                  setSizeText(event.target.value);
                  setPage(0);
                }
              }),
              h(
                'button',
                { className: 'lw-page lw-page-nav', disabled: current === 0, title: '上一页', onClick: () => setPage(current - 1) },
                h(LibIcon, { name: 'left', size: 16 })
              ),
              h('span', { className: 'lw-count lw-page-now' }, `${current + 1} / ${totalPages}`),
              h(
                'button',
                { className: 'lw-page lw-page-nav', disabled: current >= totalPages - 1, title: '下一页', onClick: () => setPage(current + 1) },
                h(LibIcon, { name: 'right', size: 16 })
              )
            ),
            h(
              'div',
              { className: 'lw-library-body' },
              sorted.length === 0 ? h('div', { className: 'lw-library-empty' }, label.empty) : h(
                'table',
                { className: `lw-filetable ${compact ? 'lw-filetable-compact' : ''} ${tight ? 'lw-filetable-tight' : ''}` },
                h(
                  'thead',
                  null,
                  h(
                    'tr',
                    null,
                    h(
                      'th',
                      { style: { width: 36, textAlign: 'center', padding: '9px 6px' } },
                      h('input', {
                        ref: selectAllRef,
                        type: 'checkbox',
                        checked: allOnPage,
                        disabled: slice2.length === 0,
                        title: allOnPage ? '取消全选本页' : '全选本页',
                        'aria-label': allOnPage ? '取消全选本页' : '全选本页',
                        onChange: toggleAllOnPage
                      })
                    ),
                    head('name', '名称', void 0, 'lw-col-name'),
                    head('updatedAt', '上次修改时间', 160, 'lw-col-time'),
                    head('size', '大小', 90, 'lw-col-size'),
                    h('th', { style: { width: compact ? 130 : 260 } }, '操作')
                  )
                ),
                h(
                  'tbody',
                  null,
                  slice2.map(
                    (asset) => h(
                      'tr',
                      { key: asset.path },
                      h('td', { style: { textAlign: 'center', padding: '9px 6px' } }, h('input', { type: 'checkbox', checked: chosen.includes(asset.path), onChange: () => toggle(asset) })),
                      h(
                        'td',
                        { title: fileLabel(asset) },
                        h('span', { className: 'lw-file-icon' }, extOf(fileLabel(asset))),
                        h('span', { className: 'lw-file-name' }, fileLabel(asset))
                      ),
                      h('td', { className: 'lw-cell-time' }, formatTime(asset.updatedAt)),
                      h('td', { className: 'lw-cell-size' }, formatSize(asset.size)),
                      h(
                        'td',
                        null,
                        (() => {
                          const { primary, more } = actionSplit(asset);
                          return h(
                            'div',
                            { style: { display: 'flex', gap: 4, alignItems: 'center' } },
                            ...primary.map(
                              (action) => h(
                                'button',
                                {
                                  key: action.key,
                                  className: 'lw-btn lw-btn-ghost',
                                  style: action.danger ? { color: '#dc2626' } : void 0,
                                  onClick: action.run
                                },
                                action.label
                              )
                            ),
                            more.length ? h(
                              'button',
                              {
                                className: 'lw-btn lw-btn-ghost',
                                title: '更多操作',
                                onClick: (event) => {
                                  const rect = event.currentTarget.getBoundingClientRect();
                                  setRowMenu({ path: asset.path, x: rect.right, y: rect.bottom + 4 });
                                }
                              },
                              '更多'
                            ) : null
                          );
                        })()
                      )
                    )
                  )
                )
              )
            ),
            targetModal,
            folderMenuNode,
            rowMenuNode,
            iconPickerNode
          )
        )
      );
    }
    const docNameOf = (course, definition) => course?.artifactNames?.[definition?.key] ?? definition?.name ?? definition?.key ?? '材料';
    const levelLabelOf = (pack, course, anchorNodeId) => {
      if (!anchorNodeId) return '课程级';
      const hit = findNode(course?.nodes ?? [], anchorNodeId);
      const levels = pack?.levels ?? [];
      const index = levels.findIndex((level) => level.key === hit?.node?.levelKey);
      return index >= 0 ? `${levels[index].name}级` : '节点级';
    };
    function Overview({ course, pack, progress, activeClassId, onSelectClass, onOpenClass, onRenameClass, onRemoveClass, onOpenNode, onBackup, onOpenAssets, onOpenGrades, onFolderIcon, onSetStartDate, assets, folders, templates, tools }) {
      const [ovIconPicker, setOvIconPicker] = useState(null);
      const artifacts = course.artifacts ?? [];
      const definitions = pack?.artifacts ?? [];
      const nodes = course.nodes ?? [];
      const classList = Array.isArray(course.teachingClasses) ? course.teachingClasses : [];
      const gradeBooks = course.gradeBooks ?? [];
      const lastGrade = gradeBooks[gradeBooks.length - 1] ?? null;
      const headerTotalHours = progress?.totalHours ?? 0;
      const themeKey = useContext(ThemeContext);
      const derived = useMemo(() => {
        const ordinals2 = nodeNumbers(nodes);
        const classMetrics2 = sequenceMetrics(nodes);
        const classStates2 = classList.map((cls, index) => {
          const state = classProgress(nodes, cls.currentNodeId, classMetrics2);
          const hours = classProgressHours(nodes, cls.currentNodeId, classMetrics2, pack);
          const total = headerTotalHours > 0 ? headerTotalHours : hours.total;
          const covered = hours.covered;
          return {
            cls,
            color: classColor(themeKey, index),
            progress: {
              ...state,
              coveredCount: covered,
              total,
              percent: total > 0 ? Math.round(covered / total * 100) : 0
            }
          };
        });
        return { ordinals: ordinals2, classStates: classStates2, classMetrics: classMetrics2 };
      }, [nodes, classList, pack, headerTotalHours, themeKey]);
      const ordinals = derived.ordinals;
      const classStates = derived.classStates;
      const classMetrics = derived.classMetrics;
      const libFiles = Array.isArray(assets) ? assets : [];
      const libDirs = Array.isArray(folders) ? folders : [];
      const folderCards = libDirs.map(
        (dir) => h(
          'div',
          { key: dir.id || dir.name, className: 'lw-libcard' },
          h(
            'button',
            {
              className: 'lw-libcard-icon lw-libcard-icon-btn',
              title: `更改「${dir.name}」的图标`,
              onClick: () => setOvIconPicker({ folderId: dir.id, name: dir.name, icon: dir.icon || 'folder' })
            },
            h(LibIcon, { name: dir.icon || 'folder', size: 18 })
          ),
          h(
            'button',
            {
              className: 'lw-libcard-main lw-libcard-open',
              title: `打开资料库的「${dir.name}」分类`,
              onClick: () => onOpenAssets?.(dir.id)
            },
            h('span', { className: 'lw-libcard-name' }, dir.name),
            h('span', { className: 'lw-libcard-count' }, `${libFiles.filter((file) => (file.folderId || '') === (dir.id || '')).length} 个文件`)
          )
        )
      );
      const labelOfNode = (id) => {
        const found2 = findNode(course.nodes ?? [], id);
        return found2 ? numberedLabel(found2.title, ordinals.get(id) ?? '') : '';
      };
      const courseDocOf = (kind) => artifacts.find((item) => item.kind === kind && !item.anchorNodeId) ?? null;
      const isFilled = (entry) => {
        if (entry === void 0 || entry === null) return false;
        const value = entry && typeof entry === 'object' ? entry.value : entry;
        if (value !== void 0 && value !== null && String(value).trim() !== '') return true;
        const rows = entry && typeof entry === 'object' ? entry.rows : null;
        return Array.isArray(rows) && rows.some((row) => Object.values(row ?? {}).some((cell) => String(cell ?? '').trim() !== ''));
      };
      const filledOf = (doc3, definition) => {
        if (!doc3) return 0;
        const values = doc3.values ?? {};
        return (definition.sections ?? []).filter(
          (section) => isFilled(values[section.key]) || isFilled(values[`${section.key}.value`]) || isFilled(values[`${section.key}.rows`])
        ).length;
      };
      const nodeCountOf = (kind) => artifacts.filter((item) => item.kind === kind && item.anchorNodeId).length;
      const classCount = classStates.length;
      const avgPercent = classCount ? Math.round(classStates.reduce((sum, item) => sum + item.progress.percent, 0) / classCount) : 0;
      const docReadyCount = definitions.filter((definition) => {
        const doc3 = courseDocOf(definition.key);
        return doc3 && (doc3.file || filledOf(doc3, definition) > 0);
      }).length;
      const homeworkFiles = Array.isArray(course.homework) ? course.homework : [];
      const examFiles = Array.isArray(course.exams) ? course.exams : [];
      const templateFiles = Array.isArray(templates) ? templates : [];
      const allFileCount = libFiles.length + homeworkFiles.length + examFiles.length + templateFiles.length;
      const focusState = classStates.find((item) => item.cls.id === activeClassId) ?? classStates.find((item) => item.progress.started) ?? classStates[0] ?? null;
      const lessonTotal = focusState?.progress.total ?? 0;
      const lessonDoneHours = focusState?.progress.coveredCount ?? 0;
      const lessonDoingHours = Math.max(0, lessonTotal - lessonDoneHours);
      const lessonDone = formatHours(lessonDoneHours);
      const lessonDoing = formatHours(lessonDoingHours);
      const lessonTotalText = formatHours(lessonTotal);
      const focusNodeId = focusState ? focusState.progress.nextNodeId ?? focusState.progress.currentNodeId ?? classMetrics.leaves[0]?.id ?? null : null;
      const startDate = course.fields?.startDate ?? '';
      const currentTerm = course.fields?.term ?? '';
      const derivedTerm = termFromStartDate(startDate);
      const toolList = Array.isArray(tools) && tools.length ? tools : [];
      return h(
        'div',
        { className: 'lw-overview' },
        h(
          'div',
          { className: 'lw-course-info' },
          h(
            'div',
            { className: 'lw-course-info-item' },
            h('span', { className: 'lw-course-info-label' }, '课程'),
            h('span', { className: 'lw-course-info-value' }, course.fields?.name || '未命名课程')
          ),
          h(
            'div',
            { className: 'lw-course-info-item' },
            h('span', { className: 'lw-course-info-label' }, '学期'),
            h('span', { className: 'lw-course-info-value' }, currentTerm || derivedTerm || '未定')
          ),
          h(
            'button',
            {
              className: 'lw-course-info-edit',
              title: '设置开学日期，学期会据此自动推导（8 月及以后为第一学期）',
              onClick: () => onSetStartDate?.()
            },
            h(LibIcon, { name: 'calendar', size: 14 }),
            startDate ? `开学 ${startDate}` : '设置开学日期'
          ),
          derivedTerm && derivedTerm !== currentTerm ? h(
            'button',
            {
              className: 'lw-course-info-edit lw-course-info-term',
              title: `按开学日期把学期改为「${derivedTerm}」`,
              onClick: () => onSetStartDate?.(derivedTerm)
            },
            `采用 ${derivedTerm}`
          ) : null
        ),
        toolList.length ? h(
          'div',
          { className: 'lw-tools' },
          h('span', { className: 'lw-tools-label' }, '教学工具'),
          ...toolList.map(
            (tool) => h(
              'button',
              {
                key: tool.key,
                className: 'lw-tool-card',
                title: tool.hint || tool.label,
                onClick: () => tool.run?.()
              },
              h(LibIcon, { name: tool.icon || 'grid', size: 16 }),
              h('span', null, tool.label)
            )
          )
        ) : null,
        h(
          'div',
          { className: 'lw-stat-row' },
          ...[
            { num: String(classCount), label: '授课班级', hint: classCount ? '个班在带' : '点下方添加班级' },
            { num: `${avgPercent}%`, label: '平均进度', hint: classCount ? '各班已讲学时均值' : '暂无进度' },
            {
              num: `${lessonDone}/${lessonTotalText}`,
              label: '已完结学时',
              hint: `已讲 ${lessonDone} · 未讲 ${lessonDoing} · 全部 ${lessonTotalText} 学时`
            },
            {
              num: String(allFileCount),
              label: '课程文档',
              hint: `资料 ${libFiles.length} · 作业 ${homeworkFiles.length} · 考试 ${examFiles.length} · 模板 ${templateFiles.length} 份`
            }
          ].map(
            (stat) => h(
              'div',
              { key: stat.label, className: 'lw-stat' },
              h('div', { className: 'lw-stat-num' }, stat.num),
              h('div', { className: 'lw-stat-label' }, stat.label),
              h('div', { className: 'lw-stat-hint' }, stat.hint)
            )
          )
        ),
        lastGrade ? h(
          'div',
          { className: 'lw-grade-section', style: { marginTop: 12, marginBottom: 0 } },
          h('div', { className: 'lw-grade-head', style: { marginBottom: 6 } },
            h('span', { className: 'lw-mid-title', style: { fontSize: 13 } }, `最近成绩 · ${lastGrade.title}`),
            h('span', { className: 'lw-count' }, `${lastGrade.stats?.count ?? 0} 人 · 平均 ${lastGrade.stats?.avg ?? 0} 分 · 及格率 ${lastGrade.stats?.passRate ?? 0}%`),
            h('button', { className: 'lw-btn lw-btn-primary', style: { marginLeft: 'auto' }, onClick: () => onOpenGrades?.() }, '打开成绩分析')
          )
        ) : null,
        focusState ? h(
          'div',
          { className: 'lw-teach-hero', style: { '--tc-color': focusState.color } },
          h(
            'div',
            { className: 'lw-teach-hero-main' },
            h('div', { className: 'lw-teach-hero-label' }, '继续授课 · 下一站'),
            h(
              'div',
              { className: 'lw-teach-hero-title' },
              h('span', { className: 'lw-teach-hero-dot' }),
              focusState.cls.name,
              h('span', { className: 'lw-teach-hero-arrow' }, '›'),
              focusNodeId ? labelOfNode(focusNodeId) || '（节点已删除）' : '还没有可讲的节点'
            ),
            h(
              'div',
              { className: 'lw-teach-hero-sub' },
              focusState.progress.started ? `已讲 ${formatHours(focusState.progress.coveredCount)}/${formatHours(focusState.progress.total)} 学时 · 完成 ${focusState.progress.percent}%` : '这个班还没开始，从第一节课讲起'
            )
          ),
          h(
            'div',
            { className: 'lw-teach-hero-actions' },
            focusNodeId ? h('button', { className: 'lw-btn lw-btn-primary', onClick: () => onOpenNode?.(focusNodeId) }, '打开这一节') : null,
            h('button', { className: 'lw-btn lw-btn-ghost', onClick: () => onOpenClass?.() }, '＋ 添加班级')
          )
        ) : h(
          'div',
          { className: 'lw-teach-empty' },
          h('div', { className: 'lw-teach-empty-title' }, '开始你的授课安排'),
          h('div', { className: 'lw-count' }, '添加一个授课班级，再在结构树里对节点标记「本班讲到这里」，这里就会成为你的教学看板。'),
          h('button', { className: 'lw-btn lw-btn-primary', onClick: () => onOpenClass?.() }, '＋ 添加第一个班级')
        ),
        h('div', { className: 'lw-ov-cap' }, '资料库分类'),
        h(
          'div',
          { className: 'lw-docgrid' },
          folderCards.length === 0 ? h('div', { className: 'lw-count', style: { padding: '14px 2px' } }, '资料库还没有分类。到「资料库」里新建文件夹并上传文件。') : folderCards
        ),
        h(
          'div',
          { className: 'lw-class-board' },
          h(
            'div',
            { className: 'lw-ov-cap lw-class-board-cap' },
            h('span', null, '各班授课进度'),
            h('button', { className: 'lw-class-add', title: '添加授课班级', onClick: () => onOpenClass?.() }, '＋ 添加班级')
          ),
          classStates.length === 0 ? h(
            'div',
            { className: 'lw-class-empty' },
            '还没有授课班级。添加班级后，选中一个节点点「标记本班讲到这里」，这里会分别显示每个班讲到了哪、下一站去哪。'
          ) : h(
            'div',
            { className: 'lw-class-rows' },
            classStates.map(({ cls, color, progress: progress2 }) => {
              const currentLabel = progress2.started ? labelOfNode(progress2.currentNodeId) || '（节点已删除）' : '还没开始';
              const nextLabel = progress2.started ? progress2.nextNodeId ? labelOfNode(progress2.nextNodeId) : '本课已到最后一节' : '从第一节开始';
              const isActive2 = activeClassId === cls.id;
              return h(
                'div',
                {
                  key: cls.id,
                  className: `lw-class-row ${isActive2 ? 'lw-class-row-on' : ''}`,
                  style: { '--tc-color': color },
                  title: isActive2 ? '点击恢复显示全部班级' : '点击只突出这个班的进度',
                  onClick: () => onSelectClass?.(cls.id)
                },
                h('span', { className: 'lw-class-row-dot' }),
                h(
                  'div',
                  { className: 'lw-class-row-main' },
                  h(
                    'div',
                    { className: 'lw-class-row-top' },
                    h('span', { className: 'lw-class-row-name' }, cls.name),
                    h(
                      'span',
                      { className: 'lw-class-row-status' },
                      progress2.started ? `已讲 ${formatHours(progress2.coveredCount)}/${formatHours(progress2.total)} 学时 · ${progress2.percent}%` : `未开始 · 共 ${formatHours(progress2.total)} 学时`
                    ),
                    h(
                      'span',
                      { className: 'lw-class-row-actions' },
                      h(
                        'button',
                        {
                          className: 'lw-class-mini',
                          title: '只改班级名称，不改进度',
                          onClick: (event) => {
                            event.stopPropagation();
                            onRenameClass?.(cls);
                          }
                        },
                        '改名'
                      ),
                      h(
                        'button',
                        {
                          className: 'lw-class-mini lw-class-mini-danger',
                          title: '移除这个班的授课进度记录，不影响课程内容',
                          onClick: (event) => {
                            event.stopPropagation();
                            onRemoveClass?.(cls);
                          }
                        },
                        '移除'
                      )
                    )
                  ),
                  h('div', { className: 'lw-class-row-track' }, h('i', { style: { width: `${progress2.percent}%` } })),
                  h(
                    'div',
                    { className: 'lw-class-row-now' },
                    h('span', null, '当前：', h('b', null, currentLabel)),
                    h('span', null, '下一站：', h('b', null, nextLabel)),
                    progress2.nextNodeId ? h(
                      'button',
                      {
                        className: 'lw-class-goto',
                        title: '打开下一站所在节点',
                        onClick: (event) => {
                          event.stopPropagation();
                          onOpenNode?.(progress2.nextNodeId);
                        }
                      },
                      '去上课 ›'
                    ) : null
                  )
                )
              );
            })
          )
        ),
        h(
          'div',
          { style: { display: 'flex', justifyContent: 'flex-end', marginTop: 14 } },
          h(
            'button',
            { className: 'lw-btn lw-btn-backup', onClick: onBackup, title: '把工作台打包备份，或从备份文件恢复课程' },
            h(LibIcon, { name: 'backup', size: 13 }),
            '备份 / 恢复'
          )
        ),
        ovIconPicker ? h(IconPicker, {
          name: ovIconPicker.name,
          icon: ovIconPicker.icon,
          onClose: () => setOvIconPicker(null),
          onPick: (icon) => {
            const picked = ovIconPicker;
            setOvIconPicker(null);
            if (picked.icon !== icon) onFolderIcon?.(picked.folderId, icon);
          }
        }) : null
      );
    }
    function CourseDocPanel({ course, artifact, definition, mutate, onBack, onOpenFile, missingFileIds, onUploadDocFile, onClearDocFile }) {
      const fileMissing = Boolean(artifact.file && (missingFileIds ?? []).includes(artifact.id));
      const kindKey = definition?.key ?? artifact.kind;
      return h(
        'div',
        { style: { display: 'flex', flexDirection: 'column', height: '100%', minHeight: 0 } },
        h(
          'div',
          { className: 'lw-node-head' },
          h(
            'div',
            { className: 'lw-crumb' },
            `${course.fields?.name ?? '课程'} / ${definition?.name ?? artifact.kind}（课程级）`
          ),
          h('div', { className: 'lw-mid-title' }, artifact.title || definition?.name || artifact.kind),
          h(
            'div',
            { style: { display: 'flex', gap: 6, marginTop: 10 } },
            h('button', { className: 'lw-btn lw-btn-ghost', onClick: onBack }, '← 总览')
          ),
          artifact.file ? h(
            'div',
            { style: { display: 'flex', alignItems: 'center', gap: 8, marginTop: 10, flexWrap: 'wrap' } },
            h(
              'span',
              {
                className: 'lw-doccard-file',
                title: artifact.file.name,
                style: fileMissing ? { color: '#b91c1c' } : void 0
              },
              fileMissing ? `文件不在了：${artifact.file.name}` : `已关联：${artifact.file.name}`
            ),
            fileMissing ? null : h(
              'button',
              { className: 'lw-btn lw-btn-ghost lw-btn-compact', onClick: () => onOpenFile?.(artifact.file.path) },
              '打开文件'
            ),
            h(
              'button',
              { className: 'lw-btn lw-btn-ghost lw-btn-compact', onClick: () => onUploadDocFile?.({ key: kindKey }) },
              '更换'
            ),
            h(
              'button',
              {
                className: 'lw-btn lw-btn-ghost lw-btn-compact',
                style: { color: '#dc2626' },
                onClick: () => onClearDocFile?.({ key: kindKey })
              },
              '取消关联'
            )
          ) : null
        ),
        h(
          'div',
          { style: { flex: 1, minHeight: 0, overflow: 'auto' } },
          h(Editor2, { key: artifact.id, artifact, definition, mutate })
        )
      );
    }
    function artifactCard(item, onSelect, selectedId) {
      const tone = STATUS[item.status] ?? STATUS.empty;
      return h(
        'div',
        { key: item.id, className: `lw-card ${item.id === selectedId ? 'lw-card-on' : ''}`, onClick: () => onSelect(item.id) },
        h('div', { className: 'lw-glyph' }, KIND_GLYPH[item.kind] ?? '·'),
        h(
          'div',
          { className: 'lw-card-body' },
          h('div', { className: 'lw-card-title' }, item.title || item.kind),
          h('div', { className: 'lw-card-meta' }, [relativeTime(item.updatedAt), `${Object.keys(item.values ?? {}).length} 项已填`].filter(Boolean).join(' · '))
        ),
        h('span', { className: `lw-pill lw-pill-${tone.tone}` }, tone.label)
      );
    }
    function Editor2({ artifact, definition, mutate, focusMode, onToggleFocus }) {
      const [draft, setDraft] = useState(() => artifact.values ?? {});
      const [state, setState] = useState('idle');
      const timer = useRef(null);
      const pending = useRef({});
      useEffect(() => {
        setDraft(artifact.values ?? {});
        pending.current = {};
        setState('idle');
      }, [artifact.id]);
      const flush = useCallback(async () => {
        const values = pending.current;
        pending.current = {};
        if (Object.keys(values).length === 0) return;
        setState('saving');
        const result = await mutate('patch', { artifactId: artifact.id, values });
        setState(result ? 'saved' : 'failed');
      }, [artifact.id, mutate]);
      const edit = useCallback(
        (key, value) => {
          setDraft((current) => ({ ...current, [key]: value }));
          pending.current[key] = value;
          setState('unsaved');
          if (timer.current) clearTimeout(timer.current);
          timer.current = setTimeout(() => void flush(), 700);
        },
        [flush]
      );
      useEffect(() => () => timer.current && clearTimeout(timer.current), []);
      const tone = STATE_TONE(state);
      return h(
        'div',
        {
          onKeyDown: (event) => {
            if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 's') {
              event.preventDefault();
              void flush();
            }
          }
        },
        h(
          'div',
          { className: 'lw-editor-head' },
          h('span', { className: `lw-dot lw-dot-${(STATUS[artifact.status] ?? STATUS.empty).tone}` }),
          h('div', { className: 'lw-editor-title' }, `${definition?.name ?? artifact.kind} · ${artifact.title}`),
          h('span', { className: 'lw-progress-num' }, tone),
          onToggleFocus ? h(
            'button',
            { className: 'lw-btn lw-btn-ghost', title: '放大 / 还原编辑区', onClick: onToggleFocus },
            focusMode ? '还原' : '放大'
          ) : null,
          h(
            'button',
            {
              className: 'lw-btn lw-btn-ghost',
              title: '推进状态',
              onClick: () => {
                const next = NEXT_STATUS[artifact.status];
                if (next && next !== artifact.status) void mutate('status', { artifactId: artifact.id, status: next });
              }
            },
            (STATUS[artifact.status] ?? STATUS.empty).label
          )
        ),
        (definition?.sections ?? []).map((section) => {
          if (section.type === 'text') {
            const key = `${section.key}.value`;
            const value = draft?.[key];
            const body = value?.value ?? '';
            const rows = Math.min(24, Math.max(3, Math.ceil(body.length / 48)));
            return h(
              'div',
              { key: section.key, className: 'lw-field' },
              h(
                'div',
                { className: 'lw-label' },
                h('span', { style: { flex: 1 } }, section.name),
                h('span', { className: 'lw-count' }, body.length > 0 ? `${body.length} 字` : '')
              ),
              h('textarea', {
                className: 'lw-area',
                rows,
                value: body,
                placeholder: `填写${section.name}…`,
                onChange: (event) => edit(key, { kind: 'text', value: event.target.value })
              })
            );
          }
          if (section.type === 'table') {
            const key = `${section.key}.rows`;
            const rows = draft?.[key]?.rows ?? [];
            const columns = section.columns ?? [];
            const setRows = (next) => edit(key, { kind: 'table', rows: next });
            return h(
              'div',
              { key: section.key, className: 'lw-field' },
              h('div', { className: 'lw-label' }, section.name),
              rows.length === 0 ? h('div', { className: 'lw-note' }, '还没有内容。') : h(
                'table',
                { className: 'lw-table' },
                h(
                  'thead',
                  null,
                  h(
                    'tr',
                    null,
                    columns.map((column) => h('th', { key: column.key }, column.name)),
                    h('th', { style: { width: 30 } })
                  )
                ),
                h(
                  'tbody',
                  null,
                  rows.map(
                    (row, index) => h(
                      'tr',
                      { key: index },
                      columns.map(
                        (column) => h(
                          'td',
                          { key: column.key },
                          h('input', {
                            value: row[column.key] ?? '',
                            onChange: (event) => setRows(
                              rows.map(
                                (entry, position) => position === index ? { ...entry, [column.key]: event.target.value } : entry
                              )
                            )
                          })
                        )
                      ),
                      h(
                        'td',
                        null,
                        h(
                          'button',
                          {
                            className: 'lw-row-del',
                            title: TEXT.removeRow,
                            onClick: () => setRows(rows.filter((_, position) => position !== index))
                          },
                          '×'
                        )
                      )
                    )
                  )
                )
              ),
              h(
                'button',
                {
                  className: 'lw-btn',
                  style: { marginTop: 8 },
                  onClick: () => setRows([...rows, Object.fromEntries(columns.map((column) => [column.key, '']))])
                },
                TEXT.addRow
              )
            );
          }
          return h(
            'div',
            { key: section.key, className: 'lw-field' },
            h('div', { className: 'lw-label' }, section.name),
            h('div', { className: 'lw-auto' }, TEXT.auto)
          );
        })
      );
    }
    const STATE_TONE = (state) => state === 'saving' ? TEXT.saving : state === 'saved' ? TEXT.saved : state === 'unsaved' ? TEXT.unsaved : '';
    function CreateDialog({ packs, onCancel, onCreate, onSavePack, onLoadPack }) {
      const CUSTOM = '__custom__';
      const [packId, setPackId] = useState(packs[0]?.id ?? '');
      const [fields, setFields] = useState({});
      const [customLevels, setCustomLevels] = useState(['模块', '单元', '课时']);
      const [dialogError, setDialogError] = useState(null);
      const [saving, setSaving] = useState(false);
      const pack = packs.find((entry) => entry.id === packId);
      const isCustom = packId === CUSTOM;
      const setField = (key, value) => setFields((current) => ({ ...current, [key]: value }));
      const fieldDefs = isCustom ? [
        { key: 'name', name: '课程名称', type: 'text', required: true },
        { key: 'teacher', name: '课程教师', type: 'text' },
        { key: 'school', name: '所属单位', type: 'text' },
        { key: 'department', name: '所属院系', type: 'text' },
        { key: 'level', name: '面向层次', type: 'select', options: LEVEL_OPTIONS },
        { key: 'term', name: '选择学期', type: 'text', required: true },
        { key: 'credits', name: '学分', type: 'text' }
      ] : pack?.courseFields ?? [];
      if (packs.length === 0) {
        return h(
          'div',
          { className: 'lw-mask' },
          h(
            'div',
            { className: 'lw-modal', onClick: (event) => event.stopPropagation() },
            h('h3', null, TEXT.newCourse),
            h('div', { className: 'lw-note', style: { marginTop: 10 } }, '没有读到任何规范包。检查插件目录下的 packs/ 是否完整，或点「刷新」重试。'),
            h(
              'div',
              { className: 'lw-modal-actions' },
              h('button', { className: 'lw-btn lw-btn-ghost', onClick: onCancel }, '关闭')
            )
          )
        );
      }
      const terms = (() => {
        const now = /* @__PURE__ */ new Date();
        const start = now.getMonth() >= 7 ? now.getFullYear() : now.getFullYear() - 1;
        const list = [];
        for (let offset = 0; offset < 4; offset += 1) {
          const year = start - offset;
          list.push(`${year}-${year + 1}第一学期`, `${year}-${year + 1}第二学期`);
        }
        return list;
      })();
      const name = fields.name ?? '';
      const termValue = fields.term ?? terms[0];
      const valueOf = (field) => field.key === 'term' ? termValue : fields[field.key] ?? '';
      const missing = fieldDefs.filter(
        (field) => field.required && String(valueOf(field)).trim().length === 0
      );
      const invalidCustom = isCustom && customLevels.filter((level) => level.trim()).length < 2;
      const control = (field) => {
        if (field.key === 'term') {
          return h(
            'select',
            { className: 'lw-input', value: termValue, onChange: (event) => setField('term', event.target.value) },
            terms.map((term) => h('option', { key: term, value: term }, term))
          );
        }
        if (field.type === 'select') {
          return h(
            'select',
            { className: 'lw-input', value: fields[field.key] ?? '', onChange: (event) => setField(field.key, event.target.value) },
            h('option', { value: '' }, '—'),
            (field.options ?? []).map((option) => h('option', { key: option, value: option }, option))
          );
        }
        return h('input', {
          className: 'lw-input',
          value: fields[field.key] ?? '',
          placeholder: field.key === 'name' ? '例如 C语言程序设计' : field.key === 'code' ? '教务口径，如 32754' : '',
          onChange: (event) => setField(field.key, event.target.value)
        });
      };
      return h(
        'div',
        { className: 'lw-mask' },
        h(
          'div',
          { className: 'lw-modal lw-modal-wide', onClick: (event) => event.stopPropagation() },
          h(
            'div',
            { className: 'lw-modal-head' },
            h(
              'div',
              { style: { flex: 1, minWidth: 0 } },
              h('h3', null, TEXT.newCourse),
              h('div', { className: 'lw-modal-sub' }, '选一套规范，骨架决定章节叫什么、产出有哪些。')
            ),
            h('button', { className: 'lw-modal-close', title: '关闭', onClick: onCancel }, '×')
          ),
          h(
            'div',
            { className: 'lw-modal-body' },
            h(
              'div',
              { className: 'lw-packlist' },
              packs.map(
                (entry) => h(
                  'div',
                  {
                    key: entry.id,
                    className: `lw-pack ${entry.id === packId ? 'lw-pack-on' : ''}`,
                    onClick: () => setPackId(entry.id)
                  },
                  h('span', { className: `lw-dot ${entry.id === packId ? 'lw-dot-done' : 'lw-dot-idle'}` }),
                  h(
                    'div',
                    { style: { flex: 1, minWidth: 0 } },
                    h('div', { className: 'lw-pick-title', style: { marginBottom: 2 } }, entry.name),
                    h('div', { className: 'lw-pick-hint' }, entry.levels.join(' → '))
                  )
                )
              ),
              h(
                'div',
                {
                  className: `lw-pack ${isCustom ? 'lw-pack-on' : ''}`,
                  onClick: () => setPackId(CUSTOM)
                },
                h('span', { className: `lw-dot ${isCustom ? 'lw-dot-done' : 'lw-dot-idle'}` }),
                h(
                  'div',
                  { style: { flex: 1, minWidth: 0 } },
                  h('div', { className: 'lw-pick-title', style: { marginBottom: 2 } }, '自定义（空白结构）'),
                  h('div', { className: 'lw-pick-hint' }, '自定义层级名称')
                )
              )
            ),
            isCustom ? h(
              'div',
              { className: 'lw-levels' },
              h('div', { className: 'lw-label' }, '层级（从大到小，最后一层是课时）'),
              customLevels.map(
                (value, index) => h(
                  'div',
                  { key: index, className: 'lw-level-row' },
                  h('span', { className: 'lw-count' }, String(index + 1)),
                  h('input', {
                    className: 'lw-input',
                    value,
                    placeholder: '层级名称',
                    onChange: (event) => setCustomLevels(
                      (current) => current.map((entry, position) => position === index ? event.target.value : entry)
                    )
                  }),
                  h(
                    'button',
                    {
                      className: 'lw-btn lw-btn-ghost',
                      disabled: customLevels.length <= 2,
                      title: '删除这一层',
                      onClick: () => setCustomLevels((current) => current.filter((_, position) => position !== index))
                    },
                    '×'
                  )
                )
              ),
              h(
                'div',
                { style: { display: 'flex', gap: 6, marginTop: 4 } },
                h(
                  'button',
                  {
                    className: 'lw-btn',
                    disabled: customLevels.length >= 5,
                    onClick: () => setCustomLevels((current) => [
                      ...current.slice(0, -1),
                      '新层级',
                      current[current.length - 1]
                    ])
                  },
                  '+ 添加层级'
                )
              ),
              h('div', { className: 'lw-pick-hint', style: { marginTop: 6 } }, '倒数第二层填学时，最后一层按学时自动生成。')
            ) : null,
            h(
              'div',
              { className: 'lw-form' },
              fieldDefs.map(
                (field) => h(
                  'div',
                  { key: field.key, className: `lw-form-item ${field.key === 'name' ? 'lw-form-item-wide' : ''}` },
                  h(
                    'div',
                    { className: 'lw-label' },
                    field.name,
                    field.required ? h('span', { className: 'lw-req' }, '*') : null
                  ),
                  control(field)
                )
              )
            ),
            h(
              'div',
              { className: 'lw-cover-preview' },
              h(CourseCover, { name, className: 'lw-cover lw-cover-sm', badge: '原创' }),
              h(
                'div',
                null,
                h('div', { className: 'lw-pick-title' }, '课程封面'),
                h('div', { className: 'lw-pick-hint' }, '按课程名自动生成主题图标与配色，建好后可换图。')
              )
            )
          ),
          h(
            'div',
            { className: 'lw-modal-foot' },
            dialogError ? h('div', { className: 'lw-err', style: { margin: 0, padding: '4px 10px' } }, dialogError) : h('div', { className: 'lw-grow' }),
            h('button', { className: 'lw-btn lw-btn-ghost lw-btn-lg', onClick: onCancel }, TEXT.cancel),
            h(
              'button',
              {
                className: 'lw-btn lw-btn-solid lw-btn-lg',
                disabled: missing.length > 0 || invalidCustom || saving,
                onClick: async () => {
                  setDialogError(null);
                  const base2 = fields.term ?? terms[0];
                  if (!isCustom) {
                    onCreate(packId, { ...fields, term: base2 });
                    return;
                  }
                  setSaving(true);
                  try {
                    const template = await onLoadPack('vocational-task-driven');
                    const built = buildCustomPack(customLevels, template);
                    if (!built) {
                      setDialogError('至少需要两个层级');
                      return;
                    }
                    const saved = await onSavePack(built);
                    if (!saved?.ok) {
                      setDialogError(saved?.message ?? '保存自定义结构失败');
                      return;
                    }
                    onCreate(built.id, { ...fields, term: base2 });
                  } finally {
                    setSaving(false);
                  }
                }
              },
              TEXT.create
            )
          )
        )
      );
    }
    class PanelBoundary extends React.Component {
      constructor(props) {
        super(props);
        this.state = { error: null };
      }
      static getDerivedStateFromError(error) {
        return { error };
      }
      componentDidCatch(error) {
        console.error('[lesson-workbench] panel render failed', error);
      }
      render() {
        if (this.state.error) {
          const detail = String(this.state.error?.stack ?? this.state.error ?? '未知错误').slice(0, 1200);
          return h(
            'div',
            { className: 'lw-root', style: { padding: 24, overflow: 'auto' } },
            h('div', { className: 'lw-head-title' }, '三尺讲台：界面出错了'),
            h('div', { className: 'lw-note', style: { marginTop: 8 } }, '把下面这段发给我，我能直接定位。'),
            h('pre', { className: 'lw-diag-pre', style: { marginTop: 12 } }, detail)
          );
        }
        return this.props.children;
      }
    }
    function PodiumIcon() {
      return h(
        'svg',
        { viewBox: '0 0 256 256', width: 18, height: 18, 'aria-hidden': true, style: { display: 'block' } },
        h(
          'defs',
          null,
          h(
            'filter',
            { id: 'podium-tint-icon', colorInterpolationFilters: 'sRGB' },
            h('feFlood', { floodColor: 'currentColor', result: 'ink' }),
            h('feComposite', { in: 'ink', in2: 'SourceGraphic', operator: 'in' })
          )
        ),
        h('image', { href: PODIUM_LOGO, width: 256, height: 256, filter: 'url(#podium-tint-icon)' })
      );
    }
    return {
      inject: ['slots', 'uiSession', 'remote', 'remote.commands', 'remote.workspaceFiles'],
      apply(ctx) {
        const guard = (label, run3) => {
          try {
            return run3() ?? (() => {
            });
          } catch (error) {
            console.error(`[lesson-workbench] ${label} failed`, error);
            return () => {
            };
          }
        };
        const Render = () => h(PanelBoundary, null, h(Workbench, { ctx }));
        ctx.effect(
          () => guard('main panel', () => ctx.slots.inject('main', () => ctx.slots.register({ name: 'main', key: PANEL_ID }, Render))),
          'lesson-workbench: main panel'
        );
        ctx.effect(
          () => guard(
            'sidebar entry',
            () => ctx.slots.inject(
              'sidebar.panellist',
              () => ctx.slots.register(
                { name: 'sidebar.panellist', id: PANEL_ID, order: 20, label: () => TEXT.brand },
                PodiumIcon
              )
            )
          ),
          'lesson-workbench: sidebar entry'
        );
      }
    };
  }
