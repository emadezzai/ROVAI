// Retry policy for LLM streaming calls.
//
// Retry transient failures — network errors, timeouts, 5xx, 429 — with
// exponential backoff, and never retry terminal 4xx (auth/permission/quota-style) errors.

export const RETRY_MAX_ATTEMPTS = 3;
export const RETRY_BASE_MS = 1000;
export const RETRY_MAX_MS = 8000;

interface StatusLike {
  status?: number;
  statusCode?: number;
  code?: string | number;
}

function statusOf(err: unknown): number | undefined {
  const e = err as StatusLike | undefined;
  const s = e?.status ?? e?.statusCode;
  return typeof s === 'number' ? s : undefined;
}

export function isRetryableError(err: unknown): boolean {
  if (err != null && (err as { name?: string }).name === 'AbortError') return false;

  const status = statusOf(err);
  if (status !== undefined) {
    if (status === 408 || status === 409 || status === 429) return true;
    if (status >= 500) return true;
    // 4xx other than the ones above are terminal (auth, permission, bad request)
    if (status >= 400 && status < 500) return false;
    return true;
  }

  // No HTTP status — network layer failure (offline, DNS, connection reset,
  // stream cut). Treat as transient.
  return true;
}

export function retryDelayMs(attempt: number): number {
  // attempt 1 -> 1s, 2 -> 2s, 3 -> 4s, capped at 8s
  return Math.min(RETRY_BASE_MS * 2 ** (attempt - 1), RETRY_MAX_MS);
}

export async function sleep(ms: number, signal?: AbortSignal): Promise<void> {
  if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');
  return new Promise((resolve, reject) => {
    const t = setTimeout(resolve, ms);
    signal?.addEventListener(
      'abort',
      () => {
        clearTimeout(t);
        reject(new DOMException('Aborted', 'AbortError'));
      },
      { once: true },
    );
  });
}
