import React, { useCallback, useState } from 'react';
import { AlertCircle } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../hooks/useToast';
import { ApiError } from '../../lib/api';
import { Button, Dialog, FormField, Input, Textarea } from '../ui';

interface CreateWorkspaceDialogProps {
  open: boolean;
  onClose: () => void;
  onCreated?: () => void;
}

export function CreateWorkspaceDialog({ open, onClose, onCreated }: CreateWorkspaceDialogProps) {
  const { createWorkspace } = useAuth();
  const { showToast } = useToast();
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [nameError, setNameError] = useState<string | undefined>(undefined);
  const [submitting, setSubmitting] = useState(false);

  const handleClose = useCallback(() => {
    if (submitting) return;
    setName('');
    setDescription('');
    setError(null);
    setNameError(undefined);
    onClose();
  }, [onClose, submitting]);

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);
    setNameError(undefined);

    const trimmedName = name.trim();
    if (trimmedName.length < 2) {
      setNameError('Workspace name must be at least 2 characters.');
      return;
    }

    setSubmitting(true);
    try {
      const workspace = await createWorkspace({
        name: trimmedName,
        description: description.trim() || null,
      });
      showToast({
        title: 'Workspace created',
        description: `${workspace.name} is now your active workspace.`,
        variant: 'success',
      });
      setName('');
      setDescription('');
      onCreated?.();
      onClose();
    } catch (err) {
      if (err instanceof ApiError) {
        setNameError(err.fieldErrors?.name);
        setError(err.message);
      } else {
        setError('Could not create workspace. Please try again.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog
      open={open}
      onClose={handleClose}
      title="Create workspace"
      description="Start a shared space for your team to collaborate on projects and tasks."
      size="sm"
      footer={
        <>
          <Button variant="outline" onClick={handleClose} disabled={submitting}>
            Cancel
          </Button>
          <Button type="submit" form="create-workspace-form" loading={submitting}>
            Create workspace
          </Button>
        </>
      }
    >
      <form id="create-workspace-form" onSubmit={handleSubmit} className="space-y-4">
        {error && !nameError && (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-[10px] border border-danger/30 bg-danger-soft px-3 py-2.5 text-[13px] text-danger-fg"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{error}</span>
          </div>
        )}

        <FormField id="workspace-name" label="Workspace name" error={nameError} required>
          <Input
            id="workspace-name"
            placeholder="e.g. Acme Product Team"
            value={name}
            maxLength={80}
            hasError={Boolean(nameError)}
            onChange={(event) => {
              setName(event.target.value);
              if (nameError) setNameError(undefined);
            }}
          />
        </FormField>

        <FormField
          id="workspace-description"
          label="Description"
          hint="Optional short note about what your team is working on."
        >
          <Textarea
            id="workspace-description"
            rows={3}
            placeholder="Product design and engineering"
            value={description}
            maxLength={280}
            onChange={(event) => setDescription(event.target.value)}
          />
        </FormField>
      </form>
    </Dialog>
  );
}
