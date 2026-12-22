import React from 'react';
import { Loader2 } from 'lucide-react';
import { cn } from '../../utils/cn';

export type ButtonVariant = 'primary' | 'secondary' | 'outline' | 'ghost' | 'danger';
export type ButtonSize = 'sm' | 'md' | 'lg' | 'icon';

export interface ButtonStyleOptions {
  variant?: ButtonVariant;
  size?: ButtonSize;
  fullWidth?: boolean;
  className?: string;
}

const variantClasses: Record<ButtonVariant, string> = {
  primary:
    'bg-primary text-primary-fg border border-transparent hover:bg-primary-hover shadow-surface-xs',
  secondary: 'bg-subtle text-ink border border-line hover:bg-hover',
  outline: 'bg-surface text-ink border border-line hover:bg-hover hover:border-line-strong',
  ghost: 'bg-transparent text-ink-secondary border border-transparent hover:bg-hover hover:text-ink',
  danger: 'bg-danger text-white border border-transparent hover:opacity-90 shadow-surface-xs',
};

const sizeClasses: Record<ButtonSize, string> = {
  sm: 'h-9 px-3.5 text-[13px] rounded-[10px] gap-1.5',
  md: 'h-10 px-4 text-[14px] rounded-[10px] gap-2',
  lg: 'h-11 px-5 text-[14px] rounded-[12px] gap-2',
  icon: 'h-10 w-10 p-0 rounded-[10px] shrink-0',
};

export function buttonStyles({
  variant = 'primary',
  size = 'md',
  fullWidth = false,
  className,
}: ButtonStyleOptions = {}): string {
  return cn(
    'inline-flex items-center justify-center font-medium whitespace-nowrap shrink-0 cursor-pointer',
    'transition-[background-color,border-color,color,transform,opacity] duration-150 ease-out',
    'active:scale-[0.985] disabled:cursor-not-allowed disabled:opacity-55 disabled:active:scale-100',
    'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus',
    variantClasses[variant],
    sizeClasses[size],
    fullWidth && 'w-full',
    className,
  );
}

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  loading?: boolean;
  fullWidth?: boolean;
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  (
    {
      className,
      variant = 'primary',
      size = 'md',
      loading = false,
      fullWidth = false,
      disabled,
      type = 'button',
      children,
      ...props
    },
    ref,
  ) => {
    const isDisabled = disabled || loading;

    return (
      <button
        ref={ref}
        type={type}
        disabled={isDisabled}
        className={buttonStyles({ variant, size, fullWidth, className })}
        {...props}
      >
        {loading && <Loader2 className="h-4 w-4 animate-spin shrink-0" aria-hidden="true" />}
        {children}
      </button>
    );
  },
);

Button.displayName = 'Button';
