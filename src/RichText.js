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
import { TextStyle } from '@tiptap/extension-text-style';
import { FontFamily } from '@tiptap/extension-font-family';
import { CodeBlockLowlight } from '@tiptap/extension-code-block-lowlight';
import { createLowlight, common } from 'lowlight';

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
            const language = code.getAttribute('data-language') || (fromClass ? fromClass.slice(9) : null);
            return { language };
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
        const wrap = document.createElement('div');
        wrap.className = 'lw-code-wrap';
        const bar = document.createElement('div');
        bar.className = 'lw-code-langbar';
        bar.setAttribute('contenteditable', 'false');
        const select = document.createElement('select');
        select.className = 'lw-code-lang';
        select.title = '切换代码块语言';
        for (const item of CODE_LANGUAGES) {
          const option = document.createElement('option');
          option.value = item.key;
          option.textContent = item.label;
          select.appendChild(option);
        }
        select.addEventListener('mousedown', (event) => event.stopPropagation());
        select.addEventListener('change', () => {
          const pos = getPos();
          if (typeof pos !== 'number') return;
          const tr = editor.state.tr.setNodeMarkup(pos, undefined, { ...current.attrs, language: select.value || null });
          editor.view.dispatch(tr);
        });
        bar.appendChild(select);
        const pre = document.createElement('pre');
        const code = document.createElement('code');
        code.className = 'hljs';
        pre.appendChild(code);
        wrap.appendChild(bar);
        wrap.appendChild(pre);
        const sync = (next) => {
          current = next;
          const language = next.attrs.language || '';
          select.value = language;
          pre.setAttribute('data-language', language || 'text');
          code.setAttribute('data-language', language || 'text');
        };
        sync(node);
        return {
          dom: wrap,
          contentDOM: code,
          update(updated) {
            if (updated.type.name !== current.type.name) return false;
            sync(updated);
            return true;
          },
        };
      };
    },
  }).configure({ lowlight });

/** Turn plain text (newline separated) into the HTML a ProseMirror doc accepts. */
export function textToHtml(text) {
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

/** Compact toolbar: direct icon buttons plus four drop-down groups. */
const GROUPS = [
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
    { key: 'export', label: '导出', title: '导出本章 / 整本教材' },
  ],
  [
    { key: 'alignLeft', label: '⬅', title: '左对齐', mark: { textAlign: 'left' } },
    { key: 'alignCenter', label: '↔', title: '居中', mark: { textAlign: 'center' } },
    { key: 'alignRight', label: '➡', title: '右对齐', mark: { textAlign: 'right' } },
  ],
  [
    { key: 'undo', label: '↺', title: '撤销' },
    { key: 'redo', label: '↻', title: '重做' },
    { key: 'clear', label: '⌫', title: '清除格式' },
  ],
];

/**
 * Build the rich-text component against the React the plugin loader handed in.
 * TipTap is bundled; React is not.
 */
export function createRichText(React) {
  const { useCallback, useEffect, useRef, useState } = React;
  const h = React.createElement;

  function RichText({ nodeId, html, plain, onSave, onUploadFile, resolveUrl, onImport, onUploadMedia, onAddMediaPath, onExport }) {
    const hostRef = useRef(null);
    const editorRef = useRef(null);
    const timer = useRef(null);
    const saveRef = useRef(onSave);
    const uploadRef = useRef(onUploadFile);
    const importRef = useRef(onImport);
    const mediaRef = useRef(onUploadMedia);
    const mediaPathRef = useRef(onAddMediaPath);
    const exportRef = useRef(onExport);
    const [state, setState] = useState('idle');
    const [openMenu, setOpenMenu] = useState(null);
    const [expanded, setExpanded] = useState(false);
    const [menuPos, setMenuPos] = useState(null);
    const [linkDraft, setLinkDraft] = useState(null);
    const [, setTick] = useState(0);

    saveRef.current = onSave;
    uploadRef.current = onUploadFile;
    importRef.current = onImport;
    mediaRef.current = onUploadMedia;
    mediaPathRef.current = onAddMediaPath;
    exportRef.current = onExport;

    const flush = useCallback(() => {
      const editor = editorRef.current;
      if (!editor) return;
      setState('saving');
      saveRef.current(editor.getHTML());
      setState('saved');
    }, []);

    useEffect(() => {
      const host = hostRef.current;
      if (!host) return undefined;
      const initial = html && html.trim().length > 0 ? html : textToHtml(plain);
      const editor = new Editor({
        element: host,
        extensions: [
          StarterKit.configure({ codeBlock: false }),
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
          codeBlockWithLanguage(),
        ],
        content: initial && initial.trim().length > 0 ? initial : '<p></p>',
        editorProps: { attributes: { class: 'lw-rich-body' } },
        onUpdate: () => {
          setState('unsaved');
          if (timer.current) clearTimeout(timer.current);
          timer.current = setTimeout(flush, 800);
        },
        onSelectionUpdate: () => setTick((value) => value + 1),
      });
      editorRef.current = editor;
      setState('idle');
      return () => {
        if (timer.current) clearTimeout(timer.current);
        editor.destroy();
        editorRef.current = null;
      };
      // Rebuild only when the node changes: rebuilding on every save would
      // reset the caret while typing.
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [nodeId]);

    useEffect(
      () => () => {
        if (timer.current) clearTimeout(timer.current);
      },
      [],
    );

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
      else if (key === 'undo') chain.undo().run();
      else if (key === 'redo') chain.redo().run();
      else if (key === 'clear') chain.unsetAllMarks().clearNodes().run();
      else if (key === 'link') return addLink();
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
      return false;
    };

    const label = state === 'saving' ? '保存中…' : state === 'saved' ? '已保存' : state === 'unsaved' ? '未保存' : '';

    const buttonStyle = (tool) => ({
      fontWeight: tool.bold ? 700 : undefined,
      fontStyle: tool.italic ? 'italic' : undefined,
      textDecoration: tool.underline ? 'underline' : undefined,
    });

    return h(
      'div',
      { className: `lw-rich ${expanded ? 'lw-rich-max' : ''}` },
      h(
        'div',
        { className: 'lw-rich-toolbar' },
        h(
          'div',
          { className: 'lw-rich-tools' },
          GROUPS.map((group, groupIndex) =>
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
                          className: `lw-tool ${openMenu === tool.menu ? 'lw-tool-on' : ''}`,
                          title: tool.title,
                          onMouseDown: (event) => event.preventDefault(),
                          onClick: (event) => {
                            if (openMenu === tool.menu) {
                              setOpenMenu(null);
                              return;
                            }
                            const rect = event.currentTarget.getBoundingClientRect();
                            const width = 176;
                            const left = Math.max(8, Math.min(rect.left, (window.innerWidth || 900) - width - 8));
                            setMenuPos({ left, top: rect.bottom + 4 });
                            setOpenMenu(tool.menu);
                          },
                        },
                        tool.label,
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
                        onMouseDown: (event) => event.preventDefault(),
                        onClick: () => run(tool.key),
                      },
                      tool.label,
                    ),
              ),
              groupIndex < GROUPS.length - 1 ? h('span', { className: 'lw-tool-sep' }) : null,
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
        h('div', { className: 'lw-rich-tail' }, h('span', { className: 'lw-count' }, label)),
      ),
      openMenu && menuPos
        ? h(
            'div',
            {
              className: 'lw-menu-float',
              style: { left: `${menuPos.left}px`, top: `${menuPos.top}px` },
              onMouseDown: (event) => event.stopPropagation(),
            },
            (GROUPS.flat().find((entry) => entry.menu === openMenu)?.entries ?? []).map((entry) =>
              h(
                'button',
                {
                  key: entry.key,
                  className: `lw-menu-item ${activeOf(entry) ? 'lw-tool-on' : ''}`,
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
