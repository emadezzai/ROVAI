import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import {
  acquire,
  release,
  activeCount,
  _resetForTests,
} from '../../src/background/agent/keepalive';

describe('009 background/agent/keepalive', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    _resetForTests();
  });

  afterEach(() => {
    _resetForTests();
    vi.useRealTimers();
  });

  it('AC-04: ref-counted acquire/release keeps SW alive until last holder releases', () => {
    const getPlatformInfo = vi.fn((cb?: () => void) => cb?.());
    (globalThis as unknown as { chrome: unknown }).chrome = {
      runtime: { getPlatformInfo, lastError: undefined },
    };

    acquire('chat:c1');
    acquire('agent:t1');
    expect(activeCount()).toBe(2);

    vi.advanceTimersByTime(26_000);
    expect(getPlatformInfo).toHaveBeenCalledTimes(1);

    release('chat:c1');
    expect(activeCount()).toBe(1);
    vi.advanceTimersByTime(25_000);
    expect(getPlatformInfo).toHaveBeenCalledTimes(2);

    release('agent:t1');
    expect(activeCount()).toBe(0);
    vi.advanceTimersByTime(50_000);
    expect(getPlatformInfo).toHaveBeenCalledTimes(2);
  });
});
