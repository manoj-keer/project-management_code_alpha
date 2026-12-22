import { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  BarChart3,
  Calendar,
  CheckCircle2,
  CheckSquare,
  Clock,
  FolderKanban,
  Layers,
  Link2,
  Plus,
  Users,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { GlobalTaskDrawer } from '../components/projects/GlobalTaskDrawer';
import { PriorityIcon } from '../components/projects/PriorityIndicator';
import {
  Avatar,
  AvatarGroup,
  Badge,
  Button,
  buttonStyles,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  EmptyState,
  ErrorState,
  LoadingSkeleton,
  PageHeader,
} from '../components/ui';
import { CreateWorkspaceDialog } from '../components/workspace/CreateWorkspaceDialog';
import { useAuth } from '../context/AuthContext';
import { ApiError, apiFetch } from '../lib/api';
import type { TaskPriority, WorkspaceAnalyticsResponse } from '../types';
import { toDateKey } from '../utils/calendar';
import { cn } from '../utils/cn';
import {
  formatShortDate,
  getInitials,
  PROJECT_COLOR_META,
  PROJECT_STATUS_META,
} from '../utils/projects';
import { formatCalendarDate, formatTimestamp, TASK_PRIORITY_META } from '../utils/tasks';

const WORKSPACE_AREAS = [
  {
    to: '/projects',
    title: 'Projects',
    description: 'Plan initiatives and organize work into shared boards.',
    icon: FolderKanban,
  },
  {
    to: '/my-tasks',
    title: 'My Tasks',
    description: 'Focus on tasks assigned to you and upcoming due dates.',
    icon: CheckSquare,
  },
  {
    to: '/calendar',
    title: 'Calendar',
    description: 'Keep schedules, milestones, and deadlines in view.',
    icon: Calendar,
  },
  {
    to: '/team?tab=workload',
    title: 'Team Workload',
    description: 'Inspect assigned, completed, and overdue work per member.',
    icon: Users,
  },
];

function formatRole(role: 'owner' | 'admin' | 'member') {
  return role[0].toUpperCase() + role.slice(1);
}

export function DashboardPage() {
  const { user, activeWorkspace, loading: authLoading } = useAuth();
  const [createOpen, setCreateOpen] = useState(false);

  const [rangePreset, setRangePreset] = useState<'7d' | '30d' | '90d' | 'custom'>('30d');
  const [customStart, setCustomStart] = useState('');
  const [customEnd, setCustomEnd] = useState('');
  const [appliedCustom, setAppliedCustom] = useState<{ start: string; end: string } | null>(null);
  const [rangeError, setRangeError] = useState<string | null>(null);

  const [analytics, setAnalytics] = useState<WorkspaceAnalyticsResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [depTab, setDepTab] = useState<'blocked' | 'blocking'>('blocked');
  const [drawerTask, setDrawerTask] = useState<{ id: string; projectId: string } | null>(null);

  const loadAnalytics = useCallback(
    async (silent = false) => {
      if (!user || !activeWorkspace) return;
      if (rangePreset === 'custom' && !appliedCustom) return;

      if (!silent) {
        setLoading(true);
        setError(null);
      }
      try {
        const params = new URLSearchParams({
          workspaceId: activeWorkspace.id,
          range: rangePreset,
          today: toDateKey(),
        });
        if (rangePreset === 'custom' && appliedCustom) {
          params.set('startDate', appliedCustom.start);
          params.set('endDate', appliedCustom.end);
        }
        const res = await apiFetch<WorkspaceAnalyticsResponse>(
          `/api/analytics?${params.toString()}`,
        );
        setAnalytics(res);
      } catch (err) {
        if (!silent) {
          setError(
            err instanceof ApiError
              ? err.message
              : 'Could not load workspace analytics right now.',
          );
        }
      } finally {
        if (!silent) {
          setLoading(false);
        }
      }
    },
    [user, activeWorkspace, rangePreset, appliedCustom],
  );

  useEffect(() => {
    if (!authLoading && user && activeWorkspace) {
      void loadAnalytics(false);
    } else {
      setAnalytics(null);
    }
  }, [authLoading, user, activeWorkspace, loadAnalytics]);

  useEffect(() => {
    if (!user || !activeWorkspace) return;
    const onFocus = () => void loadAnalytics(true);
    window.addEventListener('focus', onFocus);
    return () => window.removeEventListener('focus', onFocus);
  }, [user, activeWorkspace, loadAnalytics]);

  const handleApplyCustomRange = () => {
    if (!customStart || !customEnd) {
      setRangeError('Select both start and end dates.');
      return;
    }
    if (customEnd < customStart) {
      setRangeError('End date must be on or after start date.');
      return;
    }
    setRangeError(null);
    setAppliedCustom({ start: customStart, end: customEnd });
  };

  const pageTitle = activeWorkspace ? activeWorkspace.name : 'Your workspace';
  const pageDescription = activeWorkspace
    ? activeWorkspace.description ||
      'Workspace progress, task velocity, dependencies, and project health.'
    : 'Organize projects, track responsibilities, and keep your team aligned in one connected place.';

  const maxCompletionBar =
    analytics && analytics.completionSeries.points.length > 0
      ? Math.max(1, ...analytics.completionSeries.points.map((p) => p.count))
      : 1;
  const totalCompletionInRange =
    analytics?.completionSeries.points.reduce((sum, p) => sum + p.count, 0) ?? 0;

  return (
    <div className="space-y-6">
      <PageHeader
        title={pageTitle}
        description={pageDescription}
        actions={
          authLoading ? null : user ? (
            <>
              {activeWorkspace && (
                <Badge variant={activeWorkspace.role === 'owner' ? 'primary' : 'neutral'}>
                  {formatRole(activeWorkspace.role)}
                </Badge>
              )}
              <Link to="/settings" className={buttonStyles({ variant: 'outline' })}>
                Settings
              </Link>
              <Button variant="primary" onClick={() => setCreateOpen(true)}>
                <Plus className="h-4 w-4" aria-hidden="true" />
                <span>New workspace</span>
              </Button>
            </>
          ) : (
            <>
              <Link to="/settings" className={buttonStyles({ variant: 'outline' })}>
                Preferences
              </Link>
              <Link to="/signup" className={buttonStyles({ variant: 'primary' })}>
                Create account
              </Link>
            </>
          )
        }
      />

      {!authLoading && user && !activeWorkspace && (
        <EmptyState
          compact
          icon={<Layers className="h-5 w-5" aria-hidden="true" />}
          title="Create your first workspace"
          description="Set up a shared space for your team to collaborate, manage projects, and track progress."
          action={
            <Button variant="primary" onClick={() => setCreateOpen(true)}>
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>Create workspace</span>
            </Button>
          }
        />
      )}

      {!authLoading && !user && (
        <EmptyState
          compact
          icon={<Layers className="h-5 w-5" aria-hidden="true" />}
          title="Sign in to view workspace analytics"
          description="Real-time project progress, task distribution, and team workload metrics appear here once signed in."
          action={
            <Link to="/signup" className={buttonStyles({ variant: 'primary' })}>
              Create account
            </Link>
          }
          secondaryAction={
            <Link to="/login" className={buttonStyles({ variant: 'outline' })}>
              Sign in
            </Link>
          }
        />
      )}

      {!authLoading && user && activeWorkspace && (
        <>
          {/* Analytics Date Range Filter Bar */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <div
                role="group"
                aria-label="Analytics date range"
                className="inline-flex rounded-[10px] border border-line bg-subtle p-0.5"
              >
                {(['7d', '30d', '90d', 'custom'] as const).map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => {
                      setRangePreset(preset);
                      setRangeError(null);
                    }}
                    className={cn(
                      'rounded-[8px] px-3 py-1.5 text-[12px] font-medium cursor-pointer transition-colors',
                      rangePreset === preset
                        ? 'bg-surface text-ink shadow-surface-xs'
                        : 'text-ink-secondary hover:text-ink',
                    )}
                  >
                    {preset === '7d'
                      ? '7 days'
                      : preset === '30d'
                        ? '30 days'
                        : preset === '90d'
                          ? '90 days'
                          : 'Custom'}
                  </button>
                ))}
              </div>

              {rangePreset === 'custom' && (
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    type="date"
                    aria-label="Analytics start date"
                    value={customStart}
                    onChange={(event) => setCustomStart(event.target.value)}
                    className="h-9 rounded-[8px] border border-line bg-surface px-2.5 text-[12px] text-ink focus:border-primary focus:outline-none"
                  />
                  <span className="text-[12px] text-ink-secondary">to</span>
                  <input
                    type="date"
                    aria-label="Analytics end date"
                    value={customEnd}
                    onChange={(event) => setCustomEnd(event.target.value)}
                    className="h-9 rounded-[8px] border border-line bg-surface px-2.5 text-[12px] text-ink focus:border-primary focus:outline-none"
                  />
                  <Button variant="secondary" size="sm" onClick={handleApplyCustomRange}>
                    Apply
                  </Button>
                </div>
              )}
            </div>

            {analytics && (
              <span className="text-[12px] text-ink-secondary tabular-nums">
                Window: {formatCalendarDate(analytics.dateRange.startKey)} –{' '}
                {formatCalendarDate(analytics.dateRange.endKey)}
              </span>
            )}
          </div>

          {rangeError && (
            <p role="alert" className="text-[12px] font-medium text-danger-fg">
              {rangeError}
            </p>
          )}

          {loading && !analytics ? (
            <LoadingSkeleton rows={6} />
          ) : error ? (
            <ErrorState
              title="Analytics unavailable"
              description={error}
              onRetry={() => void loadAnalytics(false)}
            />
          ) : analytics ? (
            <>
              {/* KPI Metrics Strip */}
              <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6">
                <Card className="p-4">
                  <div className="text-[12px] font-medium text-ink-secondary">Total projects</div>
                  <div className="mt-1.5 font-display text-[24px] font-semibold tracking-tight text-ink tabular-nums">
                    {analytics.summary.totalProjects}
                  </div>
                  <div className="mt-1 text-[11px] text-ink-secondary tabular-nums">
                    {analytics.summary.activeProjects} active
                  </div>
                </Card>

                <Card className="p-4">
                  <div className="text-[12px] font-medium text-ink-secondary">Total tasks</div>
                  <div className="mt-1.5 font-display text-[24px] font-semibold tracking-tight text-ink tabular-nums">
                    {analytics.summary.totalTasks}
                  </div>
                  <div className="mt-1 text-[11px] text-ink-secondary tabular-nums">
                    {analytics.summary.completionPercent === null
                      ? 'No tasks yet'
                      : `${analytics.summary.completionPercent}% completed`}
                  </div>
                </Card>

                <Card className="p-4">
                  <div className="text-[12px] font-medium text-ink-secondary">Completed</div>
                  <div className="mt-1.5 font-display text-[24px] font-semibold tracking-tight text-success-fg tabular-nums">
                    {analytics.summary.completedTasks}
                  </div>
                  <div className="mt-1 text-[11px] text-ink-secondary">In Done columns</div>
                </Card>

                <Card className="p-4">
                  <div className="text-[12px] font-medium text-ink-secondary">In progress</div>
                  <div className="mt-1.5 font-display text-[24px] font-semibold tracking-tight text-ink tabular-nums">
                    {analytics.summary.inProgressTasks}
                  </div>
                  <div className="mt-1 text-[11px] text-ink-secondary">Active workflow</div>
                </Card>

                <Card className="p-4">
                  <div className="text-[12px] font-medium text-ink-secondary">Overdue tasks</div>
                  <div
                    className={cn(
                      'mt-1.5 font-display text-[24px] font-semibold tracking-tight tabular-nums',
                      analytics.summary.overdueTasks > 0 ? 'text-danger-fg' : 'text-ink',
                    )}
                  >
                    {analytics.summary.overdueTasks}
                  </div>
                  <div className="mt-1 text-[11px] text-ink-secondary">Past due date</div>
                </Card>

                <Card className="p-4">
                  <div className="text-[12px] font-medium text-ink-secondary">Due within 7d</div>
                  <div className="mt-1.5 font-display text-[24px] font-semibold tracking-tight text-ink tabular-nums">
                    {analytics.summary.tasksDueSoon}
                  </div>
                  <div className="mt-1 text-[11px] text-ink-secondary">Upcoming deadlines</div>
                </Card>
              </div>

              {/* Velocity Chart + Distribution Breakdowns */}
              <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
                {/* Completion Over Time */}
                <Card className="lg:col-span-2">
                  <CardHeader>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <CardTitle>Tasks completed over time</CardTitle>
                        <CardDescription>
                          {analytics.completionSeries.granularity === 'week'
                            ? 'Weekly completion totals'
                            : 'Daily completion totals'}{' '}
                          based on tasks currently in Done columns.
                        </CardDescription>
                      </div>
                      <Badge variant="neutral" className="tabular-nums">
                        {totalCompletionInRange} completed in range
                      </Badge>
                    </div>
                  </CardHeader>
                  <CardContent>
                    {totalCompletionInRange === 0 ? (
                      <div className="flex h-44 flex-col items-center justify-center rounded-[10px] border border-dashed border-line bg-canvas/40 px-4 text-center">
                        <BarChart3
                          className="h-5 w-5 text-ink-secondary"
                          aria-hidden="true"
                        />
                        <p className="mt-2 text-[13px] font-medium text-ink">
                          No completed tasks in this window
                        </p>
                        <p className="mt-0.5 text-[12px] text-ink-secondary">
                          Completed tasks will chart here automatically as work moves to Done.
                        </p>
                      </div>
                    ) : (
                      <div className="space-y-3">
                        <div className="flex h-44 items-end gap-1.5 pt-4">
                          {analytics.completionSeries.points.map((point) => {
                            const heightPercent = Math.round(
                              (point.count / maxCompletionBar) * 100,
                            );
                            return (
                              <div
                                key={point.dateKey}
                                title={`${point.label}: ${point.count} completed`}
                                className="group flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-1"
                              >
                                <span className="text-[10px] font-medium text-ink-secondary opacity-0 group-hover:opacity-100 tabular-nums">
                                  {point.count}
                                </span>
                                <div
                                  className={cn(
                                    'w-full max-w-[28px] rounded-t-[4px] transition-all',
                                    point.count > 0
                                      ? 'bg-primary group-hover:bg-primary/85'
                                      : 'bg-subtle',
                                  )}
                                  style={{
                                    height: point.count > 0 ? `${Math.max(8, heightPercent)}%` : '3px',
                                  }}
                                />
                              </div>
                            );
                          })}
                        </div>
                        <div className="flex items-center justify-between text-[11px] text-ink-secondary tabular-nums">
                          <span>{analytics.completionSeries.points[0]?.label}</span>
                          <span>
                            {
                              analytics.completionSeries.points[
                                Math.floor(analytics.completionSeries.points.length / 2)
                              ]?.label
                            }
                          </span>
                          <span>
                            {
                              analytics.completionSeries.points[
                                analytics.completionSeries.points.length - 1
                              ]?.label
                            }
                          </span>
                        </div>
                      </div>
                    )}
                  </CardContent>
                </Card>

                {/* Status & Priority Distribution */}
                <Card>
                  <CardHeader>
                    <CardTitle>Task breakdown</CardTitle>
                    <CardDescription>Distribution by workflow status and priority.</CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-5">
                    <div className="space-y-2.5">
                      <div className="text-[12px] font-semibold uppercase tracking-[0.04em] text-ink-secondary">
                        By status
                      </div>
                      {analytics.statusDistribution.length === 0 ? (
                        <p className="text-[13px] text-ink-secondary">No tasks yet.</p>
                      ) : (
                        analytics.statusDistribution.map((st) => {
                          const pct =
                            analytics.summary.totalTasks > 0
                              ? Math.round((st.count / analytics.summary.totalTasks) * 100)
                              : 0;
                          return (
                            <div key={`${st.label}-${st.isDone}`} className="space-y-1">
                              <div className="flex items-center justify-between text-[12px]">
                                <span className="font-medium text-ink">{st.label}</span>
                                <span className="text-ink-secondary tabular-nums">
                                  {st.count} ({pct}%)
                                </span>
                              </div>
                              <div className="h-1.5 w-full overflow-hidden rounded-full bg-subtle">
                                <div
                                  className={cn(
                                    'h-full rounded-full',
                                    st.isDone ? 'bg-success' : 'bg-primary',
                                  )}
                                  style={{ width: `${pct}%` }}
                                />
                              </div>
                            </div>
                          );
                        })
                      )}
                    </div>

                    <div className="space-y-2.5 border-t border-line pt-4">
                      <div className="text-[12px] font-semibold uppercase tracking-[0.04em] text-ink-secondary">
                        By priority
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        {analytics.priorityDistribution.map((item) => {
                          const meta = TASK_PRIORITY_META[item.priority as TaskPriority];
                          const overdueCount =
                            analytics.overdueByPriority[item.priority as TaskPriority] ?? 0;
                          return (
                            <div
                              key={item.priority}
                              className="rounded-[8px] border border-line bg-canvas/50 px-2.5 py-2"
                            >
                              <div className="flex items-center justify-between gap-1">
                                <span className="inline-flex items-center gap-1 text-[12px] font-medium text-ink">
                                  <PriorityIcon
                                    priority={item.priority}
                                    className={meta.textClass}
                                  />
                                  <span>{meta.label}</span>
                                </span>
                                <span className="text-[13px] font-semibold text-ink tabular-nums">
                                  {item.count}
                                </span>
                              </div>
                              {overdueCount > 0 && (
                                <div className="mt-0.5 text-[10px] font-medium text-danger-fg tabular-nums">
                                  {overdueCount} overdue
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  </CardContent>
                </Card>
              </div>

              {/* Project Progress Table */}
              <Card className="overflow-hidden">
                <CardHeader>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <CardTitle>Project progress</CardTitle>
                      <CardDescription>
                        Task completion and deadline status across accessible workspace projects.
                      </CardDescription>
                    </div>
                    <Link to="/projects" className={buttonStyles({ variant: 'outline', size: 'sm' })}>
                      <span>All projects</span>
                      <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </Link>
                  </div>
                </CardHeader>
                <CardContent className="p-0">
                  {analytics.projectProgress.length === 0 ? (
                    <div className="px-6 py-8 text-center text-[13px] text-ink-secondary">
                      No projects in this workspace yet. Create a project to start tracking progress.
                    </div>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full min-w-[680px] border-collapse text-left">
                        <thead>
                          <tr className="border-y border-line bg-canvas/60 text-[12px] font-semibold uppercase tracking-[0.03em] text-ink-secondary">
                            <th className="px-5 py-2.5">Project</th>
                            <th className="px-4 py-2.5">Status</th>
                            <th className="px-4 py-2.5 text-right">Total</th>
                            <th className="px-4 py-2.5 text-right">Completed</th>
                            <th className="px-4 py-2.5 text-right">Remaining</th>
                            <th className="px-4 py-2.5">Progress</th>
                            <th className="px-4 py-2.5 text-right">Overdue</th>
                            <th className="px-5 py-2.5">Deadline</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-line">
                          {analytics.projectProgress.map((proj) => {
                            const cMeta =
                              PROJECT_COLOR_META[proj.color] ?? PROJECT_COLOR_META.indigo;
                            const sMeta = PROJECT_STATUS_META[proj.status];
                            return (
                              <tr key={proj.id} className="hover:bg-canvas/50 transition-colors">
                                <td className="px-5 py-3">
                                  <Link
                                    to={`/projects/${proj.id}/board`}
                                    className="inline-flex items-center gap-2 text-[14px] font-medium text-ink hover:text-primary"
                                  >
                                    <span
                                      className={cn('h-2 w-2 shrink-0 rounded-full', cMeta.dotClass)}
                                    />
                                    <span>{proj.name}</span>
                                  </Link>
                                </td>
                                <td className="px-4 py-3">
                                  <Badge variant={sMeta.variant}>{sMeta.label}</Badge>
                                </td>
                                <td className="px-4 py-3 text-right text-[13px] text-ink tabular-nums">
                                  {proj.totalTasks}
                                </td>
                                <td className="px-4 py-3 text-right text-[13px] text-ink tabular-nums">
                                  {proj.completedTasks}
                                </td>
                                <td className="px-4 py-3 text-right text-[13px] text-ink-secondary tabular-nums">
                                  {proj.remainingTasks}
                                </td>
                                <td className="px-4 py-3 min-w-[140px]">
                                  {proj.completionPercent === null ? (
                                    <span className="text-[12px] text-ink-secondary">No tasks</span>
                                  ) : (
                                    <div className="flex items-center gap-2">
                                      <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-subtle">
                                        <div
                                          className={cn('h-full rounded-full', cMeta.dotClass)}
                                          style={{ width: `${proj.completionPercent}%` }}
                                        />
                                      </div>
                                      <span className="text-[12px] font-semibold text-ink tabular-nums">
                                        {proj.completionPercent}%
                                      </span>
                                    </div>
                                  )}
                                </td>
                                <td className="px-4 py-3 text-right text-[13px] tabular-nums">
                                  <span
                                    className={
                                      proj.overdueTasks > 0
                                        ? 'font-semibold text-danger-fg'
                                        : 'text-ink-secondary'
                                    }
                                  >
                                    {proj.overdueTasks}
                                  </span>
                                </td>
                                <td className="px-5 py-3 text-[13px] text-ink-secondary tabular-nums">
                                  {formatShortDate(proj.dueDate)}
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  )}
                </CardContent>
              </Card>

              {/* Dependency Insights + Recently Completed */}
              <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
                {/* Dependency Insights */}
                <Card>
                  <CardHeader>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <CardTitle>Dependency insights</CardTitle>
                        <CardDescription>
                          Active tasks waiting on prerequisites or blocking downstream work.
                        </CardDescription>
                      </div>
                      <div
                        role="tablist"
                        aria-label="Dependency insights filter"
                        className="inline-flex rounded-[8px] border border-line bg-subtle p-0.5"
                      >
                        <button
                          type="button"
                          role="tab"
                          aria-selected={depTab === 'blocked'}
                          onClick={() => setDepTab('blocked')}
                          className={cn(
                            'rounded-[6px] px-2.5 py-1 text-[12px] font-medium cursor-pointer tabular-nums',
                            depTab === 'blocked'
                              ? 'bg-surface text-ink shadow-surface-xs'
                              : 'text-ink-secondary',
                          )}
                        >
                          Blocked ({analytics.dependencyInsights.blockedTasks.length})
                        </button>
                        <button
                          type="button"
                          role="tab"
                          aria-selected={depTab === 'blocking'}
                          onClick={() => setDepTab('blocking')}
                          className={cn(
                            'rounded-[6px] px-2.5 py-1 text-[12px] font-medium cursor-pointer tabular-nums',
                            depTab === 'blocking'
                              ? 'bg-surface text-ink shadow-surface-xs'
                              : 'text-ink-secondary',
                          )}
                        >
                          Blocking ({analytics.dependencyInsights.blockingTasks.length})
                        </button>
                      </div>
                    </div>
                  </CardHeader>
                  <CardContent>
                    {depTab === 'blocked' ? (
                      analytics.dependencyInsights.blockedTasks.length === 0 ? (
                        <div className="flex flex-col items-center justify-center rounded-[10px] border border-dashed border-line bg-canvas/40 px-4 py-8 text-center">
                          <Link2 className="h-5 w-5 text-ink-secondary" aria-hidden="true" />
                          <p className="mt-2 text-[13px] font-medium text-ink">No blocked tasks</p>
                          <p className="mt-0.5 text-[12px] text-ink-secondary">
                            Tasks blocked by incomplete prerequisites appear here.
                          </p>
                        </div>
                      ) : (
                        <div className="divide-y divide-line rounded-[10px] border border-line">
                          {analytics.dependencyInsights.blockedTasks.map((t) => (
                            <button
                              key={t.id}
                              type="button"
                              onClick={() => setDrawerTask({ id: t.id, projectId: t.projectId })}
                              className="flex w-full items-center justify-between gap-3 px-3.5 py-2.5 text-left hover:bg-hover cursor-pointer"
                            >
                              <div className="min-w-0">
                                <div className="flex items-center gap-2">
                                  <span className="font-mono text-[11px] text-ink-secondary tabular-nums">
                                    #{t.taskNumber}
                                  </span>
                                  <span className="truncate text-[13px] font-medium text-ink">
                                    {t.title}
                                  </span>
                                </div>
                                <p className="mt-0.5 text-[11px] text-ink-secondary">
                                  {t.projectName} · {t.columnName}
                                </p>
                              </div>
                              <Badge variant="danger" className="shrink-0 tabular-nums">
                                <AlertTriangle className="h-3 w-3" aria-hidden="true" />
                                <span>
                                  {t.openBlockersCount}{' '}
                                  {t.openBlockersCount === 1 ? 'blocker' : 'blockers'}
                                </span>
                              </Badge>
                            </button>
                          ))}
                        </div>
                      )
                    ) : analytics.dependencyInsights.blockingTasks.length === 0 ? (
                      <div className="flex flex-col items-center justify-center rounded-[10px] border border-dashed border-line bg-canvas/40 px-4 py-8 text-center">
                        <Link2 className="h-5 w-5 text-ink-secondary" aria-hidden="true" />
                        <p className="mt-2 text-[13px] font-medium text-ink">
                          No bottleneck tasks right now
                        </p>
                        <p className="mt-0.5 text-[12px] text-ink-secondary">
                          Tasks blocking other incomplete tasks appear here.
                        </p>
                      </div>
                    ) : (
                      <div className="divide-y divide-line rounded-[10px] border border-line">
                        {analytics.dependencyInsights.blockingTasks.map((t) => (
                          <button
                            key={t.id}
                            type="button"
                            onClick={() => setDrawerTask({ id: t.id, projectId: t.projectId })}
                            className="flex w-full items-center justify-between gap-3 px-3.5 py-2.5 text-left hover:bg-hover cursor-pointer"
                          >
                            <div className="min-w-0">
                              <div className="flex items-center gap-2">
                                <span className="font-mono text-[11px] text-ink-secondary tabular-nums">
                                  #{t.taskNumber}
                                </span>
                                <span className="truncate text-[13px] font-medium text-ink">
                                  {t.title}
                                </span>
                              </div>
                              <p className="mt-0.5 text-[11px] text-ink-secondary">
                                {t.projectName} · {t.columnName}
                              </p>
                            </div>
                            <Badge variant="warning" className="shrink-0 tabular-nums">
                              Blocks {t.openBlockingCount}
                            </Badge>
                          </button>
                        ))}
                      </div>
                    )}
                  </CardContent>
                </Card>

                {/* Recently Completed Tasks */}
                <Card>
                  <CardHeader>
                    <CardTitle>Recently completed</CardTitle>
                    <CardDescription>
                      Latest tasks moved to completed columns across your projects.
                    </CardDescription>
                  </CardHeader>
                  <CardContent>
                    {analytics.recentlyCompleted.length === 0 ? (
                      <div className="flex flex-col items-center justify-center rounded-[10px] border border-dashed border-line bg-canvas/40 px-4 py-8 text-center">
                        <CheckCircle2 className="h-5 w-5 text-ink-secondary" aria-hidden="true" />
                        <p className="mt-2 text-[13px] font-medium text-ink">
                          No completed tasks yet
                        </p>
                        <p className="mt-0.5 text-[12px] text-ink-secondary">
                          Completed tasks will show up here as your team finishes work.
                        </p>
                      </div>
                    ) : (
                      <div className="divide-y divide-line rounded-[10px] border border-line">
                        {analytics.recentlyCompleted.map((t) => (
                          <button
                            key={t.id}
                            type="button"
                            onClick={() => setDrawerTask({ id: t.id, projectId: t.projectId })}
                            className="flex w-full items-center justify-between gap-3 px-3.5 py-2.5 text-left hover:bg-hover cursor-pointer"
                          >
                            <div className="min-w-0">
                              <div className="flex items-center gap-2">
                                <CheckCircle2
                                  className="h-3.5 w-3.5 shrink-0 text-success-fg"
                                  aria-hidden="true"
                                />
                                <span className="truncate text-[13px] font-medium text-ink">
                                  #{t.taskNumber} {t.title}
                                </span>
                              </div>
                              <div className="mt-0.5 flex items-center gap-2 text-[11px] text-ink-secondary tabular-nums">
                                <span>{t.projectName}</span>
                                <span>·</span>
                                <span className="inline-flex items-center gap-1">
                                  <Clock className="h-3 w-3" aria-hidden="true" />
                                  {formatTimestamp(t.updatedAt)}
                                </span>
                              </div>
                            </div>
                            {t.assignees.length > 0 && (
                              <AvatarGroup max={2}>
                                {t.assignees.map((a) => (
                                  <Avatar
                                    key={a.id}
                                    alt={a.name}
                                    initials={getInitials(a.name)}
                                    src={a.avatarUrl ?? undefined}
                                    size="sm"
                                    className="h-6 w-6 text-[10px]"
                                  />
                                ))}
                              </AvatarGroup>
                            )}
                          </button>
                        ))}
                      </div>
                    )}
                  </CardContent>
                </Card>
              </div>
            </>
          ) : null}
        </>
      )}

      {/* Workspace Quick Navigation Areas */}
      <section aria-labelledby="workspace-areas-heading" className="space-y-3.5 pt-2">
        <h2 id="workspace-areas-heading" className="font-display text-[17px] font-semibold text-ink">
          Workspace areas
        </h2>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {WORKSPACE_AREAS.map((area) => {
            const Icon = area.icon;
            return (
              <Link
                key={area.to}
                to={area.to}
                className="group block rounded-[12px] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
              >
                <Card className="h-full p-4 transition-[border-color,background-color] duration-150 group-hover:border-line-strong group-hover:bg-surface">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[9px] border border-line bg-canvas text-ink-secondary transition-colors group-hover:text-primary group-hover:border-primary/30">
                      <Icon className="h-4 w-4" aria-hidden="true" />
                    </div>
                    <ArrowRight
                      className="h-4 w-4 shrink-0 text-ink-secondary/60 transition-transform duration-150 group-hover:translate-x-0.5 group-hover:text-ink"
                      aria-hidden="true"
                    />
                  </div>
                  <h3 className="mt-3 font-display text-[15px] font-semibold text-ink">
                    {area.title}
                  </h3>
                  <p className="mt-1 text-[12px] leading-5 text-ink-secondary">
                    {area.description}
                  </p>
                </Card>
              </Link>
            );
          })}
        </div>
      </section>

      <CreateWorkspaceDialog open={createOpen} onClose={() => setCreateOpen(false)} />

      <GlobalTaskDrawer
        open={Boolean(drawerTask)}
        taskId={drawerTask?.id ?? null}
        projectId={drawerTask?.projectId ?? null}
        onClose={() => setDrawerTask(null)}
        onSelectTask={(nextId, pid) => setDrawerTask({ id: nextId, projectId: pid })}
        onChanged={() => void loadAnalytics(true)}
      />
    </div>
  );
}
