/** Display-only ordinals for the course tree. Nothing here is persisted. */

/** The course root is unnumbered; up to three numbered levels follow it. */
export const MAX_NUMBERED_DEPTH = 3;

/**
 * Assign each node its current position: 1, 1.2, 1.2.3. Sibling order is the
 * array order, so adding, deleting, importing, or moving nodes changes the
 * numbers without touching a single stored title. Nodes below the third
 * numbered level are left unnumbered instead of inventing a fourth tier.
 *
 * @returns {Map<string, string>} node id -> ordinal
 */
export function nodeNumbers(nodes) {
  const numbers = new Map();
  const walk = (list, prefix, depth) => {
    if (!Array.isArray(list) || depth >= MAX_NUMBERED_DEPTH) return;
    list.forEach((node, index) => {
      if (!node) return;
      const parts = [...prefix, String(index + 1)];
      if (node.id) numbers.set(node.id, parts.join('.'));
      walk(node.children ?? [], parts, depth + 1);
    });
  };
  walk(nodes, [], 0);
  return numbers;
}

/** The ordinal shown before one node's own title, or an empty string. */
export function nodeOrdinal(nodes, id) {
  return nodeNumbers(nodes).get(id) ?? '';
}

/** Zero-based depth of a node in the stored tree, or -1 when it is absent. */
export function nodeDepth(nodes, id) {
  const walk = (list, depth) => {
    for (const node of list ?? []) {
      if (node?.id === id) return depth;
      const hit = walk(node?.children ?? [], depth + 1);
      if (hit !== -1) return hit;
    }
    return -1;
  };
  return walk(nodes, 0);
}

/** A display label built from the live ordinal and the untouched stored title. */
export function numberedLabel(title, number) {
  const name = title || '（未命名）';
  return number ? `${number} ${name}` : name;
}
