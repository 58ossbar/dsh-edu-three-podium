import fs from 'node:fs/promises';
import { promises as fsPromises } from 'node:fs';
import path from 'node:path';
import { randomBytes } from 'node:crypto';
import { sealBytes, unsealBytes } from './archive.js';

const writeFile = fsPromises.writeFile;

const PHONE_RE = /(?<!\d)1[3-9]\d{9}(?!\d)/g;
const ID_CARD_RE = /(?<!\d)\d{17}[\dXx](?!\d)/g;

/** Mask a personal name while keeping it readable: 张三 -> 张*, 张小明 -> 张*明. */
export function maskName(value) {
  const text = String(value ?? '');
  if (!text.trim()) return text;
  const trimmed = text.trim();
  if (/^[\u3400-\u9fff·]{2,}$/.test(trimmed)) {
    const chars = [...trimmed];
    if (chars.length === 2) return `${chars[0]}*`;
    return `${chars[0]}${'*'.repeat(chars.length - 2)}${chars[chars.length - 1]}`;
  }
  return trimmed.split(/(\s+)/).map((part) => {
    if (!part.trim()) return part;
    const chars = [...part];
    if (chars.length <= 1) return '*';
    return `${chars[0]}${'*'.repeat(Math.min(chars.length - 1, 5))}`;
  }).join('');
}

/** Keep only the last four digits: 2023010101 -> ******0101. */
export function maskStudentId(value) {
  const text = String(value ?? '');
  if (!text.trim()) return text;
  const chars = [...text.trim()];
  if (chars.length <= 4) return '*'.repeat(chars.length);
  return `${'*'.repeat(chars.length - 4)}${chars.slice(-4).join('')}`;
}

/** Hide the class number while keeping the major label: 计科2601班 -> 计科****班. */
export function maskClassName(value) {
  const text = String(value ?? '');
  return text ? text.replace(/\d/g, '*') : text;
}

/** Mask phone numbers and ID-card numbers embedded in free text. */
export function maskText(value) {
  return String(value ?? '')
    .replace(ID_CARD_RE, (hit) => `${hit.slice(0, 6)}${'*'.repeat(8)}${hit.slice(-4)}`)
    .replace(PHONE_RE, (hit) => `${hit.slice(0, 3)}****${hit.slice(-4)}`);
}

/** Mask the student-identifying columns of a gradebook copy. */
export function maskGradeBook(book = {}, { maskStudents = true, maskClasses = true } = {}) {
  const stats = book.stats ? { ...book.stats } : undefined;
  if (stats && maskStudents && Array.isArray(stats.students)) {
    stats.students = stats.students.map((item) => ({
      ...item,
      name: maskName(item.name),
      studentId: maskStudentId(item.studentId),
      className: maskClasses ? maskClassName(item.className) : item.className,
    }));
  }
  return {
    ...book,
    ...(maskClasses && book.className ? { className: maskClassName(book.className) } : {}),
    ...(stats ? { stats } : {}),
  };
}

/** Mask personal identifiers appearing in a rendered HTML report. */
export function maskReportHtml(html, { teacher = '', school = '', classes = [] } = {}) {
  let out = maskText(String(html ?? ''));
  const replaceLiteral = (literal, replacement) => {
    const value = String(literal ?? '').trim();
    if (value.length < 2) return;
    const escaped = value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    out = out.replace(new RegExp(escaped, 'g'), replacement);
  };
  for (const cls of [...new Set(Array.isArray(classes) ? classes : [])].sort((a, b) => b.length - a.length)) {
    replaceLiteral(cls, maskClassName(cls));
  }
  replaceLiteral(teacher, maskName(teacher));
  replaceLiteral(school, '（已脱敏）');
  return out;
}

/** Strip teacher / course / class identity from the brief sent to the AI model. */
export function maskAiArgs(args = {}) {
  const items = (Array.isArray(args.items) ? args.items : []).map((item) => ({
    ...item,
    className: '班级',
  }));
  return {
    ...args,
    courseName: '',
    term: '',
    teacher: '',
    examTitle: '',
    items,
  };
}

/** A local key file kept separately from course JSON so student rows are not stored in plain text. */
export async function localPrivacyKey(dataRoot) {
  const file = path.join(dataRoot, 'privacy.key');
  try {
    const existing = await fs.readFile(file, 'utf8');
    if (existing.trim()) return existing.trim();
  } catch { /* create below */ }
  const key = randomBytes(32).toString('base64');
  await writeFile(file, `${key}\n`, 'utf8');
  return key;
}

export function sealJson(value, key) {
  return sealBytes(Buffer.from(JSON.stringify(value), 'utf8'), key).toString('base64');
}

export function unsealJson(text, key) {
  if (!text || !key) return null;
  try {
    const buffer = unsealBytes(Buffer.from(String(text), 'base64'), key);
    return JSON.parse(buffer.toString('utf8'));
  } catch {
    return null;
  }
}
