import { Editor } from '@tiptap/core';
import StarterKit from '@tiptap/starter-kit';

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

const TOOLS = [
  { key: 'bold', label: 'B', title: '加粗', mark: 'bold' },
  { key: 'italic', label: 'I', title: '斜体', mark: 'italic' },
  { key: 'strike', label: 'S', title: '删除线', mark: 'strike' },
  { sep: true },
  { key: 'h2', label: 'H2', title: '标题 2' },
  { key: 'h3', label: 'H3', title: '标题 3' },
  { key: 'paragraph', label: '正文', title: '正文' },
  { sep: true },
  { key: 'bulletList', label: '• 列表', title: '无序列表', mark: 'bulletList' },
  { key: 'orderedList', label: '1. 列表', title: '有序列表', mark: 'orderedList' },
  { key: 'blockquote', label: '引用', title: '引用', mark: 'blockquote' },
  { key: 'codeBlock', label: '代码', title: '代码块', mark: 'codeBlock' },
  { sep: true },
  { key: 'undo', label: '撤销', title: '撤销' },
  { key: 'redo', label: '重做', title: '重做' },
];

/**
 * Build the rich-text component against the React the plugin loader handed in.
 * TipTap is bundled; React is not.
 */
export function createRichText(React) {
  const { useCallback, useEffect, useRef, useState } = React;
  const h = React.createElement;

  function RichText({ nodeId, html, plain, onSave }) {
    const hostRef = useRef(null);
    const editorRef = useRef(null);
    const timer = useRef(null);
    const saveRef = useRef(onSave);
    const [state, setState] = useState('idle');
    const [tick, setTick] = useState(0);

    saveRef.current = onSave;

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
        extensions: [StarterKit],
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

    const run = (key) => {
      const editor = editorRef.current;
      if (!editor) return;
      const chain = editor.chain().focus();
      if (key === 'h2') chain.toggleHeading({ level: 2 }).run();
      else if (key === 'h3') chain.toggleHeading({ level: 3 }).run();
      else if (key === 'paragraph') chain.setParagraph().run();
      else if (key === 'bold') chain.toggleBold().run();
      else if (key === 'italic') chain.toggleItalic().run();
      else if (key === 'strike') chain.toggleStrike().run();
      else if (key === 'bulletList') chain.toggleBulletList().run();
      else if (key === 'orderedList') chain.toggleOrderedList().run();
      else if (key === 'blockquote') chain.toggleBlockquote().run();
      else if (key === 'codeBlock') chain.toggleCodeBlock().run();
      else if (key === 'undo') chain.undo().run();
      else if (key === 'redo') chain.redo().run();
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(flush, 800);
    };

    const label = state === 'saving' ? '保存中…' : state === 'saved' ? '已保存' : state === 'unsaved' ? '未保存' : '';
    const editor = editorRef.current;

    return h(
      'div',
      { className: 'lw-rich' },
      h(
        'div',
        { className: 'lw-rich-toolbar' },
        TOOLS.map((tool, index) =>
          tool.sep
            ? h('span', { key: `sep-${index}`, className: 'lw-tool-sep' })
            : h(
                'button',
                {
                  key: tool.key,
                  className: `lw-tool ${editor && tool.mark && editor.isActive(tool.mark) ? 'lw-tool-on' : ''}`,
                  title: tool.title,
                  onMouseDown: (event) => event.preventDefault(),
                  onClick: () => run(tool.key),
                },
                tool.label,
              ),
        ),
        h('span', { className: 'lw-grow' }),
        h('span', { className: 'lw-count' }, label),
      ),
      h('div', { ref: hostRef, className: 'lw-rich-host' }),
    );
  }

  return RichText;
}
