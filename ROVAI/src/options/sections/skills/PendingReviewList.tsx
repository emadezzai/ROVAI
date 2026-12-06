import React from 'react';
import type { PendingReviewEntry } from '../../../shared/skills/install';

export interface PendingReviewListProps {
  entries: PendingReviewEntry[];
  onReview: (entry: PendingReviewEntry) => void;
  onDismiss: (id: string) => void;
}

export const PendingReviewList: React.FC<PendingReviewListProps> = ({
  entries,
  onReview,
  onDismiss,
}) => {
  return (
    <div className="skill-pending-list" data-testid="skills-pending-review-list">
      {entries.map((entry) => (
        <div key={entry.id} className="skill-update-row" data-testid={`pending-skill-${entry.slug}`}>
          <span>
            <strong>{entry.name}</strong> (/{entry.slug}) · {entry.filePaths.length} files
          </span>
          <div className="skill-steps-actions">
            <button
              type="button"
              className="primary-btn"
              data-testid={`pending-review-btn-${entry.slug}`}
              onClick={() => onReview(entry)}
            >
              Review &amp; install
            </button>
            <button
              type="button"
              className="secondary-btn"
              onClick={() => onDismiss(entry.id)}
            >
              Dismiss
            </button>
          </div>
        </div>
      ))}
    </div>
  );
};
