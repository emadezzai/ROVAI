import React from 'react';
import type { SkillLockState } from '../state/types';

export interface SkillLockCardProps {
  lock: SkillLockState;
  onConnect: (catalogId?: string) => void;
  onRerun: (skillId: string) => void;
  onDismiss: () => void;
}

export const SkillLockCard: React.FC<SkillLockCardProps> = ({
  lock,
  onConnect,
  onRerun,
  onDismiss,
}) => {
  const missingNames = [
    ...lock.missing.filter((m) => !m.optional).map((m) => m.catalogId || m.serverId),
    ...lock.signIn,
  ];

  const primaryCatalog = lock.missing.find((m) => !m.optional)?.catalogId;

  return (
    <div className="agent-question skill-lock-card" data-testid="skill-lock-card" role="alert">
      <div className="agent-question-text">
        <strong>{lock.name}</strong> needs a connected MCP server before it can run.
      </div>
      {missingNames.length > 0 && (
        <div className="skill-lock-missing">Missing: {missingNames.join(', ')}</div>
      )}
      {lock.drift.length > 0 && (
        <div className="skill-lock-missing">
          Unavailable tools: {lock.drift.map((d) => `${d.serverName}.${d.tool}`).join(', ')}
        </div>
      )}
      <div className="agent-question-row">
        <button
          type="button"
          className="agent-question-send"
          data-testid="skill-lock-connect"
          onClick={() => onConnect(primaryCatalog)}
        >
          Connect
        </button>
        <button
          type="button"
          className="agent-question-dismiss"
          data-testid="skill-lock-rerun"
          onClick={() => onRerun(lock.skillId)}
        >
          Re-run
        </button>
        <button
          type="button"
          className="agent-question-dismiss"
          onClick={onDismiss}
        >
          Dismiss
        </button>
      </div>
    </div>
  );
};
