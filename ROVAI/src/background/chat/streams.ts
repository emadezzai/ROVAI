export const MAX_STREAMS = 3;

interface ActiveStream {
  controller: AbortController;
  tabs: Set<number>;
}

const streams = new Map<string, ActiveStream>();
const leases = new Map<number, string>();

export function start(
  convId: string,
): { ok: true; signal: AbortSignal } | { ok: false; code: 'too-many-streams' } {
  const existing = streams.get(convId);
  if (existing) {
    existing.controller.abort('reask');
    for (const tabId of existing.tabs) {
      if (leases.get(tabId) === convId) leases.delete(tabId);
    }
    streams.delete(convId);
  } else if (streams.size >= MAX_STREAMS) {
    return { ok: false, code: 'too-many-streams' };
  }

  const controller = new AbortController();
  streams.set(convId, { controller, tabs: new Set() });
  return { ok: true, signal: controller.signal };
}

export function cancel(convId: string): boolean {
  const entry = streams.get(convId);
  if (!entry) return false;
  entry.controller.abort('user-cancel');
  // Free the concurrency slot now so the user can start another chat immediately. The aborted turn
  // winds down in the background and releases its tab leases itself (release() finds them by holder).
  streams.delete(convId);
  return true;
}

export function finish(
  convId: string,
  signal: AbortSignal,
  ignoreSignalCheckForTest = false,
): void {
  const entry = streams.get(convId);
  if (!entry) return;
  if (!ignoreSignalCheckForTest && entry.controller.signal !== signal) return;
  for (const tabId of entry.tabs) {
    if (leases.get(tabId) === convId) leases.delete(tabId);
  }
  streams.delete(convId);
}

export function lease(tabId: number, convId: string): boolean {
  const active = streams.get(convId);
  if (!active) return false;
  const currentOwner = leases.get(tabId);
  if (currentOwner !== undefined && currentOwner !== convId) {
    return false;
  }
  leases.set(tabId, convId);
  active.tabs.add(tabId);
  return true;
}

export function release(convId: string): number[] {
  const entry = streams.get(convId);
  const freed: number[] = [];
  if (entry) {
    for (const tabId of entry.tabs) {
      if (leases.get(tabId) === convId) {
        leases.delete(tabId);
        freed.push(tabId);
      }
    }
    entry.tabs.clear();
  } else {
    for (const [tabId, holder] of leases.entries()) {
      if (holder === convId) {
        leases.delete(tabId);
        freed.push(tabId);
      }
    }
  }
  return freed;
}

/** True when `signal` belongs to the stream that currently owns `convId` (not cancelled or replaced). */
export function isCurrent(convId: string, signal: AbortSignal): boolean {
  return streams.get(convId)?.controller.signal === signal;
}

export function owner(tabId: number): string | undefined {
  return leases.get(tabId);
}

export function count(): number {
  return streams.size;
}

export function isActive(conversationId: string): boolean {
  return streams.has(conversationId);
}

export function _resetForTests(): void {
  for (const entry of streams.values()) {
    entry.controller.abort('reset');
  }
  streams.clear();
  leases.clear();
}
