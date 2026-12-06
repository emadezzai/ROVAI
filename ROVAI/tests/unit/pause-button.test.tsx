import { describe, it, expect, vi, afterEach } from 'vitest';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { PauseButton } from '../../src/overlay/components/PauseButton';

describe('8.T3 — Component test: PauseButton', () => {
  let container: HTMLDivElement | null = null;

  afterEach(() => {
    if (container) {
      container.remove();
      container = null;
    }
  });

  it('renders paused=false with "Take Control" text and proper aria-label', async () => {
    container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    const onToggle = vi.fn();

    await act(async () => {
      root.render(<PauseButton paused={false} onToggle={onToggle} />);
    });

    const button = container.querySelector('#cc-overlay-stop-button') as HTMLButtonElement;
    expect(button).not.toBeNull();
    expect(button.textContent).toContain('Take Control');
    expect(button.getAttribute('aria-label')).toBe('Take control of the page');
    expect(button.querySelector('.cc-icon-pause')).not.toBeNull();

    root.unmount();
  });

  it('invokes onToggle handler when clicked', async () => {
    container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    const onToggle = vi.fn();

    await act(async () => {
      root.render(<PauseButton paused={false} onToggle={onToggle} />);
    });

    const button = container.querySelector('#cc-overlay-stop-button') as HTMLButtonElement;
    button.click();
    expect(onToggle).toHaveBeenCalledTimes(1);

    root.unmount();
  });

  it('renders paused=true with "Resume" text and proper aria-label', async () => {
    container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    const onToggle = vi.fn();

    await act(async () => {
      root.render(<PauseButton paused={true} onToggle={onToggle} />);
    });

    const button = container.querySelector('#cc-overlay-stop-button') as HTMLButtonElement;
    expect(button.textContent).toContain('Resume');
    expect(button.getAttribute('aria-label')).toBe('Resume agent');
    expect(button.querySelector('.cc-icon-play')).not.toBeNull();

    root.unmount();
  });
});
