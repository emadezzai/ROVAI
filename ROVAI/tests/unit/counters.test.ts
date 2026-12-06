import { describe, it, expect, beforeEach, vi } from 'vitest';
import { CounterManager } from '../../src/shared/analytics/counters';

describe('19.T3 — File test: CounterManager', () => {
  let cm: CounterManager;
  let mockStorage: Record<string, unknown> = {};

  beforeEach(() => {
    mockStorage = {};
    cm = new CounterManager();

    vi.stubGlobal('chrome', {
      storage: {
        local: {
          get: vi.fn(async (key: string | null) => {
            if (key === null) return { ...mockStorage };
            return { [key]: mockStorage[key] };
          }),
          set: vi.fn(async (items: Record<string, unknown>) => {
            Object.assign(mockStorage, items);
          }),
          remove: vi.fn(async (keys: string | string[]) => {
            const list = Array.isArray(keys) ? keys : [keys];
            for (const k of list) {
              delete mockStorage[k];
            }
          }),
        },
      },
    });
  });

  it('should increment and get daily counter values', async () => {
    await cm.increment('messages');
    await cm.increment('messages', 3);

    const count = await cm.get('messages');
    expect(count).toBe(4);
  });

  it('should retrieve a time-series of counts across days', async () => {
    await cm.increment('queries', 5);

    const series = await cm.getTimeSeries('queries', 3);
    expect(series.length).toBe(3);

    // Today's entry is the last one in the series
    expect(series[2].value).toBe(5);
  });

  it('should clear counters', async () => {
    await cm.increment('clicks', 10);
    expect(await cm.get('clicks')).toBe(10);

    await cm.clear('clicks');
    expect(await cm.get('clicks')).toBe(0);
  });
});
