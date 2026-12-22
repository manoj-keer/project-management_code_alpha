import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  Calendar,
  Check,
  Flag,
  Pencil,
  Plus,
  Trash2,
} from 'lucide-react';
import { Link, useParams } from 'react-router-dom';
import { GlobalTaskDrawer } from '../components/projects/GlobalTaskDrawer';
import { ProjectViewTabs } from '../components/projects/ProjectViewTabs';
import {
  Badge,
  Button,
  buttonStyles,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Dialog,
  EmptyState,
  ErrorState,
  FormField,
  Input,
  LoadingSkeleton,
  PageHeader,
  Textarea,
} from '../components/ui';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../hooks/useToast';
import { ApiError, apiFetch } from '../lib/api';
import type { ProjectMilestone, ProjectTimelineResponse } from '../types';
import {
  addDaysToKey,
  computeTimelineSpan,
  diffDaysUtc,
  toDateKey,
} from '../utils/calendar';
import { cn } from '../utils/cn';
import { formatShortDate, PROJECT_COLOR_META, PROJECT_STATUS_META } from '../utils/projects';
import { formatCalendarDate, toCalendarDateKey } from '../utils/tasks';

export function ProjectTimelinePage() {
  const { projectId } = useParams<{ projectId: string }>();
  const { user, loading: authLoading } = useAuth();
  const { showToast } = useToast();

  const [data, setData] = useState<ProjectTimelineResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Milestone Dialog
  const [milestoneDialogOpen, setMilestoneDialogOpen] = useState(false);
  const [editingMilestone, setEditingMilestone] = useState<ProjectMilestone | null>(null);
  const [msTitle, setMsTitle] = useState('');
  const [msDescription, setMsDescription] = useState('');
  const [msTargetDate, setMsTargetDate] = useState('');
  const [msError, setMsError] = useState<string | null>(null);
  const [savingMilestone, setSavingMilestone] = useState(false);
  const [togglingId, setTogglingId] = useState<string | null>(null);
  const [deletingTarget, setDeletingTarget] = useState<ProjectMilestone | null>(null);
  const [deletingMilestone, setDeletingMilestone] = useState(false);

  // Task Drawer
  const [drawerTaskId, setDrawerTaskId] = useState<string | null>(null);

  const loadTimeline = useCallback(
    async (silent = false) => {
      if (!projectId || !user) return;
      if (!silent) {
        setLoading(true);
        setError(null);
      }
      try {
        const res = await apiFetch<ProjectTimelineResponse>(`/api/projects/${projectId}/timeline`);
        setData(res);
      } catch (err) {
        if (!silent) {
          setError(err instanceof ApiError ? err.message : 'Could not load project timeline.');
        }
      } finally {
        if (!silent) {
          setLoading(false);
        }
      }
    },
    [projectId, user],
  );

  useEffect(() => {
    if (!authLoading && user) {
      void loadTimeline(false);
    }
  }, [authLoading, user, loadTimeline]);

  const openCreateMilestone = () => {
    setEditingMilestone(null);
    setMsTitle('');
    setMsDescription('');
    setMsTargetDate(toDateKey());
    setMsError(null);
    setMilestoneDialogOpen(true);
  };

  const openEditMilestone = (m: ProjectMilestone) => {
    setEditingMilestone(m);
    setMsTitle(m.title);
    setMsDescription(m.description ?? '');
    setMsTargetDate(toCalendarDateKey(m.targetDate) ?? toDateKey());
    setMsError(null);
    setMilestoneDialogOpen(true);
  };

  const handleSaveMilestone = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!data) return;
    if (!msTitle.trim()) {
      setMsError('Milestone title is required.');
      return;
    }
    if (!msTargetDate) {
      setMsError('Choose a target date.');
      return;
    }

    setMsError(null);
    setSavingMilestone(true);
    try {
      if (editingMilestone) {
        await apiFetch(`/api/milestones/${editingMilestone.id}`, {
          method: 'PATCH',
          body: JSON.stringify({
            title: msTitle.trim(),
            description: msDescription.trim() || null,
            targetDate: msTargetDate,
          }),
        });
        showToast({ title: 'Milestone updated', variant: 'success' });
      } else {
        await apiFetch(`/api/projects/${data.project.id}/milestones`, {
          method: 'POST',
          body: JSON.stringify({
            title: msTitle.trim(),
            description: msDescription.trim() || null,
            targetDate: msTargetDate,
          }),
        });
        showToast({ title: 'Milestone created', variant: 'success' });
      }
      setMilestoneDialogOpen(false);
      await loadTimeline(true);
    } catch (err) {
      setMsError(err instanceof ApiError ? err.message : 'Could not save milestone.');
    } finally {
      setSavingMilestone(false);
    }
  };

  const handleToggleMilestone = async (m: ProjectMilestone) => {
    setTogglingId(m.id);
    try {
      await apiFetch(`/api/milestones/${m.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ isCompleted: !m.isCompleted }),
      });
      await loadTimeline(true);
    } catch (err) {
      showToast({
        title: 'Could not update milestone',
        description: err instanceof ApiError ? err.message : 'Please try again.',
        variant: 'error',
      });
    } finally {
      setTogglingId(null);
    }
  };

  const handleDeleteMilestone = async () => {
    if (!deletingTarget) return;
    setDeletingMilestone(true);
    try {
      await apiFetch(`/api/milestones/${deletingTarget.id}`, { method: 'DELETE' });
      setDeletingTarget(null);
      showToast({ title: 'Milestone deleted', variant: 'info' });
      await loadTimeline(true);
    } catch (err) {
      showToast({
        title: 'Could not delete milestone',
        description: err instanceof ApiError ? err.message : 'Please try again.',
        variant: 'error',
      });
    } finally {
      setDeletingMilestone(false);
    }
  };

  const { scheduledTasks, unscheduledTasks, rangeStartKey, rangeEndKey } = useMemo(() => {
    if (!data) {
      const today = toDateKey();
      return {
        scheduledTasks: [],
        unscheduledTasks: [],
        rangeStartKey: today,
        rangeEndKey: addDaysToKey(today, 30),
      };
    }

    const keys: string[] = [];
    const pStart = toCalendarDateKey(data.project.startDate);
    const pDue = toCalendarDateKey(data.project.dueDate);
    if (pStart) keys.push(pStart);
    if (pDue) keys.push(pDue);

    for (const m of data.milestones) {
      const k = toCalendarDateKey(m.targetDate);
      if (k) keys.push(k);
    }

    const scheduled: typeof data.tasks = [];
    const unscheduled: typeof data.tasks = [];
    for (const t of data.tasks) {
      const sk = toCalendarDateKey(t.startDate);
      const dk = toCalendarDateKey(t.dueDate);
      if (sk || dk) {
        scheduled.push(t);
        if (sk) keys.push(sk);
        if (dk) keys.push(dk);
      } else {
        unscheduled.push(t);
      }
    }

    if (keys.length === 0) {
      const today = toDateKey();
      return {
        scheduledTasks: scheduled,
        unscheduledTasks: unscheduled,
        rangeStartKey: addDaysToKey(today, -3),
        rangeEndKey: addDaysToKey(today, 27),
      };
    }

    keys.sort();
    const minKey = addDaysToKey(keys[0], -2);
    let maxKey = addDaysToKey(keys[keys.length - 1], 2);
    if (diffDaysUtc(minKey, maxKey) < 14) {
      maxKey = addDaysToKey(minKey, 14);
    }

    return {
      scheduledTasks: scheduled,
      unscheduledTasks: unscheduled,
      rangeStartKey: minKey,
      rangeEndKey: maxKey,
    };
  }, [data]);

  if (authLoading || (loading && !data)) {
    return (
      <div className="space-y-6">
        <LoadingSkeleton rows={6} />
      </div>
    );
  }

  if (!user) {
    return (
      <ErrorState title="Sign in required" description="Sign in to view this project timeline." />
    );
  }

  if (error || !data) {
    return (
      <div className="space-y-4">
        <Link to="/projects" className={buttonStyles({ variant: 'ghost', size: 'sm' })}>
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          <span>Back to projects</span>
        </Link>
        <ErrorState
          title="Timeline unavailable"
          description={error ?? 'Could not load timeline for this project.'}
          onRetry={() => void loadTimeline(false)}
        />
      </div>
    );
  }

  const colorMeta = PROJECT_COLOR_META[data.project.color] ?? PROJECT_COLOR_META.indigo;
  const statusMeta = PROJECT_STATUS_META[data.project.status];
  const completedMilestones = data.milestones.filter((m) => m.isCompleted).length;

  return (
    <div className="space-y-5 max-w-6xl">
      <div>
        <Link
          to="/projects"
          className="inline-flex items-center gap-1.5 text-[13px] font-medium text-ink-secondary hover:text-ink transition-colors"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          <span>All projects</span>
        </Link>
      </div>

      <PageHeader
        title={data.project.name}
        description={data.project.description || 'Track project milestones, target deadlines, and scheduled task spans.'}
        actions={
          <>
            <Badge variant={statusMeta.variant}>
              <span className={cn('h-1.5 w-1.5 rounded-full', colorMeta.dotClass)} />
              {statusMeta.label}
            </Badge>
            {data.permissions.canManageMilestones && (
              <Button variant="primary" onClick={openCreateMilestone}>
                <Plus className="h-4 w-4" aria-hidden="true" />
                <span>Add milestone</span>
              </Button>
            )}
          </>
        }
      />

      <ProjectViewTabs projectId={data.project.id} activeTab="timeline" />

      {/* Schedule summary row */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card className="p-4">
          <div className="text-[12px] font-medium text-ink-secondary">Project start</div>
          <div className="mt-1 font-display text-[17px] font-semibold text-ink tabular-nums">
            {formatShortDate(data.project.startDate)}
          </div>
        </Card>
        <Card className="p-4">
          <div className="text-[12px] font-medium text-ink-secondary">Target deadline</div>
          <div className="mt-1 font-display text-[17px] font-semibold text-ink tabular-nums">
            {formatShortDate(data.project.dueDate)}
          </div>
        </Card>
        <Card className="p-4">
          <div className="text-[12px] font-medium text-ink-secondary">Milestones</div>
          <div className="mt-1 font-display text-[17px] font-semibold text-ink tabular-nums">
            {completedMilestones} / {data.milestones.length} completed
          </div>
        </Card>
        <Card className="p-4">
          <div className="text-[12px] font-medium text-ink-secondary">Scheduled tasks</div>
          <div className="mt-1 font-display text-[17px] font-semibold text-ink tabular-nums">
            {scheduledTasks.length} / {data.tasks.length}
          </div>
        </Card>
      </div>

      {/* Milestones */}
      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <CardTitle>Project milestones</CardTitle>
              <CardDescription>
                Key delivery checkpoints and target completion dates.
              </CardDescription>
            </div>
            {data.permissions.canManageMilestones && (
              <Button variant="outline" size="sm" onClick={openCreateMilestone}>
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Add milestone</span>
              </Button>
            )}
          </div>
        </CardHeader>
        <CardContent>
          {data.milestones.length === 0 ? (
            <EmptyState
              compact
              icon={<Flag className="h-5 w-5" aria-hidden="true" />}
              title="No milestones yet"
              description="Add milestones to mark major deliverables and release checkpoints."
              action={
                data.permissions.canManageMilestones ? (
                  <Button variant="secondary" size="sm" onClick={openCreateMilestone}>
                    <Plus className="h-4 w-4" aria-hidden="true" />
                    <span>Create first milestone</span>
                  </Button>
                ) : null
              }
            />
          ) : (
            <div className="divide-y divide-line rounded-[10px] border border-line">
              {data.milestones.map((m) => {
                const targetKey = toCalendarDateKey(m.targetDate);
                const overdue = !m.isCompleted && targetKey !== null && targetKey < toDateKey();
                return (
                  <div
                    key={m.id}
                    className="flex flex-col gap-3 px-4 py-3 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="flex min-w-0 items-start gap-3">
                      <button
                        type="button"
                        disabled={!data.permissions.canManageMilestones || togglingId === m.id}
                        onClick={() => void handleToggleMilestone(m)}
                        aria-label={
                          m.isCompleted
                            ? `Mark ${m.title} as open`
                            : `Mark ${m.title} as completed`
                        }
                        className={cn(
                          'mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-[6px] border transition-colors cursor-pointer disabled:opacity-60',
                          m.isCompleted
                            ? 'border-success bg-success text-white'
                            : 'border-line bg-surface hover:border-primary',
                        )}
                      >
                        {m.isCompleted && <Check className="h-3.5 w-3.5" aria-hidden="true" />}
                      </button>

                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span
                            className={cn(
                              'text-[14px] font-medium',
                              m.isCompleted ? 'text-ink-secondary line-through' : 'text-ink',
                            )}
                          >
                            {m.title}
                          </span>
                          {m.isCompleted ? (
                            <Badge variant="success">Completed</Badge>
                          ) : overdue ? (
                            <Badge variant="danger">Overdue</Badge>
                          ) : (
                            <Badge variant="primary">Open</Badge>
                          )}
                        </div>
                        {m.description && (
                          <p className="mt-1 text-[12px] text-ink-secondary">{m.description}</p>
                        )}
                        <div className="mt-1 flex items-center gap-1.5 text-[12px] text-ink-secondary tabular-nums">
                          <Calendar className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Target: {formatCalendarDate(m.targetDate)}</span>
                        </div>
                      </div>
                    </div>

                    {data.permissions.canManageMilestones && (
                      <div className="flex items-center gap-1.5 shrink-0">
                        <Button variant="ghost" size="sm" onClick={() => openEditMilestone(m)}>
                          <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Edit</span>
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => setDeletingTarget(m)}
                          className="text-danger hover:bg-danger-soft hover:text-danger-fg"
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        </Button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Task & Milestone Schedule Timeline */}
      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <CardTitle>Timeline</CardTitle>
              <CardDescription>
                Window {formatCalendarDate(rangeStartKey)} – {formatCalendarDate(rangeEndKey)} based
                on actual task start/due dates and milestones.
              </CardDescription>
            </div>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          {scheduledTasks.length === 0 && data.milestones.length === 0 ? (
            <EmptyState
              compact
              icon={<Calendar className="h-5 w-5" aria-hidden="true" />}
              title="No scheduled timeline items yet"
              description="Add start or due dates to tasks—or add milestones above—to display them on the project timeline."
            />
          ) : (
            <div className="overflow-x-auto rounded-[10px] border border-line">
              <div className="min-w-[640px] divide-y divide-line">
                {/* Milestones on timeline */}
                {data.milestones.map((m) => {
                  const key = toCalendarDateKey(m.targetDate);
                  const span = computeTimelineSpan({
                    startKey: key,
                    dueKey: key,
                    rangeStartKey,
                    rangeEndKey,
                  });
                  return (
                    <div
                      key={`tl-ms-${m.id}`}
                      className="grid grid-cols-[220px_1fr] items-center gap-3 bg-canvas/40 px-4 py-2.5"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <Flag
                          className={cn(
                            'h-3.5 w-3.5 shrink-0',
                            m.isCompleted ? 'text-success-fg' : 'text-primary',
                          )}
                          aria-hidden="true"
                        />
                        <span className="truncate text-[13px] font-semibold text-ink">
                          {m.title}
                        </span>
                      </div>
                      <div className="relative h-6 rounded-[6px] bg-subtle/70">
                        {span && (
                          <div
                            title={`${m.title} (${formatCalendarDate(m.targetDate)})`}
                            style={{ left: `${span.leftPercent}%` }}
                            className={cn(
                              'absolute top-1/2 -translate-y-1/2 flex h-4 w-4 items-center justify-center rotate-45 rounded-[3px] border',
                              m.isCompleted
                                ? 'border-success bg-success text-white'
                                : 'border-primary bg-primary text-white',
                            )}
                          />
                        )}
                      </div>
                    </div>
                  );
                })}

                {/* Scheduled tasks */}
                {scheduledTasks.map((task) => {
                  const span = computeTimelineSpan({
                    startKey: toCalendarDateKey(task.startDate),
                    dueKey: toCalendarDateKey(task.dueDate),
                    rangeStartKey,
                    rangeEndKey,
                  });
                  return (
                    <div
                      key={`tl-task-${task.id}`}
                      className="grid grid-cols-[220px_1fr] items-center gap-3 px-4 py-2.5 hover:bg-canvas/50"
                    >
                      <button
                        type="button"
                        onClick={() => setDrawerTaskId(task.id)}
                        className="min-w-0 text-left cursor-pointer"
                      >
                        <p className="truncate text-[13px] font-medium text-ink hover:text-primary">
                          #{task.taskNumber} {task.title}
                        </p>
                        <p className="text-[11px] text-ink-secondary tabular-nums">
                          {task.columnName} ·{' '}
                          {task.startDate ? formatCalendarDate(task.startDate) : '—'} →{' '}
                          {task.dueDate ? formatCalendarDate(task.dueDate) : '—'}
                        </p>
                      </button>

                      <div className="relative h-7 rounded-[6px] bg-subtle/55">
                        {span && (
                          <button
                            type="button"
                            onClick={() => setDrawerTaskId(task.id)}
                            style={{
                              left: `${span.leftPercent}%`,
                              width: `${span.widthPercent}%`,
                            }}
                            className={cn(
                              'absolute top-1 h-5 rounded-[5px] px-2 text-left text-[11px] font-medium truncate cursor-pointer transition-opacity hover:opacity-90',
                              task.isDoneColumn
                                ? 'bg-success-soft text-success-fg border border-success/30'
                                : 'bg-primary text-primary-fg',
                            )}
                          >
                            {task.title}
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {unscheduledTasks.length > 0 && (
            <p className="text-[12px] text-ink-secondary tabular-nums">
              {unscheduledTasks.length}{' '}
              {unscheduledTasks.length === 1 ? 'task does' : 'tasks do'} not have a start or due
              date yet and {unscheduledTasks.length === 1 ? 'is' : 'are'} not plotted on the
              timeline.
            </p>
          )}
        </CardContent>
      </Card>

      {/* Create / Edit Milestone Dialog */}
      <Dialog
        open={milestoneDialogOpen}
        onClose={() => {
          if (!savingMilestone) setMilestoneDialogOpen(false);
        }}
        title={editingMilestone ? 'Edit milestone' : 'Add project milestone'}
        description="Milestones highlight major project checkpoints on the timeline and calendar."
        size="sm"
        footer={
          <>
            <Button
              variant="outline"
              disabled={savingMilestone}
              onClick={() => setMilestoneDialogOpen(false)}
            >
              Cancel
            </Button>
            <Button type="submit" form="milestone-form" loading={savingMilestone}>
              {editingMilestone ? 'Save changes' : 'Create milestone'}
            </Button>
          </>
        }
      >
        <form id="milestone-form" onSubmit={handleSaveMilestone} className="space-y-4">
          {msError && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-[8px] border border-danger/30 bg-danger-soft px-3 py-2 text-[12px] text-danger-fg"
            >
              <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>{msError}</span>
            </div>
          )}

          <FormField id="ms-title" label="Title" required>
            <Input
              id="ms-title"
              placeholder="e.g., Beta release freeze"
              maxLength={160}
              value={msTitle}
              onChange={(event) => {
                setMsTitle(event.target.value);
                if (msError) setMsError(null);
              }}
            />
          </FormField>

          <FormField id="ms-target-date" label="Target date" required>
            <Input
              id="ms-target-date"
              type="date"
              value={msTargetDate}
              onChange={(event) => setMsTargetDate(event.target.value)}
            />
          </FormField>

          <FormField id="ms-description" label="Description">
            <Textarea
              id="ms-description"
              rows={3}
              maxLength={1000}
              placeholder="Deliverables or acceptance criteria for this milestone..."
              value={msDescription}
              onChange={(event) => setMsDescription(event.target.value)}
            />
          </FormField>
        </form>
      </Dialog>

      {/* Delete Milestone Dialog */}
      <Dialog
        open={Boolean(deletingTarget)}
        onClose={() => {
          if (!deletingMilestone) setDeletingTarget(null);
        }}
        title="Delete milestone?"
        description={
          deletingTarget ? `"${deletingTarget.title}" will be permanently removed.` : undefined
        }
        size="sm"
        footer={
          <>
            <Button
              variant="outline"
              disabled={deletingMilestone}
              onClick={() => setDeletingTarget(null)}
            >
              Cancel
            </Button>
            <Button
              variant="danger"
              loading={deletingMilestone}
              onClick={() => void handleDeleteMilestone()}
            >
              Delete
            </Button>
          </>
        }
      >
        <p className="text-[14px] leading-6 text-ink-secondary">
          Tasks linked to this project will not be affected.
        </p>
      </Dialog>

      <GlobalTaskDrawer
        open={Boolean(drawerTaskId)}
        taskId={drawerTaskId}
        projectId={data.project.id}
        onClose={() => setDrawerTaskId(null)}
        onSelectTask={(nextId) => setDrawerTaskId(nextId)}
        onChanged={() => void loadTimeline(true)}
      />
    </div>
  );
}
