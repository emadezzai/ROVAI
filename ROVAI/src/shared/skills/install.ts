import { capabilities } from './capabilities';
import { deleteAllSkillFiles, listSkillFiles, putSkillFile } from './files';
import { isImportDisabledByPolicy } from './fetch-package';
import { SkillImportError, type PackageFileEntry, type SkillPackage } from './package';
import { getSkill, listSkills, saveSkill } from './registry';
import type { Skill, SkillFileRef } from './schema';

export const PENDING_REVIEW_STORAGE_KEY = 'skills.pendingReview';

export interface PendingReviewEntry {
  id: string;
  slug: string;
  name: string;
  skill: Skill;
  filePaths: string[];
  receivedAt: number;
}

export async function findClash(slug: string): Promise<Skill | null> {
  const all = await listSkills();
  return all.find((s) => s.slug === slug) ?? null;
}

async function nextCopySlug(baseSlug: string, all: Skill[]): Promise<string> {
  const taken = new Set(all.map((s) => s.slug));
  let n = 2;
  let candidate = `${baseSlug}-${n}`;
  while (taken.has(candidate) || candidate.length > 32) {
    n += 1;
    const suffix = `-${n}`;
    candidate = `${baseSlug.slice(0, 32 - suffix.length)}${suffix}`;
  }
  return candidate;
}

export async function installPackage(
  pkg: SkillPackage,
  opts: { as?: 'new' | 'copy' | 'replace'; reviewed?: string[] } = {},
): Promise<Skill> {
  if (await isImportDisabledByPolicy()) {
    throw new SkillImportError('Skill importing is disabled by organization policy.');
  }

  const all = await listSkills();
  const clash = all.find((s) => s.slug === pkg.skill.slug) ?? null;
  let slug = pkg.skill.slug;
  let targetId = pkg.skill.id;

  if (clash) {
    if (opts.as === 'replace') {
      targetId = clash.id;
      slug = clash.slug;
    } else if (opts.as === 'copy' || !opts.as) {
      slug = await nextCopySlug(pkg.skill.slug, all);
      targetId = `skill-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    }
  } else {
    // Ensure a unique id when installing a new skill
    if (all.some((s) => s.id === targetId)) {
      targetId = `skill-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    }
  }

  const fileRefs: SkillFileRef[] = [];
  if (opts.as === 'replace' && clash) {
    await deleteAllSkillFiles(targetId).catch(() => {});
  }
  for (const f of pkg.files) {
    const ref = await putSkillFile(targetId, f.path, { bytes: f.bytes });
    fileRefs.push(ref);
  }

  const declared = pkg.skill.declaredInvocation ?? pkg.skill.invocation ?? 'both';
  const reviewedIds = opts.reviewed ?? capabilities(pkg).map((c) => c.id);

  const saved = await saveSkill(
    {
      ...pkg.skill,
      id: targetId,
      slug,
      invocation: 'user', // Trust gate: imported skills start user-only until first manual run
      declaredInvocation: declared,
      files: fileRefs,
      source: pkg.source,
      reviewedCapabilities: reviewedIds,
      builtin: false,
      enabled: true,
    },
    { source: 'import', summary: `Imported (${pkg.source.kind})` },
  );

  return saved;
}

/**
 * Promotes an imported skill from `invocation: 'user'` back to its declaredInvocation
 * (`both` or `agent`) after the user explicitly runs it manually (`by: 'user'`).
 */
export async function promoteTrustedSkillOnManualRun(idOrSlug: string): Promise<void> {
  const s = await getSkill(idOrSlug).catch(() => null);
  if (!s) return;
  if (s.invocation === 'user' && s.declaredInvocation && s.declaredInvocation !== 'user') {
    await saveSkill({
      ...s,
      invocation: s.declaredInvocation,
    }).catch(() => {});
  }
}

export async function listPendingReview(): Promise<PendingReviewEntry[]> {
  if (typeof chrome === 'undefined' || !chrome.storage?.local) return [];
  const data = (await chrome.storage.local.get(PENDING_REVIEW_STORAGE_KEY)) as Record<string, unknown>;
  const list = data?.[PENDING_REVIEW_STORAGE_KEY];
  return Array.isArray(list) ? (list as PendingReviewEntry[]) : [];
}

export async function queuePendingReview(entry: PendingReviewEntry): Promise<void> {
  if (typeof chrome === 'undefined' || !chrome.storage?.local) return;
  const current = (await listPendingReview()).filter((p) => p.id !== entry.id);
  current.push(entry);
  await chrome.storage.local.set({ [PENDING_REVIEW_STORAGE_KEY]: current });
}

export async function dismissPendingReview(id: string): Promise<void> {
  await deleteAllSkillFiles(`pending:${id}`).catch(() => {});
  if (typeof chrome === 'undefined' || !chrome.storage?.local) return;
  const current = (await listPendingReview()).filter((p) => p.id !== id);
  await chrome.storage.local.set({ [PENDING_REVIEW_STORAGE_KEY]: current });
}

export async function loadPendingReviewPackage(entry: PendingReviewEntry): Promise<SkillPackage> {
  const recs = await listSkillFiles(`pending:${entry.id}`).catch(() => []);
  const enc = new TextEncoder();
  const files: PackageFileEntry[] = recs.map((r) => ({
    path: r.path,
    bytes: enc.encode(r.content),
    mime: r.mime,
  }));
  return {
    skill: entry.skill,
    files,
    source: entry.skill.source ?? { kind: 'sync', importedAt: entry.receivedAt },
  };
}
