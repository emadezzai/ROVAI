import { describe, it, expect, beforeEach, vi, afterEach } from 'vitest';
import { AnalyticsTracker } from '../../src/shared/analytics/tracker';
import * as settingsMod from '../../src/shared/storage/settings';
import type { Settings } from '../../src/shared/storage/schemas';

describe('19.T2 — File test: AnalyticsTracker', () => {
  let tracker: AnalyticsTracker;
  let mockStorage: Record<string, unknown> = {};

  const baseSettings: Partial<Settings> = {
    telemetryEnabled: true,
  };

  beforeEach(() => {
    mockStorage = {};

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
      runtime: {
        getManifest: () => ({ version: '1.2.3' }),
      },
    });

    vi.spyOn(settingsMod, 'getSettings').mockResolvedValue(baseSettings as Settings);

    tracker = new AnalyticsTracker();
  });

  afterEach(() => {
    tracker.stopAutoFlush();
    vi.restoreAllMocks();
  });

  it('should buffer and flush events to local storage', async () => {
    await tracker.track('test_event', { foo: 'bar' });
    await tracker.flush();

    const storedKeys = Object.keys(mockStorage).filter((k) => k.startsWith('analytics:buffer:'));
    expect(storedKeys.length).toBe(1);

    const stored = mockStorage[storedKeys[0]] as Array<{ event: string; properties: Record<string, unknown> }>;
    expect(stored.length).toBe(1);
    expect(stored[0].event).toBe('test_event');
    expect(stored[0].properties.foo).toBe('bar');
  });

  it('should skip tracking when telemetryEnabled is false', async () => {
    vi.spyOn(settingsMod, 'getSettings').mockResolvedValue({
      ...baseSettings,
      telemetryEnabled: false,
    } as Settings);

    await tracker.track('skipped_event');
    await tracker.flush();

    const storedKeys = Object.keys(mockStorage).filter((k) => k.startsWith('analytics:buffer:'));
    expect(storedKeys.length).toBe(0);
  });

  it('should re-buffer on network endpoint failure', async () => {
    vi.spyOn(settingsMod, 'getSettings').mockResolvedValue({
      ...baseSettings,
      telemetryEnabled: true,
      analyticsEndpoint: 'https://analytics.example.com/collect',
    } as Settings);

    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('Network error')));

    await tracker.track('failing_network_event');
    await tracker.flush();

    // Event should still remain in buffer for retry
    // @ts-expect-error checking private buffer in test
    expect(tracker.buffer.length).toBe(1);
  });

  it('should export and clear analytics data', async () => {
    await tracker.track('event_1');
    await tracker.flush();

    const exported = await tracker.exportData();
    expect(exported.length).toBeGreaterThanOrEqual(1);

    await tracker.clearData();
    const afterClear = await tracker.exportData();
    expect(afterClear.length).toBe(0);
  });
});
