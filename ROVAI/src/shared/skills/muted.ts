const MUTED_KEY = 'skills.mutedOrigins';

export function originOfUrl(url?: string): string | null {
  if (!url) return null;
  try {
    const u = new URL(url);
    if (u.protocol !== 'http:' && u.protocol !== 'https:') return null;
    return u.origin.toLowerCase();
  } catch {
    return null;
  }
}

export async function listMutedOrigins(): Promise<string[]> {
  if (typeof chrome === 'undefined' || !chrome.storage?.local) return [];
  try {
    const res = await chrome.storage.local.get(MUTED_KEY);
    const raw = res?.[MUTED_KEY];
    return Array.isArray(raw) ? raw.filter((v): v is string => typeof v === 'string') : [];
  } catch {
    return [];
  }
}

export async function isMutedOrigin(origin: string | null | undefined): Promise<boolean> {
  if (!origin) return false;
  const list = await listMutedOrigins();
  return list.includes(origin.toLowerCase());
}

export async function muteOrigin(origin: string): Promise<string[]> {
  const norm = origin.trim().toLowerCase();
  if (!norm) return listMutedOrigins();
  const list = await listMutedOrigins();
  if (list.includes(norm)) return list;
  const next = [...list, norm];
  if (typeof chrome !== 'undefined' && chrome.storage?.local) {
    await chrome.storage.local.set({ [MUTED_KEY]: next });
  }
  return next;
}

export async function unmuteOrigin(origin: string): Promise<string[]> {
  const norm = origin.trim().toLowerCase();
  const list = await listMutedOrigins();
  const next = list.filter((o) => o !== norm);
  if (typeof chrome !== 'undefined' && chrome.storage?.local) {
    await chrome.storage.local.set({ [MUTED_KEY]: next });
  }
  return next;
}
