import { useEffect } from 'react';

export interface ToastState {
  id: number;
  message: string;
  variant: 'ok' | 'error';
}

interface ToastProps {
  toast: ToastState | null;
  onDismiss: () => void;
  durationMs?: number;
}

export function Toast({ toast, onDismiss, durationMs = 2200 }: ToastProps) {
  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(onDismiss, durationMs);
    return () => window.clearTimeout(timer);
  }, [toast, durationMs, onDismiss]);

  if (!toast) return null;

  return (
    <div
      className={toast.variant === 'error' ? 'toast toast--error' : 'toast'}
      role="status"
      aria-live="polite"
    >
      {toast.message}
    </div>
  );
}
