import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react';
import { useToast } from '../../hooks/useToast';
import type { ToastVariant } from '../../types';
import { cn } from '../../utils/cn';

const variantStyles: Record<ToastVariant, { icon: typeof Info; iconClass: string }> = {
  info: { icon: Info, iconClass: 'text-primary' },
  success: { icon: CheckCircle2, iconClass: 'text-success' },
  warning: { icon: AlertCircle, iconClass: 'text-warning' },
  error: { icon: AlertCircle, iconClass: 'text-danger' },
};

export function ToastContainer() {
  const { toasts, dismissToast } = useToast();

  if (toasts.length === 0) return null;

  return (
    <div
      aria-live="polite"
      aria-atomic="false"
      className="pointer-events-none fixed bottom-4 right-4 z-[60] flex w-[calc(100vw-2rem)] max-w-sm flex-col gap-2.5 sm:bottom-6 sm:right-6"
    >
      {toasts.map((toast) => {
        const { icon: Icon, iconClass } = variantStyles[toast.variant];
        return (
          <div
            key={toast.id}
            role={toast.variant === 'error' ? 'alert' : 'status'}
            className={cn(
              'pointer-events-auto flex items-start gap-3 rounded-[12px] border border-line bg-elevated p-3.5 shadow-surface-md',
              'animate-scale-in',
            )}
          >
            <Icon className={cn('mt-0.5 h-4 w-4 shrink-0', iconClass)} aria-hidden="true" />
            <div className="min-w-0 flex-1">
              <p className="text-[13px] font-semibold leading-5 text-ink">{toast.title}</p>
              {toast.description && (
                <p className="mt-0.5 text-[12px] leading-4 text-ink-secondary">
                  {toast.description}
                </p>
              )}
            </div>
            <button
              type="button"
              onClick={() => dismissToast(toast.id)}
              aria-label="Dismiss notification"
              className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-[6px] text-ink-secondary hover:bg-hover hover:text-ink transition-colors cursor-pointer"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        );
      })}
    </div>
  );
}
