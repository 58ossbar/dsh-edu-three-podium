/** Pure helpers over the generic skeleton tree. Every writer returns new arrays/objects. */

/**
 * Locate a node and its context. `ancestors` is root-to-parent order.
 * @returns {{ node: object, parent: object | null, index: number, ancestors: object[] } | null}
 */
export function findNode(nodes, id) {
  const walk = (list, ancestors) => {
    for (let index = 0; index < list.length; index += 1) {
      const node = list[index];
      if (node.id === id) {
        return { node, parent: ancestors.length > 0 ? ancestors[ancestors.length - 1] : null, index, ancestors };
      }
      const hit = walk(node.children ?? [], [...ancestors, node]);
      if (hit) return hit;
    }
    return null;
  };
  return walk(nodes ?? [], []);
}

/** Pre-order visit of every node. */
export function walkNodes(nodes, visit) {
  for (const node of nodes ?? []) {
    visit(node);
    walkNodes(node.children ?? [], visit);
  }
}

/** `"项目二 指针 / 任务 2.1"`, and `''` when the node is gone. */
export function nodeTitlePath(nodes, id) {
  const hit = findNode(nodes, id);
  if (!hit) return '';
  return [...hit.ancestors, hit.node].map((node) => node.title).join(' / ');
}

function insertInto(list, parentId, node) {
  let found = false;
  const next = list.map((current) => {
    if (current.id === parentId) {
      found = true;
      return { ...current, children: [...(current.children ?? []), node] };
    }
    const [children, hit] = insertInto(current.children ?? [], parentId, node);
    if (!hit) return current;
    found = true;
    return { ...current, children };
  });
  return [next, found];
}

/** Append `node` to the top level (`parentId` null) or under an existing parent. */
export function insertNode(nodes, parentId, node) {
  if (parentId === null || parentId === undefined) return [...(nodes ?? []), node];
  const [next, found] = insertInto(nodes ?? [], parentId, node);
  if (!found) throw new Error(`parent not found: ${parentId}`);
  return next;
}

function insertAfterInto(list, siblingId, node) {
  let found = false;
  const next = [];
  for (const current of list ?? []) {
    if (current.id === siblingId) {
      found = true;
      next.push(current, node);
      continue;
    }
    const [children, hit] = insertAfterInto(current.children ?? [], siblingId, node);
    if (hit) {
      found = true;
      next.push({ ...current, children });
    } else {
      next.push(current);
    }
  }
  return [next, found];
}

/** Insert `node` immediately after an existing node among the same parent's children. */
export function insertSiblingAfter(nodes, siblingId, node) {
  const [next, found] = insertAfterInto(nodes ?? [], siblingId, node);
  if (!found) throw new Error(`sibling not found: ${siblingId}`);
  return next;
}

/** Make every stored order agree with the current sibling positions after a structural edit. */
export function normalizeSiblingOrders(nodes) {
  return (nodes ?? []).map((node, index) => ({
    ...node,
    order: index + 1,
    children: normalizeSiblingOrders(node.children ?? []),
  }));
}

function removeFrom(list, id) {
  let found = false;
  const next = [];
  for (const current of list) {
    if (current.id === id) {
      found = true;
      continue;
    }
    const [children, hit] = removeFrom(current.children ?? [], id);
    if (hit) found = true;
    next.push(hit ? { ...current, children } : current);
  }
  return [next, found];
}

/** Drop a subtree. Returns a new list; the input is untouched. */
export function removeNodeById(nodes, id) {
  const [next] = removeFrom(nodes ?? [], id);
  return next;
}

/** Build an empty course for a pack, seeding every field the pack declares. */
export function newCourse({ id, pack, fields = {}, now } = {}) {
  if (!id) throw new Error('newCourse needs an id');
  if (!pack) throw new Error('newCourse needs a pack');
  const at = now ?? new Date().toISOString();
  const seeded = Object.fromEntries((pack.courseFields ?? []).map((field) => [field.key, '']));
  return {
    id,
    revision: 0,
    packId: pack.id,
    fields: { ...seeded, ...fields },
    objectives: [],
    nodes: [],
    artifacts: [],
    assignmentLibrary: [],
    homework: [],
    teachingClasses: [],
    createdAt: at,
    updatedAt: at,
  };
}

/** A child's level must be the one right after its parent's in the pack. */
export function validateLevelKey(pack, node, parentNode) {
  const levels = pack?.levels ?? [];
  const parentIndex = parentNode == null ? -1 : levels.findIndex((level) => level.key === parentNode.levelKey);
  const expected = levels[parentIndex + 1];
  if (!expected || expected.key !== node.levelKey) {
    throw new Error(
      `level order: ${node.levelKey} cannot be a child of ${parentNode?.levelKey ?? 'root'} (expected ${expected?.key ?? 'none'})`,
    );
  }
}
