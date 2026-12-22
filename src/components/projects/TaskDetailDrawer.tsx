import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  Calendar,
  Check,
  CheckSquare,
  Download,
  FileText,
  Link2,
  Paperclip,
  Pencil,
  Plus,
  Search,
  Tag,
  Trash2,
  Upload,
  UserPlus,
  X,
} from 'lucide-react';
import { useToast } from '../../hooks/useToast';
import { ApiError, apiFetch } from '../../lib/api';
import type {
  BoardColumn,
  BoardTask,
  ProjectLabel,
  ProjectMember,
  TaskAttachment,
  TaskDetail,
  TaskPriority,
  TaskSubtask,
} from '../../types';
import { cn } from '../../utils/cn';
import { getInitials } from '../../utils/projects';
import {
  formatCalendarDate,
  formatFileSize,
  formatTimestamp,
  getTaskDueStatus,
  LABEL_COLOR_META,
  TASK_PRIORITY_META,
  TASK_PRIORITY_ORDER,
  toCalendarDateKey,
} from '../../utils/tasks';
import { getFocusableElements, trapTabFocus } from '../../utils/focus';
import { Avatar, Badge, Button, Checkbox, Input, LoadingSkeleton, Select, Textarea } from '../ui';
import { PriorityIcon } from './PriorityIndicator';

interface TaskDetailDrawerProps {
  open: boolean;
  taskId: string | null;
  onClose: () => void;
  columns: BoardColumn[];
  members: ProjectMember[];
  projectLabels: ProjectLabel[];
  allTasks: BoardTask[];
  onTaskSynced: (task: BoardTask) => void;
  onTaskDeleted: (taskId: string) => void;
  onSelectTask: (taskId: string) => void;
  onOpenLabelManager: () => void;
  onBoardRefresh: () => void;
}

function detailToBoardTask(detail: TaskDetail): BoardTask {
  return {
    id: detail.id,
    projectId: detail.projectId,
    columnId: detail.columnId,
    taskNumber: detail.taskNumber,
    title: detail.title,
    description: detail.description,
    priority: detail.priority,
    position: detail.position,
    assigneeId: detail.assigneeId,
    assignee: detail.assignee,
    assignees: detail.assignees,
    labels: detail.labels,
    subtaskStats: {
      completed: detail.subtasks.filter((s) => s.isCompleted).length,
      total: detail.subtasks.length,
    },
    attachmentCount: detail.attachments.length,
    isBlocked: detail.dependencies.blockedBy.some((d) => !d.isDoneColumn),
    blockedByCount: detail.dependencies.blockedBy.length,
    blocksCount: detail.dependencies.blocks.length,
    startDate: detail.startDate,
    dueDate: detail.dueDate,
    createdById: detail.createdById,
    createdBy: detail.createdBy,
    createdAt: detail.createdAt,
    updatedAt: detail.updatedAt,
  };
}

export function TaskDetailDrawer({
  open,
  taskId,
  onClose,
  columns,
  members,
  projectLabels,
  allTasks,
  onTaskSynced,
  onTaskDeleted,
  onSelectTask,
  onOpenLabelManager,
  onBoardRefresh,
}: TaskDetailDrawerProps) {
  const { showToast } = useToast();
  const drawerRef = useRef<HTMLElement>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);
  const onCloseRef = useRef(onClose);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    onCloseRef.current = onClose;
  });

  const [task, setTask] = useState<TaskDetail | null>(null);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  // Core editable fields
  const [titleDraft, setTitleDraft] = useState('');
  const [descriptionDraft, setDescriptionDraft] = useState('');
  const [savingDetails, setSavingDetails] = useState(false);
  const [detailsError, setDetailsError] = useState<string | null>(null);

  // Schedule dates
  const [startDateDraft, setStartDateDraft] = useState('');
  const [dueDateDraft, setDueDateDraft] = useState('');
  const [dateError, setDateError] = useState<string | null>(null);
  const [savingDates, setSavingDates] = useState(false);

  // Assignees picker
  const [assigneeSearch, setAssigneeSearch] = useState('');
  const [showAssigneePicker, setShowAssigneePicker] = useState(false);
  const [updatingAssigneeId, setUpdatingAssigneeId] = useState<string | null>(null);

  // Labels picker
  const [updatingLabelId, setUpdatingLabelId] = useState<string | null>(null);

  // Subtasks
  const [newSubtaskTitle, setNewSubtaskTitle] = useState('');
  const [addingSubtask, setAddingSubtask] = useState(false);
  const [editingSubtaskId, setEditingSubtaskId] = useState<string | null>(null);
  const [editingSubtaskTitle, setEditingSubtaskTitle] = useState('');
  const [subtaskError, setSubtaskError] = useState<string | null>(null);

  // Dependencies
  const [depDirection, setDepDirection] = useState<'blocked_by' | 'blocks'>('blocked_by');
  const [depTargetId, setDepTargetId] = useState('');
  const [addingDep, setAddingDep] = useState(false);
  const [depError, setDepError] = useState<string | null>(null);

  // Attachments
  const [uploadingAttachment, setUploadingAttachment] = useState(false);
  const [attachmentError, setAttachmentError] = useState<string | null>(null);

  // Delete confirmation
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deletingTask, setDeletingTask] = useState(false);

  const syncDraftsFromTask = useCallback((loaded: TaskDetail) => {
    setTitleDraft(loaded.title);
    setDescriptionDraft(loaded.description ?? '');
    setStartDateDraft(toCalendarDateKey(loaded.startDate) ?? '');
    setDueDateDraft(toCalendarDateKey(loaded.dueDate) ?? '');
    setDetailsError(null);
    setDateError(null);
    setSubtaskError(null);
    setDepError(null);
    setAttachmentError(null);
    setConfirmDelete(false);
    setEditingSubtaskId(null);
  }, []);

  const loadTask = useCallback(
    async (id: string) => {
      setLoading(true);
      setLoadError(null);
      try {
        const res = await apiFetch<{ task: TaskDetail }>(`/api/tasks/${id}`);
        setTask(res.task);
        syncDraftsFromTask(res.task);
      } catch (err) {
        setLoadError(err instanceof ApiError ? err.message : 'Could not load task details.');
      } finally {
        setLoading(false);
      }
    },
    [syncDraftsFromTask],
  );

  useEffect(() => {
    if (!open || !taskId) {
      setTask(null);
      setLoadError(null);
      setShowAssigneePicker(false);
      setAssigneeSearch('');
      setNewSubtaskTitle('');
      setDepTargetId('');
      return;
    }
    void loadTask(taskId);
  }, [open, taskId, loadTask]);

  // Keep task.labels synced if projectLabels are edited/deleted in LabelManagerDialog
  useEffect(() => {
    if (!task) return;
    const labelMap = new Map(projectLabels.map((l) => [l.id, l]));
    const updatedLabels = task.labels
      .map((l) => labelMap.get(l.id))
      .filter((l): l is ProjectLabel => Boolean(l));

    const changed =
      updatedLabels.length !== task.labels.length ||
      updatedLabels.some((l, idx) => l.name !== task.labels[idx]?.name || l.color !== task.labels[idx]?.color);

    if (changed) {
      setTask((prev) => (prev ? { ...prev, labels: updatedLabels } : prev));
    }
  }, [projectLabels, task]);

  useEffect(() => {
    if (!open) return;

    previousFocusRef.current = document.activeElement as HTMLElement | null;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onCloseRef.current();
        return;
      }
      if (event.key === 'Tab' && drawerRef.current) {
        trapTabFocus(drawerRef.current, event);
      }
    };

    const originalOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    document.addEventListener('keydown', handleKeyDown);

    const focusTimer = window.setTimeout(() => {
      if (!drawerRef.current) return;
      if (!drawerRef.current.contains(document.activeElement)) {
        const focusable = getFocusableElements(drawerRef.current);
        (focusable[0] ?? drawerRef.current).focus();
      }
    }, 0);

    return () => {
      window.clearTimeout(focusTimer);
      document.body.style.overflow = originalOverflow;
      document.removeEventListener('keydown', handleKeyDown);
      previousFocusRef.current?.focus?.();
    };
  }, [open]);

  const commitTaskUpdate = useCallback(
    (nextTask: TaskDetail) => {
      setTask(nextTask);
      onTaskSynced(detailToBoardTask(nextTask));
    },
    [onTaskSynced],
  );

  const canModify = task?.permissions.canModify ?? false;

  const isDetailsDirty = useMemo(() => {
    if (!task) return false;
    return titleDraft !== task.title || descriptionDraft !== (task.description ?? '');
  }, [task, titleDraft, descriptionDraft]);

  const handleSaveDetails = async (event?: React.FormEvent) => {
    event?.preventDefault();
    if (!task || !canModify) return;
    const trimmed = titleDraft.trim();
    if (!trimmed) {
      setDetailsError('Task title cannot be empty.');
      return;
    }

    setDetailsError(null);
    setSavingDetails(true);
    try {
      const res = await apiFetch<{ task: BoardTask }>(`/api/tasks/${task.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          title: trimmed,
          description: descriptionDraft.trim() || null,
        }),
      });
      const updated: TaskDetail = {
        ...task,
        ...res.task,
      };
      commitTaskUpdate(updated);
      setTitleDraft(updated.title);
      setDescriptionDraft(updated.description ?? '');
      showToast({ title: 'Task saved', variant: 'success' });
    } catch (err) {
      setDetailsError(err instanceof ApiError ? err.message : 'Could not update task details.');
    } finally {
      setSavingDetails(false);
    }
  };

  const handleChangeStatus = async (newColumnId: string) => {
    if (!task || !canModify || newColumnId === task.columnId) return;
    try {
      const res = await apiFetch<{
        task: { columnId: string; position: number; updatedAt: string };
      }>(`/api/tasks/${task.id}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ columnId: newColumnId }),
      });
      const col = columns.find((c) => c.id === newColumnId);
      const updated: TaskDetail = {
        ...task,
        columnId: res.task.columnId,
        position: res.task.position,
        updatedAt: res.task.updatedAt,
        column: col
          ? { id: col.id, name: col.name, isDoneColumn: col.isDoneColumn }
          : task.column,
      };
      commitTaskUpdate(updated);
      onBoardRefresh();
      showToast({
        title: 'Status updated',
        description: col ? `Moved to ${col.name}.` : undefined,
        variant: 'success',
      });
    } catch (err) {
      showToast({
        title: 'Could not update status',
        description: err instanceof ApiError ? err.message : 'Please try again.',
        variant: 'error',
      });
    }
  };

  const handleChangePriority = async (newPriority: TaskPriority) => {
    if (!task || !canModify || newPriority === task.priority) return;
    try {
      const res = await apiFetch<{ task: BoardTask }>(`/api/tasks/${task.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ priority: newPriority }),
      });
      const updated: TaskDetail = { ...task, ...res.task };
      commitTaskUpdate(updated);
    } catch (err) {
      showToast({
        title: 'Could not update priority',
        description: err instanceof ApiError ? err.message : 'Please try again.',
        variant: 'error',
      });
    }
  };

  const handleSaveDates = async (nextStart: string, nextDue: string) => {
    if (!task || !canModify) return;
    setStartDateDraft(nextStart);
    setDueDateDraft(nextDue);

    if (nextStart && nextDue && nextDue < nextStart) {
      setDateError('Due date must be on or after the start date.');
      return;
    }

    setDateError(null);
    setSavingDates(true);
    try {
      const res = await apiFetch<{ task: BoardTask }>(`/api/tasks/${task.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          startDate: nextStart || null,
          dueDate: nextDue || null,
        }),
      });
      const updated: TaskDetail = { ...task, ...res.task };
      commitTaskUpdate(updated);
    } catch (err) {
      setDateError(err instanceof ApiError ? err.message : 'Could not update task dates.');
    } finally {
      setSavingDates(false);
    }
  };

  const handleAddAssignee = async (userId: string) => {
    if (!task || !canModify) return;
    setUpdatingAssigneeId(userId);
    try {
      const res = await apiFetch<{ task: BoardTask }>(`/api/tasks/${task.id}/assignees`, {
        method: 'POST',
        body: JSON.stringify({ userId }),
      });
      const updated: TaskDetail = { ...task, ...res.task };
      commitTaskUpdate(updated);
    } catch (err) {
      showToast({
        title: 'Could not assign member',
        description: err instanceof ApiError ? err.message : 'Please try again.',
        variant: 'error',
      });
    } finally {
      setUpdatingAssigneeId(null);
    }
  };

  const handleRemoveAssignee = async (userId: string) => {
    if (!task || !canModify) return;
    setUpdatingAssigneeId(userId);
    try {
      const res = await apiFetch<{ task: BoardTask }>(
        `/api/tasks/${task.id}/assignees/${userId}`,
        { method: 'DELETE' },
      );
      const updated: TaskDetail = { ...task, ...res.task };
      commitTaskUpdate(updated);
    } catch (err) {
      showToast({
        title: 'Could not remove assignee',
        description: err instanceof ApiError ? err.message : 'Please try again.',
        variant: 'error',
      });
    } finally {
      setUpdatingAssigneeId(null);
    }
  };

  const handleToggleLabel = async (label: ProjectLabel) => {
    if (!task || !canModify) return;
    const isAssigned = task.labels.some((l) => l.id === label.id);
    setUpdatingLabelId(label.id);
    try {
      const res = isAssigned
        ? await apiFetch<{ task: BoardTask }>(`/api/tasks/${task.id}/labels/${label.id}`, {
            method: 'DELETE',
          })
        : await apiFetch<{ task: BoardTask }>(`/api/tasks/${task.id}/labels`, {
            method: 'POST',
            body: JSON.stringify({ labelId: label.id }),
          });
      const updated: TaskDetail = { ...task, ...res.task };
      commitTaskUpdate(updated);
    } catch (err) {
      showToast({
        title: 'Could not update label',
        description: err instanceof ApiError ? err.message : 'Please try again.',
        variant: 'error',
      });
    } finally {
      setUpdatingLabelId(null);
    }
  };

  const handleAddSubtask = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!task || !canModify) return;
    const trimmed = newSubtaskTitle.trim();
    if (!trimmed) {
      setSubtaskError('Enter a subtask title.');
      return;
    }

    setSubtaskError(null);
    setAddingSubtask(true);
    try {
      const res = await apiFetch<{ subtask: TaskSubtask }>(`/api/tasks/${task.id}/subtasks`, {
        method: 'POST',
        body: JSON.stringify({ title: trimmed }),
      });
      const updated: TaskDetail = {
        ...task,
        subtasks: [...task.subtasks, res.subtask],
      };
      commitTaskUpdate(updated);
      setNewSubtaskTitle('');
    } catch (err) {
      setSubtaskError(err instanceof ApiError ? err.message : 'Could not add subtask.');
    } finally {
      setAddingSubtask(false);
    }
  };

  const handleToggleSubtask = async (subtask: TaskSubtask) => {
    if (!task || !canModify) return;
    try {
      const res = await apiFetch<{ subtask: TaskSubtask }>(`/api/subtasks/${subtask.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ isCompleted: !subtask.isCompleted }),
      });
      const updated: TaskDetail = {
        ...task,
        subtasks: task.subtasks.map((s) => (s.id === subtask.id ? res.subtask : s)),
      };
      commitTaskUpdate(updated);
    } catch (err) {
      setSubtaskError(err instanceof ApiError ? err.message : 'Could not update subtask.');
    }
  };

  const handleSaveSubtaskTitle = async (subtaskId: string) => {
    if (!task || !canModify) return;
    const trimmed = editingSubtaskTitle.trim();
    if (!trimmed) {
      setSubtaskError('Subtask title cannot be empty.');
      return;
    }
    setSubtaskError(null);
    try {
      const res = await apiFetch<{ subtask: TaskSubtask }>(`/api/subtasks/${subtaskId}`, {
        method: 'PATCH',
        body: JSON.stringify({ title: trimmed }),
      });
      const updated: TaskDetail = {
        ...task,
        subtasks: task.subtasks.map((s) => (s.id === subtaskId ? res.subtask : s)),
      };
      commitTaskUpdate(updated);
      setEditingSubtaskId(null);
    } catch (err) {
      setSubtaskError(err instanceof ApiError ? err.message : 'Could not rename subtask.');
    }
  };

  const handleMoveSubtask = async (index: number, direction: -1 | 1) => {
    if (!task || !canModify) return;
    const targetIndex = index + direction;
    if (targetIndex < 0 || targetIndex >= task.subtasks.length) return;

    const reordered = [...task.subtasks];
    const [moved] = reordered.splice(index, 1);
    reordered.splice(targetIndex, 0, moved);

    const prevSubtasks = task.subtasks;
    commitTaskUpdate({
      ...task,
      subtasks: reordered.map((s, idx) => ({ ...s, position: idx })),
    });

    try {
      const res = await apiFetch<{ subtasks: TaskSubtask[] }>(
        `/api/tasks/${task.id}/subtasks/reorder`,
        {
          method: 'PATCH',
          body: JSON.stringify({ subtaskIds: reordered.map((s) => s.id) }),
        },
      );
      commitTaskUpdate({ ...task, subtasks: res.subtasks });
    } catch (err) {
      commitTaskUpdate({ ...task, subtasks: prevSubtasks });
      setSubtaskError(err instanceof ApiError ? err.message : 'Could not reorder subtasks.');
    }
  };

  const handleDeleteSubtask = async (subtaskId: string) => {
    if (!task || !canModify) return;
    try {
      await apiFetch(`/api/subtasks/${subtaskId}`, { method: 'DELETE' });
      const updated: TaskDetail = {
        ...task,
        subtasks: task.subtasks.filter((s) => s.id !== subtaskId),
      };
      commitTaskUpdate(updated);
    } catch (err) {
      setSubtaskError(err instanceof ApiError ? err.message : 'Could not delete subtask.');
    }
  };

  const handleAddDependency = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!task || !canModify || !depTargetId) return;

    setDepError(null);
    setAddingDep(true);
    try {
      const res = await apiFetch<TaskDetail['dependencies']>(
        `/api/tasks/${task.id}/dependencies`,
        {
          method: 'POST',
          body: JSON.stringify({
            targetTaskId: depTargetId,
            direction: depDirection,
          }),
        },
      );
      const updated: TaskDetail = {
        ...task,
        dependencies: res,
      };
      commitTaskUpdate(updated);
      setDepTargetId('');
      onBoardRefresh();
    } catch (err) {
      setDepError(err instanceof ApiError ? err.message : 'Could not link dependency.');
    } finally {
      setAddingDep(false);
    }
  };

  const handleRemoveDependency = async (dependencyId: string) => {
    if (!task || !canModify) return;
    setDepError(null);
    try {
      await apiFetch(`/api/tasks/${task.id}/dependencies/${dependencyId}`, {
        method: 'DELETE',
      });
      const updated: TaskDetail = {
        ...task,
        dependencies: {
          blockedBy: task.dependencies.blockedBy.filter((d) => d.dependencyId !== dependencyId),
          blocks: task.dependencies.blocks.filter((d) => d.dependencyId !== dependencyId),
        },
      };
      commitTaskUpdate(updated);
      onBoardRefresh();
    } catch (err) {
      setDepError(err instanceof ApiError ? err.message : 'Could not remove dependency.');
    }
  };

  const handleUploadAttachment = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file || !task || !canModify) return;

    setAttachmentError(null);
    setUploadingAttachment(true);
    try {
      const formData = new FormData();
      formData.append('file', file);

      const res = await apiFetch<{ attachment: TaskAttachment }>(
        `/api/tasks/${task.id}/attachments`,
        {
          method: 'POST',
          body: formData,
        },
      );
      const updated: TaskDetail = {
        ...task,
        attachments: [...task.attachments, res.attachment],
      };
      commitTaskUpdate(updated);
      showToast({
        title: 'Attachment uploaded',
        description: `"${res.attachment.fileName}" was attached.`,
        variant: 'success',
      });
    } catch (err) {
      setAttachmentError(
        err instanceof ApiError ? err.message : 'Could not upload attachment.',
      );
    } finally {
      setUploadingAttachment(false);
    }
  };

  const handleDeleteAttachment = async (attachmentId: string) => {
    if (!task || !canModify) return;
    setAttachmentError(null);
    try {
      await apiFetch(`/api/attachments/${attachmentId}`, { method: 'DELETE' });
      const updated: TaskDetail = {
        ...task,
        attachments: task.attachments.filter((a) => a.id !== attachmentId),
      };
      commitTaskUpdate(updated);
    } catch (err) {
      setAttachmentError(
        err instanceof ApiError ? err.message : 'Could not remove attachment.',
      );
    }
  };

  const handleDeleteTask = async () => {
    if (!task || !canModify) return;
    setDeletingTask(true);
    try {
      await apiFetch(`/api/tasks/${task.id}`, { method: 'DELETE' });
      showToast({
        title: 'Task deleted',
        description: `#${task.taskNumber} "${task.title}" was deleted.`,
        variant: 'info',
      });
      onTaskDeleted(task.id);
      onClose();
    } catch (err) {
      showToast({
        title: 'Could not delete task',
        description: err instanceof ApiError ? err.message : 'Please try again.',
        variant: 'error',
      });
      setConfirmDelete(false);
    } finally {
      setDeletingTask(false);
    }
  };

  const availableAssignees = useMemo(() => {
    if (!task) return [];
    const assignedSet = new Set(task.assignees.map((a) => a.id));
    const q = assigneeSearch.trim().toLowerCase();
    return members.filter((m) => {
      if (assignedSet.has(m.userId)) return false;
      if (!q) return true;
      return m.name.toLowerCase().includes(q) || m.email.toLowerCase().includes(q);
    });
  }, [task, members, assigneeSearch]);

  const availableDependencyTargets = useMemo(() => {
    if (!task) return [];
    const alreadyBlockedBy = new Set(task.dependencies.blockedBy.map((d) => d.taskId));
    const alreadyBlocks = new Set(task.dependencies.blocks.map((d) => d.taskId));

    return allTasks
      .filter((t) => {
        if (t.id === task.id) return false;
        if (depDirection === 'blocked_by' && alreadyBlockedBy.has(t.id)) return false;
        if (depDirection === 'blocks' && alreadyBlocks.has(t.id)) return false;
        return true;
      })
      .sort((a, b) => a.taskNumber - b.taskNumber);
  }, [task, allTasks, depDirection]);

  if (!open) return null;

  const dueStatus = task
    ? getTaskDueStatus({
        dueDate: task.dueDate,
        isDoneColumn: task.column.isDoneColumn,
      })
    : 'none';

  const completedSubtasks = task ? task.subtasks.filter((s) => s.isCompleted).length : 0;
  const totalSubtasks = task ? task.subtasks.length : 0;
  const subtaskPercent =
    totalSubtasks > 0 ? Math.round((completedSubtasks / totalSubtasks) * 100) : 0;

  const incompleteBlockers = task
    ? task.dependencies.blockedBy.filter((d) => !d.isDoneColumn)
    : [];

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <div
        aria-hidden="true"
        onClick={() => onCloseRef.current()}
        className="fixed inset-0 bg-slate-950/50 dark:bg-slate-950/70 backdrop-blur-[2px] animate-overlay-in"
      />

      <aside
        ref={drawerRef}
        role="dialog"
        aria-modal="true"
        tabIndex={-1}
        aria-label={task ? `Task #${task.taskNumber}: ${task.title}` : 'Task details'}
        className="relative z-10 flex h-full w-full flex-col border-l border-line bg-surface shadow-surface-md sm:max-w-2xl outline-none"
      >
        {/* Sticky Drawer Header */}
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-3 sm:px-6">
          <div className="flex min-w-0 flex-wrap items-center gap-2">
            {task && (
              <>
                <span className="inline-flex items-center rounded-[6px] bg-subtle px-2 py-0.5 font-mono text-[12px] font-semibold text-ink-secondary tabular-nums">
                  #{task.taskNumber}
                </span>

                <Select
                  size="sm"
                  aria-label="Task column status"
                  value={task.columnId}
                  disabled={!canModify}
                  onChange={(event) => void handleChangeStatus(event.target.value)}
                  className="bg-canvas"
                >
                  {columns.map((col) => (
                    <option key={col.id} value={col.id}>
                      {col.name}
                    </option>
                  ))}
                </Select>

                <div className="inline-flex items-center gap-1.5 rounded-[8px] border border-line bg-canvas pl-2">
                  <PriorityIcon
                    priority={task.priority}
                    className={TASK_PRIORITY_META[task.priority].textClass}
                  />
                  <Select
                    size="sm"
                    aria-label="Task priority"
                    value={task.priority}
                    disabled={!canModify}
                    onChange={(event) => void handleChangePriority(event.target.value as TaskPriority)}
                    className="border-0 bg-transparent pl-1 shadow-none"
                  >
                    {TASK_PRIORITY_ORDER.map((level) => (
                      <option key={level} value={level}>
                        {TASK_PRIORITY_META[level].label}
                      </option>
                    ))}
                  </Select>
                </div>

                {incompleteBlockers.length > 0 && (
                  <Badge variant="danger">
                    <AlertTriangle className="h-3 w-3" aria-hidden="true" />
                    <span>Blocked</span>
                  </Badge>
                )}
              </>
            )}
          </div>

          <button
            type="button"
            onClick={() => onCloseRef.current()}
            aria-label="Close task details"
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-[8px] text-ink-secondary hover:bg-hover hover:text-ink transition-colors cursor-pointer"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="min-h-0 flex-1 overflow-y-auto px-4 py-5 sm:px-6">
          {loading ? (
            <LoadingSkeleton rows={6} />
          ) : loadError || !task ? (
            <div className="rounded-[12px] border border-danger/30 bg-danger-soft p-4 text-[13px] text-danger-fg">
              <p className="font-medium">{loadError ?? 'Task could not be loaded.'}</p>
              {taskId && (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => void loadTask(taskId)}
                  className="mt-3"
                >
                  Retry
                </Button>
              )}
            </div>
          ) : (
            <div className="divide-y divide-line">
              {/* Incomplete prerequisite warning */}
              {incompleteBlockers.length > 0 && (
                <div className="pb-5">
                  <div
                    role="status"
                    className="flex items-start gap-2.5 rounded-[10px] border border-danger/30 bg-danger-soft px-3.5 py-2.5 text-[13px] text-danger-fg"
                  >
                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                    <div>
                      <p className="font-medium">
                        Blocked by {incompleteBlockers.length}{' '}
                        {incompleteBlockers.length === 1 ? 'task' : 'tasks'}
                      </p>
                      <p className="mt-0.5 text-[12px] opacity-90">
                        Complete{' '}
                        {incompleteBlockers.map((b) => `#${b.taskNumber} ${b.title}`).join(', ')}{' '}
                        before finishing this task.
                      </p>
                    </div>
                  </div>
                </div>
              )}

              {/* Title & Description */}
              <form
                onSubmit={handleSaveDetails}
                className={cn('space-y-3 pb-6', incompleteBlockers.length > 0 && 'pt-5')}
              >
                {detailsError && (
                  <div
                    role="alert"
                    className="flex items-start gap-2 rounded-[8px] border border-danger/30 bg-danger-soft px-3 py-2 text-[12px] text-danger-fg"
                  >
                    <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span>{detailsError}</span>
                  </div>
                )}

                <div>
                  <label htmlFor="drawer-task-title" className="sr-only">
                    Task title
                  </label>
                  <Input
                    id="drawer-task-title"
                    value={titleDraft}
                    maxLength={200}
                    disabled={!canModify}
                    onChange={(event) => {
                      setTitleDraft(event.target.value);
                      if (detailsError) setDetailsError(null);
                    }}
                    className="font-display text-[17px] font-semibold tracking-[-0.01em]"
                  />
                </div>

                <div>
                  <label
                    htmlFor="drawer-task-description"
                    className="mb-1.5 block text-[12px] font-medium text-ink-secondary"
                  >
                    Description
                  </label>
                  <Textarea
                    id="drawer-task-description"
                    rows={4}
                    placeholder="Add context, requirements, or notes for collaborators..."
                    value={descriptionDraft}
                    maxLength={5000}
                    disabled={!canModify}
                    onChange={(event) => setDescriptionDraft(event.target.value)}
                  />
                </div>

                {canModify && isDetailsDirty && (
                  <div className="flex items-center gap-2 pt-1">
                    <Button type="submit" size="sm" loading={savingDetails}>
                      Save changes
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      disabled={savingDetails}
                      onClick={() => {
                        setTitleDraft(task.title);
                        setDescriptionDraft(task.description ?? '');
                        setDetailsError(null);
                      }}
                    >
                      Discard
                    </Button>
                  </div>
                )}
              </form>

              {/* Schedule & Dates */}
              <section className="py-5 space-y-3" aria-label="Task schedule">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Calendar className="h-4 w-4 text-ink-secondary" aria-hidden="true" />
                    <h3 className="text-[13px] font-semibold text-ink">Schedule</h3>
                    {dueStatus === 'overdue' && <Badge variant="danger">Overdue</Badge>}
                    {dueStatus === 'due_today' && <Badge variant="warning">Due today</Badge>}
                    {dueStatus === 'upcoming' && <Badge variant="primary">Due soon</Badge>}
                    {dueStatus === 'completed' && <Badge variant="success">Completed</Badge>}
                  </div>

                  {canModify && (startDateDraft || dueDateDraft) && (
                    <button
                      type="button"
                      disabled={savingDates}
                      onClick={() => void handleSaveDates('', '')}
                      className="text-[12px] font-medium text-ink-secondary hover:text-ink cursor-pointer"
                    >
                      Clear dates
                    </button>
                  )}
                </div>

                {dateError && (
                  <div
                    role="alert"
                    className="flex items-start gap-2 rounded-[8px] border border-danger/30 bg-danger-soft px-3 py-2 text-[12px] text-danger-fg"
                  >
                    <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span>{dateError}</span>
                  </div>
                )}

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor="drawer-start-date"
                      className="mb-1 block text-[12px] font-medium text-ink-secondary"
                    >
                      Start date
                    </label>
                    <Input
                      id="drawer-start-date"
                      type="date"
                      value={startDateDraft}
                      disabled={!canModify || savingDates}
                      onChange={(event) => void handleSaveDates(event.target.value, dueDateDraft)}
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="drawer-due-date"
                      className="mb-1 block text-[12px] font-medium text-ink-secondary"
                    >
                      Due date
                    </label>
                    <Input
                      id="drawer-due-date"
                      type="date"
                      value={dueDateDraft}
                      min={startDateDraft || undefined}
                      disabled={!canModify || savingDates}
                      hasError={Boolean(dateError)}
                      onChange={(event) => void handleSaveDates(startDateDraft, event.target.value)}
                    />
                  </div>
                </div>
              </section>

              {/* Assignees */}
              <section className="py-5 space-y-3" aria-label="Task assignees">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <UserPlus className="h-4 w-4 text-ink-secondary" aria-hidden="true" />
                    <h3 className="text-[13px] font-semibold text-ink">
                      Assignees ({task.assignees.length})
                    </h3>
                  </div>

                  {canModify && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => setShowAssigneePicker((prev) => !prev)}
                    >
                      <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>{showAssigneePicker ? 'Hide members' : 'Assign member'}</span>
                    </Button>
                  )}
                </div>

                {task.assignees.length === 0 ? (
                  <p className="text-[13px] text-ink-secondary">Unassigned</p>
                ) : (
                  <div className="flex flex-wrap gap-2">
                    {task.assignees.map((assignee) => (
                      <div
                        key={assignee.id}
                        className="inline-flex items-center gap-2 rounded-[8px] border border-line bg-canvas px-2.5 py-1.5"
                      >
                        <Avatar
                          src={assignee.avatarUrl ?? undefined}
                          alt={assignee.name}
                          initials={getInitials(assignee.name)}
                          size="sm"
                          className="h-5 w-5 text-[10px]"
                        />
                        <span className="text-[12px] font-medium text-ink">{assignee.name}</span>
                        {canModify && (
                          <button
                            type="button"
                            aria-label={`Unassign ${assignee.name}`}
                            disabled={updatingAssigneeId === assignee.id}
                            onClick={() => void handleRemoveAssignee(assignee.id)}
                            className="inline-flex h-4 w-4 items-center justify-center rounded text-ink-secondary hover:text-danger-fg cursor-pointer"
                          >
                            <X className="h-3 w-3" aria-hidden="true" />
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                )}

                {canModify && showAssigneePicker && (
                  <div className="rounded-[10px] border border-line bg-canvas/50 p-3 space-y-2.5">
                    <Input
                      aria-label="Search project members to assign"
                      placeholder="Search project members by name or email..."
                      value={assigneeSearch}
                      onChange={(event) => setAssigneeSearch(event.target.value)}
                      leftAdornment={<Search className="h-3.5 w-3.5" aria-hidden="true" />}
                    />
                    {availableAssignees.length === 0 ? (
                      <p className="py-1.5 text-[12px] text-ink-secondary">
                        {members.length === task.assignees.length
                          ? 'All project members are already assigned.'
                          : 'No matching project members found.'}
                      </p>
                    ) : (
                      <ul className="max-h-40 divide-y divide-line overflow-y-auto rounded-[8px] border border-line bg-surface">
                        {availableAssignees.map((member) => (
                          <li key={member.userId}>
                            <button
                              type="button"
                              disabled={updatingAssigneeId === member.userId}
                              onClick={() => void handleAddAssignee(member.userId)}
                              className="flex w-full items-center justify-between gap-2 px-3 py-2 text-left hover:bg-hover transition-colors cursor-pointer"
                            >
                              <div className="flex min-w-0 items-center gap-2.5">
                                <Avatar
                                  src={member.avatarUrl ?? undefined}
                                  alt={member.name}
                                  initials={getInitials(member.name)}
                                  size="sm"
                                  className="h-6 w-6 text-[10px]"
                                />
                                <div className="min-w-0">
                                  <p className="truncate text-[13px] font-medium text-ink">
                                    {member.name}
                                  </p>
                                  <p className="truncate text-[11px] text-ink-secondary">
                                    {member.email}
                                  </p>
                                </div>
                              </div>
                              <Plus className="h-3.5 w-3.5 shrink-0 text-ink-secondary" aria-hidden="true" />
                            </button>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                )}
              </section>

              {/* Labels */}
              <section className="py-5 space-y-3" aria-label="Task labels">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Tag className="h-4 w-4 text-ink-secondary" aria-hidden="true" />
                    <h3 className="text-[13px] font-semibold text-ink">Labels</h3>
                  </div>
                  <button
                    type="button"
                    onClick={onOpenLabelManager}
                    className="text-[12px] font-medium text-primary hover:underline cursor-pointer"
                  >
                    Manage project labels
                  </button>
                </div>

                {projectLabels.length === 0 ? (
                  <p className="text-[13px] text-ink-secondary">
                    No project labels created yet.
                  </p>
                ) : (
                  <div className="flex flex-wrap gap-1.5">
                    {projectLabels.map((label) => {
                      const assigned = task.labels.some((l) => l.id === label.id);
                      const meta = LABEL_COLOR_META[label.color] ?? LABEL_COLOR_META.indigo;
                      return (
                        <button
                          key={label.id}
                          type="button"
                          disabled={!canModify || updatingLabelId === label.id}
                          aria-pressed={assigned}
                          onClick={() => void handleToggleLabel(label)}
                          className={cn(
                            'inline-flex items-center gap-1.5 rounded-[7px] border px-2.5 py-1 text-[12px] font-medium transition-colors cursor-pointer disabled:opacity-60',
                            assigned
                              ? `${meta.chipClass} ring-1 ring-current`
                              : 'border-line bg-surface text-ink-secondary hover:bg-hover hover:text-ink',
                          )}
                        >
                          <span className={cn('h-1.5 w-1.5 rounded-full', meta.dotClass)} />
                          <span>{label.name}</span>
                          {assigned && <Check className="h-3 w-3" aria-hidden="true" />}
                        </button>
                      );
                    })}
                  </div>
                )}
              </section>

              {/* Subtasks */}
              <section className="py-5 space-y-3" aria-label="Subtasks">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <CheckSquare className="h-4 w-4 text-ink-secondary" aria-hidden="true" />
                    <h3 className="text-[13px] font-semibold text-ink">Subtasks</h3>
                  </div>
                  <span className="text-[12px] font-medium text-ink-secondary tabular-nums">
                    {completedSubtasks} of {totalSubtasks} completed
                  </span>
                </div>

                {totalSubtasks > 0 && (
                  <div
                    className="h-1.5 w-full overflow-hidden rounded-full bg-subtle"
                    role="progressbar"
                    aria-valuenow={subtaskPercent}
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-label="Subtask completion progress"
                  >
                    <div
                      className="h-full rounded-full bg-primary transition-[width] duration-200"
                      style={{ width: `${subtaskPercent}%` }}
                    />
                  </div>
                )}

                {subtaskError && (
                  <div
                    role="alert"
                    className="flex items-start gap-2 rounded-[8px] border border-danger/30 bg-danger-soft px-3 py-2 text-[12px] text-danger-fg"
                  >
                    <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span>{subtaskError}</span>
                  </div>
                )}

                {task.subtasks.length > 0 && (
                  <ul className="divide-y divide-line rounded-[10px] border border-line bg-canvas/30">
                    {task.subtasks.map((subtask, index) => {
                      const isEditing = editingSubtaskId === subtask.id;
                      return (
                        <li
                          key={subtask.id}
                          className="flex items-center justify-between gap-2 px-3 py-2"
                        >
                          {isEditing ? (
                            <div className="flex flex-1 items-center gap-2">
                              <Input
                                aria-label="Edit subtask title"
                                value={editingSubtaskTitle}
                                maxLength={200}
                                onChange={(event) => setEditingSubtaskTitle(event.target.value)}
                              />
                              <Button
                                type="button"
                                size="sm"
                                onClick={() => void handleSaveSubtaskTitle(subtask.id)}
                              >
                                Save
                              </Button>
                              <Button
                                type="button"
                                variant="ghost"
                                size="sm"
                                onClick={() => setEditingSubtaskId(null)}
                              >
                                Cancel
                              </Button>
                            </div>
                          ) : (
                            <>
                              <div className="min-w-0 flex-1">
                                <Checkbox
                                  checked={subtask.isCompleted}
                                  disabled={!canModify}
                                  onChange={() => void handleToggleSubtask(subtask)}
                                  label={
                                    <span
                                      className={cn(
                                        'break-words',
                                        subtask.isCompleted && 'line-through text-ink-secondary',
                                      )}
                                    >
                                      {subtask.title}
                                    </span>
                                  }
                                />
                              </div>

                              {canModify && (
                                <div className="flex shrink-0 items-center gap-0.5">
                                  <button
                                    type="button"
                                    aria-label={`Move subtask ${subtask.title} up`}
                                    disabled={index === 0}
                                    onClick={() => void handleMoveSubtask(index, -1)}
                                    className="inline-flex h-7 w-7 items-center justify-center rounded-[6px] text-ink-secondary hover:bg-hover hover:text-ink disabled:opacity-30 cursor-pointer"
                                  >
                                    <ArrowUp className="h-3.5 w-3.5" aria-hidden="true" />
                                  </button>
                                  <button
                                    type="button"
                                    aria-label={`Move subtask ${subtask.title} down`}
                                    disabled={index === task.subtasks.length - 1}
                                    onClick={() => void handleMoveSubtask(index, 1)}
                                    className="inline-flex h-7 w-7 items-center justify-center rounded-[6px] text-ink-secondary hover:bg-hover hover:text-ink disabled:opacity-30 cursor-pointer"
                                  >
                                    <ArrowDown className="h-3.5 w-3.5" aria-hidden="true" />
                                  </button>
                                  <button
                                    type="button"
                                    aria-label={`Rename subtask ${subtask.title}`}
                                    onClick={() => {
                                      setEditingSubtaskId(subtask.id);
                                      setEditingSubtaskTitle(subtask.title);
                                      setSubtaskError(null);
                                    }}
                                    className="inline-flex h-7 w-7 items-center justify-center rounded-[6px] text-ink-secondary hover:bg-hover hover:text-ink cursor-pointer"
                                  >
                                    <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                                  </button>
                                  <button
                                    type="button"
                                    aria-label={`Delete subtask ${subtask.title}`}
                                    onClick={() => void handleDeleteSubtask(subtask.id)}
                                    className="inline-flex h-7 w-7 items-center justify-center rounded-[6px] text-ink-secondary hover:bg-danger-soft hover:text-danger-fg cursor-pointer"
                                  >
                                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                                  </button>
                                </div>
                              )}
                            </>
                          )}
                        </li>
                      );
                    })}
                  </ul>
                )}

                {canModify && (
                  <form onSubmit={handleAddSubtask} className="flex items-center gap-2">
                    <div className="flex-1">
                      <Input
                        aria-label="New subtask title"
                        placeholder="Add a subtask..."
                        value={newSubtaskTitle}
                        maxLength={200}
                        onChange={(event) => {
                          setNewSubtaskTitle(event.target.value);
                          if (subtaskError) setSubtaskError(null);
                        }}
                      />
                    </div>
                    <Button type="submit" variant="outline" size="md" loading={addingSubtask}>
                      <Plus className="h-4 w-4" aria-hidden="true" />
                      <span>Add</span>
                    </Button>
                  </form>
                )}
              </section>

              {/* Dependencies */}
              <section className="py-5 space-y-3" aria-label="Task dependencies">
                <div className="flex items-center gap-2">
                  <Link2 className="h-4 w-4 text-ink-secondary" aria-hidden="true" />
                  <h3 className="text-[13px] font-semibold text-ink">Dependencies</h3>
                </div>

                {depError && (
                  <div
                    role="alert"
                    className="flex items-start gap-2 rounded-[8px] border border-danger/30 bg-danger-soft px-3 py-2 text-[12px] text-danger-fg"
                  >
                    <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span>{depError}</span>
                  </div>
                )}

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <p className="text-[12px] font-medium text-ink-secondary">
                      Blocked by ({task.dependencies.blockedBy.length})
                    </p>
                    {task.dependencies.blockedBy.length === 0 ? (
                      <p className="text-[12px] text-ink-secondary/80">No prerequisites.</p>
                    ) : (
                      <ul className="space-y-1.5">
                        {task.dependencies.blockedBy.map((dep) => (
                          <li
                            key={dep.dependencyId}
                            className="flex items-center justify-between gap-2 rounded-[8px] border border-line bg-canvas px-2.5 py-1.5"
                          >
                            <button
                              type="button"
                              onClick={() => onSelectTask(dep.taskId)}
                              className="min-w-0 flex-1 text-left hover:underline cursor-pointer"
                            >
                              <span className="font-mono text-[11px] text-ink-secondary tabular-nums mr-1.5">
                                #{dep.taskNumber}
                              </span>
                              <span className="truncate text-[12px] font-medium text-ink">
                                {dep.title}
                              </span>
                              <span className="ml-1.5 text-[11px] text-ink-secondary">
                                ({dep.isDoneColumn ? 'Done' : dep.columnName})
                              </span>
                            </button>
                            {canModify && (
                              <button
                                type="button"
                                aria-label={`Remove dependency #${dep.taskNumber}`}
                                onClick={() => void handleRemoveDependency(dep.dependencyId)}
                                className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded text-ink-secondary hover:text-danger-fg cursor-pointer"
                              >
                                <X className="h-3 w-3" aria-hidden="true" />
                              </button>
                            )}
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>

                  <div className="space-y-1.5">
                    <p className="text-[12px] font-medium text-ink-secondary">
                      Blocks ({task.dependencies.blocks.length})
                    </p>
                    {task.dependencies.blocks.length === 0 ? (
                      <p className="text-[12px] text-ink-secondary/80">Does not block other tasks.</p>
                    ) : (
                      <ul className="space-y-1.5">
                        {task.dependencies.blocks.map((dep) => (
                          <li
                            key={dep.dependencyId}
                            className="flex items-center justify-between gap-2 rounded-[8px] border border-line bg-canvas px-2.5 py-1.5"
                          >
                            <button
                              type="button"
                              onClick={() => onSelectTask(dep.taskId)}
                              className="min-w-0 flex-1 text-left hover:underline cursor-pointer"
                            >
                              <span className="font-mono text-[11px] text-ink-secondary tabular-nums mr-1.5">
                                #{dep.taskNumber}
                              </span>
                              <span className="truncate text-[12px] font-medium text-ink">
                                {dep.title}
                              </span>
                              <span className="ml-1.5 text-[11px] text-ink-secondary">
                                ({dep.isDoneColumn ? 'Done' : dep.columnName})
                              </span>
                            </button>
                            {canModify && (
                              <button
                                type="button"
                                aria-label={`Remove dependency #${dep.taskNumber}`}
                                onClick={() => void handleRemoveDependency(dep.dependencyId)}
                                className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded text-ink-secondary hover:text-danger-fg cursor-pointer"
                              >
                                <X className="h-3 w-3" aria-hidden="true" />
                              </button>
                            )}
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                </div>

                {canModify && (
                  <form onSubmit={handleAddDependency} className="flex flex-col gap-2 pt-1 sm:flex-row">
                    <Select
                      size="sm"
                      aria-label="Dependency relationship"
                      value={depDirection}
                      onChange={(event) =>
                        setDepDirection(event.target.value as 'blocked_by' | 'blocks')
                      }
                      className="h-9"
                    >
                      <option value="blocked_by">Blocked by</option>
                      <option value="blocks">Blocks</option>
                    </Select>

                    <Select
                      size="sm"
                      wrapperClassName="min-w-0 flex-1"
                      aria-label="Select related task"
                      value={depTargetId}
                      onChange={(event) => {
                        setDepTargetId(event.target.value);
                        if (depError) setDepError(null);
                      }}
                      className="h-9"
                    >
                      <option value="">Choose a task in this project...</option>
                      {availableDependencyTargets.map((candidate) => (
                        <option key={candidate.id} value={candidate.id}>
                          #{candidate.taskNumber} — {candidate.title}
                        </option>
                      ))}
                    </Select>

                    <Button
                      type="submit"
                      variant="outline"
                      size="sm"
                      loading={addingDep}
                      disabled={!depTargetId}
                    >
                      Link task
                    </Button>
                  </form>
                )}
              </section>

              {/* Attachments */}
              <section className="py-5 space-y-3" aria-label="Task attachments">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Paperclip className="h-4 w-4 text-ink-secondary" aria-hidden="true" />
                    <h3 className="text-[13px] font-semibold text-ink">
                      Attachments ({task.attachments.length})
                    </h3>
                  </div>

                  {canModify && task.attachmentStorageConfigured && (
                    <>
                      <input
                        ref={fileInputRef}
                        type="file"
                        aria-label="Upload attachment"
                        onChange={(event) => void handleUploadAttachment(event)}
                        className="hidden"
                      />
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        loading={uploadingAttachment}
                        onClick={() => fileInputRef.current?.click()}
                      >
                        <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Upload file</span>
                      </Button>
                    </>
                  )}
                </div>

                {!task.attachmentStorageConfigured && (
                  <div
                    role="status"
                    className="flex items-start gap-2 rounded-[10px] border border-warning/35 bg-warning-soft px-3 py-2.5 text-[12px] text-warning-fg"
                  >
                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>
                      External file storage (Cloudinary) is not configured in this environment, so
                      live attachment uploads are disabled.
                    </span>
                  </div>
                )}

                {attachmentError && (
                  <div
                    role="alert"
                    className="flex items-start gap-2 rounded-[8px] border border-danger/30 bg-danger-soft px-3 py-2 text-[12px] text-danger-fg"
                  >
                    <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span>{attachmentError}</span>
                  </div>
                )}

                {task.attachments.length === 0 ? (
                  <p className="text-[12px] text-ink-secondary">
                    No files attached to this task.
                  </p>
                ) : (
                  <ul className="divide-y divide-line rounded-[10px] border border-line bg-canvas/30">
                    {task.attachments.map((att) => (
                      <li
                        key={att.id}
                        className="flex items-center justify-between gap-3 px-3 py-2.5"
                      >
                        <div className="flex min-w-0 items-center gap-2.5">
                          <FileText className="h-4 w-4 shrink-0 text-ink-secondary" aria-hidden="true" />
                          <div className="min-w-0">
                            <p className="truncate text-[13px] font-medium text-ink">
                              {att.fileName}
                            </p>
                            <p className="text-[11px] text-ink-secondary tabular-nums">
                              {formatFileSize(att.fileSize)} · {att.uploadedByName ?? 'Member'} ·{' '}
                              {formatCalendarDate(att.createdAt)}
                            </p>
                          </div>
                        </div>

                        <div className="flex shrink-0 items-center gap-1">
                          <a
                            href={att.downloadUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            aria-label={`Download ${att.fileName}`}
                            className="inline-flex h-7 w-7 items-center justify-center rounded-[6px] text-ink-secondary hover:bg-hover hover:text-ink"
                          >
                            <Download className="h-3.5 w-3.5" aria-hidden="true" />
                          </a>
                          {canModify && (
                            <button
                              type="button"
                              aria-label={`Delete attachment ${att.fileName}`}
                              onClick={() => void handleDeleteAttachment(att.id)}
                              className="inline-flex h-7 w-7 items-center justify-center rounded-[6px] text-ink-secondary hover:bg-danger-soft hover:text-danger-fg cursor-pointer"
                            >
                              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                            </button>
                          )}
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </section>

              {/* Metadata & Delete */}
              <section className="pt-5 space-y-4" aria-label="Task metadata">
                <div className="grid grid-cols-1 gap-2 text-[12px] text-ink-secondary sm:grid-cols-2">
                  <div className="flex items-center gap-2">
                    <span className="font-medium text-ink">Created by:</span>
                    {task.createdBy ? (
                      <span className="inline-flex items-center gap-1.5">
                        <Avatar
                          src={task.createdBy.avatarUrl ?? undefined}
                          alt={task.createdBy.name}
                          initials={getInitials(task.createdBy.name)}
                          size="sm"
                          className="h-4 w-4 text-[8px]"
                        />
                        <span>{task.createdBy.name}</span>
                      </span>
                    ) : (
                      <span>Team member</span>
                    )}
                  </div>
                  <div>
                    <span className="font-medium text-ink">Created:</span>{' '}
                    <span className="tabular-nums">{formatTimestamp(task.createdAt)}</span>
                  </div>
                  <div>
                    <span className="font-medium text-ink">Updated:</span>{' '}
                    <span className="tabular-nums">{formatTimestamp(task.updatedAt)}</span>
                  </div>
                </div>

                {canModify && (
                  <div className="flex items-center justify-between border-t border-line/70 pt-4">
                    {!confirmDelete ? (
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => setConfirmDelete(true)}
                        className="text-danger hover:bg-danger-soft hover:text-danger-fg"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Delete task</span>
                      </Button>
                    ) : (
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-[12px] font-medium text-danger-fg">
                          Delete #{task.taskNumber} permanently?
                        </span>
                        <Button
                          type="button"
                          variant="danger"
                          size="sm"
                          loading={deletingTask}
                          onClick={() => void handleDeleteTask()}
                        >
                          Confirm delete
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          disabled={deletingTask}
                          onClick={() => setConfirmDelete(false)}
                        >
                          Keep
                        </Button>
                      </div>
                    )}
                  </div>
                )}
              </section>
            </div>
          )}
        </div>
      </aside>
    </div>
  );
}
