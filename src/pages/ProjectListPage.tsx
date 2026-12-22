import { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  Calendar,
  CheckSquare,
  ChevronLeft,
  ChevronRight,
  Paperclip,
  Plus,
  Search,
} from 'lucide-react';
import { Link, useParams } from 'react-router-dom';
import { BoardTaskDialog } from '../components/projects/BoardTaskDialog';
import { PriorityIcon } from '../components/projects/PriorityIndicator';
import { ProjectViewTabs } from '../components/projects/ProjectViewTabs';
import { TaskDetailDrawer } from '../components/projects/TaskDetailDrawer';
import { LabelManagerDialog } from '../components/projects/LabelManagerDialog';
import {
  Avatar,
  AvatarGroup,
  Badge,
  Button,
  buttonStyles,
  Card,
  EmptyState,
  ErrorState,
  Input,
  LoadingSkeleton,
  PageHeader,
  Select,
} from '../components/ui';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../hooks/useToast';
import { ApiError, apiFetch } from '../lib/api';
import type {
  BoardTask,
  ProjectBoardData,
  ProjectLabel,
  ProjectListTask,
  ProjectTaskListResponse,
  TaskPriority,
} from '../types';
import { toDateKey } from '../utils/calendar';
import { cn } from '../utils/cn';
import { getInitials, PROJECT_COLOR_META, PROJECT_STATUS_META } from '../utils/projects';
import {
  formatCalendarDate,
  formatTimestamp,
  getTaskDueStatus,
  LABEL_COLOR_META,
  TASK_PRIORITY_META,
  TASK_PRIORITY_ORDER,
} from '../utils/tasks';

type ListSortColumn = 'position' | 'task_number' | 'title' | 'status' | 'priority' | 'due_date' | 'updated_at';
type DueStateFilter = 'all' | 'overdue' | 'upcoming' | 'no_due_date';

export function ProjectListPage() {
  const { projectId } = useParams<{ projectId: string }>();
  const { user, loading: authLoading } = useAuth();
  const { showToast } = useToast();

  const [data, setData] = useState<ProjectTaskListResponse | null>(null);
  const [boardTasks, setBoardTasks] = useState<BoardTask[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [searchInput, setSearchInput] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [columnId, setColumnId] = useState('all');
  const [priority, setPriority] = useState<'all' | TaskPriority>('all');
  const [assigneeId, setAssigneeId] = useState('all');
  const [labelId, setLabelId] = useState('all');
  const [dueState, setDueState] = useState<DueStateFilter>('all');
  const [sortBy, setSortBy] = useState<ListSortColumn>('position');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc');
  const [page, setPage] = useState(1);

  const [createTaskOpen, setCreateTaskOpen] = useState(false);
  const [labelManagerOpen, setLabelManagerOpen] = useState(false);
  const [selectedTaskId, setSelectedTaskId] = useState<string | null>(null);
  const [updatingTaskId, setUpdatingTaskId] = useState<string | null>(null);

  useEffect(() => {
    const t = window.setTimeout(() => {
      setDebouncedSearch(searchInput.trim());
      setPage(1);
    }, 200);
    return () => window.clearTimeout(t);
  }, [searchInput]);

  const loadList = useCallback(
    async (silent = false) => {
      if (!projectId || !user) return;
      if (!silent) {
        setLoading(true);
        setError(null);
      }
      try {
        const params = new URLSearchParams({
          sortBy,
          sortDir,
          dueState,
          page: String(page),
          pageSize: '25',
          today: toDateKey(),
        });
        if (debouncedSearch) params.set('search', debouncedSearch);
        if (columnId !== 'all') params.set('columnId', columnId);
        if (priority !== 'all') params.set('priority', priority);
        if (assigneeId !== 'all') params.set('assigneeId', assigneeId);
        if (labelId !== 'all') params.set('labelId', labelId);

        const res = await apiFetch<ProjectTaskListResponse>(
          `/api/projects/${projectId}/tasks/list?${params.toString()}`,
        );
        setData(res);
      } catch (err) {
        if (!silent) {
          setError(err instanceof ApiError ? err.message : 'Could not load project task list.');
        }
      } finally {
        if (!silent) {
          setLoading(false);
        }
      }
    },
    [
      projectId,
      user,
      sortBy,
      sortDir,
      dueState,
      page,
      debouncedSearch,
      columnId,
      priority,
      assigneeId,
      labelId,
    ],
  );

  // Also load full board tasks lazily when drawer opens for dependency picker
  const ensureBoardTasks = useCallback(async () => {
    if (!projectId || !user) return;
    try {
      const board = await apiFetch<ProjectBoardData>(`/api/projects/${projectId}/board`);
      setBoardTasks(board.tasks);
    } catch {
      // non-fatal
    }
  }, [projectId, user]);

  useEffect(() => {
    if (!authLoading && user) {
      void loadList(false);
    }
  }, [authLoading, user, loadList]);

  useEffect(() => {
    if (selectedTaskId && boardTasks.length === 0) {
      void ensureBoardTasks();
    }
  }, [selectedTaskId, boardTasks.length, ensureBoardTasks]);

  const handleToggleSort = (col: ListSortColumn) => {
    if (sortBy === col) {
      setSortDir((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortBy(col);
      setSortDir('asc');
    }
    setPage(1);
  };

  const handleQuickStatus = async (task: ProjectListTask, nextColumnId: string) => {
    if (!data?.permissions.canModifyTasks || nextColumnId === task.columnId) return;
    setUpdatingTaskId(task.id);
    try {
      await apiFetch(`/api/tasks/${task.id}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ columnId: nextColumnId }),
      });
      await loadList(true);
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

  const handleQuickPriority = async (task: ProjectListTask, nextPriority: TaskPriority) => {
    if (!data?.permissions.canModifyTasks || nextPriority === task.priority) return;
    setUpdatingTaskId(task.id);
    try {
      await apiFetch(`/api/tasks/${task.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ priority: nextPriority }),
      });
      await loadList(true);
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

  const clearFilters = () => {
    setSearchInput('');
    setDebouncedSearch('');
    setColumnId('all');
    setPriority('all');
    setAssigneeId('all');
    setLabelId('all');
    setDueState('all');
    setPage(1);
  };

  const hasFilters =
    debouncedSearch.length > 0 ||
    columnId !== 'all' ||
    priority !== 'all' ||
    assigneeId !== 'all' ||
    labelId !== 'all' ||
    dueState !== 'all';

  if (authLoading || (loading && !data)) {
    return (
      <div className="space-y-6">
        <LoadingSkeleton rows={6} />
      </div>
    );
  }

  if (!user) {
    return (
      <ErrorState title="Sign in required" description="Sign in to view this project task list." />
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
          title="Task list unavailable"
          description={error ?? 'Could not load tasks for this project.'}
          onRetry={() => void loadList(false)}
        />
      </div>
    );
  }

  const colorMeta = PROJECT_COLOR_META[data.project.color] ?? PROJECT_COLOR_META.indigo;
  const statusMeta = PROJECT_STATUS_META[data.project.status];

  const renderSortHeader = (label: string, col: ListSortColumn) => {
    const active = sortBy === col;
    return (
      <button
        type="button"
        onClick={() => handleToggleSort(col)}
        className="inline-flex items-center gap-1 text-left text-[12px] font-semibold uppercase tracking-[0.03em] text-ink-secondary hover:text-ink cursor-pointer"
      >
        <span>{label}</span>
        {active &&
          (sortDir === 'asc' ? (
            <ArrowUp className="h-3 w-3 text-primary" aria-hidden="true" />
          ) : (
            <ArrowDown className="h-3 w-3 text-primary" aria-hidden="true" />
          ))}
      </button>
    );
  };

  return (
    <div className="space-y-5">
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
        description={data.project.description || 'Structured task list synchronized with the Kanban board.'}
        actions={
          <>
            <Badge variant={statusMeta.variant}>
              <span className={cn('h-1.5 w-1.5 rounded-full', colorMeta.dotClass)} />
              {statusMeta.label}
            </Badge>
            {data.permissions.canModifyTasks && data.columns.length > 0 && (
              <Button variant="primary" onClick={() => setCreateTaskOpen(true)}>
                <Plus className="h-4 w-4" aria-hidden="true" />
                <span>Add task</span>
              </Button>
            )}
          </>
        }
      />

      <ProjectViewTabs projectId={data.project.id} activeTab="list" />

      {/* Filters toolbar */}
      <div className="flex flex-col gap-2.5 sm:flex-row sm:flex-wrap sm:items-center">
        <div className="w-full sm:max-w-[240px]">
          <Input
            aria-label="Search tasks in project list"
            placeholder="Search #number or title..."
            value={searchInput}
            onChange={(event) => setSearchInput(event.target.value)}
            leftAdornment={<Search className="h-4 w-4" aria-hidden="true" />}
          />
        </div>

        <Select
          aria-label="Filter by status column"
          wrapperClassName="w-full sm:w-auto"
          value={columnId}
          onChange={(event) => {
            setColumnId(event.target.value);
            setPage(1);
          }}
        >
          <option value="all">All statuses</option>
          {data.columns.map((col) => (
            <option key={col.id} value={col.id}>
              {col.name}
            </option>
          ))}
        </Select>

        <Select
          aria-label="Filter by priority"
          wrapperClassName="w-full sm:w-auto"
          value={priority}
          onChange={(event) => {
            setPriority(event.target.value as 'all' | TaskPriority);
            setPage(1);
          }}
        >
          <option value="all">All priorities</option>
          {TASK_PRIORITY_ORDER.map((level) => (
            <option key={level} value={level}>
              {TASK_PRIORITY_META[level].label}
            </option>
          ))}
        </Select>

        <Select
          aria-label="Filter by assignee"
          wrapperClassName="w-full sm:w-auto"
          value={assigneeId}
          onChange={(event) => {
            setAssigneeId(event.target.value);
            setPage(1);
          }}
        >
          <option value="all">All assignees</option>
          {data.members.map((m) => (
            <option key={m.userId} value={m.userId}>
              {m.name}
            </option>
          ))}
        </Select>

        <Select
          aria-label="Filter by label"
          wrapperClassName="w-full sm:w-auto"
          value={labelId}
          onChange={(event) => {
            setLabelId(event.target.value);
            setPage(1);
          }}
        >
          <option value="all">All labels</option>
          {data.labels.map((l) => (
            <option key={l.id} value={l.id}>
              {l.name}
            </option>
          ))}
        </Select>

        <Select
          aria-label="Filter by due state"
          wrapperClassName="w-full sm:w-auto"
          value={dueState}
          onChange={(event) => {
            setDueState(event.target.value as DueStateFilter);
            setPage(1);
          }}
        >
          <option value="all">All due dates</option>
          <option value="overdue">Overdue</option>
          <option value="upcoming">Due within 7 days</option>
          <option value="no_due_date">No due date</option>
        </Select>

        {hasFilters && (
          <Button variant="ghost" size="sm" onClick={clearFilters}>
            Clear filters
          </Button>
        )}
      </div>

      {data.tasks.length === 0 ? (
        <EmptyState
          compact
          icon={<CheckSquare className="h-5 w-5" aria-hidden="true" />}
          title={hasFilters ? 'No tasks match your filters' : 'No tasks in this project yet'}
          description={
            hasFilters
              ? 'Try clearing filters or changing your search term.'
              : 'Create your first task to start organizing work in list and board views.'
          }
          action={
            hasFilters ? (
              <Button variant="outline" onClick={clearFilters}>
                Clear filters
              </Button>
            ) : data.permissions.canModifyTasks && data.columns.length > 0 ? (
              <Button variant="primary" onClick={() => setCreateTaskOpen(true)}>
                <Plus className="h-4 w-4" aria-hidden="true" />
                <span>Add task</span>
              </Button>
            ) : null
          }
        />
      ) : (
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] border-collapse text-left">
              <thead>
                <tr className="border-b border-line bg-canvas/60">
                  <th className="px-4 py-3">{renderSortHeader('Task', 'title')}</th>
                  <th className="px-4 py-3">{renderSortHeader('Status', 'status')}</th>
                  <th className="px-4 py-3">{renderSortHeader('Priority', 'priority')}</th>
                  <th className="px-4 py-3 text-[12px] font-semibold uppercase tracking-[0.03em] text-ink-secondary">
                    Assignees
                  </th>
                  <th className="px-4 py-3">{renderSortHeader('Due date', 'due_date')}</th>
                  <th className="px-4 py-3">{renderSortHeader('Updated', 'updated_at')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {data.tasks.map((task) => {
                  const dueStatus = getTaskDueStatus({
                    dueDate: task.dueDate,
                    isDoneColumn: task.isDoneColumn,
                  });
                  const busy = updatingTaskId === task.id;

                  return (
                    <tr key={task.id} className="hover:bg-canvas/50 transition-colors">
                      <td className="px-4 py-3 max-w-[340px]">
                        <button
                          type="button"
                          onClick={() => setSelectedTaskId(task.id)}
                          className="group block w-full text-left cursor-pointer"
                        >
                          <div className="flex items-center gap-2">
                            <span className="font-mono text-[12px] font-medium text-ink-secondary tabular-nums">
                              #{task.taskNumber}
                            </span>
                            <span className="truncate text-[14px] font-medium text-ink group-hover:text-primary">
                              {task.title}
                            </span>
                            {task.isBlocked && (
                              <Badge variant="danger">
                                <AlertTriangle className="h-3 w-3" aria-hidden="true" />
                                <span>Blocked</span>
                              </Badge>
                            )}
                          </div>
                          {(task.labels.length > 0 ||
                            task.subtaskStats.total > 0 ||
                            task.attachmentCount > 0) && (
                            <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-[11px] text-ink-secondary tabular-nums">
                              {task.labels.slice(0, 3).map((lbl) => {
                                const lm = LABEL_COLOR_META[lbl.color] ?? LABEL_COLOR_META.indigo;
                                return (
                                  <span
                                    key={lbl.id}
                                    className={cn(
                                      'inline-flex items-center gap-1 rounded-[5px] border px-1.5 py-0.5 text-[10px] font-medium',
                                      lm.chipClass,
                                    )}
                                  >
                                    <span className={cn('h-1.5 w-1.5 rounded-full', lm.dotClass)} />
                                    <span>{lbl.name}</span>
                                  </span>
                                );
                              })}
                              {task.subtaskStats.total > 0 && (
                                <span className="inline-flex items-center gap-1">
                                  <CheckSquare className="h-3 w-3" aria-hidden="true" />
                                  {task.subtaskStats.completed}/{task.subtaskStats.total}
                                </span>
                              )}
                              {task.attachmentCount > 0 && (
                                <span className="inline-flex items-center gap-1">
                                  <Paperclip className="h-3 w-3" aria-hidden="true" />
                                  {task.attachmentCount}
                                </span>
                              )}
                            </div>
                          )}
                        </button>
                      </td>

                      <td className="px-4 py-3">
                        <Select
                          size="sm"
                          aria-label={`Status for #${task.taskNumber} ${task.title}`}
                          value={task.columnId}
                          disabled={!data.permissions.canModifyTasks || busy}
                          onChange={(event) => void handleQuickStatus(task, event.target.value)}
                          wrapperClassName="w-auto"
                        >
                          {data.columns.map((col) => (
                            <option key={col.id} value={col.id}>
                              {col.name}
                            </option>
                          ))}
                        </Select>
                      </td>

                      <td className="px-4 py-3">
                        <div className="inline-flex items-center gap-1.5 rounded-[8px] border border-line bg-canvas px-2 py-1">
                          <PriorityIcon
                            priority={task.priority}
                            className={TASK_PRIORITY_META[task.priority].textClass}
                          />
                          <Select
                            size="sm"
                            aria-label={`Priority for #${task.taskNumber} ${task.title}`}
                            value={task.priority}
                            disabled={!data.permissions.canModifyTasks || busy}
                            onChange={(event) =>
                              void handleQuickPriority(task, event.target.value as TaskPriority)
                            }
                            wrapperClassName="w-auto bg-transparent border-0 pr-0"
                          >
                            {TASK_PRIORITY_ORDER.map((level) => (
                              <option key={level} value={level}>
                                {TASK_PRIORITY_META[level].label}
                              </option>
                            ))}
                          </Select>
                        </div>
                      </td>

                      <td className="px-4 py-3">
                        {task.assignees.length === 0 ? (
                          <span className="text-[12px] text-ink-secondary">Unassigned</span>
                        ) : (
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
                      </td>

                      <td className="px-4 py-3 text-[13px] tabular-nums">
                        {task.dueDate ? (
                          <span
                            className={cn(
                              'inline-flex items-center gap-1 font-medium',
                              dueStatus === 'overdue' && 'text-danger-fg',
                              dueStatus === 'due_today' && 'text-warning-fg',
                              dueStatus === 'completed' && 'text-success-fg',
                              dueStatus !== 'overdue' &&
                                dueStatus !== 'due_today' &&
                                dueStatus !== 'completed' &&
                                'text-ink',
                            )}
                          >
                            <Calendar className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                            <span>{formatCalendarDate(task.dueDate)}</span>
                          </span>
                        ) : (
                          <span className="text-ink-secondary">—</span>
                        )}
                      </td>

                      <td className="px-4 py-3 text-[12px] text-ink-secondary tabular-nums">
                        {formatTimestamp(task.updatedAt)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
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

      {data.columns.length > 0 && (
        <BoardTaskDialog
          open={createTaskOpen}
          onClose={() => setCreateTaskOpen(false)}
          projectId={data.project.id}
          columns={data.columns}
          members={data.members}
          labels={data.labels}
          defaultColumnId={data.columns[0].id}
          onSaved={() => void loadList(true)}
        />
      )}

      <TaskDetailDrawer
        open={Boolean(selectedTaskId)}
        taskId={selectedTaskId}
        onClose={() => setSelectedTaskId(null)}
        columns={data.columns}
        members={data.members}
        projectLabels={data.labels}
        allTasks={boardTasks.length > 0 ? boardTasks : data.tasks}
        onTaskSynced={() => void loadList(true)}
        onTaskDeleted={() => void loadList(true)}
        onSelectTask={(nextId) => setSelectedTaskId(nextId)}
        onOpenLabelManager={() => setLabelManagerOpen(true)}
        onBoardRefresh={() => {
          void loadList(true);
          void ensureBoardTasks();
        }}
      />

      <LabelManagerDialog
        open={labelManagerOpen}
        onClose={() => setLabelManagerOpen(false)}
        projectId={data.project.id}
        labels={data.labels}
        canManage={data.permissions.canModifyTasks}
        onLabelCreated={(created: ProjectLabel) => {
          setData((prev) => (prev ? { ...prev, labels: [...prev.labels, created] } : prev));
          void loadList(true);
        }}
        onLabelUpdated={(updated: ProjectLabel) => {
          setData((prev) =>
            prev
              ? { ...prev, labels: prev.labels.map((l) => (l.id === updated.id ? updated : l)) }
              : prev,
          );
          void loadList(true);
        }}
        onLabelDeleted={(deletedId: string) => {
          setData((prev) =>
            prev ? { ...prev, labels: prev.labels.filter((l) => l.id !== deletedId) } : prev,
          );
          void loadList(true);
        }}
      />
    </div>
  );
}
