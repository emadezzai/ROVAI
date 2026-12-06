// @vitest-environment jsdom
import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { createRoot } from 'react-dom/client';
import { SkillRunView } from '../../src/sidecar/components/SkillRunView';
import type { WorkflowRunState } from '../../src/sidecar/state/types';

const baseRun: WorkflowRunState = {
  runId: 'wf-1',
  conversationId: 'conv-1',
  skillId: 'sk-wf',
  slug: 'invoice-wf',
  name: 'Invoice Workflow',
  status: 'failed',
  steps: [
    { id: 's1', type: 'open', instruction: 'Open invoices', status: 'done', ms: 120 },
    { id: 's2', type: 'act', instruction: 'Filter date', status: 'failed', ms: 85, note: 'selector missing' },
    { id: 's3', type: 'approval', instruction: 'Confirm send', status: 'pending' },
  ],
  failedStep: { id: 's2', index: 1, error: 'selector missing', instruction: 'Filter date' },
};

describe('015 T-03 — SkillRunView progress, controls, and failure recovery actions', () => {
  let container: HTMLDivElement;

  beforeEach(() => {
    container = document.createElement('div');
    document.body.appendChild(container);
  });

  afterEach(() => {
    container.remove();
  });

  it('renders step progress, failure recovery buttons, Pause/Stop, and interrupted resume', async () => {
    const onRetry = vi.fn();
    const onShowMe = vi.fn();
    const onPauseToggle = vi.fn();
    const onStop = vi.fn();
    const root = createRoot(container);

    root.render(
      <SkillRunView
        run={baseRun}
        onPauseToggle={onPauseToggle}
        onStop={onStop}
        onRetry={onRetry}
        onShowMe={onShowMe}
        onDismiss={vi.fn()}
      />,
    );

    await vi.waitFor(() => {
      expect(container.querySelector('[data-testid="skill-run-status"]')?.textContent).toBe('failed');
    });
    expect(container.querySelector('[data-testid="skill-run-step-0"]')?.textContent).toContain('120ms');

    (container.querySelector('[data-testid="skill-run-find-agent"]') as HTMLButtonElement).click();
    expect(onRetry).toHaveBeenCalledWith(baseRun, 'agent');

    (container.querySelector('[data-testid="skill-run-show-me"]') as HTMLButtonElement).click();
    expect(onShowMe).toHaveBeenCalledWith(baseRun);

    (container.querySelector('[data-testid="skill-run-retry"]') as HTMLButtonElement).click();
    expect(onRetry).toHaveBeenCalledWith(baseRun, 'retry');

    root.render(
      <SkillRunView
        run={{ ...baseRun, status: 'running', failedStep: undefined }}
        onPauseToggle={onPauseToggle}
        onStop={onStop}
        onRetry={onRetry}
        onShowMe={onShowMe}
        onDismiss={vi.fn()}
      />,
    );

    await vi.waitFor(() => {
      expect(container.querySelector('[data-testid="skill-run-pause"]')).toBeTruthy();
    });
    (container.querySelector('[data-testid="skill-run-pause"]') as HTMLButtonElement).click();
    expect(onPauseToggle).toHaveBeenCalledWith('wf-1', false);

    (container.querySelector('[data-testid="skill-run-stop"]') as HTMLButtonElement).click();
    expect(onStop).toHaveBeenCalledWith('wf-1');

    root.render(
      <SkillRunView
        run={{ ...baseRun, status: 'interrupted', failedStep: undefined, interruptedStepIndex: 2 }}
        onPauseToggle={onPauseToggle}
        onStop={onStop}
        onRetry={onRetry}
        onShowMe={onShowMe}
        onDismiss={vi.fn()}
      />,
    );
    await vi.waitFor(() => {
      expect(container.querySelector('[data-testid="skill-run-resume-step"]')).toBeTruthy();
    });
    (container.querySelector('[data-testid="skill-run-resume-step"]') as HTMLButtonElement).click();
    expect(onRetry).toHaveBeenCalledWith(expect.objectContaining({ interruptedStepIndex: 2 }), 'resume');

    root.unmount();
  });
});
