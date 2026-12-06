import { unzipSync, zipSync } from 'fflate';
import { extOfPath, listSkillFiles, normalizeSkillFilePath, READ_SKILL_FILE_MAX_BYTES } from './files';
import { fromSkillMd, toSkillMd } from './frontmatter';
import { getSkill } from './registry';
import { SkillSchema, type Skill, type SkillSource } from './schema';

function inferMime(path: string): string {
  const ext = extOfPath(path);
  if (ext === '.json') return 'application/json';
  if (ext === '.csv') return 'text/csv';
  if (ext === '.tsv') return 'text/tab-separated-values';
  if (ext === '.md') return 'text/markdown';
  if (ext === '.yaml' || ext === '.yml') return 'application/yaml';
  if (ext === '.png') return 'image/png';
  if (ext === '.jpg' || ext === '.jpeg') return 'image/jpeg';
  if (ext === '.webp') return 'image/webp';
  return 'text/plain';
}

async function readItemBytes(item: { path: string; bytes: Uint8Array } | File): Promise<Uint8Array> {
  if ('path' in item) return item.bytes;
  return new Uint8Array(await item.arrayBuffer());
}

export const PACKAGE_MAX_BYTES = 2 * 1024 * 1024;
export const PACKAGE_MAX_FILES = 20;

export class SkillImportError extends Error {
  public readonly code = 'import-invalid';
  public readonly reason: string;

  constructor(reason: string) {
    super(reason);
    this.name = 'SkillImportError';
    this.reason = reason;
  }
}

export interface PackageFileEntry {
  path: string;
  bytes: Uint8Array;
  mime: string;
}

export interface SkillPackage {
  skill: Skill;
  files: PackageFileEntry[];
  source: SkillSource;
}

function isTextMime(mime: string): boolean {
  return (
    mime.startsWith('text/') ||
    mime === 'application/json' ||
    mime === 'application/javascript' ||
    mime === 'image/svg+xml'
  );
}

export function decodeFileBytes(bytes: Uint8Array, mime: string): { content: string; isImage: boolean } {
  if (mime.startsWith('image/') && mime !== 'image/svg+xml') {
    let bin = '';
    for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
    const b64 = typeof btoa === 'function' ? btoa(bin) : Buffer.from(bytes).toString('base64');
    return { content: `data:${mime};base64,${b64}`, isImage: true };
  }
  if (!isTextMime(mime) && mime !== 'application/octet-stream') {
    throw new SkillImportError(`Unsupported file type: ${mime}`);
  }
  return { content: new TextDecoder().decode(bytes), isImage: false };
}

function encodeFileContent(content: string, isImage: boolean): Uint8Array {
  if (isImage && content.includes('base64,')) {
    const b64 = content.split('base64,')[1] ?? '';
    if (typeof atob === 'function') {
      const bin = atob(b64);
      const out = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
      return out;
    }
    return new Uint8Array(Buffer.from(b64, 'base64'));
  }
  return new TextEncoder().encode(content);
}

function stripCommonRoot(paths: string[]): string[] {
  const split = paths.map((p) => p.replace(/\\/g, '/').replace(/^\/+/, '').split('/'));
  if (split.length > 0 && split.every((parts) => parts.length > 1 && parts[0] === split[0][0])) {
    return split.map((parts) => parts.slice(1).join('/'));
  }
  return split.map((parts) => parts.join('/'));
}

function buildPackageFromMap(
  entries: Map<string, Uint8Array>,
  source: SkillSource,
  fallbackSlug = 'imported-skill',
): SkillPackage {
  const mdBytes = entries.get('SKILL.md');
  const metaBytes = entries.get('.rovai-skill.json');

  if (!mdBytes && !metaBytes) {
    throw new SkillImportError('Package must contain SKILL.md or a valid skill JSON.');
  }

  let parsedMeta: Partial<Skill> = {};
  if (metaBytes) {
    try {
      const raw = JSON.parse(new TextDecoder().decode(metaBytes)) as Partial<Skill>;
      if (raw && typeof raw === 'object') parsedMeta = raw;
    } catch {
      throw new SkillImportError('Invalid .rovai-skill.json metadata.');
    }
  }

  const parsedMd = mdBytes ? fromSkillMd(new TextDecoder().decode(mdBytes)) : null;
  const slugRaw = (parsedMd?.slug || parsedMeta.slug || fallbackSlug)
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/^-+|-+$/g, '') || 'imported-skill';
  const nameRaw = parsedMd?.name || parsedMeta.name || slugRaw;
  const declaredInv = parsedMd?.invocation ?? parsedMeta.invocation ?? 'both';

  const bundleFiles: PackageFileEntry[] = [];
  for (const [relPath, bytes] of entries) {
    if (relPath === 'SKILL.md' || relPath === '.rovai-skill.json' || !relPath) continue;
    let clean: string;
    try {
      clean = normalizeSkillFilePath(relPath);
    } catch (err) {
      throw new SkillImportError(err instanceof Error ? err.message : `Invalid bundle path: ${relPath}`);
    }
    if (bytes.byteLength > READ_SKILL_FILE_MAX_BYTES) {
      throw new SkillImportError(`File "${clean}" exceeds 512 KB bundle file limit.`);
    }
    const mime = inferMime(clean);
    bundleFiles.push({ path: clean, bytes, mime });
  }

  const candidate = {
    ...parsedMeta,
    id: parsedMeta.id || `skill-pkg-${slugRaw}-${Date.now()}`,
    slug: slugRaw,
    name: nameRaw,
    description: parsedMd?.description ?? parsedMeta.description ?? '',
    invocation: declaredInv,
    declaredInvocation: parsedMeta.declaredInvocation ?? declaredInv,
    kind: (parsedMd?.kind ?? parsedMeta.kind ?? 'prompt') as Skill['kind'],
    instructions: parsedMd ? parsedMd.body : parsedMeta.instructions ?? '',
    model: parsedMd?.model ?? parsedMeta.model,
    files: bundleFiles.map((f) => ({ path: f.path, size: f.bytes.byteLength, mime: f.mime })),
    source,
    builtin: false,
    scope: 'user' as const,
  };

  const validated = SkillSchema.safeParse(candidate);
  if (!validated.success) {
    throw new SkillImportError(validated.error.issues.map((i) => i.message).join('; '));
  }

  return {
    skill: validated.data,
    files: bundleFiles,
    source,
  };
}

export function isZipBuffer(bytes: Uint8Array): boolean {
  return bytes.length >= 4 && bytes[0] === 0x50 && bytes[1] === 0x4b && bytes[2] === 0x03 && bytes[3] === 0x04;
}

export function parseZipPackage(bytes: Uint8Array, source: SkillSource): SkillPackage {
  if (bytes.byteLength > PACKAGE_MAX_BYTES * 2) {
    throw new SkillImportError('Zip archive is too large.');
  }
  let count = 0;
  let totalUncompressed = 0;
  let unzipped: Record<string, Uint8Array>;
  try {
    unzipped = unzipSync(bytes, {
      filter(file) {
        if (file.name.endsWith('/')) return false;
        count += 1;
        if (count > PACKAGE_MAX_FILES + 2) {
          throw new SkillImportError(`Zip contains too many files (max ${PACKAGE_MAX_FILES}).`);
        }
        totalUncompressed += file.originalSize || 0;
        if ((file.originalSize || 0) > PACKAGE_MAX_BYTES || totalUncompressed > PACKAGE_MAX_BYTES) {
          throw new SkillImportError('Zip uncompressed size exceeds 2 MB limit (zip-bomb guard).');
        }
        return true;
      },
    });
  } catch (err) {
    if (err instanceof SkillImportError) throw err;
    throw new SkillImportError(err instanceof Error ? err.message : 'Corrupt zip archive.');
  }

  const rawNames = Object.keys(unzipped).filter((k) => !k.startsWith('__MACOSX/') && !k.endsWith('/'));
  if (rawNames.length > PACKAGE_MAX_FILES) {
    throw new SkillImportError(`Zip contains ${rawNames.length} files (max ${PACKAGE_MAX_FILES}).`);
  }
  let actualTotal = 0;
  for (const k of rawNames) {
    actualTotal += unzipped[k].byteLength;
    if (actualTotal > PACKAGE_MAX_BYTES) {
      throw new SkillImportError('Zip inflated contents exceed 2 MB limit.');
    }
  }

  const stripped = stripCommonRoot(rawNames);
  const map = new Map<string, Uint8Array>();
  for (let i = 0; i < rawNames.length; i++) {
    const cleanRel = stripped[i].replace(/\\/g, '/').replace(/^\/+/, '');
    if (!cleanRel || cleanRel.includes('..')) {
      throw new SkillImportError(`Invalid zip entry path: ${rawNames[i]}`);
    }
    map.set(cleanRel, unzipped[rawNames[i]]);
  }
  return buildPackageFromMap(map, source);
}

export async function parsePackage(
  input: string | Uint8Array | Blob | Array<{ path: string; bytes: Uint8Array } | File>,
  sourceOverride?: Partial<SkillSource>,
): Promise<SkillPackage[]> {
  const now = Date.now();
  const baseSource = (kind: SkillSource['kind']): SkillSource => ({
    kind,
    importedAt: now,
    ...sourceOverride,
  });

  if (typeof input === 'string') {
    const trimmed = input.trim();
    if (!trimmed) throw new SkillImportError('Empty skill package input.');
    if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
      let json: unknown;
      try {
        json = JSON.parse(trimmed);
      } catch {
        throw new SkillImportError('Malformed JSON skill definition.');
      }
      const list = Array.isArray(json) ? json : [json];
      if (list.length === 0) throw new SkillImportError('Empty JSON skill list.');
      return list.map((item) => {
        const rec = item as Partial<Skill>;
        const parsed = SkillSchema.safeParse({
          ...rec,
          id: rec.id || `skill-json-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          declaredInvocation: rec.declaredInvocation ?? rec.invocation ?? 'both',
          source: baseSource('file'),
          builtin: false,
          scope: 'user',
        });
        if (!parsed.success) {
          throw new SkillImportError(parsed.error.issues.map((i) => i.message).join('; '));
        }
        return { skill: parsed.data, files: [], source: parsed.data.source! };
      });
    }
    const map = new Map<string, Uint8Array>([['SKILL.md', new TextEncoder().encode(trimmed)]]);
    return [buildPackageFromMap(map, baseSource('paste'))];
  }

  if (input instanceof Uint8Array) {
    if (isZipBuffer(input)) {
      return [parseZipPackage(input, baseSource('file'))];
    }
    return parsePackage(new TextDecoder().decode(input), sourceOverride);
  }

  if (typeof Blob !== 'undefined' && input instanceof Blob) {
    const buf = new Uint8Array(await input.arrayBuffer());
    return parsePackage(buf, sourceOverride);
  }

  if (Array.isArray(input)) {
    if (input.length === 0) throw new SkillImportError('No files selected.');
    if (input.length === 1) {
      const first = input[0];
      const name = 'name' in first ? first.name : first.path;
      const bytes = await readItemBytes(first);
      if (name.toLowerCase().endsWith('.zip') || isZipBuffer(bytes)) {
        return [parseZipPackage(bytes, baseSource('file'))];
      }
      if (name.toLowerCase().endsWith('.json')) {
        return parsePackage(new TextDecoder().decode(bytes), { kind: 'file', ...sourceOverride });
      }
    }
    if (input.length > PACKAGE_MAX_FILES) {
      throw new SkillImportError(`Too many files (${input.length}, max ${PACKAGE_MAX_FILES}).`);
    }
    const rawPaths = input.map((item) =>
      'webkitRelativePath' in item && (item as File).webkitRelativePath
        ? (item as File).webkitRelativePath
        : 'path' in item
          ? item.path
          : (item as File).name,
    );
    const stripped = stripCommonRoot(rawPaths);
    const map = new Map<string, Uint8Array>();
    let total = 0;
    for (let i = 0; i < input.length; i++) {
      const bytes = await readItemBytes(input[i]);
      total += bytes.byteLength;
      if (total > PACKAGE_MAX_BYTES) {
        throw new SkillImportError('Selected files exceed 2 MB package cap.');
      }
      map.set(stripped[i], bytes);
    }
    return [buildPackageFromMap(map, baseSource('file'))];
  }

  throw new SkillImportError('Unsupported package input.');
}

export function exportSkillMd(skill: Skill): string {
  return toSkillMd(skill);
}

export async function exportZip(skillId: string): Promise<Blob> {
  const skill = await getSkill(skillId);
  if (!skill) throw new SkillImportError(`Skill not found: ${skillId}`);
  const fileRecs = await listSkillFiles(skill.id);
  const root = skill.slug || 'skill';
  const archive: Record<string, Uint8Array> = {};
  archive[`${root}/SKILL.md`] = new TextEncoder().encode(toSkillMd(skill));
  archive[`${root}/.rovai-skill.json`] = new TextEncoder().encode(JSON.stringify(skill, null, 2));
  for (const f of fileRecs) {
    archive[`${root}/${f.path}`] = encodeFileContent(f.content, f.isImage);
  }
  const zipped = zipSync(archive);
  const copy = new Uint8Array(zipped.byteLength);
  copy.set(zipped);
  return new Blob([copy], { type: 'application/zip' });
}
