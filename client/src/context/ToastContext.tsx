import { createContext, useCallback, useContext, useMemo, useRef, useState, type ReactNode } from 'react';

type ToastType = 'success' | 'error' | 'info' | 'warning';

interface ToastMessage {
  id: number;
  type: ToastType;
  message: string;
}

interface ToastContextValue {
  notify: (type: ToastType, message: string) => void;
  success: (message: string) => void;
  error: (message: string) => void;
  info: (message: string) => void;
  warning: (message: string) => void;
}

const TOAST_ICONS: Record<ToastType, string> = {
  success: 'bi-check-circle-fill',
  error: 'bi-x-circle-fill',
  info: 'bi-info-circle-fill',
  warning: 'bi-exclamation-triangle-fill',
};

const ToastContext = createContext<ToastContextValue | null>(null);

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const recentRef = useRef<Map<string, number>>(new Map());

  const dismiss = useCallback((id: number) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const notify = useCallback(
    (type: ToastType, message: string) => {
      const key = `${type}:${message}`;
      const now = Date.now();
      const lastSeen = recentRef.current.get(key) ?? 0;
      if (now - lastSeen < 1500) {
        return;
      }
      recentRef.current.set(key, now);

      const id = now + Math.floor(Math.random() * 10000);
      setToasts((prev) => {
        if (prev.some((t) => t.type === type && t.message === message)) {
          return prev;
        }
        return [...prev.slice(-4), { id, type, message }];
      });
      window.setTimeout(() => dismiss(id), 4500);
    },
    [dismiss]
  );

  const value = useMemo<ToastContextValue>(
    () => ({
      notify,
      success: (msg) => notify('success', msg),
      error: (msg) => notify('error', msg),
      info: (msg) => notify('info', msg),
      warning: (msg) => notify('warning', msg),
    }),
    [notify]
  );

  return (
    <ToastContext.Provider value={value}>
      {children}
      <div className="toast-stack" role="status" aria-live="polite">
        {toasts.map((t) => (
          <div key={t.id} className={`toast-item ${t.type}`}>
            <div className="d-flex align-items-center gap-2">
              <i className={`bi ${TOAST_ICONS[t.type]} fs-5 flex-shrink-0`} aria-hidden="true" />
              <span>{t.message}</span>
            </div>
            <button
              type="button"
              className="toast-close"
              aria-label="Close notification"
              onClick={() => dismiss(t.id)}
            >
              &times;
            </button>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast(): ToastContextValue {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error('useToast must be used within ToastProvider');
  return ctx;
}
