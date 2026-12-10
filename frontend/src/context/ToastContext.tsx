import {
  createContext,
  useCallback,
  useContext,
  useState,
  type ReactNode,
} from 'react';
import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react';
import { cn } from '@/utils/cn';

type ToastTone = 'success' | 'error' | 'info';

interface ToastMessage {
  id: string;
  tone: ToastTone;
  title: string;
  description?: string;
}

interface ToastContextValue {
  showToast: (toast: Omit<ToastMessage, 'id'>) => void;
}

const ToastContext = createContext<ToastContextValue | null>(null);

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const dismiss = useCallback((id: string) => {
    setToasts((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const showToast = useCallback(
    ({ tone, title, description }: Omit<ToastMessage, 'id'>) => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      setToasts((prev) => [...prev.slice(-3), { id, tone, title, description }]);
      window.setTimeout(() => {
        dismiss(id);
      }, 4500);
    },
    [dismiss],
  );

  return (
    <ToastContext.Provider value={{ showToast }}>
      {children}
      <div
        aria-live="polite"
        className="fixed right-4 bottom-4 z-50 flex w-full max-w-sm flex-col gap-2.5 px-4 sm:px-0"
      >
        {toasts.map((toast) => {
          const Icon =
            toast.tone === 'success'
              ? CheckCircle2
              : toast.tone === 'error'
                ? AlertCircle
                : Info;
          return (
            <div
              key={toast.id}
              role="status"
              className={cn(
                'flex items-start gap-3 rounded-xl border bg-surface p-3.5 shadow-lg',
                toast.tone === 'success' && 'border-l-4 border-l-[#15803D]',
                toast.tone === 'error' && 'border-l-4 border-l-[#B91C1C]',
                toast.tone === 'info' && 'border-l-4 border-l-brand-teal',
              )}
            >
              <Icon
                className={cn(
                  'mt-0.5 h-4.5 w-4.5 shrink-0',
                  toast.tone === 'success' && 'text-[#15803D]',
                  toast.tone === 'error' && 'text-[#B91C1C]',
                  toast.tone === 'info' && 'text-deep-teal',
                )}
              />
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold text-primary-navy">
                  {toast.title}
                </p>
                {toast.description && (
                  <p className="mt-0.5 text-xs text-text-secondary">
                    {toast.description}
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={() => dismiss(toast.id)}
                className="rounded p-0.5 text-text-muted hover:text-primary-navy cursor-pointer"
                aria-label="Dismiss notification"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          );
        })}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast(): ToastContextValue {
  const ctx = useContext(ToastContext);
  if (!ctx) {
    throw new Error('useToast must be used within a ToastProvider');
  }
  return ctx;
}
