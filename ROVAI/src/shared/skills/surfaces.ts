import type { Skill, SkillSurfaces } from './schema';
import { SKILL_LIMITS } from './limits';
import { isHiddenOffSite, siteRank } from './match';

export const SURFACE_ORDER_KEY = 'skills.surfaceOrder';
export const SURFACE_CACHE_KEY = 'skills.surfaceCache';

export interface SurfaceOrder {
  inline: string[];
  ntp: string[];
}

export interface SurfaceSkillSummary {
  id: string;
  slug: string;
  name: string;
  description: string;
  invocation: Skill['invocation'];
  enabled: boolean;
  matches: string[];
  excludeMatches: string[];
  siteOnly: boolean;
  surfaces: SkillSurfaces;
}

export async function readSurfaceOrder(): Promise<SurfaceOrder> {
  if (typeof chrome === 'undefined' || !chrome.storage?.local) {
    return { inline: [], ntp: [] };
  }
  try {
    const res = await chrome.storage.local.get(SURFACE_ORDER_KEY);
    const raw = res?.[SURFACE_ORDER_KEY] as Partial<SurfaceOrder> | undefined;
    return {
      inline: Array.isArray(raw?.inline) ? raw.inline.filter((x): x is string => typeof x === 'string') : [],
      ntp: Array.isArray(raw?.ntp) ? raw.ntp.filter((x): x is string => typeof x === 'string') : [],
    };
  } catch {
    return { inline: [], ntp: [] };
  }
}

export async function writeSurfaceOrder(order: SurfaceOrder): Promise<void> {
  if (typeof chrome === 'undefined' || !chrome.storage?.local) return;
  try {
    await chrome.storage.local.set({
      [SURFACE_ORDER_KEY]: {
        inline: order.inline.slice(0, SKILL_LIMITS.SURFACE_INLINE_MAX),
        ntp: order.ntp.slice(0, SKILL_LIMITS.SURFACE_NTP_MAX),
      },
    });
  } catch {
    /* ignore storage unavailable */
  }
}

export async function syncSurfaceOrderAndCache(allSkills: Skill[], updated?: Skill): Promise<void> {
  const order = await readSurfaceOrder();
  const nextOrder: SurfaceOrder = {
    inline: order.inline.filter((id) => allSkills.some((s) => s.id === id && s.enabled && s.surfaces?.inline)),
    ntp: order.ntp.filter((id) => allSkills.some((s) => s.id === id && s.enabled && s.surfaces?.ntp)),
  };
  if (updated) {
    if (updated.enabled && updated.surfaces?.inline && !nextOrder.inline.includes(updated.id)) {
      nextOrder.inline.push(updated.id);
    }
    if (updated.enabled && updated.surfaces?.ntp && !nextOrder.ntp.includes(updated.id)) {
      nextOrder.ntp.push(updated.id);
    }
  }
  for (const s of allSkills) {
    if (s.enabled && s.surfaces?.inline && !nextOrder.inline.includes(s.id)) {
      nextOrder.inline.push(s.id);
    }
    if (s.enabled && s.surfaces?.ntp && !nextOrder.ntp.includes(s.id)) {
      nextOrder.ntp.push(s.id);
    }
  }
  await writeSurfaceOrder(nextOrder);

  if (typeof chrome !== 'undefined' && chrome.storage?.local) {
    const cache: SurfaceSkillSummary[] = allSkills
      .filter((s) => s.enabled && s.invocation !== 'agent' && (s.surfaces?.inline || s.surfaces?.ntp))
      .map((s) => ({
        id: s.id,
        slug: s.slug,
        name: s.name,
        description: s.description,
        invocation: s.invocation,
        enabled: s.enabled,
        matches: s.matches ?? [],
        excludeMatches: s.excludeMatches ?? [],
        siteOnly: Boolean(s.siteOnly),
        surfaces: s.surfaces,
      }));
    await chrome.storage.local.set({ [SURFACE_CACHE_KEY]: cache }).catch(() => {});
  }
}

export async function readSurfaceCache(): Promise<SurfaceSkillSummary[]> {
  if (typeof chrome === 'undefined' || !chrome.storage?.local) return [];
  try {
    const res = await chrome.storage.local.get(SURFACE_CACHE_KEY);
    const raw = res?.[SURFACE_CACHE_KEY];
    return Array.isArray(raw) ? (raw as SurfaceSkillSummary[]) : [];
  } catch {
    return [];
  }
}

export function orderedSurfaceSkills<T extends SurfaceSkillSummary>(
  skills: T[],
  surface: 'inline' | 'ntp',
  order: SurfaceOrder,
  tabUrl?: string,
): T[] {
  const cap = surface === 'inline' ? SKILL_LIMITS.SURFACE_INLINE_MAX : SKILL_LIMITS.SURFACE_NTP_MAX;
  const orderIds = surface === 'inline' ? order.inline : order.ntp;
  const pos = new Map(orderIds.map((id, idx) => [id, idx]));

  const eligible = skills.filter(
    (s) =>
      s.enabled &&
      s.invocation !== 'agent' &&
      Boolean(s.surfaces?.[surface]) &&
      !isHiddenOffSite(s, tabUrl),
  );

  return eligible
    .sort((a, b) => {
      if (tabUrl) {
        const sr = siteRank(b, tabUrl) - siteRank(a, tabUrl);
        if (sr !== 0) return sr;
      }
      const pa = pos.has(a.id) ? pos.get(a.id)! : Number.MAX_SAFE_INTEGER;
      const pb = pos.has(b.id) ? pos.get(b.id)! : Number.MAX_SAFE_INTEGER;
      if (pa !== pb) return pa - pb;
      return a.name.localeCompare(b.name);
    })
    .slice(0, cap);
}

/** XML-escapes user strings before embedding inside Chrome Omnibox suggestion descriptions. */
export function xmlEscape(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}
