/** Presentation-only visibility flags. Hidden nodes are never deleted or renamed. */

/** A node is hidden directly when its own flag is true. */
export function isHidden(node) {
  return node?.hidden === true;
}

/** Whether any node on the root-to-node path is hidden (inherited visibility). */
export function isEffectivelyHidden(nodes, id, inherited = false) {
  for (const node of nodes ?? []) {
    if (!node) continue;
    const hidden = inherited || isHidden(node);
    if (node.id === id) return hidden;
    const hit = isEffectivelyHidden(node.children ?? [], id, hidden);
    if (hit !== null) return hit;
  }
  return null;
}

/** Number of explicitly hidden top-level nodes (the only kind the UI can toggle). */
export function hiddenRootCount(nodes) {
  return (nodes ?? []).filter((node) => isHidden(node)).length;
}
