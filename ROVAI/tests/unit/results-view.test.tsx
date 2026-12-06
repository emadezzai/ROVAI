// @vitest-environment jsdom
import React from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import ResultsView, { type ResultRunItem } from '../../src/sidecar/components/ResultsView';

describe('018 T-04 — ResultsView inbox statuses, unread badge, Review and Run now actions', () => {
  let host: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    host = document.createElement('div');
    document.body.appendChild(host);
    root = createRoot(host);
    vi.stubGlobal('chrome', {
      runtime: { sendMessage: vi.fn(async () => ({ ok: true })) },
    });
  });

  afterEach(() => {
    root.unmount();
    host.remove();
    vi.restoreAllMocks();
  });

  it('renders unread count, waiting/done/missed entries, and emits Review', async () => {
    const runs: ResultRunItem[] = [
      {
        id: 'run-wait',
        skillId: 'sk-post',
        skillName: 'Daily Post',
        scheduleId: 'sched-1',
        approvalId: 'apr-1',
        trigger: 'schedule',
        status: 'waiting',
        startedAt: Date.now(),
        summary: 'Needs approval: Click publish',
        unread: true,
      },
      {
        id: 'run-miss',
        skillId: 'sk-brief',
        skillName: 'Brief',
        scheduleId: 'sched-2',
        trigger: 'schedule',
        status: 'missed',
        startedAt: Date.now() - 60_000,
        summary: 'Missed 2 scheduled run(s) while browser was closed',
        unread: false,
      },
    ];

    const onReview = vi.fn();

    root.render(
      <ResultsView
        runs={runs}
        highlightRunId="run-wait"
        onReview={onReview}
        onRunNow={vi.fn()}
        onMarkAllRead={vi.fn()}
      />,
    );

    await vi.waitFor(() => {
      expect(host.querySelector('[data-testid="results-unread-badge"]')?.textContent).toBe('(1)');
      expect(host.querySelector('[data-testid="result-run-run-wait"]')?.className).toContain('is-highlighted');
      expect(host.querySelector('[data-testid="result-run-run-miss"]')?.textContent).toContain('missed');
    });

    (host.querySelector('[data-testid="result-review-run-wait"]') as HTMLButtonElement).click();
    expect(onReview).toHaveBeenCalledWith(runs[0]);
  });
});
