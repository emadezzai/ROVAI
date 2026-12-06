import { createScopedLogger } from '../shared/logger';
import { MSG } from '../shared/ipc/types';
import { state, broadcast } from './state';
import * as streams from './chat/streams';
import { stopOverlay } from './handlers/overlay';

const log = createScopedLogger('background/recovery');

export const OVERLAY_KEY_PREFIX = 'overlay:';
export const INFLIGHT_KEY_PREFIX = 'inflight:';

const interruptedOnBoot = new Set<string>();

function sessionStorage(): chrome.storage.StorageArea | null {
  if (typeof chrome !== 'undefined' && chrome.storage?.session) {
    return chrome.storage.session;
  }
  return null;
}

export async function persistOverlay(tabId: number, owner: string): Promise<void> {
  const s = sessionStorage();
  if (!s) return;
  await s.set({
    [`${OVERLAY_KEY_PREFIX}${tabId}`]: { owner, createdAt: Date.now() },
  });
}

export async function clearPersistedOverlay(tabId: number): Promise<void> {
  const s = sessionStorage();
  if (!s) return;
  await s.remove(`${OVERLAY_KEY_PREFIX}${tabId}`);
}

export async function markInflight(convId: string, tabId?: number): Promise<void> {
  interruptedOnBoot.delete(convId);
  const s = sessionStorage();
  if (!s || !convId) return;
  await s.set({
    [`${INFLIGHT_KEY_PREFIX}${convId}`]: { startedAt: Date.now(), tabId },
  });
}

export async function clearInflight(convId: string): Promise<void> {
  const s = sessionStorage();
  if (!s || !convId) return;
  await s.remove(`${INFLIGHT_KEY_PREFIX}${convId}`);
}

export function consumeInterrupted(convId: string): boolean {
  return interruptedOnBoot.has(convId);
}

export function clearInterrupted(convId: string): void {
  interruptedOnBoot.delete(convId);
}

/**
 * Boot-time runtime recovery (run AFTER resumeInterruptedTasks()).
 * - Removes orphan overlay:<tabId> barriers whose owner is no longer live.
 * - Broadcasts `interrupted` for any inflight:<convId> left behind by a killed SW.
 */
export async function recoverRuntime(): Promise<{
  clearedOverlays: number;
  interruptedChats: number;
}> {
  const s = sessionStorage();
  if (!s) return { clearedOverlays: 0, interruptedChats: 0 };

  let all: Record<string, unknown> = {};
  try {
    all = await s.get(null);
  } catch (err) {
    log.warn('Failed to read storage.session during recovery:', err);
    return { clearedOverlays: 0, interruptedChats: 0 };
  }

  let clearedOverlays = 0;
  let interruptedChats = 0;

  for (const [key, val] of Object.entries(all)) {
    if (key.startsWith(OVERLAY_KEY_PREFIX)) {
      const tabId = Number(key.slice(OVERLAY_KEY_PREFIX.length));
      const rec = (val && typeof val === 'object' ? val : {}) as { owner?: string };
      const owner = rec.owner ?? '';
      const isOwned =
        (owner && streams.isActive(owner)) ||
        (owner && state.agentInstances.has(owner));
      if (!isOwned && Number.isFinite(tabId)) {
        await stopOverlay(tabId).catch(() => {});
        await s.remove(key).catch(() => {});
        clearedOverlays++;
      }
    } else if (key.startsWith(INFLIGHT_KEY_PREFIX)) {
      const convId = key.slice(INFLIGHT_KEY_PREFIX.length);
      if (convId) {
        interruptedOnBoot.add(convId);
        broadcast('sidecar', {
          type: MSG.ERROR,
          conversationId: convId,
          payload: { code: 'interrupted', message: 'Answer interrupted' },
        });
        await s.remove(key).catch(() => {});
        interruptedChats++;
      }
    }
  }

  if (clearedOverlays > 0 || interruptedChats > 0) {
    log.info(`Recovered runtime: clearedOverlays=${clearedOverlays}, interruptedChats=${interruptedChats}`);
  }
  return { clearedOverlays, interruptedChats };
}

export function _resetForTests(): void {
  interruptedOnBoot.clear();
}
