import { CheckCircle2, Info, OctagonAlert, X } from 'lucide-react';
import type { ToastMessage } from '../types.ts';

interface ToastStackProps {
  toasts: ToastMessage[];
  onDismiss: (id: number) => void;
}

export function ToastStack({ toasts, onDismiss }: ToastStackProps) {
  if (toasts.length === 0) return null;

  return (
    <div
      aria-live="polite"
      className="fixed bottom-4 right-4 z-50 flex w-[calc(100vw-2rem)] max-w-sm flex-col gap-2"
    >
      {toasts.map((toast) => {
        const Icon =
          toast.tone === 'success'
            ? CheckCircle2
            : toast.tone === 'error'
              ? OctagonAlert
              : Info;
        const toneClass =
          toast.tone === 'success'
            ? 'text-emerald-600 dark:text-emerald-400'
            : toast.tone === 'error'
              ? 'text-rose-600 dark:text-rose-400'
              : 'text-cyan-600 dark:text-cyan-400';

        return (
          <div
            key={toast.id}
            className="flex items-start gap-2.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 shadow-lg dark:border-slate-800 dark:bg-[#131923] dark:text-slate-100"
          >
            <Icon className={`mt-0.5 h-4 w-4 shrink-0 ${toneClass}`} />
            <span className="flex-1 leading-snug">{toast.text}</span>
            <button
              type="button"
              onClick={() => onDismiss(toast.id)}
              aria-label="Dismiss notification"
              className="rounded p-0.5 text-slate-400 transition-colors hover:text-slate-700 dark:hover:text-slate-200"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        );
      })}
    </div>
  );
}
