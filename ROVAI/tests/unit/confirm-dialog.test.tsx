import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import React from 'react';
import { createRoot } from 'react-dom/client';
import { ConfirmDialog } from '../../src/shared/ui/ConfirmDialog';

describe('21.T5 — Component test: ConfirmDialog', () => {
  let container: HTMLDivElement;

  beforeEach(() => {
    container = document.createElement('div');
    document.body.appendChild(container);
  });

  afterEach(() => {
    container.remove();
  });

  it('renders confirmation modal and handles confirm click', async () => {
    const root = createRoot(container);
    const onConfirm = vi.fn();
    const onCancel = vi.fn();

    root.render(
      <ConfirmDialog
        isOpen={true}
        title="Delete Conversation"
        message="Are you sure you want to delete this conversation? This cannot be undone."
        confirmLabel="Delete"
        variant="danger"
        onConfirm={onConfirm}
        onCancel={onCancel}
      />,
    );
    await new Promise((r) => setTimeout(r, 30));

    expect(container.querySelector('[data-testid="confirm-title"]')?.textContent).toBe('Delete Conversation');
    expect(container.querySelector('[data-testid="confirm-message"]')?.textContent).toContain('Are you sure you want to delete');

    const confirmBtn = container.querySelector('[data-testid="btn-confirm-accept"]') as HTMLButtonElement;
    expect(confirmBtn).not.toBeNull();
    confirmBtn.click();
    await new Promise((r) => setTimeout(r, 20));

    expect(onConfirm).toHaveBeenCalledTimes(1);
    expect(onCancel).not.toHaveBeenCalled();
    root.unmount();
  });

  it('handles cancel click on Cancel button', async () => {
    const root = createRoot(container);
    const onConfirm = vi.fn();
    const onCancel = vi.fn();

    root.render(
      <ConfirmDialog
        isOpen={true}
        title="Clear Cache"
        message="Clear all temporary local cache?"
        onConfirm={onConfirm}
        onCancel={onCancel}
      />,
    );
    await new Promise((r) => setTimeout(r, 30));

    const cancelBtn = container.querySelector('[data-testid="btn-confirm-cancel"]') as HTMLButtonElement;
    expect(cancelBtn).not.toBeNull();
    cancelBtn.click();
    await new Promise((r) => setTimeout(r, 20));

    expect(onCancel).toHaveBeenCalledTimes(1);
    expect(onConfirm).not.toHaveBeenCalled();
    root.unmount();
  });
});
