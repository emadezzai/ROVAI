// Service-worker keepalive with ref-counting.
//
// Chrome kills an idle MV3 service worker after ~30s. An agent task or chat
// stream can sit idle longer than that (waiting on an LLM stream, a slow tool,
// or a paused state). While at least one holder is acquired we ping a chrome
// API every 25s, which resets the idle timer.

const PING_MS = 25_000;

const holders = new Set<string>();
let timer: ReturnType<typeof setInterval> | null = null;

function ensureTimer(): void {
  if (timer) return;
  timer = setInterval(() => {
    try {
      void chrome.runtime.getPlatformInfo(() => void chrome.runtime.lastError);
    } catch {
      /* chrome unavailable (tests) */
    }
  }, PING_MS);
  // Let the SW still die if it's ever only the timer keeping it alive.
  if (typeof timer === 'object' && 'unref' in timer) {
    (timer as { unref: () => void }).unref();
  }
}

function clearTimer(): void {
  if (timer) {
    clearInterval(timer);
    timer = null;
  }
}

export function acquire(key: string): void {
  holders.add(key);
  ensureTimer();
}

export function release(key: string): void {
  holders.delete(key);
  if (holders.size === 0) {
    clearTimer();
  }
}

export function activeCount(): number {
  return holders.size;
}

export function startKeepalive(): void {
  acquire('__legacy__');
}

export function stopKeepalive(): void {
  release('__legacy__');
}

export function _resetForTests(): void {
  holders.clear();
  clearTimer();
}
