import { addDaysToDateKey, getLocalTodayDateKey, toCalendarDateKey } from './task-policy.ts';

export type AnalyticsRangePreset = '7d' | '30d' | '90d' | 'custom';

export interface ResolvedDateRange {
  preset: AnalyticsRangePreset;
  startKey: string;
  endKey: string;
  dayCount: number;
}

export interface DateRangeValidationResult {
  valid: boolean;
  range?: ResolvedDateRange;
  error?: string;
}

export function diffDateKeysInclusive(startKey: string, endKey: string): number {
  const [sy, sm, sd] = startKey.split('-').map(Number);
  const [ey, em, ed] = endKey.split('-').map(Number);
  const startUtc = Date.UTC(sy, sm - 1, sd);
  const endUtc = Date.UTC(ey, em - 1, ed);
  return Math.floor((endUtc - startUtc) / 86_400_000) + 1;
}

export function resolveAnalyticsDateRange(params: {
  preset?: AnalyticsRangePreset | string | null;
  startDate?: string | null;
  endDate?: string | null;
  todayDateKey?: string;
}): DateRangeValidationResult {
  const todayKey = toCalendarDateKey(params.todayDateKey) ?? getLocalTodayDateKey();
  const presetRaw = params.preset ?? '30d';
  const preset: AnalyticsRangePreset =
    presetRaw === '7d' || presetRaw === '30d' || presetRaw === '90d' || presetRaw === 'custom'
      ? presetRaw
      : '30d';

  if (preset === 'custom') {
    const startKey = toCalendarDateKey(params.startDate);
    const endKey = toCalendarDateKey(params.endDate);
    if (!startKey || !endKey) {
      return {
        valid: false,
        error: 'Custom date range requires both a valid start date and end date.',
      };
    }
    if (endKey < startKey) {
      return {
        valid: false,
        error: 'End date must be on or after start date.',
      };
    }
    const dayCount = diffDateKeysInclusive(startKey, endKey);
    if (dayCount > 366) {
      return {
        valid: false,
        error: 'Custom analytics date range cannot exceed 366 days.',
      };
    }
    return {
      valid: true,
      range: { preset: 'custom', startKey, endKey, dayCount },
    };
  }

  const days = preset === '7d' ? 7 : preset === '90d' ? 90 : 30;
  const startKey = addDaysToDateKey(todayKey, -(days - 1));
  return {
    valid: true,
    range: {
      preset,
      startKey,
      endKey: todayKey,
      dayCount: days,
    },
  };
}

export function clampPagination(params: {
  page?: number;
  pageSize?: number;
  defaultPageSize?: number;
  maxPageSize?: number;
}): { page: number; pageSize: number; offset: number } {
  const maxPageSize = params.maxPageSize ?? 100;
  const defaultPageSize = params.defaultPageSize ?? 20;
  const rawSize = Number.isFinite(params.pageSize) ? Math.trunc(params.pageSize!) : defaultPageSize;
  const pageSize = Math.max(1, Math.min(rawSize, maxPageSize));
  const rawPage = Number.isFinite(params.page) ? Math.trunc(params.page!) : 1;
  const page = Math.max(1, rawPage);
  return {
    page,
    pageSize,
    offset: (page - 1) * pageSize,
  };
}

export function computeCompletionPercent(completed: number, total: number): number | null {
  if (total <= 0) return null;
  const safeCompleted = Math.max(0, Math.min(completed, total));
  return Math.round((safeCompleted / total) * 100);
}

export interface CompletionSeriesPoint {
  dateKey: string;
  label: string;
  count: number;
}

const SHORT_MONTHS = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
] as const;

export function formatShortKeyLabel(dateKey: string): string {
  const [, m, d] = dateKey.split('-').map(Number);
  return `${SHORT_MONTHS[(m - 1) % 12]} ${d}`;
}

/**
 * Aggregates completion timestamps (tasks in Done columns whose updatedAt falls within [startKey..endKey])
 * into clean time-series points. When range > 35 days, groups into weekly buckets so charts stay uncluttered.
 */
export function buildCompletionTimeSeries(params: {
  completedDateKeys: readonly string[];
  startKey: string;
  endKey: string;
}): { granularity: 'day' | 'week'; points: CompletionSeriesPoint[] } {
  const totalDays = diffDateKeysInclusive(params.startKey, params.endKey);
  const countsByKey = new Map<string, number>();

  for (const key of params.completedDateKeys) {
    if (key >= params.startKey && key <= params.endKey) {
      countsByKey.set(key, (countsByKey.get(key) ?? 0) + 1);
    }
  }

  if (totalDays <= 35) {
    const points: CompletionSeriesPoint[] = [];
    for (let i = 0; i < totalDays; i += 1) {
      const k = addDaysToDateKey(params.startKey, i);
      points.push({
        dateKey: k,
        label: formatShortKeyLabel(k),
        count: countsByKey.get(k) ?? 0,
      });
    }
    return { granularity: 'day', points };
  }

  // Group into 7-day buckets starting at startKey
  const points: CompletionSeriesPoint[] = [];
  for (let offset = 0; offset < totalDays; offset += 7) {
    const bucketStart = addDaysToDateKey(params.startKey, offset);
    let sum = 0;
    for (let j = 0; j < 7 && offset + j < totalDays; j += 1) {
      const dayKey = addDaysToDateKey(params.startKey, offset + j);
      sum += countsByKey.get(dayKey) ?? 0;
    }
    points.push({
      dateKey: bucketStart,
      label: formatShortKeyLabel(bucketStart),
      count: sum,
    });
  }
  return { granularity: 'week', points };
}

export type MyTaskViewTab =
  | 'assigned'
  | 'created'
  | 'due_today'
  | 'upcoming'
  | 'overdue'
  | 'completed';

export function classifyTaskForMyTasks(params: {
  isAssignedToUser: boolean;
  isCreatedByUser: boolean;
  isDoneColumn: boolean;
  dueKey: string | null;
  todayKey: string;
}): {
  assigned: boolean;
  created: boolean;
  due_today: boolean;
  upcoming: boolean;
  overdue: boolean;
  completed: boolean;
} {
  const upcomingCutoff = addDaysToDateKey(params.todayKey, 7);
  const relevantToUser = params.isAssignedToUser || params.isCreatedByUser;
  const active = !params.isDoneColumn;

  return {
    assigned: params.isAssignedToUser && active,
    created: params.isCreatedByUser,
    due_today: relevantToUser && active && params.dueKey === params.todayKey,
    upcoming:
      relevantToUser &&
      active &&
      params.dueKey !== null &&
      params.dueKey > params.todayKey &&
      params.dueKey <= upcomingCutoff,
    overdue: relevantToUser && active && params.dueKey !== null && params.dueKey < params.todayKey,
    completed: relevantToUser && params.isDoneColumn,
  };
}
