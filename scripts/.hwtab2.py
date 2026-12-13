import io

path = "src/client.js"
lines = io.open(path, encoding="utf-8").read().split("\n")


def find(predicate, start=0, label=""):
    for index in range(start, len(lines)):
        if predicate(lines[index]):
            return index
    raise SystemExit("missing: " + label)


# 1) state, derived slices and a pager helper
current_at = find(lambda l: "const current = library.find((item) => item.id === openId) ?? null;" in l, 0, "current")
state_block = [
    "      const [tab, setTab] = useState('pending');",
    "      const [pendingPage, setPendingPage] = useState(0);",
    "      const [assignedPage, setAssignedPage] = useState(0);",
    "      const PAGE_SIZE = 20;",
    "      const pending = library.filter((item) => !homework.some((record) => record.libraryId === item.id));",
    "      const pendingPages = Math.max(1, Math.ceil(pending.length / PAGE_SIZE));",
    "      const assignedPages = Math.max(1, Math.ceil(homework.length / PAGE_SIZE));",
    "      const pendingSlice = pending.slice(pendingPage * PAGE_SIZE, pendingPage * PAGE_SIZE + PAGE_SIZE);",
    "      const assignedSlice = homework.slice(assignedPage * PAGE_SIZE, assignedPage * PAGE_SIZE + PAGE_SIZE);",
    "      const pager = (page, pages, setPage) =>",
    "        pages > 1",
    "          ? h(",
    "              'div',",
    "              { className: 'lw-pager', style: { padding: '10px 2px 2px' } },",
    "              h('button', { className: 'lw-page', disabled: page === 0, onClick: () => setPage(Math.max(0, page - 1)) }, '上一页'),",
    "              h('span', { className: 'lw-count' }, `第 ${page + 1} / ${pages} 页`),",
    "              h('button', { className: 'lw-page', disabled: page >= pages - 1, onClick: () => setPage(Math.min(pages - 1, page + 1)) }, '下一页'),",
    "            )",
    "          : null;",
]
lines[current_at + 1:current_at + 1] = state_block

# 2) tab bar above the list area
branch_at = find(lambda l: "current || openId === 'new'" in l, current_at, "branch")
tab_bar = [
    "        current || openId === 'new'",
    "          ? null",
    "          : h(",
    "              'div',",
    "              { className: 'lw-seg', style: { margin: '0 0 12px' } },",
    "              h(",
    "                'button',",
    "                { className: `lw-seg-item ${tab === 'pending' ? 'lw-seg-on' : ''}`, onClick: () => setTab('pending') },",
    "                `待布置 ${pending.length}`,",
    "              ),",
    "              h(",
    "                'button',",
    "                { className: `lw-seg-item ${tab === 'assigned' ? 'lw-seg-on' : ''}`, onClick: () => setTab('assigned') },",
    "                `已布置 ${homework.length}`,",
    "              ),",
    "            ),",
]
# replace the original branch line with tab bar + the same branch line
lines[branch_at:branch_at + 1] = tab_bar + ["        current || openId === 'new'"]

# 3) library table: gate on the pending tab, page through the slice
empty_at = find(lambda l: l.strip() == "library.length === 0", current_at, "empty check")
lines[empty_at] = "              tab === 'pending' && pending.length === 0"
lines.insert(empty_at + 2, "                : tab === 'pending'")

slice_at = find(lambda l: "library.map((assignment) =>" in l, current_at, "library map")
lines[slice_at] = lines[slice_at].replace("library.map((assignment) =>", "pendingSlice.map((assignment) =>")

# 4) assigned table: gate on the assigned tab, page through the slice
assigned_at = find(lambda l: l.strip() == "homework.length > 0", slice_at, "assigned check")
lines[assigned_at] = "              tab === 'assigned'\n                ? homework.length === 0\n                  ? h('div', { className: 'lw-empty-block' }, '还没有布置过作业。在「待布置」里点「布置」即可。')\n                  : homework.length > 0"

homework_map_at = find(lambda l: "homework.map((item) =>" in l, assigned_at, "homework map")
lines[homework_map_at] = lines[homework_map_at].replace("homework.map((item) =>", "assignedSlice.map((item) =>")

# 5) pagers, just above the dialogs
dialog_at = find(lambda l: "dialog ? h(PromptDialog, { dialog, onClose: () => setDialog(null) }) : null," in l, assigned_at, "dialog")
lines.insert(
    dialog_at,
    "        tab === 'pending' ? pager(pendingPage, pendingPages, setPendingPage) : pager(assignedPage, assignedPages, setAssignedPage),",
)

io.open(path, "w", encoding="utf-8").write("\n".join(lines))
print("homework panel: tabs + pagination applied")
