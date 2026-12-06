import { describe, it, expect, beforeEach, vi } from 'vitest';
import { nextTip, dismissTip, getDismissedTips, TIPS } from '../../src/sidecar/lib/tips';

const store: Record<string, unknown> = {};

describe('tips', () => {
  beforeEach(() => {
    for (const k of Object.keys(store)) delete store[k];
    vi.stubGlobal('chrome', {
      storage: {
        local: {
          get: vi.fn(async (key: string | null) =>
            key === null ? { ...store } : { [key]: store[key] },
          ),
          set: vi.fn(async (items: Record<string, unknown>) => Object.assign(store, items)),
        },
      },
    });
  });

  it('shows the first tip when nothing is dismissed', () => {
    expect(nextTip([])?.id).toBe(TIPS[0].id);
  });

  it('skips dismissed tips and returns null when all are gone', () => {
    expect(nextTip([TIPS[0].id])?.id).toBe(TIPS[1].id);
    expect(nextTip(TIPS.map((t) => t.id))).toBeNull();
  });

  it('dismissTip persists and survives reload', async () => {
    await dismissTip(TIPS[0].id);
    const dismissed = await getDismissedTips();
    expect(dismissed).toContain(TIPS[0].id);
    expect(nextTip(dismissed)?.id).toBe(TIPS[1].id);
  });
});
