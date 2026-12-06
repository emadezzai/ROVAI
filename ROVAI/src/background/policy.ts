// Enterprise/user policy: merges Settings → blockedDomains with the managed
// `BlockedDomains` policy pushed via chrome.storage.managed.
import { getSettings } from '../shared/storage/settings';
import * as managed from '../shared/storage/managed';
import { isBlockedDomain } from './tabs/url-validator';

let cachedBlocked: string[] | null = null;
let cachedAt = 0;
const TTL_MS = 30_000;

export async function getBlockedDomains(): Promise<string[]> {
  if (cachedBlocked && Date.now() - cachedAt < TTL_MS) return cachedBlocked;
  const [settings, managedList] = await Promise.all([
    getSettings().catch(() => null),
    managed.get<string[]>('BlockedDomains').catch(() => null),
  ]);
  const merged = new Set<string>();
  for (const d of settings?.blockedDomains ?? []) {
    const c = d.trim().toLowerCase();
    if (c) merged.add(c);
  }
  for (const d of managedList ?? []) {
    const c = String(d).trim().toLowerCase();
    if (c) merged.add(c);
  }
  cachedBlocked = [...merged];
  cachedAt = Date.now();
  return cachedBlocked;
}

/** null when allowed, otherwise the reason string. */
export async function checkUrlAllowed(url: string): Promise<string | null> {
  const blocked = await getBlockedDomains();
  if (blocked.length && isBlockedDomain(url, blocked)) {
    try {
      return `Blocked by policy: ${new URL(url).hostname}`;
    } catch {
      return 'Blocked by policy';
    }
  }
  return null;
}
