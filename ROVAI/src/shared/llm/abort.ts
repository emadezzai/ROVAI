/**
 * Creates an AbortSignal that automatically triggers after the given timeout in milliseconds.
 */
export function createTimeoutSignal(timeoutMs: number): AbortSignal {
  if (typeof AbortSignal !== 'undefined' && typeof AbortSignal.timeout === 'function') {
    return AbortSignal.timeout(timeoutMs);
  }

  const controller = new AbortController();
  const timer = setTimeout(() => {
    controller.abort(new Error(`Operation timed out after ${timeoutMs}ms`));
  }, timeoutMs);

  // Prevent keeping Node alive in tests
  const unrefTimer = timer as unknown as { unref?: () => void };
  if (timer && typeof unrefTimer.unref === 'function') {
    unrefTimer.unref();
  }

  return controller.signal;
}

/**
 * Combines multiple AbortSignals into a single signal.
 * The combined signal aborts as soon as any input signal aborts.
 */
export function combineSignals(...signals: Array<AbortSignal | undefined | null>): AbortSignal {
  const activeSignals = signals.filter((s): s is AbortSignal => Boolean(s));

  if (activeSignals.length === 0) {
    return new AbortController().signal;
  }

  if (activeSignals.length === 1) {
    return activeSignals[0];
  }

  // Check if any is already aborted
  for (const sig of activeSignals) {
    if (sig.aborted) {
      const controller = new AbortController();
      controller.abort(sig.reason);
      return controller.signal;
    }
  }

  const controller = new AbortController();

  const onAbort = (ev: Event) => {
    const target = ev.target as AbortSignal;
    controller.abort(target.reason);
    for (const sig of activeSignals) {
      sig.removeEventListener('abort', onAbort);
    }
  };

  for (const sig of activeSignals) {
    sig.addEventListener('abort', onAbort, { once: true });
  }

  return controller.signal;
}
