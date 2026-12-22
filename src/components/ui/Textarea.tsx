import React from 'react';
import { cn } from '../../utils/cn';

export interface TextareaProps extends React.TextareaHTMLAttributes<HTMLTextAreaElement> {
  hasError?: boolean;
}

export const Textarea = React.forwardRef<HTMLTextAreaElement, TextareaProps>(
  ({ className, hasError = false, rows = 3, ...props }, ref) => {
    return (
      <textarea
        ref={ref}
        rows={rows}
        aria-invalid={hasError || undefined}
        className={cn(
          'flex min-h-[84px] w-full rounded-[10px] border bg-surface px-3.5 py-2.5 text-[14px] leading-5 text-ink resize-y',
          'placeholder:text-ink-secondary/80 transition-colors duration-150',
          'hover:border-line-strong focus-visible:border-primary focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-primary/25',
          'disabled:cursor-not-allowed disabled:bg-subtle disabled:opacity-65',
          hasError
            ? 'border-danger focus-visible:border-danger focus-visible:outline-danger/25'
            : 'border-line',
          className,
        )}
        {...props}
      />
    );
  },
);

Textarea.displayName = 'Textarea';
