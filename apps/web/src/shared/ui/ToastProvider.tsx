import { Toast, type ToastTone } from '@repo/ui';
import { createContext, type ReactNode, useCallback, useContext, useEffect, useState } from 'react';

interface ToastState {
  open: boolean;
  message: string;
  tone: ToastTone;
}

interface ToastContextValue {
  showToast: (message: string, tone?: ToastTone) => void;
}

const ToastContext = createContext<ToastContextValue | null>(null);

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toast, setToast] = useState<ToastState>({
    open: false,
    message: '',
    tone: 'info',
  });

  const showToast = useCallback((message: string, tone: ToastTone = 'info') => {
    setToast({ open: true, message, tone });
  }, []);

  useEffect(() => {
    if (!toast.open) return;
    const timer = window.setTimeout(() => setToast((prev) => ({ ...prev, open: false })), 2800);
    return () => window.clearTimeout(timer);
  }, [toast]);

  return (
    <ToastContext.Provider value={{ showToast }}>
      {children}
      <Toast open={toast.open} message={toast.message} tone={toast.tone} />
    </ToastContext.Provider>
  );
}

export function useToast(): ToastContextValue {
  const ctx = useContext(ToastContext);
  if (!ctx) {
    throw new Error('useToast must be used within ToastProvider');
  }
  return ctx;
}
