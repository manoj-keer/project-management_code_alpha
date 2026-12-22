import type { WorkspaceRole } from './auth-policy.ts';

export type ProjectStatus = 'active' | 'on_hold' | 'completed' | 'archived';

export const PROJECT_STATUSES: readonly ProjectStatus[] = [
  'active',
  'on_hold',
  'completed',
  'archived',
] as const;

export type ProjectColor =
  | 'indigo'
  | 'blue'
  | 'emerald'
  | 'amber'
  | 'rose'
  | 'violet'
  | 'slate';

export const PROJECT_COLORS: readonly ProjectColor[] = [
  'indigo',
  'blue',
  'emerald',
  'amber',
  'rose',
  'violet',
  'slate',
] as const;

export interface DefaultColumnDefinition {
  name: string;
  position: number;
  isDoneColumn: boolean;
}

export const DEFAULT_BOARD_COLUMNS: readonly DefaultColumnDefinition[] = [
  { name: 'To Do', position: 0, isDoneColumn: false },
  { name: 'In Progress', position: 1, isDoneColumn: false },
  { name: 'In Review', position: 2, isDoneColumn: false },
  { name: 'Done', position: 3, isDoneColumn: true },
] as const;

export function canCreateProject(workspaceRole: WorkspaceRole): boolean {
  return workspaceRole === 'owner' || workspaceRole === 'admin' || workspaceRole === 'member';
}

export function canViewProject(params: {
  workspaceRole: WorkspaceRole;
  isProjectOwner: boolean;
  isProjectMember: boolean;
}): boolean {
  return (
    params.workspaceRole === 'owner' ||
    params.workspaceRole === 'admin' ||
    params.isProjectOwner ||
    params.isProjectMember
  );
}

export function canUpdateProject(params: {
  workspaceRole: WorkspaceRole;
  isProjectOwner: boolean;
}): boolean {
  return params.workspaceRole === 'owner' || params.workspaceRole === 'admin' || params.isProjectOwner;
}

export function canDeleteProject(params: {
  workspaceRole: WorkspaceRole;
  isProjectOwner: boolean;
}): boolean {
  return params.workspaceRole === 'owner' || params.workspaceRole === 'admin' || params.isProjectOwner;
}

export function canManageProjectMembers(params: {
  workspaceRole: WorkspaceRole;
  isProjectOwner: boolean;
}): boolean {
  return params.workspaceRole === 'owner' || params.workspaceRole === 'admin' || params.isProjectOwner;
}

export function canManageBoardColumns(params: {
  workspaceRole: WorkspaceRole;
  isProjectOwner: boolean;
}): boolean {
  return params.workspaceRole === 'owner' || params.workspaceRole === 'admin' || params.isProjectOwner;
}

export function canModifyBoardTasks(params: {
  workspaceRole: WorkspaceRole;
  isProjectOwner: boolean;
  isProjectMember: boolean;
}): boolean {
  return (
    params.workspaceRole === 'owner' ||
    params.workspaceRole === 'admin' ||
    params.isProjectOwner ||
    params.isProjectMember
  );
}

export function computeProjectProgress(totalTasks: number, doneTasks: number): number | null {
  if (totalTasks <= 0) return null;
  const boundedDone = Math.max(0, Math.min(doneTasks, totalTasks));
  return Math.round((boundedDone / totalTasks) * 100);
}

export function reorderIds(ids: string[], activeId: string, targetIndex: number): string[] {
  const withoutActive = ids.filter((id) => id !== activeId);
  if (withoutActive.length === ids.length) return [...ids];
  const clampedIndex = Math.max(0, Math.min(targetIndex, withoutActive.length));
  return [
    ...withoutActive.slice(0, clampedIndex),
    activeId,
    ...withoutActive.slice(clampedIndex),
  ];
}
