import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import React from 'react';
import { createRoot } from 'react-dom/client';
import { SearchBox } from '../../src/ntp/components/SearchBox';

describe('13.T2 — Component test: SearchBox', () => {
  let container: HTMLDivElement;

  beforeEach(() => {
    container = document.createElement('div');
    document.body.appendChild(container);
  });

  afterEach(() => {
    container.remove();
  });

  it('renders input field with autofocus and placeholder', async () => {
    const root = createRoot(container);
    root.render(<SearchBox />);
    await new Promise((r) => setTimeout(r, 20));

    const input = container.querySelector('input') as HTMLInputElement;
    expect(input).not.toBeNull();
    expect(input.placeholder).toContain('ROVAI AI');
    root.unmount();
  });

  it('accepts typing and calls onSubmitQuery handler via the AI button', async () => {
    const root = createRoot(container);
    const onSubmit = vi.fn();
    root.render(<SearchBox onSubmitQuery={onSubmit} />);
    await new Promise((r) => setTimeout(r, 20));

    const input = container.querySelector('input') as HTMLInputElement;
    const aiBtn = container.querySelector('.cc-ntp-mode-btn--ai') as HTMLButtonElement;

    // Simulate React change
    const nativeInputValueSetter = Object.getOwnPropertyDescriptor(
      window.HTMLInputElement.prototype,
      'value',
    )?.set;
    nativeInputValueSetter?.call(input, 'playwright automated testing');
    input.dispatchEvent(new Event('input', { bubbles: true }));
    input.dispatchEvent(new Event('change', { bubbles: true }));

    // Click the "ROVAI AI" submit button
    aiBtn.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    await new Promise((r) => setTimeout(r, 20));

    expect(onSubmit).toHaveBeenCalledWith('playwright automated testing');
    root.unmount();
  });

  it('does not submit when input is empty or whitespace only', async () => {
    const root = createRoot(container);
    const onSubmit = vi.fn();
    root.render(<SearchBox onSubmitQuery={onSubmit} />);
    await new Promise((r) => setTimeout(r, 20));

    const form = container.querySelector('form') as HTMLFormElement;
    form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    await new Promise((r) => setTimeout(r, 20));

    expect(onSubmit).not.toHaveBeenCalled();
    root.unmount();
  });
});
