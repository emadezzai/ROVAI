import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import React from 'react';
import { createRoot } from 'react-dom/client';
import { ErrorState } from '../../src/shared/ui/ErrorState';
import { NetworkError } from '../../src/shared/errors';

describe('21.T2 — Component test: ErrorState', () => {
  let container: HTMLDivElement;

  beforeEach(() => {
    container = document.createElement('div');
    document.body.appendChild(container);
  });

  afterEach(() => {
    container.remove();
  });

  it('renders error title, message, and triggers onRetry when clicked', async () => {
    const root = createRoot(container);
    const onRetry = vi.fn();
    const error = new NetworkError('Failed to fetch streaming chunks');

    root.render(
      <ErrorState
        error={error}
        onRetry={onRetry}
        variant="card"
      />,
    );
    await new Promise((r) => setTimeout(r, 30));

    expect(container.querySelector('[data-testid="error-state"]')).not.toBeNull();
    expect(container.querySelector('[data-testid="error-title"]')?.textContent).toContain('Connection Error');
    expect(container.querySelector('[data-testid="error-message"]')?.textContent).toContain('Failed to fetch streaming chunks');

    const retryBtn = container.querySelector('button[data-testid="btn-retry"]') as HTMLButtonElement;
    expect(retryBtn).not.toBeNull();

    retryBtn.click();
    await new Promise((r) => setTimeout(r, 20));

    expect(onRetry).toHaveBeenCalledTimes(1);
    root.unmount();
  });
});
