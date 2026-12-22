import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  Bookmark,
  Calendar,
  CheckSquare,
  ChevronLeft,
  ChevronRight,
  Paperclip,
  Plus,
  Search,
  Trash2,
  X,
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
  Dialog,
  EmptyState,
  ErrorState,
  FormField,
  Input,
  LoadingSkeleton,
  PageHeader,
} from '../components/ui';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../hooks/useToast';
import { ApiError, apiFetch } from '../lib/api';
import type {
  ContextualTask,
  MyTaskViewTab,
  MyTasksResponse,
  SavedView,
  SavedViewConfig,
  TaskPriority,
} from '../types';
import { toDateKey } from '../utils/calendar';
import { cn } from '../utils/cn';
import { getInitials, PROJECT_COLOR_META } from '../utils/projects';
import {
  formatCalendarDate,
  getTaskDueStatus,
  LABEL_COLOR_META,
  TASK_PRIORITY_META,
  TASK_PRIORITY_ORDER,
} from '../utils/tasks';

const MY_TASK_TABS: Array<{ id: MyTaskViewTab; label: string }> = [
  { id: 'assigned', label: 'All Assigned' },
  { id: 'created', label: 'Created by Me' },
  { id: 'due_today', label: 'Due Today' },
  { id: 'upcoming', label: 'Upcoming' },
  { id: 'overdue', label: 'Overdue' },
  { id: 'completed', label: 'Completed' },
];

export function MyTasksPage() {
  const { user, activeWorkspace, loading: authLoading } = useAuth();
  const { showToast } = useToast();

  const [view, setView] = useState<MyTaskViewTab>('assigned');
  const [workspaceScope, setWorkspaceScope] = useState<'all' | 'active'>('all');
  const [projectId, setProjectId] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [priorityFilter, setPriorityFilter] = useState<'all' | TaskPriority>('all');
  const [labelFilter, setLabelFilter] = useState<string>('all');
  const [dueFrom, setDueFrom] = useState<string>('');
  const [dueTo, setDueTo] = useState<string>('');
  const [searchInput, setSearchInput] = useState<string>('');
  const [debouncedSearch, setDebouncedSearch] = useState<string>('');
  const [sortBy, setSortBy] = useState<SavedViewConfig['sortBy']>('due_date');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc');
  const [page, setPage] = useState<number>(1);

  const [data, setData] = useState<MyTasksResponse | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  // Saved Views
  const [savedViews, setSavedViews] = useState<SavedView[]>([]);
  const [activeSavedViewId, setActiveSavedViewId] = useState<string | null>(null);
  const [saveViewOpen, setSaveViewOpen] = useState(false);
  const [saveViewName, setSaveViewName] = useState('');
  const [saveViewError, setSaveViewError] = useState<string | null>(null);
  const [savingView, setSavingView] = useState(false);
  const [deletingViewId, setDeletingViewId] = useState<string | null>(null);

  // Inline update state
  const [updatingTaskId, setUpdatingTaskId] = useState<string | null>(null);

  // Task detail drawer
  const [drawerTask, setDrawerTask] = useState<{ id: string; projectId: string } | null>(null);

  useEffect(() => {
    const t = window.setTimeout(() => {
      setDebouncedSearch(searchInput.trim());
      setPage(1);
    }, 220);
    return () => window.clearTimeout(t);
  }, [searchInput]);

  const loadTasks = useCallback(
    async (silent = false) => {
      if (!user) return;
      if (!silent) {
        setLoading(true);
        setError(null);
      }
      try {
        const params = new URLSearchParams({
          view,
          sortBy,
          sortDir,
          page: String(page),
          pageSize: '20',
          today: toDateKey(),
        });
        if (workspaceScope === 'active' && activeWorkspace) {
          params.set('workspaceId', activeWorkspace.id);
        }
        if (projectId !== 'all') params.set('projectId', projectId);
        if (statusFilter !== 'all') params.set('status', statusFilter);
        if (priorityFilter !== 'all') params.set('priority', priorityFilter);
        if (labelFilter !== 'all') params.set('labelName', labelFilter);
        if (dueFrom) params.set('dueFrom', dueFrom);
        if (dueTo) params.set('dueTo', dueTo);
        if (debouncedSearch) params.set('search', debouncedSearch);

        const res = await apiFetch<MyTasksResponse>(`/api/my-tasks?${params.toString()}`);
        setData(res);
      } catch (err) {
        if (!silent) {
          setError(err instanceof ApiError ? err.message : 'Could not load your tasks.');
        }
      } finally {
        if (!silent) {
          setLoading(false);
        }
      }
    },
    [
      user,
      view,
      workspaceScope,
      activeWorkspace,
      projectId,
      statusFilter,
      priorityFilter,
      labelFilter,
      dueFrom,
      dueTo,
      debouncedSearch,
      sortBy,
      sortDir,
      page,
    ],
  );

  const loadSavedViews = useCallback(async () => {
    if (!user || !activeWorkspace) {
      setSavedViews([]);
      return;
    }
    try {
      const res = await apiFetch<{ views: SavedView[] }>(
        `/api/saved-views?workspaceId=${activeWorkspace.id}`,
      );
      setSavedViews(res.views);
    } catch {
      // non-fatal
    }
  }, [user, activeWorkspace]);

  useEffect(() => {
    if (!authLoading && user) {
      void loadTasks(false);
    }
  }, [authLoading, user, loadTasks]);

  useEffect(() => {
    if (!authLoading && user) {
      void loadSavedViews();
    }
  }, [authLoading, user, loadSavedViews]);

  // Lightweight revalidation on tab focus (fallback when no WebSocket server is present)
  useEffect(() => {
    if (!user) return;
    const onFocus = () => void loadTasks(true);
    window.addEventListener('focus', onFocus);
    return () => window.removeEventListener('focus', onFocus);
  }, [user, loadTasks]);

  const currentConfig: SavedViewConfig = useMemo(
    () => ({
      view,
      workspaceScope,
      projectId: projectId === 'all' ? null : projectId,
      status: statusFilter === 'all' ? null : statusFilter,
      priority: priorityFilter === 'all' ? null : priorityFilter,
      labelName: labelFilter === 'all' ? null : labelFilter,
      dueFrom: dueFrom || null,
      dueTo: dueTo || null,
      search: searchInput.trim() || null,
      sortBy,
      sortDir,
    }),
    [
      view,
      workspaceScope,
      projectId,
      statusFilter,
      priorityFilter,
      labelFilter,
      dueFrom,
      dueTo,
      searchInput,
      sortBy,
      sortDir,
    ],
  );

  const applySavedView = (sv: SavedView) => {
    setActiveSavedViewId(sv.id);
    setView(sv.config.view ?? 'assigned');
    setWorkspaceScope(sv.config.workspaceScope ?? 'all');
    setProjectId(sv.config.projectId ?? 'all');
    setStatusFilter(sv.config.status ?? 'all');
    setPriorityFilter(sv.config.priority ?? 'all');
    setLabelFilter(sv.config.labelName ?? 'all');
    setDueFrom(sv.config.dueFrom ?? '');
    setDueTo(sv.config.dueTo ?? '');
    setSearchInput(sv.config.search ?? '');
    setDebouncedSearch(sv.config.search ?? '');
    setSortBy(sv.config.sortBy ?? 'due_date');
    setSortDir(sv.config.sortDir ?? 'asc');
    setPage(1);
  };

  const handleSaveNewView = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!activeWorkspace) return;
    const trimmed = saveViewName.trim();
    if (!trimmed) {
      setSaveViewError('Enter a name for this saved view.');
      return;
    }

    setSaveViewError(null);
    setSavingView(true);
    try {
      const res = await apiFetch<{ view: SavedView }>('/api/saved-views', {
        method: 'POST',
        body: JSON.stringify({
          workspaceId: activeWorkspace.id,
          name: trimmed,
          config: currentConfig,
        }),
      });
      setSavedViews((prev) =>
        [...prev, res.view].sort((a, b) => a.name.localeCompare(b.name)),
      );
      setActiveSavedViewId(res.view.id);
      setSaveViewName('');
      setSaveViewOpen(false);
      showToast({
        title: 'View saved',
        description: `"${res.view.name}" is ready in your Saved views bar.`,
        variant: 'success',
      });
    } catch (err) {
      setSaveViewError(err instanceof ApiError ? err.message : 'Could not save view.');
    } finally {
      setSavingView(false);
    }
  };

  const handleUpdateActiveView = async (savedView: SavedView) => {
    try {
      const res = await apiFetch<{ view: SavedView }>(`/api/saved-views/${savedView.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ config: currentConfig }),
      });
      setSavedViews((prev) => prev.map((v) => (v.id === res.view.id ? res.view : v)));
      showToast({ title: 'Saved view updated', variant: 'success' });
    } catch (err) {
      showToast({
        title: 'Could not update saved view',
        description: err instanceof ApiError ? err.message : 'Please try again.',
        variant: 'error',
      });
    }
  };

  const handleDeleteSavedView = async (viewId: string) => {
    setDeletingViewId(viewId);
    try {
      await apiFetch(`/api/saved-views/${viewId}`, { method: 'DELETE' });
      setSavedViews((prev) => prev.filter((v) => v.id !== viewId));
      if (activeSavedViewId === viewId) setActiveSavedViewId(null);
      showToast({ title: 'Saved view deleted', variant: 'info' });
    } catch (err) {
      showToast({
        title: 'Could not delete saved view',
        description: err instanceof ApiError ? err.message : 'Please try again.',
        variant: 'error',
      });
    } finally {
      setDeletingViewId(null);
    }
  };

  const handleQuickStatusChange = async (task: ContextualTask, columnId: string) => {
    if (!task.canModify || columnId === task.columnId) return;
    setUpdatingTaskId(task.id);
    try {
      await apiFetch(`/api/tasks/${task.id}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ columnId }),
      });
      await loadTasks(true);
    } catch (err) {
      showToast({
        title: 'Could not update status',
        description: err instanceof ApiError ? err.message : 'Please try again.',
        variant: 'error',
      });
    } finally {
      setUpdatingTaskId(null);
    }
  };

  const handleQuickPriorityChange = async (task: ContextualTask, priority: TaskPriority) => {
    if (!task.canModify || priority === task.priority) return;
    setUpdatingTaskId(task.id);
    try {
      await apiFetch(`/api/tasks/${task.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ priority }),
      });
      await loadTasks(true);
    } catch (err) {
      showToast({
        title: 'Could not update priority',
        description: err instanceof ApiError ? err.message : 'Please try again.',
        variant: 'error',
      });
    } finally {
      setUpdatingTaskId(null);
    }
  };

  const clearAllFilters = () => {
    setActiveSavedViewId(null);
    setWorkspaceScope('all');
    setProjectId('all');
    setStatusFilter('all');
    setPriorityFilter('all');
    setLabelFilter('all');
    setDueFrom('');
    setDueTo('');
    setSearchInput('');
    setDebouncedSearch('');
    setSortBy('due_date');
    setSortDir('asc');
    setPage(1);
  };

  const hasFilters =
    workspaceScope !== 'all' ||
    projectId !== 'all' ||
    statusFilter !== 'all' ||
    priorityFilter !== 'all' ||
    labelFilter !== 'all' ||
    Boolean(dueFrom) ||
    Boolean(dueTo) ||
    debouncedSearch.length > 0;

  if (authLoading) {
    return (
      <div className="space-y-6">
        <PageHeader
          title="My tasks"
          description="Track personal responsibilities and upcoming deadlines in one focused center."
        />
        <LoadingSkeleton rows={5} />
      </div>
    );
  }

  if (!user) {
    return (
      <div className="space-y-6">
        <PageHeader
          title="My tasks"
          description="Track personal responsibilities and upcoming deadlines in one focused center."
        />
        <EmptyState
          icon={<CheckSquare className="h-5 w-5" aria-hidden="true" />}
          title="Sign in to view your tasks"
          description="Create an account or sign in to view tasks assigned to you across your projects."
          action={
            <Link to="/login" className={buttonStyles({ variant: 'primary' })}>
              Sign in
            </Link>
          }
        />
      </div>
    );
  }

  const activeSavedView = savedViews.find((v) => v.id === activeSavedViewId) ?? null;

  return (
    <div className="space-y-5">
      <PageHeader
        title="My tasks"
        description="Track assigned tasks, deadlines, and custom saved views across your projects."
        actions={
          activeWorkspace ? (
            <Button
              variant="outline"
              onClick={() => {
                setSaveViewError(null);
                setSaveViewName('');
                setSaveViewOpen(true);
              }}
            >
              <Bookmark className="h-4 w-4" aria-hidden="true" />
              <span>Save view</span>
            </Button>
          ) : null
        }
      />

      {/* Saved views bar */}
      {activeWorkspace && savedViews.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 rounded-[10px] border border-line bg-canvas/60 px-3 py-2">
          <span className="inline-flex items-center gap-1.5 text-[12px] font-medium text-ink-secondary">
            <Bookmark className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Saved views:</span>
          </span>
          {savedViews.map((sv) => {
            const selected = sv.id === activeSavedViewId;
            return (
              <div
                key={sv.id}
                className={cn(
                  'inline-flex items-center rounded-[8px] border text-[12px] font-medium transition-colors',
                  selected
                    ? 'border-primary bg-primary-soft text-primary-soft-fg'
                    : 'border-line bg-surface text-ink hover:bg-hover',
                )}
              >
                <button
                  type="button"
                  onClick={() => applySavedView(sv)}
                  className="px-2.5 py-1 cursor-pointer"
                >
                  {sv.name}
                </button>
                <button
                  type="button"
                  disabled={deletingViewId === sv.id}
                  onClick={() => void handleDeleteSavedView(sv.id)}
                  aria-label={`Delete saved view ${sv.name}`}
                  className="inline-flex h-6 w-6 items-center justify-center rounded-r-[7px] text-ink-secondary hover:text-danger-fg cursor-pointer"
                >
                  <X className="h-3 w-3" aria-hidden="true" />
                </button>
              </div>
            );
          })}
          {activeSavedView && (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => void handleUpdateActiveView(activeSavedView)}
            >
              Update “{activeSavedView.name}”
            </Button>
          )}
        </div>
      )}

      {/* View tabs */}
      <div
        role="tablist"
        aria-label="My tasks views"
        className="inline-flex max-w-full items-center gap-1 overflow-x-auto rounded-[10px] border border-line bg-subtle p-1"
      >
        {MY_TASK_TABS.map((tab) => {
          const isActive = tab.id === view;
          const count = data?.countsByView[tab.id];
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={() => {
                setView(tab.id);
                setPage(1);
              }}
              className={cn(
                'inline-flex items-center gap-2 rounded-[7px] px-3 py-1.5 text-[13px] font-medium whitespace-nowrap shrink-0 cursor-pointer transition-[background-color,color,box-shadow] duration-150',
                isActive
                  ? 'bg-surface text-ink shadow-surface-xs'
                  : 'text-ink-secondary hover:text-ink',
              )}
            >
              <span>{tab.label}</span>
              {typeof count === 'number' && (
                <span
                  className={cn(
                    'rounded-[5px] px-1.5 py-0.5 text-[11px] font-semibold tabular-nums',
                    tab.id === 'overdue' && count > 0
                      ? 'bg-danger-soft text-danger-fg'
                      : isActive
                        ? 'bg-subtle text-ink'
                        : 'bg-surface/70 text-ink-secondary',
                  )}
                >
                  {count}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* Filters & sorting */}
      <div className="flex flex-col gap-2.5 lg:flex-row lg:flex-wrap lg:items-center">
        <div className="w-full sm:max-w-[230px]">
          <Input
            aria-label="Search my tasks"
            placeholder="Search #number, title, project..."
            value={searchInput}
            onChange={(event) => setSearchInput(event.target.value)}
            leftAdornment={<Search className="h-4 w-4" aria-hidden="true" />}
          />
        </div>

        {activeWorkspace && (data?.workspaces.length ?? 0) > 1 && (
          <select
            aria-label="Filter by workspace scope"
            value={workspaceScope}
            onChange={(event) => {
              setWorkspaceScope(event.target.value as 'all' | 'active');
              setProjectId('all');
              setPage(1);
            }}
            className="h-10 rounded-[10px] border border-line bg-surface px-3 text-[13px] font-medium text-ink focus:border-primary focus:outline-none"
          >
            <option value="all">All workspaces</option>
            <option value="active">{activeWorkspace.name}</option>
          </select>
        )}

        <select
          aria-label="Filter by project"
          value={projectId}
          onChange={(event) => {
            setProjectId(event.target.value);
            setPage(1);
          }}
          className="h-10 rounded-[10px] border border-line bg-surface px-3 text-[13px] font-medium text-ink focus:border-primary focus:outline-none"
        >
          <option value="all">All projects</option>
          {(data?.projects ?? []).map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>

        <select
          aria-label="Filter by status"
          value={statusFilter}
          onChange={(event) => {
            setStatusFilter(event.target.value);
            setPage(1);
          }}
          className="h-10 rounded-[10px] border border-line bg-surface px-3 text-[13px] font-medium text-ink focus:border-primary focus:outline-none"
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
          aria-label="Filter by priority"
          value={priorityFilter}
          onChange={(event) => {
            setPriorityFilter(event.target.value as 'all' | TaskPriority);
            setPage(1);
          }}
          className="h-10 rounded-[10px] border border-line bg-surface px-3 text-[13px] font-medium text-ink focus:border-primary focus:outline-none"
        >
          <option value="all">All priorities</option>
          {TASK_PRIORITY_ORDER.map((level) => (
            <option key={level} value={level}>
              {TASK_PRIORITY_META[level].label}
            </option>
          ))}
        </select>

        {(data?.availableLabels.length ?? 0) > 0 && (
          <select
            aria-label="Filter by label"
            value={labelFilter}
            onChange={(event) => {
              setLabelFilter(event.target.value);
              setPage(1);
            }}
            className="h-10 rounded-[10px] border border-line bg-surface px-3 text-[13px] font-medium text-ink focus:border-primary focus:outline-none"
          >
            <option value="all">All labels</option>
            {data?.availableLabels.map((lbl) => (
              <option key={lbl} value={lbl}>
                {lbl}
              </option>
            ))}
          </select>
        )}

        <div className="flex items-center gap-1.5">
          <input
            type="date"
            aria-label="Due date from"
            value={dueFrom}
            onChange={(event) => {
              setDueFrom(event.target.value);
              setPage(1);
            }}
            className="h-10 rounded-[10px] border border-line bg-surface px-2.5 text-[13px] text-ink focus:border-primary focus:outline-none"
          />
          <span className="text-[12px] text-ink-secondary">–</span>
          <input
            type="date"
            aria-label="Due date to"
            value={dueTo}
            onChange={(event) => {
              setDueTo(event.target.value);
              setPage(1);
            }}
            className="h-10 rounded-[10px] border border-line bg-surface px-2.5 text-[13px] text-ink focus:border-primary focus:outline-none"
          />
        </div>

        <div className="flex items-center gap-1.5">
          <select
            aria-label="Sort my tasks"
            value={sortBy}
            onChange={(event) => {
              setSortBy(event.target.value as SavedViewConfig['sortBy']);
              setPage(1);
            }}
            className="h-10 rounded-[10px] border border-line bg-surface px-3 text-[13px] font-medium text-ink focus:border-primary focus:outline-none"
          >
            <option value="due_date">Sort: Due date</option>
            <option value="priority">Sort: Priority</option>
            <option value="updated_at">Sort: Last updated</option>
            <option value="created_at">Sort: Created date</option>
            <option value="title">Sort: Title</option>
          </select>
          <button
            type="button"
            aria-label={`Sort direction: ${sortDir === 'asc' ? 'ascending' : 'descending'}`}
            onClick={() => setSortDir((prev) => (prev === 'asc' ? 'desc' : 'asc'))}
            className="inline-flex h-10 w-10 items-center justify-center rounded-[10px] border border-line bg-surface text-ink-secondary hover:bg-hover hover:text-ink cursor-pointer"
          >
            {sortDir === 'asc' ? (
              <ArrowUp className="h-4 w-4" aria-hidden="true" />
            ) : (
              <ArrowDown className="h-4 w-4" aria-hidden="true" />
            )}
          </button>
        </div>

        {hasFilters && (
          <Button variant="ghost" size="sm" onClick={clearAllFilters}>
            Clear filters
          </Button>
        )}
      </div>

      {/* Content */}
      {loading && !data ? (
        <LoadingSkeleton rows={6} />
      ) : error ? (
        <ErrorState
          title="Could not load your tasks"
          description={error}
          onRetry={() => void loadTasks(false)}
        />
      ) : !data || data.tasks.length === 0 ? (
        <EmptyState
          compact
          icon={<CheckSquare className="h-5 w-5" aria-hidden="true" />}
          title={hasFilters ? 'No matching tasks' : 'No tasks in this view'}
          description={
            hasFilters
              ? 'Try adjusting your search or filter settings.'
              : 'Tasks assigned to you or created by you across accessible projects appear here.'
          }
          action={
            hasFilters ? (
              <Button variant="outline" onClick={clearAllFilters}>
                Clear filters
              </Button>
            ) : (
              <Link to="/projects" className={buttonStyles({ variant: 'secondary' })}>
                Browse projects
              </Link>
            )
          }
        />
      ) : (
        <Card className="overflow-hidden">
          <div className="divide-y divide-line">
            {data.tasks.map((task) => {
              const colorMeta = PROJECT_COLOR_META[task.projectColor] ?? PROJECT_COLOR_META.indigo;
              const dueStatus = getTaskDueStatus({
                dueDate: task.dueDate,
                isDoneColumn: task.isDoneColumn,
              });
              const isBusy = updatingTaskId === task.id;

              return (
                <div
                  key={task.id}
                  className="flex flex-col gap-3 px-4 py-3.5 transition-colors hover:bg-canvas/50 lg:flex-row lg:items-center lg:justify-between"
                >
                  <div className="min-w-0 flex-1 space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-[12px] font-medium text-ink-secondary tabular-nums">
                        #{task.taskNumber}
                      </span>

                      <Link
                        to={`/projects/${task.projectId}/board`}
                        className="inline-flex items-center gap-1.5 rounded-[6px] border border-line bg-canvas px-2 py-0.5 text-[11px] font-medium text-ink-secondary hover:border-line-strong hover:text-ink"
                      >
                        <span className={cn('h-1.5 w-1.5 rounded-full', colorMeta.dotClass)} />
                        <span>{task.projectName}</span>
                      </Link>

                      {task.isBlocked && (
                        <Badge variant="danger">
                          <AlertTriangle className="h-3 w-3" aria-hidden="true" />
                          <span>Blocked</span>
                        </Badge>
                      )}

                      {task.labels.slice(0, 3).map((lbl) => {
                        const lMeta = LABEL_COLOR_META[lbl.color] ?? LABEL_COLOR_META.indigo;
                        return (
                          <span
                            key={lbl.id}
                            className={cn(
                              'inline-flex items-center gap-1 rounded-[5px] border px-1.5 py-0.5 text-[10px] font-medium',
                              lMeta.chipClass,
                            )}
                          >
                            <span className={cn('h-1.5 w-1.5 rounded-full', lMeta.dotClass)} />
                            <span>{lbl.name}</span>
                          </span>
                        );
                      })}
                    </div>

                    <button
                      type="button"
                      onClick={() => setDrawerTask({ id: task.id, projectId: task.projectId })}
                      className="block w-full text-left text-[14px] font-semibold text-ink hover:text-primary transition-colors cursor-pointer"
                    >
                      {task.title}
                    </button>

                    <div className="flex flex-wrap items-center gap-3 text-[12px] text-ink-secondary tabular-nums">
                      {task.dueDate ? (
                        <span
                          className={cn(
                            'inline-flex items-center gap-1 font-medium',
                            dueStatus === 'overdue' && 'text-danger-fg',
                            dueStatus === 'due_today' && 'text-warning-fg',
                            dueStatus === 'completed' && 'text-success-fg',
                          )}
                        >
                          <Calendar className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>
                            {formatCalendarDate(task.dueDate)}
                            {dueStatus === 'overdue'
                              ? ' · Overdue'
                              : dueStatus === 'due_today'
                                ? ' · Today'
                                : ''}
                          </span>
                        </span>
                      ) : (
                        <span className="text-ink-secondary/75">No due date</span>
                      )}

                      {task.subtaskStats.total > 0 && (
                        <span className="inline-flex items-center gap-1">
                          <CheckSquare className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>
                            {task.subtaskStats.completed}/{task.subtaskStats.total} subtasks
                          </span>
                        </span>
                      )}

                      {task.attachmentCount > 0 && (
                        <span className="inline-flex items-center gap-1">
                          <Paperclip className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>{task.attachmentCount}</span>
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                    {task.assignees.length > 0 && (
                      <AvatarGroup max={3}>
                        {task.assignees.map((assignee) => (
                          <Avatar
                            key={assignee.id}
                            alt={assignee.name}
                            initials={getInitials(assignee.name)}
                            src={assignee.avatarUrl ?? undefined}
                            size="sm"
                            className="h-6 w-6 text-[10px]"
                          />
                        ))}
                      </AvatarGroup>
                    )}

                    <div className="inline-flex items-center gap-1.5 rounded-[8px] border border-line bg-canvas px-2 py-1">
                      <PriorityIcon
                        priority={task.priority}
                        className={TASK_PRIORITY_META[task.priority].textClass}
                      />
                      <select
                        aria-label={`Priority for ${task.title}`}
                        value={task.priority}
                        disabled={!task.canModify || isBusy}
                        onChange={(event) =>
                          void handleQuickPriorityChange(task, event.target.value as TaskPriority)
                        }
                        className="bg-transparent text-[12px] font-medium text-ink focus:outline-none disabled:opacity-65"
                      >
                        {TASK_PRIORITY_ORDER.map((level) => (
                          <option key={level} value={level}>
                            {TASK_PRIORITY_META[level].label}
                          </option>
                        ))}
                      </select>
                    </div>

                    <select
                      aria-label={`Status for ${task.title}`}
                      value={task.columnId}
                      disabled={!task.canModify || isBusy}
                      onChange={(event) => void handleQuickStatusChange(task, event.target.value)}
                      className="h-8 rounded-[8px] border border-line bg-canvas px-2.5 text-[12px] font-medium text-ink focus:border-primary focus:outline-none disabled:opacity-65"
                    >
                      {task.projectColumns.map((col) => (
                        <option key={col.id} value={col.id}>
                          {col.name}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              );
            })}
          </div>

          {data.pagination.totalPages > 1 && (
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line bg-canvas/50 px-4 py-3 text-[13px] text-ink-secondary">
              <span className="tabular-nums">
                Page {data.pagination.page} of {data.pagination.totalPages} ({data.pagination.total}{' '}
                tasks)
              </span>
              <div className="flex items-center gap-1.5">
                <Button
                  variant="outline"
                  size="sm"
                  disabled={data.pagination.page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                >
                  <ChevronLeft className="h-4 w-4" aria-hidden="true" />
                  <span>Previous</span>
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={data.pagination.page >= data.pagination.totalPages}
                  onClick={() => setPage((p) => Math.min(data.pagination.totalPages, p + 1))}
                >
                  <span>Next</span>
                  <ChevronRight className="h-4 w-4" aria-hidden="true" />
                </Button>
              </div>
            </div>
          )}
        </Card>
      )}

      {/* Save View Dialog */}
      <Dialog
        open={saveViewOpen}
        onClose={() => {
          if (!savingView) setSaveViewOpen(false);
        }}
        title="Save current view"
        description="Save your active tab, filters, and sort order for quick access later."
        size="sm"
        footer={
          <>
            <Button
              variant="outline"
              disabled={savingView}
              onClick={() => setSaveViewOpen(false)}
            >
              Cancel
            </Button>
            <Button type="submit" form="save-view-form" loading={savingView}>
              Save view
            </Button>
          </>
        }
      >
        <form id="save-view-form" onSubmit={handleSaveNewView} className="space-y-3">
          {saveViewError && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-[8px] border border-danger/30 bg-danger-soft px-3 py-2 text-[12px] text-danger-fg"
            >
              <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>{saveViewError}</span>
            </div>
          )}
          <FormField id="saved-view-name" label="View name" required>
            <Input
              id="saved-view-name"
              placeholder="e.g., Urgent deadlines this week"
              maxLength={60}
              value={saveViewName}
              onChange={(event) => {
                setSaveViewName(event.target.value);
                if (saveViewError) setSaveViewError(null);
              }}
            />
          </FormField>
        </form>
      </Dialog>

      {/* Shared Task Detail Drawer */}
      <GlobalTaskDrawer
        open={Boolean(drawerTask)}
        taskId={drawerTask?.id ?? null}
        projectId={drawerTask?.projectId ?? null}
        onClose={() => setDrawerTask(null)}
        onSelectTask={(nextId, pid) => setDrawerTask({ id: nextId, projectId: pid })}
        onChanged={() => void loadTasks(true)}
      />
    </div>
  );
}
