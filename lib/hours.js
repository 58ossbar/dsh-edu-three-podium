/** The pack declares one level whose nodes are generated from their parent's hours. */
export function findGeneratedLevel(pack) {
  return (pack?.levels ?? []).find((level) => level.generated === 'from-parent-hours') ?? null;
}

/** Hours of one node: an explicit override, its own value, or the sum of its children. */
export function nodeHours(pack, node) {
  const level = (pack?.levels ?? []).find((entry) => entry.key === node.levelKey);
  if (!level || level.generated) return 0;
  // Cap hostile/corrupt hour values so a generated level cannot loop forever.
  const cap = (value) => (Number.isFinite(value) ? Math.min(2000, Math.max(0, value)) : 0);
  if (typeof node.hoursOverride === 'number') return cap(node.hoursOverride);
  if (level.hours) return typeof node.hours === 'number' ? cap(node.hours) : 0;
  return (node.children ?? []).reduce((sum, child) => sum + nodeHours(pack, child), 0);
}

/** Total hours of a course: the sum over the root level. */
export function courseHours(pack, course) {
  return (course?.nodes ?? []).reduce((sum, node) => sum + nodeHours(pack, node), 0);
}

/**
 * Reconcile generated lessons with their parent's hours.
 *
 * Rules that keep this safe across deletes and shrinks:
 *  - a duplicated id is dropped (a corrupt tree must not multiply itself),
 *  - lessons beyond the current hours are flagged `orphaned`, not destroyed,
 *  - topped-up lessons always get an id that is not already in the tree,
 *  - generated titles are renumbered only when they still look generated.
 */
export function recomputeLessons(course, pack) {
  const gen = findGeneratedLevel(pack);
  if (!gen) return { course, changed: false, orphanedAdded: [], orphanedCleared: [] };
  const per = pack.hours?.lessonsPerHour ?? 1;
  const genIndex = (pack.levels ?? []).findIndex((level) => level.key === gen.key);
  const parentLevelKey = genIndex > 0 ? pack.levels[genIndex - 1].key : null;
  const added = [];
  const cleared = [];
  const generatedTitle = /^第\d+课时$/;
  let touched = false;

  const reconcileChildren = (parent, children) => {
    const seen = new Set();
    const unique = [];
    for (const child of children ?? []) {
      if (!child?.id || seen.has(child.id)) {
        touched = true;
        continue;
      }
      seen.add(child.id);
      unique.push(child);
    }

    const expected = Math.min(2000, Math.max(0, Math.round(nodeHours(pack, parent) * per)));
    const next = unique.map((child, index) => {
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

    let counter = unique.length;
    while (next.length < expected) {
      // Never reuse an id that is already in the tree: that is what made a
      // deleted lesson come back as a duplicate and swallow later edits.
      let id = `${parent.id}:${gen.key}:${counter + 1}`;
      while (seen.has(id)) {
        counter += 1;
        id = `${parent.id}:${gen.key}:${counter + 1}`;
      }
      counter += 1;
      seen.add(id);
      added.push(id);
      next.push({ id, levelKey: gen.key, title: `第${next.length + 1}课时`, order: next.length + 1, children: [] });
    }

    return next.map((child, index) => {
      const title = generatedTitle.test(child.title ?? '') ? `第${index + 1}课时` : child.title;
      if (title !== child.title || child.order !== index + 1) touched = true;
      return { ...child, title, order: index + 1 };
    });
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
  const changed = touched || added.length > 0 || cleared.length > 0;
  return {
    course: changed ? { ...course, nodes } : course,
    changed,
    orphanedAdded: added,
    orphanedCleared: cleared,
  };
}
