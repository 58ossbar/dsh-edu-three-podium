import fs from 'node:fs/promises';
import path from 'node:path';
import { isSafeId } from './sanitize.js';

export class PackError extends Error {
  constructor(code, message, extra = {}) {
    super(message);
    this.name = 'PackError';
    this.code = code;
    Object.assign(this, extra);
  }
}

const LEVEL_DEFAULTS = { hours: false, min: 1 };
const HOURS_DEFAULTS = { lessonsPerHour: 1, rounding: 'round' };

function isNonEmptyString(value) {
  return typeof value === 'string' && value.trim().length > 0;
}

function uniqueKeys(items, label, errors) {
  const seen = new Set();
  for (const item of items) {
    if (!isNonEmptyString(item?.key)) {
      errors.push(`${label} needs a non-empty key`);
      continue;
    }
    if (seen.has(item.key)) errors.push(`duplicate ${label.replace(/s$/, '')} key: ${item.key}`);
    seen.add(item.key);
  }
}

/**
 * Validate a parsed pack.json. Returns the pack with defaults applied, or the
 * list of reasons it cannot be used. Never throws.
 */
export function validatePack(json) {
  const errors = [];
  if (!json || typeof json !== 'object' || Array.isArray(json)) {
    return { ok: false, errors: ['pack must be a JSON object'] };
  }
  if (!isNonEmptyString(json.id)) errors.push('id must be a non-empty string');
  else if (!isSafeId(json.id)) errors.push('id must be a single path segment (no slashes or "..")');
  if (!isNonEmptyString(json.name)) errors.push('name must be a non-empty string');

  if (!Array.isArray(json.levels) || json.levels.length === 0) {
    errors.push('levels must be a non-empty array');
  } else {
    uniqueKeys(json.levels, 'levels', errors);
    for (const level of json.levels) {
      if (!isNonEmptyString(level?.name)) errors.push(`level ${level?.key ?? '?'} needs a name`);
    }
  }

  if (json.courseFields !== undefined && !Array.isArray(json.courseFields)) {
    errors.push('courseFields must be an array when present');
  }

  if (!Array.isArray(json.artifacts)) {
    errors.push('artifacts must be an array');
  } else {
    uniqueKeys(json.artifacts, 'artifacts', errors);
    for (const artifact of json.artifacts) {
      if (!isNonEmptyString(artifact?.name)) errors.push(`artifact ${artifact?.key ?? '?'} needs a name`);
      if (!Array.isArray(artifact?.sections)) errors.push(`artifact ${artifact?.key ?? '?'} needs a sections array`);
    }
  }

  if (errors.length > 0) return { ok: false, errors };

  return {
    ok: true,
    pack: {
      ...json,
      levels: json.levels.map((level) => ({ ...LEVEL_DEFAULTS, ...level })),
      courseFields: json.courseFields ?? [],
      hours: { ...HOURS_DEFAULTS, ...(json.hours ?? {}) },
      obe: json.obe ?? { enabled: false },
    },
  };
}

/** Read and validate `<dir>/pack.json`. */
export async function loadPackDir(dir) {
  const file = path.join(dir, 'pack.json');
  let raw;
  try {
    raw = await fs.readFile(file, 'utf8');
  } catch (error) {
    if (error.code === 'ENOENT') throw new PackError('pack-not-found', `no pack.json in ${dir}`, { dir });
    throw error;
  }
  let parsed;
  try {
    parsed = JSON.parse(raw);
  } catch (error) {
    throw new PackError('invalid-pack', `${file} is not valid JSON: ${error.message}`, { dir, errors: [error.message] });
  }
  const result = validatePack(parsed);
  if (!result.ok) throw new PackError('invalid-pack', `${file} is not a usable pack`, { dir, errors: result.errors });
  return result.pack;
}

/** Load every `packs/<id>/pack.json` under the bundle directory. */
export async function listBuiltinPacks(bundleDir) {
  const packsDir = path.join(bundleDir, 'packs');
  let entries;
  try {
    entries = await fs.readdir(packsDir, { withFileTypes: true });
  } catch (error) {
    if (error.code === 'ENOENT') return [];
    throw error;
  }
  const packs = [];
  for (const entry of entries) {
    if (!entry.isDirectory()) continue;
    try {
      packs.push(await loadPackDir(path.join(packsDir, entry.name)));
    } catch {
      // A broken built-in pack must not take the whole plugin down.
    }
  }
  return packs.sort((a, b) => a.id.localeCompare(b.id));
}

/** Every `<dataRoot>/specs/<id>/pack.json` — the packs the user authored. */
export async function listUserPacks(dataRoot) {
  const dir = path.join(dataRoot, 'specs');
  let entries;
  try {
    entries = await fs.readdir(dir, { withFileTypes: true });
  } catch (error) {
    if (error.code === 'ENOENT') return [];
    throw error;
  }
  const packs = [];
  for (const entry of entries) {
    if (!entry.isDirectory()) continue;
    try {
      packs.push(await loadPackDir(path.join(dir, entry.name)));
    } catch {
      // One broken user pack must not hide the others.
    }
  }
  return packs.sort((a, b) => a.id.localeCompare(b.id));
}

/** A pack under `<dataRoot>/specs/<id>` overrides the built-in one with the same id. */
export async function resolvePack(packId, { bundleDir, dataRoot }) {
  if (!isSafeId(packId)) return null;
  const candidates = [path.join(dataRoot, 'specs', packId), path.join(bundleDir, 'packs', packId)];
  for (const dir of candidates) {
    try {
      return await loadPackDir(dir);
    } catch (error) {
      if (error.code === 'pack-not-found') continue;
      throw error;
    }
  }
  return null;
}
