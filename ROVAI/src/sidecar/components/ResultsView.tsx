import React from 'react';
import { MSG } from '../../shared/ipc/types';

export interface ResultRunItem {
  id: string;
  skillId: string;
  skillSlug?: string;
  skillName?: string;
  scheduleId?: string;
  approvalId?: string;
  trigger: string;
  status: 'running' | 'waiting' | 'done' | 'error' | 'stopped' | 'missed';
  startedAt: number;
  finishedAt?: number;
  summary?: string;
  error?: string;
  unread?: boolean;
}

export interface ResultsViewProps {
  runs: ResultRunItem[];
  highlightRunId?: string | null;
  onReview: (run: ResultRunItem) => void;
  onRunNow: (scheduleId: string) => void;
  onMarkAllRead: () => void;
}

async function sendMsg(type: string, payload?: unknown): Promise<void> {
  if (typeof chrome === 'undefined' || !chrome.runtime?.sendMessage) return;
  await chrome.runtime.sendMessage({ type, payload }).catch(() => {});
}

export const ResultsView: React.FC<ResultsViewProps> = ({
  runs,
  highlightRunId,
  onReview,
  onRunNow,
  onMarkAllRead,
}) => {
  const unreadCount = runs.filter((r) => r.unread).length;

  return (
    <div className="tasks-section" data-testid="results-inbox">
      <div
        className="tasks-section-title"
        style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}
      >
        <span>
          Results {unreadCount > 0 ? <strong data-testid="results-unread-badge">({unreadCount})</strong> : null}
        </span>
        {unreadCount > 0 && (
          <button type="button" className="task-btn" onClick={onMarkAllRead}>
            Mark all read
          </button>
        )}
      </div>

      {runs.length === 0 ? (
        <div className="tasks-empty" data-testid="results-empty">
          No scheduled run results yet.
        </div>
      ) : (
        runs.map((run) => {
          const highlighted = highlightRunId && run.id === highlightRunId;
          return (
            <div
              key={run.id}
              data-testid={`result-run-${run.id}`}
              className={`task-row${highlighted ? ' is-highlighted' : ''}`}
            >
              <div className="task-info">
                <span
                  className={`task-status-dot ${
                    run.status === 'done'
                      ? 'done'
                      : run.status === 'waiting'
                        ? 'paused'
                        : run.status === 'error' || run.status === 'missed'
                          ? 'error'
                          : 'running'
                  }`}
                />
                <span className="task-name">
                  {run.skillName || run.skillSlug || run.skillId}
                  {run.unread ? ' •' : ''}
                </span>
                <span className="task-meta">
                  {run.status} · {new Date(run.startedAt).toLocaleString()}
                  {run.summary ? ` · ${run.summary}` : ''}
                </span>
              </div>
              <div className="task-actions">
                {(run.status === 'waiting' || run.status === 'error') && (
                  <button
                    type="button"
                    className="task-btn"
                    data-testid={`result-review-${run.id}`}
                    onClick={() => {
                      void sendMsg(MSG.RUN_MARK_READ, { runId: run.id });
                      onReview(run);
                    }}
                  >
                    Review
                  </button>
                )}
                {run.scheduleId && (
                  <button
                    type="button"
                    className="task-btn"
                    onClick={() => onRunNow(run.scheduleId!)}
                  >
                    Run now
                  </button>
                )}
              </div>
            </div>
          );
        })
      )}
    </div>
  );
};

export default ResultsView;
