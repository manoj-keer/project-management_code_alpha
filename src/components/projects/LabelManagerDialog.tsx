import React, { useCallback, useEffect, useState } from 'react';
import { AlertCircle, Check, Pencil, Plus, Tag, Trash2, X } from 'lucide-react';
import { useToast } from '../../hooks/useToast';
import { ApiError, apiFetch } from '../../lib/api';
import type { LabelColor, ProjectLabel } from '../../types';
import { cn } from '../../utils/cn';
import { LABEL_COLOR_META, LABEL_COLOR_OPTIONS } from '../../utils/tasks';
import { Button, Dialog, Input } from '../ui';

interface LabelManagerDialogProps {
  open: boolean;
  onClose: () => void;
  projectId: string;
  labels: ProjectLabel[];
  canManage: boolean;
  onLabelCreated: (label: ProjectLabel) => void;
  onLabelUpdated: (label: ProjectLabel) => void;
  onLabelDeleted: (labelId: string) => void;
}

export function LabelManagerDialog({
  open,
  onClose,
  projectId,
  labels,
  canManage,
  onLabelCreated,
  onLabelUpdated,
  onLabelDeleted,
}: LabelManagerDialogProps) {
  const { showToast } = useToast();

  const [newName, setNewName] = useState('');
  const [newColor, setNewColor] = useState<LabelColor>('indigo');
  const [createError, setCreateError] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState('');
  const [editColor, setEditColor] = useState<LabelColor>('indigo');
  const [editError, setEditError] = useState<string | null>(null);
  const [savingEdit, setSavingEdit] = useState(false);

  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setNewName('');
    setNewColor('indigo');
    setCreateError(null);
    setEditingId(null);
    setEditError(null);
    setConfirmDeleteId(null);
  }, [open]);

  const handleClose = useCallback(() => {
    if (creating || savingEdit || deletingId) return;
    onClose();
  }, [creating, savingEdit, deletingId, onClose]);

  const handleCreate = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!canManage) return;
    const trimmed = newName.trim();
    if (!trimmed) {
      setCreateError('Enter a label name.');
      return;
    }

    setCreateError(null);
    setCreating(true);
    try {
      const res = await apiFetch<{ label: ProjectLabel }>(`/api/projects/${projectId}/labels`, {
        method: 'POST',
        body: JSON.stringify({ name: trimmed, color: newColor }),
      });
      onLabelCreated(res.label);
      setNewName('');
      showToast({
        title: 'Label created',
        description: `"${res.label.name}" is now available on this project.`,
        variant: 'success',
      });
    } catch (err) {
      setCreateError(err instanceof ApiError ? err.message : 'Could not create label.');
    } finally {
      setCreating(false);
    }
  };

  const startEditing = (label: ProjectLabel) => {
    setEditingId(label.id);
    setEditName(label.name);
    setEditColor(label.color);
    setEditError(null);
    setConfirmDeleteId(null);
  };

  const handleSaveEdit = async (labelId: string) => {
    const trimmed = editName.trim();
    if (!trimmed) {
      setEditError('Label name cannot be empty.');
      return;
    }

    setEditError(null);
    setSavingEdit(true);
    try {
      const res = await apiFetch<{ label: ProjectLabel }>(`/api/labels/${labelId}`, {
        method: 'PATCH',
        body: JSON.stringify({ name: trimmed, color: editColor }),
      });
      onLabelUpdated(res.label);
      setEditingId(null);
      showToast({
        title: 'Label updated',
        description: `"${res.label.name}" saved.`,
        variant: 'success',
      });
    } catch (err) {
      setEditError(err instanceof ApiError ? err.message : 'Could not update label.');
    } finally {
      setSavingEdit(false);
    }
  };

  const handleDelete = async (label: ProjectLabel) => {
    setDeletingId(label.id);
    try {
      await apiFetch(`/api/labels/${label.id}`, { method: 'DELETE' });
      onLabelDeleted(label.id);
      setConfirmDeleteId(null);
      showToast({
        title: 'Label deleted',
        description: `"${label.name}" was removed from this project.`,
        variant: 'info',
      });
    } catch (err) {
      setEditError(err instanceof ApiError ? err.message : 'Could not delete label.');
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <Dialog
      open={open}
      onClose={handleClose}
      title="Project labels"
      description="Create and organize labels scoped to this project."
      size="md"
      footer={
        <Button variant="outline" onClick={handleClose} disabled={creating || savingEdit || Boolean(deletingId)}>
          Done
        </Button>
      }
    >
      <div className="space-y-5">
        {canManage && (
          <form onSubmit={handleCreate} className="space-y-3 rounded-[10px] border border-line bg-canvas/50 p-3.5">
            <p className="text-[13px] font-medium text-ink">Create label</p>
            {createError && (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-[8px] border border-danger/30 bg-danger-soft px-3 py-2 text-[12px] text-danger-fg"
              >
                <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>{createError}</span>
              </div>
            )}
            <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
              <div className="flex-1">
                <Input
                  aria-label="New label name"
                  placeholder="e.g. Frontend, Urgent Bug, QA"
                  value={newName}
                  maxLength={32}
                  onChange={(event) => {
                    setNewName(event.target.value);
                    if (createError) setCreateError(null);
                  }}
                />
              </div>
              <Button type="submit" size="md" loading={creating}>
                <Plus className="h-4 w-4" aria-hidden="true" />
                <span>Add label</span>
              </Button>
            </div>
            <div className="flex flex-wrap items-center gap-2 pt-0.5">
              <span className="text-[12px] text-ink-secondary">Color:</span>
              {LABEL_COLOR_OPTIONS.map((color) => {
                const meta = LABEL_COLOR_META[color];
                const selected = newColor === color;
                return (
                  <button
                    key={color}
                    type="button"
                    aria-label={`Select ${meta.label} color`}
                    aria-pressed={selected}
                    onClick={() => setNewColor(color)}
                    className={cn(
                      'inline-flex h-6 w-6 items-center justify-center rounded-full border transition-transform cursor-pointer',
                      selected
                        ? `border-ink scale-110 ring-2 ${meta.ringClass}`
                        : 'border-line hover:scale-105',
                    )}
                  >
                    <span className={cn('h-3.5 w-3.5 rounded-full', meta.dotClass)} />
                  </button>
                );
              })}
            </div>
          </form>
        )}

        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <h3 className="text-[13px] font-medium text-ink">
              Existing labels ({labels.length})
            </h3>
          </div>

          {editError && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-[8px] border border-danger/30 bg-danger-soft px-3 py-2 text-[12px] text-danger-fg"
            >
              <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>{editError}</span>
            </div>
          )}

          {labels.length === 0 ? (
            <div className="flex flex-col items-center justify-center rounded-[10px] border border-dashed border-line px-4 py-8 text-center">
              <Tag className="h-5 w-5 text-ink-secondary/70" aria-hidden="true" />
              <p className="mt-2 text-[13px] font-medium text-ink">No labels yet</p>
              <p className="mt-0.5 text-[12px] text-ink-secondary">
                Create project labels to categorize tasks and filter the board.
              </p>
            </div>
          ) : (
            <ul className="divide-y divide-line rounded-[10px] border border-line bg-surface">
              {labels.map((label) => {
                const meta = LABEL_COLOR_META[label.color] ?? LABEL_COLOR_META.indigo;
                const isEditing = editingId === label.id;
                const isConfirmingDelete = confirmDeleteId === label.id;

                return (
                  <li key={label.id} className="px-3.5 py-2.5">
                    {isEditing ? (
                      <div className="space-y-2.5">
                        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                          <Input
                            aria-label={`Edit label ${label.name}`}
                            value={editName}
                            maxLength={32}
                            onChange={(event) => {
                              setEditName(event.target.value);
                              if (editError) setEditError(null);
                            }}
                          />
                          <div className="flex items-center gap-1.5">
                            <Button
                              type="button"
                              size="sm"
                              loading={savingEdit}
                              onClick={() => void handleSaveEdit(label.id)}
                            >
                              <Check className="h-3.5 w-3.5" aria-hidden="true" />
                              <span>Save</span>
                            </Button>
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              disabled={savingEdit}
                              onClick={() => {
                                setEditingId(null);
                                setEditError(null);
                              }}
                            >
                              <X className="h-3.5 w-3.5" aria-hidden="true" />
                            </Button>
                          </div>
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                          {LABEL_COLOR_OPTIONS.map((color) => {
                            const cMeta = LABEL_COLOR_META[color];
                            const selected = editColor === color;
                            return (
                              <button
                                key={color}
                                type="button"
                                aria-label={`Set ${cMeta.label} color`}
                                aria-pressed={selected}
                                onClick={() => setEditColor(color)}
                                className={cn(
                                  'inline-flex h-5 w-5 items-center justify-center rounded-full border cursor-pointer',
                                  selected
                                    ? `border-ink ring-2 ${cMeta.ringClass}`
                                    : 'border-line',
                                )}
                              >
                                <span className={cn('h-3 w-3 rounded-full', cMeta.dotClass)} />
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    ) : (
                      <div className="flex items-center justify-between gap-3">
                        <span
                          className={cn(
                            'inline-flex items-center gap-1.5 rounded-[6px] border px-2 py-0.5 text-[12px] font-medium',
                            meta.chipClass,
                          )}
                        >
                          <span className={cn('h-1.5 w-1.5 rounded-full', meta.dotClass)} />
                          <span>{label.name}</span>
                        </span>

                        {canManage && (
                          <div className="flex items-center gap-1">
                            {isConfirmingDelete ? (
                              <>
                                <Button
                                  type="button"
                                  variant="danger"
                                  size="sm"
                                  loading={deletingId === label.id}
                                  onClick={() => void handleDelete(label)}
                                >
                                  Delete
                                </Button>
                                <Button
                                  type="button"
                                  variant="ghost"
                                  size="sm"
                                  disabled={deletingId === label.id}
                                  onClick={() => setConfirmDeleteId(null)}
                                >
                                  Keep
                                </Button>
                              </>
                            ) : (
                              <>
                                <button
                                  type="button"
                                  aria-label={`Edit ${label.name}`}
                                  onClick={() => startEditing(label)}
                                  className="inline-flex h-7 w-7 items-center justify-center rounded-[6px] text-ink-secondary hover:bg-hover hover:text-ink cursor-pointer"
                                >
                                  <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                                </button>
                                <button
                                  type="button"
                                  aria-label={`Delete ${label.name}`}
                                  onClick={() => {
                                    setConfirmDeleteId(label.id);
                                    setEditingId(null);
                                  }}
                                  className="inline-flex h-7 w-7 items-center justify-center rounded-[6px] text-ink-secondary hover:bg-danger-soft hover:text-danger-fg cursor-pointer"
                                >
                                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                                </button>
                              </>
                            )}
                          </div>
                        )}
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </div>
    </Dialog>
  );
}
