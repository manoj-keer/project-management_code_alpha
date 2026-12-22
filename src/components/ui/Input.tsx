import React from 'react';
import { cn } from '../../utils/cn';

export interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  hasError?: boolean;
  leftAdornment?: React.ReactNode;
  rightAdornment?: React.ReactNode;
}

export const Input = React.forwardRef<HTMLInputElement, InputProps>(
  ({ className, hasError = false, leftAdornment, rightAdornment, type = 'text', ...props }, ref) => {
    if (!leftAdornment && !rightAdornment) {
      return (
        <input
          ref={ref}
          type={type}
          aria-invalid={hasError || undefined}
          className={cn(
            'flex h-10 w-full rounded-[10px] border bg-surface px-3.5 text-[14px] text-ink',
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
    }

    return (
      <div className="relative flex items-center w-full">
        {leftAdornment && (
          <span className="pointer-events-none absolute left-3 inline-flex items-center text-ink-secondary">
            {leftAdornment}
          </span>
        )}
        <input
          ref={ref}
          type={type}
          aria-invalid={hasError || undefined}
          className={cn(
            'flex h-10 w-full rounded-[10px] border bg-surface text-[14px] text-ink',
            'placeholder:text-ink-secondary/80 transition-colors duration-150',
            'hover:border-line-strong focus-visible:border-primary focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-primary/25',
            'disabled:cursor-not-allowed disabled:bg-subtle disabled:opacity-65',
            leftAdornment ? 'pl-10' : 'pl-3.5',
            rightAdornment ? 'pr-11' : 'pr-3.5',
            hasError
              ? 'border-danger focus-visible:border-danger focus-visible:outline-danger/25'
              : 'border-line',
            className,
          )}
          {...props}
        />
        {rightAdornment && (
          <span className="absolute right-1.5 inline-flex items-center">
            {rightAdornment}
          </span>
        )}
      </div>
    );
  },
);

Input.displayName = 'Input';
