import React, { useCallback, useEffect, useState } from 'react';
import { AlertCircle, Check } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../hooks/useToast';
import { ApiError, apiFetch } from '../../lib/api';
import type {
  ProjectColor,
  ProjectStatus,
  ProjectSummary,
  WorkspaceMember,
} from '../../types';
import { cn } from '../../utils/cn';
import { focusFirstInvalidField } from '../../utils/focus';
import {
  getInitials,
  PROJECT_COLOR_META,
  PROJECT_STATUS_META,
  toDateInputValue,
} from '../../utils/projects';
import { Avatar, Button, Dialog, FormField, Input, Select, Textarea } from '../ui';

const COLOR_OPTIONS: ProjectColor[] = [
  'indigo',
  'blue',
  'emerald',
  'amber',
  'rose',
  'violet',
  'slate',
];

const STATUS_OPTIONS: ProjectStatus[] = ['active', 'on_hold', 'completed', 'archived'];

interface ProjectFormDialogProps {
  open: boolean;
  onClose: () => void;
  workspaceId: string;
  workspaceMembers: WorkspaceMember[];
  project?: ProjectSummary | null;
  onSaved: (saved: ProjectSummary) => void;
}

export function ProjectFormDialog({
  open,
  onClose,
  workspaceId,
  workspaceMembers,
  project = null,
  onSaved,
}: ProjectFormDialogProps) {
  const { user } = useAuth();
  const { showToast } = useToast();
  const isEditing = Boolean(project);

  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [ownerId, setOwnerId] = useState('');
  const [status, setStatus] = useState<ProjectStatus>('active');
  const [color, setColor] = useState<ProjectColor>('indigo');
  const [startDate, setStartDate] = useState('');
  const [dueDate, setDueDate] = useState('');
  const [selectedMemberIds, setSelectedMemberIds] = useState<string[]>([]);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!open) return;
    if (project) {
      setName(project.name);
      setDescription(project.description ?? '');
      setOwnerId(project.ownerId ?? user?.id ?? '');
      setStatus(project.status);
      setColor(project.color);
      setStartDate(toDateInputValue(project.startDate));
      setDueDate(toDateInputValue(project.dueDate));
      setSelectedMemberIds(project.members.map((m) => m.userId));
    } else {
      setName('');
      setDescription('');
      setOwnerId(user?.id ?? workspaceMembers[0]?.userId ?? '');
      setStatus('active');
      setColor('indigo');
      setStartDate('');
      setDueDate('');
      setSelectedMemberIds(user?.id ? [user.id] : []);
    }
    setFieldErrors({});
    setFormError(null);
  }, [open, project, user?.id, workspaceMembers]);

  const handleClose = useCallback(() => {
    if (submitting) return;
    onClose();
  }, [onClose, submitting]);

  const toggleMember = (userId: string) => {
    if (userId === ownerId || userId === user?.id) return;
    setSelectedMemberIds((prev) =>
      prev.includes(userId) ? prev.filter((id) => id !== userId) : [...prev, userId],
    );
  };

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setFormError(null);
    setFieldErrors({});

    const nextErrors: Record<string, string> = {};
    const trimmedName = name.trim();
    if (trimmedName.length < 2) {
      nextErrors.name = 'Project name must be at least 2 characters.';
    }
    if (startDate && dueDate && dueDate < startDate) {
      nextErrors.dueDate = 'Due date cannot be earlier than start date.';
    }
    if (Object.keys(nextErrors).length > 0) {
      setFieldErrors(nextErrors);
      const invalidIds: string[] = [];
      if (nextErrors.name) invalidIds.push('project-name');
      if (nextErrors.dueDate) invalidIds.push('project-due-date');
      focusFirstInvalidField(invalidIds);
      return;
    }

    setSubmitting(true);
    try {
      const payload = {
        name: trimmedName,
        description: description.trim() || null,
        ownerId: ownerId || undefined,
        status,
        color,
        startDate: startDate ? new Date(`${startDate}T00:00:00.000Z`).toISOString() : null,
        dueDate: dueDate ? new Date(`${dueDate}T00:00:00.000Z`).toISOString() : null,
      };

      const res = isEditing && project
        ? await apiFetch<{ project: ProjectSummary }>(`/api/projects/${project.id}`, {
            method: 'PATCH',
            body: JSON.stringify(payload),
          })
        : await apiFetch<{ project: ProjectSummary }>(
            `/api/workspaces/${workspaceId}/projects`,
            {
              method: 'POST',
              body: JSON.stringify({
                ...payload,
                memberIds: selectedMemberIds,
              }),
            },
          );

      showToast({
        title: isEditing ? 'Project updated' : 'Project created',
        description: `${res.project.name} is saved.`,
        variant: 'success',
      });
      onSaved(res.project);
      onClose();
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.fieldErrors) setFieldErrors(err.fieldErrors);
        setFormError(err.message);
      } else {
        setFormError(
          isEditing
            ? 'Could not update project. Please try again.'
            : 'Could not create project. Please try again.',
        );
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog
      open={open}
      onClose={handleClose}
      title={isEditing ? 'Edit project' : 'Create project'}
      description={
        isEditing
          ? 'Update project details, schedule, and status.'
          : 'Organize work with a shared overview and Kanban board.'
      }
      size="lg"
      footer={
        <>
          <Button variant="outline" onClick={handleClose} disabled={submitting}>
            Cancel
          </Button>
          <Button type="submit" form="project-form" loading={submitting}>
            {isEditing ? 'Save changes' : 'Create project'}
          </Button>
        </>
      }
    >
      <form id="project-form" onSubmit={handleSubmit} className="space-y-4">
        {formError && Object.keys(fieldErrors).length === 0 && (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-[10px] border border-danger/30 bg-danger-soft px-3 py-2.5 text-[13px] text-danger-fg"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{formError}</span>
          </div>
        )}

        <FormField id="project-name" label="Project name" error={fieldErrors.name} required>
          <Input
            id="project-name"
            placeholder="e.g. Website Relaunch"
            value={name}
            maxLength={100}
            hasError={Boolean(fieldErrors.name)}
            onChange={(event) => {
              setName(event.target.value);
              if (fieldErrors.name) {
                setFieldErrors((prev) => ({ ...prev, name: '' }));
              }
            }}
          />
        </FormField>

        <FormField
          id="project-description"
          label="Description"
          hint="Optional summary of goals and scope."
          error={fieldErrors.description}
        >
          <Textarea
            id="project-description"
            rows={3}
            placeholder="Describe what your team is delivering..."
            value={description}
            maxLength={1000}
            onChange={(event) => setDescription(event.target.value)}
          />
        </FormField>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <FormField id="project-owner" label="Project owner" error={fieldErrors.ownerId}>
            <Select
              id="project-owner"
              wrapperClassName="w-full"
              value={ownerId}
              onChange={(event) => setOwnerId(event.target.value)}
            >
              {workspaceMembers.length === 0 ? (
                <option value={user?.id ?? ''}>{user?.name ?? 'You'}</option>
              ) : (
                workspaceMembers.map((member) => (
                  <option key={member.userId} value={member.userId}>
                    {member.name}
                  </option>
                ))
              )}
            </Select>
          </FormField>

          <FormField id="project-status" label="Status" error={fieldErrors.status}>
            <Select
              id="project-status"
              wrapperClassName="w-full"
              value={status}
              onChange={(event) => setStatus(event.target.value as ProjectStatus)}
            >
              {STATUS_OPTIONS.map((option) => (
                <option key={option} value={option}>
                  {PROJECT_STATUS_META[option].label}
                </option>
              ))}
            </Select>
          </FormField>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <FormField id="project-start-date" label="Start date" error={fieldErrors.startDate}>
            <Input
              id="project-start-date"
              type="date"
              value={startDate}
              hasError={Boolean(fieldErrors.startDate)}
              onChange={(event) => {
                setStartDate(event.target.value);
                if (fieldErrors.dueDate) {
                  setFieldErrors((prev) => ({ ...prev, dueDate: '' }));
                }
              }}
            />
          </FormField>

          <FormField id="project-due-date" label="Due date" error={fieldErrors.dueDate}>
            <Input
              id="project-due-date"
              type="date"
              value={dueDate}
              hasError={Boolean(fieldErrors.dueDate)}
              onChange={(event) => {
                setDueDate(event.target.value);
                if (fieldErrors.dueDate) {
                  setFieldErrors((prev) => ({ ...prev, dueDate: '' }));
                }
              }}
            />
          </FormField>
        </div>

        <div className="space-y-1.5">
          <span className="block text-[13px] font-medium text-ink">Color label</span>
          <div className="flex flex-wrap items-center gap-2" role="radiogroup" aria-label="Project color">
            {COLOR_OPTIONS.map((option) => {
              const meta = PROJECT_COLOR_META[option];
              const selected = color === option;
              return (
                <button
                  key={option}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  aria-label={meta.label}
                  onClick={() => setColor(option)}
                  className={cn(
                    'flex h-8 w-8 items-center justify-center rounded-full border transition-all cursor-pointer',
                    selected
                      ? cn('border-transparent ring-2 ring-offset-2 ring-offset-surface', meta.ringClass)
                      : 'border-line hover:scale-105',
                  )}
                >
                  <span className={cn('flex h-5 w-5 items-center justify-center rounded-full', meta.dotClass)}>
                    {selected && <Check className="h-3 w-3 text-white" aria-hidden="true" />}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {!isEditing && workspaceMembers.length > 1 && (
          <div className="space-y-2">
            <span className="block text-[13px] font-medium text-ink">Project members</span>
            <p className="text-[12px] text-ink-secondary">
              You and the selected owner are included automatically.
            </p>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 max-h-40 overflow-y-auto pr-1">
              {workspaceMembers.map((member) => {
                const locked = member.userId === ownerId || member.userId === user?.id;
                const checked = locked || selectedMemberIds.includes(member.userId);
                return (
                  <button
                    key={member.userId}
                    type="button"
                    disabled={locked}
                    onClick={() => toggleMember(member.userId)}
                    className={cn(
                      'flex items-center gap-2.5 rounded-[10px] border px-3 py-2 text-left transition-colors',
                      checked
                        ? 'border-primary/40 bg-primary-soft/50 text-ink'
                        : 'border-line bg-surface text-ink-secondary hover:bg-hover',
                      locked ? 'cursor-default opacity-85' : 'cursor-pointer',
                    )}
                  >
                    <Avatar
                      alt={member.name}
                      initials={getInitials(member.name)}
                      src={member.avatarUrl ?? undefined}
                      size="sm"
                    />
                    <span className="min-w-0 flex-1 truncate text-[13px] font-medium text-ink">
                      {member.name}
                    </span>
                    {checked && <Check className="h-3.5 w-3.5 shrink-0 text-primary" aria-hidden="true" />}
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </form>
    </Dialog>
  );
}
