import React from 'react';
import { cn } from '../../utils/cn';

export interface EmptyStateProps {
  icon: React.ReactNode;
  title: string;
  description: string;
  action?: React.ReactNode;
  secondaryAction?: React.ReactNode;
  compact?: boolean;
  className?: string;
}

export function EmptyState({
  icon,
  title,
  description,
  action,
  secondaryAction,
  compact = false,
  className,
}: EmptyStateProps) {
  return (
    <div
      className={cn(
        'flex flex-col items-center justify-center rounded-[14px] border border-dashed border-line-strong/80 bg-surface text-center',
        compact ? 'px-6 py-10' : 'px-6 py-16 sm:py-20',
        className,
      )}
    >
      <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-[12px] border border-line bg-canvas text-ink-secondary">
        {icon}
      </div>
      <h2 className="font-display text-[17px] font-semibold tracking-[-0.01em] text-ink">
        {title}
      </h2>
      <p className="mt-1.5 max-w-[42ch] text-[14px] leading-6 text-ink-secondary">{description}</p>
      {(action || secondaryAction) && (
        <div className="mt-6 flex flex-wrap items-center justify-center gap-2.5">
          {action}
          {secondaryAction}
        </div>
      )}
    </div>
  );
}
