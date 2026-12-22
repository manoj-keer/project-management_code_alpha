import { AlertTriangle, ArrowDown, ArrowUp, Minus } from 'lucide-react';
import type { TaskPriority } from '../../types';
import { cn } from '../../utils/cn';
import { TASK_PRIORITY_META } from '../../utils/tasks';

interface PriorityIndicatorProps {
  priority: TaskPriority;
  variant?: 'badge' | 'inline';
  className?: string;
}

export function PriorityIcon({
  priority,
  className,
}: {
  priority: TaskPriority;
  className?: string;
}) {
  switch (priority) {
    case 'urgent':
      return <AlertTriangle className={cn('h-3.5 w-3.5 shrink-0', className)} aria-hidden="true" />;
    case 'high':
      return <ArrowUp className={cn('h-3.5 w-3.5 shrink-0', className)} aria-hidden="true" />;
    case 'medium':
      return <Minus className={cn('h-3.5 w-3.5 shrink-0', className)} aria-hidden="true" />;
    case 'low':
      return <ArrowDown className={cn('h-3.5 w-3.5 shrink-0', className)} aria-hidden="true" />;
  }
}

export function PriorityIndicator({
  priority,
  variant = 'badge',
  className,
}: PriorityIndicatorProps) {
  const meta = TASK_PRIORITY_META[priority] ?? TASK_PRIORITY_META.medium;

  if (variant === 'inline') {
    return (
      <span
        className={cn(
          'inline-flex items-center gap-1 text-[12px] font-medium',
          meta.textClass,
          className,
        )}
      >
        <PriorityIcon priority={priority} className="h-3.5 w-3.5" />
        <span>{meta.label}</span>
      </span>
    );
  }

  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 rounded-[6px] border px-1.5 py-0.5 text-[11px] font-medium leading-4 whitespace-nowrap',
        meta.badgeClass,
        className,
      )}
    >
      <PriorityIcon priority={priority} className="h-3 w-3" />
      <span>{meta.label}</span>
    </span>
  );
}
