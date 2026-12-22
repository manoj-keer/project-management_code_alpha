import React, { useEffect, useId, useRef } from 'react';
import { X } from 'lucide-react';
import { cn } from '../../utils/cn';
import { trapTabFocus } from '../../utils/focus';

export interface DialogProps {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  size?: 'sm' | 'md' | 'lg';
  hideHeader?: boolean;
  children: React.ReactNode;
  footer?: React.ReactNode;
  className?: string;
}

const sizeClasses = {
  sm: 'max-w-md',
  md: 'max-w-lg',
  lg: 'max-w-2xl',
};

export function Dialog({
  open,
  onClose,
  title,
  description,
  size = 'md',
  hideHeader = false,
  children,
  footer,
  className,
}: DialogProps) {
  const titleId = useId();
  const descriptionId = useId();
  const dialogRef = useRef<HTMLDivElement>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);
  const onCloseRef = useRef(onClose);

  useEffect(() => {
    onCloseRef.current = onClose;
  });

  useEffect(() => {
    if (!open) return;

    previousFocusRef.current = document.activeElement as HTMLElement | null;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onCloseRef.current();
        return;
      }

      if (event.key === 'Tab' && dialogRef.current) {
        trapTabFocus(dialogRef.current, event);
      }
    };

    const originalOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    document.addEventListener('keydown', handleKeyDown);

    const focusTimer = window.setTimeout(() => {
      const container = dialogRef.current;
      if (container && !container.contains(document.activeElement)) {
        container.focus();
      }
    }, 0);

    return () => {
      window.clearTimeout(focusTimer);
      document.body.style.overflow = originalOverflow;
      document.removeEventListener('keydown', handleKeyDown);
      previousFocusRef.current?.focus?.();
    };
  }, [open]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6">
      <div
        aria-hidden="true"
        onClick={() => onCloseRef.current()}
        className="fixed inset-0 bg-slate-950/50 dark:bg-slate-950/70 backdrop-blur-[2px] animate-overlay-in"
      />
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={description ? descriptionId : undefined}
        tabIndex={-1}
        className={cn(
          'relative z-10 flex max-h-[calc(100dvh-2rem)] sm:max-h-[calc(100dvh-3rem)] w-full flex-col overflow-hidden rounded-[14px] border border-line bg-surface shadow-surface-md',
          'outline-none animate-scale-in',
          sizeClasses[size],
          className,
        )}
      >
        {hideHeader ? (
          <h2 id={titleId} className="sr-only">
            {title}
          </h2>
        ) : (
          <div className="flex shrink-0 items-start justify-between gap-4 border-b border-line px-6 py-4">
            <div className="min-w-0">
              <h2
                id={titleId}
                className="font-display text-[17px] font-semibold tracking-[-0.01em] text-ink"
              >
                {title}
              </h2>
              {description && (
                <p id={descriptionId} className="mt-1 text-[13px] leading-5 text-ink-secondary">
                  {description}
                </p>
              )}
            </div>
            <button
              type="button"
              onClick={() => onCloseRef.current()}
              aria-label="Close dialog"
              className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-[8px] text-ink-secondary hover:bg-hover hover:text-ink transition-colors cursor-pointer"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        )}
        <div className={cn('min-h-0 flex-1 overflow-y-auto', !hideHeader && 'px-6 py-5')}>
          {children}
        </div>
        {footer && (
          <div className="flex shrink-0 items-center justify-end gap-2.5 border-t border-line bg-canvas/50 px-6 py-3.5">
            {footer}
          </div>
        )}
      </div>
    </div>
  );
}
