import React from 'react';

export interface EmptyStateProps {
  icon?: React.ReactNode;
  title: string;
  description?: string;
  action?: {
    label: string;
    onClick: () => void;
  };
  className?: string;
}

export const EmptyState: React.FC<EmptyStateProps> = ({
  icon,
  title,
  description,
  action,
  className = '',
}) => {
  return (
    <div
      className={`cc-empty ${className}`}
      data-testid="empty-state"
      style={{
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        textAlign: 'center',
        padding: '32px 16px',
        gap: '10px',
      }}
    >
      {icon && (
        <div
          className="cc-empty-icon"
          data-testid="empty-icon"
          style={{
            color: 'var(--text-secondary, #9ca3af)',
            marginBottom: '4px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          {icon}
        </div>
      )}

      <h3
        style={{
          margin: 0,
          fontSize: '15px',
          fontWeight: 600,
          color: 'var(--text-primary, #111827)',
        }}
        data-testid="empty-title"
      >
        {title}
      </h3>

      {description && (
        <p
          style={{
            margin: 0,
            fontSize: '13px',
            color: 'var(--text-secondary, #6b7280)',
            maxWidth: '320px',
            lineHeight: 1.4,
          }}
          data-testid="empty-description"
        >
          {description}
        </p>
      )}

      {action && (
        <button
          type="button"
          onClick={action.onClick}
          className="nav-btn-next"
          data-testid="btn-empty-action"
          style={{
            marginTop: '8px',
            padding: '6px 14px',
            fontSize: '12px',
            cursor: 'pointer',
          }}
        >
          {action.label}
        </button>
      )}
    </div>
  );
};
