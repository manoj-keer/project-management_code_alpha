import React from 'react';
import { ChevronDown } from 'lucide-react';
import { cn } from '../../utils/cn';

export interface SelectProps extends Omit<React.SelectHTMLAttributes<HTMLSelectElement>, 'size'> {
  size?: 'sm' | 'md';
  hasError?: boolean;
  wrapperClassName?: string;
}

export const Select = React.forwardRef<HTMLSelectElement, SelectProps>(
  ({ className, wrapperClassName, size = 'md', hasError = false, children, ...props }, ref) => {
    return (
      <div className={cn('relative inline-flex items-center', wrapperClassName)}>
        <select
          ref={ref}
          aria-invalid={hasError || undefined}
          className={cn(
            'w-full appearance-none rounded-[10px] border bg-surface font-medium text-ink transition-colors duration-150',
            'pr-8 cursor-pointer',
            'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-0',
            'disabled:cursor-not-allowed disabled:bg-subtle disabled:text-ink-secondary disabled:opacity-70',
            size === 'sm' ? 'h-8 rounded-[8px] px-2.5 text-[12px]' : 'h-10 px-3 text-[13px]',
            hasError
              ? 'border-danger focus-visible:border-danger focus-visible:ring-danger/20'
              : 'border-line hover:border-line-strong focus-visible:border-focus focus-visible:ring-focus/20',
            className,
          )}
          {...props}
        >
          {children}
        </select>
        <ChevronDown
          className={cn(
            'pointer-events-none absolute right-2.5 text-ink-secondary',
            size === 'sm' ? 'h-3.5 w-3.5' : 'h-4 w-4',
          )}
          aria-hidden="true"
        />
      </div>
    );
  },
);

Select.displayName = 'Select';
