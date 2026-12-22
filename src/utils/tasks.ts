import type { LabelColor, TaskPriority } from '../types';

export const TASK_PRIORITY_ORDER: readonly TaskPriority[] = [
  'urgent',
  'high',
  'medium',
  'low',
] as const;

export const TASK_PRIORITY_META: Record<
  TaskPriority,
  {
    label: string;
    weight: number;
    textClass: string;
    badgeClass: string;
  }
> = {
  urgent: {
    label: 'Urgent',
    weight: 4,
    textClass: 'text-danger-fg',
    badgeClass: 'bg-danger-soft text-danger-fg border-danger/30',
  },
  high: {
    label: 'High',
    weight: 3,
    textClass: 'text-warning-fg',
    badgeClass: 'bg-warning-soft text-warning-fg border-warning/30',
  },
  medium: {
    label: 'Medium',
    weight: 2,
    textClass: 'text-primary',
    badgeClass: 'bg-primary-soft text-primary border-primary/25',
  },
  low: {
    label: 'Low',
    weight: 1,
    textClass: 'text-ink-secondary',
    badgeClass: 'bg-subtle text-ink-secondary border-line',
  },
};

export const LABEL_COLOR_META: Record<
  LabelColor,
  { label: string; dotClass: string; chipClass: string; ringClass: string }
> = {
  indigo: {
    label: 'Indigo',
    dotClass: 'bg-indigo-500',
    chipClass: 'bg-indigo-500/12 text-indigo-700 dark:text-indigo-300 border-indigo-500/25',
    ringClass: 'ring-indigo-500/40',
  },
  blue: {
    label: 'Blue',
    dotClass: 'bg-blue-500',
    chipClass: 'bg-blue-500/12 text-blue-700 dark:text-blue-300 border-blue-500/25',
    ringClass: 'ring-blue-500/40',
  },
  emerald: {
    label: 'Emerald',
    dotClass: 'bg-emerald-500',
    chipClass: 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 border-emerald-500/25',
    ringClass: 'ring-emerald-500/40',
  },
  amber: {
    label: 'Amber',
    dotClass: 'bg-amber-500',
    chipClass: 'bg-amber-500/12 text-amber-700 dark:text-amber-300 border-amber-500/25',
    ringClass: 'ring-amber-500/40',
  },
  rose: {
    label: 'Rose',
    dotClass: 'bg-rose-500',
    chipClass: 'bg-rose-500/12 text-rose-700 dark:text-rose-300 border-rose-500/25',
    ringClass: 'ring-rose-500/40',
  },
  violet: {
    label: 'Violet',
    dotClass: 'bg-violet-500',
    chipClass: 'bg-violet-500/12 text-violet-700 dark:text-violet-300 border-violet-500/25',
    ringClass: 'ring-violet-500/40',
  },
  slate: {
    label: 'Slate',
    dotClass: 'bg-slate-500',
    chipClass: 'bg-slate-500/12 text-slate-700 dark:text-slate-300 border-slate-500/25',
    ringClass: 'ring-slate-500/40',
  },
};

export const LABEL_COLOR_OPTIONS: readonly LabelColor[] = [
  'indigo',
  'blue',
  'emerald',
  'amber',
  'rose',
  'violet',
  'slate',
] as const;

export function toCalendarDateKey(value: string | null | undefined): string | null {
  if (!value) return null;
  const trimmed = value.trim();
  if (!trimmed) return null;
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return trimmed;
  const parsed = new Date(trimmed);
  if (Number.isNaN(parsed.getTime())) return null;
  return parsed.toISOString().slice(0, 10);
}

export function getLocalTodayDateKey(now: Date = new Date()): string {
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function addDaysToDateKey(dateKey: string, days: number): string {
  const [y, m, d] = dateKey.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10);
}

export function formatCalendarDate(iso: string | null | undefined): string {
  const key = toCalendarDateKey(iso);
  if (!key) return '—';
  const [y, m, d] = key.split('-').map(Number);
  return new Intl.DateTimeFormat(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(Date.UTC(y, m - 1, d)));
}

export function formatTimestamp(iso: string | null | undefined): string {
  if (!iso) return '—';
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return '—';
  return new Intl.DateTimeFormat(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  }).format(parsed);
}

export function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export type TaskDueStatus = 'none' | 'completed' | 'overdue' | 'due_today' | 'upcoming' | 'scheduled';

export function getTaskDueStatus(params: {
  dueDate: string | null | undefined;
  isDoneColumn: boolean;
  todayDateKey?: string;
}): TaskDueStatus {
  const dueKey = toCalendarDateKey(params.dueDate);
  if (!dueKey) return 'none';
  if (params.isDoneColumn) return 'completed';
  const todayKey = params.todayDateKey ?? getLocalTodayDateKey();
  if (dueKey < todayKey) return 'overdue';
  if (dueKey === todayKey) return 'due_today';
  if (dueKey <= addDaysToDateKey(todayKey, 7)) return 'upcoming';
  return 'scheduled';
}
