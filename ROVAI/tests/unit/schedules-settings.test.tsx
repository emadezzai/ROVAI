// @vitest-environment jsdom
import 'fake-indexeddb/auto';
import React from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { Schedules } from '../../src/options/sections/Schedules';
import { idbClear, STORES } from '../../src/shared/storage/idb';

function setNativeInput(el: HTMLInputElement | HTMLSelectElement, value: string): void {
  const proto = el instanceof HTMLSelectElement ? HTMLSelectElement.prototype : HTMLInputElement.prototype;
  const setter = Object.getOwnPropertyDescriptor(proto, 'value')?.set;
  setter?.call(el, value);
  el.dispatchEvent(new Event(el instanceof HTMLSelectElement ? 'change' : 'input', { bubbles: true }));
}

describe('018 T-05 (AC-07) — Schedules page preview + inline <15 min validation blocking storage write', () => {
  let host: HTMLDivElement;
  let root: Root;
  let sendMock: ReturnType<typeof vi.fn>;

  beforeEach(async () => {
    await idbClear(STORES.skills);
    host = document.createElement('div');
    document.body.appendChild(host);
    root = createRoot(host);
    sendMock = vi.fn(async (msg: { type: string }) => {
      if (msg.type === 'LIST_SCHEDULED_TASKS') return { ok: true, tasks: [] };
      return { id: 'sched-created', ok: true };
    });
    vi.stubGlobal('chrome', {
      runtime: { sendMessage: sendMock },
      storage: { local: { get: vi.fn(async () => ({})), set: vi.fn(async () => {}) } },
    });
  });

  afterEach(() => {
    root.unmount();
    host.remove();
    vi.restoreAllMocks();
  });

  it('shows 3 next runs for weekdays and blocks intervals under 15 min without calling SCHEDULE_TASK', async () => {
    root.render(<Schedules />);

    await vi.waitFor(() => {
      expect(host.querySelector('[data-testid="schedule-next-runs"]')?.textContent).toContain('Next 3 runs:');
    });

    const kindSel = host.querySelector('[data-testid="schedule-recurrence-kind"]') as HTMLSelectElement;
    setNativeInput(kindSel, 'interval');

    await vi.waitFor(() => {
      expect(host.querySelector('[data-testid="schedule-interval-minutes"]')).toBeTruthy();
    });

    const minInput = host.querySelector('[data-testid="schedule-interval-minutes"]') as HTMLInputElement;
    setNativeInput(minInput, '5');

    await vi.waitFor(() => {
      expect(host.querySelector('[data-testid="schedule-error"]')?.textContent).toContain('15 minutes');
      const saveBtn = host.querySelector('[data-testid="schedule-save-btn"]') as HTMLButtonElement;
      expect(saveBtn.disabled).toBe(true);
    });

    (host.querySelector('[data-testid="schedule-save-btn"]') as HTMLButtonElement).click();
    const scheduleCalls = sendMock.mock.calls.filter((c) => c[0]?.type === 'SCHEDULE_TASK');
    expect(scheduleCalls).toHaveLength(0);
  });
});
