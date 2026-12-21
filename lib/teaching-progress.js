/** Pure calculations for per-class teaching progress; pointers always use stable node ids. */
import { nodeHours } from './hours.js';

/**
 * Split every hour-bearing teaching unit across the leaf lessons underneath it.
 *
 * A section may carry hours and still have knowledge-point children; those
 * children are teaching stops, not extra hours. Without this split, a leaf
 * knowledge point has 0h and its parent section (non-leaf) is skipped, so class
 * totals drift away from `courseHours()` (e.g. 48 instead of 61). The split
 * keeps the sum equal to the course's total hours while still letting progress
 * advance lesson by lesson.
 */
export function leafHoursByNode(nodes, metrics = null, pack = null) {
  const m = metrics ?? sequenceMetrics(nodes);
  const byId = new Map();
  const leaves = m.leaves;
  if (leaves.length === 0) return { byId, total: 0 };
  if (!pack) {
    for (const leaf of leaves) byId.set(leaf.id, 1);
    return { byId, total: leaves.length };
  }
  const levels = pack.levels ?? [];
  const leafCountUnder = (meta) => {
    let count = 0;
    for (const leaf of leaves) {
      const pos = m.meta.get(leaf.id).start;
      if (pos >= meta.start && pos <= meta.end) count += 1;
    }
    return count;
  };
  const distribute = (node, share) => {
    const meta = m.meta.get(node.id);
    if (!meta) return;
    if (meta.leaf) {
      byId.set(node.id, (byId.get(node.id) ?? 0) + share);
      return;
    }
    for (const child of node.children ?? []) distribute(child, share);
  };
  const visit = (node) => {
    const meta = m.meta.get(node.id);
    if (!meta) return;
    const level = levels.find((item) => item.key === node.levelKey);
    const ownsHours =
      Boolean(level && !level.generated) &&
      (typeof node.hoursOverride === 'number' || Boolean(level.hours));
    if (ownsHours) {
      const count = leafCountUnder(meta);
      if (count > 0) distribute(node, nodeHours(pack, node) / count);
      return;
    }
    if (meta.leaf) {
      byId.set(node.id, (byId.get(node.id) ?? 0) + nodeHours(pack, node));
      return;
    }
    for (const child of node.children ?? []) visit(child);
  };
  for (const node of nodes ?? []) visit(node);
  const total = [...byId.values()].reduce((sum, value) => sum + value, 0);
  return { byId, total };
}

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
 * A marked leaf is the last lesson taught, so it counts as covered. A marked
 * chapter means "we are at this chapter": its lessons are still ahead, so only
 * leaves before the chapter count as covered and the next stop is that
 * chapter's first lesson. Tick marks (completedIds) follow tree order and
 * include the marked node itself, so setting progress to a chapter or a lesson
 * always shows a tick on that node.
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
    const start = m.meta.get(node.id).start;
    if (start <= current.start) completedIds.add(node.id);
  }
  // A leaf pointer means that lesson was taught; a chapter pointer means the
  // class has only reached the chapter, so none of its lessons are done yet.
  const markedIsLeaf = current.leaf === true;
  let coveredCount = 0;
  for (const leaf of m.leaves) {
    const start = m.meta.get(leaf.id).start;
    if (start < current.start || (markedIsLeaf && start === current.start)) coveredCount += 1;
  }
  const next = markedIsLeaf
    ? m.leaves.find((leaf) => m.meta.get(leaf.id).start > current.start) ?? null
    : m.leaves.find((leaf) => m.meta.get(leaf.id).start >= current.start) ?? null;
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

/**
 * Hours-based view of the same pointer. A lesson can be worth more than one
 * hour, so counting leaves under-reports both sides; the board shows hours.
 * Without a pack every leaf counts as one hour.
 */
export function classProgressHours(nodes, currentNodeId, metrics = null, pack = null) {
  const m = metrics ?? sequenceMetrics(nodes);
  const { byId, total } = leafHoursByNode(nodes, m, pack);
  const current = currentNodeId ? m.meta.get(currentNodeId) : null;
  let covered = 0;
  if (current) {
    for (const leaf of m.leaves) {
      const start = m.meta.get(leaf.id).start;
      if (start < current.start || (current.leaf && start === current.start)) covered += byId.get(leaf.id) ?? 0;
    }
  }
  return { covered, total, percent: total > 0 ? Math.round((covered / total) * 100) : 0 };
}
