              tab === 'pending'
                ? h(
                    'div',
                    null,
                    pending.length === 0
                      ? h(
                          'div',
                          { className: 'lw-empty-block' },
                          library.length === 0
                            ? '作业库是空的。点「新建作业」开始攒题，题目可以反复布置给不同课时和班级。'
                            : '题库里的作业都已布置，切到「已布置」查看。',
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
                              h('th', { style: { width: 70 } }, '题数'),
                              h('th', { style: { width: 70 } }, '总分'),
                              h('th', { style: { width: 150 } }, '关联节点'),
                              h('th', { style: { width: 110 } }, '知识点'),
                              h('th', { style: { width: 230 } }, '操作'),
                            ),
                          ),
                          h(
                            'tbody',
                            null,
                            pendingSlice.map((assignment) =>
                              h(
                                'tr',
                                { key: assignment.id },
                                h('td', { title: assignment.title }, assignment.title),
                                h('td', null, String(countQuestions(assignment.questions))),
                                h(
                                  'td',
                                  null,
                                  String((assignment.questions ?? []).reduce((sum, q) => sum + scoreOf(q), 0)),
                                ),
                                h(
                                  'td',
                                  null,
                                  h(
                                    'select',
                                    {
                                      className: 'lw-qselect',
                                      title: '把这份作业挂到某个节，班主任翻章节时能看到',
                                      value: assignment.nodeId ?? '',
                                      onChange: (event) =>
                                        void mutate('assignment', {
                                          op: 'upsert',
                                          assignmentId: assignment.id,
                                          patch: { nodeId: event.target.value || null },
                                        }),
                                    },
                                    h('option', { value: '' }, '未关联'),
                                    leafNodes.map((node) =>
                                      h('option', { key: node.id, value: node.id }, node.title),
                                    ),
                                  ),
                                ),
                                h('td', null, assignment.knowledge || '—'),
                                h(
                                  'td',
                                  null,
                                  h('button', { className: 'lw-btn lw-btn-ghost', onClick: () => setOpenId(assignment.id) }, '打开'),
                                  h('button', { className: 'lw-btn lw-btn-ghost', onClick: () => openPreview(assignment, null) }, '预览'),
                                  h('button', { className: 'lw-btn lw-btn-ghost', onClick: () => openAssign(assignment) }, '布置'),
                                  h('button', { className: 'lw-btn lw-btn-ghost', onClick: () => onExport(assignment, 'student', 'docx', null, '', false, true) }, '导出'),
                                  h(
                                    'button',
                                    {
                                      className: 'lw-btn lw-btn-ghost',
                                      style: { color: '#dc2626' },
                                      onClick: () => void mutate('assignment', { op: 'delete', assignmentId: assignment.id }),
                                    },
                                    '删除',
                                  ),
                                ),
                              ),
                            ),
                          ),
                        ),
                    pager(pendingPage, pendingPages, setPendingPage),
                  )
                : null,
              tab === 'assigned'
                ? h(
                    'div',
                    null,
                    homework.length === 0
                      ? h('div', { className: 'lw-empty-block' }, '还没有布置过作业。在「待布置」里点「布置」即可。')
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
                              h('th', null, '课时'),
                              h('th', { style: { width: 190 } }, '截止'),
                              h('th', { style: { width: 100 } }, '班级'),
                              h('th', { style: { width: 150 } }, '操作'),
                            ),
                          ),
                          h(
                            'tbody',
                            null,
                            assignedSlice.map((item) => {
                              const assignment = library.find((entry) => entry.id === item.libraryId);
                              const node = findNode(course.nodes, item.nodeId);
                              return h(
                                'tr',
                                { key: item.id },
                                h('td', null, assignment?.title ?? '（作业已删除）'),
                                h('td', null, node?.title ?? '—'),
                                h(
                                  'td',
                                  null,
                                  `第 ${item.week} 周 星期${'一二三四五六日'[Number(item.weekday) - 1] ?? ''}${dueDateOf(item, course) ? ` · ${dueDateOf(item, course)}` : ''}`,
                                ),
                                h('td', null, item.className || '—'),
                                h(
                                  'td',
                                  null,
                                  assignment
                                    ? h(
                                        'button',
                                        { className: 'lw-btn lw-btn-ghost', onClick: () => openPreview(assignment, item) },
                                        '预览',
                                      )
                                    : null,
                                  assignment
                                    ? h(
                                        'button',
                                        { className: 'lw-btn lw-btn-ghost', onClick: () => onExport(assignment, 'student', 'docx', item, '', false, true) },
                                        '导出',
                                      )
                                    : null,
                                  h(
                                    'button',
                                    {
                                      className: 'lw-btn lw-btn-ghost',
                                      style: { color: '#dc2626' },
                                      onClick: () => void mutate('homework', { op: 'delete', homeworkId: item.id }),
                                    },
                                    '撤销',
                                  ),
                                ),
                              );
                            }),
                          ),
                        ),
                    pager(assignedPage, assignedPages, setAssignedPage),
                  )
                : null,
            ),
