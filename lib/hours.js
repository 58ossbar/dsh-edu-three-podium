/** The pack declares one level whose nodes are generated from their parent's hours. */
export function findGeneratedLevel(pack) {
  return (pack?.levels ?? []).find((level) => level.generated === 'from-parent-hours') ?? null;
}

/** Hours of one node: an explicit override, its own value, or the sum of its children. */
export function nodeHours(pack, node) {
  const level = (pack?.levels ?? []).find((entry) => entry.key === node.levelKey);
  if (!level || level.generated) return 0;
  if (typeof node.hoursOverride === 'number') return node.hoursOverride;
  if (level.hours) return typeof node.hours === 'number' ? node.hours : 0;
  return (node.children ?? []).reduce((sum, child) => sum + nodeHours(pack, child), 0);
}

/** Total hours of a course: the sum over the root level. */
export function courseHours(pack, course) {
  return (course?.nodes ?? []).reduce((sum, node) => sum + nodeHours(pack, node), 0);
}

/**
 * Reconcile generated lessons with their parent's hours. Lessons are only ever
 * appended; ones beyond the current hours are flagged `orphaned` rather than
 * removed, so shrinking hours never destroys a written lesson plan.
 */
export function recomputeLessons(course, pack, _opts = {}) {
  const gen = findGeneratedLevel(pack);
  if (!gen) return { course, changed: false, orphanedAdded: [], orphanedCleared: [] };
  const per = pack.hours?.lessonsPerHour ?? 1;
  const genIndex = (pack.levels ?? []).findIndex((level) => level.key === gen.key);
  const parentLevelKey = genIndex > 0 ? pack.levels[genIndex - 1].key : null;
  const added = [];
  const cleared = [];

  const reconcileChildren = (parent, children) => {
    const expected = Math.max(0, Math.round(nodeHours(pack, parent) * per));
    const next = children.map((child, index) => {
      const shouldBeOrphaned = index >= expected;
      if (shouldBeOrphaned && !child.orphaned) {
        added.push(child.id);
        return { ...child, orphaned: true };
      }
      if (!shouldBeOrphaned && child.orphaned) {
        const restored = { ...child };
        delete restored.orphaned;
        cleared.push(child.id);
        return restored;
      }
      return child;
    });
    for (let index = children.length; index < expected; index += 1) {
      const id = `${parent.id}:${gen.key}:${index + 1}`;
      added.push(id);
      next.push({ id, levelKey: gen.key, title: `第${index + 1}课时`, order: index + 1, children: [] });
    }
    return next;
  };

  const rewrite = (list) =>
    list.map((node) => {
      const children = rewrite(node.children ?? []);
      if (node.levelKey === parentLevelKey) {
        return { ...node, children: reconcileChildren(node, children) };
      }
      return { ...node, children };
    });

  const nodes = rewrite(course.nodes ?? []);
  const changed = added.length > 0 || cleared.length > 0;
  return {
    course: changed ? { ...course, nodes } : course,
    changed,
    orphanedAdded: added,
    orphanedCleared: cleared,
  };
}
