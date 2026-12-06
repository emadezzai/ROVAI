import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import React from 'react';
import { createRoot } from 'react-dom/client';
import { ErrorBoundary } from '../../src/shared/ui/ErrorBoundary';

const ProblemChild: React.FC<{ shouldThrow?: boolean }> = ({ shouldThrow }) => {
  if (shouldThrow) {
    throw new Error('Test crash in component');
  }
  return <div data-testid="happy-child">All good!</div>;
};

describe('21.T1 — Component test: ErrorBoundary', () => {
  let container: HTMLDivElement;
  const originalError = console.error;

  beforeEach(() => {
    container = document.createElement('div');
    document.body.appendChild(container);
    // Suppress console.error during deliberate error test
    console.error = vi.fn();
  });

  afterEach(() => {
    container.remove();
    console.error = originalError;
  });

  it('renders children normally when no error occurs', async () => {
    const root = createRoot(container);
    root.render(
      <ErrorBoundary>
        <ProblemChild shouldThrow={false} />
      </ErrorBoundary>,
    );
    await new Promise((r) => setTimeout(r, 30));

    expect(container.querySelector('[data-testid="happy-child"]')).not.toBeNull();
    expect(container.textContent).toContain('All good!');
    root.unmount();
  });

  it('renders ErrorState fallback when a child throws', async () => {
    const root = createRoot(container);
    root.render(
      <ErrorBoundary>
        <ProblemChild shouldThrow={true} />
      </ErrorBoundary>,
    );
    await new Promise((r) => setTimeout(r, 40));

    expect(container.querySelector('[data-testid="happy-child"]')).toBeNull();
    expect(container.querySelector('[data-testid="error-state"]')).not.toBeNull();
    expect(container.textContent).toContain('Test crash in component');
    root.unmount();
  });
});
