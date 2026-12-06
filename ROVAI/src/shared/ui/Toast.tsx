import React from 'react';
import { CheckIcon, ErrorIcon, InfoIcon, CloseIcon } from './icons';

export type ToastType = 'info' | 'success' | 'warning' | 'error';

export interface ToastItem {
  id: string;
  type: ToastType;
  title: string;
  description?: string;
  duration?: number;
  action?: { label: string; onClick: () => void };
}

export interface ToastProps {
  toast: ToastItem;
  onDismiss: (id: string) => void;
}

export const Toast: React.FC<ToastProps> = ({ toast, onDismiss }) => {
  const getIcon = () => {
    switch (toast.type) {
      case 'success':
        return <CheckIcon size={16} color="#10b981" />;
      case 'error':
        return <ErrorIcon size={16} color="#ef4444" />;
      case 'warning':
        return <ErrorIcon size={16} color="#f59e0b" />;
      case 'info':
      default:
        return <InfoIcon size={16} color="#3b82f6" />;
    }
  };

  return (
    <div
      role="alert"
      className={`cc-toast cc-toast-${toast.type}`}
      data-testid={`toast-${toast.id}`}
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: '10px',
        padding: '10px 14px',
        borderRadius: '8px',
        background: 'var(--bg-card, #ffffff)',
        color: 'var(--text-primary, #111827)',
        boxShadow: '0 8px 24px rgba(0, 0, 0, 0.15)',
        border: '1px solid var(--border-color, rgba(0,0,0,0.08))',
        minWidth: '260px',
        maxWidth: '380px',
        pointerEvents: 'auto',
        animation: 'cc-toast-in 0.25s cubic-bezier(0.16, 1, 0.3, 1)',
      }}
    >
      <div style={{ display: 'flex', flexShrink: 0 }}>{getIcon()}</div>
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ fontSize: '13px', fontWeight: 600 }}>{toast.title}</div>
        {toast.description && (
          <div style={{ fontSize: '12px', color: 'var(--text-secondary, #6b7280)', marginTop: '2px' }}>
            {toast.description}
          </div>
        )}
      </div>
      {toast.action && (
        <button
          type="button"
          onClick={toast.action.onClick}
          className="nav-btn-next"
          style={{ fontSize: '11px', padding: '4px 8px' }}
        >
          {toast.action.label}
        </button>
      )}
      <button
        type="button"
        onClick={() => onDismiss(toast.id)}
        data-testid="btn-dismiss-toast"
        aria-label="Dismiss toast"
        style={{
          background: 'none',
          border: 'none',
          padding: '2px',
          cursor: 'pointer',
          color: 'var(--text-secondary, #9ca3af)',
          display: 'flex',
          alignItems: 'center',
        }}
      >
        <CloseIcon size={14} />
      </button>
    </div>
  );
};
