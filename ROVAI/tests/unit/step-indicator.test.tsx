import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import React from 'react';
import { createRoot } from 'react-dom/client';
import { StepIndicator } from '../../src/onboarding/components/StepIndicator';

describe('20.T2 — Component test: StepIndicator', () => {
  let container: HTMLDivElement;

  beforeEach(() => {
    container = document.createElement('div');
    document.body.appendChild(container);
  });

  afterEach(() => {
    container.remove();
  });

  it('renders 7 steps with current=2 properly highlighted and completed', async () => {
    const root = createRoot(container);
    const onJump = vi.fn();

    root.render(<StepIndicator total={7} current={2} onJump={onJump} />);
    await new Promise((r) => setTimeout(r, 30));

    const dots = container.querySelectorAll('.step-dot');
    expect(dots.length).toBe(7);

    // Step 0 and 1 are completed
    expect(dots[0].classList.contains('completed')).toBe(true);
    expect(dots[1].classList.contains('completed')).toBe(true);

    // Step 2 is active
    expect(dots[2].classList.contains('active')).toBe(true);
    expect(dots[2].getAttribute('data-active')).toBe('true');
    expect(dots[2].getAttribute('aria-current')).toBe('step');

    // Step 3 is future and disabled
    expect((dots[3] as HTMLButtonElement).disabled).toBe(true);

    // Clicking completed step triggers onJump
    (dots[0] as HTMLButtonElement).click();
    expect(onJump).toHaveBeenCalledWith(0);

    root.unmount();
  });
});
