import React from 'react';
import type { RecorderState } from '../state/types';

export interface RecorderPanelProps {
  recorder: RecorderState;
  onStop: () => void;
  onDismiss: () => void;
}

export const RecorderPanel: React.FC<RecorderPanelProps> = ({
  recorder,
  onStop,
  onDismiss,
}) => {
  return (
    <section
      className="agent-question skill-recorder-panel"
      data-testid="recorder-panel"
      aria-label="Workflow recorder"
    >
      <div className="skill-run-header">
        <strong>
          {recorder.active
            ? `Recording steps on tab… (${recorder.steps.length} captured)`
            : `Recorded ${recorder.steps.length} draft steps`}
        </strong>
        <div className="skill-run-controls">
          {recorder.active ? (
            <button
              type="button"
              className="agent-question-dismiss skill-run-stop-btn"
              data-testid="recorder-stop-btn"
              onClick={onStop}
            >
              Stop recording
            </button>
          ) : (
            <button
              type="button"
              className="agent-question-dismiss"
              data-testid="recorder-dismiss-btn"
              onClick={onDismiss}
            >
              Done
            </button>
          )}
        </div>
      </div>

      {recorder.steps.length > 0 && (
        <ol className="skill-run-steps" data-testid="recorder-draft-steps">
          {recorder.steps.map((s, idx) => (
            <li key={s.id} className="skill-run-step" data-testid={`recorder-step-${idx}`}>
              <span className="skill-run-step-type">{s.type}</span>
              <span className="skill-run-step-text">{s.instruction}</span>
              {s.target?.selector && <code>{s.target.selector}</code>}
            </li>
          ))}
        </ol>
      )}
    </section>
  );
};
