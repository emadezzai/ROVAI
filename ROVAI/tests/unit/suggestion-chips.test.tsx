import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import React from 'react';
import { createRoot } from 'react-dom/client';
import {
  SuggestionChips,
  DEFAULT_SUGGESTION_CHIPS,
} from '../../src/ntp/components/SuggestionChips';

describe('004.T1 — Component test: SuggestionChips', () => {
  let container: HTMLDivElement;

  beforeEach(() => {
    container = document.createElement('div');
    document.body.appendChild(container);
  });

  afterEach(() => {
    container.remove();
  });

  it('renders all default suggestion chips', async () => {
    const root = createRoot(container);
    root.render(<SuggestionChips />);
    await new Promise((r) => setTimeout(r, 20));

    const chips = container.querySelectorAll('.cc-ntp-chip');
    expect(chips.length).toBe(DEFAULT_SUGGESTION_CHIPS.length);
    expect(chips[0]?.textContent).toContain('Summarize my open tabs');
    root.unmount();
  });

  it('calls onSelectQuery when a chip is clicked', async () => {
    const root = createRoot(container);
    const onSelectQuery = vi.fn();
    root.render(<SuggestionChips onSelectQuery={onSelectQuery} />);
    await new Promise((r) => setTimeout(r, 20));

    const chips = container.querySelectorAll('.cc-ntp-chip');
    (chips[1] as HTMLButtonElement).click();
    await new Promise((r) => setTimeout(r, 20));

    expect(onSelectQuery).toHaveBeenCalledWith(DEFAULT_SUGGESTION_CHIPS[1]?.label);
    root.unmount();
  });
});
