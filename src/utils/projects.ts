import type { ProjectColor, ProjectStatus } from '../types';

export const PROJECT_STATUS_META: Record<
  ProjectStatus,
  { label: string; variant: 'primary' | 'warning' | 'success' | 'neutral' }
> = {
  active: { label: 'Active', variant: 'primary' },
  on_hold: { label: 'On hold', variant: 'warning' },
  completed: { label: 'Completed', variant: 'success' },
  archived: { label: 'Archived', variant: 'neutral' },
};

export const PROJECT_COLOR_META: Record<
  ProjectColor,
  { label: string; dotClass: string; softBgClass: string; ringClass: string }
> = {
  indigo: {
    label: 'Indigo',
    dotClass: 'bg-indigo-500',
    softBgClass: 'bg-indigo-500/12 text-indigo-700 dark:text-indigo-300',
    ringClass: 'ring-indigo-500/40',
  },
  blue: {
    label: 'Blue',
    dotClass: 'bg-blue-500',
    softBgClass: 'bg-blue-500/12 text-blue-700 dark:text-blue-300',
    ringClass: 'ring-blue-500/40',
  },
  emerald: {
    label: 'Emerald',
    dotClass: 'bg-emerald-500',
    softBgClass: 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300',
    ringClass: 'ring-emerald-500/40',
  },
  amber: {
    label: 'Amber',
    dotClass: 'bg-amber-500',
    softBgClass: 'bg-amber-500/12 text-amber-700 dark:text-amber-300',
    ringClass: 'ring-amber-500/40',
  },
  rose: {
    label: 'Rose',
    dotClass: 'bg-rose-500',
    softBgClass: 'bg-rose-500/12 text-rose-700 dark:text-rose-300',
    ringClass: 'ring-rose-500/40',
  },
  violet: {
    label: 'Violet',
    dotClass: 'bg-violet-500',
    softBgClass: 'bg-violet-500/12 text-violet-700 dark:text-violet-300',
    ringClass: 'ring-violet-500/40',
  },
  slate: {
    label: 'Slate',
    dotClass: 'bg-slate-500',
    softBgClass: 'bg-slate-500/12 text-slate-700 dark:text-slate-300',
    ringClass: 'ring-slate-500/40',
  },
};

export function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'U';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function formatShortDate(iso: string | null | undefined): string {
  if (!iso) return '—';
  try {
    return new Intl.DateTimeFormat(undefined, {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    }).format(new Date(iso));
  } catch {
    return '—';
  }
}

export function toDateInputValue(iso: string | null | undefined): string {
  if (!iso) return '';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return date.toISOString().slice(0, 10);
}

export function isOverdue(dueDate: string | null | undefined, status: ProjectStatus): boolean {
  if (!dueDate || status === 'completed' || status === 'archived') return false;
  const due = new Date(dueDate).getTime();
  if (Number.isNaN(due)) return false;
  return due < Date.now() - 24 * 60 * 60 * 1000;
}
