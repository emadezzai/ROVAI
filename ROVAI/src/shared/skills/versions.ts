import { idbDelete, idbGet, idbGetAllByIndex, idbPut, STORES } from '../storage/idb';
import { listSkillFiles } from './files';
import type { Skill, SkillStep } from './schema';

export type SkillVersionSource = 'init' | 'edit' | 'import' | 'record' | 'restore';

export interface SkillVersionRecord {
  id: string;
  skillId: string;
  version: number;
  source: SkillVersionSource;
  summary: string;
  createdAt: number;
  snapshot: Skill;
  fileHashes: Record<string, string>;
}

export interface FieldDiffRow {
  field: string;
  before: string;
  after: string;
}

export interface StepDiffRow {
  index: number;
  status: 'same' | 'changed' | 'added' | 'removed';
  before?: string;
  after?: string;
}

export interface FileDiffRow {
  path: string;
  status: 'same' | 'changed' | 'added' | 'removed';
}

export interface VersionCompareResult {
  fromVersion: number;
  toVersion: number;
  fieldDiffs: FieldDiffRow[];
  stepDiffs: StepDiffRow[];
  fileDiffs: FileDiffRow[];
}

const MAX_VERSIONS_PER_SKILL = 50;

export async function sha256Hex(text: string): Promise<string> {
  const bytes = new TextEncoder().encode(text);
  if (typeof crypto !== 'undefined' && crypto.subtle?.digest) {
    const hash = await crypto.subtle.digest('SHA-256', bytes);
    return Array.from(new Uint8Array(hash))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }
  let h = 2166136261;
  for (let i = 0; i < bytes.length; i++) {
    h ^= bytes[i];
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(16).padStart(8, '0');
}

function summarizeChanges(prev: Skill | null | undefined, next: Skill): string {
  if (!prev) return 'Initial version';
  const changed: string[] = [];
  const fields: Array<keyof Skill> = [
    'name',
    'description',
    'invocation',
    'kind',
    'instructions',
    'allowedTools',
    'steps',
    'matches',
    'excludeMatches',
    'surfaces',
    'requires',
    'output',
    'files',
    'enabled',
    'model',
  ];
  for (const f of fields) {
    if (JSON.stringify(prev[f] ?? null) !== JSON.stringify(next[f] ?? null)) {
      changed.push(String(f));
    }
  }
  return changed.length > 0 ? `Updated ${changed.slice(0, 4).join(', ')}${changed.length > 4 ? ` (+${changed.length - 4})` : ''}` : 'Saved';
}

async function computeFileHashes(skillId: string): Promise<Record<string, string>> {
  const files = await listSkillFiles(skillId).catch(() => []);
  const hashes: Record<string, string> = {};
  for (const f of files) {
    hashes[f.path] = await sha256Hex(f.content);
  }
  return hashes;
}

export async function listVersions(skillId: string): Promise<SkillVersionRecord[]> {
  if (!skillId) return [];
  const rows = await idbGetAllByIndex<SkillVersionRecord>(STORES.skillVersions, 'skillId', skillId).catch(() => []);
  return rows.sort((a, b) => b.version - a.version);
}

export async function latestVersionNumber(skillId: string): Promise<number> {
  const all = await listVersions(skillId);
  return all[0]?.version ?? 1;
}

export async function getVersion(skillId: string, version: number): Promise<SkillVersionRecord | null> {
  if (!skillId) return null;
  return idbGet<SkillVersionRecord>(STORES.skillVersions, `${skillId}:${version}`).catch(() => null);
}

async function enforceVersionCap(skillId: string): Promise<void> {
  const all = await listVersions(skillId);
  if (all.length <= MAX_VERSIONS_PER_SKILL) return;
  // Sort ascending; never delete version 1 (immutable baseline)
  const candidates = [...all].sort((a, b) => a.version - b.version).filter((v) => v.version !== 1);
  let overflow = all.length - MAX_VERSIONS_PER_SKILL;
  for (const old of candidates) {
    if (overflow <= 0) break;
    await idbDelete(STORES.skillVersions, old.id).catch(() => {});
    overflow -= 1;
  }
}

export async function recordSkillVersion(
  next: Skill,
  prev?: Skill | null,
  source: SkillVersionSource = prev ? 'edit' : 'init',
  explicitSummary?: string,
): Promise<SkillVersionRecord> {
  const existing = await listVersions(next.id);
  const nextNum = (existing[0]?.version ?? 0) + 1;
  const resolvedSource: SkillVersionSource = existing.length === 0 && source === 'edit' ? 'init' : source;
  const fileHashes = await computeFileHashes(next.id);

  const rec: SkillVersionRecord = {
    id: `${next.id}:${nextNum}`,
    skillId: next.id,
    version: nextNum,
    source: resolvedSource,
    summary: explicitSummary || summarizeChanges(prev, next),
    createdAt: next.updatedAt || Date.now(),
    snapshot: structuredClone(next),
    fileHashes,
  };
  await idbPut(STORES.skillVersions, rec).catch(() => {});
  await enforceVersionCap(next.id);
  return rec;
}

export async function ensureInitialVersion(skill: Skill): Promise<SkillVersionRecord[]> {
  const existing = await listVersions(skill.id);
  if (existing.length > 0) return existing;
  const v1 = await recordSkillVersion(skill, null, 'init', 'Initial snapshot');
  return [v1];
}

function fmtVal(v: unknown): string {
  if (v === undefined || v === null) return '';
  if (typeof v === 'string') return v;
  return JSON.stringify(v);
}

export function compareVersions(a: SkillVersionRecord, b: SkillVersionRecord): VersionCompareResult {
  const fieldDiffs: FieldDiffRow[] = [];
  const inspectedFields: Array<keyof Skill> = [
    'name',
    'description',
    'invocation',
    'kind',
    'instructions',
    'allowedTools',
    'matches',
    'excludeMatches',
    'model',
    'output',
    'requires',
    'enabled',
  ];
  for (const field of inspectedFields) {
    const before = fmtVal(a.snapshot[field]);
    const after = fmtVal(b.snapshot[field]);
    if (before !== after) {
      fieldDiffs.push({ field: String(field), before, after });
    }
  }

  const stepsA: SkillStep[] = a.snapshot.steps ?? [];
  const stepsB: SkillStep[] = b.snapshot.steps ?? [];
  const maxSteps = Math.max(stepsA.length, stepsB.length);
  const stepDiffs: StepDiffRow[] = [];
  for (let i = 0; i < maxSteps; i++) {
    const sa = stepsA[i];
    const sb = stepsB[i];
    const saTxt = sa ? `${sa.type}: ${sa.instruction}` : undefined;
    const sbTxt = sb ? `${sb.type}: ${sb.instruction}` : undefined;
    if (!sa && sb) {
      stepDiffs.push({ index: i, status: 'added', after: sbTxt });
    } else if (sa && !sb) {
      stepDiffs.push({ index: i, status: 'removed', before: saTxt });
    } else if (saTxt !== sbTxt) {
      stepDiffs.push({ index: i, status: 'changed', before: saTxt, after: sbTxt });
    } else {
      stepDiffs.push({ index: i, status: 'same', before: saTxt, after: sbTxt });
    }
  }

  const allPaths = Array.from(
    new Set([...Object.keys(a.fileHashes || {}), ...Object.keys(b.fileHashes || {})]),
  ).sort();
  const fileDiffs: FileDiffRow[] = allPaths.map((path) => {
    const ha = a.fileHashes?.[path];
    const hb = b.fileHashes?.[path];
    if (!ha && hb) return { path, status: 'added' };
    if (ha && !hb) return { path, status: 'removed' };
    if (ha !== hb) return { path, status: 'changed' };
    return { path, status: 'same' };
  });

  return { fromVersion: a.version, toVersion: b.version, fieldDiffs, stepDiffs, fileDiffs };
}

export async function restoreVersion(skillId: string, version: number): Promise<Skill | null> {
  const target = await getVersion(skillId, version);
  if (!target) return null;
  const { saveSkill } = await import('./registry');
  const snap = target.snapshot;
  return saveSkill(
    {
      ...snap,
      id: skillId,
      slug: snap.slug,
      name: snap.name,
    },
    { source: 'restore', summary: `Restored from v${version}` },
  );
}
