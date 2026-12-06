import React from 'react';
import type { PendingUpdate } from '../../../shared/skills/fetch-package';

export interface UpdateCardProps {
  updates: PendingUpdate[];
  onReviewUpdate: (u: PendingUpdate) => void;
  onDismiss: (skillId: string) => void;
}

export const UpdateCard: React.FC<UpdateCardProps> = ({
  updates,
  onReviewUpdate,
  onDismiss,
}) => {
  if (updates.length === 0) return null;

  return (
    <div className="skills-banner skills-banner--info skill-update-card" data-testid="skill-updates-card">
      <strong>{updates.length} skill update(s) available:</strong>
      <div className="skill-update-list">
        {updates.map((u) => (
          <div key={u.existing.id} className="skill-update-row" data-testid={`skill-update-row-${u.existing.slug}`}>
            <span>
              <strong>{u.existing.name}</strong>
              {u.newCapabilities.length > 0 && (
                <span className="skill-table-missing-badge">
                  {' '}
                  +{u.newCapabilities.length} new capability(ies)
                </span>
              )}
            </span>
            <div className="skill-steps-actions">
              <button
                type="button"
                className="primary-btn"
                data-testid={`skill-review-update-${u.existing.slug}`}
                onClick={() => onReviewUpdate(u)}
              >
                Review update
              </button>
              <button
                type="button"
                className="secondary-btn"
                onClick={() => onDismiss(u.existing.id)}
              >
                Dismiss
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};
