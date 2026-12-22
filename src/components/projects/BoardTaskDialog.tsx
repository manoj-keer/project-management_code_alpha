import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AlertCircle, Check, Search, Tag, Trash2, X } from 'lucide-react';
import { useToast } from '../../hooks/useToast';
import { ApiError, apiFetch } from '../../lib/api';
import type {
  BoardColumn,
  BoardTask,
  ProjectLabel,
  ProjectMember,
  TaskPriority,
} from '../../types';
import { cn } from '../../utils/cn';
import { focusFirstInvalidField } from '../../utils/focus';
import { getInitials } from '../../utils/projects';
import {
  LABEL_COLOR_META,
  TASK_PRIORITY_META,
  TASK_PRIORITY_ORDER,
  toCalendarDateKey,
} from '../../utils/tasks';
import { Avatar, Button, Dialog, FormField, Input, Select, Textarea } from '../ui';

interface BoardTaskDialogProps {
  open: boolean;
  onClose: () => void;
  projectId: string;
  columns: BoardColumn[];
  members: ProjectMember[];
  labels: ProjectLabel[];
  defaultColumnId?: string;
  task?: BoardTask | null;
  canModify?: boolean;
  onManageLabels?: () => void;
  onSaved: (task: BoardTask, movedColumn: boolean) => void;
  onDeleted?: (taskId: string) => void;
}

export function BoardTaskDialog({
  open,
  onClose,
  projectId,
  columns,
  members,
  labels,
  defaultColumnId,
  task = null,
  canModify = true,
  onManageLabels,
  onSaved,
  onDeleted,
}: BoardTaskDialogProps) {
  const { showToast } = useToast();
  const isEditing = Boolean(task);
  const wasOpenRef = useRef(false);

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [columnId, setColumnId] = useState('');
  const [priority, setPriority] = useState<TaskPriority>('medium');
  const [startDate, setStartDate] = useState('');
  const [dueDate, setDueDate] = useState('');
  const [assigneeIds, setAssigneeIds] = useState<string[]>([]);
  const [assigneeQuery, setAssigneeQuery] = useState('');
  const [selectedLabelIds, setSelectedLabelIds] = useState<string[]>([]);

  const [titleError, setTitleError] = useState<string | undefined>(undefined);
  const [dateError, setDateError] = useState<string | undefined>(undefined);
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    if (!open) {
      wasOpenRef.current = false;
      return;
    }
    if (wasOpenRef.current) return;
    wasOpenRef.current = true;

    if (task) {
      setTitle(task.title);
      setDescription(task.description ?? '');
      setColumnId(task.columnId);
      setPriority(task.priority);
      setStartDate(toCalendarDateKey(task.startDate) ?? '');
      setDueDate(toCalendarDateKey(task.dueDate) ?? '');
      setAssigneeIds(task.assignees.map((a) => a.id));
      setSelectedLabelIds(task.labels.map((l) => l.id));
    } else {
      setTitle('');
      setDescription('');
      setColumnId(defaultColumnId ?? columns[0]?.id ?? '');
      setPriority('medium');
      setStartDate('');
      setDueDate('');
      setAssigneeIds([]);
      setSelectedLabelIds([]);
    }
    setAssigneeQuery('');
    setTitleError(undefined);
    setDateError(undefined);
    setFormError(null);
    setConfirmDelete(false);
  }, [open, task, defaultColumnId, columns]);

  const handleClose = useCallback(() => {
    if (submitting || deleting) return;
    onClose();
  }, [onClose, submitting, deleting]);

  const filteredMembers = useMemo(() => {
    const q = assigneeQuery.trim().toLowerCase();
    if (!q) return members;
    return members.filter(
      (m) => m.name.toLowerCase().includes(q) || m.email.toLowerCase().includes(q),
    );
  }, [members, assigneeQuery]);

  const toggleAssignee = (userId: string) => {
    if (!canModify) return;
    setAssigneeIds((prev) =>
      prev.includes(userId) ? prev.filter((id) => id !== userId) : [...prev, userId],
    );
  };

  const toggleLabel = (labelId: string) => {
    if (!canModify) return;
    setSelectedLabelIds((prev) =>
      prev.includes(labelId) ? prev.filter((id) => id !== labelId) : [...prev, labelId],
    );
  };

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!canModify) return;
    setFormError(null);
    setTitleError(undefined);
    setDateError(undefined);

    const trimmedTitle = title.trim();
    if (!trimmedTitle) {
      setTitleError('Enter a task title.');
      focusFirstInvalidField(['task-title']);
      return;
    }

    if (startDate && dueDate && dueDate < startDate) {
      setDateError('Due date must be on or after the start date.');
      focusFirstInvalidField(['task-due-date']);
      return;
    }

    setSubmitting(true);
    try {
      if (isEditing && task) {
        const res = await apiFetch<{ task: BoardTask }>(`/api/tasks/${task.id}`, {
          method: 'PATCH',
          body: JSON.stringify({
            title: trimmedTitle,
            description: description.trim() || null,
            priority,
            startDate: startDate || null,
            dueDate: dueDate || null,
            assigneeIds,
            labelIds: selectedLabelIds,
          }),
        });

        let savedTask = res.task;
        const movedColumn = columnId !== task.columnId;
        if (movedColumn) {
          const statusRes = await apiFetch<{
            task: { columnId: string; position: number; updatedAt: string };
          }>(`/api/tasks/${task.id}/status`, {
            method: 'PATCH',
            body: JSON.stringify({ columnId }),
          });
          savedTask = {
            ...savedTask,
            columnId: statusRes.task.columnId,
            position: statusRes.task.position,
            updatedAt: statusRes.task.updatedAt,
          };
        }

        showToast({
          title: 'Task updated',
          description: movedColumn ? 'Task details and status saved.' : 'Task details saved.',
          variant: 'success',
        });
        onSaved(savedTask, movedColumn);
        onClose();
      } else {
        const res = await apiFetch<{ task: BoardTask }>(`/api/projects/${projectId}/tasks`, {
          method: 'POST',
          body: JSON.stringify({
            columnId,
            title: trimmedTitle,
            description: description.trim() || null,
            priority,
            startDate: startDate || null,
            dueDate: dueDate || null,
            assigneeIds,
            labelIds: selectedLabelIds,
          }),
        });
        showToast({
          title: 'Task added',
          description: `#${res.task.taskNumber} "${res.task.title}" was added to the board.`,
          variant: 'success',
        });
        onSaved(res.task, false);
        onClose();
      }
    } catch (err) {
      if (err instanceof ApiError) {
        setTitleError(err.fieldErrors?.title);
        setDateError(err.fieldErrors?.dueDate);
        setFormError(err.message);
      } else {
        setFormError('Could not save task. Please try again.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async () => {
    if (!task) return;
    setDeleting(true);
    try {
      await apiFetch(`/api/tasks/${task.id}`, { method: 'DELETE' });
      showToast({
        title: 'Task deleted',
        description: `"${task.title}" was removed from the board.`,
        variant: 'info',
      });
      onDeleted?.(task.id);
      onClose();
    } catch (err) {
      setFormError(err instanceof ApiError ? err.message : 'Could not delete task.');
      setConfirmDelete(false);
    } finally {
      setDeleting(false);
    }
  };

  return (
    <Dialog
      open={open}
      onClose={handleClose}
      title={isEditing ? `Edit task #${task?.taskNumber ?? ''}` : 'Create task'}
      description={
        isEditing
          ? 'Update details, priority, schedule, assignees, or labels.'
          : 'Add a structured task card to this project board.'
      }
      size="lg"
      footer={
        <div className="flex w-full flex-wrap items-center justify-between gap-2">
          <div>
            {isEditing && canModify && !confirmDelete && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => setConfirmDelete(true)}
                className="text-danger hover:bg-danger-soft hover:text-danger-fg"
              >
                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Delete</span>
              </Button>
            )}
            {isEditing && canModify && confirmDelete && (
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  variant="danger"
                  size="sm"
                  loading={deleting}
                  onClick={() => void handleDelete()}
                >
                  Confirm delete
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  disabled={deleting}
                  onClick={() => setConfirmDelete(false)}
                >
                  Keep
                </Button>
              </div>
            )}
          </div>
          <div className="flex items-center gap-2">
            <Button variant="outline" onClick={handleClose} disabled={submitting || deleting}>
              {canModify ? 'Cancel' : 'Close'}
            </Button>
            {canModify && (
              <Button type="submit" form="board-task-form" loading={submitting} disabled={deleting}>
                {isEditing ? 'Save task' : 'Create task'}
              </Button>
            )}
          </div>
        </div>
      }
    >
      <form id="board-task-form" onSubmit={handleSubmit} className="space-y-4">
        {formError && !titleError && !dateError && (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-[10px] border border-danger/30 bg-danger-soft px-3 py-2.5 text-[13px] text-danger-fg"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{formError}</span>
          </div>
        )}

        <FormField id="task-title" label="Title" error={titleError} required>
          <Input
            id="task-title"
            placeholder="e.g. Implement billing webhook verification"
            value={title}
            maxLength={200}
            disabled={!canModify}
            hasError={Boolean(titleError)}
            onChange={(event) => {
              setTitle(event.target.value);
              if (titleError) setTitleError(undefined);
            }}
          />
        </FormField>

        <FormField id="task-description" label="Description" hint="Optional context, checklist notes, or acceptance criteria.">
          <Textarea
            id="task-description"
            rows={3}
            placeholder="Add clear implementation notes..."
            value={description}
            maxLength={5000}
            disabled={!canModify}
            onChange={(event) => setDescription(event.target.value)}
          />
        </FormField>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <FormField id="task-column" label="Column / Status" required>
            <Select
              id="task-column"
              wrapperClassName="w-full"
              value={columnId}
              disabled={!canModify}
              onChange={(event) => setColumnId(event.target.value)}
            >
              {columns.map((col) => (
                <option key={col.id} value={col.id}>
                  {col.name}
                </option>
              ))}
            </Select>
          </FormField>

          <FormField id="task-priority" label="Priority">
            <Select
              id="task-priority"
              wrapperClassName="w-full"
              value={priority}
              disabled={!canModify}
              onChange={(event) => setPriority(event.target.value as TaskPriority)}
            >
              {TASK_PRIORITY_ORDER.map((level) => (
                <option key={level} value={level}>
                  {TASK_PRIORITY_META[level].label}
                </option>
              ))}
            </Select>
          </FormField>
        </div>

        <div className="space-y-1.5">
          <div className="flex items-center justify-between">
            <span className="text-[13px] font-medium text-ink">Schedule</span>
            {(startDate || dueDate) && canModify && (
              <button
                type="button"
                onClick={() => {
                  setStartDate('');
                  setDueDate('');
                  setDateError(undefined);
                }}
                className="inline-flex items-center gap-1 text-[12px] font-medium text-ink-secondary hover:text-ink cursor-pointer"
              >
                <X className="h-3 w-3" aria-hidden="true" />
                <span>Clear dates</span>
              </button>
            )}
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <FormField id="task-start-date" label="Start date">
              <Input
                id="task-start-date"
                type="date"
                value={startDate}
                disabled={!canModify}
                onChange={(event) => {
                  setStartDate(event.target.value);
                  if (dateError) setDateError(undefined);
                }}
              />
            </FormField>
            <FormField id="task-due-date" label="Due date" error={dateError}>
              <Input
                id="task-due-date"
                type="date"
                value={dueDate}
                min={startDate || undefined}
                disabled={!canModify}
                hasError={Boolean(dateError)}
                onChange={(event) => {
                  setDueDate(event.target.value);
                  if (dateError) setDateError(undefined);
                }}
              />
            </FormField>
          </div>
        </div>

        {/* Multi-assignee picker restricted to project members */}
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-[13px] font-medium text-ink">
              Assignees{' '}
              <span className="font-normal text-ink-secondary tabular-nums">
                ({assigneeIds.length === 0 ? 'Unassigned' : `${assigneeIds.length} selected`})
              </span>
            </span>
            {assigneeIds.length > 0 && canModify && (
              <button
                type="button"
                onClick={() => setAssigneeIds([])}
                className="text-[12px] font-medium text-ink-secondary hover:text-ink cursor-pointer"
              >
                Clear assignees
              </button>
            )}
          </div>

          <div className="rounded-[10px] border border-line bg-canvas/40 p-2.5 space-y-2">
            {members.length > 4 && (
              <Input
                aria-label="Filter project members"
                placeholder="Search project members by name or email..."
                value={assigneeQuery}
                onChange={(event) => setAssigneeQuery(event.target.value)}
                leftAdornment={<Search className="h-3.5 w-3.5" aria-hidden="true" />}
              />
            )}
            {filteredMembers.length === 0 ? (
              <p className="py-2 text-center text-[12px] text-ink-secondary">
                No project members match that search.
              </p>
            ) : (
              <div className="flex max-h-36 flex-wrap gap-1.5 overflow-y-auto">
                {filteredMembers.map((member) => {
                  const selected = assigneeIds.includes(member.userId);
                  return (
                    <button
                      key={member.userId}
                      type="button"
                      disabled={!canModify}
                      aria-pressed={selected}
                      onClick={() => toggleAssignee(member.userId)}
                      className={cn(
                        'inline-flex items-center gap-2 rounded-[8px] border px-2.5 py-1.5 text-[12px] font-medium transition-colors cursor-pointer disabled:opacity-60',
                        selected
                          ? 'border-primary bg-primary-soft text-primary-soft-fg'
                          : 'border-line bg-surface text-ink hover:bg-hover',
                      )}
                    >
                      <Avatar
                        src={member.avatarUrl ?? undefined}
                        alt={member.name}
                        initials={getInitials(member.name)}
                        size="sm"
                        className="h-5 w-5 text-[9px]"
                      />
                      <span className="truncate max-w-[140px]">{member.name}</span>
                      {selected && <Check className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* Project Labels selector */}
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-[13px] font-medium text-ink">Labels</span>
            {onManageLabels && (
              <button
                type="button"
                onClick={onManageLabels}
                className="inline-flex items-center gap-1 text-[12px] font-medium text-primary hover:underline cursor-pointer"
              >
                <Tag className="h-3 w-3" aria-hidden="true" />
                <span>Manage labels</span>
              </button>
            )}
          </div>

          {labels.length === 0 ? (
            <p className="rounded-[10px] border border-dashed border-line px-3 py-2.5 text-[12px] text-ink-secondary">
              No project labels yet. Create labels in &ldquo;Manage labels&rdquo; to tag tasks.
            </p>
          ) : (
            <div className="flex flex-wrap gap-1.5">
              {labels.map((label) => {
                const selected = selectedLabelIds.includes(label.id);
                const meta = LABEL_COLOR_META[label.color] ?? LABEL_COLOR_META.indigo;
                return (
                  <button
                    key={label.id}
                    type="button"
                    disabled={!canModify}
                    aria-pressed={selected}
                    onClick={() => toggleLabel(label.id)}
                    className={cn(
                      'inline-flex items-center gap-1.5 rounded-[7px] border px-2.5 py-1 text-[12px] font-medium transition-colors cursor-pointer disabled:opacity-60',
                      selected
                        ? `${meta.chipClass} ring-1 ring-current`
                        : 'border-line bg-surface text-ink-secondary hover:bg-hover hover:text-ink',
                    )}
                  >
                    <span className={cn('h-1.5 w-1.5 rounded-full', meta.dotClass)} />
                    <span>{label.name}</span>
                    {selected && <Check className="h-3 w-3" aria-hidden="true" />}
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </form>
    </Dialog>
  );
}
