import { describe, it, expect, beforeEach, vi } from 'vitest';
import {
  isOnboardingComplete,
  completeOnboarding,
  resetOnboarding,
  skipOnboarding,
  getSkippedStep,
} from '../../src/shared/onboarding/state';

describe('20.T1 — File test: onboarding state', () => {
  const store: Record<string, unknown> = {};

  beforeEach(() => {
    for (const key of Object.keys(store)) {
      delete store[key];
    }

    vi.stubGlobal('chrome', {
      storage: {
        local: {
          get: vi.fn(async (keys: string | string[]) => {
            if (typeof keys === 'string') {
              return { [keys]: store[keys] };
            }
            const res: Record<string, unknown> = {};
            for (const k of keys) {
              res[k] = store[k];
            }
            return res;
          }),
          set: vi.fn(async (items: Record<string, unknown>) => {
            Object.assign(store, items);
          }),
          remove: vi.fn(async (keys: string | string[]) => {
            const list = Array.isArray(keys) ? keys : [keys];
            for (const k of list) {
              delete store[k];
            }
          }),
        },
      },
    });
  });

  it('isOnboardingComplete defaults to false when not set', async () => {
    const complete = await isOnboardingComplete();
    expect(complete).toBe(false);
  });

  it('completeOnboarding sets completed state to true', async () => {
    await completeOnboarding();
    const complete = await isOnboardingComplete();
    expect(complete).toBe(true);
    expect(store['onboarding.completed']).toBe(1);
    expect(store['onboarding.completedAt']).toBeDefined();
  });

  it('resetOnboarding clears completed state', async () => {
    await completeOnboarding();
    expect(await isOnboardingComplete()).toBe(true);

    await resetOnboarding();
    expect(await isOnboardingComplete()).toBe(false);
    expect(store['onboarding.completed']).toBeUndefined();
  });

  it('skipOnboarding records the skipped step and can be retrieved', async () => {
    expect(await getSkippedStep()).toBeNull();

    await skipOnboarding(2);
    expect(await getSkippedStep()).toBe(2);

    await completeOnboarding();
    // Completing onboarding cleans up skipped step
    expect(await getSkippedStep()).toBeNull();
  });
});
