import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import React from 'react';
import { createRoot } from 'react-dom/client';
import { EmptyState } from '../../src/shared/ui/EmptyState';

describe('21.T3 — Component test: EmptyState', () => {
  let container: HTMLDivElement;

  beforeEach(() => {
    container = document.createElement('div');
    document.body.appendChild(container);
  });

  afterEach(() => {
    container.remove();
  });

  it('renders title, description and triggers action handler on click', async () => {
    const root = createRoot(container);
    const onAction = vi.fn();

    root.render(
      <EmptyState
        title="No conversations yet"
        description="Start exploring by asking ROVAI anything about the current page."
        action={{
          label: 'Start New Chat',
          onClick: onAction,
        }}
      />,
    );
    await new Promise((r) => setTimeout(r, 30));

    expect(container.querySelector('[data-testid="empty-title"]')?.textContent).toBe('No conversations yet');
    expect(container.querySelector('[data-testid="empty-description"]')?.textContent).toContain('asking ROVAI anything');

    const btn = container.querySelector('button[data-testid="btn-empty-action"]') as HTMLButtonElement;
    expect(btn).not.toBeNull();
    btn.click();
    await new Promise((r) => setTimeout(r, 20));

    expect(onAction).toHaveBeenCalledTimes(1);
    root.unmount();
  });
});
