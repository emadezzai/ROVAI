import React from 'react';
import type { WorkflowRunState } from '../state/types';

export interface SkillRunViewProps {
  run: WorkflowRunState;
  onPauseToggle: (runId: string, paused: boolean) => void;
  onStop: (runId: string) => void;
  onRetry: (run: WorkflowRunState, mode: 'retry' | 'agent' | 'resume') => void;
  onShowMe: (run: WorkflowRunState) => void;
  onDismiss: () => void;
}

const STATUS_BADGE: Record<string, string> = {
  pending: '○',
  running: '◐',
  done: '✓',
  failed: '✕',
  skipped: '↷',
  stopped: '■',
  paused: '❚❚',
};

export const SkillRunView: React.FC<SkillRunViewProps> = ({
  run,
  onPauseToggle,
  onStop,
  onRetry,
  onShowMe,
  onDismiss,
}) => {
  const isActive = run.status === 'running' || run.status === 'paused';

  return (
    <section
      className="agent-question skill-run-view"
      data-testid="skill-run-view"
      aria-label={`Workflow run: ${run.name}`}
    >
      <div className="skill-run-header">
        <div>
          <strong>/{run.slug}</strong> <span>· {run.name}</span>{' '}
          <span className="skill-run-status-pill" data-testid="skill-run-status">
            {run.status}
          </span>
        </div>
        <div className="skill-run-controls">
          {isActive && (
            <>
              <button
                type="button"
                className="agent-question-dismiss"
                data-testid="skill-run-pause"
                onClick={() => onPauseToggle(run.runId, run.status === 'paused')}
              >
                {run.status === 'paused' ? 'Resume' : 'Pause'}
              </button>
              <button
                type="button"
                className="agent-question-dismiss skill-run-stop-btn"
                data-testid="skill-run-stop"
                onClick={() => onStop(run.runId)}
              >
                Stop
              </button>
            </>
          )}
          {!isActive && (
            <button
              type="button"
              className="agent-question-dismiss"
              onClick={onDismiss}
            >
              Dismiss
            </button>
          )}
        </div>
      </div>

      <ol className="skill-run-steps" data-testid="skill-run-steps">
        {run.steps.map((s, idx) => (
          <li
            key={s.id}
            className={`skill-run-step skill-run-step--${s.status}`}
            data-testid={`skill-run-step-${idx}`}
          >
            <span className="skill-run-step-icon" aria-hidden="true">
              {STATUS_BADGE[s.status] ?? '○'}
            </span>
            <span className="skill-run-step-type">{s.type}</span>
            <span className="skill-run-step-text">{s.instruction}</span>
            {typeof s.ms === 'number' && s.status !== 'pending' && (
              <span className="skill-run-step-ms">{s.ms}ms</span>
            )}
            {s.note && <span className="skill-run-step-note">{s.note}</span>}
          </li>
        ))}
      </ol>

      {run.status === 'failed' && run.failedStep && (
        <div className="skill-run-failure" data-testid="skill-run-failure" role="alert">
          <div>
            Failed at step {run.failedStep.index + 1}: {run.failedStep.error}
          </div>
          <div className="agent-question-row">
            <button
              type="button"
              className="agent-question-send"
              data-testid="skill-run-find-agent"
              onClick={() => onRetry(run, 'agent')}
            >
              Let agent find it
            </button>
            <button
              type="button"
              className="agent-question-dismiss"
              data-testid="skill-run-show-me"
              onClick={() => onShowMe(run)}
            >
              Show me
            </button>
            <button
              type="button"
              className="agent-question-dismiss"
              data-testid="skill-run-retry"
              onClick={() => onRetry(run, 'retry')}
            >
              Retry
            </button>
          </div>
        </div>
      )}

      {run.status === 'interrupted' && (
        <div className="skill-run-failure" data-testid="skill-run-interrupted" role="alert">
          <div>Interrupted at step {(run.interruptedStepIndex ?? 0) + 1}</div>
          <div className="agent-question-row">
            <button
              type="button"
              className="agent-question-send"
              data-testid="skill-run-resume-step"
              onClick={() => onRetry(run, 'resume')}
            >
              Resume from step {(run.interruptedStepIndex ?? 0) + 1}
            </button>
          </div>
        </div>
      )}
    </section>
  );
};
