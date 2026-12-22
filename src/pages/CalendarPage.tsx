import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Calendar as CalendarIcon,
  ChevronLeft,
  ChevronRight,
  Flag,
  FolderKanban,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { GlobalTaskDrawer } from '../components/projects/GlobalTaskDrawer';
import { PriorityIcon } from '../components/projects/PriorityIndicator';
import {
  Badge,
  Button,
  buttonStyles,
  Card,
  Dialog,
  EmptyState,
  ErrorState,
  LoadingSkeleton,
  PageHeader,
} from '../components/ui';
import { useAuth } from '../context/AuthContext';
import { ApiError, apiFetch } from '../lib/api';
import type { CalendarMilestoneRef, CalendarResponse, ContextualTask, TaskPriority } from '../types';
import {
  addDaysToKey,
  buildMonthCells,
  buildWeekCells,
  formatMonthHeading,
  formatWeekRangeHeading,
  shiftMonth,
  toDateKey,
} from '../utils/calendar';
import { cn } from '../utils/cn';
import { PROJECT_COLOR_META } from '../utils/projects';
import {
  getTaskDueStatus,
  TASK_PRIORITY_META,
  TASK_PRIORITY_ORDER,
  toCalendarDateKey,
} from '../utils/tasks';

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

type CalendarViewMode = 'month' | 'week';

export function CalendarPage() {
  const { user, activeWorkspace, loading: authLoading } = useAuth();

  const [mode, setMode] = useState<CalendarViewMode>('month');
  const [monthCursor, setMonthCursor] = useState(() => {
    const now = new Date();
    return { year: now.getFullYear(), monthIndex: now.getMonth() };
  });
  const [weekAnchorKey, setWeekAnchorKey] = useState(() => toDateKey());

  const [projectFilter, setProjectFilter] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [priorityFilter, setPriorityFilter] = useState<'all' | TaskPriority>('all');
  const [assigneeFilter, setAssigneeFilter] = useState<string>('all');

  const [data, setData] = useState<CalendarResponse | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  const [overflowDayKey, setOverflowDayKey] = useState<string | null>(null);
  const [drawerTask, setDrawerTask] = useState<{ id: string; projectId: string } | null>(null);

  const todayKey = toDateKey();

  const cells = useMemo(() => {
    if (mode === 'week') {
      return buildWeekCells(weekAnchorKey, todayKey);
    }
    return buildMonthCells(monthCursor.year, monthCursor.monthIndex, todayKey);
  }, [mode, weekAnchorKey, monthCursor.year, monthCursor.monthIndex, todayKey]);

  const startDate = cells[0].isoKey;
  const endDate = cells[cells.length - 1].isoKey;
  const headingLabel =
    mode === 'week'
      ? formatWeekRangeHeading(weekAnchorKey)
      : formatMonthHeading(monthCursor.year, monthCursor.monthIndex);

  const loadCalendar = useCallback(
    async (silent = false) => {
      if (!user || !activeWorkspace) return;
      if (!silent) {
        setLoading(true);
        setError(null);
      }
      try {
        const params = new URLSearchParams({
          workspaceId: activeWorkspace.id,
          startDate,
          endDate,
          today: toDateKey(),
        });
        if (projectFilter !== 'all') params.set('projectId', projectFilter);
        if (statusFilter !== 'all') params.set('status', statusFilter);
        if (priorityFilter !== 'all') params.set('priority', priorityFilter);
        if (assigneeFilter !== 'all') params.set('assigneeId', assigneeFilter);

        const res = await apiFetch<CalendarResponse>(`/api/calendar?${params.toString()}`);
        setData(res);
      } catch (err) {
        if (!silent) {
          setError(err instanceof ApiError ? err.message : 'Could not load calendar tasks.');
        }
      } finally {
        if (!silent) {
          setLoading(false);
        }
      }
    },
    [
      user,
      activeWorkspace,
      startDate,
      endDate,
      projectFilter,
      statusFilter,
      priorityFilter,
      assigneeFilter,
    ],
  );

  useEffect(() => {
    if (!authLoading && user && activeWorkspace) {
      void loadCalendar(false);
    }
  }, [authLoading, user, activeWorkspace, loadCalendar]);

  useEffect(() => {
    if (!user || !activeWorkspace) return;
    const onFocus = () => void loadCalendar(true);
    window.addEventListener('focus', onFocus);
    return () => window.removeEventListener('focus', onFocus);
  }, [user, activeWorkspace, loadCalendar]);

  const tasksByDateKey = useMemo(() => {
    const map = new Map<string, ContextualTask[]>();
    if (!data) return map;
    for (const task of data.scheduledTasks) {
      const key = toCalendarDateKey(task.dueDate);
      if (!key) continue;
      const list = map.get(key) ?? [];
      list.push(task);
      map.set(key, list);
    }
    return map;
  }, [data]);

  const milestonesByDateKey = useMemo(() => {
    const map = new Map<string, CalendarMilestoneRef[]>();
    if (!data) return map;
    for (const m of data.milestones) {
      const key = toCalendarDateKey(m.targetDate);
      if (!key) continue;
      const list = map.get(key) ?? [];
      list.push(m);
      map.set(key, list);
    }
    return map;
  }, [data]);

  const handlePrev = () => {
    if (mode === 'week') {
      setWeekAnchorKey((prev) => addDaysToKey(prev, -7));
    } else {
      setMonthCursor((prev) => shiftMonth(prev.year, prev.monthIndex, -1));
    }
  };

  const handleNext = () => {
    if (mode === 'week') {
      setWeekAnchorKey((prev) => addDaysToKey(prev, 7));
    } else {
      setMonthCursor((prev) => shiftMonth(prev.year, prev.monthIndex, 1));
    }
  };

  const handleToday = () => {
    const now = new Date();
    setMonthCursor({ year: now.getFullYear(), monthIndex: now.getMonth() });
    setWeekAnchorKey(toDateKey(now));
  };

  const clearFilters = () => {
    setProjectFilter('all');
    setStatusFilter('all');
    setPriorityFilter('all');
    setAssigneeFilter('all');
  };

  const hasFilters =
    projectFilter !== 'all' ||
    statusFilter !== 'all' ||
    priorityFilter !== 'all' ||
    assigneeFilter !== 'all';

  if (authLoading) {
    return (
      <div className="space-y-6">
        <PageHeader
          title="Calendar"
          description="Plan ahead with monthly and weekly views of due dates and milestones."
        />
        <LoadingSkeleton rows={6} />
      </div>
    );
  }

  if (!user) {
    return (
      <div className="space-y-6">
        <PageHeader
          title="Calendar"
          description="Plan ahead with monthly and weekly views of due dates and milestones."
        />
        <EmptyState
          icon={<CalendarIcon className="h-5 w-5" aria-hidden="true" />}
          title="Sign in to view your calendar"
          description="Sign in to see task deadlines and milestones across your projects."
          action={
            <Link to="/login" className={buttonStyles({ variant: 'primary' })}>
              Sign in
            </Link>
          }
        />
      </div>
    );
  }

  if (!activeWorkspace) {
    return (
      <div className="space-y-6">
        <PageHeader
          title="Calendar"
          description="Plan ahead with monthly and weekly views of due dates and milestones."
        />
        <EmptyState
          icon={<CalendarIcon className="h-5 w-5" aria-hidden="true" />}
          title="Select or create a workspace"
          description="Calendar schedules are organized inside your active workspace."
          action={
            <Link to="/dashboard" className={buttonStyles({ variant: 'primary' })}>
              Go to overview
            </Link>
          }
        />
      </div>
    );
  }

  const overflowTasks = overflowDayKey ? tasksByDateKey.get(overflowDayKey) ?? [] : [];
  const overflowMilestones = overflowDayKey ? milestonesByDateKey.get(overflowDayKey) ?? [] : [];

  return (
    <div className="space-y-5">
      <PageHeader
        title="Calendar"
        description={`Schedules, due dates, and milestones in ${activeWorkspace.name}.`}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <div
              role="group"
              aria-label="Calendar view mode"
              className="inline-flex rounded-[10px] border border-line bg-subtle p-0.5"
            >
              <button
                type="button"
                onClick={() => setMode('month')}
                className={cn(
                  'rounded-[8px] px-3 py-1.5 text-[13px] font-medium cursor-pointer transition-colors',
                  mode === 'month' ? 'bg-surface text-ink shadow-surface-xs' : 'text-ink-secondary',
                )}
              >
                Month
              </button>
              <button
                type="button"
                onClick={() => setMode('week')}
                className={cn(
                  'rounded-[8px] px-3 py-1.5 text-[13px] font-medium cursor-pointer transition-colors',
                  mode === 'week' ? 'bg-surface text-ink shadow-surface-xs' : 'text-ink-secondary',
                )}
              >
                Week
              </button>
            </div>

            <Button variant="outline" size="sm" onClick={handleToday}>
              Today
            </Button>

            <div className="flex items-center rounded-[10px] border border-line bg-surface">
              <button
                type="button"
                onClick={handlePrev}
                aria-label={mode === 'week' ? 'Previous week' : 'Previous month'}
                className="inline-flex h-9 w-9 items-center justify-center rounded-l-[10px] text-ink-secondary hover:bg-hover hover:text-ink transition-colors cursor-pointer"
              >
                <ChevronLeft className="h-4 w-4" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={handleNext}
                aria-label={mode === 'week' ? 'Next week' : 'Next month'}
                className="inline-flex h-9 w-9 items-center justify-center rounded-r-[10px] border-l border-line text-ink-secondary hover:bg-hover hover:text-ink transition-colors cursor-pointer"
              >
                <ChevronRight className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          </div>
        }
      />

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-2.5">
        <select
          aria-label="Filter calendar by project"
          value={projectFilter}
          onChange={(event) => setProjectFilter(event.target.value)}
          className="h-9 rounded-[10px] border border-line bg-surface px-3 text-[13px] font-medium text-ink focus:border-primary focus:outline-none"
        >
          <option value="all">All projects</option>
          {(data?.projects ?? []).map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>

        <select
          aria-label="Filter calendar by status"
          value={statusFilter}
          onChange={(event) => setStatusFilter(event.target.value)}
          className="h-9 rounded-[10px] border border-line bg-surface px-3 text-[13px] font-medium text-ink focus:border-primary focus:outline-none"
        >
          <option value="all">All statuses</option>
          <option value="active">Active (not done)</option>
          <option value="completed">Done columns</option>
          {(data?.availableStatuses ?? []).map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </select>

        <select
          aria-label="Filter calendar by priority"
          value={priorityFilter}
          onChange={(event) => setPriorityFilter(event.target.value as 'all' | TaskPriority)}
          className="h-9 rounded-[10px] border border-line bg-surface px-3 text-[13px] font-medium text-ink focus:border-primary focus:outline-none"
        >
          <option value="all">All priorities</option>
          {TASK_PRIORITY_ORDER.map((level) => (
            <option key={level} value={level}>
              {TASK_PRIORITY_META[level].label}
            </option>
          ))}
        </select>

        <select
          aria-label="Filter calendar by assignee"
          value={assigneeFilter}
          onChange={(event) => setAssigneeFilter(event.target.value)}
          className="h-9 rounded-[10px] border border-line bg-surface px-3 text-[13px] font-medium text-ink focus:border-primary focus:outline-none"
        >
          <option value="all">All assignees</option>
          {(data?.members ?? []).map((m) => (
            <option key={m.userId} value={m.userId}>
              {m.name}
            </option>
          ))}
        </select>

        {hasFilters && (
          <Button variant="ghost" size="sm" onClick={clearFilters}>
            Clear filters
          </Button>
        )}
      </div>

      {error ? (
        <ErrorState
          title="Could not load calendar"
          description={error}
          onRetry={() => void loadCalendar(false)}
        />
      ) : (
        <div className="grid grid-cols-1 gap-5 xl:grid-cols-[minmax(0,1fr)_300px]">
          {/* Calendar Grid */}
          <Card className="overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-5 py-3.5">
              <div className="flex items-center gap-2.5">
                <CalendarIcon className="h-4 w-4 text-ink-secondary" aria-hidden="true" />
                <h2 className="font-display text-[16px] font-semibold text-ink tabular-nums">
                  {headingLabel}
                </h2>
              </div>
              <span className="text-[12px] text-ink-secondary tabular-nums">
                {data
                  ? `${data.scheduledTasks.length} scheduled ${data.scheduledTasks.length === 1 ? 'task' : 'tasks'}`
                  : 'Loading...'}
              </span>
            </div>

            <div className="overflow-x-auto">
              <div className="min-w-[680px]">
                {/* Weekday Header */}
                <div className="grid grid-cols-7 border-b border-line bg-canvas/60">
                  {WEEKDAYS.map((day) => (
                    <div
                      key={day}
                      className="px-2 py-2 text-center text-[12px] font-medium text-ink-secondary"
                    >
                      {day}
                    </div>
                  ))}
                </div>

                {/* Cells */}
                <div className="grid grid-cols-7">
                  {cells.map((cell, index) => {
                    const dayTasks = tasksByDateKey.get(cell.isoKey) ?? [];
                    const dayMilestones = milestonesByDateKey.get(cell.isoKey) ?? [];
                    const maxItems = mode === 'week' ? 8 : 3;
                    const visibleTasks = dayTasks.slice(0, maxItems);
                    const overflowCount = dayTasks.length - visibleTasks.length;

                    return (
                      <div
                        key={cell.isoKey}
                        className={cn(
                          'border-line p-2 flex flex-col gap-1',
                          mode === 'week' ? 'min-h-[260px]' : 'min-h-[112px]',
                          index % 7 !== 6 && 'border-r',
                          index < cells.length - 7 && 'border-b',
                          !cell.inCurrentMonth && 'bg-canvas/55',
                        )}
                      >
                        <div className="flex items-center justify-between gap-1">
                          <span
                            className={cn(
                              'inline-flex h-6 w-6 items-center justify-center rounded-full text-[12px] font-medium tabular-nums',
                              cell.isToday
                                ? 'bg-primary text-primary-fg'
                                : cell.inCurrentMonth
                                  ? 'text-ink'
                                  : 'text-ink-secondary/55',
                            )}
                          >
                            {cell.dayOfMonth}
                          </span>
                          {dayMilestones.length > 0 && (
                            <span
                              title={dayMilestones.map((m) => m.title).join(', ')}
                              className="inline-flex items-center gap-0.5 text-[10px] font-semibold text-primary"
                            >
                              <Flag className="h-3 w-3" aria-hidden="true" />
                              <span className="tabular-nums">{dayMilestones.length}</span>
                            </span>
                          )}
                        </div>

                        {dayMilestones.slice(0, 1).map((m) => (
                          <Link
                            key={m.id}
                            to={`/projects/${m.projectId}/timeline`}
                            className={cn(
                              'flex items-center gap-1 rounded-[5px] border px-1.5 py-0.5 text-[11px] font-medium truncate',
                              m.isCompleted
                                ? 'border-success/30 bg-success-soft text-success-fg'
                                : 'border-primary/30 bg-primary-soft text-primary-soft-fg',
                            )}
                          >
                            <Flag className="h-2.5 w-2.5 shrink-0" aria-hidden="true" />
                            <span className="truncate">{m.title}</span>
                          </Link>
                        ))}

                        <div className="space-y-1">
                          {visibleTasks.map((task) => {
                            const cMeta =
                              PROJECT_COLOR_META[task.projectColor] ?? PROJECT_COLOR_META.indigo;
                            const dueStatus = getTaskDueStatus({
                              dueDate: task.dueDate,
                              isDoneColumn: task.isDoneColumn,
                            });
                            return (
                              <button
                                key={task.id}
                                type="button"
                                onClick={() =>
                                  setDrawerTask({ id: task.id, projectId: task.projectId })
                                }
                                title={`#${task.taskNumber} ${task.title} (${task.projectName})`}
                                className={cn(
                                  'flex w-full items-center gap-1.5 rounded-[6px] border px-1.5 py-1 text-left text-[11px] font-medium transition-colors cursor-pointer',
                                  dueStatus === 'overdue'
                                    ? 'border-danger/35 bg-danger-soft/70 text-danger-fg hover:bg-danger-soft'
                                    : task.isDoneColumn
                                      ? 'border-line bg-subtle/80 text-ink-secondary line-through'
                                      : 'border-line bg-surface text-ink hover:border-line-strong hover:bg-hover',
                                )}
                              >
                                <span
                                  className={cn('h-1.5 w-1.5 shrink-0 rounded-full', cMeta.dotClass)}
                                />
                                <span className="truncate">{task.title}</span>
                              </button>
                            );
                          })}

                          {overflowCount > 0 && (
                            <button
                              type="button"
                              onClick={() => setOverflowDayKey(cell.isoKey)}
                              className="w-full rounded-[5px] px-1.5 py-0.5 text-left text-[11px] font-medium text-primary hover:bg-primary-soft cursor-pointer tabular-nums"
                            >
                              +{overflowCount} more
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>

            {data && data.scheduledTasks.length === 0 && !loading && (
              <div className="border-t border-line bg-canvas/40 px-5 py-3.5 text-[13px] text-ink-secondary">
                No tasks are due in this {mode === 'week' ? 'week' : 'month'}
                {hasFilters ? ' with the current filters' : ''}. Open any unscheduled task to assign a
                due date.
              </div>
            )}
          </Card>

          {/* Unscheduled tasks sidebar */}
          <Card className="flex flex-col overflow-hidden">
            <div className="border-b border-line px-4 py-3.5">
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-display text-[15px] font-semibold text-ink">
                  Without due date
                </h2>
                <Badge variant="neutral" className="tabular-nums">
                  {data?.unscheduledTotalCount ?? 0}
                </Badge>
              </div>
              <p className="mt-0.5 text-[12px] text-ink-secondary">
                Click any task to review details or set a due date.
              </p>
            </div>

            <div className="max-h-[600px] flex-1 divide-y divide-line overflow-y-auto">
              {loading && !data ? (
                <div className="p-4">
                  <LoadingSkeleton rows={4} />
                </div>
              ) : !data || data.unscheduledTasks.length === 0 ? (
                <div className="px-4 py-8 text-center">
                  <FolderKanban
                    className="mx-auto h-5 w-5 text-ink-secondary"
                    aria-hidden="true"
                  />
                  <p className="mt-2 text-[13px] font-medium text-ink">All caught up</p>
                  <p className="mt-0.5 text-[12px] text-ink-secondary">
                    No unscheduled tasks match your filters.
                  </p>
                </div>
              ) : (
                data.unscheduledTasks.map((task) => {
                  const cMeta = PROJECT_COLOR_META[task.projectColor] ?? PROJECT_COLOR_META.indigo;
                  return (
                    <button
                      key={task.id}
                      type="button"
                      onClick={() => setDrawerTask({ id: task.id, projectId: task.projectId })}
                      className="flex w-full items-start gap-2.5 px-4 py-3 text-left transition-colors hover:bg-hover cursor-pointer"
                    >
                      <PriorityIcon
                        priority={task.priority}
                        className={cn('mt-0.5 shrink-0', TASK_PRIORITY_META[task.priority].textClass)}
                      />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-[13px] font-medium text-ink">{task.title}</p>
                        <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px] text-ink-secondary">
                          <span className={cn('h-1.5 w-1.5 rounded-full', cMeta.dotClass)} />
                          <span className="truncate max-w-[130px]">{task.projectName}</span>
                          <span>·</span>
                          <span>{task.columnName}</span>
                        </div>
                      </div>
                    </button>
                  );
                })
              )}
            </div>
          </Card>
        </div>
      )}

      {/* Day overflow dialog */}
      <Dialog
        open={Boolean(overflowDayKey)}
        onClose={() => setOverflowDayKey(null)}
        title={overflowDayKey ? `Tasks due ${overflowDayKey}` : 'Day tasks'}
        size="sm"
      >
        <div className="space-y-2">
          {overflowMilestones.map((m) => (
            <Link
              key={m.id}
              to={`/projects/${m.projectId}/timeline`}
              onClick={() => setOverflowDayKey(null)}
              className="flex items-center justify-between gap-2 rounded-[8px] border border-primary/30 bg-primary-soft px-3 py-2 text-[13px] font-medium text-primary-soft-fg"
            >
              <span className="inline-flex items-center gap-2 truncate">
                <Flag className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span className="truncate">{m.title}</span>
              </span>
              <span className="text-[11px]">{m.projectName}</span>
            </Link>
          ))}
          {overflowTasks.map((task) => (
            <button
              key={task.id}
              type="button"
              onClick={() => {
                setOverflowDayKey(null);
                setDrawerTask({ id: task.id, projectId: task.projectId });
              }}
              className="flex w-full items-center justify-between gap-2 rounded-[8px] border border-line bg-surface px-3 py-2 text-left hover:bg-hover cursor-pointer"
            >
              <div className="min-w-0">
                <p className="truncate text-[13px] font-medium text-ink">
                  #{task.taskNumber} {task.title}
                </p>
                <p className="text-[11px] text-ink-secondary">
                  {task.projectName} · {task.columnName}
                </p>
              </div>
              <Badge variant="neutral">{TASK_PRIORITY_META[task.priority].label}</Badge>
            </button>
          ))}
        </div>
      </Dialog>

      <GlobalTaskDrawer
        open={Boolean(drawerTask)}
        taskId={drawerTask?.id ?? null}
        projectId={drawerTask?.projectId ?? null}
        onClose={() => setDrawerTask(null)}
        onSelectTask={(nextId, pid) => setDrawerTask({ id: nextId, projectId: pid })}
        onChanged={() => void loadCalendar(true)}
      />
    </div>
  );
}
