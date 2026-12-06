import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import React from 'react';
import { createRoot } from 'react-dom/client';
import { ToastProvider, useToast } from '../../src/shared/ui/ToastProvider';

const ToastConsumer: React.FC = () => {
  const { success, error } = useToast();
  return (
    <div>
      <button
        type="button"
        data-testid="btn-trigger-success"
        onClick={() => success('Settings Saved', { description: 'All changes synchronized.' })}
      >
        Trigger Success
      </button>
      <button
        type="button"
        data-testid="btn-trigger-error"
        onClick={() => error('Action Failed')}
      >
        Trigger Error
      </button>
    </div>
  );
};

describe('21.T4 — Component test: Toast system', () => {
  let container: HTMLDivElement;

  beforeEach(() => {
    container = document.createElement('div');
    document.body.appendChild(container);
  });

  afterEach(() => {
    container.remove();
  });

  it('renders toast notification when triggered and dismisses on close button click', async () => {
    const root = createRoot(container);
    root.render(
      <ToastProvider>
        <ToastConsumer />
      </ToastProvider>,
    );
    await new Promise((r) => setTimeout(r, 40));

    const btn = container.querySelector('[data-testid="btn-trigger-success"]') as HTMLButtonElement;
    expect(btn).not.toBeNull();
    btn.click();
    await new Promise((r) => setTimeout(r, 50));

    expect(container.textContent).toContain('Settings Saved');
    expect(container.textContent).toContain('All changes synchronized.');

    // Click dismiss
    const dismissBtn = container.querySelector('[data-testid="btn-dismiss-toast"]') as HTMLButtonElement;
    expect(dismissBtn).not.toBeNull();
    dismissBtn.click();
    await new Promise((r) => setTimeout(r, 40));

    expect(container.textContent).not.toContain('Settings Saved');
    root.unmount();
  });
});
