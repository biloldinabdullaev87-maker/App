import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { CheckCircle2, Info, Loader2, X, XCircle } from 'lucide-react';
import { ToastDeduper } from '../../utils/reliability';

export type ToastKind = 'success' | 'error' | 'info' | 'loading';

export interface ToastOptions {
  kind?: ToastKind;
  title?: string;
  durationMs?: number;
  id?: string;
}

export interface ToastItem {
  id: string;
  kind: ToastKind;
  message: string;
  title?: string;
  createdAt: number;
}

interface ToastContextValue {
  showToast: (message: string, options?: ToastOptions) => string | null;
  dismissToast: (id: string) => void;
  clearToasts: () => void;
}

const ToastContext = createContext<ToastContextValue>({
  showToast: () => null,
  dismissToast: () => {},
  clearToasts: () => {},
});

export function useToast() {
  return useContext(ToastContext);
}

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const deduperRef = useRef(new ToastDeduper({ windowMs: 2400 }));
  const timersRef = useRef<Map<string, number>>(new Map());

  const dismissToast = useCallback((id: string) => {
    const timer = timersRef.current.get(id);
    if (timer !== undefined) {
      window.clearTimeout(timer);
      timersRef.current.delete(id);
    }
    setToasts((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const clearToasts = useCallback(() => {
    timersRef.current.forEach((timer) => window.clearTimeout(timer));
    timersRef.current.clear();
    setToasts([]);
  }, []);

  useEffect(() => {
    return () => {
      timersRef.current.forEach((timer) => window.clearTimeout(timer));
      timersRef.current.clear();
    };
  }, []);

  const showToast = useCallback(
    (message: string, options?: ToastOptions): string | null => {
      const cleanMsg = message.trim();
      if (!cleanMsg) return null;
      const kind: ToastKind = options?.kind ?? 'info';

      if (kind !== 'loading' && !options?.id && !deduperRef.current.shouldEmit(kind, cleanMsg)) {
        return null;
      }

      const id =
        options?.id ||
        `toast_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;

      const existingTimer = timersRef.current.get(id);
      if (existingTimer !== undefined) {
        window.clearTimeout(existingTimer);
        timersRef.current.delete(id);
      }

      setToasts((prev) => {
        const nextItem: ToastItem = {
          id,
          kind,
          message: cleanMsg,
          title: options?.title,
          createdAt: Date.now(),
        };
        const withoutSame = prev.filter((t) => t.id !== id);
        return [...withoutSame.slice(-2), nextItem];
      });

      const defaultDuration =
        kind === 'loading' ? 15000 : kind === 'error' ? 4800 : 3200;
      const duration = options?.durationMs ?? defaultDuration;
      if (duration > 0) {
        const timer = window.setTimeout(() => {
          dismissToast(id);
        }, duration);
        timersRef.current.set(id, timer);
      }

      return id;
    },
    [dismissToast],
  );

  const value = useMemo(
    () => ({ showToast, dismissToast, clearToasts }),
    [showToast, dismissToast, clearToasts],
  );

  return (
    <ToastContext.Provider value={value}>
      {children}
      <div
        aria-live="polite"
        aria-relevant="additions text"
        className="pointer-events-none fixed inset-x-0 top-3 z-[220] flex flex-col items-center gap-2 px-4 sm:items-end sm:top-5 sm:right-5 sm:left-auto"
        style={{ paddingTop: 'env(safe-area-inset-top, 0px)' }}
      >
        {toasts.map((toast) => {
          const isError = toast.kind === 'error';
          const isSuccess = toast.kind === 'success';
          const isLoading = toast.kind === 'loading';
          return (
            <div
              key={toast.id}
              role={isError ? 'alert' : 'status'}
              className={`pointer-events-auto flex w-full max-w-sm items-start gap-2.5 rounded-2xl border px-3.5 py-2.5 shadow-[0_14px_38px_rgba(0,0,0,0.22)] backdrop-blur-2xl transition-all duration-200 ${
                isError
                  ? 'border-red-400/35 bg-slate-950/90 text-red-100'
                  : isSuccess
                    ? 'border-emerald-400/35 bg-slate-950/90 text-emerald-50'
                    : 'border-white/15 bg-slate-950/88 text-slate-100'
              }`}
            >
              <div className="mt-0.5 shrink-0">
                {isError ? (
                  <XCircle className="h-4.5 w-4.5 text-red-400" />
                ) : isSuccess ? (
                  <CheckCircle2 className="h-4.5 w-4.5 text-emerald-400" />
                ) : isLoading ? (
                  <Loader2 className="h-4.5 w-4.5 animate-spin text-sky-400" />
                ) : (
                  <Info className="h-4.5 w-4.5 text-sky-400" />
                )}
              </div>
              <div className="min-w-0 flex-1 text-[13px] leading-snug">
                {toast.title ? (
                  <div className="font-semibold text-white">{toast.title}</div>
                ) : null}
                <div className="break-words text-slate-200">{toast.message}</div>
              </div>
              <button
                type="button"
                onClick={() => dismissToast(toast.id)}
                aria-label="Закрыть уведомление"
                className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-slate-400 transition hover:bg-white/10 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          );
        })}
      </div>
    </ToastContext.Provider>
  );
}
