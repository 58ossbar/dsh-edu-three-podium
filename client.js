window.__ModuleLoader__.load({
  id: '@local/dsh-lesson-workbench',
  factory(require) {
    const React = require('react');
    const h = React.createElement;
    const { useCallback, useEffect, useMemo, useRef, useState } = React;

    const KIND_ICON = { plan: '▤', taskbook: '▣', lessonplan: '◫', case: '◈', guide: '▦', assessment: '◍' };
    const STATUS_LABEL = { empty: '空', draft: '草稿', reviewed: '已审', exported: '已导出' };
    const STATUS_ORDER = { empty: 'draft', draft: 'reviewed', reviewed: 'reviewed', exported: 'reviewed' };

    const TEXT = {
      title: '备课工作台',
      newCourse: '新建课程',
      refresh: '刷新',
      noCourses: '还没有课程',
      noCoursesHint: '选一个规范包建课，骨架会按它的层级长出来。',
      pickCourse: '选一门课开始',
      addNode: '添加',
      emptyNode: '这个节点还没有产出',
      auto: '由骨架自动生成',
      save: '保存',
      saved: '已保存',
      saving: '保存中…',
      conflict: '内容已在别处更新，已重新载入',
      lessons: '课时',
      hours: '学时',
      progress: '备课完成度',
      orphaned: '超出学时',
      free: '自由文档',
      remove: '删除',
    };

    const css = `
.lw-root { display:flex; flex-direction:column; height:100%; min-height:0; font:inherit; color:var(--dsw-alias-text-primary,#1f2328); background:var(--dsw-alias-bg-primary,transparent); }
.lw-header { display:flex; align-items:center; gap:12px; padding:10px 14px; border-bottom:1px solid var(--dsw-alias-border-subtle,rgba(0,0,0,.08)); }
.lw-title { font-size:13px; font-weight:600; letter-spacing:.01em; }
.lw-sub { font-size:11px; opacity:.55; }
.lw-spacer { flex:1; }
.lw-btn { border:1px solid var(--dsw-alias-border-subtle,rgba(0,0,0,.12)); background:transparent; color:inherit; border-radius:6px; padding:3px 9px; font:inherit; font-size:11px; cursor:pointer; }
.lw-btn:hover { background:var(--dsw-alias-bg-secondary,rgba(0,0,0,.04)); }
.lw-btn:disabled { opacity:.4; cursor:default; }
.lw-btn-primary { border-color:var(--dsw-alias-accent,#2f6feb); color:var(--dsw-alias-accent,#2f6feb); }
.lw-body { flex:1; min-height:0; display:flex; }
.lw-pane { min-height:0; overflow:auto; }
.lw-left { width:250px; flex:0 0 250px; border-right:1px solid var(--dsw-alias-border-subtle,rgba(0,0,0,.08)); }
.lw-mid { flex:1 1 auto; min-width:0; border-right:1px solid var(--dsw-alias-border-subtle,rgba(0,0,0,.08)); }
.lw-right { flex:0 0 380px; width:380px; }
.lw-section { padding:8px 10px; font-size:11px; text-transform:none; opacity:.5; }
.lw-row { display:flex; align-items:center; gap:6px; padding:4px 10px; cursor:pointer; font-size:12px; border-radius:4px; }
.lw-row:hover { background:var(--dsw-alias-bg-secondary,rgba(0,0,0,.04)); }
.lw-row-active { background:var(--dsw-alias-bg-secondary,rgba(0,0,0,.06)); font-weight:600; }
.lw-row-title { flex:1; min-width:0; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
.lw-num { font-variant-numeric:tabular-nums; font-size:10px; opacity:.5; }
.lw-dot { width:6px; height:6px; border-radius:50%; flex:0 0 auto; }
.lw-dot-empty { border:1px solid currentColor; opacity:.35; }
.lw-dot-draft { background:var(--dsw-alias-text-secondary,#6b7280); opacity:.6; }
.lw-dot-reviewed { background:var(--dsw-alias-accent,#2f6feb); }
.lw-dot-exported { border:1px solid var(--dsw-alias-accent,#2f6feb); }
.lw-card { border:1px solid var(--dsw-alias-border-subtle,rgba(0,0,0,.1)); border-radius:8px; padding:9px 10px; margin:0 10px 8px; cursor:pointer; }
.lw-card-active { border-color:var(--dsw-alias-accent,#2f6feb); }
.lw-card-head { display:flex; align-items:center; gap:7px; font-size:12px; }
.lw-card-title { flex:1; min-width:0; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
.lw-empty { padding:28px 18px; text-align:center; font-size:12px; opacity:.6; line-height:1.8; }
.lw-field { padding:8px 12px; }
.lw-label { font-size:11px; opacity:.6; margin-bottom:4px; }
.lw-input, .lw-textarea { width:100%; box-sizing:border-box; font:inherit; font-size:12px; line-height:1.6; color:inherit; background:var(--dsw-alias-bg-secondary,rgba(0,0,0,.02)); border:1px solid var(--dsw-alias-border-subtle,rgba(0,0,0,.1)); border-radius:6px; padding:6px 8px; }
.lw-textarea { resize:vertical; min-height:64px; }
.lw-input:focus, .lw-textarea:focus { outline:1px solid var(--dsw-alias-accent,#2f6feb); outline-offset:-1px; }
.lw-table { width:100%; border-collapse:collapse; font-size:11px; }
.lw-table th { text-align:left; font-weight:500; opacity:.55; padding:3px 4px; border-bottom:1px solid var(--dsw-alias-border-subtle,rgba(0,0,0,.1)); }
.lw-table td { padding:2px 3px; }
.lw-table input { width:100%; box-sizing:border-box; font:inherit; font-size:11px; background:transparent; border:0; border-bottom:1px solid transparent; color:inherit; padding:3px 2px; }
.lw-table input:focus { outline:none; border-bottom-color:var(--dsw-alias-accent,#2f6feb); }
.lw-bar { height:3px; border-radius:2px; background:var(--dsw-alias-bg-secondary,rgba(0,0,0,.08)); overflow:hidden; width:110px; }
.lw-bar > i { display:block; height:100%; background:var(--dsw-alias-accent,#2f6feb); }
.lw-hint { font-size:11px; opacity:.5; }
.lw-err { margin:10px; padding:8px 10px; border-radius:6px; font-size:12px; background:rgba(220,38,38,.08); color:#b91c1c; white-space:pre-wrap; word-break:break-word; }
.lw-modal-mask { position:fixed; inset:0; background:rgba(0,0,0,.28); display:flex; align-items:center; justify-content:center; z-index:60; }
.lw-modal { width:420px; max-width:90vw; border-radius:10px; background:var(--dsw-alias-bg-primary,#fff); border:1px solid var(--dsw-alias-border-subtle,rgba(0,0,0,.1)); padding:16px; box-shadow:0 12px 32px rgba(0,0,0,.18); }
.lw-modal h3 { margin:0 0 12px; font-size:13px; }
.lw-modal-actions { display:flex; justify-content:flex-end; gap:8px; margin-top:14px; }
.lw-tabs { display:flex; gap:2px; padding:6px 10px 0; }
.lw-tab { padding:4px 9px; font-size:11px; border-radius:5px 5px 0 0; cursor:pointer; opacity:.6; }
.lw-tab-active { opacity:1; background:var(--dsw-alias-bg-secondary,rgba(0,0,0,.05)); }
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

    function readValue(artifact, key) {
      return artifact?.values?.[key] ?? null;
    }

    function useHost(ctx, info) {
      const sessionRef = useRef(null);
      const resolveSession = useCallback(() => {
        if (sessionRef.current) return sessionRef.current;
        const candidates = [
          info?.tab?.sessionId,
          info?.panel?.sessionId,
          info?.sidebar?.sessionId,
          info?.tab?.session?.id,
          info?.sessionId,
          ctx?.session?.current?.()?.id,
        ];
        const found = candidates.find((value) => typeof value === 'string' && value.length > 0) ?? null;
        sessionRef.current = found;
        return found;
      }, [ctx, info]);

      return useCallback(
        async (action, payload) => {
          const commands = ctx?.remote?.commands;
          if (!commands || typeof commands.execute !== 'function') {
            return { ok: false, code: 'no-transport', message: '这个页面拿不到命令通道（ctx.remote.commands）。' };
          }
          const session = resolveSession();
          if (!session) {
            return { ok: false, code: 'no-session', message: '拿不到当前会话标识，暂时无法读写课程数据。' };
          }
          const line = `/lesson ${action} ${JSON.stringify(payload ?? {})}`;
          try {
            const execution = await commands.execute(session, line, []);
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
          } catch (error) {
            return { ok: false, code: 'transport-failed', message: `命令执行失败：${error?.message ?? String(error)}` };
          }
        },
        [ctx, resolveSession],
      );
    }

    function Workbench({ ctx, info }) {
      useStyles();
      const call = useHost(ctx, info);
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
        if (list.length > 0 && !course) await loadCourse(list[0].id);
      }, [call, course, loadCourse]);

      useEffect(() => {
        void bootstrap();
      }, []);

      const mutate = useCallback(
        async (action, payload) => {
          if (!course) return null;
          setBusy(true);
          const result = await call(action, { courseId: course.id, baseRevision: course.revision, ...payload });
          setBusy(false);
          if (!result.ok) {
            if (result.code === 'revision-conflict') {
              setError(TEXT.conflict);
              const latest = await call('get', { courseId: course.id });
              if (latest.ok) {
                setCourse(latest.data.course);
                setPack(latest.data.pack);
              }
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
      const nextLevelName = pack && selectedNode ? pack.levels[(pack.levels.findIndex((level) => level.key === selectedNode.levelKey) ?? 0) + 1]?.name : null;

      return h(
        'div',
        { className: 'lw-root' },
        h(
          'div',
          { className: 'lw-header' },
          h('div', { className: 'lw-title' }, course?.fields?.name || TEXT.title),
          course
            ? h('div', { className: 'lw-sub' }, `${pack?.name ?? ''} · ${course.fields?.term ?? ''} · ${progress?.totalHours ?? 0} ${TEXT.hours}`)
            : null,
          h('div', { className: 'lw-spacer' }),
          progress
            ? h(
                'div',
                { style: { display: 'flex', alignItems: 'center', gap: 6 } },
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
                  h('div', { key: 'tree-head', className: 'lw-section' }, pack?.levels?.map((level) => level.name).join(' / ') ?? '骨架'),
                  ...flat.map(({ node, depth }) =>
                    h(
                      'div',
                      {
                        key: node.id,
                        className: `lw-row ${node.id === selectedNodeId ? 'lw-row-active' : ''}`,
                        style: { paddingLeft: 10 + depth * 12 },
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
                    { key: 'add-node', style: { padding: '8px 10px' } },
                    nextLevelName ? null : null,
                    h(
                      'button',
                      {
                        className: 'lw-btn',
                        onClick: () => {
                          const name = window.prompt(`新${nextLevelName ?? '节点'}名称？`);
                          if (!name) return;
                          const parentId = selectedNode ? selectedNode.id : null;
                          const targetLevel = pack.levels[selectedNode ? pack.levels.findIndex((level) => level.key === selectedNode.levelKey) + 1 : 0];
                          const promptText = targetLevel?.hours ? '学时数（可空）' : null;
                          const hoursRaw = promptText ? window.prompt(promptText) : null;
                          const hours = hoursRaw ? Number(hoursRaw) : undefined;
                          void mutate('node', { op: 'add', parentId, title: name, ...(Number.isFinite(hours) ? { hours } : {}) });
                        },
                      },
                      `${TEXT.addNode}${nextLevelName ?? '.'}`,
                    ),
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
                      : freeArtifacts.map((artifact) => artifactCard(artifact, course, setSelectedArtifactId, selectedArtifactId)),
                  )
                : h(
                    'div',
                    null,
                    h('div', { className: 'lw-section' }, pathTitles(course.nodes, selectedNode.id)),
                    nodeArtifacts.length === 0
                      ? h('div', { className: 'lw-empty' }, TEXT.emptyNode)
                      : nodeArtifacts.map((artifact) => artifactCard(artifact, course, setSelectedArtifactId, selectedArtifactId)),
                    h(
                      'div',
                      { style: { display: 'flex', gap: 6, flexWrap: 'wrap', padding: '4px 10px 14px' } },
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

    function artifactCard(artifact, course, onSelect, selectedId) {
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

      useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);

      const sections = definition?.sections ?? [];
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
        sections.map((section) => {
          if (section.type === 'text') {
            const key = `${section.key}.value`;
            const value = readValue({ values: draft }, key);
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
            const rows = readValue({ values: draft }, key)?.rows ?? [];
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
                            onChange: (event) => {
                              const next = rows.map((entry, position) =>
                                position === index ? { ...entry, [column.key]: event.target.value } : entry,
                              );
                              setRows(next);
                            },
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
                  style: { marginTop: 6 },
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
            h('div', { className: 'lw-hint' }, `${TEXT.auto}（${statusOf(course, artifact.anchorNodeId)}）`),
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
              {
                className: 'lw-input',
                value: packId,
                onChange: (event) => setPackId(event.target.value),
              },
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

    function Body(props) {
      const info = typeof props?.useTabInfo === 'function' ? props.useTabInfo() : props?.tabInfo ?? {};
      const ctx = props?.ctx;
      return h(Workbench, { ctx, info });
    }

    const TAB_ID = '@local/dsh-lesson-workbench';
    const TAB_KIND = 'lesson-workbench';

    return {
      inject: ['slots', 'sidebarRightTabs', 'sidebarRight'],
      apply(ctx) {
        // Each registration gets its own effect and its own guard: one failing
        // must not roll back the other, and a failure must be visible in the
        // console instead of silently taking the whole plugin down.
        const guard = (label, run) => {
          try {
            return run() ?? (() => {});
          } catch (error) {
            console.error(`[lesson-workbench] ${label} failed`, error);
            return () => {};
          }
        };

        ctx.effect(
          () =>
            guard('tab type', () =>
              ctx.sidebarRightTabs.register({
                id: TAB_ID,
                kind: TAB_KIND,
                title: () => TEXT.title,
                guide: [{ id: 'workbench', title: TEXT.title, description: '按章节与课时推进备课' }],
              }),
            ),
          'lesson-workbench: tab type',
        );

        const Render = () => h(Body, { ctx });
        ctx.effect(
          () =>
            guard('tab body', () =>
              ctx.slots.inject('sidebar.right.pane.tab', () =>
                ctx.slots.register({ name: 'sidebar.right.pane.tab', key: TAB_ID }, Render),
              ),
            ),
          'lesson-workbench: tab body',
        );

        // A way in from the conversation header: opening the right sidebar and
        // finding the guide entry is otherwise two clicks the user has to know.
        const OpenButton = () =>
          h(
            'button',
            {
              className: 'lw-btn',
              title: '打开备课工作台',
              onClick: (event) => {
                event.preventDefault();
                try {
                  ctx.sidebarRight.openTab(TAB_KIND);
                } catch (error) {
                  console.error('[lesson-workbench] openTab failed', error);
                }
              },
            },
            '备课',
          );
        ctx.effect(
          () =>
            guard('header button', () =>
              ctx.slots.inject('conversation.session.header.corner', () =>
                ctx.slots.register(
                  { name: 'conversation.session.header.corner', key: 'lesson-workbench-open' },
                  OpenButton,
                ),
              ),
            ),
          'lesson-workbench: header button',
        );
      },
    };
  },
});
