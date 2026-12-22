import { useCallback, useEffect, useState } from 'react';
import { apiFetch } from '../../lib/api';
import type { BoardTask, ProjectBoardData, ProjectLabel } from '../../types';
import { LabelManagerDialog } from './LabelManagerDialog';
import { TaskDetailDrawer } from './TaskDetailDrawer';

interface GlobalTaskDrawerProps {
  open: boolean;
  taskId: string | null;
  projectId: string | null;
  onClose: () => void;
  onSelectTask?: (taskId: string, projectId: string) => void;
  onChanged?: () => void;
}

export function GlobalTaskDrawer({
  open,
  taskId,
  projectId,
  onClose,
  onSelectTask,
  onChanged,
}: GlobalTaskDrawerProps) {
  const [boardContext, setBoardContext] = useState<ProjectBoardData | null>(null);
  const [labelManagerOpen, setLabelManagerOpen] = useState(false);

  const loadBoardContext = useCallback(async (pid: string) => {
    try {
      const res = await apiFetch<ProjectBoardData>(`/api/projects/${pid}/board`);
      setBoardContext(res);
    } catch {
      // Fallback: TaskDetailDrawer still loads the task itself cleanly
    }
  }, []);

  useEffect(() => {
    if (!open || !projectId) {
      setLabelManagerOpen(false);
      return;
    }
    if (boardContext?.project.id !== projectId) {
      void loadBoardContext(projectId);
    }
  }, [open, projectId, boardContext?.project.id, loadBoardContext]);

  const handleTaskSynced = useCallback(
    (synced: BoardTask) => {
      setBoardContext((prev) =>
        prev
          ? {
              ...prev,
              tasks: prev.tasks.some((t) => t.id === synced.id)
                ? prev.tasks.map((t) => (t.id === synced.id ? synced : t))
                : [...prev.tasks, synced],
            }
          : prev,
      );
      onChanged?.();
    },
    [onChanged],
  );

  const handleTaskDeleted = useCallback(
    (deletedId: string) => {
      setBoardContext((prev) =>
        prev ? { ...prev, tasks: prev.tasks.filter((t) => t.id !== deletedId) } : prev,
      );
      onChanged?.();
    },
    [onChanged],
  );

  const handleLabelsChanged = useCallback(
    (nextLabels: ProjectLabel[]) => {
      setBoardContext((prev) => (prev ? { ...prev, labels: nextLabels } : prev));
      onChanged?.();
    },
    [onChanged],
  );

  return (
    <>
      <TaskDetailDrawer
        open={open}
        taskId={taskId}
        onClose={onClose}
        columns={boardContext?.columns ?? []}
        members={boardContext?.members ?? []}
        projectLabels={boardContext?.labels ?? []}
        allTasks={boardContext?.tasks ?? []}
        onTaskSynced={handleTaskSynced}
        onTaskDeleted={handleTaskDeleted}
        onSelectTask={(nextId) => {
          if (projectId && onSelectTask) {
            onSelectTask(nextId, projectId);
          }
        }}
        onOpenLabelManager={() => setLabelManagerOpen(true)}
        onBoardRefresh={() => {
          if (projectId) void loadBoardContext(projectId);
          onChanged?.();
        }}
      />

      {boardContext && projectId && (
        <LabelManagerDialog
          open={labelManagerOpen}
          onClose={() => setLabelManagerOpen(false)}
          projectId={projectId}
          labels={boardContext.labels}
          canManage={boardContext.permissions.canModifyTasks}
          onLabelCreated={(created: ProjectLabel) => {
            handleLabelsChanged([...boardContext.labels, created]);
          }}
          onLabelUpdated={(updated: ProjectLabel) => {
            handleLabelsChanged(
              boardContext.labels.map((l) => (l.id === updated.id ? updated : l)),
            );
          }}
          onLabelDeleted={(labelId: string) => {
            handleLabelsChanged(boardContext.labels.filter((l) => l.id !== labelId));
          }}
        />
      )}
    </>
  );
}
