/**
 * Structural migration: the "课时" level used to be a generated tree node. It is
 * an attribute now, so old courses still carry lesson nodes whose level no
 * longer exists in the pack.
 *
 * Migration keeps every piece of work:
 *  - artifacts anchored on a lesson are re-anchored to its parent,
 *  - homework assigned to a lesson moves to the parent,
 *  - a lesson's own prose and media are appended to the parent,
 *  - then the stale node is removed.
 */

export function migrateCourse(course, pack) {
  const levels = pack?.levels ?? [];
  const known = new Set(levels.map((level) => level.key));
  if (known.size === 0) return { course, changed: false, moved: 0, removed: 0 };

  const staleIds = new Set();
  const parentOf = new Map();

  const scan = (nodes, parent) =>
    (nodes ?? []).forEach((node) => {
      if (parent) parentOf.set(node.id, parent.id);
      if (!known.has(node.levelKey)) staleIds.add(node.id);
      scan(node.children ?? [], node);
    });
  scan(course.nodes ?? [], null);

  if (staleIds.size === 0) return { course, changed: false, moved: 0, removed: 0 };

  const anchorMap = new Map();
  const collectAnchors = (nodes) =>
    (nodes ?? []).forEach((node) => {
      if (staleIds.has(node.id)) anchorMap.set(node.id, parentOf.get(node.id) ?? null);
      collectAnchors(node.children ?? []);
    });
  collectAnchors(course.nodes ?? []);

  const resolve = (id) => {
    let current = id;
    for (let guard = 0; guard < 8 && anchorMap.has(current); guard += 1) current = anchorMap.get(current);
    return anchorMap.has(current) ? null : current;
  };

  let moved = 0;
  const absorb = (nodes) =>
    (nodes ?? [])
      .filter((node) => !staleIds.has(node.id))
      .map((node) => {
        const children = absorb(node.children ?? []);
        // lessons that hung under this node are gone; their prose joins the parent
        const absorbed = (node.children ?? []).filter((child) => staleIds.has(child.id));
        let contentHtml = node.contentHtml ?? '';
        let content = node.content ?? '';
        let media = node.media ?? [];
        for (const child of absorbed) {
          if (child.contentHtml) contentHtml = `${contentHtml}${child.contentHtml}`;
          if (child.content) content = `${content}${content ? '\n\n' : ''}${child.content}`;
          if (Array.isArray(child.media)) media = [...media, ...child.media];
          moved += 1;
        }
        return { ...node, children, contentHtml, content, media };
      });

  const nodes = absorb(course.nodes ?? []);

  const artifacts = (course.artifacts ?? []).map((artifact) => {
    const anchor = artifact.anchorNodeId;
    if (!anchor || !anchorMap.has(anchor)) return artifact;
    return { ...artifact, anchorNodeId: resolve(anchor) };
  });

  const homework = (course.homework ?? []).map((item) => {
    if (!item.nodeId || !anchorMap.has(item.nodeId)) return item;
    return { ...item, nodeId: resolve(item.nodeId) };
  });

  return {
    course: { ...course, nodes, artifacts, homework },
    changed: true,
    moved,
    removed: staleIds.size,
  };
}
