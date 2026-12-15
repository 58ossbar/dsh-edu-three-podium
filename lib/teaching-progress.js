/** Pure calculations for per-class teaching progress; pointers always use stable node ids. */

/** A class colour from the built-in palette; purely presentational. */
export const CLASS_COLORS = ['#2563eb', '#059669', '#d97706', '#9333ea', '#dc2626', '#0891b2', '#c026d3', '#65a30d'];

/** Pre-order positions, subtree ranges, and teachable leaves of a course tree. */
export function sequenceMetrics(nodes) {
  const order = [];
  const meta = new Map();
  const visit = (node) => {
    const start = order.length;
    order.push(node);
    for (const child of node.children ?? []) visit(child);
    meta.set(node.id, { start, end: order.length - 1, leaf: (node.children ?? []).length === 0 });
  };
  for (const node of nodes ?? []) visit(node);
  const leaves = order.filter((node) => meta.get(node.id)?.leaf);
  return { order, meta, leaves };
}

/**
 * Derive one class's state from its current pointer.
 * Marking a node means everything through that node has been taught: the
 * pointer's whole subtree is complete too (so pointing at a chapter counts all
 * its sections, and the chapter itself shows as done). Everything before the
 * subtree is complete as before, and the next stop is the first leaf after the
 * subtree. Leaves reached this way count as covered, so the final leaf (or the
 * final chapter) reaches 100%.
 */
export function classProgress(nodes, currentNodeId, metrics = null) {
  const m = metrics ?? sequenceMetrics(nodes);
  const total = m.leaves.length;
  const empty = {
    started: false,
    currentNodeId: null,
    nextNodeId: null,
    completedIds: new Set(),
    coveredCount: 0,
    total,
    percent: 0,
    metrics: m,
  };
  if (!currentNodeId) return empty;
  const current = m.meta.get(currentNodeId);
  if (!current) return empty;
  const completedIds = new Set();
  for (const node of m.order) {
    if (m.meta.get(node.id).end <= current.end) completedIds.add(node.id);
  }
  let coveredCount = 0;
  for (const leaf of m.leaves) {
    if (m.meta.get(leaf.id).start <= current.end) coveredCount += 1;
  }
  const next = m.leaves.find((leaf) => m.meta.get(leaf.id).start > current.end) ?? null;
  return {
    started: true,
    currentNodeId,
    nextNodeId: next?.id ?? null,
    completedIds,
    coveredCount,
    total,
    percent: total > 0 ? Math.round((coveredCount / total) * 100) : 0,
    metrics: m,
  };
}
