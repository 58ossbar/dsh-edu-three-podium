    /** Inline export bar: no overlay, so host stacking cannot hide it. */
    function ExportBar({ target, onCancel, onExport }) {
      const [mode, setMode] = useState('student');
      const [format, setFormat] = useState('docx');
      const [dir, setDir] = useState('');
      const assignment = target.assignment;
      const record = target.record;

      return h(
        'div',
        { className: 'lw-export-bar' },
        h(
          'div',
          { className: 'lw-export-head' },
          h('div', { className: 'lw-export-title' }, `导出「${assignment.title || '作业'}」`),
          h(
            'div',
            { className: 'lw-export-sub' },
            record ? '按这次布置导出：带截止时间与班级' : '导出这份作业本身',
          ),
        ),
        h(
          'div',
          { className: 'lw-export-fields' },
          h(
            'label',
            { className: 'lw-export-field' },
            h('span', null, '版本'),
            h(
              'select',
              { value: mode, onChange: (event) => setMode(event.target.value) },
              h('option', { value: 'student' }, '学生版（不含答案）'),
              h('option', { value: 'teacher' }, '教师版（含答案与评分点）'),
            ),
          ),
          h(
            'label',
            { className: 'lw-export-field' },
            h('span', null, '格式'),
            h(
              'select',
              { value: format, onChange: (event) => setFormat(event.target.value) },
              h('option', { value: 'docx' }, 'Word (.docx)'),
              h('option', { value: 'md' }, 'Markdown (.md)'),
              h('option', { value: 'html' }, 'HTML（可打印成 PDF）'),
            ),
          ),
          h(
            'label',
            { className: 'lw-export-field lw-export-dir' },
            h('span', null, '保存到（留空 = 默认导出目录）'),
            h('input', {
              value: dir,
              placeholder: '例如 D:\\作业\\第7周',
              onChange: (event) => setDir(event.target.value),
            }),
          ),
        ),
        h(
          'div',
          { className: 'lw-export-actions' },
          h('button', { className: 'lw-btn lw-btn-ghost', onClick: onCancel }, '取消'),
          h(
            'button',
            { className: 'lw-btn lw-btn-primary', onClick: () => onExport(mode, format, dir) },
            '导出',
          ),
        ),
      );
    }

