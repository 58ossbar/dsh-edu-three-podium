import fs from 'node:fs/promises';
import { promises as fsPromises } from 'node:fs';
import path from 'node:path';
import { deflateRawSync, inflateRawSync } from 'node:zlib';
import { randomBytes, scryptSync, createCipheriv, createDecipheriv } from 'node:crypto';

// Promise-based file writer bound explicitly from node:fs (no behaviour change).
const writeFile = fsPromises.writeFile;

// Encrypted backups are AES-256-GCM sealed containers wrapped around the zip:
//   MAGIC(7) | salt(16) | iv(12) | authTag(16) | ciphertext
// The MAGIC makes them fail to open as a plain zip, so the documents cannot be
// browsed by simply unzipping the file.
const SEAL_MAGIC = Buffer.from('DSENC01', 'ascii');
const MAGIC_LEN = SEAL_MAGIC.length; // 7
const SALT_POS = MAGIC_LEN;
const IV_POS = SALT_POS + 16;
const TAG_POS = IV_POS + 12;
const SEAL_HEAD = TAG_POS + 16;

/**
 * Normalise a password so visually identical inputs derive the same key.
 * Chinese IMEs produce full-width digits/letters (１２３４５６) that look exactly
 * like half-width ones in a password field, and stray leading/trailing spaces
 * are easy to type. NFKC folds full-width to half-width; trim drops the spaces.
 */
export function normalizePassword(password) {
  if (typeof password !== 'string') return password;
  return password.normalize('NFKC').trim();
}

/** Seal bytes with a password. Without a password the bytes are returned as-is. */
export function sealBytes(data, password) {
  if (!password || typeof password !== 'string') return data;
  password = normalizePassword(password);
  if (!password) return data;
  const salt = randomBytes(16);
  const iv = randomBytes(12);
  const key = scryptSync(password, salt, 32, { N: 16384, r: 8, p: 1 });
  const cipher = createCipheriv('aes-256-gcm', key, iv);
  const encrypted = Buffer.concat([cipher.update(data), cipher.final()]);
  return Buffer.concat([SEAL_MAGIC, salt, iv, cipher.getAuthTag(), encrypted]);
}

/** True when the buffer is one of our encrypted backup containers. */
export function isSealed(data) {
  return Buffer.isBuffer(data) && data.length >= SEAL_HEAD && data.subarray(0, SEAL_MAGIC.length).equals(SEAL_MAGIC);
}

/**
 * Open a sealed container. Plain zips pass through unchanged so that backups
 * made before encryption still restore. A wrong password throws a tagged error.
 */
export function unsealBytes(data, password) {
  if (!isSealed(data)) return data;
  if (!password || typeof password !== 'string') {
    throw Object.assign(new Error('备份包已加密，请输入导出时设置的密码'), { code: 'password-required' });
  }
  const normalized = normalizePassword(password);
  if (!normalized) {
    throw Object.assign(new Error('备份包已加密，请输入导出时设置的密码'), { code: 'password-required' });
  }
  // Backups sealed with a full-width (IME) password or before normalisation
  // were keyed by the raw input: try the normalised form first, then the
  // literal password so visually identical inputs open old backups too.
  const candidates = [...new Set([normalized, password])];
  const salt = data.subarray(SALT_POS, IV_POS);
  const iv = data.subarray(IV_POS, TAG_POS);
  const tag = data.subarray(TAG_POS, SEAL_HEAD);
  const encrypted = data.subarray(SEAL_HEAD);
  for (const candidate of candidates) {
    try {
      const key = scryptSync(candidate, salt, 32, { N: 16384, r: 8, p: 1 });
      const decipher = createDecipheriv('aes-256-gcm', key, iv);
      decipher.setAuthTag(tag);
      return Buffer.concat([decipher.update(encrypted), decipher.final()]);
    } catch {
      // try the next candidate
    }
  }
  throw Object.assign(
    new Error('解密失败：密码不正确，或备份文件已损坏。请确认密码字符完全一致：中文输入法可能打出全角数字（如 １２３４５６），请切换成半角后重试。'),
    { code: 'password-wrong' },
  );
}

const LOCAL = 0x04034b50;
const CENTRAL = 0x02014b50;
const EOCD = 0x06054b50;
const UTF8 = 0x0800;
const STORE = 0;
const DEFLATE = 8;
const DOS_DATE = 0x21; // 1980-01-01, the zip epoch

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let index = 0; index < 256; index += 1) {
    let value = index;
    for (let bit = 0; bit < 8; bit += 1) {
      value = value & 1 ? 0xedb88320 ^ (value >>> 1) : value >>> 1;
    }
    table[index] = value >>> 0;
  }
  return table;
})();

function crc32(buffer) {
  let crc = 0xffffffff;
  for (let index = 0; index < buffer.length; index += 1) {
    crc = CRC_TABLE[(crc ^ buffer[index]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

async function collectFiles(root, skip) {
  const found = [];
  const walk = async (dir) => {
    let entries = [];
    try {
      entries = await fs.readdir(dir, { withFileTypes: true });
    } catch {
      return;
    }
    entries.sort((left, right) => String(left.name).localeCompare(String(right.name)));
    for (const entry of entries) {
      if (entry.isDirectory()) {
        if (skip.has(entry.name)) continue;
        await walk(path.join(dir, entry.name));
      } else if (entry.isFile()) {
        found.push(path.join(dir, entry.name));
      }
    }
  };
  await walk(root);
  return found;
}

/** Zip a data directory. Mirrors scripts/archive.py so old and new zips interop. */
export async function packArchive(source, target, { skipMedia = false, skipExports = false } = {}) {
  const skip = new Set(['backups', 'trash']);
  if (skipMedia) skip.add('media');
  if (skipExports) skip.add('exports');
  await fs.mkdir(path.dirname(target), { recursive: true });

  const provided = await fs
    .stat(path.join(source, 'manifest.json'))
    .then((stat) => stat.isFile())
    .catch(() => false);
  const parts = [];
  const central = [];
  let offset = 0;
  let files = 0;
  let raw = 0;

  const add = (rel, data) => {
    const name = Buffer.from(rel, 'utf8');
    const crc = crc32(data);
    const compressed = deflateRawSync(data, { level: 6 });
    const head = Buffer.alloc(30);
    head.writeUInt32LE(LOCAL, 0);
    head.writeUInt16LE(20, 4);
    head.writeUInt16LE(UTF8, 6);
    head.writeUInt16LE(DEFLATE, 8);
    head.writeUInt16LE(0, 10);
    head.writeUInt16LE(DOS_DATE, 12);
    head.writeUInt32LE(crc, 14);
    head.writeUInt32LE(compressed.length, 18);
    head.writeUInt32LE(data.length, 22);
    head.writeUInt16LE(name.length, 26);
    head.writeUInt16LE(0, 28);
    parts.push(head, name, compressed);
    central.push({ name, crc, packed: compressed.length, size: data.length, offset });
    offset += head.length + name.length + compressed.length;
    files += 1;
    raw += data.length;
  };

  if (!provided) {
    const manifest = {
      app: 'dsh-edu-three-podium',
      version: 1,
      createdAt: new Date().toISOString().replace(/\.\d{3}Z$/, 'Z'),
      includeMedia: !skipMedia,
      includeExports: !skipExports,
    };
    add('manifest.json', Buffer.from(JSON.stringify(manifest, null, 2), 'utf8'));
  }
  for (const full of await collectFiles(source, skip)) {
    const rel = path.relative(source, full).split(path.sep).join('/');
    if (!provided && rel === 'manifest.json') continue;
    add(rel, await fs.readFile(full));
  }

  const directory = [];
  let directoryBytes = 0;
  for (const entry of central) {
    const head = Buffer.alloc(46);
    head.writeUInt32LE(CENTRAL, 0);
    head.writeUInt16LE(20, 4);
    head.writeUInt16LE(20, 6);
    head.writeUInt16LE(UTF8, 8);
    head.writeUInt16LE(DEFLATE, 10);
    head.writeUInt16LE(0, 12);
    head.writeUInt16LE(DOS_DATE, 14);
    head.writeUInt32LE(entry.crc, 16);
    head.writeUInt32LE(entry.packed, 20);
    head.writeUInt32LE(entry.size, 24);
    head.writeUInt16LE(entry.name.length, 28);
    head.writeUInt16LE(0, 30);
    head.writeUInt16LE(0, 32);
    head.writeUInt16LE(0, 34);
    head.writeUInt16LE(0, 36);
    head.writeUInt32LE(0, 38);
    head.writeUInt32LE(entry.offset, 42);
    directory.push(head, entry.name);
    directoryBytes += head.length + entry.name.length;
  }
  const end = Buffer.alloc(22);
  end.writeUInt32LE(EOCD, 0);
  end.writeUInt16LE(0, 4);
  end.writeUInt16LE(0, 6);
  end.writeUInt16LE(central.length, 8);
  end.writeUInt16LE(central.length, 10);
  end.writeUInt32LE(directoryBytes, 12);
  end.writeUInt32LE(offset, 16);
  end.writeUInt16LE(0, 20);

  await writeFile(target, Buffer.concat([...parts, ...directory, end]));
  return { ok: true, files, bytes: (await fs.stat(target)).size, path: target, raw };
}

/** Unzip into dest, refusing entries that escape it. No Python required. */
export async function unpackArchive(archive, dest) {
  const buffer = await fs.readFile(archive);
  let eocd = -1;
  const floor = Math.max(0, buffer.length - 22 - 0xffff);
  for (let index = buffer.length - 22; index >= floor; index -= 1) {
    if (buffer.readUInt32LE(index) === EOCD) {
      eocd = index;
      break;
    }
  }
  if (eocd < 0) throw new Error('zip 结束记录缺失，备份文件可能已损坏');

  const count = buffer.readUInt16LE(eocd + 10);
  if (count > 5000) throw new Error('zip 条目过多，可能是不安全的压缩文件');
  let cursor = buffer.readUInt32LE(eocd + 16);
  const root = path.resolve(dest);
  await fs.mkdir(dest, { recursive: true });
  let files = 0;
  let totalSize = 0;
  const MAX_UNPACK_BYTES = 512 * 1024 * 1024;

  for (let index = 0; index < count; index += 1) {
    if (cursor + 46 > buffer.length || buffer.readUInt32LE(cursor) !== CENTRAL) {
      throw new Error('zip 中央目录损坏');
    }
    const method = buffer.readUInt16LE(cursor + 10);
    const crc = buffer.readUInt32LE(cursor + 16);
    const packedSize = buffer.readUInt32LE(cursor + 20);
    const size = buffer.readUInt32LE(cursor + 24);
    const nameLen = buffer.readUInt16LE(cursor + 28);
    const extraLen = buffer.readUInt16LE(cursor + 30);
    const commentLen = buffer.readUInt16LE(cursor + 32);
    const localOffset = buffer.readUInt32LE(cursor + 42);
    const name = buffer.subarray(cursor + 46, cursor + 46 + nameLen).toString('utf8');
    cursor += 46 + nameLen + extraLen + commentLen;
    if (name.endsWith('/')) continue;

    if (localOffset + 30 > buffer.length || buffer.readUInt32LE(localOffset) !== LOCAL) {
      throw new Error(`zip 本地头损坏：${name}`);
    }
    const localNameLen = buffer.readUInt16LE(localOffset + 26);
    const localExtraLen = buffer.readUInt16LE(localOffset + 28);
    const start = localOffset + 30 + localNameLen + localExtraLen;
    if (size > MAX_UNPACK_BYTES) throw new Error(`zip 条目过大：${name}`);
    const packed = buffer.subarray(start, start + packedSize);
    let data;
    if (method === STORE) data = packed;
    else if (method === DEFLATE) data = inflateRawSync(packed);
    else throw new Error(`不支持的 zip 压缩方式 ${method}：${name}`);
    if (data.length !== size || crc32(data) !== crc) throw new Error(`zip 校验失败：${name}`);
    totalSize += data.length;
    if (totalSize > MAX_UNPACK_BYTES) throw new Error('zip 解压后超过 512MB，可能是不安全的压缩文件');

    const target = path.resolve(dest, name);
    if (target !== root && !target.startsWith(root + path.sep)) continue;
    await fs.mkdir(path.dirname(target), { recursive: true });
    await writeFile(target, data);
    files += 1;
  }
  return { ok: true, files, path: dest };
}

/** Zip in-memory entries ([{ name, data }]) into a Buffer. No Python required. */
export function zipEntries(entries) {
  const parts = [];
  const central = [];
  let offset = 0;
  for (const entry of entries) {
    const name = Buffer.from(entry.name, 'utf8');
    const data = Buffer.isBuffer(entry.data) ? entry.data : Buffer.from(String(entry.data ?? ''), 'utf8');
    const crc = crc32(data);
    const compressed = deflateRawSync(data, { level: 6 });
    const head = Buffer.alloc(30);
    head.writeUInt32LE(LOCAL, 0);
    head.writeUInt16LE(20, 4);
    head.writeUInt16LE(UTF8, 6);
    head.writeUInt16LE(DEFLATE, 8);
    head.writeUInt16LE(0, 10);
    head.writeUInt16LE(DOS_DATE, 12);
    head.writeUInt32LE(crc, 14);
    head.writeUInt32LE(compressed.length, 18);
    head.writeUInt32LE(data.length, 22);
    head.writeUInt16LE(name.length, 26);
    head.writeUInt16LE(0, 28);
    parts.push(head, name, compressed);
    central.push({ name, crc, packed: compressed.length, size: data.length, offset });
    offset += head.length + name.length + compressed.length;
  }
  const directory = [];
  let directoryBytes = 0;
  for (const entry of central) {
    const head = Buffer.alloc(46);
    head.writeUInt32LE(CENTRAL, 0);
    head.writeUInt16LE(20, 4);
    head.writeUInt16LE(20, 6);
    head.writeUInt16LE(UTF8, 8);
    head.writeUInt16LE(DEFLATE, 10);
    head.writeUInt16LE(0, 12);
    head.writeUInt16LE(DOS_DATE, 14);
    head.writeUInt32LE(entry.crc, 16);
    head.writeUInt32LE(entry.packed, 20);
    head.writeUInt32LE(entry.size, 24);
    head.writeUInt16LE(entry.name.length, 28);
    head.writeUInt16LE(0, 30);
    head.writeUInt16LE(0, 32);
    head.writeUInt16LE(0, 34);
    head.writeUInt16LE(0, 36);
    head.writeUInt32LE(0, 38);
    head.writeUInt32LE(entry.offset, 42);
    directory.push(head, entry.name);
    directoryBytes += head.length + entry.name.length;
  }
  const end = Buffer.alloc(22);
  end.writeUInt32LE(EOCD, 0);
  end.writeUInt16LE(0, 4);
  end.writeUInt16LE(0, 6);
  end.writeUInt16LE(central.length, 8);
  end.writeUInt16LE(central.length, 10);
  end.writeUInt32LE(directoryBytes, 12);
  end.writeUInt32LE(offset, 16);
  end.writeUInt16LE(0, 20);
  return Buffer.concat([...parts, ...directory, end]);
}

/** Read an in-memory zip Buffer into a Map<name, Buffer>. No Python required. */
export function unzipEntries(buffer) {
  const buf = Buffer.isBuffer(buffer) ? buffer : Buffer.from(buffer);
  let eocd = -1;
  const floor = Math.max(0, buf.length - 22 - 0xffff);
  for (let index = buf.length - 22; index >= floor; index -= 1) {
    if (buf.readUInt32LE(index) === EOCD) {
      eocd = index;
      break;
    }
  }
  if (eocd < 0) throw new Error('zip 结束记录缺失，文件可能已损坏');
  const count = buf.readUInt16LE(eocd + 10);
  if (count > 5000) throw new Error('zip 条目过多，可能是不安全的压缩文件');
  let cursor = buf.readUInt32LE(eocd + 16);
  const files = new Map();
  const MAX_UNPACK_BYTES = 512 * 1024 * 1024;
  let totalSize = 0;
  for (let index = 0; index < count; index += 1) {
    if (cursor + 46 > buf.length || buf.readUInt32LE(cursor) !== CENTRAL) {
      throw new Error('zip 中央目录损坏');
    }
    const method = buf.readUInt16LE(cursor + 10);
    const crc = buf.readUInt32LE(cursor + 16);
    const packedSize = buf.readUInt32LE(cursor + 20);
    const size = buf.readUInt32LE(cursor + 24);
    const nameLen = buf.readUInt16LE(cursor + 28);
    const extraLen = buf.readUInt16LE(cursor + 30);
    const commentLen = buf.readUInt16LE(cursor + 32);
    const localOffset = buf.readUInt32LE(cursor + 42);
    const name = buf.subarray(cursor + 46, cursor + 46 + nameLen).toString('utf8');
    cursor += 46 + nameLen + extraLen + commentLen;
    if (name.endsWith('/')) continue;
    if (localOffset + 30 > buf.length || buf.readUInt32LE(localOffset) !== LOCAL) {
      throw new Error(`zip 本地头损坏：${name}`);
    }
    const localNameLen = buf.readUInt16LE(localOffset + 26);
    const localExtraLen = buf.readUInt16LE(localOffset + 28);
    const start = localOffset + 30 + localNameLen + localExtraLen;
    if (size > MAX_UNPACK_BYTES) throw new Error(`zip 条目过大：${name}`);
    const packed = buf.subarray(start, start + packedSize);
    let data;
    if (method === STORE) data = packed;
    else if (method === DEFLATE) data = inflateRawSync(packed);
    else throw new Error(`不支持的 zip 压缩方式 ${method}：${name}`);
    if (data.length !== size || crc32(data) !== crc) throw new Error(`zip 校验失败：${name}`);
    totalSize += data.length;
    if (totalSize > MAX_UNPACK_BYTES) throw new Error('zip 解压后超过 512MB，可能是不安全的压缩文件');
    files.set(name, data);
  }
  return files;
}
