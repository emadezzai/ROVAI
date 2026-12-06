import React, { createContext, useContext, useState, useCallback, useEffect, ReactNode } from 'react';
import { Toast, ToastItem, ToastType } from './Toast';

export interface ToastOptions {
  description?: string;
  duration?: number;
  action?: { label: string; onClick: () => void };
}

export interface ToastContextValue {
  showToast: (type: ToastType, title: string, options?: ToastOptions) => string;
  dismissToast: (id: string) => void;
  success: (title: string, options?: ToastOptions) => string;
  error: (title: string, options?: ToastOptions) => string;
  info: (title: string, options?: ToastOptions) => string;
  warning: (title: string, options?: ToastOptions) => string;
}

const ToastContext = createContext<ToastContextValue | null>(null);

let globalShowToast: ((type: ToastType, title: string, options?: ToastOptions) => string) | null = null;

export function toast(type: ToastType, title: string, options?: ToastOptions): string {
  if (globalShowToast) {
    return globalShowToast(type, title, options);
  }
  return '';
}

toast.success = (title: string, options?: ToastOptions) => toast('success', title, options);
toast.error = (title: string, options?: ToastOptions) => toast('error', title, options);
toast.info = (title: string, options?: ToastOptions) => toast('info', title, options);
toast.warning = (title: string, options?: ToastOptions) => toast('warning', title, options);

export const useToast = (): ToastContextValue => {
  const ctx = useContext(ToastContext);
  if (!ctx) {
    throw new Error('useToast must be used within a ToastProvider');
  }
  return ctx;
};

export interface ToastProviderProps {
  children: ReactNode;
}

export const ToastProvider: React.FC<ToastProviderProps> = ({ children }) => {
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const showToast = useCallback(
    (type: ToastType, title: string, options: ToastOptions = {}): string => {
      const id = `toast-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      const duration = options.duration ?? 4000;

      const newToast: ToastItem = {
        id,
        type,
        title,
        description: options.description,
        duration,
        action: options.action,
      };

      setToasts((prev) => [...prev, newToast]);

      if (duration > 0) {
        setTimeout(() => {
          dismissToast(id);
        }, duration);
      }

      return id;
    },
    [dismissToast],
  );

  useEffect(() => {
    globalShowToast = showToast;
    return () => {
      globalShowToast = null;
    };
  }, [showToast]);

  const value: ToastContextValue = {
    showToast,
    dismissToast,
    success: (t, o) => showToast('success', t, o),
    error: (t, o) => showToast('error', t, o),
    info: (t, o) => showToast('info', t, o),
    warning: (t, o) => showToast('warning', t, o),
  };

  return (
    <ToastContext.Provider value={value}>
      {children}
      <div
        className="cc-toast-container"
        data-testid="toast-container"
        style={{
          position: 'fixed',
          top: '16px',
          right: '16px',
          zIndex: 99999,
          display: 'flex',
          flexDirection: 'column',
          gap: '8px',
          pointerEvents: 'none',
        }}
      >
        {toasts.map((t) => (
          <Toast key={t.id} toast={t} onDismiss={dismissToast} />
        ))}
      </div>
    </ToastContext.Provider>
  );
};
