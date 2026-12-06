import React from 'react';
import { ErrorIcon } from './icons';

export interface ErrorStateProps {
  error?: Error | null;
  title?: string;
  onRetry?: () => void;
  variant?: 'default' | 'card' | 'inline' | 'fullscreen';
  className?: string;
}

export function getErrorTitle(error?: Error | null): string {
  if (!error) return 'An error occurred';
  const msg = error.message?.toLowerCase() || '';
  if (msg.includes('network') || msg.includes('fetch') || msg.includes('connection')) return 'Connection Error';
  if (msg.includes('rate limit') || error.name === 'RateLimitError') return 'Too Many Requests';
  if (msg.includes('unauthorized') || msg.includes('auth') || error.name === 'AuthError') return 'Authentication Required';
  if (msg.includes('quota') || error.name === 'QuotaExceededError') return 'Quota Exceeded';
  if (error.name === 'ToolError') return 'Tool Execution Failed';
  return 'Something Went Wrong';
}

export const ErrorState: React.FC<ErrorStateProps> = ({
  error,
  title,
  onRetry,
  variant = 'default',
  className = '',
}) => {
  const displayTitle = title || getErrorTitle(error);
  const displayMessage = error?.message || 'An unexpected error occurred. Please try again.';

  return (
    <div
      className={`cc-error cc-error-${variant} ${className}`}
      data-testid="error-state"
      role="alert"
      style={{
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        textAlign: 'center',
        padding: variant === 'inline' ? '8px 12px' : '24px 16px',
        gap: '8px',
        borderRadius: '8px',
        background: variant === 'card' ? 'var(--bg-card, rgba(239, 68, 68, 0.05))' : 'transparent',
        border: variant === 'card' ? '1px solid rgba(239, 68, 68, 0.2)' : 'none',
      }}
    >
      <div style={{ color: 'var(--error, #ef4444)' }}>
        <ErrorIcon size={variant === 'inline' ? 18 : 28} />
      </div>
      <h3
        style={{
          margin: 0,
          fontSize: variant === 'inline' ? '13px' : '15px',
          fontWeight: 600,
          color: 'var(--text-primary, #111827)',
        }}
        data-testid="error-title"
      >
        {displayTitle}
      </h3>
      <p
        style={{
          margin: 0,
          fontSize: variant === 'inline' ? '12px' : '13px',
          color: 'var(--text-secondary, #6b7280)',
          maxWidth: '360px',
        }}
        data-testid="error-message"
      >
        {displayMessage}
      </p>
      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className="nav-btn-next"
          data-testid="btn-retry"
          style={{
            marginTop: '6px',
            padding: '6px 14px',
            fontSize: '12px',
            cursor: 'pointer',
          }}
        >
          Try Again
        </button>
      )}
    </div>
  );
};
