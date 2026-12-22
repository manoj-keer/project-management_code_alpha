import React, { useId } from 'react';
import { Check } from 'lucide-react';
import { cn } from '../../utils/cn';

export interface CheckboxProps extends Omit<React.InputHTMLAttributes<HTMLInputElement>, 'type'> {
  label?: React.ReactNode;
  description?: string;
  hasError?: boolean;
}

export const Checkbox = React.forwardRef<HTMLInputElement, CheckboxProps>(
  ({ className, id, label, description, hasError = false, checked, ...props }, ref) => {
    const generatedId = useId();
    const inputId = id ?? generatedId;

    return (
      <div className={cn('flex items-start gap-2.5', className)}>
        <div className="relative flex h-5 w-5 shrink-0 items-center justify-center mt-0.5">
          <input
            ref={ref}
            id={inputId}
            type="checkbox"
            checked={checked}
            aria-invalid={hasError || undefined}
            className="peer absolute inset-0 z-10 h-full w-full cursor-pointer opacity-0 m-0 disabled:cursor-not-allowed"
            {...props}
          />
          <span
            aria-hidden="true"
            className={cn(
              'pointer-events-none flex h-[18px] w-[18px] items-center justify-center rounded-[6px] border bg-surface',
              'transition-colors duration-150',
              'peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-focus',
              'peer-checked:border-primary peer-checked:bg-primary peer-checked:text-primary-fg',
              'peer-disabled:opacity-55',
              hasError ? 'border-danger' : 'border-line-strong peer-hover:border-primary/70',
            )}
          >
            <Check
              className={cn(
                'h-3 w-3 stroke-[3] transition-opacity duration-150',
                checked ? 'opacity-100' : 'opacity-0',
              )}
              aria-hidden="true"
            />
          </span>
        </div>
        {(label || description) && (
          <div className="min-w-0">
            {label && (
              <label
                htmlFor={inputId}
                className="text-[13px] font-medium leading-5 text-ink cursor-pointer select-none"
              >
                {label}
              </label>
            )}
            {description && (
              <p className="text-[12px] leading-4 text-ink-secondary mt-0.5">{description}</p>
            )}
          </div>
        )}
      </div>
    );
  },
);

Checkbox.displayName = 'Checkbox';
