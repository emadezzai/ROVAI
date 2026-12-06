import {
  idbDelete,
  idbDeleteByIndex,
  idbGet,
  idbGetAllByIndex,
  idbPut,
  STORES,
} from '../storage/idb';
import { SKILL_LIMITS } from './limits';
import { SkillValidationError } from './registry';
import type { Skill, SkillFileRef } from './schema';

export const ALLOWED_TEXT_EXT = ['.md', '.txt', '.csv', '.json', '.tsv', '.yaml', '.yml'] as const;
export const ALLOWED_IMAGE_EXT = ['.png', '.jpg', '.jpeg', '.webp'] as const;
export const ALLOWED_EXT = [...ALLOWED_TEXT_EXT, ...ALLOWED_IMAGE_EXT] as const;
export const READ_SKILL_FILE_MAX_BYTES = 200 * 1024;

export interface SkillFileRecord {
  id: string;
  skillId: string;
  path: string;
  mime: string;
  size: number;
  content: string;
  isImage: boolean;
  updatedAt: number;
}

export function extOfPath(path: string): string {
  const clean = path.toLowerCase();
  const dot = clean.lastIndexOf('.');
  return dot >= 0 ? clean.slice(dot) : '';
}

export function normalizeSkillFilePath(raw: string): string {
  const s = String(raw || '').trim();
  if (!s) {
    throw new SkillValidationError('File path cannot be empty (reason: path).', 'files');
  }
  if (s.length > 120) {
    throw new SkillValidationError('File path exceeds 120 characters (reason: path).', 'files');
  }
  if (s.startsWith('/') || s.includes('\\') || s.includes('%')) {
    throw new SkillValidationError(`Invalid bundle file path "${s}" (reason: path).`, 'files');
  }
  if (s.includes('..') || s.split('/').some((seg) => !seg || seg === '.' || seg === '..')) {
    throw new SkillValidationError(`Path traversal is not allowed in "${s}" (reason: path).`, 'files');
  }
  if (!/^[a-z0-9._/-]+$/i.test(s)) {
    throw new SkillValidationError(
      `File path "${s}" may only use letters, digits, ., _, -, and / (reason: path).`,
      'files',
    );
  }
  return s;
}

function sniffImageMime(bytes: Uint8Array, ext: string): string | null {
  if (
    ext === '.png' &&
    bytes.length >= 8 &&
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47
  ) {
    return 'image/png';
  }
  if (
    (ext === '.jpg' || ext === '.jpeg') &&
    bytes.length >= 3 &&
    bytes[0] === 0xff &&
    bytes[1] === 0xd8 &&
    bytes[2] === 0xff
  ) {
    return 'image/jpeg';
  }
  if (
    ext === '.webp' &&
    bytes.length >= 12 &&
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  ) {
    return 'image/webp';
  }
  return null;
}

function bytesToBase64(bytes: Uint8Array): string {
  let bin = '';
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return btoa(bin);
}

function defaultTextMime(ext: string): string {
  if (ext === '.json') return 'application/json';
  if (ext === '.csv') return 'text/csv';
  if (ext === '.tsv') return 'text/tab-separated-values';
  if (ext === '.md') return 'text/markdown';
  return 'text/plain';
}

export async function listSkillFiles(skillId: string): Promise<SkillFileRecord[]> {
  if (!skillId) return [];
  try {
    const rows = await idbGetAllByIndex<SkillFileRecord>(STORES.skillFiles, 'skillId', skillId);
    return rows.sort((a, b) => a.path.localeCompare(b.path));
  } catch {
    return [];
  }
}

export async function getSkillFile(skillId: string, path: string): Promise<SkillFileRecord | null> {
  if (!skillId) return null;
  const clean = normalizeSkillFilePath(path);
  return idbGet<SkillFileRecord>(STORES.skillFiles, `${skillId}:${clean}`);
}

export async function putSkillFile(
  skillId: string,
  rawPath: string,
  input: string | { text?: string; bytes?: Uint8Array; file?: { arrayBuffer(): Promise<ArrayBuffer>; text(): Promise<string>; type?: string; size?: number } },
): Promise<SkillFileRef> {
  const path = normalizeSkillFilePath(rawPath);
  const ext = extOfPath(path);
  const isText = (ALLOWED_TEXT_EXT as readonly string[]).includes(ext);
  const isImage = (ALLOWED_IMAGE_EXT as readonly string[]).includes(ext);
  if (!isText && !isImage) {
    throw new SkillValidationError(
      `File type "${ext || 'unknown'}" is not allowed (reason: type). Allowed: ${ALLOWED_EXT.join(', ')}.`,
      'files',
    );
  }

  let content = '';
  let size = 0;
  let mime = defaultTextMime(ext);

  if (typeof input === 'string') {
    if (isImage) {
      throw new SkillValidationError('Image files require binary image bytes (reason: type).', 'files');
    }
    content = input;
    size = new TextEncoder().encode(input).byteLength;
  } else if (input.text !== undefined) {
    if (isImage) {
      throw new SkillValidationError('Image files require binary image bytes (reason: type).', 'files');
    }
    content = input.text;
    size = new TextEncoder().encode(input.text).byteLength;
  } else {
    const fileObj = input.file;
    let rawBytes: Uint8Array;
    if (input.bytes) {
      rawBytes = input.bytes;
    } else if (fileObj && typeof fileObj.arrayBuffer === 'function') {
      rawBytes = new Uint8Array(await fileObj.arrayBuffer());
    } else if (fileObj && typeof fileObj.text === 'function') {
      rawBytes = new TextEncoder().encode(await fileObj.text());
    } else {
      rawBytes = new Uint8Array(0);
    }
    size = rawBytes.byteLength;
    if (isImage) {
      const sniffed = sniffImageMime(rawBytes, ext);
      if (!sniffed) {
        throw new SkillValidationError(
          `File "${path}" is not a valid ${ext.slice(1).toUpperCase()} image (reason: type).`,
          'files',
        );
      }
      mime = sniffed;
      content = `data:${sniffed};base64,${bytesToBase64(rawBytes)}`;
    } else {
      content =
        fileObj && typeof fileObj.text === 'function'
          ? await fileObj.text()
          : new TextDecoder().decode(rawBytes);
    }
  }

  if (size > SKILL_LIMITS.FILES_MAX_BYTES) {
    throw new SkillValidationError(
      `File "${path}" exceeds the 2 MB bundle limit (reason: size).`,
      'files',
    );
  }

  const existing = await listSkillFiles(skillId);
  const replacing = existing.find((f) => f.path === path);
  if (!replacing && existing.length >= SKILL_LIMITS.FILES_MAX) {
    throw new SkillValidationError(
      `A skill can attach at most ${SKILL_LIMITS.FILES_MAX} files (reason: count).`,
      'files',
    );
  }
  const totalOtherBytes = existing
    .filter((f) => f.path !== path)
    .reduce((acc, f) => acc + f.size, 0);
  if (totalOtherBytes + size > SKILL_LIMITS.FILES_MAX_BYTES) {
    throw new SkillValidationError(
      `Total bundle files for this skill exceed 2 MB (reason: size).`,
      'files',
    );
  }

  const rec: SkillFileRecord = {
    id: `${skillId}:${path}`,
    skillId,
    path,
    mime,
    size,
    content,
    isImage,
    updatedAt: Date.now(),
  };

  try {
    await idbPut(STORES.skillFiles, rec);
  } catch (err) {
    const name = (err as { name?: string })?.name || '';
    if (name === 'QuotaExceededError') {
      throw new SkillValidationError(
        'Browser storage quota exceeded while saving file (reason: storage).',
        'files',
      );
    }
    throw err;
  }

  return { path: rec.path, size: rec.size, mime: rec.mime };
}

export async function deleteSkillFile(skillId: string, path: string): Promise<void> {
  const clean = normalizeSkillFilePath(path);
  await idbDelete(STORES.skillFiles, `${skillId}:${clean}`).catch(() => {});
}

export async function renameSkillFile(
  skillId: string,
  oldPath: string,
  newPath: string,
): Promise<SkillFileRef> {
  const existing = await getSkillFile(skillId, oldPath);
  if (!existing) {
    throw new SkillValidationError(`File not found: ${oldPath} (reason: path).`, 'files');
  }
  const cleanNew = normalizeSkillFilePath(newPath);
  if (cleanNew === existing.path) {
    return { path: existing.path, size: existing.size, mime: existing.mime };
  }
  const nextExt = extOfPath(cleanNew);
  if (!(ALLOWED_EXT as readonly string[]).includes(nextExt)) {
    throw new SkillValidationError(`Unsupported extension "${nextExt}" (reason: type).`, 'files');
  }
  const renamed: SkillFileRecord = {
    ...existing,
    id: `${skillId}:${cleanNew}`,
    path: cleanNew,
    updatedAt: Date.now(),
  };
  await idbPut(STORES.skillFiles, renamed);
  await idbDelete(STORES.skillFiles, existing.id);
  return { path: renamed.path, size: renamed.size, mime: renamed.mime };
}

export async function deleteAllSkillFiles(skillId: string): Promise<void> {
  if (!skillId) return;
  try {
    await idbDeleteByIndex(STORES.skillFiles, 'skillId', skillId);
  } catch {
    /* ignore */
  }
}

/** Finds relative file references in skill instructions that do not exist in skill.files. */
export function brokenRefs(skill: Pick<Skill, 'instructions' | 'files'>): string[] {
  const text = skill.instructions || '';
  const attached = new Set((skill.files ?? []).map((f) => f.path));
  const candidateRe = /(?:`|\b)((?:references|examples|assets)\/[a-z0-9._/-]+|\b[a-z0-9._/-]+\.(?:md|txt|csv|json|tsv|ya?ml|png|jpe?g|webp))(?=`|[\s),;:'"]|$)/gi;
  const missing = new Set<string>();
  let m: RegExpExecArray | null;
  while ((m = candidateRe.exec(text)) !== null) {
    const p = m[1].trim();
    if (!p || p.startsWith('http') || p === 'SKILL.md') continue;
    if (!attached.has(p)) missing.add(p);
  }
  return [...missing];
}
