/** Client half of the lesson workbench bundle.
 *
 * Built with esbuild into dist/client.js. 
equire('react') is the module
 * table's React, handed in by the loader — React is never bundled.
 */
import { createRichText } from './RichText.js';
import { articleAnimCss, articleTemplateCss } from '../lib/article-format.js';
import { sanitizeRichHtml } from '../lib/sanitize.js';
import { marked } from 'marked';
import { MAX_NUMBERED_DEPTH, nodeDepth, nodeNumbers, numberedLabel } from '../lib/numbering.js';
import { CLASS_COLORS, classProgress, classProgressHours, sequenceMetrics } from '../lib/teaching-progress.js';
import { nodeHours } from '../lib/hours.js';
import { renderMathHtml, renderMathInHtml, hasMath, MATH_PALETTE, MATH_TEMPLATES } from '../lib/math.js';
import { parseQuestionText } from '../lib/question-import.js';
import { KATEX_CSS } from '../lib/katex-style.js';

export function factory(require) {
    const React = require('react');
    const h = React.createElement;
    const { useCallback, useEffect, useMemo, useRef, useState } = React;
    const RichText = createRichText(React);

    const PANEL_ID = 'lesson-workbench';

    const STATUS = {
      empty: { label: '未开始', tone: 'idle' },
      draft: { label: '草稿', tone: 'draft' },
      reviewed: { label: '已审', tone: 'done' },
      exported: { label: '已导出', tone: 'exported' },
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
      create: '创建',
    };

    const PREF_KEY = 'lw.preferences.v1';
    const THEMES = [
      { key: 'native', label: '原生清透 (Native)', swatch: '#2f6feb' },
      { key: 'cream', label: '末日纸感 (Cream)', swatch: '#b45309' },
      { key: 'claude', label: 'Claude 暖书卷 (Claude)', swatch: '#b4532a' },
      { key: 'bit8', label: '8-Bit 掌机 (8-Bit)', swatch: '#4ade80' },
      { key: 'mint', label: '晴空薄荷 (Mint)', swatch: '#0f9f7e' },
      { key: 'glass', label: '晴空玻璃 (Glass)', swatch: '#4f6edb' },
      { key: 'eink', label: '护眼墨水屏 (E-Ink)', swatch: '#111827' },
      { key: 'blueprint', label: '工程晒图 (Blueprint)', swatch: '#38bdf8' },
      { key: 'riso', label: '波普孔版 (Riso)', swatch: '#e11d48' },
      { key: 'mica', label: '云母流光 (Mica)', swatch: '#7c5cd6' },
      { key: 'song', label: '宋韵朱砂 (Song)', swatch: '#b23a2b' },
      { key: 'aqua', label: '晴空水晶 (Aqua)', swatch: '#0284c7' },
      { key: 'gazette', label: '铅字晨报 (Gazette)', swatch: '#8a5a00' },
    ];
    const FONTS = [
      { key: 'system', label: '跟随系统 / 风格 (Style Font)', stack: 'inherit' },
      { key: 'youyuan', label: '幼圆等宽 (YouYuan)', stack: '"YouYuan", "STYouYuan", "Microsoft YaHei", sans-serif' },
      { key: 'songkai', label: '中宋 + 楷书 (Song + Kai)', stack: '"Songti SC", STSong, SimSun, KaiTi, serif' },
      { key: 'fangsong', label: '工程仿宋 (FangSong)', stack: 'FangSong, STFangsong, "FangSong_GB2312", serif' },
      { key: 'poster', label: '重磅画报黑 (Poster)', stack: '"Arial Black", "Microsoft YaHei", "PingFang SC", sans-serif' },
      { key: 'retro98', label: '千禧新宋 (Retro 98)', stack: '"MS Sans Serif", Tahoma, SimSun, sans-serif' },
      { key: 'serif', label: '思源书宋 (Serif)', stack: '"Source Han Serif SC", "Noto Serif CJK SC", "Songti SC", serif' },
      { key: 'modern', label: '现代思源黑 (Modern)', stack: '"Source Han Sans SC", "Noto Sans CJK SC", "Microsoft YaHei", "PingFang SC", sans-serif' },
    ];
    const GUIDE_STEPS = [
      {
        title: '从一门课开始',
        subtitle: '课程骨架是所有备课资料的目录。',
        bullets: [
          '点左侧「三尺讲台」进入工作台。',
          '新建课程时选择本科理论课、高职项目化或实训实践课规范包。',
          '建好后，章节、课时和四类产出会按规范自动长出来。',
        ],
        tip: '已有课程会从本机数据目录自动读取，不需要登录或联网。',
      },
      {
        title: '把教材和产出写进来',
        subtitle: '左侧选节点，中间看正文，右侧写作业、教案等产出。',
        bullets: [
          '在节点正文里粘贴教材内容，支持标题、表格、图片、代码块。',
          '可导入 Word/PPT/Markdown；正文可导出 Word、Markdown、HTML。',
          '资料库放课件、图片和模板；节点可以引用资料，避免重复上传。',
        ],
        tip: '每次写入前会留快照；误删可从回收站恢复。',
      },
      {
        title: '布置作业与组织考试',
        subtitle: '题库、组卷、考试安排都在同一门课里。',
        bullets: [
          '作业库支持五种题型，可按班级布置并设置相对截止日。',
          '试卷库可从正文快速组卷，支持题目和选项乱序。',
          '学生版自动去掉答案与评分点；教师版保留完整答案。',
        ],
        tip: '当前版本还没有作业回执跟踪，建议先用导出表 + 催交名单替代。',
      },
      {
        title: '用备课模式交给 Agent',
        subtitle: '想让 Agent 基于本机资料备课，请在 DSH 左上角模式下拉中选择「备课模式」。',
        bullets: [
          '在对话里说：“拿《数据结构》最新数据，给我第 2 章《线性表》的教学实施方案草稿”。',
          'Agent 会通过 lesson_workbench 读取本机课程数据，默认先给草稿。',
          '确认后再写入；工具带 revision 冲突保护，不会盲目覆盖。',
        ],
        tip: '备课模式只挂载本机工具和技能，不联网找资料。',
      },
      {
        title: '备份、迁移与课程包',
        subtitle: '教师自己的资料，要能带得走。',
        bullets: [
          '加密备份是整机/单课迁移的主方式，导出时必须设置密码。',
          '课程包用于同事之间交换，带 manifest、change log 和导入预览，同样必须设置密码并加密。',
          '发给学生用「导出学生版课程包」：生成前彻底剥离题库答案/解析/评分点，学生只能看教材、做练习。',
          '回收站保留 30 天，版本快照可在覆盖前手动留下。',
        ],
        tip: '整机备份与单课课程包都强制加密，恢复或导入时都需输入导出时设置的密码；学生版课程包在加密之外还会剥离答案。',
      },
    ];
    function readPreferences() {
      const fallback = { theme: 'native', font: 'system', guideSeen: false };
      try {
        return { ...fallback, ...JSON.parse(localStorage.getItem(PREF_KEY) ?? '{}') };
      } catch {
        return fallback;
      }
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
              h('div', { className: 'lw-note' }, '5 步了解工作台、备课模式与数据安全边界'),
            ),
            h('div', { className: 'lw-guide-step-count' }, `${step + 1} / ${GUIDE_STEPS.length}`),
            h('button', { className: 'lw-modal-close', title: '关闭', onClick: onClose }, '×'),
          ),
          h(
            'div',
            { className: 'lw-modal-body' },
            h(
              'div',
              { className: 'lw-guide-hero' },
              h('div', { className: 'lw-guide-title' }, current.title),
              h('div', { className: 'lw-guide-sub' }, current.subtitle),
            ),
            h(
              'div',
              { className: 'lw-guide-body' },
              h(
                'ul',
                { className: 'lw-guide-list' },
                current.bullets.map((line, index) => h('li', { key: index }, line)),
              ),
              h('div', { className: 'lw-guide-tip' }, current.tip),
            ),
          ),
          h(
            'div',
            { className: 'lw-modal-foot' },
            h(
              'div',
              { className: 'lw-guide-dots' },
              GUIDE_STEPS.map((_, index) =>
                h('button', {
                  key: index,
                  className: `lw-guide-dot ${index === step ? 'lw-guide-dot-on' : ''}`,
                  title: `第 ${index + 1} 步`,
                  onClick: () => onStep(index),
                }),
              ),
            ),
            h('div', { className: 'lw-grow' }),
            h('button', { className: 'lw-btn lw-btn-ghost', onClick: onClose }, '跳过'),
            step > 0
              ? h('button', { className: 'lw-btn', onClick: () => onStep(step - 1) }, '上一步')
              : null,
            h(
              'button',
              {
                className: 'lw-btn lw-btn-solid',
                onClick: () => (step + 1 < GUIDE_STEPS.length ? onStep(step + 1) : onClose()),
              },
              step + 1 < GUIDE_STEPS.length ? '下一步' : '完成',
            ),
          ),
        ),
      );
    }

    const css = `
.lw-root { --lw-accent: var(--dsw-alias-accent, var(--brand, #2f6feb)); --lw-line: var(--dsw-alias-border-subtle, var(--line, rgba(15,23,42,.09))); --lw-soft: var(--dsw-alias-bg-secondary, var(--hover, rgba(15,23,42,.035))); --lw-muted: var(--dsw-alias-text-secondary, var(--ink-2, #64748b)); --lw-text: var(--dsw-alias-text-primary, var(--ink, #0f172a)); --lw-surface: var(--dsw-alias-bg-primary, var(--surface, #fff)); --lw-field: var(--dsw-alias-bg-primary, var(--field, var(--surface, #fff)));
  display:flex; flex-direction:column; height:100%; min-height:0; color:var(--lw-text); background:var(--lw-bg, var(--app-bg, var(--lw-surface))); -webkit-font-smoothing:antialiased; }
.lw-root * { box-sizing:border-box; }
.lw-utilbar { position:relative; z-index:40; flex:none; display:flex; align-items:center; gap:8px; min-height:40px; padding:7px 20px; border-bottom:1px solid var(--lw-line); background:var(--lw-surface); }
.lw-utilbar-sep { width:1px; height:16px; background:var(--lw-line); margin:0 2px; }
.lw-utilbar-note { font-size:11px; color:var(--lw-muted); white-space:nowrap; }
.lw-guide-btn { color:var(--lw-accent); }
.lw-pref-btn { font-size:11.5px; padding:5px 9px; }
.lw-pref-dot { width:9px; height:9px; flex:none; border-radius:50%; box-shadow:0 0 0 1px rgba(0,0,0,.12); }
.lw-pref-value { color:var(--lw-text); font-weight:600; max-width:128px; overflow:hidden; text-overflow:ellipsis; }
.lw-pref-menu { min-width:238px; max-height:340px; overflow:auto; }
.lw-pref-item { display:flex; align-items:center; gap:8px; width:100%; }
.lw-pref-item span:nth-child(2) { flex:1; text-align:left; overflow:hidden; text-overflow:ellipsis; }
.lw-pref-check { color:var(--lw-accent); font-weight:700; }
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
@media (max-width: 760px) { .lw-utilbar-note { display:none; } .lw-pref-value { max-width:72px; } }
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
.lw-rich-body .lw-code-lang { font:inherit; font-size:11px; padding:2px 6px; border:1px solid var(--lw-line); border-radius:6px; background:var(--lw-surface); color:var(--lw-muted); cursor:pointer; }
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
.lw-cover { position:relative; aspect-ratio:16 / 9; display:grid; place-items:center; color:#fff; font-size:30px; font-weight:650; letter-spacing:.04em; border-radius:11px 11px 0 0; overflow:hidden; }
.lw-cover-badge { position:absolute; top:0; right:0; width:44px; height:44px; background:linear-gradient(225deg, rgba(255,255,255,.96), rgba(255,255,255,.88)); clip-path:polygon(0 0, 100% 0, 100% 100%); z-index:1; }
.lw-cover-badge > i { position:absolute; left:28px; top:15px; transform:translate(-50%,-50%) rotate(45deg); font-style:normal; white-space:nowrap; font-size:10.5px; font-weight:600; letter-spacing:.06em; color:#1f2328; line-height:1; }
.lw-cover-badge-adopted { background:linear-gradient(225deg, color-mix(in srgb, var(--lw-accent) 92%, white), color-mix(in srgb, var(--lw-accent) 78%, white)); }
.lw-cover-badge-adopted > i { color:#fff; }
.lw-course-body { flex:1; display:flex; flex-direction:column; padding:13px 15px 15px; }
.lw-course-name { font-size:13.5px; font-weight:620; line-height:1.45; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; flex:1; min-width:0; }
.lw-course-titlerow { display:flex; align-items:center; gap:6px; }
.lw-more { flex:none; border:0; background:transparent; color:var(--lw-muted); font-size:15px; line-height:1; padding:3px 7px; border-radius:6px; cursor:pointer; }
.lw-more:hover { background:var(--lw-soft); color:var(--lw-text); }
.lw-menu-wrap { position:relative; flex:none; }
.lw-menu { position:absolute; right:0; top:calc(100% + 5px); z-index:30; min-width:158px; background:var(--lw-surface); border:1px solid var(--lw-line); border-radius:9px; box-shadow:0 12px 30px rgba(15,23,42,.18); padding:5px; display:flex; flex-direction:column; gap:2px; }
.lw-menu-item { text-align:left; border:0; background:transparent; font:inherit; font-size:12px; color:inherit; padding:7px 9px; border-radius:6px; cursor:pointer; white-space:nowrap; }
.lw-menu-item:hover { background:var(--lw-soft); }
.lw-menu-heading { font-size:10.5px; font-weight:600; color:var(--lw-muted); padding:7px 9px 3px; white-space:nowrap; }
.lw-menu-danger { color:#dc2626; }
.lw-menu-mask { position:fixed; inset:0; z-index:20; }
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
.lw-cover-sm { width:104px; aspect-ratio:16 / 9; border-radius:7px; font-size:15px; flex:none; }
.lw-cover-sm .lw-cover-badge { width:32px; height:32px; }
.lw-cover-sm .lw-cover-badge > i { left:20px; top:11px; font-size:8.5px; letter-spacing:.03em; }
.lw-search { width:100%; font:inherit; font-size:11.5px; color:inherit; background:transparent; border:1px solid var(--lw-line); border-radius:6px; padding:5px 8px; }
.lw-search:focus { outline:none; border-color:var(--lw-accent); }
.lw-toolbar { display:flex; align-items:center; gap:6px; padding:0 12px 8px; }
.lw-count { font-size:10.5px; color:var(--lw-muted); font-variant-numeric:tabular-nums; }
.lw-col { min-height:0; overflow:auto; padding:16px 0; }
.lw-cols > .lw-col:first-child { padding-top:6px; }
.lw-col + .lw-col { border-left:1px solid var(--lw-line); }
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
.lw-libcard-icon-btn::after { content:'✎'; position:absolute; right:-4px; bottom:-4px; width:14px; height:14px; display:grid; place-items:center; border-radius:50%; background:var(--lw-accent); color:var(--lw-surface); font-size:9px; opacity:0; transition:opacity .12s ease; }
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
.lw-qopt-label { width:18px; font-size:11.5px; color:var(--lw-muted); }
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
.lw-pv-paper { width:min(900px,100%); margin:0 auto; padding:36px 46px 30px; background:#fff; color:#1f2937; border:1px solid #d8dde5; border-radius:4px; box-shadow:0 8px 24px rgba(15,23,42,.08); font-family:"Songti SC","SimSun",serif; font-size:15px; line-height:2; }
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
.lw-chip-link { border:0; cursor:pointer; color:var(--lw-accent); background:color-mix(in srgb, var(--lw-accent) 10%, transparent); }
.lw-ctx-mask { position:fixed; inset:0; z-index:60; }
.lw-ctx { position:fixed; z-index:61; min-width:176px; padding:6px; border-radius:10px; background:var(--lw-surface); border:1px solid var(--lw-line); box-shadow:0 12px 32px rgba(15,23,42,.16); display:flex; flex-direction:column; gap:2px; }
.lw-ctx-item { text-align:left; border:0; background:transparent; font:inherit; font-size:12.5px; padding:7px 10px; border-radius:7px; cursor:pointer; color:inherit; }
.lw-ctx-item:hover:not(:disabled) { background:var(--lw-soft); }
.lw-ctx-item:disabled { opacity:.38; cursor:default; }
.lw-ctx-danger { color:#dc2626; }
.lw-ctx-sep { height:1px; background:var(--lw-line); margin:4px 2px; }
.lw-ctx-note { font-size:11px; color:var(--lw-muted); padding:6px 10px; max-width:190px; line-height:1.5; }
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
.lw-dev-toggle { border:0; background:transparent; color:var(--lw-muted); font:inherit; font-size:11px; padding:5px 8px; border-radius:6px; cursor:pointer; opacity:.75; }
.lw-dev-toggle:hover { color:var(--lw-text); background:var(--lw-soft); opacity:1; }
.lw-dev-toggle-on { color:var(--lw-accent); background:color-mix(in srgb, var(--lw-accent) 10%, transparent); opacity:1; }
.lw-dev { position:absolute; right:18px; top:56px; z-index:55; width:min(560px, calc(100% - 36px)); border:1px solid var(--lw-line); border-radius:10px; background:var(--lw-surface); box-shadow:0 16px 40px rgba(15,23,42,.16); overflow:hidden; }
.lw-dev-head { display:flex; align-items:center; gap:6px; padding:8px 10px; border-bottom:1px solid var(--lw-line); }
.lw-dev-title { font-size:11.5px; font-weight:600; color:var(--lw-muted); }
.lw-dev-close { border:0; background:transparent; font-size:16px; line-height:1; color:var(--lw-muted); cursor:pointer; padding:0 4px; }
.lw-dev-pre { margin:0; padding:10px 12px; max-height:220px; overflow:auto; font-size:11px; line-height:1.6; white-space:pre-wrap; word-break:break-word; color:var(--lw-muted); background:var(--lw-soft); }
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
.lw-mask { position:fixed; inset:0; background:rgba(15,23,42,.3); display:flex; align-items:center; justify-content:center; z-index:2147483000; }
.lw-modal { width:460px; max-width:92vw; max-height:88vh; overflow:hidden; display:flex; flex-direction:column; border-radius:12px; background:var(--lw-surface); border:1px solid var(--lw-line); box-shadow:0 24px 60px rgba(15,23,42,.26); }
.lw-modal-head { display:flex; align-items:flex-start; gap:12px; padding:14px 18px 10px; border-bottom:1px solid var(--lw-line); }
.lw-modal-head h3 { margin:0; font-size:15px; font-weight:650; }
.lw-modal-close { border:0; background:transparent; color:var(--lw-muted); font-size:20px; line-height:1; cursor:pointer; padding:2px 6px; border-radius:6px; }
.lw-modal-close:hover { background:var(--lw-soft); color:var(--lw-text); }
.lw-modal-body { flex:1; min-height:0; overflow:auto; padding:12px 18px 12px; }
.lw-modal-foot { display:flex; align-items:center; gap:10px; padding:10px 18px; border-top:1px solid var(--lw-line); }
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
.lw-btn-solid { background:var(--lw-accent); border-color:var(--lw-accent); color:#fff; font-weight:600; }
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
.lw-diag { max-width:1220px; margin:0 auto; padding:2px 4px 18px; display:flex; flex-direction:column; align-items:flex-end; gap:6px; font-size:11px; color:var(--lw-muted); opacity:.78; }
.lw-diag-row { display:flex; align-items:center; gap:8px; flex-wrap:wrap; justify-content:center; }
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
/* Workbench-only themes. They override host aliases inside the injected panel. */
.lw-root[data-lw-theme='cream'] { --lw-bg:#f4efe6; --lw-accent:#a4531c; --lw-line:#dfd2bd; --lw-soft:#eee3d2; --lw-muted:#7b6b57; --lw-text:#3a3026; --lw-surface:#fbf6ec; --lw-field:#fffaf1; color-scheme:light; }
.lw-root[data-lw-theme='claude'] { --lw-bg:#f6f1e8; --lw-accent:#b4532a; --lw-line:#e4d6c4; --lw-soft:#eee2d2; --lw-muted:#806b5b; --lw-text:#3e312a; --lw-surface:#fffaf2; --lw-field:#fffdf8; color-scheme:light; }
.lw-root[data-lw-theme='bit8'] { --lw-bg:#0b1220; --lw-accent:#45e08a; --lw-line:#26364f; --lw-soft:#152338; --lw-muted:#8fb2c9; --lw-text:#d7fbe9; --lw-surface:#0f1b2d; --lw-field:#0c1728; color-scheme:dark; }
.lw-root[data-lw-theme='mint'] { --lw-bg:#eef8f4; --lw-accent:#0f8f70; --lw-line:#cfe5da; --lw-soft:#e2f2ea; --lw-muted:#52796c; --lw-text:#173b31; --lw-surface:#fbfffd; --lw-field:#ffffff; color-scheme:light; }
.lw-root[data-lw-theme='glass'] { --lw-bg:#eef3fb; --lw-accent:#4f6edb; --lw-line:#d7e0f2; --lw-soft:#e7edfa; --lw-muted:#647293; --lw-text:#1f2b45; --lw-surface:rgba(255,255,255,.86); --lw-field:rgba(255,255,255,.92); color-scheme:light; }
.lw-root[data-lw-theme='eink'] { --lw-bg:#e8e9e5; --lw-accent:#1f2937; --lw-line:#c9ccc4; --lw-soft:#ddded9; --lw-muted:#5f665f; --lw-text:#1c211d; --lw-surface:#f7f8f4; --lw-field:#fffefa; color-scheme:light; }
.lw-root[data-lw-theme='blueprint'] { --lw-bg:#0b2545; --lw-accent:#67d4ff; --lw-line:#245584; --lw-soft:#123762; --lw-muted:#9bc5e8; --lw-text:#e2f3ff; --lw-surface:#0f2d52; --lw-field:#0b2441; color-scheme:dark; }
.lw-root[data-lw-theme='riso'] { --lw-bg:#fff4f1; --lw-accent:#d62f52; --lw-line:#efc9cd; --lw-soft:#ffe3e4; --lw-muted:#905766; --lw-text:#4d2632; --lw-surface:#fffaf8; --lw-field:#fffdfc; color-scheme:light; }
.lw-root[data-lw-theme='mica'] { --lw-bg:#f5f2fb; --lw-accent:#7158c7; --lw-line:#ddd5ef; --lw-soft:#ece6f8; --lw-muted:#6f648c; --lw-text:#30284a; --lw-surface:#fdfbff; --lw-field:#ffffff; color-scheme:light; }
.lw-root[data-lw-theme='song'] { --lw-bg:#fff7f2; --lw-accent:#b23a2b; --lw-line:#ead4c8; --lw-soft:#f8e8dd; --lw-muted:#8a6a5f; --lw-text:#4a2f28; --lw-surface:#fffdf9; --lw-field:#fffefa; color-scheme:light; }
.lw-root[data-lw-theme='aqua'] { --lw-bg:#ebf9fc; --lw-accent:#0284b9; --lw-line:#c8e7ef; --lw-soft:#ddf2f7; --lw-muted:#517c88; --lw-text:#16424d; --lw-surface:#fbfeff; --lw-field:#ffffff; color-scheme:light; }
.lw-root[data-lw-theme='gazette'] { --lw-bg:#f1efe8; --lw-accent:#8a5a00; --lw-line:#d2cdbf; --lw-soft:#e7e3d8; --lw-muted:#6f6a5e; --lw-text:#26241f; --lw-surface:#fbfaf5; --lw-field:#fffefa; color-scheme:light; }
.lw-root[data-lw-theme='bit8'] *, .lw-root[data-lw-theme='blueprint'] * { text-shadow:none; }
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
.lw-batch-mask { top:max(env(titlebar-area-height, 0px), 36px); }
/* Paper preview dialog — dedicated mask class, leave the native titlebar clickable */
.lw-preview-mask { top:max(env(titlebar-area-height, 0px), 36px); }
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
`;

    function useStyles() {
      useEffect(() => {
        const el = document.createElement('style');
        el.setAttribute('data-lw', '1');
        el.textContent = css;
        document.head.appendChild(el);
        const katexEl = document.createElement('style');
        katexEl.setAttribute('data-lw-katex', '1');
        katexEl.textContent = KATEX_CSS;
        document.head.appendChild(katexEl);
        return () => { el.remove(); katexEl.remove(); };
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
      // The right-hand breadcrumb uses the same live ordinals as the tree.
      // `skipSelf` leaves out the current node so the breadcrumb (ancestors)
      // and the big heading (current node) don't repeat the same title.
      const ordinals = numbers ?? nodeNumbers(nodes ?? []);
      for (const node of nodes || []) {
        const next = [...trail, numberedLabel(node.title, ordinals.get(node.id) ?? '')];
        if (node.id === id) return (skipSelf ? trail : next).join(' / ');
        const hit = pathTitles(node.children, id, next, ordinals, skipSelf);
        if (hit) return hit;
      }
      return '';
    };

    /** Format hours cleanly so split shares like 1.5 never show long float tails. */
    const formatHours = (value) => {
      const rounded = Math.round((Number(value) || 0) * 10) / 10;
      return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(1);
    };

    const relativeTime = (iso) => {
      if (!iso) return '';
      const diff = Date.now() - new Date(iso).getTime();
      if (!Number.isFinite(diff) || diff < 0) return '';
      const mins = Math.floor(diff / 60000);
      if (mins < 1) return '刚刚';
      if (mins < 60) return `${mins} 分钟前`;
      const hours = Math.floor(mins / 60);
      if (hours < 24) return `${hours} 小时前`;
      return `${Math.floor(hours / 24)} 天前`;
    };

    /** The mark: a monochrome mask tinted with currentColor, so it matches host icons. */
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
            h('feComposite', { in: 'ink', in2: 'SourceGraphic', operator: 'in' }),
          ),
        ),
        h('image', { href: PODIUM_LOGO, width: 256, height: 256, filter: 'url(#podium-tint-mark)' }),
      );
    }

    /**
     * Colour-coded file-type icons: a brand-coloured document with an
     * abbreviation, so a glance tells Word / PDF / Excel / PPT apart.
     * Keys mirror the extra entries in LIBRARY_FOLDER_ICONS in lib/service.js.
     */
    const FILE_TYPE_ICONS = {
      word: { abbr: 'W', color: '#2b579a', label: 'Word 文档' },
      pdf: { abbr: 'PDF', color: '#d24726', label: 'PDF 文档' },
      excel: { abbr: 'X', color: '#217346', label: 'Excel 表格' },
      ppt: { abbr: 'P', color: '#c43e1c', label: 'PPT 演示' },
      txt: { abbr: 'T', color: '#5b6573', label: '纯文本' },
      zip: { abbr: 'ZIP', color: '#a67c00', label: '压缩包' },
    };

    /** Icons a library folder can show, with labels for the picker. Keys mirror LIBRARY_FOLDER_ICONS in lib/service.js. */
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
      { key: 'zip', label: '压缩包' },
    ];

    /** Thin line icons for the material library; inherit currentColor. */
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
            style: { display: 'block', flex: 'none' },
          },
          h('path', {
            d: 'M5 2.5H14L20.5 8V19A2.5 2.5 0 0 1 18 21.5H5A2.5 2.5 0 0 1 2.5 19V5A2.5 2.5 0 0 1 5 2.5Z',
            fill: fileType.color,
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
              'font-family': 'system-ui, -apple-system, Segoe UI, Arial, sans-serif',
            },
            abbreviation,
          ),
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
          style: { display: 'block', flex: 'none' },
        },
        h('path', { d: shapes[name] ?? shapes.folder }),
      );
    }

    /** Shared icon picker for library categories (used by the library tree and the overview cards). */
    function IconPicker({ name, icon, onPick, onClose }) {
      return h(
        'div',
        { className: 'lw-mask', onMouseDown: onClose },
        h(
          'div',
          {
            className: 'lw-modal lw-icon-picker',
            onMouseDown: (event) => event.stopPropagation(),
            onClick: (event) => event.stopPropagation(),
          },
          h(
            'div',
            { className: 'lw-modal-head' },
            h(
              'div',
              null,
              h('div', { className: 'lw-mid-title' }, name ? `为「${name}」选图标` : '选择图标'),
              h('div', { className: 'lw-count' }, '选一个图标代表这个分类，方便在目录和总览里辨认。'),
            ),
            h('button', { className: 'lw-btn lw-btn-ghost', onClick: onClose }, '关闭'),
          ),
          h(
            'div',
            { className: 'lw-icon-grid' },
            FOLDER_ICONS.map((item) =>
              h(
                'button',
                {
                  key: item.key,
                  className: `lw-icon-option ${icon === item.key ? 'lw-icon-option-on' : ''}`,
                  title: item.label,
                  onClick: () => onPick(item.key),
                },
                h('span', { className: 'lw-icon-option-mark' }, h(LibIcon, { name: item.key, size: 30 })),
                h('span', { className: 'lw-icon-option-label' }, item.label),
              ),
            ),
          ),
        ),
      );
    }

    function Resizer({ className, style, onStart, onLive, onDone }) {
      const drag = React.useRef(null);
      return h('div', {
        className: `lw-resizer ${className ?? ''}`,
        style,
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
          try { event.currentTarget.releasePointerCapture(event.pointerId); } catch { /* ignore */ }
          event.currentTarget.classList.remove('lw-resizer-active');
          onDone?.(width);
        },
      });
    }

    function buildTreeRows(nodes, out = [], depth = 0, numbers = null) {
      // The numeral is derived from the current sibling position on every render.
      // It is never written into the node's title, so moving, adding or removing
      // a node renumbers the visible tree without destroying a teacher's names.
      const ordinals = numbers ?? nodeNumbers(nodes);
      for (const node of nodes || []) {
        out.push({ node, depth, number: ordinals.get(node.id) ?? '' });
        buildTreeRows(node.children, out, depth + 1, ordinals);
      }
      return out;
    }

    /** Touching an undeclared sub-service throws; keep the probe guarded. */
    const hasCommandChannel = (ctx) => {
      try {
        return typeof ctx?.remote?.commands?.execute === 'function';
      } catch {
        return false;
      }
    };

    /** Save a library file where the teacher chooses, from either library view. */
    const saveAssetToDisk = async (call, asset, onNotice) => {
      const tell = (text, path) => onNotice?.({ text, ...(path ? { path } : {}) });
      tell('正在打开另存为…');
      const watchdog = setTimeout(() => {
        tell('另存为窗口可能被挡住：请在任务栏找一下「另存为」对话框');
      }, 30000);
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

    function Workbench({ ctx }) {
      useStyles();
      const [prefs, setPrefs] = useState(readPreferences);
      const savePrefs = (patch) => {
        const next = { ...prefs, ...patch };
        setPrefs(next);
        try {
          localStorage.setItem(PREF_KEY, JSON.stringify(next));
        } catch {
          /* appearance is a convenience, never a requirement */
        }
      };
      const [prefMenu, setPrefMenu] = useState(null);
      const [guideOpen, setGuideOpen] = useState(false);
      const [guideStep, setGuideStep] = useState(0);
      const [sessionId, setSessionId] = useState(null);
      const [packs, setPacks] = useState([]);
      const [courses, setCourses] = useState([]);
      const [course, setCourse] = useState(null);
      const courseRef = useRef(null);
      const writeQueue = useRef(Promise.resolve());
      const [pack, setPack] = useState(null);
      const [progress, setProgress] = useState(null);
      const [nodeId, setNodeId] = useState(null);
      const [artifactId, setArtifactId] = useState(null);
      const [error, setError] = useState(null);
      const [busy, setBusy] = useState(false);
      const [creating, setCreating] = useState(false);
      const [diag, setDiag] = useState('');
      const [collapsed, setCollapsed] = useState(() => {        try {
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
      const [assetsMode, setAssetsMode] = useState(false);
      const [templatesMode, setTemplatesMode] = useState(false);
      const [templates, setTemplates] = useState([]);
      const [templateFolders, setTemplateFolders] = useState([]);
      const [homeworkMode, setHomeworkMode] = useState(false);
      const [examMode, setExamMode] = useState(false);
      const [nodeMenu, setNodeMenu] = useState(null);
      const [trashMode, setTrashMode] = useState(false);
      const [versionsMode, setVersionsMode] = useState(false);
      const [importOpen, setImportOpen] = useState(false);
      const [boardOpen, setBoardOpen] = useState(false);
      const [previewOpen, setPreviewOpen] = useState(false);
      const [packHint, setPackHint] = useState('');
      // set when the open course came from a package: { teacher, source, id }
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

      // Error banners can be dismissed and clear themselves after a while.
      useEffect(() => {
        if (!error) return undefined;
        const timer = setTimeout(() => setError(null), 8000);
        return () => clearTimeout(timer);
      }, [error]);

      useEffect(() => {
        // The scope adapter's current binding source carries either a
        // `getSnapshot()` or a plain `value`, depending on the Harness build.
        // Both are read; anything unrecognised leaves the panel on its
        // guidance state instead of throwing.
        const pick = (snapshot) => {
          const id = snapshot?.key ?? snapshot?.id ?? snapshot?.sessionId;
          return typeof id === 'string' && id.length > 0 ? id : null;
        };
        const read = () => {
          const source = ctx?.uiSession?.adapter?.current;
          if (!source) {
            setSessionId(null);
            return;
          }
          setSessionId(pick(typeof source.getSnapshot === 'function' ? source.getSnapshot() : source.value));
        };
        read();
        const timer = setTimeout(read, 700);
        const unsubscribe = ctx?.uiSession?.adapter?.current?.subscribe?.(read);
        return () => {
          clearTimeout(timer);
          if (typeof unsubscribe === 'function') unsubscribe();
        };
      }, [ctx]);

      const call = useCallback(
        async (action, payload) => {
          // `commands` is a declared sub-service of `remote`; touching an
          // undeclared sub-service throws in the host's service proxy, so the
          // whole access sits behind a guard as well as the inject list.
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
            // The wire response is a RemoteResult envelope:
            //   { ok: true, value: { commandId, result: { kind, text } } }
            // A bare execution is also accepted so a shape change is not fatal.
            const enveloped = execution?.value ?? execution;
            const result = enveloped?.result ?? enveloped;
            if (result && typeof result.text === 'string') {
              try {
                return JSON.parse(result.text);
              } catch {
                return { ok: result.kind !== 'error', data: result.text, message: result.text };
              }
            }
            if (result && typeof result === 'object' && 'ok' in result) return result;
            return {
              ok: false,
              code: 'bad-result',
              message: `后台返回了无法识别的结果：${String(JSON.stringify(execution)).slice(0, 300)}`,
            };
          } catch (failure) {
            return { ok: false, code: 'transport-failed', message: `调用后台失败：${failure?.message ?? String(failure)}` };
          }
        },
        [ctx, sessionId],
      );

      const openCourse = useCallback(
        async (courseId) => {
          const result = await call('get', { courseId });
          if (!result.ok) {
            setError(result.message ?? '读取课程失败');
            return;
          }
          const next = result.data.course;
          setImportedInfo(null);
          courseRef.current = next;
          setCourse(next);
          setPack(result.data.pack);
          setActiveClassId((current) =>
            current && (next.teachingClasses ?? []).some((item) => item.id === current) ? current : null,
          );
          // Reloading after a write must not yank the reader out of the field
          // they were typing in: a selection survives as long as it still exists.
          setNodeId((current) => (current && findNode(next.nodes ?? [], current) ? current : null));
          setArtifactId((current) =>
            current && (next.artifacts ?? []).some((item) => item.id === current) ? current : null,
          );
          const done = await call('progress', { courseId });
          setProgress(done.ok ? done.data : null);
          setMissingFileIds(result.data.missingFileIds ?? []);
          // Keep the gallery summaries (material count, document fill ratio) in step
          // with the course that was just edited.
          const listed = await call('list', {});
          if (listed.ok && Array.isArray(listed.data)) setCourses(listed.data);
        },
        [call],
      );

      /** Open a course package with the same view used for my own courses. */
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
            source: item.importedFrom ?? '',
          });
          setNodeId(null);
          setArtifactId(null);
          const pack = next.packId ? await call('pack', { packId: next.packId }) : null;
          setPack(pack?.ok ? pack.data : null);
          setProgress(null);
        },
        [call],
      );

      const bootstrap = useCallback(async () => {
        setBusy(true);
        setError(null);
        const [packList, courseList] = await Promise.all([call('packs', {}), call('list', {})]);
        // The command result is parsed from text, so nothing about its shape is
        // guaranteed: normalise to arrays and keep the raw payload for the
        // diagnostics strip when it is not what we expect.
        const packsData = Array.isArray(packList?.data) ? packList.data : [];
        setPacks(packsData);
        if (!packList?.ok || !Array.isArray(packList?.data)) {
          setDiag((current) => current || `packs 返回异常：${JSON.stringify(packList).slice(0, 400)}`);
        }
        const list = Array.isArray(courseList?.data) ? courseList.data : [];
        setCourses(list);
        if (!courseList?.ok) setError(courseList?.message ?? '读取课程列表失败');
        else if (!Array.isArray(courseList?.data)) {
          setDiag(`list 返回异常：${JSON.stringify(courseList).slice(0, 400)}`);
        }
        setBusy(false);
      }, [call]);

      useEffect(() => {
        if (sessionId) void bootstrap();
      }, [sessionId]);

      /** Copy a package into my own course list, keeping its origin on the record. */
      const adoptPackage = useCallback(
        async (item) => {
          const result = await call('importedadopt', { importedId: item.id });
          if (!result.ok) {
            setError(result.message ?? '采用失败');
            return;
          }
          setNotice({
            text: result.data.alreadyAdopted
              ? `这门课这个学期已经采用过了，已为你打开原来的「${result.data.name}」，没有重复新建。`
              : `已采用为我的课：${result.data.name}（来源：${result.data.origin?.teacher || '未署名'}）`,
          });
          setImportedInfo(null);
          await bootstrap();
          await openCourse(result.data.courseId);
        },
        [call, bootstrap, openCourse],
      );

      const mutateRaw = useCallback(
        (action, payload) => {
          const run = async () => {
            const current = courseRef.current;
            if (!current) return null;
            setError(null);
            setBusy(true);
            try {
              const result = await call(action, {
                courseId: current.id,
                baseRevision: current.revision,
                ...payload,
              });
              if (!result.ok) {
                if (result.code === 'revision-conflict') {
                  setError('这份内容刚在别处被改动过，已重新载入最新版本。');
                  await openCourse(current.id);
                } else {
                  setError(result.message ?? '操作没有成功');
                }
                return null;
              }
              // Keep the ref ahead of React so the next queued write uses the
              // revision that was just committed, not the render snapshot.
              courseRef.current = result.data ?? current;
              await openCourse(current.id);
              return result.data;
            } finally {
              setBusy(false);
            }
          };
          const queued = writeQueue.current.then(run, run);
          writeQueue.current = queued.catch(() => null);
          return queued;
        },
        [call, openCourse],
      );

      // A package is read-only: route every write through a notice instead of the host.
      const mutate = useCallback(
        async (action, payload) => {
          if (!importedInfo) return mutateRaw(action, payload);
          setNotice({ text: '这是别人共享的课程包，只能查看，不能修改' });
          return null;
        },
        [importedInfo, mutateRaw],
      );

      // Media bytes come through the read-only workspace file remote; the panel
      // turns them into blob URLs so pictures and clips render inline.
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
        [ctx, sessionId],
      );

      const addMedia = useCallback(
        (target) => {
          setDialog({
            title: '插入媒体',
            hint: '填本机文件的完整路径；图片会直接显示，音频和视频带播放器。',
            fields: [
              { key: 'path', label: '文件路径', placeholder: 'G:\\教学课件库\\…\\图.png' },
              { key: 'caption', label: '说明（可选）' },
            ],
            confirm: '插入',
            onSubmit: (values) => {
              const path = (values.path ?? '').trim();
              if (!path) return;
              const media = [...(target.media ?? []), { kind: mediaKind(path), path, caption: (values.caption ?? '').trim() }];
              void mutate('node', { op: 'update', nodeId: target.id, patch: { media } });
            },
          });
        },
        [mutate],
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
                ...(target.media ?? []),
                { kind: mediaKind(file.name), path: result.data.path, caption: '' },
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
        [call, course, mutate],
      );

      const convertImport = useCallback(
        async (file) => {
          const name = file?.name ?? '';
          const ext = name.slice(name.lastIndexOf('.') + 1).toLowerCase();
          const clean = (html) => sanitizeRichHtml(html);
          try {
            if (ext === 'md' || ext === 'markdown') return clean(marked.parse(await file.text()));
            if (ext === 'txt') return textToHtml(await file.text());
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
        [call],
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
        [call, course],
      );

      const removeMedia = useCallback(
        (target, index) => {
          const media = (target.media ?? []).filter((_, position) => position !== index);
          void mutate('node', { op: 'update', nodeId: target.id, patch: { media } });
        },
        [mutate],
      );
      // The new-course entry stays clickable even before packs load: it fetches
      // them on demand and explains the failure instead of sitting greyed out.
      // It reads the state itself — `packList` is derived further down this
      // component and would be in its temporal dead zone here.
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

      const loadAssets = useCallback(async () => {
        if (!course) return;
        const result = await call('library', { courseId: course.id });
        if (result.ok) {
          setAssets(Array.isArray(result.data?.files) ? result.data.files : []);
          setLibraryFolders(Array.isArray(result.data?.folders) ? result.data.folders : []);
        }
      }, [call, course]);

      const refreshCourses = useCallback(async () => {
        const result = await call('list', {});
        if (result.ok && Array.isArray(result.data)) setCourses(result.data);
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
          },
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
        [call, loadAssets, refreshCourses],
      );

      const onFolderAdd = useCallback(
        (name) => libraryAction('libraryfolderadd', { courseId: course?.id, name }),
        [libraryAction, course],
      );
      const onFolderRename = useCallback(
        (folderId, name) => libraryAction('libraryfolderrename', { courseId: course?.id, folderId, name }),
        [libraryAction, course],
      );
      const onFolderIcon = useCallback(
        (folderId, icon) => libraryAction('libraryfoldericon', { courseId: course?.id, folderId, icon }),
        [libraryAction, course],
      );
      const onFolderDelete = useCallback(
        (folderId) => libraryAction('libraryfolderdelete', { courseId: course?.id, folderId }),
        [libraryAction, course],
      );
      const onFolderMove = useCallback(
        (folderId, direction) => libraryAction('libraryfoldermove', { courseId: course?.id, folderId, direction }),
        [libraryAction, course],
      );
      const onRenameAsset = useCallback((asset, name) => libraryAction('libraryrename', { path: asset.path, name }), [libraryAction]);
      const onMoveAssets = useCallback((paths, folderId) => libraryAction('librarymove', { paths, folderId }), [libraryAction]);
      const onCopyAssets = useCallback((paths, folderId) => libraryAction('librarycopy', { paths, folderId }), [libraryAction]);

      const uploadAssets = useCallback(() => {
        const input = document.createElement('input');
        input.type = 'file';
        input.multiple = true;
        input.onchange = async () => {
          const files = Array.from(input.files ?? []);
          if (files.length === 0) return;
          setBusy(true);
          try {
            for (const file of files) {
              const base64 = await fileToBase64(file);
              const result = await call('mediaimport', { courseId: course?.id, fileName: file.name, base64 });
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
      }, [call, course, loadAssets, refreshCourses]);

      const loadTemplates = useCallback(async () => {
        const result = await call('templates');
        if (result.ok) {
          setTemplates(Array.isArray(result.data?.files) ? result.data.files : []);
          setTemplateFolders(Array.isArray(result.data?.folders) ? result.data.folders : []);
        }
      }, [call]);

      const templateAction = useCallback(
        async (action, payload) => {
          const result = await call(action, payload);
          if (!result.ok) setNotice({ text: `操作失败：${result.message ?? result.code}` });
          await loadTemplates();
        },
        [call, loadTemplates],
      );

      const uploadTemplates = useCallback(() => {
        const input = document.createElement('input');
        input.type = 'file';
        input.multiple = true;
        input.accept = '.doc,.docx,.pdf,.ppt,.pptx,.xls,.xlsx,.txt';
        input.onchange = async () => {
          const files = Array.from(input.files ?? []);
          if (files.length === 0) return;
          setBusy(true);
          try {
            for (const file of files) {
              const base64 = await fileToBase64(file);
              const result = await call('templateimport', { fileName: file.name, base64 });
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
      }, [call, loadTemplates]);

      // File-first course documents: upload into the same media folder as the
      // library, then link that file onto the document slot.
      const uploadDocFile = useCallback(
        (definition) => {
          if (importedInfo) {
            setNotice({ text: '这是别人共享的课程包，只能查看，不能修改' });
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
        [call, course, mutate, loadAssets, importedInfo],
      );

      const deleteAsset = useCallback(
        async (asset) => {
          const result = await call('assetdelete', { path: asset.path });
          if (!result.ok) {
            setError(result.message ?? '删除失败');
            return;
          }
          // The server clears document links that pointed at this file, so the
          // open course (and the gallery summaries) must be reloaded as well.
          if (course?.id) await openCourse(course.id);
          await loadAssets();
        },
        [call, course, loadAssets, openCourse],
      );

      // The overview shows the material count, so load it as soon as a course opens.
      useEffect(() => {
        if (course?.id) void loadAssets();
        // eslint-disable-next-line react-hooks/exhaustive-deps
      }, [course?.id]);

      const saveOutlineDraft = useCallback(
        async (text) => {
          if (!course) return;
          const result = await call('outlinedraft', { courseId: course.id, text, source: 'manual', baseRevision: course.revision });
          if (!result.ok) {
            setError(result.message ?? '保存草稿失败');
            return;
          }
          await openCourse(course.id);
          setNotice({ text: text?.trim() ? '目录已存为草稿，确认后再生成骨架' : '目录草稿已丢弃' });
        },
        [call, course, openCourse],
      );

      const openDraft = () => {
        if (!course?.outlineDraft) return;
        setDialog({
          title: '目录草稿（待确认）',
          hint: `来自${course.outlineDraft.source === 'photo' ? '拍照识别' : '手动录入'} · ${relativeTime(course.outlineDraft.savedAt)}。改完再生成骨架。`,
          columns: 1,
          fields: [
            { key: 'text', label: '目录文字（可编辑）', multiline: true, rows: 14, value: course.outlineDraft.text },
          ],
          confirm: '生成骨架',
          extras: [
            { label: '存为草稿', onClick: (values) => void saveOutlineDraft(values.text) },
            { label: '丢弃草稿', danger: true, onClick: () => void saveOutlineDraft('') },
          ],
          onSubmit: (values) =>
            void (async () => {
              const result = await call('outlineimport', {
                courseId: course.id,
                text: values.text,
                clearDraft: true,
                replace: false,
                baseRevision: course.revision,
              });
              if (!result.ok) {
                setError(result.message ?? '生成骨架失败');
                return;
              }
              await openCourse(course.id);
              setNotice({ text: '已按目录草稿生成骨架' });
            })(),
        });
      };

      const importFromDraft = useCallback(async () => {        if (!course) return;
        const result = await call('outlineimport', {
          courseId: course.id,
          fromDraft: true,
          replace: false,
          baseRevision: course.revision,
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
              placeholder: '第1章 C语言概述\n1.1 学习目标\n1.2 C语言简介\n第2章 数据类型',
            },
            {
              key: 'replace',
              label: '与现有骨架的关系',
              value: 'append',
              choices: [
                { value: 'append', label: '追加到现有节点后面' },
                { value: 'replace', label: '清空并覆盖现有骨架' },
              ],
            },
          ],
          confirm: '生成骨架',
          extras: [
            {
              label: '先存为草稿',
              onClick: (values) => void saveOutlineDraft(values.text),
            },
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
                baseRevision: course.revision,
              });
              if (!result.ok) {
                setError(result.message ?? '生成骨架失败');
                return;
              }
              await openCourse(course.id);
              setNotice({ text: '目录已导入，左侧骨架已更新' });
            })();
          },
        });
      };

      const togglePin = useCallback(
        async (entry) => {
          const result = await call('update', {
            courseId: entry.id,
            patch: { pinned: !entry.pinned },
            baseRevision: entry.revision,
          });
          if (!result.ok) {
            setError(result.message ?? '置顶失败');
            return;
          }
          await refreshCourses();
        },
        [call, refreshCourses],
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
              { key: 'level', label: '面向层次', value: entry.level ?? '', options: ['', '本科', '高职', '中职', '研究生', '企业'] },
              { key: 'term', label: '选择学期', value: entry.term ?? '', options: semesterOptions() },
              { key: 'credits', label: '学分', value: entry.credits ?? '' },
            ],
            confirm: '保存',
            onSubmit: (values) => {
              void (async () => {
                const result = await call('update', {
                  courseId: entry.id,
                  patch: { fields: values },
                  baseRevision: entry.revision,
                });
                if (!result.ok) {
                  setError(result.message ?? '保存失败');
                  return;
                }
                await refreshCourses();
              })();
            },
          });
        },
        [call, refreshCourses],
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
            },
          });
        },
        [call, course, refreshCourses],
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
        [call, loadVersions],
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
            const revision = fresh.ok ? fresh.data.course.revision : undefined;
            const result = await call('versionrestore', {
              courseId: versionsFor.id,
              versionId: item.id,
              baseRevision: revision,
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
        [call, versionsFor, loadVersions, refreshCourses],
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
        [call, versionsFor, loadVersions],
      );

      const backupOneCourse = useCallback(
        (entry, studentEdition = false) => {
          setDialog({
            title: studentEdition ? '导出学生版课程包' : '导出课程包',
            hint: studentEdition
              ? `「${entry.name}」会导出成加密的学生版 .dshbak 课程包：保留教材结构、正文、附件与练习题，但会彻底剥离题库的答案、解析、评分点与知识点，也不含班级进度、作业布置与考试安排。学生导入后只能看教材、做练习，无法查看教师版答案；恢复或导入时需输入同一密码。`
              : `「${entry.name}」会导出成加密的 .dshbak 课程包（含教材结构、正文、附件与变更日志；不含班级进度、作业布置与考试安排），恢复或导入时需输入同一密码。`,
            fields: [
              { key: 'password', label: '加密密码', type: 'password', placeholder: '必须设置密码（必填）' },
            ],
            confirm: '导出并加密',
            onSubmit: (values) => {
              const password = String(values.password ?? '');
              if (!password.trim()) {
                setError('课程包必须设置加密密码');
                return;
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
                  const ch = d.changes ?? { added: 0, updated: 0, removed: 0 };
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
                    setTimeout(() => URL.revokeObjectURL(url), 4000);
                  }
                  setNotice({
                    text: `已导出加密${studentEdition ? '学生版' : ''}课程包「${entry.name}」· v${d.version} · 新增 ${ch.added} · 修改 ${ch.updated} · 删除 ${ch.removed} · ${Math.round(d.bytes / 1024)} KB · ${d.path}（已加密，恢复/导入时需密码）`,
                    path: d.path,
                  });
                } finally {
                  setBusy(false);
                }
              })();
            },
          });
        },
        [call],
      );

      const doHomeworkExport = (assignment, mode, format = 'docx', record = null, targetDir = '', withBytes = false, pick = false, examId = '') => {
        setNotice({ text: '正在生成文档…' });
        const watchdog = setTimeout(() => {
          setNotice({ text: '导出窗口可能被挡住：请在任务栏找一下「导出到」对话框' });
        }, 30000);
        void (async () => {
          try {
            const result = await call('homeworkexport', {
              courseId: course.id,
              libraryId: assignment.id,
              homeworkId: record?.id ?? undefined,
              examId: String(examId || '').trim() || undefined,
              mode,
              format,
              targetDir: String(targetDir || '').trim() || undefined,
              withBytes,
              pick,
            });
            if (!result.ok) {
              const reason = result.message ?? '导出失败';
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
              setTimeout(() => URL.revokeObjectURL(url), 4000);
              setNotice({
                text: `已生成${mode === 'teacher' ? '教师版' : '学生版'}（${label}）${result.data.fileName}`,
              });
              return;
            }
            setNotice({
              text: `已导出${mode === 'teacher' ? '教师版' : '学生版'}（${label}）：${result.data.path}`,
              path: result.data.path,
            });
            void call('reveal', { path: result.data.path, mode: 'folder' });
          } catch (error) {
            setNotice({ text: `导出失败：${error?.message ?? error}` });
          } finally {
            clearTimeout(watchdog);
          }
        })();
      };

      const openBackup = useCallback(() => {
        // The gallery's top banners sit underneath the modal mask; clear them so
        // stale notices never peek out from behind the backup window.
        setError(null);
        setNotice(null);
        setImportOpen(true);
      }, []);

      const saveAssetAs = useCallback(
        (asset) => saveAssetToDisk(call, asset, setNotice),
        [call],
      );

      const doBackup = useCallback(
        async ({ includeMedia, courseIds, password }) => {
          if (!password || !String(password).trim()) {
            return { ok: false, code: 'password-required', message: '备份压缩包必须设置加密密码' };
          }
          setBusy(true);
          setPackHint('正在收集课程与附件…');
          const stage1 = setTimeout(() => setPackHint('正在打包压缩…'), 900);
          const stage2 = setTimeout(() => setPackHint(password ? '正在加密备份…' : '正在准备下载…'), 4000);
          try {
            const result = await call('backup', {
              includeMedia,
              includeExports: false,
              withBytes: true,
              courseIds,
              password: password || undefined,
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
              setTimeout(() => URL.revokeObjectURL(url), 4000);
              setNotice({
                text: `已打包 ${data.files} 个文件（${Math.round(data.bytes / 1024)} KB）${data.fileName}${data.encrypted ? '（已加密，恢复时需密码）' : ''}，请在「另存为」里选择保存位置`,
                path: data.path,
              });
            } else {
              setNotice({
                text: `已打包 ${data.files} 个文件（${Math.round(data.bytes / 1024)} KB）：${data.path}`,
                path: data.path,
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
        [call],
      );

      const doImport = useCallback(
        async ({ fileName, archiveBase64, mode, password }) => {
          setBusy(true);
          setPackHint(password ? '正在解密并解包…' : '正在解包并合并课程…');
          try {
            const result = await call('restorebackup', {
              fileName,
              archiveBase64,
              mode,
              password: password || undefined,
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
        [call, refreshCourses],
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
        [call, refreshCourses],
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
        [call],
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
        [call, openCourse],
      );

      const rows = useMemo(() => buildTreeRows(course?.nodes ?? []), [course]);
      const teachingClasses = useMemo(
        () => (Array.isArray(course?.teachingClasses) ? course.teachingClasses : []),
        [course],
      );
      const progressMetrics = useMemo(() => sequenceMetrics(course?.nodes ?? []), [course]);
      const classStates = useMemo(
        () =>
          teachingClasses.map((cls, index) => ({
            cls,
            color: CLASS_COLORS[index % CLASS_COLORS.length],
            progress: classProgress(course?.nodes ?? [], cls.currentNodeId, progressMetrics),
          })),
        [teachingClasses, progressMetrics, course],
      );
      const nodeLabels = useMemo(
        () => new Map(rows.map(({ node: item, number }) => [item.id, numberedLabel(item.title, number)])),
        [rows],
      );
      const activeClass = activeClassId ? classStates.find((item) => item.cls.id === activeClassId) ?? null : null;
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
          /* storage is a convenience, never a requirement */
        }
      }, [collapsed]);

      useEffect(() => {
        const timer = setTimeout(() => {
          try {
            localStorage.setItem('lw.widths.v2', JSON.stringify(layoutWidths));
          } catch {
            /* widths are a convenience, never a requirement */
          }
        }, 200);
        return () => clearTimeout(timer);
      }, [layoutWidths]);

      useEffect(() => {
        try {
          localStorage.setItem('lw.collapsedSides.v2', JSON.stringify({ tree: treeCollapsed, dir: dirCollapsed }));
        } catch {
          /* collapse state is a convenience, never a requirement */
        }
      }, [treeCollapsed, dirCollapsed]);

      useEffect(() => {
        try {
          localStorage.setItem(PREF_KEY, JSON.stringify(prefs));
        } catch {
          /* appearance is a convenience, never a requirement */
        }
      }, [prefs]);

      useEffect(() => {
        if (!prefs.guideSeen) setGuideOpen(true);
      }, [prefs.guideSeen]);

      const setDirWidth = (delta) =>
        setLayoutWidths((current) => ({ ...current, dir: Math.max(150, Math.min(360, current.dir + delta)) }));

      // Collapsed branches are skipped while walking; a search overrides the
      // collapsed state so a match is always visible.
      const visibleRows = useMemo(() => {
        if (!course) return [];
        const needle = query.trim().toLowerCase();
        if (needle) {
          return rows.filter(({ node: item, number }) => (item.title || '').toLowerCase().includes(needle) || String(number).includes(needle));
        }
        const out = [];
        // Rebuild visibility from the raw tree, but keep the number already
        // computed by buildTreeRows so the badge survives collapsed branches.
        const numbers = new Map(rows.map(({ node: item, number }) => [item.id, number]));
        const walk = (list, depth) => {
          for (const item of list ?? []) {
            out.push({ node: item, depth, number: numbers.get(item.id) ?? '' });
            if (!collapsed[item.id]) walk(item.children, depth + 1);
          }
        };
        walk(course.nodes, 0);
        return out;
      }, [course, rows, query, collapsed]);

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
          // Selecting a node (including via "去上课" from the progress panel)
          // must reveal the chapter tree, never leave it folded as on 总览.
          setTreeCollapsed(false);
          // Selecting a node always lands on that node's editor, never a top-level panel.
          setAssetsMode(false);
          setTemplatesMode(false);
          setHomeworkMode(false);
          setExamMode(false);
          // Reveal the node: expand every ancestor on the way down.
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
        [course],
      );
      const node = course ? findNode(course.nodes, nodeId) : null;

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
                { value: 'course', label: '整本教材' },
              ],
            },
            {
              key: 'targetDir',
              label: '保存到（留空 = 默认导出目录）',
              value: '',
              placeholder: '例如 D:\\作业\\第7周',
            },
            {
              key: 'format',
              label: '格式',
              value: 'docx',
              choices: [
                { value: 'docx', label: 'Word (.docx)' },
                { value: 'md', label: 'Markdown (.md)' },
                { value: 'html', label: 'HTML（可打印成 PDF）' },
              ],
            },
          ],
          confirm: '导出',
          onSubmit: (values) => {
            void (async () => {
              const result = await call('export', {
                courseId: course.id,
                scope: values.scope,
                nodeId: node?.id ?? nodeId,
                format: values.format,
              });
              if (!result.ok) {
                setError(result.message ?? '导出失败');
                setNotice(null);
                return;
              }
              setNotice({
                text: `已导出 ${result.data.chapters} 节 · ${(result.data.bytes / 1024).toFixed(0)} KB · ${result.data.path}`,
                path: result.data.path,
              });
            })();
          },
        });
      }, [call, course, node, nodeId]);
      const nodeArtifacts = (course?.artifacts ?? []).filter((a) => a.anchorNodeId === nodeId);
      const freeArtifacts = (course?.artifacts ?? []).filter((a) => a.anchorNodeId == null);
      const artifact = (course?.artifacts ?? []).find((a) => a.id === artifactId) ?? null;
      const levelIndex = node ? (pack?.levels ?? []).findIndex((l) => l.key === node.levelKey) : -1;
      const rootLevel = pack?.levels?.[0] ?? null;

      /** Whether the current target may receive a hand-added child, and why not. */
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
      // Nothing selected means the course-level portal is what the teacher wants:
      // what the course owes, what is done, and where to continue.
      const showPortal = Boolean(course && !node && !artifact && !assetsMode && !templatesMode && !homeworkMode && !examMode);
      // 活教材 is the textbook itself: the course tree plus the selected node's content.
      // It is "on" whenever the teacher is reading/editing a node's body.
      const showTextbook = Boolean(course && node && !artifact && !assetsMode && !templatesMode && !homeworkMode && !examMode);

      // The chapter tree belongs to the textbook: expand it when reading a
      // node, and fold it away on the course overview where it just adds noise.
      React.useEffect(() => {
        if (!course) return;
        if (showTextbook) setTreeCollapsed(false);
        else if (showPortal) setTreeCollapsed(true);
      }, [course?.id, showPortal, showTextbook]);

      // The overview counts files from all four libraries, so make sure their
      // data is current whenever the course-level portal is shown.
      React.useEffect(() => {
        if (showPortal && course) {
          void loadAssets();
          void loadTemplates();
        }
      }, [showPortal, course?.id]);

      // Electron does not implement window.prompt, so every new name goes
      // through the panel's own dialog.
      const openAddNode = (parent = node) => {
        if (!pack) return;
        const state = addChildState(parent);
        const level = state.level;
        if (!level) {
          setError(state.reason || '这里不能新增节点');
          return;
        }
        const fields = [
          { key: 'title', label: `${level.name}名称`, placeholder: '输入节点名称，编号会自动生成' },
        ];
        if (level?.hours) fields.push({ key: 'hours', label: '学时数', placeholder: '留空表示暂无' });
        setDialog({
          title: '新增节点',
          hint: parent
            ? `将在「${parent.title || '（未命名）'}」下面新增下一级${level.name}，编号按新位置自动生成`
            : `将新增为一级${level.name}，编号自动生成`,
          fields,
          confirm: '创建',
          onSubmit: (values) => {
            const title = String(values.title ?? '').trim();
            if (!title) return;
            const hours = values.hours ? Number(values.hours) : undefined;
            void mutate('node', {
              op: 'add',
              parentId: parent ? parent.id : null,
              title,
              ...(Number.isFinite(hours) ? { hours } : {}),
            });
          },
        });
      };

      /** 追加节点：在选中节点的正下方追加一个同级的节点（同在父节点的孩子列表里）。 */
      const openAppendNode = (target = node) => {
        if (!pack || !target) return;
        const level = (pack.levels ?? []).find((entry) => entry.key === target.levelKey);
        if (!level || level.generated) {
          setError('这一层由学时自动生成，不能手工新增同级节点。');
          return;
        }
        const fields = [
          { key: 'title', label: `${level.name}名称`, placeholder: '输入节点名称，编号会自动生成' },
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
            const hours = values.hours ? Number(values.hours) : undefined;
            void mutate('node', {
              op: 'append',
              nodeId: target.id,
              title,
              ...(Number.isFinite(hours) ? { hours } : {}),
            });
          },
        });
      };

      const openAddClass = (markNodeId = null) => {
        const label = markNodeId ? nodeLabels.get(markNodeId) ?? '' : '';
        setDialog({
          title: '添加授课班级',
          hint: markNodeId
            ? `添加后把「${label}」记为这个班的当前授课进度`
            : '每个班单独记录讲到哪；名称可以稍后修改，进度互不影响',
          fields: [{ key: 'name', label: '班级名称', placeholder: '例如 软件2601' }],
          confirm: '添加',
          onSubmit: (values) => {
            const name = String(values.name ?? '').trim();
            if (!name) return;
            void mutate('classes', { op: 'add', name, ...(markNodeId ? { nodeId: markNodeId } : {}) });
          },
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
          },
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
          onSubmit: () => void mutate('classes', { op: 'remove', classId: target.id }),
        });
      };

      /** 标记本班讲到这里：一个节点可同时勾选多个班，取消勾选只清除该班在此节点的进度。 */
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
              value: atNode,
            },
          ],
          confirm: '保存进度',
          onSubmit: (values) => {
            const classIds = Array.isArray(values.classIds) ? values.classIds : [];
            void mutate('classes', { op: 'progress', nodeId: target.id, classIds });
          },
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
          },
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
          onSubmit: () => void mutate('node', { op: 'remove', nodeId: target.id }),
        });
      };

      const openEditHours = (target) => {
        if (!target) return;
        const level = (pack?.levels ?? []).find((entry) => entry.key === target.levelKey);
        const aggregate = Boolean(level && !level.hours && (target.children ?? []).length > 0);
        const currentHours = nodeHours(pack, target);
        setDialog({
          title: '修改学时',
          hint: aggregate
            ? '这是汇总节点：设置后会把学时按比例分配到下级，子节点合计等于这里。'
            : '课时数由学时自动生成，改这里就会按规则增删课时。',
          columns: 1,
          fields: [{ key: 'hours', label: '学时数', value: String(currentHours || 2) }],
          confirm: '保存',
          onSubmit: (values) => {
            const hours = Number(values.hours);
            if (!Number.isFinite(hours) || hours < 0) return;
            void mutate('node', { op: 'hours', nodeId: target.id, hours: Math.round(hours) });
          },
        });
      };

      const moveNode = (target, direction) => {
        if (!target) return;
        void mutate('node', { op: 'move', nodeId: target.id, direction });
      };

      const runDiag = useCallback(async () => {
        let namespaces = '(unavailable)';
        try {
          namespaces = Object.keys(ctx?.remote ?? {})
            .filter((key) => !key.startsWith('$'))
            .join(', ');
        } catch {
          /* keep the placeholder */
        }
        let raw = null;
        try {
          const commands = ctx?.remote?.commands;
          raw = await commands.execute(sessionId, '/lesson paths {}', []);
        } catch (failure) {
          raw = { thrown: String(failure?.message ?? failure) };
        }
        const result = await call('paths', {});
        const text = raw?.result?.text;
        setDiag(
          [
            `remote namespaces: ${namespaces || '(none)'}`,
            `sessionId: ${sessionId ?? '(null)'}`,
            `execute is a function: ${hasCommandChannel(ctx)}`,
            `raw execution: ${JSON.stringify(raw).slice(0, 900)}`,
            `result.text length: ${typeof text === 'string' ? text.length : '(not a string)'}`,
            `parsed: ${JSON.stringify(result).slice(0, 400)}`,
          ].join('\n'),
        );
      }, [call, ctx, sessionId]);

      const welcome = h(
        'div',
        { className: 'lw-welcome' },
        h('div', { className: 'lw-welcome-mark' }, h(PodiumMark, { size: 30 })),
        h('div', { className: 'lw-welcome-title' }, TEXT.welcome),
        h('div', { className: 'lw-welcome-sub' }, TEXT.welcomeHint),
        sessionId
          ? null
          : h('div', { className: 'lw-pick-hint', style: { marginTop: 12 } }, '（正在连接当前会话…）'),
        h(
          'div',
          { className: 'lw-cards3' },
          h(
            'button',
            { className: 'lw-pick lw-pick-on', onClick: () => setCreating(true) },
            h('div', { className: 'lw-pick-title' }, TEXT.startFromPack),
            h('div', { className: 'lw-pick-hint' }, TEXT.startFromPackHint),
          ),
          h(
            'button',
            { className: 'lw-pick', disabled: true },
            h('div', { className: 'lw-pick-title' }, TEXT.pasteOutline),
            h('div', { className: 'lw-pick-hint' }, TEXT.pasteOutlineHint),
          ),
          h(
            'button',
            { className: 'lw-pick', disabled: true },
            h('div', { className: 'lw-pick-title' }, TEXT.openExisting),
            h('div', { className: 'lw-pick-hint' }, TEXT.openExistingHint),
          ),
        ),
        h(
          'div',
          { className: 'lw-diag' },
          h(
            'div',
            { className: 'lw-diag-row' },
            h(
              'span',
              null,
              `remote ${ctx?.remote ? '✓' : '✗'} · commands ${hasCommandChannel(ctx) ? '✓' : '✗'} · session ${sessionId ? '✓' : '✗'}`,
            ),
            h('button', { className: 'lw-btn lw-btn-ghost', onClick: () => void runDiag() }, '诊断'),
            h('button', { className: 'lw-btn lw-btn-ghost', onClick: () => void bootstrap(), disabled: busy }, '重试'),
          ),
          diag ? h('pre', { className: 'lw-diag-pre' }, diag) : null,
        ),
      );

      const currentTheme = THEMES.find((item) => item.key === prefs.theme) ?? THEMES[0];
      const currentFont = FONTS.find((item) => item.key === prefs.font) ?? FONTS[0];
      const shortLabel = (label) => label.replace(/\s*\([^)]*\)$/, '');
      const prefTrigger = (kind, label, value, swatch) =>
        h(
          'button',
          {
            className: 'lw-btn lw-pref-btn',
            title: `${label}：${value}`,
            onClick: () => setPrefMenu((current) => (current === kind ? null : kind)),
          },
          swatch ? h('span', { className: 'lw-pref-dot', style: { background: swatch } }) : null,
          label,
          h('span', { className: 'lw-pref-value' }, shortLabel(value)),
          h('span', { className: 'lw-caret' }, '▾'),
        );
      const themeMenu = prefMenu === 'theme'
        ? h(
            'div',
            { className: 'lw-menu lw-pref-menu' },
            THEMES.map((item) =>
              h(
                'button',
                {
                  key: item.key,
                  className: `lw-menu-item lw-pref-item ${prefs.theme === item.key ? 'lw-tool-on' : ''}`,
                  onClick: () => { savePrefs({ theme: item.key }); setPrefMenu(null); },
                },
                h('span', { className: 'lw-pref-dot', style: { background: item.swatch } }),
                h('span', null, item.label),
                prefs.theme === item.key ? h('span', { className: 'lw-pref-check' }, '✓') : null,
              ),
            ),
          )
        : null;
      const fontMenu = prefMenu === 'font'
        ? h(
            'div',
            { className: 'lw-menu lw-pref-menu' },
            FONTS.map((item) =>
              h(
                'button',
                {
                  key: item.key,
                  className: `lw-menu-item lw-pref-item ${prefs.font === item.key ? 'lw-tool-on' : ''}`,
                  onClick: () => { savePrefs({ font: item.key }); setPrefMenu(null); },
                },
                h('span', { className: 'lw-pref-dot', style: { background: 'transparent' } }),
                h('span', { style: { fontFamily: item.stack } }, item.label),
                prefs.font === item.key ? h('span', { className: 'lw-pref-check' }, '✓') : null,
              ),
            ),
          )
        : null;

      return h(
        'div',
        {
          className: 'lw-root',
          'data-lw-theme': prefs.theme,
          'data-lw-font': prefs.font,
          style: { fontFamily: currentFont.stack === 'inherit' ? undefined : currentFont.stack },
        },
        h(
          'div',
          { className: 'lw-utilbar' },
          h(
            'button',
            {
              className: 'lw-btn lw-guide-btn',
              title: '打开三尺讲台上手引导',
              onClick: () => { setGuideStep(0); setGuideOpen(true); setPrefMenu(null); },
            },
            '? 引导',
          ),
          h('div', { className: 'lw-utilbar-sep' }),
          h('div', { className: 'lw-menu-wrap' }, prefTrigger('theme', '主题', currentTheme.label, currentTheme.swatch), themeMenu),
          h('div', { className: 'lw-menu-wrap' }, prefTrigger('font', '字体', currentFont.label), fontMenu),
          h('div', { className: 'lw-grow' }),
          h('span', { className: 'lw-utilbar-note' }, '本机工作台 · 离线可用'),
        ),
        prefMenu ? h('div', { className: 'lw-menu-mask', onClick: () => setPrefMenu(null) }) : null,
        h(
          'div',
          { className: 'lw-head', style: course ? undefined : { display: 'none' } },
          course
            ? h(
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
                    void refreshCourses();
                  },
                },
                h('span', { className: 'lw-back-mark' }, h(LibIcon, { name: 'left', size: 15, strokeWidth: 2 })),
                importedInfo ? '返回课程包' : '返回课程',
              )
            : null,
          course
            ? h(
                'button',
                {
                  className: 'lw-btn lw-btn-ghost lw-tree-toggle',
                  title: treeCollapsed ? '展开左侧结构树' : '收起左侧结构树',
                  onClick: () => setTreeCollapsed((current) => !current),
                },
                '☰',
              )
            : null,
          h(
            'div',
            { className: 'lw-head-meta' },
            h(
              'div',
              { style: { display: 'flex', alignItems: 'center', gap: 8 } },
              h('div', { className: 'lw-head-title' }, course?.fields?.name || '活教材'),
              importedInfo
                ? h('span', { className: 'lw-badge-readonly', title: '这是别人共享的课程包' }, '只读')
                : null,
            ),
            h(
              'div',
              { className: 'lw-head-sub' },
              course
                ? [
                    importedInfo ? '原创作者：' + (importedInfo.teacher || '未署名') + ' · 只读课程包' : null,
                    pack?.name,
                    course.fields?.term,
                    `${progress?.totalHours ?? 0} 学时`,
                  ]
                    .filter(Boolean)
                    .join(' · ')
                : courseRows.length > 0
                  ? `共 ${courseRows.length} 门课 · 点一张卡片开始备课`
                  : '从课程标准到每一课时',
            ),
          ),
          h('div', { className: 'lw-grow' }),
          course
            ? null
            : h('input', {
                className: 'lw-search lw-gallery-search',
                placeholder: '搜索课程…',
                value: galleryQuery,
                onChange: (event) => setGalleryQuery(event.target.value),
              }),
          course
            ? h(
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
                    },
                  },
                  '总览',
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
                      // 没有正在看的节时，直接打开教材第一节，避免出现空白。
                      if (!node) {
                        const first = (course?.nodes ?? [])[0];
                        if (first) selectNode(first.id);
                      }
                    },
                  },
                  '活教材',
                ),
                h(
                  'button',
                  {
                    className: `lw-seg-item ${assetsMode ? 'lw-seg-on' : ''}`,
                    onClick: () => {
                      setTemplatesMode(false);
                      setHomeworkMode(false);
                      setExamMode(false);
                      setLibraryStartFolder('');
                      setAssetsMode(true);
                      void loadAssets();
                    },
                  },
                  '资料库',
                ),
                h(
                  'button',
                  {
                    className: `lw-seg-item ${homeworkMode ? 'lw-seg-on' : ''}`,
                    onClick: () => {
                      setAssetsMode(false);
                      setTemplatesMode(false);
                      setExamMode(false);
                      setNodeId(null);
                      setArtifactId(null);
                      setHomeworkMode(true);
                    },
                  },
                  '作业库',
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
                      setNodeId(null);
                      setArtifactId(null);
                      setExamMode(true);
                    },
                  },
                  '考试题库',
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
                      setTemplatesMode(true);
                      void loadTemplates();
                    },
                  },
                  '模板库',
                ),
              )
            : null,
          h('button', { className: 'lw-btn lw-btn-ghost', onClick: () => void bootstrap(), disabled: busy }, TEXT.refresh),
          course ? null : h('button', { className: 'lw-btn lw-btn-primary', onClick: () => void openCreate() }, TEXT.newCourse),
        ),
        course ? h('div', { className: 'lw-rule' }) : null,
        error
          ? h(
              'div',
              { className: 'lw-err', style: { display: 'flex', alignItems: 'flex-start', gap: 10 } },
              h('span', { style: { flex: 1 } }, error),
              h('button', { className: 'lw-btn lw-btn-ghost', onClick: () => setError(null) }, '关闭'),
            )
          : null,
        notice
          ? h(
              'div',
              { className: 'lw-notice' },
              h('span', { style: { flex: 1 } }, typeof notice === 'string' ? notice : notice.text),
              typeof notice === 'object' && notice?.path
                ? h(
                    'button',
                    {
                      className: 'lw-btn lw-btn-ghost',
                      onClick: () => void call('reveal', { path: notice.path, mode: 'folder' }),
                    },
                    '打开文件夹',
                  )
                : null,
              typeof notice === 'object' && notice?.path
                ? h(
                    'button',
                    {
                      className: 'lw-btn lw-btn-ghost',
                      onClick: () => void call('reveal', { path: notice.path, mode: 'file' }),
                    },
                    '打开文件',
                  )
                : null,
              h('button', { className: 'lw-btn lw-btn-ghost', onClick: () => setNotice(null) }, '关闭'),
            )
          : null,
        !course
          ? versionsMode && versionsFor
            ? h(VersionsPanel, {
                course: versionsFor,
                versions: versionList,
                busy,
                onBack: closeVersions,
                onSave: () => void saveVersionNow(),
                onRestore: (item) => void restoreVersion(item),
                onRemove: (item) => void deleteVersionItem(item),
              })
            : trashMode
            ? h(TrashPanel, {
                items: trashItems,
                busy,
                onBack: closeTrash,
                onRestore: (entry) => void restoreFromTrash(entry),
                onPurge: (entry) => void purgeFromTrash(entry),
                onPurgeAll: () => void purgeAllTrash(),
              })
            : h(Home, {
              call,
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
              canNew: true,
              connecting: !sessionId,
              diag,
              onDiag: () => void runDiag(),
              onRetry: () => void bootstrap(),
              busy,
            })
          : h(
              'div',
              {
                ref: colsRef,
                className: `lw-cols lw-cols-2 ${focusMode ? 'lw-cols-focus' : ''} ${
                  treeCollapsed ? 'lw-cols-wide' : ''
                }`,
                style: treeCollapsed
                  ? { gridTemplateColumns: 'minmax(0,1fr)' }
                  : { gridTemplateColumns: `${layoutWidths.tree}px minmax(0,1fr)` },
              },
              !treeCollapsed && !focusMode && course
                ? h(Resizer, {
                    className: 'lw-resizer-tree',
                    style: { left: layoutWidths.tree },
                    onStart: () => layoutWidths.tree,
                    onLive: (width) => {
                      const next = Math.max(200, Math.min(560, Math.round(width)));
                      if (colsRef.current) colsRef.current.style.gridTemplateColumns = `${next}px minmax(0,1fr)`;
                      const handle = colsRef.current?.querySelector('.lw-resizer-tree');
                      if (handle) handle.style.left = `${next}px`;
                    },
                    onDone: (width) => setLayoutWidths((current) => ({ ...current, tree: Math.max(200, Math.min(560, Math.round(width))) })),
                  })
                : null,
              treeCollapsed
                ? null
                : h(
                'div',
                { className: 'lw-col' },
                course
                  ? h(
                      'div',
                      null,
                      h(
                        'div',
                        { className: 'lw-cap' },
                        (pack?.levels ?? []).map((level) => level.name).join(' / ') || TEXT.skeleton,
                      ),
                      h(
                        'div',
                        { className: 'lw-class-strip' },
                        classStates.map(({ cls, color, progress }) => {
                          const nowLabel = progress.started
                            ? nodeLabels.get(progress.currentNodeId) ?? '（节点已删除）'
                            : '未开始';
                          const isActive = activeClassId === cls.id;
                          return h(
                            'button',
                            {
                              key: cls.id,
                              className: `lw-class-chip ${isActive ? 'lw-class-chip-on' : ''}`,
                              style: { '--tc-color': color },
                              title: `${cls.name}：${progress.started ? '当前讲到 ' + nowLabel : '尚未开始'}。${isActive ? '点击恢复显示全部班级' : '点击只突出这个班的进度'}`,
                              onClick: () => setActiveClassId((current) => (current === cls.id ? null : cls.id)),
                            },
                            h('span', { className: 'lw-class-chip-dot' }),
                            h('span', { className: 'lw-class-chip-name' }, cls.name),
                            h('span', { className: 'lw-class-chip-now' }, nowLabel),
                          );
                        }),
                        h(
                          'button',
                          { className: 'lw-class-add', title: '添加一个授课班级', onClick: () => openAddClass() },
                          classStates.length === 0 ? '＋ 添加授课班级' : '＋ 班级',
                        ),
                      ),
                      h(
                        'div',
                        { className: 'lw-toolbar' },
                        h('input', {
                          className: 'lw-search',
                          placeholder: '搜索章节 / 课时…',
                          value: query,
                          onChange: (event) => setQuery(event.target.value),
                        }),
                        h(
                          'button',
                          {
                            className: 'lw-btn lw-btn-ghost',
                            title: '粘贴教材目录，一键生成章节骨架',
                            onClick: () => openOutlineImport(),
                          },
                          '导入目录',
                        ),
                        course?.outlineDraft
                          ? h(
                              'button',
                              {
                                className: 'lw-btn lw-btn-primary',
                                title: '拍照识别得到的目录草稿，确认后生成骨架',
                                onClick: () => openDraft(),
                              },
                              '确认目录草稿',
                            )
                          : null,
                        h(
                          'button',
                          {
                            className: 'lw-btn lw-btn-ghost',
                            title: '全部展开',
                            onClick: () => setCollapsed({}),
                          },
                          '展开',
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
                            },
                          },
                          '折叠',
                        ),
                      ),
                      visibleRows.map(({ node: row, depth, number: rowNumber }) => {
                        const children = row.children ?? [];
                        const open = !collapsed[row.id];
                        const currentClasses = classStates.filter(({ cls }) => cls.currentNodeId === row.id);
                        const shownClasses = activeClass ? currentClasses.filter(({ cls }) => cls.id === activeClass.cls.id) : currentClasses;
                        const rowIsCurrent = shownClasses.length > 0;
                        const tickClasses = activeClass ? [activeClass] : classStates.filter((item) => item.progress.started);
                        const rowIsDone = tickClasses.some((item) => item.progress.completedIds.has(row.id));
                        return h(
                          'div',
                          {
                            key: row.id,
                            className: `lw-item lw-node ${row.id === nodeId ? 'lw-item-on' : ''} ${row.orphaned ? 'lw-node-orphan' : ''} ${rowIsCurrent ? 'lw-node-current' : ''} ${rowIsDone ? 'lw-node-done' : ''} ${row.keyPoint ? 'lw-node-key' : ''}`,
                            style: { '--lw-indent': `${8 + depth * 18}px`, ...(activeClass ? { '--tc-color': activeClass.color } : {}) },
                            'data-depth': depth,
                            onClick: () => selectNode(row.id),
                            onContextMenu: (event) => {
                              event.preventDefault();
                              setNodeMenu({ nodeId: row.id, x: event.clientX, y: event.clientY });
                            },
                          },
                          children.length > 0
                            ? h(
                                'span',
                                {
                                  className: 'lw-chev',
                                  role: 'button',
                                  tabIndex: 0,
                                  title: open ? '收起' : '展开',
                                  onClick: (event) => {
                                    event.stopPropagation();
                                    toggleCollapse(row.id);
                                  },
                                },
                                open ? '−' : '+',
                                )
                                : h('span', { className: 'lw-spacer-i' }),
                          rowNumber
                            ? h('span', { className: 'lw-node-no', title: '按当前位置自动编号', 'aria-label': `序号 ${rowNumber}` }, rowNumber)
                            : null,
                          row.keyPoint ? h('span', { className: 'lw-node-key-mark', title: '重点节点' }, '★') : null,
                          h('span', { className: 'lw-item-title', title: row.title || '' }, row.title || '（未命名）'),
                          rowIsDone
                            ? h(
                                'span',
                                {
                                  className: 'lw-progress-check',
                                  title: `${activeClass?.cls.name ?? tickClasses[0]?.cls.name ?? '班级'} 已讲到这里`,
                                },
                                '✓',
                              )
                            : null,
                          shownClasses.length > 0
                            ? h(
                                'span',
                                { className: 'lw-class-marks' },
                                shownClasses.map(({ cls, color }) =>
                                  h(
                                    'span',
                                    {
                                      key: cls.id,
                                      className: 'lw-class-tag',
                                      style: { '--tc-color': color },
                                      title: `${cls.name}：当前讲到 ${(nodeLabels.get(row.id) ?? row.title) || '（未命名）'}`,
                                    },
                                    cls.name,
                                  ),
                                ),
                              )
                            : null,
                          nodeHours(pack, row) > 0
                            ? h(
                                'span',
                                {
                                  className: 'lw-item-meta',
                                  title: (() => {
                                    const level = (pack?.levels ?? []).find((entry) => entry.key === row.levelKey);
                                    return level && !level.hours && (row.children ?? []).length > 0
                                      ? '由下级节点课时汇总'
                                      : '本节点学时';
                                  })(),
                                },
                                `${nodeHours(pack, row)} 学时`,
                              )
                            : null,
                          row.orphaned ? h('span', { className: 'lw-item-meta' }, TEXT.orphaned) : null,
                        );
                      }),
                      h(
                        'div',
                        { style: { padding: '10px 18px 4px' } },
                        h('button', { className: 'lw-btn', onClick: () => openAddNode(null), title: '新增一级节点（课程下面最外层的节点）' }, `+ 新增一级${rootLevel?.name ?? '节点'}`),
                      ),
                    )
                  : null,
              ),
              h(
                'div',
                {
                  className: 'lw-col',
                  style: {
                    ...(treeCollapsed ? { width: '100%', maxWidth: 'none' } : null),
                    ...(showPortal || node || assetsMode || templatesMode || homeworkMode || examMode || (artifact && !node)
                      ? { display: 'none' }
                      : null),
                  },
                },
                !course
                  ? h('div', { className: 'lw-empty-block' }, TEXT.pickCourse)
                  : !node
                    ? h(
                        'div',
                        null,
                        h('div', { className: 'lw-mid-head' }, h('div', { className: 'lw-mid-title' }, TEXT.freeArtifacts)),
                        freeArtifacts.length === 0
                          ? h('div', { className: 'lw-empty-block' }, '课程级产出会出现在这里，比如整门课的教学实施方案。')
                          : freeArtifacts.map((item) => artifactCard(item, setArtifactId, artifactId)),
                        h(
                          'div',
                          { className: 'lw-actions' },
                          (pack?.artifacts ?? [])
                            .filter((definition) => definition.scope === 'course')
                            .filter((definition) => !freeArtifacts.some((item) => item.kind === definition.key))
                            .map((definition) =>
                              h(
                                'button',
                                {
                                  key: definition.key,
                                  className: 'lw-btn',
                                  onClick: () => void mutate('artifact', { op: 'upsert', kind: definition.key, anchorNodeId: null }),
                                },
                                `+ ${definition.name}`,
                              ),
                            ),
                        ),
                      )
                    : h(
                        'div',
                        null,
                        h(
                          'div',
                          { className: 'lw-mid-head' },
                          pathTitles(course.nodes, node.id, [], null, true)
                            ? h('div', { className: 'lw-crumb' }, pathTitles(course.nodes, node.id, [], null, true))
                            : null,
                          h('div', { className: 'lw-mid-title' }, node.title || '（未命名）'),
                          h(
                            'div',
                            { className: 'lw-chips' },
                            node.hours !== undefined
              ? h(
                  'button',
                  { className: 'lw-chip lw-chip-link', onClick: () => openEditHours?.(node), title: '修改学时，课时数会自动重算' },
                  `${node.hours} 学时`,
                )
              : null,
                            h('span', { className: 'lw-chip' }, `${nodeArtifacts.length} 份产出`),
                          ),
                          h(
                            'div',
                            { style: { display: 'flex', gap: 6, marginTop: 10 } },
                            h('button', { className: 'lw-btn', onClick: () => openRenameNode() }, '重命名'),
                            h('button', { className: 'lw-btn lw-btn-ghost', onClick: () => openRemoveNode() }, '删除'),
                          ),
                        ),
                        nodeArtifacts.length === 0
                          ? h('div', { className: 'lw-empty-block' }, TEXT.noArtifacts, h('div', null, TEXT.noArtifactsHint))
                          : nodeArtifacts.map((item) => artifactCard(item, setArtifactId, artifactId)),
                        h(
                          'div',
                          { className: 'lw-actions' },
                          (pack?.artifacts ?? [])
                            .filter((definition) => definition.scope === node.levelKey)
                            .filter((definition) => !nodeArtifacts.some((item) => item.kind === definition.key))
                            .map((definition) =>
                              h(
                                'button',
                                {
                                  key: definition.key,
                                  className: 'lw-btn',
                                  onClick: () => void mutate('artifact', { op: 'upsert', kind: definition.key, anchorNodeId: node.id }),
                                },
                                `+ ${definition.name}`,
                              ),
                            ),
                        ),
                      ),
              ),
              h(
                'div',
                { className: 'lw-col lw-col-editor', style: showPortal || assetsMode || templatesMode || homeworkMode || examMode || !(node || artifact) ? { display: 'none' } : undefined },
                node && pack
                  ? h(NodePanel, {
                      course,
                      node,
                      pack,
                      mutate,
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
                        setHomeworkMode(true);
                      },
                    })
                  : artifact && pack
                     ? h(CourseDocPanel, {
                         course,
                         artifact,
                         definition: (pack.artifacts ?? []).find((entry) => entry.key === artifact.kind),
                         mutate,
                         onBack: () => setArtifactId(null),
                         onOpenFile: (filePath) => void call('reveal', { path: filePath, mode: 'file' }),
                         missingFileIds,
                         onUploadDocFile: uploadDocFile,
                         onClearDocFile: (definition) => void mutate('artifactfile', { kind: definition.key, path: null }),
                       })
                     : h('div', { className: 'lw-empty-block', style: { marginTop: 26 } }, TEXT.selectArtifact),
              ),
              homeworkMode && course
                ? h(HomeworkPanel, {
                    course,
                    rows,
                    mutate,
                    scope: 'homework',
                    onNotice: (value) => setNotice(value),
                    onExport: doHomeworkExport,
                  })
                : null,
              examMode && course
                ? h(ExamPanel, {
                    course,
                    rows,
                    mutate,
                    onNotice: (value) => setNotice(value),
                    onExport: doHomeworkExport,
                  })
                : null,
              templatesMode
                ? h(LibraryPanel, {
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
                    onRename: (asset, name) => void templateAction('templaterename', { path: asset.path, name }),
                    onFolderAdd: (name) => void templateAction('templatefolderadd', { name }),
                    onFolderRename: (id, name) => void templateAction('templatefolderrename', { folderId: id, name }),
                    onFolderDelete: (id) => void templateAction('templatefolderdelete', { folderId: id }),
                    onFolderMove: (id, direction) => void templateAction('templatefoldermove', { folderId: id, direction }),
                    onMove: (paths, folderId) => void templateAction('templatemove', { paths, folderId }),
                    onUse: (asset) =>
                      void (async () => {
                        const result = await call('templateuse', { path: asset.path, courseId: course?.id });
                        setNotice(result.ok ? { text: `已把模板复制进「${course?.fields?.name || '本课'}」的资料库，可据此新建文档` } : { text: `使用失败：${result.message ?? result.code}` });
                        void loadAssets();
                        void refreshCourses();
                      })(),
                    onPrompt: promptText,
                    onConfirm: confirmText,
                  })
                : null,
              assetsMode && course
                ? h(LibraryPanel, {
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
                    onRename: (asset, name) => void onRenameAsset(asset, name),
                    onFolderAdd: (name) => void onFolderAdd(name),
                    onFolderRename: (id, name) => void onFolderRename(id, name),
                    onFolderIcon: (id, icon) => void onFolderIcon(id, icon),
                    onFolderDelete: (id) => void onFolderDelete(id),
                    onFolderMove: (id, direction) => void onFolderMove(id, direction),
                    onMove: (paths, folderId) => void onMoveAssets(paths, folderId),
                    onCopy: (paths, folderId) => void onCopyAssets(paths, folderId),
                    onPrompt: promptText,
                    onConfirm: confirmText,
                  })
                : null,
              showPortal
                ? h(Overview, {
                    course,
                    pack,
                    progress,
                    activeClassId,
                    onSelectClass: (id) => setActiveClassId((current) => (current === id ? null : id)),
                    onOpenClass: () => openAddClass(),
                    onRenameClass: openRenameClass,
                    onRemoveClass: openRemoveClass,
                    onOpenNode: selectNode,
                    onBackup: () => openBackup(),
                    onOpenAssets: (folderId) => {
                      setLibraryStartFolder(folderId || '');
                      setAssetsMode(true);
                      void loadAssets();
                    },
                    onFolderIcon: (id, icon) => void onFolderIcon(id, icon),
                    onSetStartDate: (adoptTerm) => {
                      if (adoptTerm) {
                        void mutate('update', {
                          patch: { fields: { ...(course.fields ?? {}), term: adoptTerm } },
                        });
                        return;
                      }
                      setDialog({
                        title: '开学日期',
                        hint: '设置开学日期后，学期会自动推导（8 月及以后为第一学期，其余为第二学期）；它也用于把作业/考试的「第 N 周」换算成具体截止日期。',
                        columns: 1,
                        fields: [
                          { key: 'startDate', label: '开学日期', value: course.fields?.startDate ?? '', type: 'date' },
                        ],
                        confirm: '保存',
                        onSubmit: (values) => {
                          const term = termFromStartDate(values.startDate);
                          void mutate('update', {
                            patch: {
                              fields: {
                                ...(course.fields ?? {}),
                                startDate: values.startDate,
                                ...(term ? { term } : {}),
                              },
                            },
                          });
                        },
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
                              Promise.resolve(document.documentElement.requestFullscreen()).catch(() => {});
                            }
                          } catch {}
                          setBoardOpen(true);
                        },
                      },
                      {
                        key: 'draw',
                        label: '绘图',
                        icon: 'image',
                        hint: 'draw.io：免费开源的流程图 / 示意图工具',
                        run: () => window.open('https://app.diagrams.net/', '_blank', 'noopener'),
                      },
                      {
                        key: 'record',
                        label: '录视频',
                        icon: 'video',
                        hint: '免费在线录屏，录制讲解视频（浏览器按提示授权屏幕）',
                        run: () => window.open('https://www.screencastify.com/', '_blank', 'noopener'),
                      },
                    ],
                    assets,
                    folders: libraryFolders,
                    templates,
                  })
                : null,
            ),
        nodeMenu && course
          ? (() => {
              const target = findNode(course.nodes ?? [], nodeMenu.nodeId);
              if (!target) return null;
              const levels = pack?.levels ?? [];
              const levelIndex = levels.findIndex((level) => level.key === target.levelKey);
              const targetGenerated = Boolean(levels[levelIndex]?.generated);
              const addChild = addChildState(target);
              const childBlockedReason = addChild.reason;
              const walk = (list) => {
                if ((list ?? []).some((item) => item.id === target.id)) return list;
                for (const item of list ?? []) {
                  const found = walk(item.children ?? []);
                  if (found) return found;
                }
                return null;
              };
              const siblings = walk(course.nodes ?? []) ?? [];
              const at = siblings.findIndex((item) => item.id === target.id);
              const close = () => setNodeMenu(null);
              return h(
                'div',
                { className: 'lw-ctx-mask', onMouseDown: close },
                h(
                  'div',
                  {
                    className: 'lw-ctx',
                    style: {
                      left: Math.max(8, Math.min(nodeMenu.x, (window.innerWidth || 900) - 210)),
                      top: Math.max(8, Math.min(nodeMenu.y, (window.innerHeight || 700) - 300)),
                    },
                    onMouseDown: (event) => event.stopPropagation(),
                  },
                  h(
                    'button',
                    {
                      className: 'lw-ctx-item',
                      disabled: Boolean(childBlockedReason),
                      title: childBlockedReason || `在「${target.title || '（未命名）'}」下面新增下一级${addChild.level?.name ?? '节点'}`,
                      onClick: () => { close(); openAddNode(target); },
                    },
                    '新增节点',
                  ),
                  childBlockedReason && !targetGenerated
                    ? h('div', { className: 'lw-ctx-note' }, childBlockedReason)
                    : null,
                  !targetGenerated
                    ? h(
                        'button',
                        {
                          className: 'lw-ctx-item',
                          title: '在选中节点正下方追加一个同级节点',
                          onClick: () => { close(); openAppendNode(target); },
                        },
                        '追加节点',
                      )
                    : null,
                  h(
                    'button',
                    {
                      className: 'lw-ctx-item',
                      title: '选择已经讲到这个节点的班级；各班进度独立保存',
                      onClick: () => { close(); openMarkProgress(target); },
                    },
                    '标记授课进度…',
                  ),
                  h(
                    'button',
                    {
                      className: 'lw-ctx-item',
                      title: target.keyPoint ? '取消后节点恢复普通显示' : '把节点标为重点，在结构树中突出显示',
                      onClick: () => {
                        close();
                        void mutate('node', {
                          op: 'update',
                          nodeId: target.id,
                          patch: { keyPoint: !target.keyPoint },
                        });
                      },
                    },
                    target.keyPoint ? '★ 取消重点' : '☆ 标为重点',
                  ),
                  h('button', { className: 'lw-ctx-item', onClick: () => { close(); openRenameNode(target); } }, '重命名'),
                  levels[levelIndex]?.hours
                    ? h(
                        'button',
                        { className: 'lw-ctx-item', onClick: () => { close(); openEditHours(target); } },
                        `修改学时（当前 ${nodeHours(pack, target)}）`,
                      )
                    : null,
                  h(
                    'button',
                    { className: 'lw-ctx-item', disabled: at <= 0, onClick: () => { close(); moveNode(target, 'up'); } },
                    '上移',
                  ),
                  h(
                    'button',
                    {
                      className: 'lw-ctx-item',
                      disabled: at < 0 || at >= siblings.length - 1,
                      onClick: () => { close(); moveNode(target, 'down'); },
                    },
                    '下移',
                  ),
                  h('div', { className: 'lw-ctx-sep' }),
                  levels[levelIndex]?.generated
                    ? h('div', { className: 'lw-ctx-note' }, '课时由学时生成，改上级学时即可')
                    : h(
                        'button',
                        { className: 'lw-ctx-item lw-ctx-danger', onClick: () => { close(); openRemoveNode(target); } },
                        '删除',
                      ),
                ),
              );
            })()
          : null,
        importOpen
          ? h(ImportDialog, {
              busy,
              courses: visibleCourses,
              onClose: () => setImportOpen(false),
              onImport: (payload) => doImport(payload),
              onBackup: (options) => doBackup(options),
            })
          : null,
        creating
          ? h(CreateDialog, {
              packs: packList,
              onCancel: () => setCreating(false),
              onCreate: createCourse,
              onSavePack: async (pack) => call('packsave', { pack }),
              onLoadPack: async (id) => {
                const result = await call('pack', { packId: id });
                return result.ok ? result.data : null;
              },
            })
          : null,
        dialog ? h(PromptDialog, { dialog, onClose: () => setDialog(null) }) : null,
        guideOpen
          ? h(GuideDialog, {
              step: guideStep,
              onStep: setGuideStep,
              onClose: () => {
                setGuideOpen(false);
                setPrefs((current) => ({ ...current, guideSeen: true }));
              },
            })
          : null,
        boardOpen && course
          ? h(Whiteboard, {
              courseId: course.id,
              call,
              onClose: () => setBoardOpen(false),
              onNotice: (value) => setNotice(value),
              onSaved: () => {
                void loadAssets();
                void refreshCourses();
              },
            })
          : null,
        previewOpen && showTextbook && node
          ? h(TextbookPreview, {
              course,
              pack,
              node,
              onSelectNode: selectNode,
              onClose: () => setPreviewOpen(false),
              loadMedia,
            })
          : null,
      );
    }

    /** Local, dependency-free whiteboard: canvas drawing saved into course assets. */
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
            Promise.resolve(document.exitFullscreen()).catch(() => {});
          }
        } catch {}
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
        const history = historyRef.current.slice(0, indexRef.current + 1);
        history.push(data);
        if (history.length > 50) history.shift();
        historyRef.current = history;
        indexRef.current = history.length - 1;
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
        if (!canvas) return undefined;
        const rect = canvas.getBoundingClientRect();
        const dpr = window.devicePixelRatio || 1;
        canvas.width = Math.max(320, Math.round((rect.width || 1000) * dpr));
        canvas.height = Math.max(200, Math.round((rect.height || 600) * dpr));
        const ctx = canvas.getContext('2d');
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        historyRef.current = [];
        indexRef.current = -1;
        pushHistory();
        return undefined;
      }, [pushHistory]);

      const fitCanvas = useCallback(
        () =>
          requestAnimationFrame(() => {
            const canvas = canvasRef.current;
            if (!canvas) return;
            const rect = canvas.getBoundingClientRect();
            const dpr = window.devicePixelRatio || 1;
            const nextW = Math.max(320, Math.round((rect.width || 1000) * dpr));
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
        [],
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
          x: ((event.clientX - rect.left) / rect.width) * canvas.width,
          y: ((event.clientY - rect.top) / rect.height) * canvas.height,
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

      const undo = () => {
        if (indexRef.current <= 0) return;
        indexRef.current -= 1;
        restore(historyRef.current[indexRef.current]);
        setHistoryVersion((v) => v + 1);
      };

      const redo = () => {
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
          const fileName = `白板-${new Date().toISOString().slice(0, 10)}-${Date.now().toString(36)}.png`;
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
        ['eraser', '橡皮', '⌫'],
      ];
      const colors = ['#22272e', '#d24726', '#2b6cb0', '#217346', '#a67c00', '#8b5cf6'];
      const canUndo = indexRef.current > 0;
      const canRedo = indexRef.current < historyRef.current.length - 1;
      const textPos = textAt
        ? (() => {
            const canvas = canvasRef.current;
            const stage = wrapRef.current;
            if (!canvas || !stage) return { left: '0px', top: '0px' };
            const canvasRect = canvas.getBoundingClientRect();
            const stageRect = stage.getBoundingClientRect();
            return {
              left: `${canvasRect.left - stageRect.left + (textAt.x / (canvas.width || 1)) * canvasRect.width}px`,
              top: `${canvasRect.top - stageRect.top + (textAt.y / (canvas.height || 1)) * canvasRect.height}px`,
            };
          })()
        : null;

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
              h('button', { className: 'lw-board-act lw-board-act-close', title: '关闭白板（Esc）', onClick: closeBoard }, '×'),
            ),
          ),
          h(
            'div',
            { className: 'lw-board-bar' },
            ...tools.map(([key, label, glyph]) =>
              h(
                'button',
                {
                  key,
                  className: `lw-board-tool ${tool === key ? 'lw-board-tool-on' : ''}`,
                  title: label,
                  onClick: () => setTool(key),
                },
                h('span', { className: 'lw-board-glyph' }, glyph),
                h('span', null, label),
              ),
            ),
            h('span', { className: 'lw-board-sep' }),
            ...colors.map((c) =>
              h('button', {
                key: c,
                className: `lw-board-color ${color === c ? 'lw-board-color-on' : ''}`,
                style: { background: c },
                title: '笔触颜色',
                onClick: () => setColor(c),
              }),
            ),
            h(
              'label',
              { className: 'lw-board-field' },
              '粗细',
              h('input', {
                type: 'range', min: 1, max: 16, value: size,
                onChange: (event) => setSize(Number(event.target.value)),
              }),
            ),
            h(
              'label',
              { className: 'lw-board-field' },
              '字号',
              h('input', {
                type: 'number', min: 12, max: 96, value: textSize,
                onChange: (event) => setTextSize(Math.min(96, Math.max(12, Number(event.target.value) || 28))),
              }),
            ),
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
              onDoubleClick: onDoubleClick,
            }),
            textAt
              ? h('input', {
                  className: 'lw-board-text-input',
                  style: {
                    ...textPos,
                    fontSize: `${textSize / (window.devicePixelRatio || 1)}px`,
                    color,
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
                  onBlur: () => commitText(),
                })
              : null,
          ),
          h(
            'div',
            { className: 'lw-board-foot' },
            h('button', { className: 'lw-btn lw-btn-compact', disabled: !canUndo, onClick: undo }, '撤销'),
            h('button', { className: 'lw-btn lw-btn-compact', disabled: !canRedo, onClick: redo }, '重做'),
            h('button', { className: 'lw-btn lw-btn-ghost lw-btn-compact', onClick: clear }, '清空'),
            h('span', { className: 'lw-board-grow' }),
            h('span', { className: 'lw-board-tip' }, '双击图形可加文字；保存后白板 PNG 会出现在课程资料库中'),
            h('button', { className: 'lw-btn lw-btn-ghost', onClick: closeBoard }, '关闭'),
            h(
              'button',
              { className: 'lw-btn lw-btn-solid', disabled: busy, onClick: () => void save() },
              busy ? '保存中…' : '保存到资料库',
            ),
          ),
        ),
      );
    }

    function PromptDialog({ dialog, onClose }) {
      const [values, setValues] = useState(() =>
        Object.fromEntries((dialog.fields ?? []).map((field) => [field.key, field.value ?? ''])),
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
              dialog.hint ? h('div', { className: 'lw-modal-sub' }, dialog.hint) : null,
            ),
            h('button', { className: 'lw-modal-close', title: '关闭', onClick: onClose }, '×'),
          ),
          h(
            'div',
            { className: 'lw-modal-body' },
            dialog.coverPreview
              ? (() => {
                  const hue = hueOf(values.name || '课');
                  return h(
                    'div',
                    { className: 'lw-cover-preview', style: { marginTop: 0, paddingTop: 0, borderTop: 0, marginBottom: 16 } },
                    h(
                      'div',
                      {
                        className: 'lw-cover lw-cover-sm',
                        style: {
                          background: `linear-gradient(135deg, hsl(${hue} 58% 54%), hsl(${(hue + 36) % 360} 64% 38%))`,
                        },
                      },
                      h('span', null, (values.name || '课').trim().slice(0, 1)),
                      h('span', { className: 'lw-cover-badge' }, h('i', null, '原创')),
                    ),
                    h(
                      'div',
                      null,
                      h('div', { className: 'lw-pick-title' }, '课程封面'),
                      h('div', { className: 'lw-pick-hint' }, '按课程名自动生成，改名后颜色会跟着变。'),
                    ),
                  );
                })()
              : null,
            (dialog.fields ?? []).length === 0
              ? null
              : h(
                  'div',
                  {
                    className: dialog.columns === 2 ? 'lw-form' : undefined,
                    style: dialog.columns === 2 ? { marginTop: 0 } : undefined,
                  },
                  (dialog.fields ?? []).map((field) =>
            h(
              'div',
              {
                key: field.key,
                className: dialog.columns === 2
                  ? `lw-form-item ${field.wide ? 'lw-form-item-wide' : ''}`
                  : 'lw-field',
                style: dialog.columns === 2 ? undefined : { padding: '10px 0 0' },
              },
              h('div', { className: 'lw-label' }, field.label),
              field.type === 'checks' && Array.isArray(field.choices)
                ? h(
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
                          onChange: (event) =>
                            setValues((current) => {
                              const before = Array.isArray(current[field.key]) ? current[field.key] : [];
                              const next = event.target.checked
                                ? [...new Set([...before, choice.value])]
                                : before.filter((value) => value !== choice.value);
                              return { ...current, [field.key]: next };
                            }),
                        }),
                        h('span', null, choice.label),
                      );
                    }),
                  )
                : Array.isArray(field.choices)
                ? h(
                    'select',
                    {
                      className: 'lw-input',
                      value: values[field.key] ?? '',
                      onChange: (event) => setValues((current) => ({ ...current, [field.key]: event.target.value })),
                    },
                    field.choices.map((choice) =>
                      h('option', { key: choice.value, value: choice.value }, choice.label),
                    ),
                  )
                : field.multiline
                ? h('textarea', {
                    className: 'lw-area',
                    rows: field.rows ?? 8,
                    value: values[field.key] ?? '',
                    placeholder: field.placeholder ?? '',
                    onChange: (event) => setValues((current) => ({ ...current, [field.key]: event.target.value })),
                  })
                : Array.isArray(field.options)
                ? h(
                    'select',
                    {
                      className: 'lw-input',
                      value: values[field.key] ?? '',
                      onChange: (event) => setValues((current) => ({ ...current, [field.key]: event.target.value })),
                    },
                    field.options.map((option) => h('option', { key: option, value: option }, option)),
                  )
                : h('input', {
                    className: 'lw-input',
                    type: field.type ?? 'text',
                    autoFocus: true,
                    value: values[field.key] ?? '',
                    placeholder: field.placeholder ?? '',
                    onChange: (event) => setValues((current) => ({ ...current, [field.key]: event.target.value })),
                    onKeyDown: (event) => {
                      if (event.key === 'Enter') {
                        event.preventDefault();
                        submit();
                      }
                    },
                  }),
            ),
          ),
                ),
          ),
          h(
            'div',
            { className: 'lw-modal-foot' },
            h('div', { className: 'lw-grow' }),
            (dialog.extras ?? []).map((extra, index) =>
              h(
                'button',
                {
                  key: `extra-${index}`,
                  className: 'lw-btn lw-btn-ghost lw-btn-lg',
                  style: extra.danger ? { color: '#dc2626' } : undefined,
                  onClick: () => {
                    extra.onClick?.(values);
                    onClose();
                  },
                },
                extra.label,
              ),
            ),
            h('button', { className: 'lw-btn lw-btn-ghost lw-btn-lg', onClick: onClose }, '取消'),
            h(
              'button',
              {
                className: 'lw-btn lw-btn-solid lw-btn-lg',
                style: dialog.danger ? { background: '#dc2626', borderColor: '#dc2626' } : undefined,
                onClick: submit,
              },
              dialog.confirm ?? '确定',
            ),
          ),
        ),
      );
    }

    const MEDIA_EXT = {
      image: ['png', 'jpg', 'jpeg', 'gif', 'webp', 'svg', 'bmp'],
      video: ['mp4', 'webm', 'mov', 'mkv', 'avi'],
      audio: ['mp3', 'wav', 'm4a', 'aac', 'ogg', 'flac'],
    };

    const mediaKind = (filePath) => {
      const ext = String(filePath).slice(String(filePath).lastIndexOf('.') + 1).toLowerCase();
      for (const [kind, list] of Object.entries(MEDIA_EXT)) {
        if (list.includes(ext)) return kind;
      }
      return 'file';
    };

    /** Read a picked file as base64 without building a huge intermediate string. */
    const fileToBase64 = (file) =>
      new Promise((resolve, reject) => {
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
      flac: 'audio/flac',
    };

    const mimeOf = (filePath) => {
      const ext = String(filePath).slice(String(filePath).lastIndexOf('.') + 1).toLowerCase();
      return MEDIA_TYPE[ext] ?? 'application/octet-stream';
    };

    /** Media list under a section: pictures inline, audio and video with controls. */
    function MediaSection({ node, media, loadMedia, onAdd, onRemove, onUpload, showActions = false }) {
      const [urls, setUrls] = useState({});
      const [failed, setFailed] = useState({});

      useEffect(() => {
        let alive = true;
        for (const item of media) {
          if (urls[item.path]) continue;
          loadMedia(item.path).then((url) => {
            if (!alive) return;
            if (url) setUrls((current) => (current[item.path] ? current : { ...current, [item.path]: url }));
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
        media.map((item, index) =>
          h(
            'div',
            { key: `${item.path}-${index}`, className: 'lw-media-item' },
            h(
              'div',
              { className: 'lw-media-head' },
              h('span', { className: 'lw-media-kind' }, { image: '图', video: '视频', audio: '音频', file: '文件' }[item.kind ?? mediaKind(item.path)] ?? '文件'),
              h('span', { className: 'lw-media-name', title: item.path }, item.caption || item.path.split(/[\\/]/).pop()),
              h('button', { className: 'lw-btn lw-btn-ghost', onClick: () => onRemove?.(node, index) }, '移除'),
            ),
            urls[item.path]
              ? mediaKind(item.path) === 'image'
                ? h('img', { className: 'lw-media-img', src: urls[item.path], alt: item.caption ?? '' })
                : mediaKind(item.path) === 'video'
                  ? h('video', { className: 'lw-media-video', src: urls[item.path], controls: true })
                  : mediaKind(item.path) === 'audio'
                    ? h('audio', { className: 'lw-media-audio', src: urls[item.path], controls: true })
                    : h('div', { className: 'lw-media-miss' }, item.path)
              : failed[item.path]
                ? h('div', { className: 'lw-media-miss' }, `无法读取：${item.path}`)
                : h('div', { className: 'lw-media-miss' }, '读取中…'),
          ),
        ),
        media.length === 0 && !showActions
          ? null
          : h(
              'div',
              { style: { display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 6 } },
              media.length === 0 ? h('span', { className: 'lw-count' }, '还没有素材') : null,
              showActions
                ? h(
                    'span',
                    { style: { display: 'flex', gap: 6 } },
                    h('button', { className: 'lw-btn lw-btn-primary', onClick: () => onUpload?.(node) }, '+ 上传素材'),
                    h('button', { className: 'lw-btn lw-btn-ghost', onClick: () => onAdd?.(node) }, '用路径引用'),
                  )
                : null,
            ),
      );
    }

    const hueOf = (text) => {
      let hash = 0;
      for (const char of String(text ?? '')) hash = (hash * 31 + char.codePointAt(0)) % 360;
      return hash;
    };

    /**
     * Semesters are derived from the clock, not a fixed list: a course offered in
     * 2028 shows 2028-2029 entries because that year has arrived, and the list
     * always starts at the current academic year.
     */
    const semesterOptions = () => {
      const now = new Date();
      const current = now.getMonth() >= 7 ? now.getFullYear() : now.getFullYear() - 1;
      const list = [];
      for (let offset = -2; offset <= 2; offset += 1) {
        const year = current + offset;
        list.push(`${year}-${year + 1}第一学期`, `${year}-${year + 1}第二学期`);
      }
      return list;
    };

    /** Derive the academic term from the school start date (Aug+ = term 1, else term 2). */
    const termFromStartDate = (value) => {
      if (!value || !/^\d{4}-\d{2}-\d{2}/.test(value)) return '';
      const year = Number(value.slice(0, 4));
      const month = Number(value.slice(5, 7));
      const first = month >= 8;
      const startYear = first ? year : year - 1;
      return `${startYear}-${startYear + 1}${first ? '第一学期' : '第二学期'}`;
    };

    /**
     * Build a user-defined pack from level names. The layer beside the deepest
     * one carries hours; the deepest one is generated from them. Artifact
     * sections are inherited from the vocational template so a custom pack does
     * not start empty.
     */
    const buildCustomPack = (levelNames, template) => {
      const names = levelNames.map((name) => name.trim()).filter(Boolean);
      if (names.length < 2) return null;
      let seed = 0;
      for (const char of names.join('/')) seed = (seed * 31 + char.codePointAt(0)) % 1000003;
      const keys = names.map((_, index) => `level${index + 1}`);
      const last = names.length - 1;
      const sectionsOf = (key) => {
        const found = (template?.artifacts ?? []).find((artifact) => artifact.key === key);
        return found ? found.sections : [];
      };
      return {
        id: `custom-${seed}`,
        name: names.join(' → '),
        version: '1.0.0',
        description: '自定义结构',
        levels: names.map((name, index) => ({
          key: keys[index],
          name,
          plural: name,
          hours: index === last - 1,
          ...(index === last ? { generated: 'from-parent-hours' } : {}),
        })),
        courseFields: [
          { key: 'name', name: '课程名称', type: 'text', required: true },
          { key: 'teacher', name: '课程教师', type: 'text' },
          { key: 'school', name: '所属单位', type: 'text' },
          { key: 'department', name: '所属院系', type: 'text' },
          { key: 'level', name: '面向层次', type: 'select', options: ['本科', '高职', '中职', '研究生', '企业'] },
          { key: 'term', name: '选择学期', type: 'text', required: true },
          { key: 'credits', name: '学分', type: 'text' },
        ],
        obe: { enabled: true, objectiveKinds: ['知识', '能力', '素质'], requireAssessment: true },
        hours: { lessonsPerHour: 1, rounding: 'round' },
        artifacts: [
          { ...(template?.artifacts?.find((a) => a.key === 'plan') ?? { key: 'plan', name: '教学实施方案' }), scope: 'course', count: 'one', sections: sectionsOf('plan') },
          { ...(template?.artifacts?.find((a) => a.key === 'taskbook') ?? { key: 'taskbook', name: '任务书' }), scope: keys[last - 1], count: 'per-node', sections: sectionsOf('taskbook') },
          { ...(template?.artifacts?.find((a) => a.key === 'lessonplan') ?? { key: 'lessonplan', name: '教案' }), scope: keys[last], count: 'per-node', sections: sectionsOf('lessonplan') },
          { ...(template?.artifacts?.find((a) => a.key === 'case') ?? { key: 'case', name: '案例' }), scope: keys[Math.max(0, last - 1)], count: 'many', sections: sectionsOf('case') },
        ],
      };
    };

    function Gallery({ courses, onOpen, onPin, onEdit, onDelete, onVersions, onBackupCourse }) {
      const [menu, setMenu] = useState(null);
      const [page, setPage] = useState(0);
      const pageSize = 10;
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
      menu
        ? (() => {
            const entry = courses.find((item) => item.id === menu.id);
            if (!entry) return null;
            const row = (label, run, danger) =>
              h(
                'button',
                {
                  className: danger ? 'lw-menu-item lw-menu-danger' : 'lw-menu-item',
                  onClick: () => {
                    setMenu(null);
                    run();
                  },
                },
                label,
              );
            const width = window.innerWidth || 1200;
            const height = window.innerHeight || 800;
            const gap = 6;
            const top = Math.max(8, Math.min(menu.bottom + gap, height - 220));
            const right = Math.max(8, Math.min(width - menu.right, width - 160));
            return h(
              'div',
              { className: 'lw-menu', style: { position: 'fixed', top, right, left: 'auto', width: 'max-content', minWidth: 0, zIndex: 2147483000 } },
              row(entry.pinned ? '取消置顶' : '置顶到最前', () => onPin?.(entry)),
              row('编辑信息', () => onEdit?.(entry)),
              row('版本历史', () => onVersions?.(entry)),
              row('导出课程包', () => onBackupCourse?.(entry)),
              row('导出学生版课程包', () => onBackupCourse?.(entry, true)),
              row('删除课程', () => onDelete?.(entry), true),
            );
          })()
        : null,
        h(
          'div',
          { className: 'lw-gallery-grid' },
          visible.map((entry) => {
            const hue = hueOf(entry.name);
            const initial = (entry.name || '课').trim().slice(0, 1);
            return h(
              'div',
              { key: entry.id, className: `lw-course ${menu?.id === entry.id ? 'lw-course-menu-open' : ''}` },
              h(
                'div',
                {
                  className: 'lw-cover',
                  onClick: () => onOpen(entry.id),
                  style: {
                    background: `linear-gradient(135deg, hsl(${hue} 58% 54%), hsl(${(hue + 36) % 360} 64% 38%))`,
                  },
                },
                h('span', null, initial),
                h(
                  'span',
                  {
                    className: `lw-cover-badge ${entry.origin ? 'lw-cover-badge-adopted' : ''}`,
                    title: entry.origin
                      ? `采用自：${entry.origin.name || entry.origin.from || '共享课程'}${entry.origin.teacher ? `（${entry.origin.teacher}）` : ''}`
                      : entry.pinned
                        ? '原创 · 置顶'
                        : '自建原创',
                  },
                  h('i', null, entry.origin ? '采用' : '原创'),
                ),
              ),
              h(
                'div',
                { className: 'lw-course-body', onClick: () => onOpen(entry.id) },
                h(
                  'div',
                  { className: 'lw-course-titlerow' },
                  h('div', { className: 'lw-course-name' }, entry.name || entry.id),
                  h(
                    'div',
                    { className: 'lw-menu-wrap', onClick: (event) => event.stopPropagation() },
                    h(
                      'button',
                      {
                        className: 'lw-more',
                        title: '更多操作',
                        'aria-label': '更多操作',
                        onClick: (event) => {
                          const rect = event.currentTarget.getBoundingClientRect();
                          setMenu(
                    menu?.id === entry.id
                      ? null
                      : { id: entry.id, right: rect.right, bottom: rect.bottom },
                  );
                        },
                      },
                      '⋯',
                    ),
                  ),
                ),
                h(
                  'div',
                  { className: 'lw-course-chips' },
                  h('span', { className: 'lw-chip' }, entry.term || '未定学期'),
                  h('span', { className: 'lw-chip' }, `${entry.units ?? 0} 单元`),
                  h('span', { className: 'lw-chip', title: '课程总学时' }, `${entry.hours ?? entry.lessons ?? 0} 课时`),
                  h('span', { className: 'lw-chip', title: '资料库文件数' }, `${entry.materials ?? 0} 份资料`),
                  entry.origin
                    ? h(
                        'span',
                        {
                          className: 'lw-chip lw-chip-origin',
                          title: `采用自 ${entry.origin.name || entry.origin.from || '共享课程'}${entry.origin.teacher ? ` · ${entry.origin.teacher}` : ''}${entry.origin.adoptedAt ? ` · ${String(entry.origin.adoptedAt).slice(0, 10)}` : ''}`,
                        },
                        `采用·${entry.origin.name || entry.origin.teacher || '共享'}`,
                      )
                    : null,
                ),
              ),
            );
          }),
        ),
        courses.length > pageSize
          ? h(
              'div',
              { className: 'lw-pager lw-pager-bottom lw-home-pager' },
              h('button', { className: 'lw-page', disabled: current === 0, onClick: () => { setMenu(null); setPage(current - 1); } }, '上一页'),
              h('span', { className: 'lw-count lw-page-now' }, `第 ${current + 1} / ${totalPages} 页`),
              h('button', { className: 'lw-page', disabled: current >= totalPages - 1, onClick: () => { setMenu(null); setPage(current + 1); } }, '下一页'),
            )
          : null,
      );
    }

    /** The 三尺讲台 home: brand, the two tabs, and whichever course list applies. */
    function Home({ call, onNotice, onOpenPackage, onAdoptPackage, courses, query, onQuery, onOpen, onNew, onTrash, onBackup, canNew, connecting, diag, onDiag, onRetry, busy, onPin, onEdit, onDelete, onVersions, onBackupCourse }) {
      const [tab, setTab] = useState('teach');
      const [devOpen, setDevOpen] = useState(false);
      return h(
        'div',
        { className: 'lw-home' },
        h(
          'div',
          { className: 'lw-brand' },
          h('span', { className: 'lw-brand-mark' }, h(PodiumMark, { size: 21 })),
          h(
            'div',
            null,
            h('div', { className: 'lw-brand-name' }, '三尺讲台'),
            h('div', { className: 'lw-brand-sub' }, '从课程标准到每一课时 · 教学设计与教材同源'),
          ),
          h('div', { className: 'lw-grow' }),
          devOpen
            ? h(
                'div',
                { className: 'lw-dev' },
                h(
                  'div',
                  { className: 'lw-dev-head' },
                  h('span', { className: 'lw-dev-title' }, '开发小助手'),
                  h('span', { className: 'lw-grow' }),
                  h('button', { className: 'lw-btn lw-btn-ghost', onClick: onDiag }, '诊断'),
                  h('button', { className: 'lw-btn lw-btn-ghost', onClick: onRetry, disabled: busy }, '重连'),
                  h('button', { className: 'lw-dev-close', title: '收起', onClick: () => setDevOpen(false) }, '×'),
                ),
                h('pre', { className: 'lw-dev-pre' }, diag || '点「诊断」看通道状态。'),
              )
            : null,
          h('input', {
            className: 'lw-search lw-gallery-search',
            placeholder: '搜索课程…',
            value: query,
            onChange: (event) => onQuery(event.target.value),
          }),
          h('button', { className: 'lw-btn lw-btn-backup', onClick: onBackup, title: '把工作台打包备份，或从备份文件恢复课程' }, h(LibIcon, { name: 'backup', size: 13 }), '备份 / 恢复'),
          h('button', { className: 'lw-btn lw-btn-ghost', onClick: onTrash, title: '回收站：删除的课程保留 30 天' }, '回收站'),
          h('button', { className: 'lw-btn lw-btn-primary', onClick: onNew, disabled: !canNew }, '新建课程'),
          h(
            'button',
            {
              className: `lw-dev-toggle ${devOpen ? 'lw-dev-toggle-on' : ''}`,
              title: '开发小助手：通道诊断与重连',
              onClick: () => setDevOpen((current) => !current),
            },
            '开发小助手',
          ),
        ),
        h(
          'div',
          { className: 'lw-tabs' },
          [
            ['teach', '我的课程', '自己编的 + 采用同事的，都是我的课，可直接编辑上课'],
            ['learn', '共享课程', '教研组同事教过、还没采用的课程包，只读预览'],
          ].map(([key, label, hint]) =>
            h(
              'button',
              { key, title: hint, className: `lw-tab ${tab === key ? 'lw-tab-on' : ''}`, onClick: () => setTab(key) },
              label,
            ),
          ),
          h('span', { className: 'lw-tab-hint' }, tab === 'teach' ? '自己编的 + 采用同事的，都能直接上课' : '同事发来、还没采用的课程包，先预览再采用'),
          tab === 'learn'
            ? h(
                'button',
                {
                  className: 'lw-btn lw-btn-primary lw-btn-compact',
                  style: { alignSelf: 'center' },
                  onClick: () => document.getElementById('lw-import-file')?.click(),
                },
                '导入课程包',
              )
            : null,
        ),
        h(
          'div',
          { className: 'lw-home-body' },
          tab === 'teach'
            ? courses.length > 0
              ? h(Gallery, { courses, onOpen, onPin, onEdit, onDelete, onVersions, onBackupCourse })
              : h(
                  'div',
                  { className: 'lw-gallery' },
                  h(
                    'div',
                    { className: 'lw-learn-empty' },
                    h('div', { className: 'lw-welcome-mark' }, h(PodiumMark, { size: 26 })),
                    h('div', { className: 'lw-welcome-title' }, '还没有课程'),
                    h(
                      'div',
                      { className: 'lw-welcome-sub' },
                      '选一个规范包建课：章节、课时与四类材料都会按它的形状长出来。',
                    ),
                    h(
                      'div',
                      { style: { marginTop: 18 } },
                      h('button', { className: 'lw-btn lw-btn-primary', onClick: onNew, disabled: !canNew }, '新建课程'),
                    ),
                  ),
                )
            : h(ImportedPackages, { call, onNotice: onNotice ?? (() => {}), onOpenPackage: onOpenPackage ?? null, onAdopt: onAdoptPackage ?? null }),
          connecting
            ? h('div', { className: 'lw-pick-hint', style: { textAlign: 'center', marginTop: 8 } }, '（正在连接当前会话…）')
            : null,
        ),
      );
    }

    const escapeHtml = (text) =>
      String(text ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

    const textToHtml = (text) =>
      String(text ?? '')
        .split(/\n{2,}/)
        .map((block) => `<p>${escapeHtml(block).replace(/\n/g, '<br>')}</p>`)
        .join('');
    /** "共享课程" is the drawer for course packages other teachers hand over. */
    function ImportedPackages({ call, onNotice, onOpenPackage, onAdopt }) {
      const [items, setItems] = useState(null);
      const [page, setPage] = useState(0);
      const [busy, setBusy] = useState(false);
      const [detail, setDetail] = useState(null);
      const [nodeId, setNodeId] = useState(null);
      const [password, setPassword] = useState('');
      const [needPassword, setNeedPassword] = useState('');
      const inputRef = useRef(null);
      const pwdInputRef = useRef(null);

      const pulseSharedPassword = ({ error = false, select = false } = {}) => {
        const focus = () => {
          const input = pwdInputRef.current;
          if (!input) return;
          input.focus();
          if (select && input.value && typeof input.select === 'function') input.select();
          input.scrollIntoView?.({ block: 'center', behavior: 'smooth' });
          const rgb = error ? '220,38,38' : '37,99,235';
          input.animate?.(
            [
              { boxShadow: `0 0 0 0 rgba(${rgb},.42)` },
              { boxShadow: `0 0 0 9px rgba(${rgb},0)` },
            ],
            { duration: 650, easing: 'ease-out' },
          );
        };
        focus();
        window.setTimeout(focus, 60);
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
          const result = await call('importedimport', { fileName: file.name, archiveBase64: base64, password: pwd || undefined });
          if (!result.ok) {
            if (result.code === 'password-required' || result.code === 'password-wrong') {
              pendingRef.current = file;
              setNeedPassword(
                result.code === 'password-wrong'
                  ? '密码不正确，请重新输入导出时设置的密码'
                  : '备份包已加密，请输入导出时设置的密码',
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
          const brief = packs
            .filter((p) => p.version != null)
            .map((p) => `${p.name} 第 ${p.version} 版（+${p.added} ~${p.updated} -${p.removed}）`)
            .join('；');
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

      const open = async (item) => {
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
        onChange: (event) => upload(event.target.files?.[0]),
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
            needPassword ? '必填' : '备份包必填',
          ),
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
            'aria-invalid': needPassword ? 'true' : undefined,
            onChange: (event) => setPassword(event.target.value),
            onKeyDown: (event) => {
              if (event.key === 'Enter' && needPassword) retryWithPassword();
            },
          }),
          needPassword && pendingRef.current
            ? h('button', { className: 'lw-btn lw-btn-primary lw-btn-compact', disabled: busy || !password, onClick: retryWithPassword }, '用密码重试')
            : null,
        ),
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
        const readOnly = () => onNotice({ text: '这是别人共享的课程包，只能查看，不能修改' });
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
              onBackup: readOnly,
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
              onPrompt: () => {},
              onConfirm: () => {},
            });
          }
          if (tab === 'homework') {
            return h(HomeworkPanel, {
              course: detail,
              rows: flat,
              scope: 'homework',
              mutate: readonlyMutate,
              onExport: readOnly,
              onNotice,
            });
          }
          if (tab === 'exam') {
            return h(HomeworkPanel, {
              course: detail,
              rows: flat,
              scope: 'exam',
              mutate: readonlyMutate,
              onExport: readOnly,
              onNotice,
            });
          }
          return h(
            'div',
            { className: 'lw-pack-body' },
            h(
              'div',
              { className: 'lw-pack-tree' },
              flat.map((entry) =>
                h(
                  'div',
                  {
                    key: entry.node.id,
                    role: 'button',
                    tabIndex: 0,
                    className: `lw-item lw-node ${entry.node.id === nodeId ? 'lw-item-on' : ''} ${entry.node.keyPoint ? 'lw-node-key' : ''}`,
                    style: { '--lw-indent': `${8 + entry.depth * 18}px` },
                    onClick: () => setNodeId(entry.node.id),
                  },
                  entry.number ? h('span', { className: 'lw-node-no', title: '按当前位置自动编号' }, entry.number) : null,
                  entry.node.keyPoint ? h('span', { className: 'lw-node-key-mark', title: '重点节点' }, '★') : null,
                  h('span', { className: 'lw-item-title' }, entry.node.title || '（未命名）'),
                  entry.node.hours ? h('span', { className: 'lw-item-meta' }, `${entry.node.hours} 学时`) : null,
                ),
              ),
            ),
            h(
              'div',
              { className: 'lw-pack-main' },
              active
                ? h(
                    'div',
                    null,
                    h('div', { className: 'lw-mid-title', style: { marginBottom: 10 } }, active.title || '（未命名）'),
                    h('div', {
                      className: 'lw-rich-body lw-pack-content',
                      'data-article-preset': active.articlePreset || undefined,
                      dangerouslySetInnerHTML: { __html: active.contentHtml ? renderMathInHtml(sanitizeRichHtml(active.contentHtml), 'html') : '<p class="lw-count">这一节没有正文</p>' },
                    }),
                    (active.resources ?? []).length > 0
                      ? h('div', { className: 'lw-ov-hint' }, '资料：' + active.resources.map((item) => item.name).join('、'))
                      : null,
                  )
                : h('div', { className: 'lw-empty-block' }, '左侧选一节看看'),
            ),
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
              h('div', { className: 'lw-count' }, [detail.fields?.teacher, detail.fields?.term, detail.packageMeta?.version ? '第 ' + detail.packageMeta.version + ' 版' : null, detail.packageMeta?.exportedAt ? '导出于 ' + String(detail.packageMeta.exportedAt).replace('T', ' ').slice(0, 16) : null, '只读']
                .filter(Boolean)
                .join(' · ')),
            ),
            h(
              'div',
              { className: 'lw-seg lw-seg-raised' },
              [
                ['overview', '总览'],
                ['outline', '结构'],
                ['assets', '资料库'],
                ['homework', '作业库'],
                ['exam', '考试题库'],
              ].map(([key, label]) =>
                h(
                  'button',
                  { key, className: `lw-seg-item ${tab === key ? 'lw-seg-on' : ''}`, onClick: () => setTab(key) },
                  label,
                ),
              ),
            ),
            h('div', { className: 'lw-grow' }),
            h(
              'button',
              { className: 'lw-btn lw-btn-back', onClick: () => setDetail(null), title: '返回课程包列表' },
              h('span', { className: 'lw-back-mark' }, h(LibIcon, { name: 'left', size: 15, strokeWidth: 2 })),
              '返回课程包',
            ),
          ),
          h('div', { className: 'lw-home-body' }, body),
        );
      }

      const list = items ?? [];
      const pageSize = 10;
      const totalPages = Math.max(1, Math.ceil(list.length / pageSize));
      const current = Math.min(page, totalPages - 1);
      const visible = list.slice(current * pageSize, (current + 1) * pageSize);
      return h(
        'div',
        { className: 'lw-gallery' },
        fileInput,
        list.length === 0
          ? h(
              'div',
              { className: 'lw-learn-empty' },
              h('div', { className: 'lw-welcome-mark' }, h(PodiumMark, { size: 26 })),
              h('div', { className: 'lw-welcome-title' }, '还没有共享课程'),
              h(
                'div',
                { className: 'lw-welcome-sub' },
                '同事把教过的课打包成加密备份包（.dshbak）发给你，导入后就能只读浏览；点「采用」就复制成自己的课，拿来直接用。备份包必须输入导出时设置的密码。',
              ),
              h(
                'button',
                {
                  className: 'lw-btn lw-btn-primary',
                  style: { marginTop: 14 },
                  disabled: busy,
                  onClick: pick,
                  title: '导入加密备份包（.dshbak）',
                },
                busy ? '导入中…' : '导入加密备份包（.dshbak）',
              ),
              passwordField,
            )
          : h(
              'div',
              null,
              h(
                'div',
                { className: 'lw-gallery-grid' },
                visible.map((item) => {
                  const hue = hueOf(item.name || '课');
                  const initial = (item.name || '课').trim().slice(0, 1);
                  return h(
                    'div',
                    { key: item.id, className: 'lw-course' },
                    h(
                      'div',
                      {
                        className: 'lw-cover',
                        onClick: () => void open(item),
                        style: {
                          background: `linear-gradient(135deg, hsl(${hue} 58% 54%), hsl(${(hue + 36) % 360} 64% 38%))`,
                        },
                      },
                      h('span', null, initial),
                      h('span', { className: 'lw-cover-badge' }, h('i', null, '共享')),
                    ),
                    h(
                      'div',
                      { className: 'lw-course-body', onClick: () => void open(item) },
                      h('div', { className: 'lw-course-titlerow' }, h('div', { className: 'lw-course-name' }, item.name || '未命名课程')),
                      h(
                        'div',
                        { className: 'lw-package-author' },
                        h('span', { className: 'lw-package-author-label' }, '原创作者'),
                        h('b', null, item.teacher || '未署名'),
                      ),
                      h(
                        'div',
                        { className: 'lw-course-chips' },
                        h('span', { className: 'lw-chip' }, item.term || '未定学期'),
                        h('span', { className: 'lw-chip' }, `${item.chapters} 章`),
                        h('span', { className: 'lw-chip' }, `${item.hours} 学时`),
                        item.version != null ? h('span', { className: 'lw-chip' }, '第 ' + item.version + ' 版') : null,
                        item.changes?.from != null ? h('span', { className: 'lw-chip' }, '较上版 +' + item.changes.added + ' ~' + item.changes.updated + ' -' + item.changes.removed) : null,
                      ),
                      h(
                        'div',
                        { className: 'lw-course-foot', onClick: (event) => event.stopPropagation() },
                        h('button', { className: 'lw-btn lw-btn-primary lw-btn-compact', onClick: () => void open(item) }, '打开'),
                        h(
                          'button',
                          {
                            className: 'lw-btn lw-btn-ghost lw-btn-compact',
                            onClick: () => (onAdopt ? onAdopt(item) : onNotice({ text: '采用功能未连接' })),
                            title: '复制成我自己的课，可以布置作业、安排考试',
                          },
                          '采用',
                        ),
                        h('div', { className: 'lw-grow' }),
                        h(
                          'button',
                          { className: 'lw-btn lw-btn-ghost lw-btn-compact', style: { color: '#dc2626' }, onClick: () => void remove(item) },
                          '移除',
                        ),
                      ),
                    ),
                  );
                }),
              ),
              list.length > pageSize
                ? h(
                    'div',
                    { className: 'lw-pager lw-pager-bottom lw-home-pager' },
                    h('button', { className: 'lw-page', disabled: current === 0, onClick: () => setPage(current - 1) }, '上一页'),
                    h('span', { className: 'lw-count lw-page-now' }, `第 ${current + 1} / ${totalPages} 页`),
                    h('button', { className: 'lw-page', disabled: current >= totalPages - 1, onClick: () => setPage(current + 1) }, '下一页'),
                  )
                : null,
              passwordField,
            ),
      );
    }

    const PV_FONT_SIZES = [16, 20, 28, 32, 36, 48, 72];

    const PV_INK_COLORS = [
      { key: 'yellow', label: '黄色荧光笔', color: '#facc15', width: 20, alpha: 0.45 },
      { key: 'green', label: '绿色荧光笔', color: '#4ade80', width: 20, alpha: 0.45 },
      { key: 'pink', label: '粉色荧光笔', color: '#f472b6', width: 20, alpha: 0.45 },
      { key: 'red', label: '红色标注', color: '#ef4444', width: 4, alpha: 0.9 },
      { key: 'blue', label: '蓝色标注', color: '#2563eb', width: 4, alpha: 0.9 },
    ];

    /** Full-panel teaching preview: maximise the node body, switch chapters on the right, zoom type and annotate on the fly. */
    function TextbookPreview({ course, pack, node, onSelectNode, onClose, loadMedia }) {
      const [fontSize, setFontSize] = useState(16);
      const [inkOn, setInkOn] = useState(false);
      const [inkKey, setInkKey] = useState('yellow');
      const [sideOpen, setSideOpen] = useState(true);
      const [inkRev, setInkRev] = useState(0);
      const [animRev, setAnimRev] = useState(0);
      const [fullScreen, setFullScreen] = useState(false);
      const docRef = useRef(null);
      const pageRef = useRef(null);
      const stageRef = useRef(null);
      const contentRef = useRef(null);
      const canvasRef = useRef(null);
      const strokesRef = useRef({});
      const drawingRef = useRef(null);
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
            Promise.resolve(document.exitFullscreen()).catch(() => {});
          }
        } catch {}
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
      const nodeNumber = ordinals.get(node?.id) ?? '';
      const crumb = pathTitles(course?.nodes ?? [], node?.id, [], ordinals, true);
      const ink = PV_INK_COLORS.find((item) => item.key === inkKey) ?? PV_INK_COLORS[0];
      const strokes = strokesRef.current[node?.id] ?? [];

      const repaint = () => {
        const canvas = canvasRef.current;
        const page = pageRef.current;
        if (!canvas || !page) return;
        const w = page.clientWidth;
        const h = page.clientHeight;
        if (canvas.width !== w || canvas.height !== h) {
          canvas.width = w;
          canvas.height = h;
        }
        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        ctx.clearRect(0, 0, w, h);
        for (const stroke of strokesRef.current[node?.id] ?? []) {
          drawStroke(ctx, stroke);
        }
        if (drawingRef.current) drawStroke(ctx, drawingRef.current);
      };

      useEffect(() => { repaint(); }, [node?.id, inkRev, fontSize]);

      useEffect(() => {
        const page = pageRef.current;
        if (!page || typeof ResizeObserver === 'undefined') return undefined;
        const observer = new ResizeObserver(() => repaint());
        observer.observe(page);
        return () => observer.disconnect();
      }, [node?.id]);

      useEffect(() => {
        const onKey = (event) => {
          if (event.key === 'Escape') closePreview();
          else if ((event.ctrlKey || event.metaKey) && (event.key === '=' || event.key === '+')) { event.preventDefault(); stepFontSize(1); }
          else if ((event.ctrlKey || event.metaKey) && event.key === '-') { event.preventDefault(); stepFontSize(-1); }
        };
        document.addEventListener('keydown', onKey);
        return () => document.removeEventListener('keydown', onKey);
      }, []);

      // Enter real fullscreen for projecting; leave preview when the browser exits fullscreen.
      useEffect(() => {
        try {
          if (document.documentElement?.requestFullscreen) {
            Promise.resolve(document.documentElement.requestFullscreen()).catch(() => {});
          }
        } catch {}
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

      // Mouse-wheel zoom over the content (Ctrl/Alt+wheel), kept in the background without a toolbar toggle.
      useEffect(() => {
        const stage = stageRef.current;
        if (!stage) return undefined;
        const onWheel = (event) => {
          if (!event.ctrlKey && !event.altKey) return;
          event.preventDefault();
          stepFontSize(event.deltaY < 0 ? 1 : -1);
        };
        stage.addEventListener('wheel', onWheel, { passive: false });
        return () => stage.removeEventListener('wheel', onWheel);
      }, []);

      // Local image paths stored in the HTML need the host's blob-URL resolution.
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
      }, [node?.id, node?.contentHtml]);

      // Stagger the entry animations of each animated block, and replay on demand.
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
      }, [node?.id, node?.contentHtml, animRev]);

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

      const step = (dir) => {
        const index = flat.findIndex((item) => item.id === node?.id);
        const next = flat[index + dir];
        if (next) onSelectNode(next.id);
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
            h('span', { className: 'lw-tool-sep' }),
            h('span', { className: 'lw-pv-label' }, '字号'),
            h(
              'select',
              {
                className: 'lw-pv-size',
                value: fontSize,
                title: '正文字号（按住 Ctrl 或 Alt 滚动鼠标滚轮也可调节）',
                onChange: (event) => setFontSize(Number(event.target.value)),
              },
              PV_FONT_SIZES.map((size) => h('option', { key: size, value: size }, `${size}px`)),
            ),
            h('button', { className: 'lw-btn lw-btn-ghost lw-btn-compact', title: '按顺序重播本节的块级动画', onClick: () => setAnimRev((value) => value + 1) }, '重播动画'),
            h('span', { className: 'lw-tool-sep' }),
            h('span', { className: 'lw-pv-label' }, '标注'),
            h('button', { className: `lw-btn lw-btn-compact ${inkOn ? 'lw-btn-primary' : ''}`, title: inkOn ? '关闭标注，恢复滚动阅读' : '在正文上画荧光笔/标注线', onClick: () => setInkOn((value) => !value) }, inkOn ? '标注中' : '开启标注'),
            ...PV_INK_COLORS.map((item) =>
              h('button', {
                key: item.key,
                className: `lw-pv-swatch ${inkKey === item.key ? 'lw-pv-swatch-on' : ''}`,
                style: { background: item.color },
                title: item.label,
                'aria-label': item.label,
                onClick: () => { setInkKey(item.key); setInkOn(true); },
              }),
            ),
            h('button', { className: 'lw-btn lw-btn-ghost lw-btn-compact', disabled: !strokes.length, title: '撤销最后一笔', onClick: undoInk }, '撤销'),
            h('button', { className: 'lw-btn lw-btn-ghost lw-btn-compact', disabled: !strokes.length, title: '清空本节标注', onClick: clearInk }, '清空'),
            h('span', { className: 'lw-tool-sep' }),
            h('button', { className: 'lw-btn lw-btn-ghost lw-btn-compact', title: sideOpen ? '收起章节栏' : '展开章节栏', onClick: () => setSideOpen((value) => !value) }, sideOpen ? '隐藏章节' : '章节'),
            fullScreen
              ? null
              : h('button', {
                  className: 'lw-btn lw-btn-ghost lw-btn-compact',
                  title: '全屏显示（Esc 退出）',
                  onClick: () => { try { Promise.resolve(document.documentElement?.requestFullscreen?.()).catch(() => {}); } catch {} },
                }, '全屏'),
            h('button', { className: 'lw-btn lw-btn-primary lw-btn-compact', title: '退出预览（Esc）', onClick: closePreview }, '退出预览'),
          ),
        ),
        h(
          'div',
          { className: 'lw-pv-main' },
          h(
            'div',
            { className: 'lw-pv-stage', ref: stageRef },
            h(
              'div',
              { className: 'lw-pv-page', ref: pageRef },
              h(
                'div',
                { className: 'lw-pv-doc', ref: docRef, style: { zoom: scale } },
                h(
                  'div',
                  { className: 'lw-pv-head' },
                  nodeNumber ? h('span', { className: 'lw-node-no' }, nodeNumber) : null,
                  h('span', { className: 'lw-pv-title' }, node?.title || '（未命名）'),
                ),
                h('div', {
                  ref: contentRef,
                  className: 'lw-rich-body',
                  'data-article-preset': node?.articlePreset || undefined,
                  dangerouslySetInnerHTML: { __html: node?.contentHtml ? renderMathInHtml(sanitizeRichHtml(node.contentHtml), 'html') : '<p class="lw-count">这一节还没有正文</p>' },
                }),
              ),
              h('canvas', {
                ref: canvasRef,
                className: `lw-pv-ink ${inkOn ? 'lw-pv-ink-on' : ''}`,
                style: { pointerEvents: inkOn ? 'auto' : 'none' },
                onPointerDown: onDown,
                onPointerMove: onMove,
                onPointerUp: onUp,
                onPointerCancel: onUp,
              }),
            ),
          ),
          sideOpen
            ? h(
                'aside',
                { className: 'lw-pv-side' },
                h('div', { className: 'lw-pv-side-head' }, `章节目录 · ${flat.length} 节`, h('span', { className: 'lw-grow' }), h('button', { className: 'lw-btn lw-btn-ghost lw-btn-compact', title: '收起', onClick: () => setSideOpen(false) }, '×')),
                h(
                  'div',
                  { className: 'lw-pv-side-list' },
                  flat.map((item) =>
                    h(
                      'button',
                      {
                        key: item.id,
                        className: `lw-pv-item ${item.id === node?.id ? 'lw-pv-item-on' : ''}`,
                        'data-depth': Math.min(item.depth ?? 0, 3),
                        title: item.title || '（未命名）',
                        onClick: () => onSelectNode(item.id),
                      },
                      h('span', { className: 'lw-pv-item-no' }, ordinals.get(item.id) ?? ''),
                      h('span', { className: 'lw-pv-item-txt' }, item.title || '（未命名）'),
                    ),
                  ),
                ),
              )
            : h('button', { className: 'lw-btn lw-pv-side-toggle', title: '展开章节目录', onClick: () => setSideOpen(true) }, '章节目录'),
        ),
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
        for (let i = 1; i < points.length; i += 1) ctx.lineTo(points[i].x, points[i].y);
        ctx.stroke();
      }
      ctx.restore();
    }

    /** One skeleton node: its own prose, plus the real files it uses. */
    function NodePanel({ course, node, pack, mutate, onRename, onRemove, onMarkProgress, onPreview, loadMedia, onUploadFile, onImportFile, onExport, onOpenHomework, onEditHours, onLoadAssets, onReveal }) {
      const [pickerOpen, setPickerOpen] = useState(false);
      const [pickerQuery, setPickerQuery] = useState('');
      const [picked, setPicked] = useState([]);
      const [library, setLibrary] = useState([]);
      const [picking, setPicking] = useState(false);
      const [formulaInsert, setFormulaInsert] = useState(null);
      const nodeHomework = (course.homework ?? []).filter((item) => item.nodeId === node.id);
      const resources = node.resources ?? [];
      const levelName = (pack?.levels ?? []).find((level) => level.key === node.levelKey)?.name ?? '节点';
      const hoursValue = nodeHours(pack, node);
      const nodeOrdinals = nodeNumbers(course.nodes ?? []);
      const nodeNumber = nodeOrdinals.get(node.id) ?? '';

      const saveResources = (next) => void mutate('node', { op: 'update', nodeId: node.id, patch: { resources: next } });

      const attachPath = (name, filePath) => {
        if (resources.some((item) => item.path === filePath)) return;
        saveResources([
          ...resources,
          { id: `r-${Date.now().toString(36)}`, name, path: filePath, kind: 'file', addedAt: new Date().toISOString() },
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
          pathTitles(course.nodes, node.id, [], null, true)
            ? h('div', { className: 'lw-crumb' }, pathTitles(course.nodes, node.id, [], null, true))
            : null,
          h(
            'div',
            { className: 'lw-node-heading' },
            nodeNumber ? h('span', { className: 'lw-node-no', title: '按当前位置自动编号' }, nodeNumber) : null,
            h('div', { className: 'lw-mid-title' }, node.title || '（未命名）'),
          ),
          h(
            'div',
            { className: 'lw-chips' },
            hoursValue > 0
              ? h(
                  'button',
                  {
                    className: 'lw-chip lw-chip-link',
                    onClick: () => onEditHours?.(node),
                    title: node.hoursOverride !== undefined ? '章课时（下级合计，可修改）' : '修改学时',
                  },
                  `${hoursValue} 学时`,
                )
              : null,
            h('span', { className: 'lw-chip' }, `${levelName}级`),
            h('span', { className: 'lw-chip' }, `${resources.length} 份资料`),
            node.keyPoint ? h('span', { className: 'lw-chip lw-chip-key', title: '已在结构树中突出显示' }, '★ 重点') : null,
            nodeHomework.length > 0
              ? h(
                  'button',
                  { className: 'lw-chip lw-chip-link', onClick: onOpenHomework, title: '查看这份作业的布置情况' },
                  `已布置 ${nodeHomework.length} 项作业`,
                )
              : null,
          ),
          h(
            'div',
            { style: { display: 'flex', gap: 6, marginTop: 10, flexWrap: 'wrap' } },
            onMarkProgress
              ? h(
                  'button',
                  {
                    className: 'lw-btn lw-btn-primary',
                    title: '把已经讲到这个节点的授课班级勾选出来；各班进度独立保存',
                    onClick: () => onMarkProgress(node),
                  },
                  '标记本班讲到这里',
                )
              : null,
            onPreview
              ? h(
                  'button',
                  {
                    className: 'lw-btn lw-btn-backup',
                    title: '教学预览：最大化当前节正文，右侧切换章节，支持放大字号与荧光笔标注',
                    onClick: () => onPreview(node),
                  },
                  '教学预览',
                )
              : null,
            h('button', { className: 'lw-btn', onClick: () => onRename?.() }, '重命名'),
            h('button', { className: 'lw-btn lw-btn-ghost', onClick: () => onRemove?.() }, '删除'),
          ),
        ),
        h(
          'div',
          { className: 'lw-resbar' },
          h('span', { className: 'lw-matbar-cap' }, '本节点资料'),
          h(
            'button',
            { className: 'lw-matbtn', onClick: uploadResource, title: '上传课件、教案、案例等文件' },
            '+ 上传资料',
          ),
          h(
            'button',
            { className: 'lw-matbtn', onClick: () => void openLibrary(), title: '从资料库里挑已有文件' },
            picking ? '读取中…' : '从资料库关联',
          ),
          resources.length === 0
            ? h('span', { className: 'lw-count' }, '课件、教案、案例以文件形式挂在这里，正文只写你自己的话')
            : null,
        ),
        resources.length > 0
          ? h(
              'div',
              { className: 'lw-reslist' },
              resources.map((item) =>
                h(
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
                      onClick: () => saveResources(resources.filter((entry) => entry.id !== item.id)),
                    },
                    '移除',
                  ),
                ),
              ),
            )
          : null,
        h(
          'div',
          { style: { display: 'flex', flexDirection: 'column', flex: 1, minHeight: 0, overflow: 'hidden' } },
          h(RichText, {
            key: node.id,
            nodeId: node.id,
            html: node.contentHtml,
            plain: node.content,
            articlePreset: node.articlePreset ?? '',
            onSave: (value, preset) =>
              mutate('node', {
                op: 'update',
                nodeId: node.id,
                patch: { contentHtml: value, articlePreset: preset ?? '' },
              }),
            onUploadFile,
            resolveUrl: loadMedia,
            onImport: onImportFile,
            onUploadMedia: () => onUploadFile,
            onAddMediaPath: null,
            onExport,
            onFormula: (insert, opts) => setFormulaInsert({ insert, initial: opts?.initial ?? '', display: opts?.display ?? false }),
          }),
        ),
        formulaInsert
          ? h(MathDialog, {
              initial: formulaInsert.initial,
              initialDisplay: formulaInsert.display,
              onApply: (latex) => { formulaInsert.insert(latex); setFormulaInsert(null); },
              onClose: () => setFormulaInsert(null),
            })
          : null,
        pickerOpen
          ? h(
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
                  h('button', { className: 'lw-btn lw-btn-ghost', onClick: () => setPickerOpen(false) }, '关闭'),
                ),
                h('input', {
                  className: 'lw-input',
                  placeholder: '搜索文件名…',
                  value: pickerQuery,
                  onChange: (event) => setPickerQuery(event.target.value),
                }),
                h(
                  'div',
                  { className: 'lw-picker-body' },
                  (() => {
                    const query = pickerQuery.trim().toLowerCase();
                    const rows = library.filter(
                      (asset) => !query || asset.name.toLowerCase().includes(query.replace(/^[a-z0-9]+-/, '')),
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
                          onClick: () =>
                            setPicked((current) =>
                              current.includes(asset.path)
                                ? current.filter((path) => path !== asset.path)
                                : [...current, asset.path],
                            ),
                        },
                        h('span', { className: 'lw-picker-check' }, linked ? '✓' : checked ? '☑' : '☐'),
                        h('span', { className: 'lw-resext' }, extOf(name)),
                        h('span', { className: 'lw-resname' }, name),
                        h('span', { className: 'lw-grow' }),
                        linked
                          ? h('span', { className: 'lw-pill lw-pill-muted' }, '已关联')
                          : h('span', { className: 'lw-count' }, formatSize(asset.size)),
                      );
                    });
                  })(),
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
                        const additions = picked
                          .map((path) => library.find((asset) => asset.path === path))
                          .filter(Boolean)
                          .filter((asset) => !resources.some((item) => item.path === asset.path))
                          .map((asset, index) => ({
                            id: `r-${Date.now().toString(36)}-${index}`,
                            name: asset.name.replace(/^[a-z0-9]+-/, ''),
                            path: asset.path,
                            kind: 'file',
                            addedAt: new Date().toISOString(),
                          }));
                        if (additions.length > 0) saveResources([...resources, ...additions]);
                        setPicked([]);
                        setPickerOpen(false);
                      },
                    },
                    picked.length > 0 ? `关联所选（${picked.length}）` : '关联所选',
                  ),
                ),
              ),
            )
          : null,
      );
    }

    const formatSize = (bytes) => {
      if (!Number.isFinite(bytes)) return '';
      if (bytes < 1024) return `${bytes} B`;
      if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
      return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
    };

    const extOf = (name) => {
      const text = String(name ?? '');
      const dot = text.lastIndexOf('.');
      return dot < 0 ? '—' : text.slice(dot + 1).toUpperCase();
    };

    const QUESTION_TYPES = [
      { key: 'choice', name: '选择题' },
      { key: 'judge', name: '判断题' },
      { key: 'blank', name: '填空题' },
      { key: 'short', name: '简答题' },
      { key: 'group', name: '复合题' },
    ];
    const OPTION_LABELS = 'ABCDEFGH'.split('');

    const newQuestion = (kind, counter) => ({
      id: `q-${Date.now().toString(36)}-${counter}`,
      kind,
      stem: '',
      options: kind === 'choice' ? ['', '', '', ''] : undefined,
      answer: kind === 'judge' ? 'true' : '',
      answers: kind === 'blank' ? [''] : undefined,
      points: kind === 'short' ? [] : undefined,
      children: kind === 'group' ? [] : undefined,
      explain: '',
      knowledge: '',
      difficulty: '易',
      score: kind === 'choice' ? 2 : kind === 'judge' ? 1 : 5,
    });

    const scoreOf = (question) =>
      Number(question.score ?? 0) +
      (Array.isArray(question.children) ? question.children.reduce((sum, child) => sum + scoreOf(child), 0) : 0);

    const countQuestions = (questions) =>
      (questions ?? []).reduce((sum, question) => sum + 1 + (Array.isArray(question.children) ? countQuestions(question.children) : 0), 0);

    /** Course start date → "第 7 周 星期二" becomes a real date. */
    const dueDateOf = (homework, course) => {
      if (!homework) return '';
      if (homework.dueDate) return homework.dueDate;
      // an exam schedule already carries a concrete date
      if (homework.date) return homework.date;
      const start = course?.fields?.startDate;
      if (!start) return '';
      const week = Number(homework.week);
      const weekday = Number(homework.weekday);
      if (!Number.isFinite(week) || !Number.isFinite(weekday)) return '';
      const base = new Date(start);
      if (Number.isNaN(base.getTime())) return '';
      base.setDate(base.getDate() + (week - 1) * 7 + (weekday - 1) + Number(homework.extraDays || 0));
      if (Number.isNaN(base.getTime())) return '';
      return base.toISOString().slice(0, 10);
    };

    /** One question editor; `group` recurses into its children. */
    /** Visual LaTeX editor: live KaTeX preview + physics/math symbol palette. */
    function MathDialog({ initial = '', initialDisplay = false, onApply, onClose }) {
      const [latex, setLatex] = useState(initial.replace(/^\$+|\$+$/g, ''));
      const [display, setDisplay] = useState(initialDisplay);
      const preview = useMemo(() => renderMathHtml(`${display ? '$$' : '$'}${latex || 'x^2'}${display ? '$$' : '$'}`), [latex, display]);
      const append = (snippet) => setLatex((prev) => prev + snippet);
      return h(
        'div',
        { className: 'lw-mask', onMouseDown: onClose },
        h(
          'div',
          {
            className: 'lw-modal lw-modal-wide',
            onMouseDown: (event) => event.stopPropagation(),
            onClick: (event) => event.stopPropagation(),
          },
          h(
            'div',
            { className: 'lw-modal-head' },
            h(
              'div',
              null,
              h('h3', null, '插入公式（LaTeX）'),
              h('div', { className: 'lw-modal-sub' }, '可直接输入或粘贴 LaTeX，点符号快速插入；导出 Word 会转成可编辑的原生公式。'),
            ),
            h('button', { className: 'lw-modal-close', title: '关闭', onClick: onClose }, '×'),
          ),
          h(
            'div',
            { className: 'lw-modal-body' },
            h('input', {
              className: 'lw-input',
              placeholder: '例如 F=\\frac{Gm_1m_2}{r^2}，或直接粘贴 LaTeX',
              value: latex,
              onChange: (event) => setLatex(event.target.value),
              style: { fontFamily: 'ui-monospace, Consolas, monospace' },
            }),
            h(
              'div',
              { className: 'lw-math-row' },
              h('span', { className: 'lw-count' }, '显示方式'),
              h(
                'button',
                { className: `lw-btn lw-btn-ghost ${display ? '' : 'lw-btn-primary'}`, onClick: () => setDisplay(false) },
                '行内 $...$',
              ),
              h(
                'button',
                { className: `lw-btn lw-btn-ghost ${display ? 'lw-btn-primary' : ''}`, onClick: () => setDisplay(true) },
                '独占一行 $$...$$',
              ),
            ),
            h('div', { className: 'lw-math-preview', dangerouslySetInnerHTML: { __html: preview } }),
            h('div', { className: 'lw-math-groups' },
              MATH_PALETTE.map((group) =>
                h(
                  'div',
                  { key: group.group },
                  h('div', { className: 'lw-math-group-title' }, group.group),
                  h(
                    'div',
                    { className: 'lw-math-chips' },
                    group.items.map((item, at) =>
                      h(
                        'button',
                        { key: at, className: 'lw-math-chip', title: item.hint || item.insert, onClick: () => append(item.insert) },
                        item.label,
                      ),
                    ),
                  ),
                ),
              ),
            ),
            h('div', { className: 'lw-math-group-title', style: { marginTop: 12 } }, '常用公式模板'),
            h(
              'div',
              { className: 'lw-math-tpls' },
              MATH_TEMPLATES.map((tpl) =>
                h('button', { key: tpl.label, className: 'lw-math-chip', onClick: () => setLatex(tpl.latex) }, tpl.label),
              ),
            ),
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
                },
              },
              '插入公式',
            ),
          ),
        ),
      );
    }

    /** Text input with an fx button that opens MathDialog and inserts at the cursor. */
    function MathField({ value, onChange, placeholder, rows, multiline, style }) {
      const [open, setOpen] = useState(false);
      const ref = useRef(null);
      const sel = useRef(null);
      const remember = () => {
        const el = ref.current;
        if (el) sel.current = { start: el.selectionStart, end: el.selectionEnd };
      };
      const insert = (snippet) => {
        const text = String(value ?? '');
        const pos = sel.current;
        const start = pos ? Math.min(pos.start, text.length) : text.length;
        const end = pos ? Math.min(Math.max(pos.end, start), text.length) : text.length;
        onChange(text.slice(0, start) + snippet + text.slice(end));
        sel.current = null;
      };
      const props = {
        className: multiline ? 'lw-area' : 'lw-input',
        placeholder,
        value: value ?? '',
        ref,
        style: style ?? (multiline ? undefined : { flex: 1, minWidth: 0 }),
        onSelect: remember,
        onBlur: remember,
        onChange: (event) => onChange(event.target.value),
      };
      if (multiline) props.rows = rows ?? 2;
      return h(
        'div',
        { className: 'lw-math-field', style: { flex: 1, minWidth: 0 } },
        h(
          'div',
          { style: { display: 'flex', alignItems: 'flex-start', gap: 6, flex: 1, minWidth: 0 } },
          multiline ? h('textarea', props) : h('input', props),
          h('button', { type: 'button', className: 'lw-math-btn', title: '插入物理/数学公式', onClick: () => setOpen(true) }, 'fx'),
        ),
        hasMath(value)
          ? h('div', { className: 'lw-math-preview', style: { margin: '4px 0 0', padding: '4px 8px', minHeight: 0 }, dangerouslySetInnerHTML: { __html: renderMathHtml(value) } })
          : null,
        open ? h(MathDialog, { initial: '', onApply: insert, onClose: () => setOpen(false) }) : null,
      );
    }

    const BATCH_SAMPLE = [
      '一、选择题',
      '1. 质量为 $m=2\\,\\mathrm{kg}$ 的物体在合力作用下产生 $a=3\\,\\mathrm{m/s^2}$ 的加速度，则所受合力大小为（　）（3 分）',
      'A. $3\\,\\mathrm{N}$',
      'B. $6\\,\\mathrm{N}$',
      'C. $9\\,\\mathrm{N}$',
      'D. $12\\,\\mathrm{N}$',
      '答案：B',
      '解析：由牛顿第二定律 $F=ma=2\\times 3=6\\,\\mathrm{N}$，故选 B。',
      '知识点：牛顿第二定律',
      '2. 质量 $m=2\\,\\mathrm{kg}$、速度 $v=4\\,\\mathrm{m/s}$ 的物体，其动能为（　）（3 分）',
      'A. $8\\,\\mathrm{J}$',
      'B. $16\\,\\mathrm{J}$',
      'C. $32\\,\\mathrm{J}$',
      'D. $64\\,\\mathrm{J}$',
      '答案：B',
      '解析：$E_k=\\frac{1}{2}mv^2=\\frac{1}{2}\\times 2\\times 4^2=16\\,\\mathrm{J}$。',
      '二、填空题',
      '3. 一元二次方程 $ax^2+bx+c=0\\ (a\\neq 0)$ 的求根公式为 ____ 。（4 分）',
      '答案：$x=\\frac{-b\\pm\\sqrt{b^2-4ac}}{2a}$',
      '4. 计算定积分 $\\int_0^1 x^2\\,dx=$ ____ 。（4 分）',
      '答案：$\\frac{1}{3}$',
      '三、判断题',
      '5. 物体加速度为零时，速度一定为零。（　）（2 分）',
      '答案：错误',
      '解析：匀速直线运动中加速度为零，但速度不为零。',
      '四、简答题',
      '6. 由牛顿第二定律推导匀加速直线运动的速度—位移关系。（8 分）',
      '参考答案：由 $v=v_0+at$ 与 $s=v_0t+\\frac{1}{2}at^2$ 消去 $t$，得',
      '$$v^2-v_0^2=2as$$',
      '评分点：写出速度公式；写出位移公式；消去时间 $t$；得出 $v^2-v_0^2=2as$',
      '解析：也可由动能定理 $W=\\Delta E_k$ 直接导出。',
    ].join('\n');
    const BATCH_HINTS = [
      { label: '1.', insert: '1. ', title: '新题题号' },
      { label: 'A.', insert: 'A. ', title: '选项' },
      { label: '答案：', insert: '答案：', title: '答案' },
      { label: '解析：', insert: '解析：', title: '解析' },
      { label: '$...$', insert: '$ $', title: '行内公式' },
      { label: '$$...$$', insert: '$$\n\n$$', title: '独立公式' },
    ];

    /** Paste a whole question bank (physics/math with LaTeX) and preview before importing. */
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
        const text = String(raw ?? '');
        const start = el ? Math.min(el.selectionStart, text.length) : text.length;
        const end = el ? Math.min(Math.max(el.selectionEnd, start), text.length) : text.length;
        setRaw(text.slice(0, start) + snippet + text.slice(end));
        const pos = start + snippet.length;
        setTimeout(() => {
          if (el) { el.focus(); el.setSelectionRange(Math.min(pos, el.value.length), Math.min(pos, el.value.length)); }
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
            onClick: (event) => event.stopPropagation(),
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
                h('div', { className: 'lw-modal-sub' }, '粘贴整段题目，边贴边核对识别结果；公式支持 $...$ 与 $$...$$。题目前加 1. / 2. 拆成多题，只贴一段也会作为 1 题导入。'),
              ),
            ),
            h('button', { className: 'lw-modal-close', title: '关闭', onClick: onClose }, '×'),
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
                  raw ? h('button', { className: 'lw-btn lw-btn-ghost', onClick: () => setRaw('') }, '清空') : null,
                ),
                h(
                  'div',
                  { className: 'lw-batch-hints' },
                  BATCH_HINTS.map((hint) =>
                    h('button', { key: hint.label, className: 'lw-batch-hint', title: hint.title, onClick: () => insert(hint.insert) }, hint.label),
                  ),
                ),
                h('textarea', {
                  ref: areaRef,
                  className: 'lw-batch-area',
                  placeholder: '一、选择题\n1. 物体受力 $F=ma$，合力为（　）\nA. $2\\,\\mathrm{N}$\nB. $6\\,\\mathrm{N}$\n答案：B\n解析：由牛顿第二定律……',
                  value: raw,
                  onChange: (event) => setRaw(event.target.value),
                }),
                h('div', { className: 'lw-batch-pane-foot' }, h('span', null, `${raw.length} 字符 · ${raw ? raw.split('\n').length : 0} 行`)),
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
                    parsed.skipped ? h('span', { className: 'lw-batch-stat lw-batch-stat-warn' }, `跳过 ${parsed.skipped} 行`) : null,
                  ),
                ),
                parsed.questions.length
                  ? h(
                      'div',
                      { className: 'lw-batch-list' },
                      parsed.questions.map((q, at) => {
                        const answers = [];
                        if (q.kind === 'choice') answers.push(`答案：${q.answer || '—'}`);
                        if (q.kind === 'judge') answers.push(`答案：${q.answer === 'true' ? '正确' : '错误'}`);
                        if (q.kind === 'blank') answers.push(`答案：${(q.answers ?? []).join('；') || '—'}`);
                        if (q.kind === 'short' && q.answer) answers.push(`参考答案：${q.answer}`);
                        if ((q.points ?? []).length > 0) answers.push(`评分点：${q.points.join('；')}`);
                        return h(
                          'div',
                          { key: at, className: 'lw-batch-item' },
                          h('div', { className: 'lw-batch-item-no' }, String(at + 1)),
                          h(
                            'div',
                            { className: 'lw-batch-item-main' },
                            h(
                              'div',
                              { className: 'lw-batch-item-top' },
                              h('span', { className: 'lw-batch-kind' }, QUESTION_TYPES.find((t) => t.key === q.kind)?.name ?? q.kind),
                              q.score ? h('span', { className: 'lw-count' }, `${q.score} 分`) : null,
                            ),
                            h('div', { dangerouslySetInnerHTML: { __html: renderMathHtml(q.stem.slice(0, 180)) } }),
                            q.kind === 'choice' && (q.options ?? []).length > 0
                              ? h(
                                  'div',
                                  { className: 'lw-batch-opts' },
                                  q.options.map((option, oi) =>
                                    h('div', { key: oi, dangerouslySetInnerHTML: { __html: renderMathHtml(`${'ABCDEFGH'[oi] ?? oi + 1}. ${option || '—'}`) } }),
                                  ),
                                )
                              : null,
                            answers.length > 0
                              ? h('div', { className: 'lw-batch-answer', dangerouslySetInnerHTML: { __html: renderMathHtml(answers.join('　')) } })
                              : null,
                            q.explain
                              ? h('div', { className: 'lw-batch-explain', dangerouslySetInnerHTML: { __html: renderMathHtml(`解析：${q.explain}`) } })
                              : null,
                          ),
                        );
                      }),
                    )
                  : h(
                      'div',
                      { className: 'lw-batch-empty' },
                      h('div', { className: 'lw-batch-empty-icon' }, '∑'),
                      h('div', null, raw.trim() ? '未识别到题目，试试在题目前加「1.」' : '在左侧粘贴题目，这里会实时显示识别结果'),
                      h('div', { style: { fontSize: 11 } }, '点「填入示例」可一键试用'),
                    ),
              ),
            ),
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
                },
              },
              `导入 ${parsed.questions.length} 题`,
            ),
          ),
        ),
      );
    }

    function QuestionEditor({ question, index, onChange, onRemove, depth = 0 }) {
      const patch = (next) => onChange({ ...question, ...next });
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
            title: '分值',
          }),
          h('span', { className: 'lw-count' }, '分'),
          h('button', { className: 'lw-btn lw-btn-ghost', onClick: onRemove }, '删除'),
        ),
        h(MathField, {
          multiline: true,
          rows: 2,
          placeholder: '题干（可点 fx 插入物理/数学公式）',
          value: question.stem ?? '',
          onChange: (value) => patch({ stem: value }),
        }),
        question.kind === 'choice'
          ? h(
              'div',
              { className: 'lw-qopts' },
              (question.options ?? []).map((option, optionIndex) =>
                h(
                  'div',
                  { key: optionIndex, className: 'lw-qopt' },
                  h('span', { className: 'lw-qopt-label' }, OPTION_LABELS[optionIndex] ?? optionIndex + 1),
                  h(MathField, {
                    placeholder: `选项 ${OPTION_LABELS[optionIndex] ?? optionIndex + 1}`,
                    value: option,
                    onChange: (value) => {
                      const options = [...(question.options ?? [])];
                      options[optionIndex] = value;
                      patch({ options });
                    },
                  }),
                  h(
                    'button',
                    {
                      className: 'lw-btn lw-btn-ghost',
                      onClick: () => patch({ options: (question.options ?? []).filter((_, at) => at !== optionIndex) }),
                    },
                    '−',
                  ),
                ),
              ),
              h('button', { className: 'lw-btn lw-btn-ghost', onClick: () => patch({ options: [...(question.options ?? []), ''] }) }, '+ 选项'),
              h(
                'div',
                { className: 'lw-qrow' },
                h('span', { className: 'lw-count' }, '正确答案'),
                h(
                  'select',
                  {
                    className: 'lw-input lw-qselect',
                    value: question.answer ?? '',
                    onChange: (event) => patch({ answer: event.target.value }),
                  },
                  ['', ...(question.options ?? []).map((_, at) => OPTION_LABELS[at] ?? String(at + 1))].map((label) =>
                    h('option', { key: label || 'empty', value: label }, label || '未选择'),
                  ),
                ),
              ),
            )
          : null,
        question.kind === 'judge'
          ? h(
              'div',
              { className: 'lw-qrow' },
              h('span', { className: 'lw-count' }, '正确答案'),
              h(
                'select',
                {
                  className: 'lw-input lw-qselect',
                  value: question.answer ?? 'true',
                  onChange: (event) => patch({ answer: event.target.value }),
                },
                h('option', { value: 'true' }, '正确'),
                h('option', { value: 'false' }, '错误'),
              ),
            )
          : null,
        question.kind === 'blank'
          ? h(MathField, {
              placeholder: '各空答案，用中文分号分隔',
              value: (question.answers ?? []).join('；'),
              onChange: (value) => patch({ answers: value.split('；') }),
            })
          : null,
        question.kind === 'short'
          ? h(
              'div',
              null,
              h(MathField, {
                multiline: true,
                rows: 3,
                placeholder: '参考答案',
                value: question.answer ?? '',
                onChange: (value) => patch({ answer: value }),
              }),
              h('textarea', {
                className: 'lw-area',
                rows: 2,
                placeholder: '评分点，一行一条',
                value: (question.points ?? []).join('\n'),
                onChange: (event) => patch({ points: event.target.value.split('\n') }),
              }),
            )
          : null,
        question.kind === 'group'
          ? h(
              'div',
              null,
              (question.children ?? []).map((child, childIndex) =>
                h(QuestionEditor, {
                  key: child.id,
                  question: child,
                  index: childIndex,
                  depth: depth + 1,
                  onChange: (next) => {
                    const children = [...(question.children ?? [])];
                    children[childIndex] = next;
                    patch({ children });
                  },
                  onRemove: () => patch({ children: (question.children ?? []).filter((_, at) => at !== childIndex) }),
                }),
              ),
              h(
                'div',
                { className: 'lw-qrow' },
                ['choice', 'judge', 'blank', 'short'].map((kind, at) =>
                  h(
                    'button',
                    {
                      key: kind,
                      className: 'lw-btn lw-btn-ghost',
                      onClick: () => patch({ children: [...(question.children ?? []), newQuestion(kind, at)] }),
                    },
                    `+ 子题（${QUESTION_TYPES.find((type) => type.key === kind)?.name}）`,
                  ),
                ),
              ),
            )
          : null,
        h(
          'div',
          { className: 'lw-qrow' },
          h('input', {
            className: 'lw-input',
            placeholder: '知识点',
            style: { maxWidth: 150 },
            value: question.knowledge ?? '',
            onChange: (event) => patch({ knowledge: event.target.value }),
          }),
          h(
            'select',
            {
              className: 'lw-input lw-qselect',
              value: question.difficulty ?? '易',
              onChange: (event) => patch({ difficulty: event.target.value }),
            },
            ['易', '中', '难'].map((level) => h('option', { key: level, value: level }, level)),
          ),
          h(MathField, {
            placeholder: '解析（教师版可见）',
            value: question.explain ?? '',
            onChange: (value) => patch({ explain: value }),
          }),
        ),
      );
    }

    /** Assignment library: author papers here, then assign them onto a lesson. */
    /** Fisher-Yates with a copy, so callers keep their arrays immutable. */
    function shuffleList(list) {
      const copy = [...list];
      for (let index = copy.length - 1; index > 0; index -= 1) {
        const swap = Math.floor(Math.random() * (index + 1));
        [copy[index], copy[swap]] = [copy[swap], copy[index]];
      }
      return copy;
    }

    /** Shuffle within each question type, so the paper keeps its sections. */
    function shuffleQuestions(questions) {
      const order = [];
      const buckets = new Map();
      for (const question of questions) {
        if (!buckets.has(question.kind)) {
          buckets.set(question.kind, []);
          order.push(question.kind);
        }
        buckets.get(question.kind).push(question);
      }
      return order.flatMap((kind) => shuffleList(buckets.get(kind)));
    }

    /** Shuffle options and move the answer letter with them. */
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

    /** Turn a node's text into a 100-point paper covering every question type. */
    function buildPaper({ course, node, total = 100 }) {
      const text = String(node?.contentHtml ?? '')
        .replace(/<style[\s\S]*?<\/style>/gi, ' ')
        .replace(/<script[\s\S]*?<\/script>/gi, ' ')
        .replace(/<\/(p|div|li|h[1-6]|tr|blockquote|pre)>/gi, '\n')
        .replace(/<[^>]+>/g, '')
        .replace(/&nbsp;/g, ' ')
        .replace(/&lt;/g, '<')
        .replace(/&gt;/g, '>')
        .replace(/&amp;/g, '&')
        .replace(/\r/g, '');
      const sentences = text
        .split(/[。！？\n]/)
        .map((line) => line.replace(/\s+/g, ' ').trim())
        .filter((line) => line.length >= 12 && line.length <= 90 && !/^[-|:\s]+$/.test(line));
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
      // wrap around so every section always gets enough sentences
      const take = (from, count) =>
        pool.length === 0
          ? []
          : Array.from({ length: count }, (_, offset) => pool[(from + offset) % pool.length]);

      const questions = [];
      let cursor = 0;

      // 判断题：4 × 5 = 20 分（两句改否定，答案真假各半）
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
          explain: `原文：${sentence}`,
        });
      });
      questions.push(...judges);

      // 选择题：6 × 5 = 30 分（正确项 + 三个干扰项，均取自原文）
      const choices = [];
      for (let index = 0; index < 6 && pool.length >= 4; index += 1) {
        const correct = pool[(index * 3) % pool.length];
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
          options: options.map((option) => (option.length > 60 ? `${option.slice(0, 58)}…` : option)),
          answer: 'A',
          score: 5,
          knowledge,
          explain: `正确表述：${correct}`,
        });
      }
      questions.push(...choices);

      // 填空题：4 × 5 = 20 分（挖掉句中最重要的术语）
      const STOP = new Set(['什么', '可以', '应当', '因此', '因为', '如果', '其中', '这种', '一个', '我们']);
      const termOf = (sentence) => {
        const candidates = sentence.match(/[\u4e00-\u9fa5]{2,10}/g) ?? [];
        const ranked = candidates
          .filter((word) => !STOP.has(word))
          .sort((left, right) => right.length - left.length);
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
          knowledge,
        });
      }
      questions.push(...blanks);

      // 简答题：3 × 10 = 30 分，把剩余分数补齐
      const used = questions.reduce((sum, question) => sum + question.score, 0);
      const shortCount = 3;
      const shortScore = Math.max(6, Math.round((total - used) / shortCount));
      for (let index = 0; index < shortCount; index += 1) {
        const sentence = pool[(cursor + index * 2) % pool.length] ?? '';
        questions.push({
          id: `gen-s${index}`,
          kind: 'short',
          stem:
            index === 0
              ? `简述「${knowledge}」的主要内容与要点。`
              : index === 1
                ? `结合「${knowledge}」，说明 ${sentence.slice(0, 16) || '核心概念'} 的含义与作用。`
                : `举例说明「${knowledge}」在实际问题中的应用，并写出关键步骤。`,
          answer: sentence,
          points: ['观点准确', '条理清楚', '结合实例'],
          score: shortScore,
          knowledge,
        });
      }

      // 把总分精确调到目标值
      const sum = questions.reduce((acc, question) => acc + question.score, 0);
      if (sum !== total && questions.length > 0) {
        questions[questions.length - 1].score += total - sum;
      }

      return {
        title: `${course.fields?.name || '本课程'}·${knowledge} 试卷`,
        knowledge,
        difficulty: '中',
        note: `由本节内容自动组卷：判断题 ${judges.length} 题、选择题 ${choices.length} 题、填空题 ${blanks.length} 题、简答题 ${shortCount} 题，满分 ${total} 分。`,
        questions,
      };
    }

    function HomeworkPanel({ course, rows, mutate, onExport, onNotice, scope = 'homework' }) {
      const isExam = scope === 'exam';
      const library = (course.assignmentLibrary ?? []).filter(
        (item) => (item.kind ?? 'homework') === scope,
      );
      const homework = course.homework ?? [];
      const exams = course.exams ?? [];
      const [openId, setOpenId] = useState(null);
      const [draft, setDraft] = useState(null);
      const [dialog, setDialog] = useState(null);
      const [saving, setSaving] = useState(false);
      const [preview, setPreview] = useState(null);
      const [batchOpen, setBatchOpen] = useState(false);
      const current = library.find((item) => item.id === openId) ?? null;
      const [filter, setFilter] = useState('all');
      const [page, setPage] = useState(0);
      const [expanded, setExpanded] = useState(null);
      const [rowMenu, setRowMenu] = useState(null);
      const PAGE_SIZE = 20;
      const releases = isExam ? exams : homework;
      const scheduledPapers = new Set(releases.map((item) => item.libraryId)).size;
      const pending = library.filter((item) => !releases.some((record) => record.libraryId === item.id));
      const filtered = library.filter((item) =>
        filter === 'pending'
          ? pending.includes(item)
          : filter === 'assigned'
            ? !pending.includes(item)
            : true,
      );
      const pages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
      const currentPage = Math.min(page, pages - 1);
      const visible = filtered.slice(currentPage * PAGE_SIZE, currentPage * PAGE_SIZE + PAGE_SIZE);
      const pager = (index, total, setIndex) =>
        total > 1
          ? h(
              'div',
              { className: 'lw-pager' },
              h('button', { className: 'lw-page', disabled: index === 0, onClick: () => setIndex(Math.max(0, index - 1)) }, '上一页'),
              h('span', { className: 'lw-count' }, `第 ${index + 1} / ${total} 页`),
              h('button', { className: 'lw-page', disabled: index >= total - 1, onClick: () => setIndex(Math.min(total - 1, index + 1)) }, '下一页'),
            )
          : null;

      const openPreview = (assignment, record) => setPreview({ assignment, record, teacher: false });



      useEffect(() => {
        if (openId === 'new') return;
        setDraft(current ? JSON.parse(JSON.stringify(current)) : null);
      }, [openId, current?.updatedAt]);

      const save = async (nextDraft) => {
        setSaving(true);
        try {
          const updated = await mutate('assignment', {
            op: 'upsert',
            assignmentId: nextDraft.id || undefined,
            patch: {
              title: nextDraft.title,
              note: nextDraft.note,
              knowledge: nextDraft.knowledge,
              difficulty: nextDraft.difficulty,
              questions: nextDraft.questions,
              kind: scope,
            },
          });
          if (!updated) return;
          if (!nextDraft.id) {
            const list = updated.assignmentLibrary ?? [];
            const created = list[list.length - 1];
            if (created) setOpenId(created.id);
          }
          onNotice?.({ text: `已保存「${nextDraft.title}」` });
        } finally {
          setSaving(false);
        }
      };

      const ordinals = nodeNumbers(course.nodes ?? []);
      const nodeChoices = rows
        .filter(({ node }) => (course.packId ? true : true))
        .slice(0, 400)
        .map(({ node, depth, number }) => ({ value: node.id, label: `${'　'.repeat(depth)}${numberedLabel(node.title, number)}` }));

      const openSchedule = (assignment) => {
        setDialog({
          title: `安排考试：${assignment.title}`,
          hint: '一场考试可以同时安排给多个班级；日期与时长会印在试卷卷头上。',
          columns: 2,
          fields: [
            { key: 'date', label: '考试日期', value: '', type: 'date' },
            { key: 'time', label: '开始时间', value: '09:00', type: 'time' },
            { key: 'minutes', label: '时长（分钟）', value: '90' },
            { key: 'room', label: '考场', value: '' },
            { key: 'className', label: '班级（多个用逗号分隔）', value: '', wide: true },
          ],
          confirm: '安排',
          onSubmit: (values) =>
            void (async () => {
              const classes = String(values.className ?? '')
                .split(/[,，、\s]+/)
                .map((name) => name.trim())
                .filter(Boolean);
              await mutate('exam', {
                op: 'schedule',
                patch: {
                  libraryId: assignment.id,
                  date: values.date ?? '',
                  time: values.time ?? '',
                  minutes: Number(values.minutes) || 90,
                  room: values.room ?? '',
                  classNames: classes,
                },
              });
              onNotice?.({
                text: classes.length > 1
                  ? `已安排「${assignment.title}」给 ${classes.length} 个班：${values.date || '待定'}`
                  : `已安排「${assignment.title}」：${values.date || '待定'} ${values.time || ''}`,
              });
            })(),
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
            { key: 'className', label: '班级（多个用逗号分隔）', value: '' },
          ],
          confirm: '布置',
          onSubmit: (values) =>
            void (async () => {
              const classes = String(values.className ?? '')
                .split(/[,，、\s]+/)
                .map((name) => name.trim())
                .filter(Boolean);
              await mutate('homework', {
                op: 'assign',
                patch: {
                  libraryId: assignment.id,
                  nodeId: values.nodeId,
                  week: Number(values.week) || 1,
                  weekday: Number(values.weekday) || 1,
                  extraDays: Number(values.extraDays) || 0,
                  className: classes[0] ?? '',
                  classNames: classes.length > 0 ? classes : null,
                },
              });
              onNotice?.(classes.length > 1
                ? { text: `已布置「${assignment.title}」给 ${classes.length} 个班：${classes.join('、')}` }
                : { text: `已布置「${assignment.title}」` });
            })(),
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
            h('div', { className: 'lw-count', style: { marginTop: 4 } }, isExam
            ? `${library.length} 份试卷 · 已安排 ${scheduledPapers} 场（${releases.length} 个班）`
            : `${library.length} 份作业 · 已布置 ${releases.length} 次`),
          ),
          h(
            'button',
            {
              className: 'lw-btn lw-btn-ghost',
              title: '开学日期用于把「第 N 周」换算成具体截止日期',
              onClick: () =>
                setDialog({
                  title: '开学日期',
                  hint: '截止时间 = 开学日期 + 周次 + 星期 + 附加天数。换学期只改这里，所有布置的截止时间自动重排。',
                  columns: 1,
                  fields: [{ key: 'startDate', label: '开学日期', value: course.fields?.startDate ?? '', type: 'date' }],
                  confirm: '保存',
                  onSubmit: (values) =>
                    void mutate('update', {
                      patch: { fields: { ...(course.fields ?? {}), startDate: values.startDate } },
                    }),
                }),
            },
            course.fields?.startDate ? `开学日期 ${course.fields.startDate}` : '设置开学日期',
          ),
          h('div', { className: 'lw-grow' }),
          h(
            'button',
            {
              className: 'lw-btn lw-btn-ghost',
              title: '用本节正文自动组一份 100 分试卷，生成后可继续改题',
              onClick: () =>
                setDialog({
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
                        { value: 'no', label: '按生成顺序' },
                      ],
                    },
                    {
                      key: 'shuffleOptions',
                      label: '选项顺序',
                      value: 'yes',
                      choices: [
                        { value: 'yes', label: '打乱（答案自动对应）' },
                        { value: 'no', label: '按生成顺序' },
                      ],
                    },
                  ],
                  confirm: '生成试卷',
                  onSubmit: (values) =>
                    void (async () => {
                      const node = findNode(course.nodes, values.nodeId);
                      if (!node) {
                        onNotice?.({ text: '请先选择一个有正文的节' });
                        return;
                      }
                      // A chapter has no body of its own: pull its sections' text too.
                      const collectHtml = (target) =>
                        [target.contentHtml ?? '', ...(target.children ?? []).map(collectHtml)].join('\n');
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
                          text: `「${node.title}」还没有可用的正文（判断/选择/填空都抽不出来）。先在这一节写点教材正文，再来组卷。`,
                        });
                        return;
                      }
                      const updated = await mutate('assignment', { op: 'upsert', patch: { ...paper, kind: scope } });
                      if (!updated) return;
                      const created = (updated.assignmentLibrary ?? []).find(
                        (item) => item.title === paper.title && (item.kind ?? 'homework') === scope,
                      );
                      if (created) setOpenId(created.id);
                      onNotice?.({ text: `已生成「${paper.title}」：${paper.questions.length} 题，满分 ${paper.questions.reduce((sum, q) => sum + q.score, 0)} 分` });
                    })(),
                }),
            },
            'AI 组卷',
          ),
          h('button', {
            className: 'lw-btn lw-btn-ghost',
            title: '粘贴整段题目批量导入，支持物理/数学公式',
            onClick: () => setBatchOpen(true),
          }, '批量录入'),
          current ? null : h('button', {
            className: 'lw-btn lw-btn-primary',
            onClick: () => {
              const fresh = { id: '', title: isExam ? '未命名试卷' : '未命名作业', note: '', knowledge: '', difficulty: '易', questions: [], kind: scope };
              setDraft(fresh);
              setOpenId('new');
            },
          }, isExam ? '+ 新建试卷' : '+ 新建作业'),
        ),
        current || openId === 'new'
          ? h(
              'div',
              null,
              draft
                ? h(
                    'div',
                    { className: 'lw-hw-editor' },
                    h(
                      'div',
                      { className: 'lw-qrow' },
                      h('input', {
                        className: 'lw-input',
                        placeholder: '作业标题',
                        value: draft.title ?? '',
                        onChange: (event) => setDraft({ ...draft, title: event.target.value }),
                      }),
                      h('input', {
                        className: 'lw-input',
                        placeholder: '知识点',
                        style: { maxWidth: 160 },
                        value: draft.knowledge ?? '',
                        onChange: (event) => setDraft({ ...draft, knowledge: event.target.value }),
                      }),
                      h(
                        'select',
                        {
                          className: 'lw-input lw-qselect',
                          value: draft.difficulty ?? '易',
                          onChange: (event) => setDraft({ ...draft, difficulty: event.target.value }),
                        },
                        ['易', '中', '难'].map((level) => h('option', { key: level, value: level }, level)),
                      ),
                    ),
                    h('textarea', {
                      className: 'lw-area',
                      rows: 2,
                      placeholder: '说明 / 要求',
                      value: draft.note ?? '',
                      onChange: (event) => setDraft({ ...draft, note: event.target.value }),
                    }),
                    (draft.questions ?? []).map((question, index) =>
                      h(QuestionEditor, {
                        key: question.id,
                        question,
                        index,
                        onChange: (next) => {
                          const questions = [...(draft.questions ?? [])];
                          questions[index] = next;
                          setDraft({ ...draft, questions });
                        },
                        onRemove: () => setDraft({ ...draft, questions: (draft.questions ?? []).filter((_, at) => at !== index) }),
                      }),
                    ),
                    h(
                      'div',
                      { className: 'lw-qrow' },
                      QUESTION_TYPES.map((type, at) =>
                        h(
                          'button',
                          {
                            key: type.key,
                            className: 'lw-btn',
                            onClick: () =>
                              setDraft({ ...draft, questions: [...(draft.questions ?? []), newQuestion(type.key, at)] }),
                          },
                          `+ ${type.name}`,
                        ),
                      ),
                    ),
                    h(
                      'div',
                      { className: 'lw-qrow' },
                      h('span', { className: 'lw-count' }, `${countQuestions(draft.questions)} 题 · 共 ${(draft.questions ?? []).reduce((sum, q) => sum + scoreOf(q), 0)} 分`),
                      h('span', { className: 'lw-grow' }),
                      h(
                        'button',
                        { className: 'lw-btn lw-btn-primary', disabled: saving, onClick: () => void save(draft) },
                        saving ? '保存中…' : '保存作业',
                      ),
                    ),
                  )
                : null,
            )
          : h(
              'div',
              { className: 'lw-hw-list' },
              h(
                'div',
                { className: 'lw-qrow', style: { marginBottom: 10 } },
                ['all', 'pending', 'assigned'].map((key) =>
                  h(
                    'button',
                    {
                      key,
                      className: `lw-chip ${filter === key ? 'lw-chip-on' : ''}`,
                      onClick: () => setFilter(key),
                    },
                    key === 'all'
                      ? `全部 ${library.length}`
                      : key === 'pending'
                        ? `${isExam ? '未安排' : '未布置'} ${pending.length}`
                        : `${isExam ? '已安排' : '已布置'} ${library.length - pending.length}`,
                  ),
                ),
                h('span', { className: 'lw-grow' }),
                h('span', { className: 'lw-count' }, `共 ${filtered.length} 份 · 第 ${page + 1} / ${pages} 页`),
              ),
              filtered.length === 0
                ? h(
                    'div',
                    { className: 'lw-empty-block' },
                    library.length === 0
                      ? isExam ? '试卷库是空的。点「AI 组卷」从某一节的正文生成一份 100 分试卷。' : '作业库是空的。点「新建作业」开始攒题，题目可以反复布置给不同课时和班级。'
                      : '这个筛选下没有作业，切到「全部」看看。',
                  )
                : h(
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
                        h('th', { style: { width: 120 } }, '操作'),
                      ),
                    ),
                    h(
                      'tbody',
                      null,
                      visible.map((assignment) => {
                        const records = releases.filter((item) => item.libraryId === assignment.id);
                        const open = expanded === assignment.id;
                        const classes = [...new Set(records.map((item) => item.className).filter(Boolean))];
                        return [
                          h(
                            'tr',
                            { key: assignment.id, className: open ? 'lw-row-on' : undefined, onContextMenu: (event) => { event.preventDefault(); setRowMenu({ assignment, x: event.clientX, y: event.clientY }); }, },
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
                                    onClick: () => setExpanded(open ? null : assignment.id),
                                  },
                                  open ? '▾' : '▸',
                                ),
                                h(
                                  'span',
                                  { className: 'lw-title-cell', title: assignment.title },
                                  assignment.title,
                                ),
                                assignment.knowledge
                                  ? h('span', { className: 'lw-tag' }, assignment.knowledge)
                                  : null,
                              ),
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
                                  onChange: (event) =>
                                    void mutate('assignment', {
                                      op: 'upsert',
                                      assignmentId: assignment.id,
                                      patch: { nodeId: event.target.value || null },
                                    }),
                                },
                                h('option', { value: '' }, '未关联'),
                                nodeChoices.map((choice) => h('option', { key: choice.value, value: choice.value }, choice.label)),
                              ),
                            ),
                            h(
                              'td',
                              null,
                              records.length === 0
                                ? h('span', { className: 'lw-count' }, isExam ? '未安排' : '未布置')
                                : h(
                                    'button',
                                    { className: 'lw-btn lw-btn-ghost', onClick: () => setExpanded(open ? null : assignment.id) },
                                    isExam
                                      ? `${classes.length || 1} 个班 · ${records.length} 场 · ${records[0].date || '待定'}`
                                      : `${classes.length || 1} 个班 · ${records.length} 次`,
                                  ),
                            ),
                            h(
                              'td',
                              { style: { whiteSpace: 'nowrap' } },
                              h(
                                'div',
                                { className: 'lw-row-actions' },
                              h('button', { className: 'lw-btn lw-btn-ghost', onClick: () => setOpenId(assignment.id) }, '打开'),
                              h(
                                'button',
                                {
                                  className: 'lw-btn lw-btn-ghost',
                                  onClick: () => (isExam ? openSchedule(assignment) : openAssign(assignment)),
                                },
                                isExam ? '安排' : '布置',
                              ),
                              h(
                                'button',
                                {
                                  className: 'lw-btn lw-btn-ghost',
                                  title: '更多操作（也可右键这一行）',
                                  onClick: (event) => {
                                    const rect = event.currentTarget.getBoundingClientRect();
                                    const panel = event.currentTarget
                                      .closest('.lw-root')
                                      ?.getBoundingClientRect();
                                    setRowMenu({
                                      assignment,
                                      x: rect.left,
                                      y: rect.bottom + 4,
                                      bounds: panel
                                        ? { left: panel.left, top: panel.top, right: panel.right, bottom: panel.bottom }
                                        : null,
                                    });
                                  },
                                },
                                '⋯',
                              ),
                              ),
                            ),
                          ),
                          open
                            ? h(
                                'tr',
                                { key: assignment.id + '-detail' },
                                h(
                                  'td',
                                  { colSpan: 6, style: { padding: '0 0 10px' } },
                                  records.length === 0
                                    ? h('div', { className: 'lw-count', style: { padding: '6px 2px' } }, isExam ? '还没安排考试。点「安排」选择日期、时长和班级。' : '还没布置给任何班级。点「布置」选择节点、周次和班级。')
                                    : h(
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
                                            h('th', { style: { width: 160 } }, '操作'),
                                          ),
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
                                              isExam
                                                ? h(
                                                    'td',
                                                    null,
                                                    record.date
                                                      ? `${record.date} ${record.time || ''}`
                                                      : '时间待定',
                                                  )
                                                : h('td', null, node ? numberedLabel(node.title, ordinals.get(node.id) ?? '') : '—'),
                                              isExam
                                                ? h(
                                                    'td',
                                                    null,
                                                    `${record.minutes || 90} 分钟${record.room ? ` · ${record.room}` : ''}`,
                                                  )
                                                : h(
                                                    'td',
                                                    null,
                                                    `第 ${record.week} 周 星期${'一二三四五六日'[Number(record.weekday) - 1] ?? ''}${dueDateOf(record, course) ? ` · ${dueDateOf(record, course)}` : ''}`,
                                                  ),
                                              h(
                                                'td',
                                                null,
                                                h('button', { className: 'lw-btn lw-btn-ghost', onClick: () => openPreview(assignment, record) }, '预览'),
                                                h(
                                                    'button',
                                                    {
                                                      className: 'lw-btn lw-btn-ghost',
                                                      onClick: () =>
                                                        onExport(
                                                          assignment,
                                                          'student',
                                                          'docx',
                                                          isExam ? null : record,
                                                          '',
                                                          false,
                                                          true,
                                                          isExam ? record.id : '',
                                                        ),
                                                    },
                                                    '导出',
                                                  ),
                                                h(
                                                  'button',
                                                  {
                                                    className: 'lw-btn lw-btn-ghost',
                                                    style: { color: '#dc2626' },
                                                    onClick: () =>
                                                      void mutate(isExam ? 'exam' : 'homework', isExam
                                                        ? { op: 'delete', examId: record.id }
                                                        : { op: 'delete', homeworkId: record.id }),
                                                  },
                                                  '撤销',
                                                ),
                                              ),
                                            );
                                          }),
                                        ),
                                      ),
                                ),
                              )
                            : null,
                        ];
                      }),
                    ),
                  ),
              pager(page, pages, setPage),
            ),
        rowMenu
          ? h(
              'div',
              { className: 'lw-ctx-mask', onMouseDown: () => setRowMenu(null) },
              h(
                'div',
                {
                  className: 'lw-ctx',
                  style: {
                    left: Math.max(
                      rowMenu.bounds ? rowMenu.bounds.left + 8 : 8,
                      Math.min(rowMenu.x, (rowMenu.bounds ? rowMenu.bounds.right : window.innerWidth || 900) - 218),
                    ),
                    top: Math.max(
                      rowMenu.bounds ? rowMenu.bounds.top + 8 : 8,
                      Math.min(rowMenu.y, (rowMenu.bounds ? rowMenu.bounds.bottom : window.innerHeight || 700) - 264),
                    ),
                  },
                  onMouseDown: (event) => event.stopPropagation(),
                },
                h('button', { className: 'lw-ctx-item', onClick: () => { const item = rowMenu.assignment; setRowMenu(null); openPreview(item, null); } }, '预览'),
                h(
                  'button',
                  {
                    className: 'lw-ctx-item',
                    onClick: () => {
                      const item = rowMenu.assignment;
                      setRowMenu(null);
                      onExport(item, 'student', 'docx', null, '', false, true, '');
                    },
                  },
                  '导出学生版',
                ),
                course?.studentEdition
                  ? null
                  : h(
                      'button',
                      {
                        className: 'lw-ctx-item',
                        onClick: () => {
                          const item = rowMenu.assignment;
                          setRowMenu(null);
                          onExport(item, 'teacher', 'docx', null, '', false, true, '');
                        },
                      },
                      '导出教师版',
                    ),
                h('div', { className: 'lw-ctx-sep' }),
                h(
                  'button',
                  {
                    className: 'lw-ctx-item lw-ctx-danger',
                    onClick: () => {
                      const item = rowMenu.assignment;
                      setRowMenu(null);
                      void mutate('assignment', { op: 'delete', assignmentId: item.id });
                    },
                  },
                  '删除',
                ),
              ),
            )
          : null,
        dialog ? h(PromptDialog, { dialog, onClose: () => setDialog(null) }) : null,
        batchOpen
          ? h(BatchImportDialog, {
              onImport: (imported) => {
                const base = draft && (openId === 'new' || current)
                  ? draft
                  : { id: '', title: isExam ? '未命名试卷' : '未命名作业', note: '', knowledge: '', difficulty: '易', questions: [], kind: scope };
                setDraft({ ...base, questions: [...(base.questions ?? []), ...imported] });
                setOpenId('new');
                onNotice?.({ text: `已导入 ${imported.length} 道题，可继续编辑或保存` });
              },
              onClose: () => setBatchOpen(false),
            })
          : null,
        preview
          ? h(HomeworkPreview, {
              course,
              assignment: preview.assignment,
              record: preview.record,
              teacher: preview.teacher,
              onToggleTeacher: () =>
                setPreview((current) => ({ ...current, teacher: !current.teacher })),
              onClose: () => setPreview(null),
              onExport: (mode, format) => onExport(preview.assignment, mode, format, preview.record),
            })
          : null,
      );
    }

    /** Backup and restore are different directions: two tabs, not two steps. */
    function ImportDialog({ busy, hint, courses, onClose, onImport, onBackup }) {
      const [tab, setTab] = useState('backup');
      const [file, setFile] = useState(null);
      const [mode, setMode] = useState('copy');
      const [scope, setScope] = useState('all');
      const [media, setMedia] = useState(true);
      const [backupPassword, setBackupPassword] = useState('');
      const [restorePassword, setRestorePassword] = useState('');
      const [picked, setPicked] = useState([]);
      const [reading, setReading] = useState(false);
      const [localError, setLocalError] = useState(null);
      const [pwdAlert, setPwdAlert] = useState(null);
      const restorePwdRef = useRef(null);
      const list = Array.isArray(courses) ? courses : [];

      const focusRestorePassword = () => {
        const focus = () => {
          const input = restorePwdRef.current;
          if (!input) return;
          input.focus();
          if (input.value && typeof input.select === 'function') input.select();
          input.scrollIntoView?.({ block: 'center', behavior: 'smooth' });
          input.animate?.(
            [
              { boxShadow: '0 0 0 0 rgba(220,38,38,.42)' },
              { boxShadow: '0 0 0 9px rgba(220,38,38,0)' },
            ],
            { duration: 650, easing: 'ease-out' },
          );
        };
        focus();
        window.setTimeout(focus, 60);
      };

      const toggle = (id) =>
        setPicked((current) => (current.includes(id) ? current.filter((item) => item !== id) : [...current, id]));

      const pickFile = () => {
        const input = document.createElement('input');
        input.type = 'file';
        input.accept = '.dshbak';
        input.onchange = () => {
          const chosen = input.files && input.files[0];
          if (!chosen) return;
          if (chosen.size > 100 * 1024 * 1024) {
            setLocalError(`这个文件有 ${(chosen.size / 1024 / 1024).toFixed(0)}MB，超过 100MB 上限。`);
            return;
          }
          setLocalError(null);
          setPwdAlert(null);
          setFile(chosen);
          const focus = () => {
            const el = restorePwdRef.current;
            if (!el) return;
            el.focus();
            el.scrollIntoView?.({ block: 'center', behavior: 'smooth' });
            el.animate?.(
              [
                { boxShadow: '0 0 0 0 rgba(37,99,235,.42)' },
                { boxShadow: '0 0 0 9px rgba(37,99,235,0)' },
              ],
              { duration: 650, easing: 'ease-out' },
            );
          };
          focus();
          window.setTimeout(focus, 60);
        };
        input.click();
      };

      const submit = async () => {
        if (!file) return;
        setReading(true);
        setLocalError(null);
        setPwdAlert(null);
        try {
          let base64;
          try {
            base64 = await fileToBase64(file);
          } catch (failure) {
            setLocalError(`读取文件失败：${failure?.message ?? failure}`);
            return;
          }
          const outcome = await onImport({ fileName: file.name, archiveBase64: base64, mode, password: restorePassword });
          if (outcome && outcome.ok === false) {
            if (outcome.code === 'password-required' || outcome.code === 'password-wrong') {
              setPwdAlert({
                code: outcome.code,
                message:
                  outcome.message ||
                  (outcome.code === 'password-wrong'
                    ? '密码不正确，请重新输入导出时设置的密码'
                    : '备份包已加密，请输入导出时设置的密码'),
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

      const canBackup = (scope === 'all' || picked.length > 0) && Boolean(backupPassword.trim());
      const startBackup = async () => {
        setLocalError(null);
        setPwdAlert(null);
        try {
          const outcome = await onBackup({
            includeMedia: media,
            courseIds: scope === 'part' ? picked : undefined,
            password: backupPassword,
          });
          if (outcome && outcome.ok === false) setLocalError(outcome.message ?? '打包失败');
        } catch (failure) {
          setLocalError(`打包失败：${failure?.message ?? failure}`);
        }
      };

      const choice = (active, label, onClick, sub) =>
        h(
          'button',
          {
            className: `lw-choice ${active ? 'lw-choice-on' : ''}`,
            onClick,
            type: 'button',
          },
          h('span', { className: 'lw-choice-dot' }, active ? '●' : '○'),
          h(
            'span',
            { style: { flex: 1, minWidth: 0, textAlign: 'left' } },
            h('span', { className: 'lw-choice-title' }, label),
            sub ? h('span', { className: 'lw-choice-sub' }, sub) : null,
          ),
        );

      return h(
        'div',
        { className: 'lw-mask' },
        h(
          'div',
          { className: 'lw-modal lw-modal-backup', onClick: (event) => event.stopPropagation() },
          h(
            'div',
            { className: 'lw-modal-head' },
            h(
              'div',
              { style: { flex: 1, minWidth: 0 } },
              h('h3', null, '备份 / 恢复'),
              h(
                'div',
                { className: 'lw-modal-sub' },
                tab === 'backup'
                  ? '把工作台加密打包成 .dshbak；打完后由你选择存到哪里。'
                  : '选择加密备份包（.dshbak），输入导出时设置的密码后导入课程。',
              ),
            ),
            h('button', { className: 'lw-modal-close', title: '关闭', onClick: onClose }, '×'),
          ),
          h(
            'div',
            { className: 'lw-modal-body' },
            localError ? h('div', { className: 'lw-modal-alert' }, localError) : null,
            h(
              'div',
              { className: 'lw-bk-switch', style: { marginBottom: 16 } },
              h(
                'button',
                {
                  className: `lw-bk-switch-item ${tab === 'backup' ? 'lw-bk-switch-on' : ''}`,
                  onClick: () => {
                    setTab('backup');
                    setLocalError(null);
                    setPwdAlert(null);
                  },
                },
                h(LibIcon, { name: 'backup', size: 20 }),
                h('span', { className: 'lw-bk-switch-title' }, '打包备份'),
                h('span', { className: 'lw-bk-switch-sub' }, '加密打包并导出'),
              ),
              h(
                'button',
                {
                  className: `lw-bk-switch-item ${tab === 'restore' ? 'lw-bk-switch-on' : ''}`,
                  onClick: () => {
                    setTab('restore');
                    setLocalError(null);
                    setPwdAlert(null);
                  },
                },
                h(LibIcon, { name: 'folder', size: 20 }),
                h('span', { className: 'lw-bk-switch-title' }, '恢复课程'),
                h('span', { className: 'lw-bk-switch-sub' }, '从备份包导入课程'),
              ),
            ),
            tab === 'backup'
              ? h(
                  'div',
                  null,
                  h('div', { className: 'lw-label' }, '备份范围'),
                  h(
                    'div',
                    { className: 'lw-choices' },
                    choice(
                      scope === 'all',
                      '全部工作台',
                      () => setScope('all'),
                      `当前 ${list.length} 门课程，一次打包全部`,
                    ),
                    choice(
                      scope === 'part',
                      '仅选定的课程',
                      () => setScope('part'),
                      '只打包勾选的课程，适合把某一门发给同事',
                    ),
                  ),
                  scope === 'part'
                    ? h(
                        'div',
                        { className: 'lw-picklist' },
                        list.length === 0
                          ? h('div', { className: 'lw-count' }, '还没有课程。')
                          : list.map((entry) =>
                              h(
                                'button',
                                {
                                  key: entry.id,
                                  className: `lw-pickrow ${picked.includes(entry.id) ? 'lw-pickrow-on' : ''}`,
                                  onClick: () => toggle(entry.id),
                                },
                                h('span', { className: 'lw-picker-check' }, picked.includes(entry.id) ? '☑' : '☐'),
                                h('span', { className: 'lw-resname' }, entry.name || entry.id),
                                h('span', { className: 'lw-grow' }),
                                h('span', { className: 'lw-count' }, `${entry.units ?? 0} 章 · ${entry.lessons ?? 0} 节`),
                              ),
                            ),
                      )
                    : null,
                  h('div', { className: 'lw-label', style: { marginTop: 14 } }, '是否带资料库文件'),
                  h(
                    'div',
                    { className: 'lw-choices' },
                    choice(media, '带上资料', () => setMedia(true), '课件、讲义、视频一起打包，体积较大'),
                    choice(!media, '只打包结构与文档', () => setMedia(false), '体积小，适合先迁结构'),
                  ),
                  h(
                    'div',
                    { className: 'lw-label', style: { marginTop: 14 } },
                    '加密密码',
                    h('span', { className: 'lw-req' }, '*'),
                    '（必填）',
                  ),
                  h('input', {
                    type: 'password',
                    className: 'lw-input lw-input-lit',
                    placeholder: '必须设置密码（备份包会加密，恢复时需输入同一密码）',
                    value: backupPassword,
                    autoFocus: true,
                    onChange: (event) => setBackupPassword(event.target.value),
                  }),
                )
              : h(
                  'div',
                  null,
                  h('div', { className: 'lw-label' }, '备份包文件'),
                  h(
                    'button',
                    { className: `lw-filepick ${file ? 'lw-filepick-has' : ''}`, onClick: pickFile, style: { marginBottom: 12 }, title: file ? file.name : '点击选择加密备份包或课程包' },
                    h('span', { className: 'lw-filepick-icon' }, h(LibIcon, { name: file ? 'file' : 'folder', size: 22 })),
                    h(
                      'span',
                      { className: 'lw-filepick-main' },
                      h('span', { className: 'lw-filepick-title' }, file ? file.name : '选择加密备份包（.dshbak）'),
                      h(
                        'span',
                        { className: 'lw-filepick-sub' },
                        file
                          ? `${(file.size / 1024).toFixed(0)} KB · 点击可重新选择`
                          : '点击选择 .dshbak 加密备份包',
                      ),
                    ),
                  ),
                  h('div', { className: 'lw-label' }, '导入方式'),
                  h(
                    'div',
                    { className: 'lw-choices' },
                    choice(mode === 'copy', '新建课程', () => setMode('copy'), '冲突时自动改名，不覆盖现有课程'),
                    choice(mode === 'replace', '覆盖同名课程', () => setMode('replace'), '按课程名匹配并覆盖，导入前自动存快照可回滚'),
                    choice(mode === 'assets', '只合并资料库附件', () => setMode('assets'), '不动课程结构，只把附件并进来'),
                  ),
                  h(
                    'div',
                    { className: 'lw-label', style: { marginTop: 14 } },
                    '解密密码',
                    h('span', { className: 'lw-req' }, '*'),
                    pwdAlert ? '（请输入正确的导出密码）' : '（备份包必填）',
                  ),
                  h('input', {
                    ref: restorePwdRef,
                    type: 'password',
                    className: `lw-input ${pwdAlert ? 'lw-input-pwd-alert' : 'lw-input-lit'}`,
                    placeholder: '请输入导出时设置的密码',
                    value: restorePassword,
                    autoFocus: true,
                    'aria-invalid': pwdAlert ? 'true' : undefined,
                    onChange: (event) => setRestorePassword(event.target.value),
                    onKeyDown: (event) => {
                      if (event.key === 'Enter' && file && !reading) void submit();
                    },
                  }),
                  pwdAlert
                    ? h(
                        'div',
                        { className: 'lw-pwd-alert', role: 'alert' },
                        h('span', { className: 'lw-pwd-alert-dot' }, '!'),
                        h('span', null, pwdAlert.message),
                      )
                    : null,
                ),
          ),
          h(
            'div',
            { className: 'lw-modal-foot' },
            h(
              'span',
              { className: 'lw-count', style: { flex: 1 } },
              tab === 'backup'
                ? scope === 'part'
                  ? picked.length > 0
                    ? `将打包 ${picked.length} 门课程`
                    : '请至少勾选一门课程'
                  : `将打包全部 ${list.length} 门课程`
                : file
                  ? '准备导入所选备份包'
                  : '请先选择备份包文件',
            ),
            busy
              ? h(
                  'div',
                  { className: 'lw-pack-progress' },
                  h('div', { className: 'lw-pack-progress-text' }, hint || '正在处理…'),
                  h('div', { className: 'lw-progress-track' }, h('div', { className: 'lw-progress-bar' })),
                )
              : null,
            h('button', { className: 'lw-btn lw-btn-ghost lw-btn-lg', onClick: onClose }, '取消'),
            tab === 'restore'
              ? h(
                  'button',
                  { className: 'lw-btn lw-btn-solid lw-btn-lg', disabled: !file || reading, onClick: () => void submit() },
                  reading ? '导入中…' : '开始导入',
                )
              : h(
                  'button',
                  { className: 'lw-btn lw-btn-solid lw-btn-lg', disabled: busy || !canBackup, onClick: startBackup },
                  busy ? '打包中…' : '开始打包',
                ),
          ),
        ),
      );
    }

    /** Paper-style preview of an assignment, student or teacher version. */
    function HomeworkPreview({ course, assignment, record, teacher: allowTeacher, onToggleTeacher, onClose, onExport }) {
      const teacher = Boolean(allowTeacher) && !course?.studentEdition;
      const total = (assignment.questions ?? []).reduce((sum, question) => sum + scoreOf(question), 0);
      const due = record ? dueDateOf(record, course) : '';
      const examNote = record?.date
        ? `${record.date} ${record.time || ''}${record.minutes ? ` · ${record.minutes} 分钟` : ''}${record.room ? ` · ${record.room}` : ''}`.trim()
        : '';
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

      const mathHtml = (text) => ({ dangerouslySetInnerHTML: { __html: renderMathHtml(text) } });
      const question = (item, number) => {
        const head = h(
          'div',
          { className: 'lw-pv-q' },
          h('span', { className: 'lw-pv-num' }, number),
          h('span', mathHtml(item.stem || '（未填写题干）')),
          h('span', { className: 'lw-pv-score' }, scoreOf(item) ? `${scoreOf(item)} 分` : ''),
        );
        const blocks = [head];
        if (item.kind === 'choice') {
          blocks.push(
            h(
              'div',
              { className: 'lw-pv-opts' },
              (item.options ?? []).map((option, index) =>
                h('div', { key: index, ...mathHtml(`${'ABCDEFGH'[index] ?? index + 1}. ${option || '—'}`) }),
              ),
            ),
          );
        }
        if (item.kind === 'judge') blocks.push(h('div', { className: 'lw-pv-opts' }, '（　）正确　　（　）错误'));
        if (item.kind === 'blank') blocks.push(h('div', { className: 'lw-pv-opts' }, '答：____________________'));
        if (item.kind === 'short') blocks.push(h('div', { className: 'lw-pv-blank' }));
        if (teacher) {
          const answers = [];
          if (item.kind === 'choice') answers.push(`答案：${item.answer || '—'}`);
          if (item.kind === 'judge') answers.push(`答案：${item.answer === 'true' ? '正确' : '错误'}`);
          if (item.kind === 'blank') answers.push(`答案：${(item.answers ?? []).join('；') || '—'}`);
          if (item.kind === 'short' && item.answer) answers.push(`参考答案：${item.answer}`);
          if ((item.points ?? []).length > 0) answers.push(`评分点：${item.points.join('；')}`);
          if (answers.length > 0) blocks.push(h('div', { className: 'lw-pv-answer', ...mathHtml(answers.join('　')) }));
          if (item.explain) blocks.push(h('div', { className: 'lw-pv-explain', ...mathHtml(`解析：${item.explain}`) }));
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
                  teacher ? '教师版' : '学生版',
                ]
                  .filter(Boolean)
                  .join(' · '),
              ),
            ),
            h('button', { className: 'lw-modal-close', title: '关闭', onClick: onClose }, '×'),
          ),
          h(
            'div',
            { className: 'lw-modal-body' },
            course?.studentEdition
              ? null
              : h(
                  'div',
                  { className: 'lw-qrow', style: { marginBottom: 12 } },
                  h(
                    'button',
                    { className: 'lw-seg-item ' + (teacher ? '' : 'lw-seg-on'), onClick: () => teacher && onToggleTeacher() },
                    '学生版',
                  ),
                  h(
                    'button',
                    { className: 'lw-seg-item ' + (teacher ? 'lw-seg-on' : ''), onClick: () => (teacher ? null : onToggleTeacher()) },
                    '教师版',
                  ),
                ),
            h(
              'div',
              { className: 'lw-pv-paper' },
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
                    teacher ? '教师版（含答案）' : null,
                  ]
                    .filter(Boolean)
                    .join('　·　'),
                ),
              ),
              h(
                'div',
                { className: 'lw-pv-paper-info' },
                h('span', null, record?.className ? `班级：${record.className}` : '班级：____________'),
                h('span', null, '姓名：____________'),
                h('span', null, '学号：____________'),
                h('span', null, '得分：____________'),
              ),
              sections.length === 0
                ? h('div', { className: 'lw-empty-block' }, `这份${paperLabel}还没有题目。`)
                : sections.map((section, sectionIndex) =>
                    h(
                      'div',
                      { key: section.kind },
                      h('div', { className: 'lw-pv-section' }, `${sectionNumber(sectionIndex)}、${section.label}（共 ${section.items.length} 题）`),
                      section.items.map((item, index) => question(item, `${index + 1}.`)),
                    ),
                  ),
              h('div', { className: 'lw-pv-foot' }, `共 ${(assignment.questions ?? []).length} 题 · 满分 ${total} 分`),
            ),
          ),
          h(
            'div',
            { className: 'lw-modal-foot' },
            h('div', { className: 'lw-grow' }),
            h('button', { className: 'lw-btn lw-btn-ghost lw-btn-lg', onClick: onClose }, '关闭'),
            h(
              'button',
              { className: 'lw-btn lw-btn-lg', onClick: () => onExport('student', 'docx') },
              '导出学生版',
            ),
            course?.studentEdition
              ? null
              : h(
                  'button',
                  { className: 'lw-btn lw-btn-solid lw-btn-lg', onClick: () => onExport('teacher', 'docx') },
                  '导出教师版',
                ),
          ),
        ),
      );
    }

    /** Exam papers: same question model as homework, kept in their own list. */
    function ExamPanel({ course, rows, mutate, onExport, onNotice }) {
      return h(HomeworkPanel, {
        course,
        rows,
        mutate,
        scope: 'exam',
        onExport,
        onNotice,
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
              `${items.length} 门课程 · 删除后保留 30 天，到期自动彻底删除`,
            ),
          ),
          h('div', { className: 'lw-grow' }),
          items.length > 0
            ? h('button', { className: 'lw-btn lw-btn-ghost', style: { color: '#dc2626' }, disabled: busy, onClick: onPurgeAll }, '清空回收站')
            : null,
          h('button', { className: 'lw-btn lw-btn-ghost', onClick: onBack }, '← 返回课程'),
        ),
        items.length === 0
          ? h(
              'div',
              { className: 'lw-empty-block' },
              '回收站是空的。删除课程后会先放到这里，30 天内随时可以恢复。',
            )
          : h(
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
                  h('th', { style: { width: 120 } }, '操作'),
                ),
              ),
              h(
                'tbody',
                null,
                items.map((item) =>
                  h(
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
                        '恢复',
                      ),
                      h(
                        'button',
                        {
                          className: 'lw-btn lw-btn-ghost',
                          style: { color: '#dc2626' },
                          disabled: busy,
                          onClick: () => onPurge(item),
                        },
                        '彻底删除',
                      ),
                    ),
                  ),
                ),
              ),
            ),
      );
    }

    const VERSION_KIND = {
      manual: '手动',
      daily: '每日',
      'pre-import': '导入前',
      'pre-restore': '恢复前',
    };

    /** Version history for one course: snapshots, restore, delete. */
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
              `${versions.length} 个快照 · 自动在「导入前 / 恢复前 / 每天首次打开」留存，保留 30 份或 90 天`,
            ),
          ),
          h('div', { className: 'lw-grow' }),
          h('button', { className: 'lw-btn lw-btn-primary', disabled: busy, onClick: onSave }, '存一个版本'),
          h('button', { className: 'lw-btn lw-btn-ghost', onClick: onBack }, '← 返回课程'),
        ),
        versions.length === 0
          ? h('div', { className: 'lw-empty-block' }, '还没有快照。改过内容后回来，会自动留下「每日」快照；也可以手动存一个。')
          : h(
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
                  h('th', { style: { width: 170 } }, '操作'),
                ),
              ),
              h(
                'tbody',
                null,
                versions.map((item) =>
                  h(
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
                          onClick: () => onRemove(item),
                        },
                        '删除',
                      ),
                    ),
                  ),
                ),
              ),
            ),
      );
    }

    /** Cloud-style material library: folder sidebar, search, batch ops, table. */
    function LibraryPanel({ assets, folders, startFolderId = '', onUpload, onDelete, onOpen, onSaveAs, onRename, onFolderAdd, onFolderRename, onFolderIcon, onFolderDelete, onFolderMove, onMove, onCopy, onPrompt, onConfirm, readOnly, dirWidth = 170, onDirWidth, dirCollapsed = false, onToggleDir, templateMode = false, onUse }) {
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
        if (!node || typeof ResizeObserver === 'undefined') return undefined;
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
        empty: templateMode
          ? '这个分类还没有模板。上传本校的 Word 模板到这里，或换个分类看看。'
          : '这个目录还没有文件。上传课件、视频、PDF 到这里，或换个分类看看。',
      };
      const fileLabel = (asset) => asset.label || String(asset.name ?? '').replace(/^[a-z0-9]+-/, '');
      const formatTime = (value) => {
        const date = new Date(value);
        if (Number.isNaN(date.getTime())) return '';
        const pad = (number) => String(number).padStart(2, '0');
        return `${date.getFullYear()}/${pad(date.getMonth() + 1)}/${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`;
      };
      const countIn = (id) => (id ? list.filter((asset) => (asset.folderId || '') === id).length : list.length);
      const sorted = React.useMemo(() => {
        const text = query.trim().toLowerCase();
        const value = (asset) => {
          if (sort.key === 'name') return fileLabel(asset).toLowerCase();
          if (sort.key === 'ext') return extOf(fileLabel(asset)).toLowerCase();
          if (sort.key === 'size') return Number(asset.size) || 0;
          return String(asset.updatedAt ?? '');
        };
        const rows = list.filter(
          (asset) =>
            (!folderId || (asset.folderId || '') === folderId) &&
            (!text || fileLabel(asset).toLowerCase().includes(text)),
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
      const slice = sorted.slice(current * perPage, current * perPage + perPage);
      const chosen = selected.filter((id) => sorted.some((asset) => asset.path === id));
      const slicePaths = slice.map((asset) => asset.path);
      const selectedOnPage = slicePaths.filter((id) => chosen.includes(id)).length;
      const allOnPage = slice.length > 0 && selectedOnPage === slice.length;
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
        setSelected((before) =>
          before.includes(asset.path) ? before.filter((item) => item !== asset.path) : [...before, asset.path],
        );
      };
      const toggleSort = (key) =>
        setSort((before) => ({ key, dir: before.key === key && before.dir === 'asc' ? 'desc' : 'asc' }));
      const head = (key, title, width, colClass) =>
        h(
          'th',
          { className: colClass, style: width ? { width } : undefined },
          h(
            'button',
            {
              className: `lw-sort ${sort.key === key ? 'lw-sort-on' : ''}`,
              onClick: () => toggleSort(key),
              title: '按这一列排序',
            },
            title,
            h('span', { className: 'lw-sort-arrow' }, sort.key === key ? (sort.dir === 'asc' ? '▲' : '▼') : ''),
          ),
        );
      const folderButton = (id, name, count, icon = 'folder', extraClass = '') =>
        h(
          'button',
          {
            key: id || 'all',
            className: `lw-library-folder ${folderId === id ? 'lw-library-folder-on' : ''} ${extraClass}`,
            onClick: () => {
              setFolderId(id);
              setPage(0);
              setSelected([]);
            },
            onContextMenu: !readOnly && id
              ? (event) => {
                  event.preventDefault();
                  setFolderMenu({ folderId: id, name, icon, x: event.clientX, y: event.clientY });
                }
              : undefined,
          },
          h('span', { className: 'lw-library-folder-icon' }, h(LibIcon, { name: icon || 'folder', size: 14 })),
          name,
          count === undefined ? null : h('span', { className: 'lw-library-folder-count' }, String(count)),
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
      const folderMenuNode = folderMenu
        ? (() => {
            const index = dirs.findIndex((folder) => folder.id === folderMenu.folderId);
            const close = () => setFolderMenu(null);
            return h(
              'div',
              { className: 'lw-ctx-mask', onMouseDown: close },
              h(
                'div',
                {
                  className: 'lw-ctx',
                  style: {
                    left: Math.max(8, Math.min(folderMenu.x, (window.innerWidth || 900) - 190)),
                    top: Math.max(8, Math.min(folderMenu.y, (window.innerHeight || 700) - 150)),
                  },
                  onMouseDown: (event) => event.stopPropagation(),
                },
                h('button', {
                  className: 'lw-ctx-item',
                  onClick: () => {
                    const item = folderMenu;
                    close();
                    onPrompt('重命名目录', '只改显示名，不影响里面的文件。', item.name, (name) => onFolderRename(item.folderId, name));
                  },
                }, '重命名'),
                h('button', {
                  className: 'lw-ctx-item',
                  onClick: () => {
                    const item = folderMenu;
                    close();
                    setIconPicker({ folderId: item.folderId, name: item.name, icon: item.icon || 'folder' });
                  },
                }, '更改图标'),
                h('button', {
                  className: 'lw-ctx-item',
                  disabled: index <= 0,
                  onClick: () => { const id = folderMenu.folderId; close(); onFolderMove(id, 'up'); },
                }, '上移'),
                h('button', {
                  className: 'lw-ctx-item',
                  disabled: index < 0 || index >= dirs.length - 1,
                  onClick: () => { const id = folderMenu.folderId; close(); onFolderMove(id, 'down'); },
                }, '下移'),
                h('button', {
                  className: 'lw-ctx-item lw-ctx-danger',
                  onClick: () => {
                    const item = folderMenu;
                    close();
                    onConfirm('删除目录', `确定删除「${item.name}」吗？只删除这个分类，里面的文件不会删除，会回到「全部」。`, '删除', () => onFolderDelete(item.folderId));
                  },
                }, '删除'),
              ),
            );
          })()
        : null;

      const iconPickerNode = iconPicker
        ? h(IconPicker, {
            name: iconPicker.name,
            icon: iconPicker.icon,
            onClose: () => setIconPicker(null),
            onPick: (icon) => {
              const picked = iconPicker;
              setIconPicker(null);
              if (picked.icon !== icon) onFolderIcon?.(picked.folderId, icon);
            },
          })
        : null;

      const actionDefs = (asset) => {
        const defs = [{ key: 'open', label: '打开', run: () => onOpen(asset) }];
        if (!readOnly) {
          defs.push({ key: 'delete', label: '删除', danger: true, run: () => onDelete(asset) });
          defs.push({
            key: 'rename',
            label: '重命名',
            run: () =>
              onPrompt('重命名', templateMode ? '只改模板库里显示的名字，磁盘文件名不变。' : '改资料库里显示的名字；磁盘上的文件名不变，课程里的引用也不会断。', fileLabel(asset), (name) => onRename(asset, name)),
          });
        }
        if (templateMode) {
          defs.push({ key: 'use', label: '用于本课', run: () => onUse?.(asset) });
        } else {
          defs.push({ key: 'saveas', label: '另存为', run: () => onSaveAs(asset) });
        }
        return defs;
      };
      const primaryCount = compact ? 1 : 2;
      const actionSplit = (asset) => {
        const defs = actionDefs(asset);
        return { primary: defs.slice(0, primaryCount), more: defs.slice(primaryCount) };
      };
      const rowMenuNode = rowMenu
        ? (() => {
            const asset = list.find((item) => item.path === rowMenu.path);
            const close = () => setRowMenu(null);
            if (!asset) return null;
            return h(
              'div',
              { className: 'lw-ctx-mask', onMouseDown: close },
              h(
                'div',
                {
                  className: 'lw-ctx',
                  style: {
                    left: Math.max(8, Math.min(rowMenu.x, (window.innerWidth || 900) - 190)),
                    top: Math.max(8, Math.min(rowMenu.y, (window.innerHeight || 700) - 160)),
                  },
                  onMouseDown: (event) => event.stopPropagation(),
                },
                actionSplit(asset)
                  .more
                  .map((action) =>
                    h(
                      'button',
                      {
                        key: action.key,
                        className: `lw-ctx-item ${action.danger ? 'lw-ctx-danger' : ''}`,
                        onClick: () => {
                          close();
                          action.run();
                        },
                      },
                      action.label,
                    ),
                  ),
              ),
            );
          })()
        : null;

      const targetModal = targetOp
        ? h(
            'div',
            { className: 'lw-mask', onClick: () => setTargetOp(null) },
            h(
              'div',
              { className: 'lw-modal', onClick: (event) => event.stopPropagation() },
              h(
                'div',
                { className: 'lw-modal-head' },
                h('h3', null, targetOp === 'copy' ? '复制到文件夹' : '移动到文件夹'),
                h('button', { className: 'lw-modal-close', onClick: () => setTargetOp(null) }, '×'),
              ),
              h(
                'div',
                { className: 'lw-modal-body' },
                h(
                  'button',
                  { className: 'lw-library-folder', onClick: () => applyTarget(null) },
                  '全部（不归类）',
                ),
                dirs.map((folder) =>
                  h(
                    'button',
                    { key: folder.id, className: 'lw-library-folder', onClick: () => applyTarget(folder.id) },
                    h('span', { className: 'lw-library-folder-icon' }, h(LibIcon, { name: 'folder', size: 14 })),
                    folder.name,
                  ),
                ),
              ),
            ),
          )
        : null;

      return h(
        'div',
        { className: 'lw-assets' },
        h(
          'div',
          { className: 'lw-assets-head' },
          h('div', { className: 'lw-mid-title' }, label.title),
          h('div', { className: 'lw-grow' }),
          h('div', { className: 'lw-count' }, label.hint),
        ),
        h(
          'div',
          {
            ref: libraryRef,
            className: 'lw-library',
            style: { '--lw-dir-w': `${dirWidth}px` },
          },
          h(
            'div',
            { className: 'lw-library-side' },
            h('div', { className: 'lw-library-side-title' }, label.dir),
            folderButton('', '全部', undefined, 'grid'),
            dirs.map((folder) => folderButton(folder.id, folder.name, countIn(folder.id), folder.icon)),
            readOnly
              ? null
              : h(
                  'button',
                  {
                    className: 'lw-library-folder lw-library-folder-add',
                    onClick: () =>
                      onPrompt(label.addFolder, '分类只用于整理，不会改动磁盘上的文件。', '', (name) => onFolderAdd(name)),
                  },
                  h('span', { className: 'lw-library-folder-icon' }, h(LibIcon, { name: 'plus', size: 14 })),
                  label.addFolder,
                ),
            onDirWidth
              ? h(Resizer, {
                  className: 'lw-resizer-dir',
                  style: { left: '100%', transform: 'translateX(-50%)' },
                  onStart: () => dirWidth,
                  onLive: (width) => {
                    const next = Math.max(150, Math.min(360, Math.round(width)));
                    if (libraryRef.current) libraryRef.current.style.setProperty('--lw-dir-w', `${next}px`);
                  },
                  onDone: (width) => onDirWidth(Math.round(width) - dirWidth),
                })
              : null,
          ),
          h(
            'div',
            { className: 'lw-library-main lw-library-panel', ref: panelRef },
            h(
              'div',
              { className: 'lw-library-toolbar' },
              readOnly ? null : h('button', { className: 'lw-btn lw-btn-primary', onClick: onUpload }, label.upload),
              templateMode ? null : h('button', { className: 'lw-btn lw-btn-ghost', disabled: !chosen.length, onClick: () => setTargetOp('copy') }, '复制到'),
              h('button', { className: 'lw-btn lw-btn-ghost', disabled: !chosen.length, onClick: () => setTargetOp('move') }, '移动到'),
              h(
                'button',
                { className: 'lw-btn lw-btn-ghost', style: { color: '#dc2626' }, disabled: !chosen.length || readOnly, onClick: batchDelete },
                '删除',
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
                  },
                }),
              ),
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
                  },
                }),
                h(
                  'button',
                  { className: 'lw-page lw-page-nav', disabled: current === 0, title: '上一页', onClick: () => setPage(current - 1) },
                  h(LibIcon, { name: 'left', size: 16 }),
                ),
                h('span', { className: 'lw-count lw-page-now' }, `${current + 1} / ${totalPages}`),
                h(
                  'button',
                  { className: 'lw-page lw-page-nav', disabled: current >= totalPages - 1, title: '下一页', onClick: () => setPage(current + 1) },
                  h(LibIcon, { name: 'right', size: 16 }),
                ),
              ),
              h(
              'div',
              { className: 'lw-library-body' },
              sorted.length === 0
                ? h('div', { className: 'lw-library-empty' }, label.empty)
                : h(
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
                          disabled: slice.length === 0,
                          title: allOnPage ? '取消全选本页' : '全选本页',
                          'aria-label': allOnPage ? '取消全选本页' : '全选本页',
                          onChange: toggleAllOnPage,
                        }),
                      ),
                      head('name', '名称', undefined, 'lw-col-name'),
                      head('updatedAt', '上次修改时间', 160, 'lw-col-time'),
                      head('size', '大小', 90, 'lw-col-size'),
                      h('th', { style: { width: compact ? 130 : 260 } }, '操作'),
                    ),
                  ),
                  h(
                    'tbody',
                    null,
                    slice.map((asset) =>
                      h(
                        'tr',
                        { key: asset.path },
                        h('td', { style: { textAlign: 'center', padding: '9px 6px' } }, h('input', { type: 'checkbox', checked: chosen.includes(asset.path), onChange: () => toggle(asset) })),
                        h(
                          'td',
                          { title: fileLabel(asset) },
                          h('span', { className: 'lw-file-icon' }, extOf(fileLabel(asset))),
                          h('span', { className: 'lw-file-name' }, fileLabel(asset)),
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
                              ...primary.map((action) =>
                                h(
                                  'button',
                                  {
                                    key: action.key,
                                    className: 'lw-btn lw-btn-ghost',
                                    style: action.danger ? { color: '#dc2626' } : undefined,
                                    onClick: action.run,
                                  },
                                  action.label,
                                ),
                              ),
                              more.length
                                ? h(
                                    'button',
                                    {
                                      className: 'lw-btn lw-btn-ghost',
                                      title: '更多操作',
                                      onClick: (event) => {
                                        const rect = event.currentTarget.getBoundingClientRect();
                                        setRowMenu({ path: asset.path, x: rect.right, y: rect.bottom + 4 });
                                      },
                                    },
                                    '更多',
                                  )
                                : null,
                            );
                          })(),
                        ),
                      ),
                    ),
                  ),
                ),
              ),
            targetModal,
            folderMenuNode,
            rowMenuNode,
            iconPickerNode,
          ),
        ),
      );
    }

    /** Document type names are editable per course; the pack supplies the default. */
    const docNameOf = (course, definition) =>
      course?.artifactNames?.[definition?.key] ?? definition?.name ?? definition?.key ?? '材料';

    /** "课程级" / "项目级" / "任务级" / "课时级" for any artifact. */
    const levelLabelOf = (pack, course, anchorNodeId) => {
      if (!anchorNodeId) return '课程级';
      const hit = findNode(course?.nodes ?? [], anchorNodeId);
      const levels = pack?.levels ?? [];
      const index = levels.findIndex((level) => level.key === hit?.node?.levelKey);
      return index >= 0 ? `${levels[index].name}级` : '节点级';
    };

    /** Course home: what this course has, how far it got, where to go next. */
    function Overview({ course, pack, progress, activeClassId, onSelectClass, onOpenClass, onRenameClass, onRemoveClass, onOpenNode, onBackup, onOpenAssets, onFolderIcon, onSetStartDate, assets, folders, templates, tools }) {
      const [ovIconPicker, setOvIconPicker] = useState(null);
      const artifacts = course.artifacts ?? [];
      const definitions = pack?.artifacts ?? [];
      const nodes = course.nodes ?? [];
      const classList = Array.isArray(course.teachingClasses) ? course.teachingClasses : [];
      const headerTotalHours = progress?.totalHours ?? 0;
      const derived = useMemo(() => {
        const ordinals = nodeNumbers(nodes);
        const classMetrics = sequenceMetrics(nodes);
        // Show hours, not lesson nodes: one lesson can carry two hours, so the
        // count would disagree with the total shown in the course header.
        const classStates = classList.map((cls, index) => {
          const state = classProgress(nodes, cls.currentNodeId, classMetrics);
          const hours = classProgressHours(nodes, cls.currentNodeId, classMetrics, pack);
          const total = headerTotalHours > 0 ? headerTotalHours : hours.total;
          const covered = hours.covered;
          return {
            cls,
            color: CLASS_COLORS[index % CLASS_COLORS.length],
            progress: {
              ...state,
              coveredCount: covered,
              total,
              percent: total > 0 ? Math.round((covered / total) * 100) : 0,
            },
          };
        });
        return { ordinals, classStates, classMetrics };
      }, [nodes, classList, pack, headerTotalHours]);
      const ordinals = derived.ordinals;
      const classStates = derived.classStates;
      const classMetrics = derived.classMetrics;
      // 资料库分类概览：罗列资料库目录，只统计每个分类的文件总数，不做文件关联。
      const libFiles = Array.isArray(assets) ? assets : [];
      const libDirs = Array.isArray(folders) ? folders : [];
      const folderCards = libDirs.map((dir) =>
        h(
          'div',
          { key: dir.id || dir.name, className: 'lw-libcard' },
          h(
            'button',
            {
              className: 'lw-libcard-icon lw-libcard-icon-btn',
              title: `更改「${dir.name}」的图标`,
              onClick: () => setOvIconPicker({ folderId: dir.id, name: dir.name, icon: dir.icon || 'folder' }),
            },
            h(LibIcon, { name: dir.icon || 'folder', size: 18 }),
          ),
          h(
            'button',
            {
              className: 'lw-libcard-main lw-libcard-open',
              title: `打开资料库的「${dir.name}」分类`,
              onClick: () => onOpenAssets?.(dir.id),
            },
            h('span', { className: 'lw-libcard-name' }, dir.name),
            h('span', { className: 'lw-libcard-count' }, `${libFiles.filter((file) => (file.folderId || '') === (dir.id || '')).length} 个文件`),
          ),
        ),
      );
      const labelOfNode = (id) => {
        const found = findNode(course.nodes ?? [], id);
        return found ? numberedLabel(found.title, ordinals.get(id) ?? '') : '';
      };
      const courseDocOf = (kind) => artifacts.find((item) => item.kind === kind && !item.anchorNodeId) ?? null;
      // Values are stored with a suffix (`goals.value`, `assess.rows`), so a
      // section counts as filled when any of its shapes carries content.
      const isFilled = (entry) => {
        if (entry === undefined || entry === null) return false;
        const value = entry && typeof entry === 'object' ? entry.value : entry;
        if (value !== undefined && value !== null && String(value).trim() !== '') return true;
        const rows = entry && typeof entry === 'object' ? entry.rows : null;
        return (
          Array.isArray(rows) && rows.some((row) => Object.values(row ?? {}).some((cell) => String(cell ?? '').trim() !== ''))
        );
      };
      const filledOf = (doc, definition) => {
        if (!doc) return 0;
        const values = doc.values ?? {};
        return (definition.sections ?? []).filter(
          (section) =>
            isFilled(values[section.key]) ||
            isFilled(values[`${section.key}.value`]) ||
            isFilled(values[`${section.key}.rows`]),
        ).length;
      };
      const nodeCountOf = (kind) => artifacts.filter((item) => item.kind === kind && item.anchorNodeId).length;

      // Teaching cockpit: the numbers and the next lesson a teacher checks first.
      const classCount = classStates.length;
      const avgPercent = classCount ? Math.round(classStates.reduce((sum, item) => sum + item.progress.percent, 0) / classCount) : 0;
      const docReadyCount = definitions.filter((definition) => {
        const doc = courseDocOf(definition.key);
        return doc && (doc.file || filledOf(doc, definition) > 0);
      }).length;
      // 课程文档口径：资料库 + 作业库 + 考试题库 + 模板库的全部文件总数。
      const homeworkFiles = Array.isArray(course.homework) ? course.homework : [];
      const examFiles = Array.isArray(course.exams) ? course.exams : [];
      const templateFiles = Array.isArray(templates) ? templates : [];
      const allFileCount = libFiles.length + homeworkFiles.length + examFiles.length + templateFiles.length;
      const focusState =
        classStates.find((item) => item.cls.id === activeClassId)
        ?? classStates.find((item) => item.progress.started)
        ?? classStates[0]
        ?? null;
      // 已完结学时按“当前班级讲到这里”统计，和进度卡片、班级进度行保持同一口径。
      const lessonTotal = focusState?.progress.total ?? 0;
      const lessonDoneHours = focusState?.progress.coveredCount ?? 0;
      const lessonDoingHours = Math.max(0, lessonTotal - lessonDoneHours);
      const lessonDone = formatHours(lessonDoneHours);
      const lessonDoing = formatHours(lessonDoingHours);
      const lessonTotalText = formatHours(lessonTotal);
      const focusNodeId = focusState
        ? (focusState.progress.nextNodeId ?? focusState.progress.currentNodeId ?? classMetrics.leaves[0]?.id ?? null)
        : null;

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
            h('span', { className: 'lw-course-info-value' }, course.fields?.name || '未命名课程'),
          ),
          h(
            'div',
            { className: 'lw-course-info-item' },
            h('span', { className: 'lw-course-info-label' }, '学期'),
            h('span', { className: 'lw-course-info-value' }, currentTerm || derivedTerm || '未定'),
          ),
          h(
            'button',
            {
              className: 'lw-course-info-edit',
              title: '设置开学日期，学期会据此自动推导（8 月及以后为第一学期）',
              onClick: () => onSetStartDate?.(),
            },
            h(LibIcon, { name: 'calendar', size: 14 }),
            startDate ? `开学 ${startDate}` : '设置开学日期',
          ),
          derivedTerm && derivedTerm !== currentTerm
            ? h(
                'button',
                {
                  className: 'lw-course-info-edit lw-course-info-term',
                  title: `按开学日期把学期改为「${derivedTerm}」`,
                  onClick: () => onSetStartDate?.(derivedTerm),
                },
                `采用 ${derivedTerm}`,
              )
            : null,
        ),
        toolList.length
          ? h(
              'div',
              { className: 'lw-tools' },
              h('span', { className: 'lw-tools-label' }, '教学工具'),
              ...toolList.map((tool) =>
                h(
                  'button',
                  {
                    key: tool.key,
                    className: 'lw-tool-card',
                    title: tool.hint || tool.label,
                    onClick: () => tool.run?.(),
                  },
                  h(LibIcon, { name: tool.icon || 'grid', size: 16 }),
                  h('span', null, tool.label),
                ),
              ),
            )
          : null,
        h(
          'div',
          { className: 'lw-stat-row' },
          ...[
            { num: String(classCount), label: '授课班级', hint: classCount ? '个班在带' : '点下方添加班级' },
            { num: `${avgPercent}%`, label: '平均进度', hint: classCount ? '各班已讲学时均值' : '暂无进度' },
            {
              num: `${lessonDone}/${lessonTotalText}`,
              label: '已完结学时',
              hint: `已讲 ${lessonDone} · 未讲 ${lessonDoing} · 全部 ${lessonTotalText} 学时`,
            },
            {
              num: String(allFileCount),
              label: '课程文档',
              hint: `资料 ${libFiles.length} · 作业 ${homeworkFiles.length} · 考试 ${examFiles.length} · 模板 ${templateFiles.length} 份`,
            },
          ].map((stat) =>
            h(
              'div',
              { key: stat.label, className: 'lw-stat' },
              h('div', { className: 'lw-stat-num' }, stat.num),
              h('div', { className: 'lw-stat-label' }, stat.label),
              h('div', { className: 'lw-stat-hint' }, stat.hint),
            ),
          ),
        ),
        focusState
          ? h(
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
                  focusNodeId ? labelOfNode(focusNodeId) || '（节点已删除）' : '还没有可讲的节点',
                ),
                h(
                  'div',
                  { className: 'lw-teach-hero-sub' },
                  focusState.progress.started
                    ? `已讲 ${formatHours(focusState.progress.coveredCount)}/${formatHours(focusState.progress.total)} 学时 · 完成 ${focusState.progress.percent}%`
                    : '这个班还没开始，从第一节课讲起',
                ),
              ),
              h(
                'div',
                { className: 'lw-teach-hero-actions' },
                focusNodeId
                  ? h('button', { className: 'lw-btn lw-btn-primary', onClick: () => onOpenNode?.(focusNodeId) }, '打开这一节')
                  : null,
                h('button', { className: 'lw-btn lw-btn-ghost', onClick: () => onOpenClass?.() }, '＋ 添加班级'),
              ),
            )
          : h(
              'div',
              { className: 'lw-teach-empty' },
              h('div', { className: 'lw-teach-empty-title' }, '开始你的授课安排'),
              h('div', { className: 'lw-count' }, '添加一个授课班级，再在结构树里对节点标记「本班讲到这里」，这里就会成为你的教学看板。'),
              h('button', { className: 'lw-btn lw-btn-primary', onClick: () => onOpenClass?.() }, '＋ 添加第一个班级'),
            ),
        h('div', { className: 'lw-ov-cap' }, '资料库分类'),
        h(
          'div',
          { className: 'lw-docgrid' },
          folderCards.length === 0
            ? h('div', { className: 'lw-count', style: { padding: '14px 2px' } }, '资料库还没有分类。到「资料库」里新建文件夹并上传文件。')
            : folderCards,
        ),
        h(
          'div',
          { className: 'lw-class-board' },
          h(
            'div',
            { className: 'lw-ov-cap lw-class-board-cap' },
            h('span', null, '各班授课进度'),
            h('button', { className: 'lw-class-add', title: '添加授课班级', onClick: () => onOpenClass?.() }, '＋ 添加班级'),
          ),
          classStates.length === 0
            ? h(
                'div',
                { className: 'lw-class-empty' },
                '还没有授课班级。添加班级后，选中一个节点点「标记本班讲到这里」，这里会分别显示每个班讲到了哪、下一站去哪。',
              )
            : h(
                'div',
                { className: 'lw-class-rows' },
                classStates.map(({ cls, color, progress }) => {
                  const currentLabel = progress.started ? labelOfNode(progress.currentNodeId) || '（节点已删除）' : '还没开始';
                  const nextLabel = progress.started
                    ? progress.nextNodeId
                      ? labelOfNode(progress.nextNodeId)
                      : '本课已到最后一节'
                    : '从第一节开始';
                  const isActive = activeClassId === cls.id;
                  return h(
                    'div',
                    {
                      key: cls.id,
                      className: `lw-class-row ${isActive ? 'lw-class-row-on' : ''}`,
                      style: { '--tc-color': color },
                      title: isActive ? '点击恢复显示全部班级' : '点击只突出这个班的进度',
                      onClick: () => onSelectClass?.(cls.id),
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
                          progress.started
                            ? `已讲 ${formatHours(progress.coveredCount)}/${formatHours(progress.total)} 学时 · ${progress.percent}%`
                            : `未开始 · 共 ${formatHours(progress.total)} 学时`,
                        ),
                        h(
                          'span',
                          { className: 'lw-class-row-actions' },
                          h(
                            'button',
                            {
                              className: 'lw-class-mini',
                              title: '只改班级名称，不改进度',
                              onClick: (event) => { event.stopPropagation(); onRenameClass?.(cls); },
                            },
                            '改名',
                          ),
                          h(
                            'button',
                            {
                              className: 'lw-class-mini lw-class-mini-danger',
                              title: '移除这个班的授课进度记录，不影响课程内容',
                              onClick: (event) => { event.stopPropagation(); onRemoveClass?.(cls); },
                            },
                            '移除',
                          ),
                        ),
                      ),
                      h('div', { className: 'lw-class-row-track' }, h('i', { style: { width: `${progress.percent}%` } })),
                      h(
                        'div',
                        { className: 'lw-class-row-now' },
                        h('span', null, '当前：', h('b', null, currentLabel)),
                        h('span', null, '下一站：', h('b', null, nextLabel)),
                        progress.nextNodeId
                          ? h(
                              'button',
                              {
                                className: 'lw-class-goto',
                                title: '打开下一站所在节点',
                                onClick: (event) => {
                                  event.stopPropagation();
                                  onOpenNode?.(progress.nextNodeId);
                                },
                              },
                              '去上课 ›',
                            )
                          : null,
                      ),
                    ),
                  );
                }),
              ),
        ),
        h(
          'div',
          { style: { display: 'flex', justifyContent: 'flex-end', marginTop: 14 } },
          h(
            'button',
            { className: 'lw-btn lw-btn-backup', onClick: onBackup, title: '把工作台打包备份，或从备份文件恢复课程' },
            h(LibIcon, { name: 'backup', size: 13 }),
            '备份 / 恢复',
          ),
        ),
        ovIconPicker
          ? h(IconPicker, {
              name: ovIconPicker.name,
              icon: ovIconPicker.icon,
              onClose: () => setOvIconPicker(null),
              onPick: (icon) => {
                const picked = ovIconPicker;
                setOvIconPicker(null);
                if (picked.icon !== icon) onFolderIcon?.(picked.folderId, icon);
              },
            })
          : null,
      );
    }

    /** A course-level document (no anchor node) edited on its own. */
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
            `${course.fields?.name ?? '课程'} / ${definition?.name ?? artifact.kind}（课程级）`,
          ),
          h('div', { className: 'lw-mid-title' }, artifact.title || definition?.name || artifact.kind),
          h(
            'div',
            { style: { display: 'flex', gap: 6, marginTop: 10 } },
            h('button', { className: 'lw-btn lw-btn-ghost', onClick: onBack }, '← 总览'),
          ),
          artifact.file
            ? h(
                'div',
                { style: { display: 'flex', alignItems: 'center', gap: 8, marginTop: 10, flexWrap: 'wrap' } },
                h(
                  'span',
                  {
                    className: 'lw-doccard-file',
                    title: artifact.file.name,
                    style: fileMissing ? { color: '#b91c1c' } : undefined,
                  },
                  fileMissing ? `文件不在了：${artifact.file.name}` : `已关联：${artifact.file.name}`,
                ),
                fileMissing
                  ? null
                  : h(
                      'button',
                      { className: 'lw-btn lw-btn-ghost lw-btn-compact', onClick: () => onOpenFile?.(artifact.file.path) },
                      '打开文件',
                    ),
                h(
                  'button',
                  { className: 'lw-btn lw-btn-ghost lw-btn-compact', onClick: () => onUploadDocFile?.({ key: kindKey }) },
                  '更换',
                ),
                h(
                  'button',
                  {
                    className: 'lw-btn lw-btn-ghost lw-btn-compact',
                    style: { color: '#dc2626' },
                    onClick: () => onClearDocFile?.({ key: kindKey }),
                  },
                  '取消关联',
                ),
              )
            : null,
        ),
        h(
          'div',
          { style: { flex: 1, minHeight: 0, overflow: 'auto' } },
          h(Editor, { key: artifact.id, artifact, definition, mutate }),
        ),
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
          h('div', { className: 'lw-card-meta' }, [relativeTime(item.updatedAt), `${Object.keys(item.values ?? {}).length} 项已填`].filter(Boolean).join(' · ')),
        ),
        h('span', { className: `lw-pill lw-pill-${tone.tone}` }, tone.label),
      );
    }

    function Editor({ artifact, definition, mutate, focusMode, onToggleFocus }) {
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
        [flush],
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
          },
        },
        h(
          'div',
          { className: 'lw-editor-head' },
          h('span', { className: `lw-dot lw-dot-${(STATUS[artifact.status] ?? STATUS.empty).tone}` }),
          h('div', { className: 'lw-editor-title' }, `${definition?.name ?? artifact.kind} · ${artifact.title}`),
          h('span', { className: 'lw-progress-num' }, tone),
          onToggleFocus
            ? h(
                'button',
                { className: 'lw-btn lw-btn-ghost', title: '放大 / 还原编辑区', onClick: onToggleFocus },
                focusMode ? '还原' : '放大',
              )
            : null,
          h(
            'button',
            {
              className: 'lw-btn lw-btn-ghost',
              title: '推进状态',
              onClick: () => {
                const next = NEXT_STATUS[artifact.status];
                if (next && next !== artifact.status) void mutate('status', { artifactId: artifact.id, status: next });
              },
            },
            (STATUS[artifact.status] ?? STATUS.empty).label,
          ),
        ),
        (definition?.sections ?? []).map((section) => {
          if (section.type === 'text') {
            const key = `${section.key}.value`;
            const value = draft?.[key];
            const body = value?.value ?? '';
            // Grow with the content so a long lesson plan is written in one box
            // instead of a scrolling slot.
            const rows = Math.min(24, Math.max(3, Math.ceil(body.length / 48)));
            return h(
              'div',
              { key: section.key, className: 'lw-field' },
              h(
                'div',
                { className: 'lw-label' },
                h('span', { style: { flex: 1 } }, section.name),
                h('span', { className: 'lw-count' }, body.length > 0 ? `${body.length} 字` : ''),
              ),
              h('textarea', {
                className: 'lw-area',
                rows,
                value: body,
                placeholder: `填写${section.name}…`,
                onChange: (event) => edit(key, { kind: 'text', value: event.target.value }),
              }),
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
              rows.length === 0
                ? h('div', { className: 'lw-note' }, '还没有内容。')
                : h(
                    'table',
                    { className: 'lw-table' },
                    h(
                      'thead',
                      null,
                      h(
                        'tr',
                        null,
                        columns.map((column) => h('th', { key: column.key }, column.name)),
                        h('th', { style: { width: 30 } }),
                      ),
                    ),
                    h(
                      'tbody',
                      null,
                      rows.map((row, index) =>
                        h(
                          'tr',
                          { key: index },
                          columns.map((column) =>
                            h(
                              'td',
                              { key: column.key },
                              h('input', {
                                value: row[column.key] ?? '',
                                onChange: (event) =>
                                  setRows(
                                    rows.map((entry, position) =>
                                      position === index ? { ...entry, [column.key]: event.target.value } : entry,
                                    ),
                                  ),
                              }),
                            ),
                          ),
                          h(
                            'td',
                            null,
                            h(
                              'button',
                              {
                                className: 'lw-row-del',
                                title: TEXT.removeRow,
                                onClick: () => setRows(rows.filter((_, position) => position !== index)),
                              },
                              '×',
                            ),
                          ),
                        ),
                      ),
                    ),
                  ),
              h(
                'button',
                {
                  className: 'lw-btn',
                  style: { marginTop: 8 },
                  onClick: () => setRows([...rows, Object.fromEntries(columns.map((column) => [column.key, '']))]),
                },
                TEXT.addRow,
              ),
            );
          }
          return h(
            'div',
            { key: section.key, className: 'lw-field' },
            h('div', { className: 'lw-label' }, section.name),
            h('div', { className: 'lw-auto' }, TEXT.auto),
          );
        }),
      );
    }

    const STATE_TONE = (state) =>
      state === 'saving' ? TEXT.saving : state === 'saved' ? TEXT.saved : state === 'unsaved' ? TEXT.unsaved : '';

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
      const fieldDefs = isCustom
        ? [
            { key: 'name', name: '课程名称', type: 'text', required: true },
            { key: 'teacher', name: '课程教师', type: 'text' },
            { key: 'school', name: '所属单位', type: 'text' },
            { key: 'department', name: '所属院系', type: 'text' },
            { key: 'level', name: '面向层次', type: 'select', options: ['本科', '高职', '中职', '研究生', '企业'] },
            { key: 'term', name: '选择学期', type: 'text', required: true },
            { key: 'credits', name: '学分', type: 'text' },
          ]
        : pack?.courseFields ?? [];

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
              h('button', { className: 'lw-btn lw-btn-ghost', onClick: onCancel }, '关闭'),
            ),
          ),
        );
      }

      // 开课学期是国内教务的固定口径，做成下拉而不是自由文本。
      const terms = (() => {
        const now = new Date();
        const start = now.getMonth() >= 7 ? now.getFullYear() : now.getFullYear() - 1;
        const list = [];
        for (let offset = 0; offset < 4; offset += 1) {
          const year = start - offset;
          list.push(`${year}-${year + 1}第一学期`, `${year}-${year + 1}第二学期`);
        }
        return list;
      })();

      const name = fields.name ?? '';
      const hue = hueOf(name || '课');
      const initial = (name || '课').trim().slice(0, 1);
      // The term select shows a default before the user touches it, so the
      // value read for validation must be the same default — otherwise a
      // required field looks empty forever and the primary stays disabled.
      const termValue = fields.term ?? terms[0];
      const valueOf = (field) => (field.key === 'term' ? termValue : fields[field.key] ?? '');
      const missing = fieldDefs.filter(
        (field) => field.required && String(valueOf(field)).trim().length === 0,
      );
      const invalidCustom = isCustom && customLevels.filter((level) => level.trim()).length < 2;

      const control = (field) => {
        if (field.key === 'term') {
          return h(
            'select',
            { className: 'lw-input', value: termValue, onChange: (event) => setField('term', event.target.value) },
            terms.map((term) => h('option', { key: term, value: term }, term)),
          );
        }
        if (field.type === 'select') {
          return h(
            'select',
            { className: 'lw-input', value: fields[field.key] ?? '', onChange: (event) => setField(field.key, event.target.value) },
            h('option', { value: '' }, '—'),
            (field.options ?? []).map((option) => h('option', { key: option, value: option }, option)),
          );
        }
        return h('input', {
          className: 'lw-input',
          value: fields[field.key] ?? '',
          placeholder: field.key === 'name' ? '例如 C语言程序设计' : field.key === 'code' ? '教务口径，如 32754' : '',
          onChange: (event) => setField(field.key, event.target.value),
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
              h('div', { className: 'lw-modal-sub' }, '选一套规范，骨架决定章节叫什么、产出有哪些。'),
            ),
            h('button', { className: 'lw-modal-close', title: '关闭', onClick: onCancel }, '×'),
          ),
          h(
            'div',
            { className: 'lw-modal-body' },
            h(
              'div',
              { className: 'lw-packlist' },
            packs.map((entry) =>
              h(
                'div',
                {
                  key: entry.id,
                  className: `lw-pack ${entry.id === packId ? 'lw-pack-on' : ''}`,
                  onClick: () => setPackId(entry.id),
                },
                h('span', { className: `lw-dot ${entry.id === packId ? 'lw-dot-done' : 'lw-dot-idle'}` }),
                h(
                  'div',
                  { style: { flex: 1, minWidth: 0 } },
                  h('div', { className: 'lw-pick-title', style: { marginBottom: 2 } }, entry.name),
                  h('div', { className: 'lw-pick-hint' }, entry.levels.join(' → ')),
                ),
              ),
            ),
            h(
              'div',
              {
                className: `lw-pack ${isCustom ? 'lw-pack-on' : ''}`,
                onClick: () => setPackId(CUSTOM),
              },
              h('span', { className: `lw-dot ${isCustom ? 'lw-dot-done' : 'lw-dot-idle'}` }),
              h(
                'div',
                { style: { flex: 1, minWidth: 0 } },
                h('div', { className: 'lw-pick-title', style: { marginBottom: 2 } }, '自定义（空白结构）'),
                h('div', { className: 'lw-pick-hint' }, '自定义层级名称'),
              ),
            ),
          ),
          isCustom
            ? h(
                'div',
                { className: 'lw-levels' },
                h('div', { className: 'lw-label' }, '层级（从大到小，最后一层是课时）'),
                customLevels.map((value, index) =>
                  h(
                    'div',
                    { key: index, className: 'lw-level-row' },
                    h('span', { className: 'lw-count' }, String(index + 1)),
                    h('input', {
                      className: 'lw-input',
                      value,
                      placeholder: '层级名称',
                      onChange: (event) =>
                        setCustomLevels((current) =>
                          current.map((entry, position) => (position === index ? event.target.value : entry)),
                        ),
                    }),
                    h(
                      'button',
                      {
                        className: 'lw-btn lw-btn-ghost',
                        disabled: customLevels.length <= 2,
                        title: '删除这一层',
                        onClick: () => setCustomLevels((current) => current.filter((_, position) => position !== index)),
                      },
                      '×',
                    ),
                  ),
                ),
                h(
                  'div',
                  { style: { display: 'flex', gap: 6, marginTop: 4 } },
                  h(
                    'button',
                    {
                      className: 'lw-btn',
                      disabled: customLevels.length >= 5,
                      onClick: () =>
                        setCustomLevels((current) => [
                          ...current.slice(0, -1),
                          '新层级',
                          current[current.length - 1],
                        ]),
                    },
                    '+ 添加层级',
                  ),
                ),
                h('div', { className: 'lw-pick-hint', style: { marginTop: 6 } }, '倒数第二层填学时，最后一层按学时自动生成。'),
              )
            : null,
          h(
            'div',
            { className: 'lw-form' },
            fieldDefs.map((field) =>
              h(
                'div',
                { key: field.key, className: `lw-form-item ${field.key === 'name' ? 'lw-form-item-wide' : ''}` },
                h(
                  'div',
                  { className: 'lw-label' },
                  field.name,
                  field.required ? h('span', { className: 'lw-req' }, '*') : null,
                ),
                control(field),
              ),
            ),
          ),
          h(
            'div',
            { className: 'lw-cover-preview' },
            h(
              'div',
              {
                className: 'lw-cover lw-cover-sm',
                style: {
                  background: `linear-gradient(135deg, hsl(${hue} 58% 54%), hsl(${(hue + 36) % 360} 64% 38%))`,
                },
              },
              h('span', null, initial),
              h('span', { className: 'lw-cover-badge' }, h('i', null, '原创')),
            ),
            h(
              'div',
              null,
              h('div', { className: 'lw-pick-title' }, '课程封面'),
              h('div', { className: 'lw-pick-hint' }, '按课程名自动生成，建好后可换图。'),
            ),
          ),
          ),
          h(
            'div',
            { className: 'lw-modal-foot' },
            dialogError
              ? h('div', { className: 'lw-err', style: { margin: 0, padding: '4px 10px' } }, dialogError)
              : h('div', { className: 'lw-grow' }),
            h('button', { className: 'lw-btn lw-btn-ghost lw-btn-lg', onClick: onCancel }, TEXT.cancel),
            h(
              'button',
              {
                className: 'lw-btn lw-btn-solid lw-btn-lg',
                disabled: missing.length > 0 || invalidCustom || saving,
                onClick: async () => {
                  setDialogError(null);
                  const base = fields.term ?? terms[0];
                  if (!isCustom) {
                    onCreate(packId, { ...fields, term: base });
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
                    onCreate(built.id, { ...fields, term: base });
                  } finally {
                    setSaving(false);
                  }
                },
              },
              TEXT.create,
            ),
          ),
        ),
      );
    }

    /**
     * Anything that throws while rendering the panel would otherwise blank the
     * slot with no visible reason. This surfaces the failure as text instead.
     */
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
            h('pre', { className: 'lw-diag-pre', style: { marginTop: 12 } }, detail),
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
            h('feComposite', { in: 'ink', in2: 'SourceGraphic', operator: 'in' }),
          ),
        ),
        h('image', { href: PODIUM_LOGO, width: 256, height: 256, filter: 'url(#podium-tint-icon)' }),
      );
    }

    return {
      inject: ['slots', 'uiSession', 'remote', 'remote.commands', 'remote.workspaceFiles'],
      apply(ctx) {
        const guard = (label, run) => {
          try {
            return run() ?? (() => {});
          } catch (error) {
            console.error(`[lesson-workbench] ${label} failed`, error);
            return () => {};
          }
        };
        const Render = () => h(PanelBoundary, null, h(Workbench, { ctx }));
        ctx.effect(
          () => guard('main panel', () => ctx.slots.inject('main', () => ctx.slots.register({ name: 'main', key: PANEL_ID }, Render))),
          'lesson-workbench: main panel',
        );
        ctx.effect(
          () =>
            guard('sidebar entry', () =>
              ctx.slots.inject('sidebar.panellist', () =>
                ctx.slots.register(
                  { name: 'sidebar.panellist', id: PANEL_ID, order: 20, label: () => TEXT.brand },
                  PodiumIcon,
                ),
              ),
            ),
          'lesson-workbench: sidebar entry',
        );
      },
    };
}