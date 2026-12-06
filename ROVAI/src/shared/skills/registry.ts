import { idbGetAll, idbPut, idbDelete, idbGet, STORES } from '../storage/idb';
import { SkillSchema, type Skill } from './schema';
import { SKILL_LIMITS } from './limits';
import { iconKey } from './icons';
import { compilePattern } from './match';
import { BUILTIN_SKILLS } from './builtins';
import { syncSurfaceOrderAndCache } from './surfaces';
import { deleteAllSkillFiles } from './files';
import { prepareSavedWorkflowSteps } from './template';
import { validateOutputDef } from './output';
import { recordSkillVersion, type SkillVersionSource } from './versions';

export type { Skill, SkillInvocation, SkillStep } from './schema';
export { SkillSchema } from './schema';

export class SkillValidationError extends Error {
  public readonly code = 'skill-invalid';
  public readonly field: string;

  constructor(message: string, field: string) {
    super(message);
    this.name = 'SkillValidationError';
    this.field = field;
  }
}

async function storedSkills(): Promise<Skill[]> {
  try {
    const raw = await idbGetAll<unknown>(STORES.skills);
    const out: Skill[] = [];
    for (const r of raw) {
      const parsed = SkillSchema.safeParse(r);
      if (parsed.success) out.push(parsed.data);
    }
    return out;
  } catch {
    return [];
  }
}

/**
 * Built-ins plus the user's own skills. A stored skill with the same slug as a
 * built-in replaces it (that's how "edit a built-in" works).
 */
export async function listSkills(): Promise<Skill[]> {
  const bySlug = new Map<string, Skill>();
  for (const s of BUILTIN_SKILLS) bySlug.set(s.slug, s);
  for (const s of await storedSkills()) bySlug.set(s.slug, s);
  return [...bySlug.values()].sort((a, b) => {
    if (a.builtin !== b.builtin) return a.builtin ? -1 : 1;
    return a.name.localeCompare(b.name);
  });
}

export async function getSkill(idOrSlug: string): Promise<Skill | null> {
  if (!idOrSlug) return null;
  const all = await listSkills();
  return all.find((s) => s.id === idOrSlug || s.slug === idOrSlug) ?? null;
}

function notifySkillsChanged(): void {
  if (typeof chrome === 'undefined' || !chrome.runtime?.sendMessage) return;
  try {
    const p = chrome.runtime.sendMessage({ type: 'SKILLS_CHANGED' });
    if (p && typeof (p as Promise<unknown>).catch === 'function') {
      (p as Promise<unknown>).catch(() => {});
    }
  } catch {
    /* ignore in non-extension test envs */
  }
}

/** Create or update a skill. Returns the validated record. */
export async function saveSkill(
  input: Partial<Skill> & { slug: string; name: string },
  opts?: { source?: SkillVersionSource; summary?: string },
): Promise<Skill> {
  const now = Date.now();
  const existing = input.id ? await idbGet<Skill>(STORES.skills, input.id) : null;
  const invocation = input.invocation ?? existing?.invocation ?? 'both';
  const description = input.description ?? existing?.description ?? '';
  if (invocation !== 'user' && description.trim().length < SKILL_LIMITS.DESCRIPTION_MIN_AGENT) {
    throw new SkillValidationError(
      `Description must be at least ${SKILL_LIMITS.DESCRIPTION_MIN_AGENT} characters when the agent can run this skill, or set it to "Only you".`,
      'description',
    );
  }
  const matchesList = input.matches ?? existing?.matches ?? [];
  for (let i = 0; i < matchesList.length; i++) {
    const checked = compilePattern(matchesList[i]);
    if (!checked.ok) {
      throw new SkillValidationError(checked.error, `matches[${i}]`);
    }
  }
  const excludeList = input.excludeMatches ?? existing?.excludeMatches ?? [];
  for (let i = 0; i < excludeList.length; i++) {
    const checked = compilePattern(excludeList[i]);
    if (!checked.ok) {
      throw new SkillValidationError(checked.error, `excludeMatches[${i}]`);
    }
  }
  const resolvedId =
    input.id ||
    existing?.id ||
    (BUILTIN_SKILLS.some((b) => b.slug === input.slug)
      ? `builtin:${input.slug}` // editing a built-in keeps its id so it overrides
      : `skill-${now}-${Math.random().toString(36).slice(2, 7)}`);

  const merged = SkillSchema.parse({
    ...existing,
    ...input,
    icon: iconKey(input.icon ?? existing?.icon),
    invocation,
    id: resolvedId,
    createdAt: existing?.createdAt || now,
    updatedAt: now,
    scope: 'user',
  });

  if (merged.kind === 'workflow') {
    const wfCheck = prepareSavedWorkflowSteps(merged.steps, merged.args);
    if (!wfCheck.ok) {
      throw new SkillValidationError(wfCheck.error, 'steps');
    }
    merged.steps = wfCheck.steps;
  }

  if (merged.output) {
    const outErr = validateOutputDef(merged.output);
    if (outErr) {
      throw new SkillValidationError(outErr, 'output');
    }
  }

  const s = merged.surfaces;
  const anyUserSurface =
    s.contextMenu.length > 0 || s.inline || s.ntp || s.slot != null;
  if (invocation === 'agent' && anyUserSurface) {
    throw new SkillValidationError(
      'Skills set to "Only the agent" cannot be enabled on user launch surfaces.',
      'surfaces',
    );
  }

  const others = (await listSkills()).filter((o) => o.id !== merged.id && o.slug !== merged.slug);
  if (merged.enabled && s.inline) {
    const inlineCount = others.filter((o) => o.enabled && o.surfaces?.inline).length;
    if (inlineCount >= SKILL_LIMITS.SURFACE_INLINE_MAX) {
      throw new SkillValidationError(
        `You can pin at most ${SKILL_LIMITS.SURFACE_INLINE_MAX} skills on the inline selection toolbar.`,
        'surfaces.inline',
      );
    }
  }
  if (merged.enabled && s.ntp) {
    const ntpCount = others.filter((o) => o.enabled && o.surfaces?.ntp).length;
    if (ntpCount >= SKILL_LIMITS.SURFACE_NTP_MAX) {
      throw new SkillValidationError(
        `You can pin at most ${SKILL_LIMITS.SURFACE_NTP_MAX} skills on the New Tab page.`,
        'surfaces.ntp',
      );
    }
  }
  if (s.slot != null) {
    const clash = others.find((o) => o.surfaces?.slot === s.slot);
    if (clash) {
      throw new SkillValidationError(
        `Shortcut slot ${s.slot} is already assigned to "${clash.name}".`,
        'surfaces.slot',
      );
    }
  }

  await idbPut(STORES.skills, merged);
  await recordSkillVersion(merged, existing, opts?.source ?? (existing ? 'edit' : 'init'), opts?.summary).catch(() => {});
  const allAfter = await listSkills();
  await syncSurfaceOrderAndCache(allAfter, merged);
  notifySkillsChanged();
  return merged;
}

export async function setSkillEnabled(idOrSlug: string, enabled: boolean): Promise<void> {
  const s = await getSkill(idOrSlug);
  if (!s) return;
  await saveSkill({ ...s, enabled });
}

export async function deleteSkill(id: string): Promise<void> {
  await deleteAllSkillFiles(id);
  await idbDelete(STORES.skills, id).catch(() => {});
  const allAfter = await listSkills();
  await syncSurfaceOrderAndCache(allAfter);
  notifySkillsChanged();
}

/** Raw stored skills (no built-ins) — used by folder sync. */
export async function exportStoredSkills(): Promise<Skill[]> {
  return storedSkills();
}

export async function importSkill(skill: Skill): Promise<void> {
  const parsed = SkillSchema.safeParse(skill);
  if (parsed.success) await idbPut(STORES.skills, parsed.data);
}

/** Apply a skill to a chat turn: fold in its prompt, tools and model. */
export function applySkill(
  skill: Skill,
  base: { systemPrompt: string; question: string; tools: { name: string }[]; model: string },
  args?: Record<string, string>,
): { systemPrompt: string; question: string; tools: { name: string }[]; model: string } {
  let question = base.question;
  if (skill.userTemplate && /\{\{\s*input\s*\}\}/.test(skill.userTemplate)) {
    question = skill.userTemplate.replace(/\{\{\s*input\s*\}\}/g, base.question);
  }
  let filled = skill.instructions;
  for (const a of skill.args || []) {
    filled = filled.replace(new RegExp(`\\{\\{\\s*${a.name}\\s*\\}\\}`, 'g'), args?.[a.name] ?? '');
  }
  const systemPrompt = `## Active skill: ${skill.name}\n${filled}\n\n${base.systemPrompt}`;
  const tools =
    skill.kind === 'tools' && skill.allowedTools?.length
      ? base.tools.filter((t) => skill.allowedTools!.includes(t.name))
      : base.tools;
  return { systemPrompt, question, tools, model: skill.model || base.model };
}
