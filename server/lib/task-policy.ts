export type TaskPriority = 'low' | 'medium' | 'high' | 'urgent';

export const TASK_PRIORITIES: readonly TaskPriority[] = [
  'low',
  'medium',
  'high',
  'urgent',
] as const;

export const LABEL_COLORS = [
  'indigo',
  'blue',
  'emerald',
  'amber',
  'rose',
  'violet',
  'slate',
] as const;

export type LabelColor = (typeof LABEL_COLORS)[number];

export function getPriorityWeight(priority: TaskPriority): number {
  switch (priority) {
    case 'urgent':
      return 4;
    case 'high':
      return 3;
    case 'medium':
      return 2;
    case 'low':
    default:
      return 1;
  }
}

/**
 * Normalizes a calendar date input (YYYY-MM-DD or ISO timestamp) to a canonical YYYY-MM-DD UTC key
 * so calendar due dates never drift backward/forward across timezone boundaries.
 */
export function toCalendarDateKey(value: Date | string | null | undefined): string | null {
  if (!value) return null;
  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (!trimmed) return null;
    if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
      const [y, m, d] = trimmed.split('-').map(Number);
      const dt = new Date(Date.UTC(y, m - 1, d));
      if (
        dt.getUTCFullYear() === y &&
        dt.getUTCMonth() === m - 1 &&
        dt.getUTCDate() === d
      ) {
        return trimmed;
      }
      return null;
    }
    const parsed = new Date(trimmed);
    if (Number.isNaN(parsed.getTime())) return null;
    return parsed.toISOString().slice(0, 10);
  }
  if (Number.isNaN(value.getTime())) return null;
  return value.toISOString().slice(0, 10);
}

export function getLocalTodayDateKey(now: Date = new Date()): string {
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function addDaysToDateKey(dateKey: string, days: number): string {
  const [y, m, d] = dateKey.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + days));
  return dt.toISOString().slice(0, 10);
}

export function isValidTaskDateRange(
  startDate: Date | string | null | undefined,
  dueDate: Date | string | null | undefined,
): boolean {
  const startKey = toCalendarDateKey(startDate);
  const dueKey = toCalendarDateKey(dueDate);
  if (!startKey || !dueKey) return true;
  return dueKey >= startKey;
}

export type TaskDueState = 'none' | 'completed' | 'overdue' | 'due_today' | 'upcoming' | 'scheduled';

export function getTaskDueState(params: {
  dueDate: Date | string | null | undefined;
  isDoneColumn: boolean;
  todayDateKey?: string;
}): TaskDueState {
  const dueKey = toCalendarDateKey(params.dueDate);
  if (!dueKey) return 'none';
  if (params.isDoneColumn) return 'completed';
  const todayKey = params.todayDateKey ?? getLocalTodayDateKey();
  if (dueKey < todayKey) return 'overdue';
  if (dueKey === todayKey) return 'due_today';
  const upcomingCutoff = addDaysToDateKey(todayKey, 7);
  if (dueKey <= upcomingCutoff) return 'upcoming';
  return 'scheduled';
}

export interface DependencyEdge {
  predecessorTaskId: string;
  successorTaskId: string;
}

/**
 * Returns true if adding `predecessorTaskId -> successorTaskId` (predecessor blocks successor)
 * would create a self-dependency or cycle in the project's dependency DAG.
 */
export function wouldCreateDependencyCycle(
  existingEdges: readonly DependencyEdge[],
  predecessorTaskId: string,
  successorTaskId: string,
): boolean {
  if (predecessorTaskId === successorTaskId) return true;

  // Adding edge P -> S creates a cycle iff P is reachable from S along existing directed edges.
  const adjacency = new Map<string, string[]>();
  for (const edge of existingEdges) {
    const list = adjacency.get(edge.predecessorTaskId);
    if (list) {
      list.push(edge.successorTaskId);
    } else {
      adjacency.set(edge.predecessorTaskId, [edge.successorTaskId]);
    }
  }

  const visited = new Set<string>();
  const queue: string[] = [successorTaskId];

  while (queue.length > 0) {
    const current = queue.shift()!;
    if (current === predecessorTaskId) return true;
    if (visited.has(current)) continue;
    visited.add(current);
    const nextNodes = adjacency.get(current);
    if (nextNodes) {
      for (const next of nextNodes) {
        if (!visited.has(next)) {
          queue.push(next);
        }
      }
    }
  }

  return false;
}

export function computeSubtaskProgress(
  subtasks: readonly { isCompleted: boolean }[],
): { completed: number; total: number; percent: number | null } {
  const total = subtasks.length;
  if (total === 0) return { completed: 0, total: 0, percent: null };
  const completed = subtasks.filter((s) => s.isCompleted).length;
  return {
    completed,
    total,
    percent: Math.round((completed / total) * 100),
  };
}
