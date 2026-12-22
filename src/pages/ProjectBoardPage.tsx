import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  DndContext,
  DragOverlay,
  KeyboardSensor,
  PointerSensor,
  closestCorners,
  useDroppable,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragOverEvent,
  type DragStartEvent,
} from '@dnd-kit/core';
import {
  SortableContext,
  arrayMove,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import {
  AlertTriangle,
  ArrowLeft,
  Calendar,
  CheckSquare,
  ChevronLeft,
  ChevronRight,
  GripVertical,
  Paperclip,
  Pencil,
  Plus,
  Search,
  Tag,
  Trash2,
} from 'lucide-react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { BoardTaskDialog } from '../components/projects/BoardTaskDialog';
import { ColumnFormDialog } from '../components/projects/ColumnFormDialog';
import { LabelManagerDialog } from '../components/projects/LabelManagerDialog';
import { PriorityIndicator } from '../components/projects/PriorityIndicator';
import { ProjectViewTabs } from '../components/projects/ProjectViewTabs';
import { TaskDetailDrawer } from '../components/projects/TaskDetailDrawer';
import {
  Avatar,
  AvatarGroup,
  Badge,
  Button,
  buttonStyles,
  Dialog,
  ErrorState,
  Input,
  LoadingSkeleton,
  PageHeader,
  Select,
} from '../components/ui';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../hooks/useToast';
import { ApiError, apiFetch } from '../lib/api';
import type { BoardColumn, BoardTask, ProjectBoardData, TaskPriority } from '../types';
import { cn } from '../utils/cn';
import { getInitials, PROJECT_COLOR_META, PROJECT_STATUS_META } from '../utils/projects';
import {
  formatCalendarDate,
  getTaskDueStatus,
  LABEL_COLOR_META,
  TASK_PRIORITY_META,
  TASK_PRIORITY_ORDER,
  toCalendarDateKey,
} from '../utils/tasks';

type BoardSort = 'position' | 'priority' | 'due_date' | 'title' | 'newest';
type DueFilter = 'all' | 'overdue' | 'upcoming' | 'no_due_date';

interface TaskCardProps {
  task: BoardTask;
  isDoneColumn: boolean;
  onOpen: (task: BoardTask) => void;
  dragDisabled: boolean;
}

function SortableTaskCard({ task, isDoneColumn, onOpen, dragDisabled }: TaskCardProps) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: task.id,
    data: { type: 'task', task },
    disabled: dragDisabled,
  });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
  };

  const dueStatus = getTaskDueStatus({
    dueDate: task.dueDate,
    isDoneColumn,
  });

  const visibleLabels = task.labels.slice(0, 3);
  const extraLabelCount = task.labels.length - visibleLabels.length;

  const hasFooterMeta =
    Boolean(task.dueDate) ||
    task.subtaskStats.total > 0 ||
    task.attachmentCount > 0 ||
    task.assignees.length > 0;

  return (
    <div
      ref={setNodeRef}
      style={style}
      className={cn(
        'group rounded-[10px] border border-line bg-surface p-3.5 shadow-surface-sm transition-[border-color,box-shadow]',
        isDragging ? 'opacity-40 border-primary shadow-surface-md' : 'hover:border-line-strong',
      )}
    >
      <div className="flex items-start gap-2">
        {!dragDisabled && (
          <button
            type="button"
            aria-label={`Drag task ${task.title}`}
            {...attributes}
            {...listeners}
            className="mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-[5px] text-ink-secondary/60 hover:bg-hover hover:text-ink cursor-grab active:cursor-grabbing focus-visible:outline-2 focus-visible:outline-focus"
          >
            <GripVertical className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        )}

        <button
          type="button"
          onClick={() => onOpen(task)}
          className="min-w-0 flex-1 text-left cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus rounded-[4px]"
        >
          <div className="mb-1.5 flex flex-wrap items-center gap-1.5">
            <span className="font-mono text-[11px] font-medium text-ink-secondary tabular-nums">
              #{task.taskNumber}
            </span>
            <PriorityIndicator priority={task.priority} variant="badge" />
            {task.isBlocked && (
              <span className="inline-flex items-center gap-1 rounded-[6px] border border-danger/30 bg-danger-soft px-1.5 py-0.5 text-[11px] font-medium leading-4 text-danger-fg">
                <AlertTriangle className="h-3 w-3" aria-hidden="true" />
                <span>Blocked</span>
              </span>
            )}
          </div>

          <p className="text-[14px] font-medium leading-5 text-ink break-words">{task.title}</p>

          {visibleLabels.length > 0 && (
            <div className="mt-2 flex flex-wrap items-center gap-1">
              {visibleLabels.map((label) => {
                const lMeta = LABEL_COLOR_META[label.color] ?? LABEL_COLOR_META.indigo;
                return (
                  <span
                    key={label.id}
                    className={cn(
                      'inline-flex items-center gap-1 rounded-[5px] border px-1.5 py-0.5 text-[10px] font-medium leading-3.5 max-w-[120px]',
                      lMeta.chipClass,
                    )}
                  >
                    <span className={cn('h-1.5 w-1.5 shrink-0 rounded-full', lMeta.dotClass)} />
                    <span className="truncate">{label.name}</span>
                  </span>
                );
              })}
              {extraLabelCount > 0 && (
                <span className="text-[10px] font-medium text-ink-secondary tabular-nums">
                  +{extraLabelCount}
                </span>
              )}
            </div>
          )}
        </button>
      </div>

      {hasFooterMeta && (
        <div className="mt-3 flex items-center justify-between gap-2 border-t border-line/70 pt-2.5">
          <div className="flex flex-wrap items-center gap-2.5 text-[11px] text-ink-secondary tabular-nums">
            {task.dueDate && (
              <span
                className={cn(
                  'inline-flex items-center gap-1 font-medium',
                  dueStatus === 'overdue' && 'text-danger-fg',
                  dueStatus === 'due_today' && 'text-warning-fg',
                  dueStatus === 'completed' && 'text-success-fg',
                )}
                title={
                  dueStatus === 'overdue'
                    ? 'Overdue'
                    : dueStatus === 'due_today'
                      ? 'Due today'
                      : undefined
                }
              >
                <Calendar className="h-3 w-3 shrink-0" aria-hidden="true" />
                <span>{formatCalendarDate(task.dueDate)}</span>
              </span>
            )}

            {task.subtaskStats.total > 0 && (
              <span
                className="inline-flex items-center gap-1"
                title={`${task.subtaskStats.completed} of ${task.subtaskStats.total} subtasks completed`}
              >
                <CheckSquare className="h-3 w-3 shrink-0" aria-hidden="true" />
                <span>
                  {task.subtaskStats.completed}/{task.subtaskStats.total}
                </span>
              </span>
            )}

            {task.attachmentCount > 0 && (
              <span
                className="inline-flex items-center gap-1"
                title={`${task.attachmentCount} attachment(s)`}
              >
                <Paperclip className="h-3 w-3 shrink-0" aria-hidden="true" />
                <span>{task.attachmentCount}</span>
              </span>
            )}
          </div>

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
        </div>
      )}
    </div>
  );
}

interface BoardColumnViewProps {
  column: BoardColumn;
  tasks: BoardTask[];
  index: number;
  totalColumns: number;
  canManageColumns: boolean;
  canModifyTasks: boolean;
  dragDisabled: boolean;
  onAddTask: (columnId: string) => void;
  onOpenTask: (task: BoardTask) => void;
  onEditColumn: (column: BoardColumn) => void;
  onDeleteColumn: (column: BoardColumn) => void;
  onMoveColumn: (columnIndex: number, direction: -1 | 1) => void;
}

function BoardColumnContainer({
  column,
  tasks,
  index,
  totalColumns,
  canManageColumns,
  canModifyTasks,
  dragDisabled,
  onAddTask,
  onOpenTask,
  onEditColumn,
  onDeleteColumn,
  onMoveColumn,
}: BoardColumnViewProps) {
  const { setNodeRef, isOver } = useDroppable({
    id: `column:${column.id}`,
    data: { type: 'column', columnId: column.id },
  });

  return (
    <section
      aria-label={`${column.name} column`}
      className={cn(
        'flex w-[82vw] max-w-[320px] shrink-0 snap-start flex-col rounded-[12px] border border-line bg-canvas/80 sm:w-[300px]',
        isOver && 'border-primary/60 bg-primary-soft/20',
      )}
    >
      <div className="flex items-center justify-between gap-2 border-b border-line px-3.5 py-3">
        <div className="flex min-w-0 items-center gap-2">
          <h2 className="truncate font-display text-[14px] font-semibold text-ink">
            {column.name}
          </h2>
          <span className="inline-flex h-5 min-w-[20px] items-center justify-center rounded-[6px] bg-subtle px-1.5 text-[11px] font-medium text-ink-secondary tabular-nums">
            {tasks.length}
          </span>
          {column.isDoneColumn && <Badge variant="success">Done</Badge>}
        </div>

        <div className="flex shrink-0 items-center gap-0.5">
          {canManageColumns && (
            <>
              <button
                type="button"
                aria-label={`Move ${column.name} left`}
                disabled={index === 0}
                onClick={() => onMoveColumn(index, -1)}
                className="inline-flex h-7 w-7 items-center justify-center rounded-[6px] text-ink-secondary hover:bg-hover hover:text-ink disabled:opacity-30 cursor-pointer"
              >
                <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
              <button
                type="button"
                aria-label={`Move ${column.name} right`}
                disabled={index === totalColumns - 1}
                onClick={() => onMoveColumn(index, 1)}
                className="inline-flex h-7 w-7 items-center justify-center rounded-[6px] text-ink-secondary hover:bg-hover hover:text-ink disabled:opacity-30 cursor-pointer"
              >
                <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
              <button
                type="button"
                aria-label={`Edit ${column.name}`}
                onClick={() => onEditColumn(column)}
                className="inline-flex h-7 w-7 items-center justify-center rounded-[6px] text-ink-secondary hover:bg-hover hover:text-ink cursor-pointer"
              >
                <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
              <button
                type="button"
                aria-label={`Delete ${column.name}`}
                onClick={() => onDeleteColumn(column)}
                className="inline-flex h-7 w-7 items-center justify-center rounded-[6px] text-ink-secondary hover:bg-danger-soft hover:text-danger-fg cursor-pointer"
              >
                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </>
          )}
        </div>
      </div>

      <div
        ref={setNodeRef}
        className="flex min-h-[140px] flex-1 flex-col gap-2.5 overflow-y-auto p-3"
      >
        <SortableContext items={tasks.map((t) => t.id)} strategy={verticalListSortingStrategy}>
          {tasks.length === 0 ? (
            <div className="flex flex-1 items-center justify-center rounded-[9px] border border-dashed border-line/80 px-3 py-6 text-center text-[12px] text-ink-secondary">
              {canModifyTasks ? 'Drop a task here or add one below.' : 'No tasks in this column.'}
            </div>
          ) : (
            tasks.map((task) => (
              <SortableTaskCard
                key={task.id}
                task={task}
                isDoneColumn={column.isDoneColumn}
                onOpen={onOpenTask}
                dragDisabled={dragDisabled}
              />
            ))
          )}
        </SortableContext>
      </div>

      {canModifyTasks && (
        <div className="border-t border-line/70 p-2.5">
          <button
            type="button"
            onClick={() => onAddTask(column.id)}
            className="flex w-full items-center gap-1.5 rounded-[8px] px-2.5 py-2 text-[13px] font-medium text-ink-secondary hover:bg-hover hover:text-ink transition-colors cursor-pointer"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>Add task</span>
          </button>
        </div>
      )}
    </section>
  );
}

export function ProjectBoardPage() {
  const { projectId } = useParams<{ projectId: string }>();
  const [searchParams, setSearchParams] = useSearchParams();
  const { user, loading: authLoading } = useAuth();
  const { showToast } = useToast();

  const [board, setBoard] = useState<ProjectBoardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [searchQuery, setSearchQuery] = useState('');
  const [columnFilter, setColumnFilter] = useState<string>('all');
  const [priorityFilter, setPriorityFilter] = useState<'all' | TaskPriority>('all');
  const [labelFilter, setLabelFilter] = useState<string>('all');
  const [dueFilter, setDueFilter] = useState<DueFilter>('all');
  const [assigneeFilter, setAssigneeFilter] = useState<string>('all');
  const [sortBy, setSortBy] = useState<BoardSort>('position');

  const [activeDragTask, setActiveDragTask] = useState<BoardTask | null>(null);
  const dragSnapshotRef = useRef<BoardTask[] | null>(null);

  const [taskDialogOpen, setTaskDialogOpen] = useState(false);
  const [taskDefaultColumnId, setTaskDefaultColumnId] = useState<string | undefined>(undefined);

  const [labelManagerOpen, setLabelManagerOpen] = useState(false);

  const [columnDialogOpen, setColumnDialogOpen] = useState(false);
  const [editingColumn, setEditingColumn] = useState<BoardColumn | null>(null);
  const [deleteColumnTarget, setDeleteColumnTarget] = useState<BoardColumn | null>(null);
  const [deletingColumn, setDeletingColumn] = useState(false);

  const activeTaskId = searchParams.get('task');

  const openTaskDrawer = useCallback(
    (taskId: string) => {
      const next = new URLSearchParams(searchParams);
      next.set('task', taskId);
      setSearchParams(next);
    },
    [searchParams, setSearchParams],
  );

  const closeTaskDrawer = useCallback(() => {
    if (!searchParams.has('task')) return;
    const next = new URLSearchParams(searchParams);
    next.delete('task');
    setSearchParams(next);
  }, [searchParams, setSearchParams]);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  const loadBoard = useCallback(
    async (silent = false) => {
      if (!projectId || !user) return;
      if (!silent) {
        setLoading(true);
        setError(null);
      }
      try {
        const data = await apiFetch<ProjectBoardData>(`/api/projects/${projectId}/board`);
        setBoard(data);
      } catch (err) {
        if (!silent) {
          setError(
            err instanceof ApiError ? err.message : 'Could not load this Kanban board right now.',
          );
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
      void loadBoard(false);
    }
  }, [authLoading, user, loadBoard]);

  useEffect(() => {
    if (!user) return;
    const onFocus = () => void loadBoard(true);
    window.addEventListener('focus', onFocus);
    return () => window.removeEventListener('focus', onFocus);
  }, [user, loadBoard]);

  const isFilteredOrSorted =
    searchQuery.trim().length > 0 ||
    columnFilter !== 'all' ||
    priorityFilter !== 'all' ||
    labelFilter !== 'all' ||
    dueFilter !== 'all' ||
    assigneeFilter !== 'all' ||
    sortBy !== 'position';

  const dragDisabled = !board?.permissions.canModifyTasks || isFilteredOrSorted;

  const visibleColumns = useMemo(() => {
    if (!board) return [];
    if (columnFilter === 'all') return board.columns;
    return board.columns.filter((col) => col.id === columnFilter);
  }, [board, columnFilter]);

  const tasksByColumn = useMemo(() => {
    const map = new Map<string, BoardTask[]>();
    if (!board) return map;

    const doneColIds = new Set(board.columns.filter((c) => c.isDoneColumn).map((c) => c.id));
    const needle = searchQuery.trim().toLowerCase();

    for (const col of board.columns) {
      map.set(col.id, []);
    }

    for (const task of board.tasks) {
      // Multi-assignee filter match
      if (assigneeFilter === 'unassigned' && task.assignees.length > 0) continue;
      if (
        assigneeFilter !== 'all' &&
        assigneeFilter !== 'unassigned' &&
        !task.assignees.some((a) => a.id === assigneeFilter)
      ) {
        continue;
      }

      if (priorityFilter !== 'all' && task.priority !== priorityFilter) {
        continue;
      }

      if (labelFilter !== 'all' && !task.labels.some((l) => l.id === labelFilter)) {
        continue;
      }

      if (dueFilter !== 'all') {
        const status = getTaskDueStatus({
          dueDate: task.dueDate,
          isDoneColumn: doneColIds.has(task.columnId),
        });
        if (dueFilter === 'overdue' && status !== 'overdue') continue;
        if (dueFilter === 'upcoming' && status !== 'due_today' && status !== 'upcoming') continue;
        if (dueFilter === 'no_due_date' && status !== 'none') continue;
      }

      if (needle) {
        const labelHay = task.labels.map((l) => l.name).join(' ');
        const hay = `#${task.taskNumber} ${task.title} ${task.description ?? ''} ${labelHay}`.toLowerCase();
        if (!hay.includes(needle)) continue;
      }

      const list = map.get(task.columnId);
      if (list) list.push(task);
    }

    for (const [colId, list] of map.entries()) {
      if (sortBy === 'priority') {
        list.sort((a, b) => {
          const diff = TASK_PRIORITY_META[b.priority].weight - TASK_PRIORITY_META[a.priority].weight;
          return diff !== 0 ? diff : a.position - b.position;
        });
      } else if (sortBy === 'due_date') {
        list.sort((a, b) => {
          const aKey = toCalendarDateKey(a.dueDate);
          const bKey = toCalendarDateKey(b.dueDate);
          if (!aKey && !bKey) return a.position - b.position;
          if (!aKey) return 1;
          if (!bKey) return -1;
          return aKey.localeCompare(bKey) || a.position - b.position;
        });
      } else if (sortBy === 'title') {
        list.sort((a, b) => a.title.localeCompare(b.title));
      } else if (sortBy === 'newest') {
        list.sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
      } else {
        list.sort((a, b) => a.position - b.position);
      }
      map.set(colId, list);
    }

    return map;
  }, [board, searchQuery, assigneeFilter, priorityFilter, labelFilter, dueFilter, sortBy]);

  const findColumnIdForDroppable = useCallback(
    (overId: string, tasks: BoardTask[]): string | null => {
      if (overId.startsWith('column:')) return overId.slice('column:'.length);
      const targetTask = tasks.find((t) => t.id === overId);
      return targetTask?.columnId ?? null;
    },
    [],
  );

  const handleDragStart = (event: DragStartEvent) => {
    if (!board || dragDisabled) return;
    const found = board.tasks.find((t) => t.id === String(event.active.id)) ?? null;
    dragSnapshotRef.current = board.tasks.map((t) => ({ ...t }));
    setActiveDragTask(found);
  };

  const handleDragOver = (event: DragOverEvent) => {
    if (!board || dragDisabled || !event.over) return;
    const activeId = String(event.active.id);
    const overId = String(event.over.id);
    if (activeId === overId) return;

    setBoard((prev) => {
      if (!prev) return prev;
      const activeTask = prev.tasks.find((t) => t.id === activeId);
      if (!activeTask) return prev;

      const targetColumnId = findColumnIdForDroppable(overId, prev.tasks);
      if (!targetColumnId || activeTask.columnId === targetColumnId) return prev;

      const targetColTasks = prev.tasks
        .filter((t) => t.columnId === targetColumnId && t.id !== activeId)
        .sort((a, b) => a.position - b.position);

      const overTaskIndex = targetColTasks.findIndex((t) => t.id === overId);
      const insertIndex = overTaskIndex >= 0 ? overTaskIndex : targetColTasks.length;

      targetColTasks.splice(insertIndex, 0, { ...activeTask, columnId: targetColumnId });

      const updatedTargetMap = new Map<string, { columnId: string; position: number }>();
      targetColTasks.forEach((t, idx) => {
        updatedTargetMap.set(t.id, { columnId: targetColumnId, position: idx });
      });

      const nextTasks = prev.tasks.map((t) => {
        const update = updatedTargetMap.get(t.id);
        return update ? { ...t, columnId: update.columnId, position: update.position } : t;
      });

      return { ...prev, tasks: nextTasks };
    });
  };

  const handleDragEnd = async (event: DragEndEvent) => {
    const previousTasks = dragSnapshotRef.current;
    dragSnapshotRef.current = null;
    setActiveDragTask(null);

    if (!board || dragDisabled || !event.over || !previousTasks) return;

    const activeId = String(event.active.id);
    const overId = String(event.over.id);

    const movedTask = board.tasks.find((t) => t.id === activeId);
    if (!movedTask) return;

    const targetColumnId = findColumnIdForDroppable(overId, board.tasks) ?? movedTask.columnId;
    let colTasks = board.tasks
      .filter((t) => t.columnId === targetColumnId)
      .sort((a, b) => a.position - b.position);

    const oldIndex = colTasks.findIndex((t) => t.id === activeId);
    const overTaskIndex = colTasks.findIndex((t) => t.id === overId);
    if (oldIndex >= 0 && overTaskIndex >= 0 && oldIndex !== overTaskIndex) {
      colTasks = arrayMove(colTasks, oldIndex, overTaskIndex);
    }

    const newPosition = Math.max(0, colTasks.findIndex((t) => t.id === activeId));
    const originalTask = previousTasks.find((t) => t.id === activeId);

    // Optimistically normalize positions in the target column.
    const posMap = new Map<string, number>();
    colTasks.forEach((t, idx) => posMap.set(t.id, idx));
    setBoard((prev) =>
      prev
        ? {
            ...prev,
            tasks: prev.tasks.map((t) =>
              posMap.has(t.id) ? { ...t, position: posMap.get(t.id)! } : t,
            ),
          }
        : prev,
    );

    // Skip server call if nothing actually changed.
    if (
      originalTask &&
      originalTask.columnId === targetColumnId &&
      originalTask.position === newPosition
    ) {
      return;
    }

    try {
      await apiFetch(`/api/tasks/${activeId}/position`, {
        method: 'PATCH',
        body: JSON.stringify({ columnId: targetColumnId, position: newPosition }),
      });
      // Refresh silently if column changed so dependency blocked states stay current.
      if (originalTask && originalTask.columnId !== targetColumnId) {
        void loadBoard(true);
      }
    } catch (err) {
      setBoard((prev) => (prev ? { ...prev, tasks: previousTasks } : prev));
      showToast({
        title: 'Could not move task',
        description: err instanceof ApiError ? err.message : 'Your change was reverted.',
        variant: 'error',
      });
    }
  };

  const handleMoveColumn = async (columnIndex: number, direction: -1 | 1) => {
    if (!board || !board.permissions.canManageColumns) return;
    const targetIndex = columnIndex + direction;
    if (targetIndex < 0 || targetIndex >= board.columns.length) return;

    const previousColumns = board.columns;
    const nextColumns = arrayMove(board.columns, columnIndex, targetIndex).map((col, idx) => ({
      ...col,
      position: idx,
    }));

    setBoard((prev) => (prev ? { ...prev, columns: nextColumns } : prev));
    try {
      await apiFetch(`/api/projects/${board.project.id}/board/columns`, {
        method: 'PATCH',
        body: JSON.stringify({ columnIds: nextColumns.map((c) => c.id) }),
      });
    } catch (err) {
      setBoard((prev) => (prev ? { ...prev, columns: previousColumns } : prev));
      showToast({
        title: 'Could not reorder columns',
        description: err instanceof ApiError ? err.message : 'Your change was reverted.',
        variant: 'error',
      });
    }
  };

  const handleDeleteColumnConfirm = async () => {
    if (!deleteColumnTarget) return;
    setDeletingColumn(true);
    try {
      await apiFetch(`/api/columns/${deleteColumnTarget.id}`, { method: 'DELETE' });
      setBoard((prev) =>
        prev
          ? {
              ...prev,
              columns: prev.columns
                .filter((c) => c.id !== deleteColumnTarget.id)
                .map((c, idx) => ({ ...c, position: idx })),
            }
          : prev,
      );
      showToast({
        title: 'Column deleted',
        description: `"${deleteColumnTarget.name}" was removed.`,
        variant: 'info',
      });
      setDeleteColumnTarget(null);
    } catch (err) {
      showToast({
        title: 'Could not delete column',
        description: err instanceof ApiError ? err.message : 'Move tasks out first.',
        variant: 'error',
      });
    } finally {
      setDeletingColumn(false);
    }
  };

  if (authLoading || (user && loading)) {
    return (
      <div className="space-y-6">
        <LoadingSkeleton rows={5} />
      </div>
    );
  }

  if (!user) {
    return (
      <ErrorState
        title="Sign in required"
        description="Sign in to view and manage this Kanban board."
      />
    );
  }

  if (error || !board) {
    return (
      <div className="space-y-4">
        <Link to="/projects" className={buttonStyles({ variant: 'ghost', size: 'sm' })}>
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          <span>Back to projects</span>
        </Link>
        <ErrorState
          title="Board unavailable"
          description={error ?? 'This project board could not be loaded.'}
          onRetry={() => void loadBoard(false)}
        />
      </div>
    );
  }

  const colorMeta = PROJECT_COLOR_META[board.project.color] ?? PROJECT_COLOR_META.indigo;
  const statusMeta = PROJECT_STATUS_META[board.project.status];

  return (
    <div className="flex min-w-0 flex-col space-y-5">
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
        title={board.project.name}
        description={board.project.description || 'Organize tasks across workflow columns.'}
        actions={
          <>
            <Badge variant={statusMeta.variant}>
              <span className={cn('h-1.5 w-1.5 rounded-full', colorMeta.dotClass)} />
              {statusMeta.label}
            </Badge>
            <Button variant="outline" onClick={() => setLabelManagerOpen(true)}>
              <Tag className="h-4 w-4" aria-hidden="true" />
              <span>Labels</span>
            </Button>
            {board.permissions.canManageColumns && (
              <Button
                variant="outline"
                onClick={() => {
                  setEditingColumn(null);
                  setColumnDialogOpen(true);
                }}
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
                <span>Add column</span>
              </Button>
            )}
            {board.permissions.canModifyTasks && board.columns.length > 0 && (
              <Button
                variant="primary"
                onClick={() => {
                  setTaskDefaultColumnId(board.columns[0]?.id);
                  setTaskDialogOpen(true);
                }}
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
                <span>Add task</span>
              </Button>
            )}
          </>
        }
      />

      <ProjectViewTabs projectId={board.project.id} activeTab="board" />

      {/* Board filters & sorting toolbar */}
      <div className="flex flex-col gap-2.5 sm:flex-row sm:flex-wrap sm:items-center">
        <div className="w-full sm:max-w-[240px]">
          <Input
            aria-label="Search tasks"
            placeholder="Search #number, title, label..."
            value={searchQuery}
            onChange={(event) => setSearchQuery(event.target.value)}
            leftAdornment={<Search className="h-4 w-4" aria-hidden="true" />}
          />
        </div>

        <Select
          aria-label="Filter by column status"
          wrapperClassName="w-full sm:w-auto"
          value={columnFilter}
          onChange={(event) => setColumnFilter(event.target.value)}
        >
          <option value="all">All columns</option>
          {board.columns.map((col) => (
            <option key={col.id} value={col.id}>
              {col.name}
            </option>
          ))}
        </Select>

        <Select
          aria-label="Filter by priority"
          wrapperClassName="w-full sm:w-auto"
          value={priorityFilter}
          onChange={(event) => setPriorityFilter(event.target.value as 'all' | TaskPriority)}
        >
          <option value="all">All priorities</option>
          {TASK_PRIORITY_ORDER.map((level) => (
            <option key={level} value={level}>
              {TASK_PRIORITY_META[level].label}
            </option>
          ))}
        </Select>

        <Select
          aria-label="Filter by label"
          wrapperClassName="w-full sm:w-auto"
          value={labelFilter}
          onChange={(event) => setLabelFilter(event.target.value)}
        >
          <option value="all">All labels</option>
          {board.labels.map((label) => (
            <option key={label.id} value={label.id}>
              {label.name}
            </option>
          ))}
        </Select>

        <Select
          aria-label="Filter by due date"
          wrapperClassName="w-full sm:w-auto"
          value={dueFilter}
          onChange={(event) => setDueFilter(event.target.value as DueFilter)}
        >
          <option value="all">Any due date</option>
          <option value="overdue">Overdue</option>
          <option value="upcoming">Due within 7 days</option>
          <option value="no_due_date">No due date</option>
        </Select>

        <Select
          aria-label="Filter by assignee"
          wrapperClassName="w-full sm:w-auto"
          value={assigneeFilter}
          onChange={(event) => setAssigneeFilter(event.target.value)}
        >
          <option value="all">All assignees</option>
          <option value="unassigned">Unassigned</option>
          {board.members.map((member) => (
            <option key={member.userId} value={member.userId}>
              {member.name}
            </option>
          ))}
        </Select>

        <Select
          aria-label="Sort tasks"
          wrapperClassName="w-full sm:w-auto"
          value={sortBy}
          onChange={(event) => setSortBy(event.target.value as BoardSort)}
        >
          <option value="position">Manual order</option>
          <option value="priority">Priority (Urgent first)</option>
          <option value="due_date">Due date (Soonest)</option>
          <option value="title">Title (A–Z)</option>
          <option value="newest">Newest first</option>
        </Select>

        {isFilteredOrSorted && (
          <Button
            variant="ghost"
            size="sm"
            onClick={() => {
              setSearchQuery('');
              setColumnFilter('all');
              setPriorityFilter('all');
              setLabelFilter('all');
              setDueFilter('all');
              setAssigneeFilter('all');
              setSortBy('position');
            }}
          >
            Reset view
          </Button>
        )}
      </div>

      {isFilteredOrSorted && (
        <p className="text-[12px] text-ink-secondary">
          Drag-and-drop reordering is paused while filters or custom sorting are active. Reset view
          to reorder cards manually.
        </p>
      )}

      {/* Horizontal scroll container prevents page overflow on mobile */}
      <div className="-mx-4 px-4 sm:mx-0 sm:px-0 overflow-x-auto pb-4 snap-x snap-mandatory">
        <DndContext
          sensors={sensors}
          collisionDetection={closestCorners}
          onDragStart={handleDragStart}
          onDragOver={handleDragOver}
          onDragEnd={(e) => void handleDragEnd(e)}
        >
          <div className="flex items-start gap-4 min-w-max">
            {visibleColumns.map((column) => {
              const realIndex = board.columns.findIndex((c) => c.id === column.id);
              return (
                <BoardColumnContainer
                  key={column.id}
                  column={column}
                  tasks={tasksByColumn.get(column.id) ?? []}
                  index={realIndex}
                  totalColumns={board.columns.length}
                  canManageColumns={board.permissions.canManageColumns}
                  canModifyTasks={board.permissions.canModifyTasks}
                  dragDisabled={dragDisabled}
                  onAddTask={(columnId) => {
                    setTaskDefaultColumnId(columnId);
                    setTaskDialogOpen(true);
                  }}
                  onOpenTask={(task) => openTaskDrawer(task.id)}
                  onEditColumn={(col) => {
                    setEditingColumn(col);
                    setColumnDialogOpen(true);
                  }}
                  onDeleteColumn={(col) => setDeleteColumnTarget(col)}
                  onMoveColumn={(idx, dir) => void handleMoveColumn(idx, dir)}
                />
              );
            })}
          </div>

          <DragOverlay>
            {activeDragTask ? (
              <div className="w-[276px] rounded-[10px] border border-primary bg-surface p-3.5 shadow-surface-md rotate-[1deg]">
                <div className="mb-1.5 flex items-center gap-1.5">
                  <span className="font-mono text-[11px] font-medium text-ink-secondary tabular-nums">
                    #{activeDragTask.taskNumber}
                  </span>
                  <PriorityIndicator priority={activeDragTask.priority} variant="badge" />
                </div>
                <p className="text-[14px] font-medium leading-5 text-ink">
                  {activeDragTask.title}
                </p>
              </div>
            ) : null}
          </DragOverlay>
        </DndContext>
      </div>

      {/* Create Task Dialog */}
      <BoardTaskDialog
        open={taskDialogOpen}
        onClose={() => setTaskDialogOpen(false)}
        projectId={board.project.id}
        columns={board.columns}
        members={board.members}
        labels={board.labels}
        defaultColumnId={taskDefaultColumnId}
        task={null}
        canModify={board.permissions.canModifyTasks}
        onManageLabels={() => setLabelManagerOpen(true)}
        onSaved={(savedTask, movedColumn) => {
          setBoard((prev) => {
            if (!prev) return prev;
            const exists = prev.tasks.some((t) => t.id === savedTask.id);
            const nextTasks = exists
              ? prev.tasks.map((t) => (t.id === savedTask.id ? savedTask : t))
              : [...prev.tasks, savedTask];
            return { ...prev, tasks: nextTasks };
          });
          if (movedColumn) {
            void loadBoard(true);
          }
        }}
      />

      {/* Full Task Detail Slide-Over Drawer */}
      <TaskDetailDrawer
        open={Boolean(activeTaskId)}
        taskId={activeTaskId}
        onClose={closeTaskDrawer}
        columns={board.columns}
        members={board.members}
        projectLabels={board.labels}
        allTasks={board.tasks}
        onTaskSynced={(updatedTask) => {
          setBoard((prev) =>
            prev
              ? {
                  ...prev,
                  tasks: prev.tasks.map((t) => (t.id === updatedTask.id ? updatedTask : t)),
                }
              : prev,
          );
        }}
        onTaskDeleted={(deletedId) => {
          setBoard((prev) =>
            prev
              ? { ...prev, tasks: prev.tasks.filter((t) => t.id !== deletedId) }
              : prev,
          );
          void loadBoard(true);
        }}
        onSelectTask={(nextTaskId) => openTaskDrawer(nextTaskId)}
        onOpenLabelManager={() => setLabelManagerOpen(true)}
        onBoardRefresh={() => void loadBoard(true)}
      />

      {/* Project Label Manager Modal */}
      <LabelManagerDialog
        open={labelManagerOpen}
        onClose={() => setLabelManagerOpen(false)}
        projectId={board.project.id}
        labels={board.labels}
        canManage={board.permissions.canModifyTasks}
        onLabelCreated={(label) => {
          setBoard((prev) =>
            prev
              ? {
                  ...prev,
                  labels: [...prev.labels, label].sort((a, b) => a.name.localeCompare(b.name)),
                }
              : prev,
          );
        }}
        onLabelUpdated={(updatedLabel) => {
          setBoard((prev) =>
            prev
              ? {
                  ...prev,
                  labels: prev.labels
                    .map((l) => (l.id === updatedLabel.id ? updatedLabel : l))
                    .sort((a, b) => a.name.localeCompare(b.name)),
                  tasks: prev.tasks.map((t) => ({
                    ...t,
                    labels: t.labels.map((l) => (l.id === updatedLabel.id ? updatedLabel : l)),
                  })),
                }
              : prev,
          );
        }}
        onLabelDeleted={(labelId) => {
          if (labelFilter === labelId) setLabelFilter('all');
          setBoard((prev) =>
            prev
              ? {
                  ...prev,
                  labels: prev.labels.filter((l) => l.id !== labelId),
                  tasks: prev.tasks.map((t) => ({
                    ...t,
                    labels: t.labels.filter((l) => l.id !== labelId),
                  })),
                }
              : prev,
          );
        }}
      />

      <ColumnFormDialog
        open={columnDialogOpen}
        onClose={() => setColumnDialogOpen(false)}
        projectId={board.project.id}
        column={editingColumn}
        onSaved={(savedColumn) => {
          setBoard((prev) => {
            if (!prev) return prev;
            const exists = prev.columns.some((c) => c.id === savedColumn.id);
            const nextColumns = exists
              ? prev.columns.map((c) => (c.id === savedColumn.id ? savedColumn : c))
              : [...prev.columns, savedColumn];
            return { ...prev, columns: nextColumns };
          });
        }}
      />

      <Dialog
        open={Boolean(deleteColumnTarget)}
        onClose={() => {
          if (!deletingColumn) setDeleteColumnTarget(null);
        }}
        title="Delete column?"
        description={
          deleteColumnTarget
            ? `Remove "${deleteColumnTarget.name}" from this board. Empty columns can be deleted safely.`
            : undefined
        }
        size="sm"
        footer={
          <>
            <Button
              variant="outline"
              disabled={deletingColumn}
              onClick={() => setDeleteColumnTarget(null)}
            >
              Cancel
            </Button>
            <Button
              variant="danger"
              loading={deletingColumn}
              onClick={() => void handleDeleteColumnConfirm()}
            >
              Delete column
            </Button>
          </>
        }
      >
        <p className="text-[14px] leading-6 text-ink-secondary">
          If this column still has tasks, move them to another column before deleting it.
        </p>
      </Dialog>
    </div>
  );
}
