window.__ModuleLoader__.load({
  id: '@local/dsh-lesson-workbench',
  factory(require) {
    const React = require('react');
    const h = React.createElement;
    const { useCallback, useEffect, useMemo, useRef, useState } = React;

    const PANEL_ID = 'lesson-workbench';
    const STATUS_LABEL = { empty: '空', draft: '草稿', reviewed: '已审', exported: '已导出' };
    const STATUS_ORDER = { empty: 'draft', draft: 'reviewed', reviewed: 'reviewed', exported: 'reviewed' };

    const TEXT = {
      title: '三尺讲台',
      newCourse: '新建课程',
      refresh: '刷新',
      noCourses: '还没有课程',
      noCoursesHint: '选一个规范包建课，骨架会按它的层级长出来。',
      pickCourse: '左边选一门课',
      addNode: '添加',
      emptyNode: '这个节点的产出还没写',
      auto: '由骨架自动生成',
      saved: '已保存',
      saving: '保存中…',
      conflict: '内容已在别处更新，已重新载入',
      lessons: '课时',
      hours: '学时',
      free: '课程级产出',
      orphaned: '超出学时',
    };

    const css = `
.lw-root { display:flex; flex-direction:column; height:100%; min-height:0; font:inherit; color:var(--dsw-alias-text-primary,#1f2328); background:var(--dsw-alias-bg-primary,transparent); }
.lw-header { display:flex; align-items:center; gap:12px; padding:12px 18px; border-bottom:1px solid var(--dsw-alias-border-subtle,rgba(0,0,0,.08)); }
.lw-title { font-size:14px; font-weight:600; letter-spacing:.01em; }
.lw-sub { font-size:11px; opacity:.55; }
.lw-spacer { flex:1; }
.lw-btn { border:1px solid var(--dsw-alias-border-subtle,rgba(0,0,0,.12)); background:transparent; color:inherit; border-radius:6px; padding:3px 9px; font:inherit; font-size:11px; cursor:pointer; }
.lw-btn:hover { background:var(--dsw-alias-bg-secondary,rgba(0,0,0,.04)); }
.lw-btn:disabled { opacity:.4; cursor:default; }
.lw-btn-primary { border-color:var(--dsw-alias-accent,#2f6feb); color:var(--dsw-alias-accent,#2f6feb); }
.lw-body { flex:1; min-height:0; display:flex; }
.lw-pane { min-height:0; overflow:auto; }
.lw-left { width:280px; flex:0 0 280px; border-right:1px solid var(--dsw-alias-border-subtle,rgba(0,0,0,.08)); }
.lw-mid { flex:1 1 auto; min-width:0; border-right:1px solid var(--dsw-alias-border-subtle,rgba(0,0,0,.08)); }
.lw-right { flex:0 0 420px; width:420px; }
.lw-section { padding:10px 14px 6px; font-size:11px; opacity:.5; }
.lw-row { display:flex; align-items:center; gap:6px; padding:5px 14px; cursor:pointer; font-size:12px; }
.lw-row:hover { background:var(--dsw-alias-bg-secondary,rgba(0,0,0,.04)); }
.lw-row-active { background:var(--dsw-alias-bg-secondary,rgba(0,0,0,.06)); font-weight:600; }
.lw-row-title { flex:1; min-width:0; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
.lw-num { font-variant-numeric:tabular-nums; font-size:10px; opacity:.5; }
.lw-dot { width:6px; height:6px; border-radius:50%; flex:0 0 auto; }
.lw-dot-empty { border:1px solid currentColor; opacity:.35; }
.lw-dot-draft { background:var(--dsw-alias-text-secondary,#6b7280); opacity:.6; }
.lw-dot-reviewed { background:var(--dsw-alias-accent,#2f6feb); }
.lw-dot-exported { border:1px solid var(--dsw-alias-accent,#2f6feb); }
.lw-card { border:1px solid var(--dsw-alias-border-subtle,rgba(0,0,0,.1)); border-radius:8px; padding:10px 12px; margin:0 14px 8px; cursor:pointer; }
.lw-card-active { border-color:var(--dsw-alias-accent,#2f6feb); }
.lw-card-head { display:flex; align-items:center; gap:7px; font-size:12px; }
.lw-card-title { flex:1; min-width:0; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
.lw-empty { padding:36px 24px; text-align:center; font-size:12px; opacity:.6; line-height:1.9; }
.lw-field { padding:10px 16px; }
.lw-label { font-size:11px; opacity:.6; margin-bottom:5px; }
.lw-input, .lw-textarea { width:100%; box-sizing:border-box; font:inherit; font-size:12px; line-height:1.65; color:inherit; background:var(--dsw-alias-bg-secondary,rgba(0,0,0,.02)); border:1px solid var(--dsw-alias-border-subtle,rgba(0,0,0,.1)); border-radius:6px; padding:7px 9px; }
.lw-textarea { resize:vertical; min-height:72px; }
.lw-input:focus, .lw-textarea:focus { outline:1px solid var(--dsw-alias-accent,#2f6feb); outline-offset:-1px; }
.lw-table { width:100%; border-collapse:collapse; font-size:11px; }
.lw-table th { text-align:left; font-weight:500; opacity:.55; padding:4px 5px; border-bottom:1px solid var(--dsw-alias-border-subtle,rgba(0,0,0,.1)); }
.lw-table td { padding:2px 4px; }
.lw-table input { width:100%; box-sizing:border-box; font:inherit; font-size:11px; background:transparent; border:0; border-bottom:1px solid transparent; color:inherit; padding:3px 2px; }
.lw-table input:focus { outline:none; border-bottom-color:var(--dsw-alias-accent,#2f6feb); }
.lw-bar { height:3px; border-radius:2px; background:var(--dsw-alias-bg-secondary,rgba(0,0,0,.08)); overflow:hidden; width:130px; }
.lw-bar > i { display:block; height:100%; background:var(--dsw-alias-accent,#2f6feb); }
.lw-hint { font-size:11px; opacity:.5; }
.lw-err { margin:12px 18px; padding:9px 11px; border-radius:6px; font-size:12px; background:rgba(220,38,38,.08); color:#b91c1c; white-space:pre-wrap; word-break:break-word; }
.lw-modal-mask { position:fixed; inset:0; background:rgba(0,0,0,.28); display:flex; align-items:center; justify-content:center; z-index:60; }
.lw-modal { width:440px; max-width:90vw; border-radius:10px; background:var(--dsw-alias-bg-primary,#fff); border:1px solid var(--dsw-alias-border-subtle,rgba(0,0,0,.1)); padding:18px; box-shadow:0 12px 32px rgba(0,0,0,.18); }
.lw-modal h3 { margin:0 0 14px; font-size:13px; }
.lw-modal-actions { display:flex; justify-content:flex-end; gap:8px; margin-top:16px; }
`;

    function useStyles() {
      useEffect(() => {
        const el = document.createElement('style');
        el.setAttribute('data-lw', '1');
        el.textContent = css;
        document.head.appendChild(el);
        return () => {
          el.remove();
        };
      }, []);
    }

    function flatten(nodes, depth = 0, out = []) {
      for (const node of nodes || []) {
        out.push({ node, depth });
        flatten(node.children, depth + 1, out);
      }
      return out;
    }

    function findNode(nodes, id) {
      for (const node of nodes || []) {
        if (node.id === id) return node;
        const hit = findNode(node.children, id);
        if (hit) return hit;
      }
      return null;
    }

    function pathTitles(nodes, id, trail = []) {
      for (const node of nodes || []) {
        const next = [...trail, node.title];
        if (node.id === id) return next.join(' / ');
        const hit = pathTitles(node.children, id, next);
        if (hit) return hit;
      }
      return '';
    }

    function statusOf(course, nodeId) {
      const list = (course?.artifacts ?? []).filter((artifact) => artifact.anchorNodeId === nodeId);
      if (list.some((artifact) => artifact.status === 'exported')) return 'exported';
      if (list.some((artifact) => artifact.status === 'reviewed')) return 'reviewed';
      if (list.some((artifact) => artifact.status === 'draft')) return 'draft';
      return 'empty';
    }

    function readValue(values, key) {
      return values?.[key] ?? null;
    }

    /** The current Session id, read from the Session adapter the host exposes. */
    function readSessionId(ctx) {
      try {
        return ctx?.uiSession?.adapter?.current?.getSnapshot?.()?.key ?? null;
      } catch {
        return null;
      }
    }

    function Workbench({ ctx }) {
      useStyles();
      const [sessionId, setSessionId] = useState(() => readSessionId(ctx));
      const [packs, setPacks] = useState([]);
      const [courses, setCourses] = useState([]);
      const [course, setCourse] = useState(null);
      const [pack, setPack] = useState(null);
      const [progress, setProgress] = useState(null);
      const [selectedNodeId, setSelectedNodeId] = useState(null);
      const [selectedArtifactId, setSelectedArtifactId] = useState(null);
      const [error, setError] = useState(null);
      const [busy, setBusy] = useState(false);
      const [showCreate, setShowCreate] = useState(false);

      useEffect(() => {
        const current = ctx?.uiSession?.adapter?.current;
        if (!current?.subscribe) return;
        const sync = () => setSessionId(readSessionId(ctx));
        sync();
        return current.subscribe(sync);
      }, [ctx]);

      const call = useCallback(
        async (action, payload) => {
          const commands = ctx?.remote?.commands;
          if (!commands || typeof commands.execute !== 'function') {
            return { ok: false, code: 'no-transport', message: '这个页面拿不到命令通道（ctx.remote.commands）。' };
          }
          if (!sessionId) {
            return { ok: false, code: 'no-session', message: '拿不到当前会话标识，暂时无法读写课程数据。' };
          }
          const line = `/lesson ${action} ${JSON.stringify(payload ?? {})}`;
          try {
            const execution = await commands.execute(sessionId, line, []);
            const result = execution?.result ?? execution;
            if (result && typeof result.text === 'string') {
              try {
                return JSON.parse(result.text);
              } catch {
                return { ok: result.kind !== 'error', data: result.text, message: result.text };
              }
            }
            if (result && typeof result === 'object' && 'ok' in result) return result;
            return { ok: false, code: 'bad-result', message: `命令返回了无法识别的结果：${JSON.stringify(result)?.slice(0, 300)}` };
          } catch (failure) {
            return { ok: false, code: 'transport-failed', message: `命令执行失败：${failure?.message ?? String(failure)}` };
          }
        },
        [ctx, sessionId],
      );

      const loadCourse = useCallback(
        async (courseId) => {
          if (!courseId) return;
          const result = await call('get', { courseId });
          if (!result.ok) {
            setError(result.message ?? '读取课程失败');
            return;
          }
          setCourse(result.data.course);
          setPack(result.data.pack);
          setSelectedArtifactId(null);
          const done = await call('progress', { courseId });
          if (done.ok) setProgress(done.data);
        },
        [call],
      );

      const bootstrap = useCallback(async () => {
        setBusy(true);
        setError(null);
        const [packList, courseList] = await Promise.all([call('packs', {}), call('list', {})]);
        setPacks(packList.ok ? packList.data : []);
        if (!courseList.ok) setError(courseList.message ?? '读取课程列表失败');
        const list = courseList.ok ? courseList.data : [];
        setCourses(list);
        setBusy(false);
        if (list.length > 0) await loadCourse(list[0].id);
      }, [call, loadCourse]);

      useEffect(() => {
        void bootstrap();
      }, [sessionId]);

      const mutate = useCallback(
        async (action, payload) => {
          if (!course) return null;
          setBusy(true);
          const result = await call(action, { courseId: course.id, baseRevision: course.revision, ...payload });
          setBusy(false);
          if (!result.ok) {
            if (result.code === 'revision-conflict') {
              setError(TEXT.conflict);
              await loadCourse(course.id);
            } else {
              setError(result.message ?? '操作失败');
            }
            return null;
          }
          await loadCourse(course.id);
          return result.data;
        },
        [call, course, loadCourse],
      );

      const createCourse = useCallback(
        async (packId, fields) => {
          setShowCreate(false);
          const result = await call('create', { packId, fields });
          if (!result.ok) {
            setError(result.message ?? '建课失败');
            return;
          }
          const list = await call('list', {});
          if (list.ok) setCourses(list.data);
          await loadCourse(result.data.id);
        },
        [call, loadCourse],
      );

      const flat = useMemo(() => flatten(course?.nodes ?? []), [course]);
      const selectedNode = course ? findNode(course.nodes, selectedNodeId) : null;
      const nodeArtifacts = (course?.artifacts ?? []).filter((artifact) => artifact.anchorNodeId === selectedNodeId);
      const freeArtifacts = (course?.artifacts ?? []).filter((artifact) => artifact.anchorNodeId == null);
      const selectedArtifact = (course?.artifacts ?? []).find((artifact) => artifact.id === selectedArtifactId) ?? null;
      const selectedLevelIndex = selectedNode ? (pack?.levels ?? []).findIndex((level) => level.key === selectedNode.levelKey) : -1;
      const nextLevel = pack ? pack.levels[selectedLevelIndex + 1] ?? pack.levels[0] : null;

      const addNode = () => {
        if (!pack) return;
        const name = window.prompt(`新${nextLevel?.name ?? '节点'}名称？`);
        if (!name) return;
        const hoursRaw = nextLevel?.hours ? window.prompt('学时数（可空）') : null;
        const hours = hoursRaw ? Number(hoursRaw) : undefined;
        void mutate('node', {
          op: 'add',
          parentId: selectedNode ? selectedNode.id : null,
          title: name,
          ...(Number.isFinite(hours) ? { hours } : {}),
        });
      };

      return h(
        'div',
        { className: 'lw-root' },
        h(
          'div',
          { className: 'lw-header' },
          h('div', null, h('div', { className: 'lw-title' }, course?.fields?.name || TEXT.title), h('div', { className: 'lw-sub' }, course ? `${pack?.name ?? ''} · ${course.fields?.term ?? ''} · ${progress?.totalHours ?? 0} ${TEXT.hours}` : '按章节与课时推进备课')),
          h('div', { className: 'lw-spacer' }),
          progress
            ? h(
                'div',
                { style: { display: 'flex', alignItems: 'center', gap: 8 } },
                h('div', { className: 'lw-bar' }, h('i', { style: { width: `${Math.round(progress.ratio * 100)}%` } })),
                h('div', { className: 'lw-sub' }, `${progress.done}/${progress.lessons} ${TEXT.lessons}`),
              )
            : null,
          h('button', { className: 'lw-btn', onClick: () => void bootstrap(), disabled: busy }, TEXT.refresh),
          h('button', { className: 'lw-btn lw-btn-primary', onClick: () => setShowCreate(true), disabled: packs.length === 0 }, TEXT.newCourse),
        ),
        error ? h('div', { className: 'lw-err' }, error) : null,
        h(
          'div',
          { className: 'lw-body' },
          h(
            'div',
            { className: 'lw-pane lw-left' },
            h('div', { className: 'lw-section' }, '课程'),
            courses.length === 0
              ? h('div', { className: 'lw-empty' }, h('div', null, TEXT.noCourses), h('div', null, TEXT.noCoursesHint))
              : courses.map((entry) =>
                  h(
                    'div',
                    {
                      key: entry.id,
                      className: `lw-row ${course?.id === entry.id ? 'lw-row-active' : ''}`,
                      onClick: () => void loadCourse(entry.id),
                    },
                    h('span', { className: 'lw-dot lw-dot-draft' }),
                    h('span', { className: 'lw-row-title' }, entry.name || entry.id),
                    h('span', { className: 'lw-num' }, entry.term ?? ''),
                  ),
                ),
            course
              ? [
                  h('div', { key: 'tree-head', className: 'lw-section' }, (pack?.levels ?? []).map((level) => level.name).join(' / ') || '骨架'),
                  ...flat.map(({ node, depth }) =>
                    h(
                      'div',
                      {
                        key: node.id,
                        className: `lw-row ${node.id === selectedNodeId ? 'lw-row-active' : ''}`,
                        style: { paddingLeft: 14 + depth * 14 },
                        onClick: () => {
                          setSelectedNodeId(node.id);
                          setSelectedArtifactId(null);
                        },
                      },
                      h('span', { className: `lw-dot lw-dot-${statusOf(course, node.id)}` }),
                      h('span', { className: 'lw-row-title', style: node.orphaned ? { opacity: 0.5 } : null }, node.title || '(未命名)'),
                      node.hours ? h('span', { className: 'lw-num' }, `${node.hours}${TEXT.hours}`) : null,
                      node.orphaned ? h('span', { className: 'lw-hint' }, TEXT.orphaned) : null,
                    ),
                  ),
                  h(
                    'div',
                    { key: 'add-node', style: { padding: '10px 14px' } },
                    h('button', { className: 'lw-btn', onClick: addNode }, `${TEXT.addNode}${nextLevel?.name ?? ''}`),
                  ),
                ]
              : null,
          ),
          h(
            'div',
            { className: 'lw-pane lw-mid' },
            !course
              ? h('div', { className: 'lw-empty' }, TEXT.pickCourse)
              : !selectedNode
                ? h(
                    'div',
                    null,
                    h('div', { className: 'lw-section' }, TEXT.free),
                    freeArtifacts.length === 0
                      ? h('div', { className: 'lw-empty' }, '课程级产出（如教学实施方案）会出现在这里。')
                      : freeArtifacts.map((artifact) => artifactCard(artifact, setSelectedArtifactId, selectedArtifactId)),
                    h(
                      'div',
                      { style: { display: 'flex', gap: 6, flexWrap: 'wrap', padding: '4px 14px 16px' } },
                      (pack?.artifacts ?? [])
                        .filter((definition) => definition.scope === 'course')
                        .filter((definition) => !freeArtifacts.some((artifact) => artifact.kind === definition.key))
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
                    h('div', { className: 'lw-section' }, pathTitles(course.nodes, selectedNode.id)),
                    nodeArtifacts.length === 0
                      ? h('div', { className: 'lw-empty' }, TEXT.emptyNode)
                      : nodeArtifacts.map((artifact) => artifactCard(artifact, setSelectedArtifactId, selectedArtifactId)),
                    h(
                      'div',
                      { style: { display: 'flex', gap: 6, flexWrap: 'wrap', padding: '4px 14px 16px' } },
                      (pack?.artifacts ?? [])
                        .filter((definition) => definition.scope === selectedNode.levelKey)
                        .filter((definition) => !nodeArtifacts.some((artifact) => artifact.kind === definition.key))
                        .map((definition) =>
                          h(
                            'button',
                            {
                              key: definition.key,
                              className: 'lw-btn',
                              onClick: () => void mutate('artifact', { op: 'upsert', kind: definition.key, anchorNodeId: selectedNode.id }),
                            },
                            `+ ${definition.name}`,
                          ),
                        ),
                    ),
                  ),
          ),
          h(
            'div',
            { className: 'lw-pane lw-right' },
            selectedArtifact && pack
              ? h(ArtifactEditor, {
                  key: selectedArtifact.id,
                  artifact: selectedArtifact,
                  definition: (pack.artifacts ?? []).find((entry) => entry.key === selectedArtifact.kind),
                  course,
                  mutate,
                })
              : h('div', { className: 'lw-empty' }, '选中一个产出后在这里编辑。'),
          ),
        ),
        showCreate ? h(CreateCourseModal, { packs, onCancel: () => setShowCreate(false), onCreate: createCourse }) : null,
      );
    }

    function artifactCard(artifact, onSelect, selectedId) {
      return h(
        'div',
        {
          key: artifact.id,
          className: `lw-card ${artifact.id === selectedId ? 'lw-card-active' : ''}`,
          onClick: () => onSelect(artifact.id),
        },
        h(
          'div',
          { className: 'lw-card-head' },
          h('span', { className: `lw-dot lw-dot-${artifact.status}` }),
          h('span', { className: 'lw-card-title' }, artifact.title || artifact.kind),
          h('span', { className: 'lw-hint' }, STATUS_LABEL[artifact.status] ?? artifact.status),
        ),
      );
    }

    function ArtifactEditor({ artifact, definition, course, mutate }) {
      const [draft, setDraft] = useState(() => artifact.values ?? {});
      const [saveState, setSaveState] = useState('idle');
      const timer = useRef(null);
      const pending = useRef({});

      useEffect(() => {
        setDraft(artifact.values ?? {});
        pending.current = {};
      }, [artifact.id]);

      const flush = useCallback(async () => {
        const values = pending.current;
        pending.current = {};
        if (Object.keys(values).length === 0) return;
        setSaveState('saving');
        const result = await mutate('patch', { artifactId: artifact.id, values });
        setSaveState(result ? 'saved' : 'failed');
      }, [artifact.id, mutate]);

      const edit = useCallback(
        (key, value) => {
          setDraft((current) => ({ ...current, [key]: value }));
          pending.current[key] = value;
          setSaveState('pending');
          if (timer.current) clearTimeout(timer.current);
          timer.current = setTimeout(() => void flush(), 800);
        },
        [flush],
      );

      useEffect(
        () => () => {
          if (timer.current) clearTimeout(timer.current);
        },
        [],
      );

      return h(
        'div',
        null,
        h(
          'div',
          { className: 'lw-header' },
          h('span', { className: `lw-dot lw-dot-${artifact.status}` }),
          h('div', { className: 'lw-title' }, `${definition?.name ?? artifact.kind} · ${artifact.title}`),
          h('div', { className: 'lw-spacer' }),
          h('div', { className: 'lw-hint' }, saveState === 'saving' ? TEXT.saving : saveState === 'saved' ? TEXT.saved : ''),
          h(
            'button',
            {
              className: 'lw-btn',
              onClick: () => {
                const next = STATUS_ORDER[artifact.status];
                if (next === artifact.status) return;
                void mutate('status', { artifactId: artifact.id, status: next });
              },
            },
            STATUS_LABEL[artifact.status],
          ),
        ),
        (definition?.sections ?? []).map((section) => {
          if (section.type === 'text') {
            const key = `${section.key}.value`;
            const value = readValue(draft, key);
            return h(
              'div',
              { key: section.key, className: 'lw-field' },
              h('div', { className: 'lw-label' }, section.name),
              h('textarea', {
                className: 'lw-textarea',
                value: value?.value ?? '',
                onChange: (event) => edit(key, { kind: 'text', value: event.target.value }),
              }),
            );
          }
          if (section.type === 'table') {
            const key = `${section.key}.rows`;
            const rows = readValue(draft, key)?.rows ?? [];
            const columns = section.columns ?? [];
            const setRows = (next) => edit(key, { kind: 'table', rows: next });
            return h(
              'div',
              { key: section.key, className: 'lw-field' },
              h('div', { className: 'lw-label' }, section.name),
              h(
                'table',
                { className: 'lw-table' },
                h('thead', null, h('tr', null, columns.map((column) => h('th', { key: column.key }, column.name)))),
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
                '+ 行',
              ),
            );
          }
          return h(
            'div',
            { key: section.key, className: 'lw-field' },
            h('div', { className: 'lw-label' }, section.name),
            h('div', { className: 'lw-hint' }, TEXT.auto),
          );
        }),
      );
    }

    function CreateCourseModal({ packs, onCancel, onCreate }) {
      const [packId, setPackId] = useState(packs[0]?.id ?? '');
      const pack = packs.find((entry) => entry.id === packId);
      const [fields, setFields] = useState({});
      const setField = (key, value) => setFields((current) => ({ ...current, [key]: value }));
      return h(
        'div',
        { className: 'lw-modal-mask', onClick: onCancel },
        h(
          'div',
          { className: 'lw-modal', onClick: (event) => event.stopPropagation() },
          h('h3', null, TEXT.newCourse),
          h(
            'div',
            { className: 'lw-field' },
            h('div', { className: 'lw-label' }, '规范包'),
            h(
              'select',
              { className: 'lw-input', value: packId, onChange: (event) => setPackId(event.target.value) },
              packs.map((entry) => h('option', { key: entry.id, value: entry.id }, `${entry.name}（${entry.levels.join(' → ')}）`)),
            ),
          ),
          (pack?.courseFields ?? []).map((field) =>
            h(
              'div',
              { key: field.key, className: 'lw-field' },
              h('div', { className: 'lw-label' }, `${field.name}${field.required ? ' *' : ''}`),
              field.type === 'select'
                ? h(
                    'select',
                    { className: 'lw-input', value: fields[field.key] ?? '', onChange: (event) => setField(field.key, event.target.value) },
                    h('option', { value: '' }, '—'),
                    (field.options ?? []).map((option) => h('option', { key: option, value: option }, option)),
                  )
                : h('input', {
                    className: 'lw-input',
                    value: fields[field.key] ?? '',
                    onChange: (event) => setField(field.key, event.target.value),
                  }),
            ),
          ),
          h(
            'div',
            { className: 'lw-modal-actions' },
            h('button', { className: 'lw-btn', onClick: onCancel }, '取消'),
            h('button', { className: 'lw-btn lw-btn-primary', onClick: () => onCreate(packId, fields) }, '创建'),
          ),
        ),
      );
    }

    /** Sidebar entry glyph: a lectern with a book on it. */
    function PodiumIcon() {
      return h(
        'svg',
        { viewBox: '0 0 24 24', width: 18, height: 18, 'aria-hidden': true, style: { display: 'block' } },
        h('path', {
          d: 'M4 5.5h16L19 11H5L4 5.5Z',
          fill: 'none',
          stroke: 'currentColor',
          strokeWidth: 1.5,
          strokeLinejoin: 'round',
        }),
        h('path', { d: 'M12 11v8', stroke: 'currentColor', strokeWidth: 1.5, strokeLinecap: 'round' }),
        h('path', { d: 'M8 19.5h8', stroke: 'currentColor', strokeWidth: 1.5, strokeLinecap: 'round' }),
        h('path', { d: 'M8.5 8.5h7', stroke: 'currentColor', strokeWidth: 1.3, strokeLinecap: 'round', opacity: 0.55 }),
      );
    }

    return {
      inject: ['slots', 'uiSession', 'remote'],
      apply(ctx) {
        const guard = (label, run) => {
          try {
            return run() ?? (() => {});
          } catch (error) {
            console.error(`[lesson-workbench] ${label} failed`, error);
            return () => {};
          }
        };

        const Render = () => h(Workbench, { ctx });
        ctx.effect(
          () =>
            guard('main panel', () =>
              ctx.slots.inject('main', () => ctx.slots.register({ name: 'main', key: PANEL_ID }, Render)),
            ),
          'lesson-workbench: main panel',
        );

        ctx.effect(
          () =>
            guard('sidebar entry', () =>
              ctx.slots.inject('sidebar.panellist', () =>
                ctx.slots.register(
                  { name: 'sidebar.panellist', id: PANEL_ID, order: 20, label: () => TEXT.title },
                  PodiumIcon,
                ),
              ),
            ),
          'lesson-workbench: sidebar entry',
        );
      },
    };
  },
});
