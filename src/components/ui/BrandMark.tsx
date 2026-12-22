import { cn } from '../../utils/cn';

interface BrandMarkProps {
  compact?: boolean;
  showTagline?: boolean;
  className?: string;
}

export function BrandMark({ compact = false, showTagline = false, className }: BrandMarkProps) {
  return (
    <div className={cn('flex items-center gap-2.5 min-w-0', className)}>
      <span
        aria-hidden="true"
        className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-[10px] bg-primary text-primary-fg shadow-surface-xs"
      >
        <svg viewBox="0 0 24 24" className="h-[18px] w-[18px]" fill="none">
          <rect x="4" y="5" width="16" height="3.2" rx="1.6" fill="currentColor" />
          <rect x="4" y="10.4" width="11" height="3.2" rx="1.6" fill="currentColor" opacity="0.88" />
          <rect x="4" y="15.8" width="6.5" height="3.2" rx="1.6" fill="currentColor" opacity="0.72" />
          <circle cx="17.8" cy="14.7" r="2.6" fill="currentColor" />
        </svg>
      </span>
      {!compact && (
        <div className="min-w-0 leading-tight">
          <div className="font-display text-[17px] font-bold tracking-[-0.02em] text-ink whitespace-nowrap">
            Taskora
          </div>
          {showTagline && (
            <div className="text-[12px] text-ink-secondary whitespace-nowrap truncate">
              Make teamwork flow.
            </div>
          )}
        </div>
      )}
    </div>
  );
}
