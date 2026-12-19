import type { ReactNode } from 'react';

export type ToastTone = 'info' | 'success' | 'warning' | 'danger';

export interface ToastProps {
  open: boolean;
  message: ReactNode;
  tone?: ToastTone;
}

export function Toast({ open, message, tone = 'info' }: ToastProps) {
  if (!open) return null;

  return (
    <div className={`tds-toast tds-toast--${tone}`} role="status" aria-live="polite">
      <span className="tds-toast__dot" aria-hidden="true" />
      <span>{message}</span>
    </div>
  );
}
