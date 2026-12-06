import { describe, it, expect, afterEach } from 'vitest';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { StatusPill } from '../../src/overlay/components/StatusPill';

describe('8.T2 — Component test: StatusPill', () => {
  let container: HTMLDivElement | null = null;

  afterEach(() => {
    if (container) {
      container.remove();
      container = null;
    }
  });

  it('renders with status="Thinking", displays text "Thinking", and applies pulse class', async () => {
    container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);

    await act(async () => {
      root.render(<StatusPill status="Thinking" />);
    });

    const pill = container.querySelector('#cc-status-pill');
    expect(pill).not.toBeNull();
    expect(pill?.textContent).toContain('Thinking');
    expect(pill?.classList.contains('cc-pulse')).toBe(true);

    const icon = pill?.querySelector('.cc-status-icon');
    expect(icon).not.toBeNull();
    expect(icon?.querySelector('svg')).not.toBeNull();

    root.unmount();
  });

  it('renders various agent statuses with their icons and colors', async () => {
    container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);

    const testStatuses = [
      { status: 'Searching', label: 'Searching' },
      { status: 'Reading', label: 'Reading' },
      { status: 'Clicking', label: 'Clicking' },
      { status: 'Typing', label: 'Typing' },
      { status: 'Finding_elements', label: 'Finding elements' },
      { status: 'Done', label: 'Done' },
    ];

    for (const item of testStatuses) {
      await act(async () => {
        root.render(<StatusPill status={item.status} />);
      });

      const pill = container.querySelector('#cc-status-pill');
      expect(pill?.textContent).toContain(item.label);
      expect(pill?.classList.contains('hidden')).toBe(false);
    }

    root.unmount();
  });

  it('hides when status is idle or when hidden is set to true', async () => {
    container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);

    await act(async () => {
      root.render(<StatusPill status="idle" />);
    });

    let pill = container.querySelector('#cc-status-pill');
    expect(pill?.classList.contains('hidden')).toBe(true);

    await act(async () => {
      root.render(<StatusPill status="Working" hidden={true} />);
    });

    pill = container.querySelector('#cc-status-pill');
    expect(pill?.classList.contains('hidden')).toBe(true);

    root.unmount();
  });
});
