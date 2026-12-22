import React, { useCallback, useEffect, useState } from 'react';
import { AlertCircle } from 'lucide-react';
import { useToast } from '../../hooks/useToast';
import { ApiError, apiFetch } from '../../lib/api';
import type { BoardColumn } from '../../types';
import { Button, Checkbox, Dialog, FormField, Input } from '../ui';

interface ColumnFormDialogProps {
  open: boolean;
  onClose: () => void;
  projectId: string;
  column?: BoardColumn | null;
  onSaved: (column: BoardColumn) => void;
}

export function ColumnFormDialog({
  open,
  onClose,
  projectId,
  column = null,
  onSaved,
}: ColumnFormDialogProps) {
  const { showToast } = useToast();
  const isEditing = Boolean(column);

  const [name, setName] = useState('');
  const [isDoneColumn, setIsDoneColumn] = useState(false);
  const [nameError, setNameError] = useState<string | undefined>(undefined);
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!open) return;
    setName(column?.name ?? '');
    setIsDoneColumn(column?.isDoneColumn ?? false);
    setNameError(undefined);
    setFormError(null);
  }, [open, column]);

  const handleClose = useCallback(() => {
    if (submitting) return;
    onClose();
  }, [onClose, submitting]);

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setFormError(null);
    setNameError(undefined);

    const trimmed = name.trim();
    if (!trimmed) {
      setNameError('Enter a column name.');
      return;
    }

    setSubmitting(true);
    try {
      const res = isEditing && column
        ? await apiFetch<{ column: BoardColumn }>(`/api/columns/${column.id}`, {
            method: 'PATCH',
            body: JSON.stringify({ name: trimmed, isDoneColumn }),
          })
        : await apiFetch<{ column: BoardColumn }>(`/api/projects/${projectId}/columns`, {
            method: 'POST',
            body: JSON.stringify({ name: trimmed, isDoneColumn }),
          });

      showToast({
        title: isEditing ? 'Column updated' : 'Column added',
        description: `"${res.column.name}" is ready on your board.`,
        variant: 'success',
      });
      onSaved(res.column);
      onClose();
    } catch (err) {
      if (err instanceof ApiError) {
        setNameError(err.fieldErrors?.name);
        setFormError(err.message);
      } else {
        setFormError('Could not save column. Please try again.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog
      open={open}
      onClose={handleClose}
      title={isEditing ? 'Edit column' : 'Add column'}
      description={
        isEditing
          ? 'Rename this column or update whether its tasks count as complete.'
          : 'Add a new stage to this project board.'
      }
      size="sm"
      footer={
        <>
          <Button variant="outline" onClick={handleClose} disabled={submitting}>
            Cancel
          </Button>
          <Button type="submit" form="column-form" loading={submitting}>
            {isEditing ? 'Save column' : 'Add column'}
          </Button>
        </>
      }
    >
      <form id="column-form" onSubmit={handleSubmit} className="space-y-4">
        {formError && !nameError && (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-[10px] border border-danger/30 bg-danger-soft px-3 py-2.5 text-[13px] text-danger-fg"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{formError}</span>
          </div>
        )}

        <FormField id="column-name" label="Column name" error={nameError} required>
          <Input
            id="column-name"
            placeholder="e.g. Ready for QA"
            value={name}
            maxLength={50}
            hasError={Boolean(nameError)}
            onChange={(event) => {
              setName(event.target.value);
              if (nameError) setNameError(undefined);
            }}
          />
        </FormField>

        <Checkbox
          id="column-is-done"
          checked={isDoneColumn}
          onChange={(event) => setIsDoneColumn(event.target.checked)}
          label="Mark tasks in this column as complete"
          description="Tasks placed here count toward overall project progress."
        />
      </form>
    </Dialog>
  );
}
