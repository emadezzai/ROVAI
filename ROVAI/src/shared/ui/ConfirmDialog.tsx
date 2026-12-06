import React, { useEffect } from 'react';
import { createRoot } from 'react-dom/client';

export type ConfirmVariant = 'danger' | 'warning' | 'info';

export interface ConfirmOptions {
  title: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  variant?: ConfirmVariant;
}

export interface ConfirmDialogProps extends ConfirmOptions {
  isOpen: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

export const ConfirmDialog: React.FC<ConfirmDialogProps> = ({
  isOpen,
  title,
  message,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  variant = 'info',
  onConfirm,
  onCancel,
}) => {
  useEffect(() => {
    if (!isOpen) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onCancel();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onCancel]);

  if (!isOpen) return null;

  const getConfirmColor = () => {
    switch (variant) {
      case 'danger':
        return '#ef4444';
      case 'warning':
        return '#f59e0b';
      case 'info':
      default:
        return 'var(--accent, #FF4F01)';
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="confirm-title"
      aria-describedby="confirm-message"
      className="cc-modal-backdrop"
      data-testid="confirm-dialog-backdrop"
      style={{
        position: 'fixed',
        inset: 0,
        backgroundColor: 'rgba(0, 0, 0, 0.45)',
        backdropFilter: 'blur(2px)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        zIndex: 999999,
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) onCancel();
      }}
    >
      <div
        className="cc-modal-card"
        data-testid="confirm-dialog-card"
        style={{
          background: 'var(--bg-card, #ffffff)',
          borderRadius: '12px',
          padding: '20px',
          maxWidth: '400px',
          width: '90%',
          boxShadow: '0 20px 25px -5px rgba(0, 0, 0, 0.2)',
          border: '1px solid var(--border-color, rgba(0, 0, 0, 0.08))',
        }}
      >
        <h3
          id="confirm-title"
          data-testid="confirm-title"
          style={{ margin: '0 0 8px 0', fontSize: '16px', fontWeight: 600, color: 'var(--text-primary, #111827)' }}
        >
          {title}
        </h3>
        <p
          id="confirm-message"
          data-testid="confirm-message"
          style={{ margin: '0 0 20px 0', fontSize: '13px', color: 'var(--text-secondary, #6b7280)', lineHeight: 1.5 }}
        >
          {message}
        </p>

        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
          <button
            type="button"
            onClick={onCancel}
            className="nav-btn-skip"
            data-testid="btn-confirm-cancel"
            style={{ padding: '6px 14px', fontSize: '13px', cursor: 'pointer' }}
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className="nav-btn-next"
            data-testid="btn-confirm-accept"
            style={{
              padding: '6px 14px',
              fontSize: '13px',
              cursor: 'pointer',
              backgroundColor: getConfirmColor(),
              borderColor: getConfirmColor(),
            }}
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
};

export function confirm(options: ConfirmOptions): Promise<boolean> {
  return new Promise((resolve) => {
    const mountNode = document.createElement('div');
    document.body.appendChild(mountNode);
    const root = createRoot(mountNode);

    const cleanup = () => {
      root.unmount();
      mountNode.remove();
    };

    const handleConfirm = () => {
      cleanup();
      resolve(true);
    };

    const handleCancel = () => {
      cleanup();
      resolve(false);
    };

    root.render(
      <ConfirmDialog
        isOpen={true}
        {...options}
        onConfirm={handleConfirm}
        onCancel={handleCancel}
      />,
    );
  });
}
