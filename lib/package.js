import { createHash } from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';

export const PACKAGE_FORMAT = 'course-package/v1';
export const PACKAGE_SPEC_VERSION = 1;

export function sha256Hex(value) {
  return createHash('sha256').update(value).digest('hex');
}

function sortValue(value) {
  if (Array.isArray(value)) return value.map(sortValue);
  if (value && typeof value === 'object') {
    const out = {};
    for (const key of Object.keys(value).sort()) out[key] = sortValue(value[key]);
    return out;
  }
  return value;
}

/** Deterministic JSON: object keys sorted recursively. */
export function stableJson(value) {
  return JSON.stringify(sortValue(value));
}

const nodeCovered = new Set([
  'id', 'title', 'levelKey', 'order', 'hours', 'hoursOverride',
  'content', 'contentHtml', 'resources', 'media', 'orphaned', 'children', 'articlePreset', 'keyPoint',
]);

const leafName = (value) => String(value ?? '').split(/[\\/]/).pop() ?? '';

function namesOf(list, pick) {
  return [...new Set((list ?? []).map((item) => leafName(pick(item))).filter(Boolean))].sort();
}

function nodeSnapshot(node, parentId) {
  const rest = {};
  for (const [key, value] of Object.entries(node)) {
    if (!nodeCovered.has(key)) rest[key] = value;
  }
  return {
    id: node.id,
    parentId,
    title: node.title ?? '',
    levelKey: node.levelKey ?? '',
    hours: typeof node.hours === 'number' ? node.hours : null,
    hoursOverride: typeof node.hoursOverride === 'number' ? node.hoursOverride : null,
    contentHash: sha256Hex(stableJson([node.content ?? '', node.contentHtml ?? '', node.articlePreset ?? '', node.keyPoint === true])),
    resources: namesOf(node.resources, (item) => (typeof item === 'string' ? item : (item?.path ?? item?.name ?? ''))),
    media: namesOf(node.media, (item) => (typeof item === 'string' ? item : (item?.path ?? item?.name ?? ''))),
    orphaned: node.orphaned === true,
    extraHash: sha256Hex(stableJson(rest)),
  };
}

export function buildSnapshot(course, attachments = []) {
  const nodes = [];
  const walk = (list, parentId) => {
    for (const node of list ?? []) {
      nodes.push(nodeSnapshot(node, parentId));
      walk(node.children ?? [], node.id);
    }
  };
  walk(course?.nodes ?? [], null);
  return {
    fields: { ...(course?.fields ?? {}) },
    objectives: [...(course?.objectives ?? [])],
    artifactNames: { ...(course?.artifactNames ?? {}) },
    nodes,
    artifacts: (course?.artifacts ?? []).map((item) => ({
      id: item.id,
      kind: item.kind ?? '',
      anchorNodeId: item.anchorNodeId ?? null,
      title: item.title ?? '',
      status: item.status ?? '',
      valuesHash: sha256Hex(stableJson(item.values ?? {})),
    })),
    assignments: (course?.assignmentLibrary ?? []).map((item) => ({
      id: item.id,
      title: item.title ?? '',
      questionCount: (item.questions ?? []).length,
      questionsHash: sha256Hex(stableJson(item.questions ?? [])),
    })),
    attachments: [...attachments]
      .map((item) => ({ name: item.name, sha256: item.sha256, bytes: item.bytes }))
      .sort((left, right) => (left.name < right.name ? -1 : left.name > right.name ? 1 : 0)),
  };
}

const badge = (value) => (value === null || value === undefined ? '无' : String(value));

function addedRemoved(prevList, nextList) {
  const prevSet = new Set(prevList);
  const nextSet = new Set(nextList);
  return {
    added: nextList.filter((name) => !prevSet.has(name)),
    removed: prevList.filter((name) => !nextSet.has(name)),
  };
}

function childGroups(nodes) {
  const groups = new Map();
  for (const node of nodes) {
    const key = node.parentId ?? null;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(node.id);
  }
  return groups;
}

function subtreeCount(children, id) {
  return (children.get(id) ?? []).reduce((sum, childId) => sum + 1 + subtreeCount(children, childId), 0);
}

export function diffSnapshots(prev, next) {
  if (!prev) return { counts: { added: 0, updated: 0, removed: 0 }, entries: [] };
  const entries = [];

  const prevNodes = new Map(prev.nodes.map((node) => [node.id, node]));
  const nextNodes = new Map(next.nodes.map((node) => [node.id, node]));

  // nodes: added
  for (const node of next.nodes) {
    if (!prevNodes.has(node.id)) {
      entries.push({ kind: 'node', action: 'added', id: node.id, label: node.title || '（未命名）' });
    }
  }

  // nodes: updated (one entry per node, in a fixed change order)
  for (const node of next.nodes) {
    const before = prevNodes.get(node.id);
    if (!before) continue;
    const changes = [];
    if (before.title !== node.title) changes.push(`改名 ${before.title}→${node.title}`);
    if (before.levelKey !== node.levelKey) changes.push(`层级 ${before.levelKey}→${node.levelKey}`);
    if (before.contentHash !== node.contentHash) changes.push('正文');
    if (before.hours !== node.hours) changes.push(`学时 ${badge(before.hours)}→${badge(node.hours)}`);
    if (before.hoursOverride !== node.hoursOverride) {
      changes.push(`学时覆盖 ${badge(before.hoursOverride)}→${badge(node.hoursOverride)}`);
    }
    if (before.parentId !== node.parentId) {
      changes.push(`上级 ${node.parentId ? (nextNodes.get(node.parentId)?.title || node.parentId) : '顶层'}`);
    }
    const resources = addedRemoved(before.resources, node.resources);
    if (resources.added.length || resources.removed.length) {
      changes.push(`附件 ${[...resources.added.map((name) => `+${name}`), ...resources.removed.map((name) => `-${name}`)].join(' ')}`);
    }
    const media = addedRemoved(before.media, node.media);
    if (media.added.length || media.removed.length) {
      changes.push(`素材 ${[...media.added.map((name) => `+${name}`), ...media.removed.map((name) => `-${name}`)].join(' ')}`);
    }
    if (before.orphaned !== node.orphaned) changes.push('超出学时');
    if (before.extraHash !== node.extraHash) changes.push('其他字段');
    if (changes.length) {
      entries.push({ kind: 'node', action: 'updated', id: node.id, label: node.title || '（未命名）', changes });
    }
  }

  // nodes: removed (only the topmost removed root, with its descendant count)
  const prevChildren = childGroups(prev.nodes);
  for (const node of prev.nodes) {
    if (nextNodes.has(node.id)) continue;
    let ancestorMissing = false;
    let cursor = node;
    const seen = new Set();
    while (cursor?.parentId && !seen.has(cursor.parentId)) {
      seen.add(cursor.parentId);
      const parent = prevNodes.get(cursor.parentId);
      if (!parent) break;
      if (!nextNodes.has(parent.id)) {
        ancestorMissing = true;
        break;
      }
      cursor = parent;
    }
    if (ancestorMissing) continue;
    const entry = { kind: 'node', action: 'removed', id: node.id, label: node.title || '（未命名）' };
    const descendants = subtreeCount(prevChildren, node.id);
    if (descendants > 0) entry.changes = [`含 ${descendants} 个子节点`];
    entries.push(entry);
  }

  // sibling reorder: one entry per parent group; only common ids are compared
  const prevGroups = childGroups(prev.nodes);
  const nextGroups = childGroups(next.nodes);
  const parentKeys = new Set([...prevGroups.keys(), ...nextGroups.keys()]);
  for (const key of parentKeys) {
    const beforeList = prevGroups.get(key) ?? [];
    const afterList = nextGroups.get(key) ?? [];
    const afterSet = new Set(afterList);
    const beforeSet = new Set(beforeList);
    const commonBefore = beforeList.filter((id) => afterSet.has(id));
    const commonAfter = afterList.filter((id) => beforeSet.has(id));
    if (commonBefore.length < 2) continue;
    if (commonBefore.join('\u0000') === commonAfter.join('\u0000')) continue;
    const title = key === null ? '' : (nextNodes.get(key)?.title ?? prevNodes.get(key)?.title ?? key);
    entries.push({
      kind: 'node',
      action: 'updated',
      id: key,
      label: key === null ? '顶层节点顺序' : `「${title}」下的节点顺序`,
      changes: ['排序调整'],
    });
  }

  // artifacts
  const prevArts = new Map(prev.artifacts.map((item) => [item.id, item]));
  const nextArts = new Map(next.artifacts.map((item) => [item.id, item]));
  for (const item of next.artifacts) {
    const before = prevArts.get(item.id);
    if (!before) {
      entries.push({ kind: 'artifact', action: 'added', id: item.id, label: item.title || item.kind || item.id });
      continue;
    }
    const changes = [];
    if (before.title !== item.title) changes.push(`改名 ${before.title}→${item.title}`);
    if (before.status !== item.status) changes.push(`状态 ${before.status}→${item.status}`);
    if (before.valuesHash !== item.valuesHash) changes.push('内容');
    if (before.kind !== item.kind || before.anchorNodeId !== item.anchorNodeId) changes.push('归属');
    if (changes.length) {
      entries.push({ kind: 'artifact', action: 'updated', id: item.id, label: item.title || item.kind || item.id, changes });
    }
  }
  for (const item of prev.artifacts) {
    if (!nextArts.has(item.id)) {
      entries.push({ kind: 'artifact', action: 'removed', id: item.id, label: item.title || item.kind || item.id });
    }
  }

  // assignments (assignmentLibrary)
  const prevAsg = new Map(prev.assignments.map((item) => [item.id, item]));
  const nextAsg = new Map(next.assignments.map((item) => [item.id, item]));
  for (const item of next.assignments) {
    const before = prevAsg.get(item.id);
    if (!before) {
      entries.push({ kind: 'assignment', action: 'added', id: item.id, label: item.title || item.id });
      continue;
    }
    const changes = [];
    if (before.title !== item.title) changes.push(`改名 ${before.title}→${item.title}`);
    if (before.questionCount !== item.questionCount) {
      changes.push(`题目数 ${before.questionCount}→${item.questionCount}`);
    }
    if (before.questionsHash !== item.questionsHash) changes.push('题目');
    if (changes.length) {
      entries.push({ kind: 'assignment', action: 'updated', id: item.id, label: item.title || item.id, changes });
    }
  }
  for (const item of prev.assignments) {
    if (!nextAsg.has(item.id)) {
      entries.push({ kind: 'assignment', action: 'removed', id: item.id, label: item.title || item.id });
    }
  }

  // attachments
  const prevAtt = new Map(prev.attachments.map((item) => [item.name, item]));
  const nextAtt = new Map(next.attachments.map((item) => [item.name, item]));
  for (const item of next.attachments) {
    const before = prevAtt.get(item.name);
    if (!before) {
      entries.push({ kind: 'attachment', action: 'added', id: item.name, label: item.name });
    } else if (before.sha256 !== item.sha256) {
      entries.push({ kind: 'attachment', action: 'updated', id: item.name, label: item.name, changes: ['文件内容修改'] });
    }
  }
  for (const item of prev.attachments) {
    if (!nextAtt.has(item.name)) {
      entries.push({ kind: 'attachment', action: 'removed', id: item.name, label: item.name });
    }
  }

  // course fields
  const fieldKeys = new Set([...Object.keys(prev.fields ?? {}), ...Object.keys(next.fields ?? {})]);
  for (const key of [...fieldKeys].sort()) {
    const before = prev.fields?.[key];
    const after = next.fields?.[key];
    if (before === after) continue;
    entries.push({
      kind: 'field',
      action: 'updated',
      id: key,
      label: `课程字段：${key}`,
      changes: [`${before ?? '（空）'}→${after ?? '（空）'}`],
    });
  }

  // artifact display names
  const nameKeys = new Set([...Object.keys(prev.artifactNames ?? {}), ...Object.keys(next.artifactNames ?? {})]);
  for (const key of [...nameKeys].sort()) {
    const before = prev.artifactNames?.[key];
    const after = next.artifactNames?.[key];
    if (before === after) continue;
    entries.push({
      kind: 'field',
      action: 'updated',
      id: `artifactNames.${key}`,
      label: `课程文档名：${key}`,
      changes: [`${before ?? ''}→${after ?? ''}`],
    });
  }

  // objectives
  if (stableJson(prev.objectives ?? []) !== stableJson(next.objectives ?? [])) {
    entries.push({ kind: 'objective', action: 'updated', id: null, label: '课程目标', changes: ['已修改'] });
  }

  const counts = { added: 0, updated: 0, removed: 0 };
  for (const entry of entries) counts[entry.action] += 1;
  return { counts, entries };
}

/** The shareable part of a course: skeleton, prose, course docs and the assignment bank. */
export function buildCourseContent(course) {
  return {
    schema: PACKAGE_FORMAT,
    packId: course?.packId ?? '',
    fields: course?.fields ?? {},
    objectives: course?.objectives ?? [],
    nodes: course?.nodes ?? [],
    artifacts: course?.artifacts ?? [],
    assignmentLibrary: course?.assignmentLibrary ?? [],
    artifactNames: course?.artifactNames ?? {},
  };
}

/** Drop every answer-key field from a question, recursing into `group` children. */
function stripQuestionAnswers(question) {
  const { answer, answers, points, explain, knowledge, children, ...rest } = question ?? {};
  if (Array.isArray(children)) rest.children = children.map(stripQuestionAnswers);
  return rest;
}

/**
 * The student edition of a course package: same skeleton, prose, docs and
 * questions, but every answer, explanation, scoring point and teacher-only
 * knowledge tag is physically removed before the package is written. Students
 * get exercises to work on while the answer key stays with the teacher.
 */
export function buildStudentCourseContent(course) {
  const content = buildCourseContent(course);
  return {
    ...content,
    studentEdition: true,
    assignmentLibrary: (content.assignmentLibrary ?? []).map((item) => ({
      ...item,
      questions: (item.questions ?? []).map(stripQuestionAnswers),
    })),
  };
}

/** Hash every regular file in the course media folder (sorted by name). */
export async function collectAttachments(mediaDir) {
  let entries = [];
  try {
    entries = await fs.readdir(mediaDir, { withFileTypes: true });
  } catch {
    return [];
  }
  const names = entries.filter((entry) => entry.isFile()).map((entry) => entry.name).sort();
  const out = [];
  for (const name of names) {
    const buffer = await fs.readFile(path.join(mediaDir, name));
    out.push({ name, sha256: sha256Hex(buffer), bytes: buffer.length });
  }
  return out;
}

/** Render the accumulated change log; newest version first. */
export function renderChangelog({ courseName = '', history = [] } = {}) {
  const lines = [];
  lines.push(`# 课程包变更日志 · ${courseName || '未命名课程'}`);
  lines.push('');
  const ordered = [...history].sort((left, right) => (right.version ?? 0) - (left.version ?? 0));
  for (const item of ordered) {
    lines.push(`## 第 ${item.version} 版 · ${item.at}`);
    const counts = item.counts ?? { added: 0, updated: 0, removed: 0 };
    if (item.version === 1) {
      lines.push('首次导出');
    } else if (!counts.added && !counts.updated && !counts.removed) {
      lines.push('比上一版：无变化');
    } else {
      lines.push(`比上一版：新增 ${counts.added ?? 0} · 修改 ${counts.updated ?? 0} · 删除 ${counts.removed ?? 0}`);
    }
    const groups = [
      ['added', '### 新增'],
      ['updated', '### 修改'],
      ['removed', '### 删除'],
    ];
    for (const [action, heading] of groups) {
      const entries = (item.entries ?? []).filter((entry) => entry.action === action);
      if (entries.length === 0) continue;
      lines.push(heading);
      for (const entry of entries) {
        const suffix = action !== 'added' && entry.changes?.length ? `：${entry.changes.join('、')}` : '';
        lines.push(`- ${entry.label}${suffix}`);
      }
    }
    lines.push('');
  }
  return lines.join('\n');
}
