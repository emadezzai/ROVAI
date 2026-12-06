import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import React from 'react';
import { createRoot } from 'react-dom/client';
import { App } from '../../src/onboarding/App';
import * as onboardingState from '../../src/shared/onboarding/state';

describe('20.T4 — Component test: navigation', () => {
  let container: HTMLDivElement;

  beforeEach(() => {
    container = document.createElement('div');
    document.body.appendChild(container);

    vi.stubGlobal('chrome', {
      storage: {
        local: {
          get: vi.fn().mockResolvedValue({}),
          set: vi.fn().mockResolvedValue(undefined),
          remove: vi.fn().mockResolvedValue(undefined),
        },
      },
      tabs: {
        create: vi.fn().mockResolvedValue({ id: 10 }),
        getCurrent: vi.fn().mockResolvedValue({ id: 1 }),
        remove: vi.fn().mockResolvedValue(undefined),
      },
      runtime: {
        getURL: vi.fn((path: string) => `chrome-extension://dummy/${path}`),
      },
    });
  });

  afterEach(() => {
    container.remove();
    vi.restoreAllMocks();
  });

  it('navigates forward through steps on Next click', async () => {
    const root = createRoot(container);
    root.render(<App />);
    await new Promise((r) => setTimeout(r, 40));

    // Initially at Welcome step (step 0)
    expect(container.querySelector('[data-testid="step-welcome"]')).not.toBeNull();

    // Click Next
    const nextBtn = container.querySelector('button[data-testid="btn-next"]') as HTMLButtonElement;
    expect(nextBtn).not.toBeNull();
    nextBtn.click();
    await new Promise((r) => setTimeout(r, 40));

    // Now at Permissions step (step 1)
    expect(container.querySelector('[data-testid="step-permissions"]')).not.toBeNull();

    root.unmount();
  });

  it('triggers skipOnboarding when Skip button is clicked', async () => {
    const skipSpy = vi.spyOn(onboardingState, 'skipOnboarding').mockResolvedValue();

    const root = createRoot(container);
    root.render(<App />);
    await new Promise((r) => setTimeout(r, 40));

    const skipBtn = container.querySelector('button[data-testid="btn-skip"]') as HTMLButtonElement;
    expect(skipBtn).not.toBeNull();
    skipBtn.click();
    await new Promise((r) => setTimeout(r, 40));

    expect(skipSpy).toHaveBeenCalledWith(0);
    root.unmount();
  });
});
