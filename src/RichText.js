import { Editor } from '@tiptap/core';
import StarterKit from '@tiptap/starter-kit';
import Underline from '@tiptap/extension-underline';
import Link from '@tiptap/extension-link';
import Image from '@tiptap/extension-image';
import { Table, TableRow, TableCell, TableHeader } from '@tiptap/extension-table';
import Highlight from '@tiptap/extension-highlight';
import TextAlign from '@tiptap/extension-text-align';
import TaskList from '@tiptap/extension-task-list';
import TaskItem from '@tiptap/extension-task-item';
import HorizontalRule from '@tiptap/extension-horizontal-rule';
import Placeholder from '@tiptap/extension-placeholder';
import { Extension, mergeAttributes } from '@tiptap/core';
import { Plugin, PluginKey, TextSelection } from '@tiptap/pm/state';
import { Decoration, DecorationSet } from '@tiptap/pm/view';
import { renderMathHtml } from '../lib/math.js';
import { TextStyle } from '@tiptap/extension-text-style';
import { FontFamily } from '@tiptap/extension-font-family';
import { CodeBlockLowlight } from '@tiptap/extension-code-block-lowlight';
import { createLowlight, common } from 'lowlight';
import { ARTICLE_ANIMS, ARTICLE_PRESETS, isArticleAnimLoop, normalizeArticleAnim, normalizeArticlePreset } from '../lib/article-format.js';

const lowlight = createLowlight(common);

// Code languages offered in the block's language picker. `null` means plain text.
const CODE_LANGUAGES = [
  { key: '', label: '纯文本' },
  { key: 'javascript', label: 'JavaScript' },
  { key: 'typescript', label: 'TypeScript' },
  { key: 'json', label: 'JSON' },
  { key: 'html', label: 'HTML' },
  { key: 'css', label: 'CSS' },
  { key: 'xml', label: 'XML' },
  { key: 'python', label: 'Python' },
  { key: 'java', label: 'Java' },
  { key: 'c', label: 'C' },
  { key: 'cpp', label: 'C++' },
  { key: 'csharp', label: 'C#' },
  { key: 'go', label: 'Go' },
  { key: 'rust', label: 'Rust' },
  { key: 'php', label: 'PHP' },
  { key: 'ruby', label: 'Ruby' },
  { key: 'sql', label: 'SQL' },
  { key: 'bash', label: 'Shell' },
  { key: 'markdown', label: 'Markdown' },
  { key: 'yaml', label: 'YAML' },
  { key: 'ini', label: 'INI' },
  { key: 'diff', label: 'Diff' },
];

// Imported course articles often carry `language-text` or `data-language="text"`,
// which is not a lowlight language and leaves the block unhighlighted. Normalise
// those placeholders to plain text and map common aliases to registered languages.
const CODE_LANGUAGE_ALIASES = {
  text: '', plaintext: '', plain: '', txt: '', none: '',
  js: 'javascript', ts: 'typescript', py: 'python', sh: 'bash', shell: 'bash',
  'c++': 'cpp', 'c#': 'csharp', htm: 'xml', yml: 'yaml', md: 'markdown',
};
const normalizeCodeLanguage = (value) => {
  const key = String(value ?? '').trim().toLowerCase();
  return CODE_LANGUAGE_ALIASES[key] ?? key;
};

// Fonts offered in the toolbar. Values are CSS font-family stacks.
const FONT_FAMILIES = [
  { key: '', label: '默认字体' },
  { key: 'Microsoft YaHei, 微软雅黑, sans-serif', label: '微软雅黑' },
  { key: 'SimSun, 宋体, serif', label: '宋体' },
  { key: 'SimHei, 黑体, sans-serif', label: '黑体' },
  { key: 'KaiTi, 楷体, serif', label: '楷体' },
  { key: 'Arial, Helvetica, sans-serif', label: 'Arial' },
  { key: 'Georgia, Times New Roman, serif', label: 'Georgia' },
  { key: 'Consolas, Monaco, monospace', label: '等宽字体' },
];

// Font sizes in px applied through the text-style mark.
const FONT_SIZES = [12, 14, 16, 18, 20, 24, 28, 32, 36];

// Quick text colours for the font colour picker; the last row opens a native colour input.
const TEXT_COLORS = [
  { label: '默认', value: '' },
  { label: '黑色', value: '#111827' },
  { label: '灰色', value: '#64748b' },
  { label: '红色', value: '#dc2626' },
  { label: '橙色', value: '#ea580c' },
  { label: '黄色', value: '#ca8a04' },
  { label: '绿色', value: '#16a34a' },
  { label: '青色', value: '#0891b2' },
  { label: '蓝色', value: '#2563eb' },
  { label: '紫色', value: '#7c3aed' },
  { label: '粉色', value: '#db2777' },
  { label: '棕色', value: '#92400e' },
];

function normalizeColorValue(value) {
  const raw = String(value ?? '').trim();
  const rgb = /^rgb\((\d+),\s*(\d+),\s*(\d+)\)$/i.exec(raw);
  if (rgb) {
    return `#${[rgb[1], rgb[2], rgb[3]]
      .map((part) => Number(part).toString(16).padStart(2, '0'))
      .join('')}`;
  }
  return raw.toLowerCase();
}

function sameColor(left, right) {
  return normalizeColorValue(left) === normalizeColorValue(right);
}

/** Text-style based font size mark: `setFontSize` / `unsetFontSize`. */
const FontSize = Extension.create({
  name: 'fontSize',
  addOptions() {
    return { types: ['textStyle'] };
  },
  addGlobalAttributes() {
    return [
      {
        types: this.options.types,
        attributes: {
          fontSize: {
            default: null,
            parseHTML: (element) => element.style.fontSize?.replace(/['"]+/g, '') ?? null,
            renderHTML: (attributes) => (attributes.fontSize ? { style: `font-size: ${attributes.fontSize}` } : {}),
          },
        },
      },
    ];
  },
  addCommands() {
    return {
      setFontSize:
        (size) =>
        ({ chain }) =>
          chain().setMark('textStyle', { fontSize: `${size}px` }).run(),
      unsetFontSize:
        () =>
        ({ chain }) =>
          chain().setMark('textStyle', { fontSize: null }).removeEmptyTextStyle().run(),
    };
  },
});

/**
 * Block-level CSS animation attribute. Stores a plain `data-anim` on the block
 * so the effect is script-free and travels with the course package.
 */
const BlockAnim = Extension.create({
  name: 'blockAnim',
  addOptions() {
    return { types: ['paragraph', 'heading', 'blockquote', 'image', 'codeBlock', 'table'] };
  },
  addGlobalAttributes() {
    return [
      {
        types: this.options.types,
        attributes: {
          anim: {
            default: null,
            parseHTML: (element) => normalizeArticleAnim(element.getAttribute('data-anim')) || null,
            renderHTML: (attributes) => (attributes.anim ? { 'data-anim': attributes.anim } : {}),
          },
        },
      },
    ];
  },
  addCommands() {
    return {
      setBlockAnim:
        (anim) =>
        ({ state, tr }) => {
          const value = normalizeArticleAnim(anim) || null;
          const sel = state.selection;
          let target = null;
          if (sel.node) target = { pos: sel.from, node: sel.node };
          else if (sel.$from?.parent && sel.$from.depth > 0) target = { pos: sel.$from.before(), node: sel.$from.parent };
          if (!target || !target.node || !this.options.types.includes(target.node.type.name)) return false;
          if (target.node.attrs.anim === value) return false;
          tr.setNodeMarkup(target.pos, undefined, { ...target.node.attrs, anim: value });
          return true;
        },
    };
  },
});

/** Text-style based font colour mark: `setTextColor` / `unsetTextColor`. */
const TextColor = Extension.create({
  name: 'textColor',
  addOptions() {
    return { types: ['textStyle'] };
  },
  addGlobalAttributes() {
    return [
      {
        types: this.options.types,
        attributes: {
          color: {
            default: null,
            parseHTML: (element) => element.style.color?.replace(/['"]+/g, '') ?? null,
            renderHTML: (attributes) => (attributes.color ? { style: `color: ${attributes.color}` } : {}),
          },
        },
      },
    ];
  },
  addCommands() {
    return {
      setTextColor:
        (color) =>
        ({ chain }) =>
          chain().setMark('textStyle', { color }).run(),
      unsetTextColor:
        () =>
        ({ chain }) =>
          chain().setMark('textStyle', { color: null }).removeEmptyTextStyle().run(),
    };
  },
});

// CodeBlockLowlight highlights through decorations, so the editable code stays
// managed by ProseMirror; the language is set from the toolbar picker. We also
// stamp `data-language` on the <code> so the CSS can show a language label.
const codeBlockWithLanguage = () =>
  CodeBlockLowlight.extend({
    parseHTML() {
      return [
        {
          tag: 'pre',
          preserveWhitespace: 'full',
          getAttrs: (element) => {
            const code = element.querySelector('code');
            if (!code) return false;
            const fromClass = Array.from(code.classList ?? []).find((name) => name.startsWith('language-'));
            const raw = code.getAttribute('data-language') || (fromClass ? fromClass.slice(9) : null);
            return { language: normalizeCodeLanguage(raw) || null };
          },
        },
      ];
    },
    renderHTML({ HTMLAttributes }) {
      const language = HTMLAttributes.language || 'text';
      return [
        'pre',
        mergeAttributes(this.options.HTMLAttributes, { 'data-language': language }),
        ['code', { class: 'hljs', 'data-language': language }, 0],
      ];
    },
    addNodeView() {
      return ({ node, editor, getPos }) => {
        let current = node;
        let menuOpen = false;
        const wrap = document.createElement('div');
        wrap.className = 'lw-code-wrap';
        const bar = document.createElement('div');
        bar.className = 'lw-code-langbar';
        bar.setAttribute('contenteditable', 'false');
        const tag = document.createElement('span');
        tag.className = 'lw-code-tag';
        const picker = document.createElement('div');
        picker.className = 'lw-code-picker';
        const trigger = document.createElement('button');
        trigger.type = 'button';
        trigger.className = 'lw-code-lang';
        trigger.title = '切换代码块语言';
        trigger.setAttribute('aria-haspopup', 'listbox');
        trigger.setAttribute('aria-expanded', 'false');
        const menu = document.createElement('div');
        menu.className = 'lw-code-lang-menu';
        menu.setAttribute('role', 'listbox');
        menu.hidden = true;
        const closeMenu = () => {
          menuOpen = false;
          menu.hidden = true;
          menu.classList.remove('lw-code-lang-menu-up');
          trigger.setAttribute('aria-expanded', 'false');
        };
        const setLanguage = (value) => {
          const pos = getPos();
          if (typeof pos !== 'number') return;
          const language = normalizeCodeLanguage(value) || null;
          const tr = editor.state.tr.setNodeMarkup(pos, undefined, { ...current.attrs, language });
          editor.view.dispatch(tr);
        };
        for (const item of CODE_LANGUAGES) {
          const opt = document.createElement('button');
          opt.type = 'button';
          opt.className = 'lw-code-lang-opt';
          opt.setAttribute('role', 'option');
          opt.dataset.value = item.key;
          opt.textContent = item.label;
          opt.addEventListener('mousedown', (event) => event.stopPropagation());
          opt.addEventListener('click', (event) => {
            event.stopPropagation();
            setLanguage(item.key);
            closeMenu();
          });
          menu.appendChild(opt);
        }
        const onDocDown = (event) => {
          if (menuOpen && !picker.contains(event.target)) closeMenu();
        };
        document.addEventListener('mousedown', onDocDown);
        trigger.addEventListener('mousedown', (event) => {
          event.stopPropagation();
          event.preventDefault();
        });
        trigger.addEventListener('click', (event) => {
          event.stopPropagation();
          if (menuOpen) closeMenu();
          else {
            menuOpen = true;
            menu.hidden = false;
            trigger.setAttribute('aria-expanded', 'true');
            const rect = trigger.getBoundingClientRect();
            menu.classList.toggle('lw-code-lang-menu-up', window.innerHeight - rect.bottom < 260 && rect.top > 260);
          }
        });
        picker.appendChild(trigger);
        picker.appendChild(menu);
        bar.appendChild(tag);
        bar.appendChild(picker);
        const pre = document.createElement('pre');
        const code = document.createElement('code');
        code.className = 'hljs';
        pre.appendChild(code);
        wrap.appendChild(bar);
        wrap.appendChild(pre);
        const options = Array.from(menu.querySelectorAll('.lw-code-lang-opt'));
        const sync = (next) => {
          current = next;
          const language = normalizeCodeLanguage(next.attrs.language);
          const matched = CODE_LANGUAGES.find((item) => item.key === language);
          trigger.textContent = `${matched?.label || language || '纯文本'} ▾`;
          pre.setAttribute('data-language', language || 'text');
          code.setAttribute('data-language', language || 'text');
          tag.textContent = language
            ? (matched?.label || language).toUpperCase()
            : 'TEXT';
          for (const opt of options) opt.classList.toggle('lw-code-lang-opt-on', opt.dataset.value === language);
        };
        sync(node);
        return {
          dom: wrap,
          contentDOM: code,
          stopEvent(event) { return bar.contains(event.target); },
          // ProseMirror's DOMObserver reverts DOM changes it does not know about;
          // without this, toggling menu.hidden is immediately undone and the
          // language picker never opens inside the editable article.
          ignoreMutation(event) { return bar.contains(event.target); },
          update(updated) {
            if (updated.type.name !== current.type.name) return false;
            sync(updated);
            return true;
          },
          destroy() { document.removeEventListener('mousedown', onDocDown); },
        };
      };
    },
  }).configure({ lowlight });

/** Turn plain text (newline separated) into the HTML a ProseMirror doc accepts. */
function textToHtml(text) {
  return String(text ?? '')
    .split(/\n{2,}/)
    .map((block) =>
      `<p>${block
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/\n/g, '<br>')}</p>`,
    )
    .join('');
}

/**
 * An image node whose `src` is a local file path. The browser cannot load
 * `G:\…`, so a node view resolves the path to a blob URL through the host's
 * read remote and swaps it in.
 */
function localImage(resolveUrl) {
  return Image.extend({
    addNodeView() {
      return ({ node }) => {
        const dom = document.createElement('img');
        dom.className = 'lw-inline-img';
        dom.alt = node.attrs.alt ?? '';
        let objectUrl = null;
        let current = node.attrs.src;
        const load = (path) => {
          if (!path) return;
          Promise.resolve(resolveUrl(path)).then((url) => {
            if (!url || path !== current) return;
            objectUrl = url;
            dom.src = url;
          });
        };
        load(current);
        return {
          dom,
          update(updated) {
            if (updated.type.name !== 'image') return false;
            if (updated.attrs.src !== current) {
              current = updated.attrs.src;
              if (objectUrl) {
                URL.revokeObjectURL(objectUrl);
                objectUrl = null;
              }
              load(current);
            }
            return true;
          },
          destroy() {
            if (objectUrl) URL.revokeObjectURL(objectUrl);
          },
        };
      };
    },
  });
}

const pickFile = () =>
  new Promise((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'image/*';
    input.onchange = () => resolve((input.files && input.files[0]) || null);
    input.click();
  });

const pickDocument = () =>
  new Promise((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.md,.markdown,.txt,.html,.htm,.docx,.pptx';
    input.onchange = () => resolve((input.files && input.files[0]) || null);
    input.click();
  });

const MATH_TOKEN = /\$\$([\s\S]+?)\$\$|\$([^$\n]+?)\$/g;
const MATH_VIEW_KEY = new PluginKey('lwMathView');

/**
 * Render `$...$` / `$$...$$` as KaTeX widgets inside the editor while keeping
 * the raw LaTeX as the underlying document text. getHTML() therefore stays
 * unchanged, so storage, preview and Word export need no new path. Code blocks
 * are skipped so shell/code `$` is never mistaken for a formula.
 */
function mathViewExtension(getEditHandler) {
  return Extension.create({
    name: 'mathView',
    addProseMirrorPlugins() {
      return [new Plugin({
        key: MATH_VIEW_KEY,
        props: {
          // The hidden `$...$` source span is display:none but still can receive
          // the browser caret, so Chrome may insert text into it and ProseMirror's
          // DOMObserver then maps that to the wrong document position (before the
          // formula). When the DOM caret is inside a math span/widget, apply the
          // edit at the (correct) ProseMirror selection instead.
          handleDOMEvents: {
            beforeinput(view, event) {
              const domSel = window.getSelection();
              const anchor = domSel && domSel.anchorNode;
              const el = anchor && (anchor.nodeType === 1 ? anchor : anchor.parentElement);
              if (!el || !el.closest('.lw-math-src, .lw-math-widget')) return false;
              const { inputType, data } = event;
              const { from, to } = view.state.selection;
              if (inputType === 'insertText' || inputType === 'insertCompositionText' || inputType === 'insertFromComposition') {
                if (!data) return false;
                event.preventDefault();
                view.dispatch(view.state.tr.insertText(data, from, to));
                return true;
              }
              if (inputType === 'deleteContentBackward' || inputType === 'deleteContentForward') {
                event.preventDefault();
                const pos = inputType === 'deleteContentBackward' ? Math.max(0, from - 1) : to;
                if (pos < view.state.doc.content.size) {
                  view.dispatch(view.state.tr.delete(pos, pos + 1));
                }
                return true;
              }
              return false;
            },
          },
          decorations(state) {
            const decos = [];
            state.doc.descendants((node, pos) => {
              if (!node.isText || !node.text || !node.text.includes('$')) return;
              const $pos = state.doc.resolve(pos + 1);
              for (let d = $pos.depth; d >= 0; d -= 1) {
                if ($pos.node(d).type.name === 'codeBlock') return;
              }
              const re = new RegExp(MATH_TOKEN.source, 'g');
              let match;
              while ((match = re.exec(node.text)) !== null) {
                const raw = match[0];
                const latex = (match[1] ?? match[2] ?? '').trim();
                if (!latex) continue;
                const from = pos + match.index;
                const to = from + raw.length;
                const display = Boolean(match[1]);
                const dom = document.createElement('span');
                dom.className = `lw-math-widget${display ? ' lw-math-widget-block' : ''}`;
                dom.setAttribute('data-math', raw);
                dom.contentEditable = 'false';
                dom.title = '单击公式前/后定位光标，双击编辑公式';
                try { dom.innerHTML = renderMathHtml(raw); } catch { dom.textContent = raw; }
                let currentPos = from;
                let currentView = null;
                dom.onmousedown = (event) => {
                  if (event.button !== 0) return;
                  event.preventDefault();
                  event.stopPropagation();
                  if (event.detail >= 2) {
                    getEditHandler()?.(currentPos, raw, display);
                    return;
                  }
                  // Place the caret precisely before or after the formula based on
                  // which half was clicked, so typing/Enter never lands inside the
                  // hidden `$...$` source text.
                  const rect = dom.getBoundingClientRect();
                  const before = event.clientX < rect.left + rect.width / 2;
                  const target = before ? currentPos : currentPos + raw.length;
                  if (currentView) {
                    currentView.dispatch(currentView.state.tr.setSelection(
                      TextSelection.create(currentView.state.doc, target)));
                    currentView.focus();
                  }
                };
                const key = `math:${from}:${to}:${raw}`;
                // Hide the raw `$...$` source (zero width) and show the rendered
                // KaTeX widget at the same spot. The document text is untouched, so
                // getHTML() still stores `$...$` and all existing export paths work.
                decos.push(Decoration.inline(from, to, { class: 'lw-math-src' }, { key: `${key}:src` }));
                // Anchor the widget at `to` (side 1) so DOM order is [hidden src][widget].
                decos.push(Decoration.widget(to, (view, getPos) => {
                  currentView = view;
                  currentPos = getPos() - raw.length;
                  return dom;
                }, { side: 1, key: `${key}:view` }));
              }
            });
            return DecorationSet.create(state.doc, decos);
          },
        },
      })];
    },
  });
}

/** Compact toolbar: history first, then icon buttons and drop-down groups. */
const GROUPS = [
  [
    { key: 'undo', label: '↺', title: '撤销 (Ctrl+Z，可连续撤销)' },
    { key: 'redo', label: '↻', title: '重做 (Ctrl+Y / Ctrl+Shift+Z)' },
  ],
  [
    { key: 'bold', label: 'B', title: '加粗 (Ctrl+B)', mark: 'bold', bold: true },
    { key: 'italic', label: 'I', title: '斜体 (Ctrl+I)', mark: 'italic', italic: true },
    { key: 'underline', label: 'U', title: '下划线 (Ctrl+U)', mark: 'underline', underline: true },
    { key: 'strike', label: 'S', title: '删除线', mark: 'strike' },
    { key: 'highlight', label: '✎', title: '高亮', mark: 'highlight' },
  ],
  [
    {
      menu: 'fontFamily',
      label: '字体',
      title: '字体',
      entries: FONT_FAMILIES.map((item) => ({ key: `font:${item.key}`, label: item.label, font: item.key })),
    },
    {
      menu: 'fontSize',
      label: '字号',
      title: '字号',
      entries: FONT_SIZES.map((size) => ({ key: `size:${size}`, label: `${size} px`, size })),
    },
    {
      menu: 'textColor',
      label: 'A',
      title: '字体颜色',
      colorTool: true,
      entries: [],
    },
  ],
  [
    {
      menu: 'heading',
      label: 'H',
      title: '标题级别',
      entries: [
        { key: 'h1', label: '标题 1' },
        { key: 'h2', label: '标题 2' },
        { key: 'h3', label: '标题 3' },
        { key: 'paragraph', label: '正文' },
      ],
    },
    {
      menu: 'lists',
      label: '列表',
      title: '列表',
      entries: [
        { key: 'bulletList', label: '无序列表', mark: 'bulletList' },
        { key: 'orderedList', label: '有序列表', mark: 'orderedList' },
        { key: 'taskList', label: '待办清单', mark: 'taskList' },
      ],
    },
    { key: 'blockquote', label: '❝', title: '引用', mark: 'blockquote' },
    { key: 'codeBlock', label: '</>', title: '代码块', mark: 'codeBlock' },
    { key: 'horizontalRule', label: '—', title: '分隔线' },
  ],
  [
    {
      menu: 'insert',
      label: '插入',
      title: '插入',
      entries: [
        { key: 'link', label: '链接' },
        { key: 'formula', label: '公式（物理 / 数学 LaTeX）' },
        { key: 'image', label: '图片（上传）' },
        { key: 'table', label: '表格' },
        { key: 'import', label: '导入 md / docx / pptx' },
      ],
    },
    {
      menu: 'media',
      label: '素材',
      title: '本节素材',
      entries: [
        { key: 'media', label: '上传素材' },
        { key: 'mediapath', label: '用路径引用' },
      ],
    },
    {
      menu: 'anim',
      label: '✦',
      title: '给当前段落 / 标题 / 图片加动画',
      entries: [
        { key: 'anim:', label: '无动画' },
        { heading: '进入（播放一次）' },
        ...ARTICLE_ANIMS.filter((item) => item.group === 'enter').map((item) => ({
          key: `anim:${item.id}`, label: item.label, title: item.description,
        })),
        { heading: '强调（循环）' },
        ...ARTICLE_ANIMS.filter((item) => item.group === 'emphasis').map((item) => ({
          key: `anim:${item.id}`, label: item.label, title: item.description,
        })),
      ],
    },
    { key: 'export', label: '导出', title: '导出本章 / 整本教材' },
  ],
  [
    { key: 'alignLeft', label: '⬅', title: '左对齐', mark: { textAlign: 'left' } },
    { key: 'alignCenter', label: '↔', title: '居中', mark: { textAlign: 'center' } },
    { key: 'alignRight', label: '➡', title: '右对齐', mark: { textAlign: 'right' } },
  ],
  [{ key: 'clear', label: '⌫', title: '清除格式' }],
];

/**
 * Build the rich-text component against the React the plugin loader handed in.
 * TipTap is bundled; React is not.
 */
export function createRichText(React) {
  const { useCallback, useEffect, useMemo, useRef, useState } = React;
  const h = React.createElement;

  function RichText({ nodeId, html, plain, articlePreset, onSave, onUploadFile, resolveUrl, onImport, onUploadMedia, onAddMediaPath, onExport, onFormula, compactToolbar = false }) {
    const hostRef = useRef(null);
    const editorRef = useRef(null);
    const timer = useRef(null);
    const selectionFrame = useRef(0);
    const saveRef = useRef(onSave);
    const uploadRef = useRef(onUploadFile);
    const importRef = useRef(onImport);
    const mediaRef = useRef(onUploadMedia);
    const mediaPathRef = useRef(onAddMediaPath);
    const exportRef = useRef(onExport);
    const formulaRef = useRef(onFormula);
    const editMathRef = useRef(null);
    const [state, setState] = useState('idle');
    const [openMenu, setOpenMenu] = useState(null);
    const [expanded, setExpanded] = useState(false);
    const [menuPos, setMenuPos] = useState(null);
    const [linkDraft, setLinkDraft] = useState(null);
    const [presetId, setPresetId] = useState(() => normalizeArticlePreset(articlePreset));
    const presetRef = useRef(normalizeArticlePreset(articlePreset));
    const saveQueue = useRef(Promise.resolve());
    const mountedRef = useRef(true);
    const [, setTick] = useState(0);

    saveRef.current = onSave;
    uploadRef.current = onUploadFile;
    importRef.current = onImport;
    mediaRef.current = onUploadMedia;
    mediaPathRef.current = onAddMediaPath;
    exportRef.current = onExport;
    formulaRef.current = onFormula;

    presetRef.current = presetId;

    const flush = useCallback(() => {
      const editor = editorRef.current;
      if (!editor) return Promise.resolve();
      if (timer.current) {
        clearTimeout(timer.current);
        timer.current = null;
      }
      const queued = saveQueue.current.then(async () => {
        if (mountedRef.current) setState('saving');
        try {
          const saved = await saveRef.current?.(editor.getHTML(), presetRef.current);
          if (mountedRef.current) setState(saved === null || saved === false ? 'unsaved' : 'saved');
          return saved;
        } catch {
          if (mountedRef.current) setState('unsaved');
          return null;
        }
      });
      saveQueue.current = queued;
      return queued;
    }, []);

    useEffect(() => {
      const host = hostRef.current;
      if (!host) return undefined;
      const initial = html && html.trim().length > 0 ? html : textToHtml(plain);
      const editor = new Editor({
        element: host,
        extensions: [
          StarterKit.configure({ codeBlock: false, undoRedo: { depth: 200, newGroupDelay: 500 } }),
          Underline,
          Link.configure({ openOnClick: false, autolink: true }),
          localImage(resolveUrl ?? (() => null)),
          Table.configure({ resizable: false }),
          TableRow,
          TableCell,
          TableHeader,
          Highlight,
          TextAlign.configure({ types: ['heading', 'paragraph'] }),
          TaskList,
          TaskItem.configure({ nested: true }),
          HorizontalRule,
          Placeholder.configure({ placeholder: '在这里写这一节的正文：知识点、示例、练习…' }),
          TextStyle,
          FontFamily,
          FontSize,
          TextColor,
          BlockAnim,
          codeBlockWithLanguage(),
          mathViewExtension(() => editMathRef.current),
        ],
        content: initial && initial.trim().length > 0 ? initial : '<p></p>',
        editorProps: { attributes: { class: 'lw-rich-body' } },
        onUpdate: () => {
          setState('unsaved');
          if (timer.current) clearTimeout(timer.current);
          timer.current = setTimeout(flush, 800);
        },
        onSelectionUpdate: () => {
          if (selectionFrame.current) return;
          selectionFrame.current = requestAnimationFrame(() => {
            selectionFrame.current = 0;
            setTick((value) => value + 1);
          });
        },
      });
      editorRef.current = editor;
      if (presetRef.current) editor.view.dom.setAttribute('data-article-preset', presetRef.current);
      // Capture undo/redo before ProseMirror or the desktop host menu can
      // intercept them, so both toolbar buttons and keyboard shortcuts share
      // the same multi-step history.
      const onHistoryKey = (event) => {
        if (event.isComposing || event.altKey) return;
        if (!event.ctrlKey && !event.metaKey) return;
        const key = String(event.key || '').toLowerCase();
        if (key === 'z') {
          event.preventDefault();
          event.stopPropagation();
          if (event.shiftKey) editor.commands.redo();
          else editor.commands.undo();
        } else if (key === 'y') {
          event.preventDefault();
          event.stopPropagation();
          editor.commands.redo();
        }
      };
      host.addEventListener('keydown', onHistoryKey, true);
      setState('idle');
      return () => {
        host.removeEventListener('keydown', onHistoryKey, true);
        if (selectionFrame.current) {
          cancelAnimationFrame(selectionFrame.current);
          selectionFrame.current = 0;
        }
        if (timer.current) {
          clearTimeout(timer.current);
          timer.current = null;
          // Switching nodes before the debounce fires must not lose the edit.
          void saveRef.current?.(editor.getHTML(), presetRef.current);
        }
        editor.destroy();
        editorRef.current = null;
      };
      // Rebuild only when the node changes: rebuilding on every save would
      // reset the caret while typing.
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [nodeId]);

    useEffect(
      () => () => {
        mountedRef.current = false;
      },
      [],
    );

    useEffect(() => {
      const normalized = normalizeArticlePreset(articlePreset);
      presetRef.current = normalized;
      setPresetId((current) => (current === normalized ? current : normalized));
    }, [articlePreset]);

    useEffect(() => {
      const editor = editorRef.current;
      if (!editor) return;
      if (presetId) editor.view.dom.setAttribute('data-article-preset', presetId);
      else editor.view.dom.removeAttribute('data-article-preset');
    }, [presetId]);

    useEffect(() => {
      if (!expanded) return undefined;
      const onKey = (event) => {
        if (event.key === 'Escape') setExpanded(false);
      };
      document.addEventListener('keydown', onKey);
      // Put the caret where the writing starts, not wherever it happened to be.
      const focusTimer = setTimeout(() => {
        const editor = editorRef.current;
        if (editor) editor.chain().focus('start').run();
      }, 60);
      return () => {
        clearTimeout(focusTimer);
        document.removeEventListener('keydown', onKey);
      };
    }, [expanded]);

    useEffect(() => {
      if (!openMenu) return undefined;
      // Clicks inside the toolbar must not dismiss the menu: mousedown on an
      // item would unmount it before its click handler could run.
      const close = (event) => {
        const target = event.target;
        if (target && typeof target.closest === 'function' && target.closest('.lw-rich-toolbar, .lw-menu-float, .lw-link-pop')) return;
        setOpenMenu(null);
      };
      document.addEventListener('mousedown', close);
      return () => document.removeEventListener('mousedown', close);
    }, [openMenu]);

    const touch = () => {
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(flush, 800);
    };

    // Clicking a rendered formula reopens MathDialog seeded with its raw LaTeX,
    // then replaces just that token in the document (keeping everything else).
    editMathRef.current = (pos, raw, display) => {
      const editor = editorRef.current;
      if (!editor || !formulaRef.current) return;
      const initial = raw.replace(/^\$+|\$+$/g, '');
      formulaRef.current((latex) => {
        const ed = editorRef.current;
        if (!ed || !latex) return;
        const size = ed.state.doc.content.size;
        const from = Math.max(0, Math.min(pos, size));
        const to = Math.min(from + raw.length, size);
        if (ed.state.doc.textBetween(from, to) !== raw) return;
        ed.chain().focus().insertContentAt({ from, to }, { type: 'text', text: latex }).run();
        touch();
      }, { initial, display });
    };

    const insertImage = async () => {
      const editor = editorRef.current;
      if (!editor || !uploadRef.current) return;
      const file = await pickFile();
      if (!file) return;
      const stored = await uploadRef.current(file);
      if (!stored) return;
      editor.chain().focus().setImage({ src: stored, alt: file.name }).run();
      touch();
    };

    const importDocument = async () => {
      const editor = editorRef.current;
      if (!editor || !importRef.current) return;
      const file = await pickDocument();
      if (!file) return;
      const content = await importRef.current(file);
      if (!content) return;
      editor.chain().focus().insertContent(content).run();
      touch();
    };

    const addLink = () => {
      const editor = editorRef.current;
      if (!editor) return;
      // window.prompt does not exist in the desktop shell, so ask in-panel.
      setLinkDraft({ value: editor.getAttributes('link').href ?? '' });
    };

    const applyLink = () => {
      const editor = editorRef.current;
      if (!editor || !linkDraft) return;
      const url = String(linkDraft.value ?? '').trim();
      if (url === '') editor.chain().focus().unsetLink().run();
      else editor.chain().focus().extendMarkRange('link').setLink({ href: url }).run();
      setLinkDraft(null);
      touch();
    };

    const run = (key) => {
      const editor = editorRef.current;
      if (!editor) return;
      // Menu entries encode their value in the key: font:, size:.
      if (key.startsWith('font:')) {
        const family = key.slice(5);
        if (family) editor.chain().focus().setFontFamily(family).run();
        else editor.chain().focus().unsetFontFamily().run();
        touch();
        return;
      }
      if (key.startsWith('size:')) {
        const size = Number(key.slice(5));
        if (size) editor.chain().focus().setFontSize(size).run();
        else editor.chain().focus().unsetFontSize().run();
        touch();
        return;
      }
      if (key.startsWith('color:')) {
        const color = key.slice(6);
        if (color) editor.chain().focus().setTextColor(color).run();
        else editor.chain().focus().unsetTextColor().run();
        touch();
        return;
      }
      if (key.startsWith('anim:')) {
        const anim = normalizeArticleAnim(key.slice(5));
        editor.chain().focus().setBlockAnim(anim).run();
        // Replay on the current block so the teacher sees it immediately —
        // including when re-picking the same effect to preview it again.
        const dom = editor.view.domAtPos(editor.state.selection.from)?.node;
        const el = (dom?.nodeType === 1 ? dom : dom?.parentElement)?.closest?.('[data-anim]');
        if (el) {
          el.removeAttribute('data-anim-preview');
          el.style.animation = 'none';
          void el.offsetWidth;
          el.style.animation = '';
          if (anim && isArticleAnimLoop(anim)) {
            el.setAttribute('data-anim-preview', anim);
            setTimeout(() => el.removeAttribute('data-anim-preview'), 5500);
          }
        }
        touch();
        return;
      }
      if (key === 'undo') {
        if (editor.can().undo()) editor.commands.undo();
        touch();
        return;
      }
      if (key === 'redo') {
        if (editor.can().redo()) editor.commands.redo();
        touch();
        return;
      }
      const chain = editor.chain().focus();
      if (key === 'bold') chain.toggleBold().run();
      else if (key === 'italic') chain.toggleItalic().run();
      else if (key === 'underline') chain.toggleUnderline().run();
      else if (key === 'strike') chain.toggleStrike().run();
      else if (key === 'highlight') chain.toggleHighlight().run();
      else if (key === 'h1') chain.toggleHeading({ level: 1 }).run();
      else if (key === 'h2') chain.toggleHeading({ level: 2 }).run();
      else if (key === 'h3') chain.toggleHeading({ level: 3 }).run();
      else if (key === 'paragraph') chain.setParagraph().run();
      else if (key === 'bulletList') chain.toggleBulletList().run();
      else if (key === 'orderedList') chain.toggleOrderedList().run();
      else if (key === 'taskList') chain.toggleTaskList().run();
      else if (key === 'blockquote') chain.toggleBlockquote().run();
      else if (key === 'codeBlock') chain.toggleCodeBlock().run();
      else if (key === 'horizontalRule') chain.setHorizontalRule().run();
      else if (key === 'table') chain.insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run();
      else if (key === 'alignLeft') chain.setTextAlign('left').run();
      else if (key === 'alignCenter') chain.setTextAlign('center').run();
      else if (key === 'alignRight') chain.setTextAlign('right').run();
      else if (key === 'clear') chain.unsetAllMarks().clearNodes().run();
      else if (key === 'link') return addLink();
      else if (key === 'formula') return formulaRef.current?.((latex) => {
        if (!latex) return;
        const ed = editorRef.current;
        if (!ed) return;
        ed.chain().focus().insertContent({ type: 'text', text: latex }).run();
        touch();
      });
      else if (key === 'image') return insertImage();
      else if (key === 'import') return importDocument();
      else if (key === 'media') return mediaRef.current?.();
      else if (key === 'mediapath') return mediaPathRef.current?.();
      else if (key === 'export') return exportRef.current?.();
      touch();
    };

    const activeOf = (tool) => {
      const editor = editorRef.current;
      if (!editor) return false;
      if (typeof tool.mark === 'string') return editor.isActive(tool.mark);
      if (tool.mark && typeof tool.mark === 'object') return editor.isActive(tool.mark);
      if (tool.key === 'h1') return editor.isActive('heading', { level: 1 });
      if (tool.key === 'h2') return editor.isActive('heading', { level: 2 });
      if (tool.key === 'h3') return editor.isActive('heading', { level: 3 });
      if (tool.key === 'paragraph') return editor.isActive('paragraph');
      if (typeof tool.key === 'string' && tool.key.startsWith('font:')) {
        const family = tool.key.slice(5);
        return family ? editor.isActive('textStyle', { fontFamily: family }) : !editor.getAttributes('textStyle').fontFamily;
      }
      if (typeof tool.key === 'string' && tool.key.startsWith('size:')) {
        const size = Number(tool.key.slice(5));
        return Boolean(size) && editor.isActive('textStyle', { fontSize: `${size}px` });
      }
      if (typeof tool.key === 'string' && tool.key.startsWith('anim:')) {
        const anim = tool.key.slice(5);
        const current = editor.getAttributes(
          ['paragraph', 'heading', 'blockquote', 'image', 'codeBlock', 'table'].find((type) => editor.isActive(type)) || 'paragraph',
        ).anim || null;
        return current === (anim || null);
      }
      return false;
    };

    const applyTextColor = (color) => {
      const editor = editorRef.current;
      if (!editor) return;
      if (color) editor.chain().focus().setTextColor(color).run();
      else editor.chain().focus().unsetTextColor().run();
      touch();
      setOpenMenu(null);
    };

    const chooseArticlePreset = (nextId) => {
      const value = normalizeArticlePreset(nextId);
      setPresetId(value);
      presetRef.current = value;
      setOpenMenu(null);
      const editor = editorRef.current;
      if (editor) {
        if (value) editor.view.dom.setAttribute('data-article-preset', value);
        else editor.view.dom.removeAttribute('data-article-preset');
        editor.commands.focus();
      }
      flush();
    };

    const activeTextColor = editorRef.current ? editorRef.current.getAttributes('textStyle').color || '' : '';
    const canUndo = editorRef.current ? editorRef.current.can().undo() : false;
    const canRedo = editorRef.current ? editorRef.current.can().redo() : false;
    const label = state === 'saving' ? '保存中…' : state === 'saved' ? '已保存' : state === 'unsaved' ? '未保存' : '';

    const buttonStyle = (tool) => ({
      fontWeight: tool.bold ? 700 : undefined,
      fontStyle: tool.italic ? 'italic' : undefined,
      textDecoration: tool.underline ? 'underline' : undefined,
    });

    const toolbarGroups = useMemo(
      () => compactToolbar
        ? GROUPS.map((group) => group.filter((tool) => tool.menu !== 'anim' && tool.key !== 'export')).filter((group) => group.length > 0)
        : GROUPS,
      [compactToolbar],
    );

    let activeFlags = '';
    for (const group of toolbarGroups) {
      for (const tool of group) {
        if (tool.menu) {
          if (tool.colorTool) activeFlags += activeTextColor;
        } else {
          activeFlags += activeOf(tool) ? '1' : '0';
        }
      }
      activeFlags += '/';
    }
    const toolbarKey = [activeFlags, canUndo ? 'u' : '', canRedo ? 'r' : '', openMenu ?? '', expanded ? 'e' : '', presetId, label, compactToolbar ? 'c' : ''].join('\u0001');
    const toolbarNode = useMemo(
      () => h(
        'div',
        { className: 'lw-rich-toolbar' },
        h(
          'div',
          { className: 'lw-rich-tools' },
          toolbarGroups.map((group, groupIndex) =>
            h(
              'span',
              { key: `g${groupIndex}`, className: 'lw-tool-group' },
              group.map((tool) =>
                tool.menu
                  ? h(
                      'span',
                      { key: tool.menu, className: 'lw-menu-anchor' },
                      h(
                        'button',
                        {
                          className: `lw-tool ${openMenu === tool.menu || (tool.colorTool && activeTextColor) ? 'lw-tool-on' : ''}`,
                          title: tool.title,
                          onMouseDown: (event) => event.preventDefault(),
                          onClick: (event) => {
                            if (openMenu === tool.menu) {
                              setOpenMenu(null);
                              return;
                            }
                            const rect = event.currentTarget.getBoundingClientRect();
                            const width = tool.menu === 'textColor' ? 228 : 176;
                            const left = Math.max(8, Math.min(rect.left, (window.innerWidth || 900) - width - 8));
                            setMenuPos({ left, top: rect.bottom + 4 });
                            setOpenMenu(tool.menu);
                          },
                        },
                        tool.colorTool
                          ? h(
                              'span',
                              {
                                className: 'lw-color-glyph',
                                style: { color: activeTextColor || 'currentColor' },
                              },
                              tool.label,
                            )
                          : tool.label,
                        h('span', { className: 'lw-caret' }, '▾'),
                      ),

                    )
                  : h(
                      'button',
                      {
                        key: tool.key,
                        className: `lw-tool ${activeOf(tool) ? 'lw-tool-on' : ''}`,
                        title: tool.title,
                        style: buttonStyle(tool),
                        disabled:
                          (tool.key === 'undo' && !canUndo) || (tool.key === 'redo' && !canRedo),
                        onMouseDown: (event) => event.preventDefault(),
                        onClick: () => run(tool.key),
                      },
                      tool.label,
                    ),
              ),
              groupIndex < toolbarGroups.length - 1 ? h('span', { className: 'lw-tool-sep' }) : null,
            ),
          ),
          h(
            'button',
            {
              className: `lw-tool lw-tool-icon ${expanded ? 'lw-tool-on' : ''}`,
              title: expanded ? '还原（Esc）' : '放大编辑',
              'aria-label': expanded ? '还原' : '放大编辑',
              onMouseDown: (event) => event.preventDefault(),
              onClick: () => setExpanded((current) => !current),
            },
            expanded ? '⤡' : '⤢',
          ),
        ),
        h(
          'div',
          { className: 'lw-rich-tail' },
          h(
            'label',
            { className: 'lw-article-picker', title: '选择文章排版模板，统一套用模板的字体、字号、颜色和序号样式' },
            h('span', { className: 'lw-article-picker-label' }, '排版模板'),
            h(
              'select',
              {
                className: 'lw-article-select',
                'aria-label': '文章排版模板',
                value: presetId,
                onChange: (event) => chooseArticlePreset(event.target.value),
                onMouseDown: (event) => event.stopPropagation(),
              },
              h('option', { value: '' }, '默认外观'),
              ARTICLE_PRESETS.map((preset) => h('option', { key: preset.id, value: preset.id }, preset.label)),
            ),
          ),
          h('span', { className: 'lw-count' }, label),
        ),
      ),
      [toolbarKey],
    );
    return h(
      'div',
      { className: `lw-rich ${expanded ? 'lw-rich-max' : ''}` },
      toolbarNode,
      openMenu && menuPos
        ? h(
            'div',
            {
              className: 'lw-menu-float',
              style: { left: `${menuPos.left}px`, top: `${menuPos.top}px` },
              onMouseDown: (event) => event.stopPropagation(),
            },
            openMenu === 'textColor'
              ? h(
                  'div',
                  { className: 'lw-color-menu' },
                  h('div', { className: 'lw-color-title' }, '字体颜色'),
                  h(
                    'div',
                    { className: 'lw-color-grid' },
                    TEXT_COLORS.map((item) =>
                      h(
                        'button',
                        {
                          key: item.value || 'default',
                          className: `lw-color-swatch ${sameColor(activeTextColor, item.value) ? 'lw-color-swatch-on' : ''} ${item.value === '' ? 'lw-color-swatch-default' : ''}`,
                          title: item.label,
                          'aria-label': item.label,
                          style: item.value ? { background: item.value } : undefined,
                          onMouseDown: (event) => event.preventDefault(),
                          onClick: () => applyTextColor(item.value),
                        },
                        item.value === '' ? '∅' : '',
                      ),
                    ),
                  ),
                  h(
                    'div',
                    { className: 'lw-color-custom' },
                    h('span', { className: 'lw-color-title' }, '自定义颜色'),
                    h('input', {
                      type: 'color',
                      className: 'lw-color-input',
                      title: '选择自定义字体颜色',
                      value: /^#[0-9a-f]{6}$/i.test(normalizeColorValue(activeTextColor))
                        ? normalizeColorValue(activeTextColor)
                        : '#2563eb',
                      onMouseDown: (event) => event.stopPropagation(),
                      onChange: (event) => applyTextColor(event.target.value),
                    }),
                  ),
                )
              : (toolbarGroups.flat().find((entry) => entry.menu === openMenu)?.entries ?? []).map((entry, index) =>
                  entry.heading
                    ? h('div', { key: `h${index}`, className: 'lw-menu-heading' }, entry.heading)
                    : h(
                        'button',
                        {
                          key: entry.key,
                          className: `lw-menu-item ${activeOf(entry) ? 'lw-tool-on' : ''}`,
                          title: entry.title,
                          onMouseDown: (event) => event.preventDefault(),
                          onClick: () => {
                            setOpenMenu(null);
                            run(entry.key);
                          },
                        },
                        entry.label,
                      ),
                ),
          )
        : null,
      linkDraft
        ? h(
            'div',
            { className: 'lw-link-pop', onMouseDown: (event) => event.stopPropagation() },
            h('div', { className: 'lw-link-title' }, '链接地址'),
            h('input', {
              className: 'lw-input',
              autoFocus: true,
              placeholder: 'https://…',
              value: linkDraft.value,
              onChange: (event) => setLinkDraft({ value: event.target.value }),
              onKeyDown: (event) => {
                if (event.key === 'Enter') {
                  event.preventDefault();
                  applyLink();
                }
                if (event.key === 'Escape') setLinkDraft(null);
              },
            }),
            h(
              'div',
              { className: 'lw-link-actions' },
              h('button', { className: 'lw-btn lw-btn-ghost', onClick: () => setLinkDraft(null) }, '取消'),
              h('button', { className: 'lw-btn', onClick: () => applyLink() }, '确定'),
            ),
          )
        : null,
      h('div', { ref: hostRef, className: 'lw-rich-host' }),
    );
  }

  return RichText;
}
