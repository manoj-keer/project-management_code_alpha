import { and, asc, desc, eq, ilike, inArray, or, sql } from 'drizzle-orm';
import { db } from '../../src/db/index.ts';
import {
  boardColumns,
  labels,
  projectMembers,
  projectMilestones,
  projects,
  savedViews,
  taskAssignees,
  taskDependencies,
  tasks,
  users,
  workspaceMembers,
  workspaces,
} from '../../src/db/schema.ts';
import type { WorkspaceRole } from '../lib/auth-policy.ts';
import { AppError, isPgErrorCode } from '../lib/errors.ts';
import {
  buildCompletionTimeSeries,
  clampPagination,
  classifyTaskForMyTasks,
  computeCompletionPercent,
  resolveAnalyticsDateRange,
  type MyTaskViewTab,
} from '../lib/productivity-policy.ts';
import {
  canModifyBoardTasks,
  canUpdateProject,
  canViewProject,
  type ProjectColor,
  type ProjectStatus,
} from '../lib/project-policy.ts';
import {
  addDaysToDateKey,
  getLocalTodayDateKey,
  getPriorityWeight,
  toCalendarDateKey,
  type TaskPriority,
} from '../lib/task-policy.ts';
import { resolveProjectAccess } from './projectAccess.ts';
import { hydrateTasksForBoard, normalizeCalendarTimestamp, type RawTaskRow } from './taskService.ts';

function escapeLikePattern(value: string): string {
  return value.replace(/[%_\\]/g, '\\$&');
}

interface AccessibleProjectInfo {
  id: string;
  workspaceId: string;
  workspaceName: string;
  workspaceRole: WorkspaceRole;
  name: string;
  description: string | null;
  ownerId: string | null;
  status: ProjectStatus;
  color: ProjectColor;
  startDate: Date | null;
  dueDate: Date | null;
  canModifyTasks: boolean;
}

async function getAccessibleProjectsForUser(
  userId: string,
  workspaceIdFilter?: string,
): Promise<{
  workspaces: Array<{ id: string; name: string; role: WorkspaceRole }>;
  projects: AccessibleProjectInfo[];
}> {
  const wsRows = await db
    .select({
      workspaceId: workspaces.id,
      workspaceName: workspaces.name,
      role: workspaceMembers.role,
    })
    .from(workspaceMembers)
    .innerJoin(workspaces, eq(workspaceMembers.workspaceId, workspaces.id))
    .where(
      workspaceIdFilter
        ? and(eq(workspaceMembers.userId, userId), eq(workspaces.id, workspaceIdFilter))
        : eq(workspaceMembers.userId, userId),
    )
    .orderBy(asc(workspaces.name));

  if (workspaceIdFilter && wsRows.length === 0) {
    throw new AppError(403, 'You do not have access to this workspace.', 'WORKSPACE_FORBIDDEN');
  }

  if (wsRows.length === 0) {
    return { workspaces: [], projects: [] };
  }

  const wsMap = new Map(wsRows.map((w) => [w.workspaceId, w]));
  const wsIds = wsRows.map((w) => w.workspaceId);

  const [projectRows, membershipRows] = await Promise.all([
    db
      .select({
        id: projects.id,
        workspaceId: projects.workspaceId,
        name: projects.name,
        description: projects.description,
        ownerId: projects.ownerId,
        status: projects.status,
        color: projects.color,
        startDate: projects.startDate,
        dueDate: projects.dueDate,
      })
      .from(projects)
      .where(inArray(projects.workspaceId, wsIds))
      .orderBy(asc(projects.name)),
    db
      .select({ projectId: projectMembers.projectId })
      .from(projectMembers)
      .where(eq(projectMembers.userId, userId)),
  ]);

  const memberProjectSet = new Set(membershipRows.map((r) => r.projectId));

  const accessibleProjects: AccessibleProjectInfo[] = [];
  for (const p of projectRows) {
    const ws = wsMap.get(p.workspaceId);
    if (!ws) continue;
    const isProjectOwner = p.ownerId === userId;
    const isProjectMember = memberProjectSet.has(p.id);
    if (!canViewProject({ workspaceRole: ws.role, isProjectOwner, isProjectMember })) {
      continue;
    }
    accessibleProjects.push({
      id: p.id,
      workspaceId: p.workspaceId,
      workspaceName: ws.workspaceName,
      workspaceRole: ws.role,
      name: p.name,
      description: p.description,
      ownerId: p.ownerId,
      status: p.status,
      color: p.color as ProjectColor,
      startDate: p.startDate,
      dueDate: p.dueDate,
      canModifyTasks: canModifyBoardTasks({
        workspaceRole: ws.role,
        isProjectOwner,
        isProjectMember,
      }),
    });
  }

  return {
    workspaces: wsRows.map((w) => ({
      id: w.workspaceId,
      name: w.workspaceName,
      role: w.role,
    })),
    projects: accessibleProjects,
  };
}

async function getColumnsForProjects(projectIds: string[]) {
  if (projectIds.length === 0) return [];
  return db
    .select({
      id: boardColumns.id,
      projectId: boardColumns.projectId,
      name: boardColumns.name,
      position: boardColumns.position,
      isDoneColumn: boardColumns.isDoneColumn,
    })
    .from(boardColumns)
    .where(inArray(boardColumns.projectId, projectIds))
    .orderBy(asc(boardColumns.position), asc(boardColumns.createdAt));
}

async function hydrateContextualTasks(params: {
  rawTasks: RawTaskRow[];
  projectMap: Map<string, AccessibleProjectInfo>;
  columnMap: Map<string, { id: string; projectId: string; name: string; position: number; isDoneColumn: boolean }>;
  columnsByProject: Map<string, Array<{ id: string; name: string; position: number; isDoneColumn: boolean }>>;
}) {
  if (params.rawTasks.length === 0) return [];
  const hydrated = await hydrateTasksForBoard(params.rawTasks[0].projectId, params.rawTasks);

  return hydrated.map((task) => {
    const project = params.projectMap.get(task.projectId);
    const col = params.columnMap.get(task.columnId);
    return {
      ...task,
      workspaceId: project?.workspaceId ?? null,
      workspaceName: project?.workspaceName ?? null,
      projectName: project?.name ?? 'Project',
      projectColor: project?.color ?? ('indigo' as ProjectColor),
      columnName: col?.name ?? 'Unknown',
      isDoneColumn: col?.isDoneColumn ?? false,
      canModify: project?.canModifyTasks ?? false,
      projectColumns: params.columnsByProject.get(task.projectId) ?? [],
    };
  });
}

export async function getMyTasks(
  actorUserId: string,
  input: {
    workspaceId?: string;
    view: MyTaskViewTab;
    projectId?: string;
    status?: string;
    priority?: TaskPriority;
    labelName?: string;
    dueFrom?: string;
    dueTo?: string;
    search?: string;
    sortBy: 'due_date' | 'priority' | 'created_at' | 'updated_at' | 'title';
    sortDir: 'asc' | 'desc';
    page: number;
    pageSize: number;
    today?: string;
  },
) {
  const todayKey = input.today ?? getLocalTodayDateKey();
  const { workspaces: accessibleWorkspaces, projects: accessibleProjects } =
    await getAccessibleProjectsForUser(actorUserId, input.workspaceId);

  if (accessibleProjects.length === 0) {
    return {
      tasks: [],
      countsByView: {
        assigned: 0,
        created: 0,
        due_today: 0,
        upcoming: 0,
        overdue: 0,
        completed: 0,
      },
      workspaces: accessibleWorkspaces,
      projects: [],
      availableStatuses: [],
      availableLabels: [],
      pagination: { page: 1, pageSize: input.pageSize, total: 0, totalPages: 1 },
    };
  }

  const projectMap = new Map(accessibleProjects.map((p) => [p.id, p]));
  const projectIds = accessibleProjects.map((p) => p.id);

  // Fetch tasks in accessible projects where user is assigned OR creator
  const assignedTaskRows = await db
    .select({ taskId: taskAssignees.taskId })
    .from(taskAssignees)
    .where(eq(taskAssignees.userId, actorUserId));
  const assignedTaskIdSet = new Set(assignedTaskRows.map((r) => r.taskId));
  const assignedTaskIds = Array.from(assignedTaskIdSet);

  const [rawTasks, columnRows] = await Promise.all([
    db
      .select()
      .from(tasks)
      .where(
        and(
          inArray(tasks.projectId, projectIds),
          or(
            eq(tasks.createdById, actorUserId),
            eq(tasks.assigneeId, actorUserId),
            assignedTaskIds.length > 0 ? inArray(tasks.id, assignedTaskIds) : sql`false`,
          ),
        ),
      ),
    getColumnsForProjects(projectIds),
  ]);

  const columnMap = new Map(columnRows.map((c) => [c.id, c]));
  const columnsByProject = new Map<
    string,
    Array<{ id: string; name: string; position: number; isDoneColumn: boolean }>
  >();
  const statusNameSet = new Set<string>();

  for (const col of columnRows) {
    const list = columnsByProject.get(col.projectId) ?? [];
    list.push({
      id: col.id,
      name: col.name,
      position: col.position,
      isDoneColumn: col.isDoneColumn,
    });
    columnsByProject.set(col.projectId, list);
    statusNameSet.add(col.name);
  }

  const contextualTasks = await hydrateContextualTasks({
    rawTasks,
    projectMap,
    columnMap,
    columnsByProject,
  });

  const labelSet = new Set<string>();
  const countsByView: Record<MyTaskViewTab, number> = {
    assigned: 0,
    created: 0,
    due_today: 0,
    upcoming: 0,
    overdue: 0,
    completed: 0,
  };

  const classifiedTasks = contextualTasks.map((t) => {
    for (const lbl of t.labels) labelSet.add(lbl.name);
    const isAssigned =
      t.assigneeId === actorUserId || t.assignees.some((a) => a.id === actorUserId);
    const isCreated = t.createdById === actorUserId;
    const dueKey = toCalendarDateKey(t.dueDate);
    const flags = classifyTaskForMyTasks({
      isAssignedToUser: isAssigned,
      isCreatedByUser: isCreated,
      isDoneColumn: t.isDoneColumn,
      dueKey,
      todayKey,
    });
    if (flags.assigned) countsByView.assigned += 1;
    if (flags.created) countsByView.created += 1;
    if (flags.due_today) countsByView.due_today += 1;
    if (flags.upcoming) countsByView.upcoming += 1;
    if (flags.overdue) countsByView.overdue += 1;
    if (flags.completed) countsByView.completed += 1;

    return { task: t, flags, dueKey };
  });

  const needle = input.search?.toLowerCase();
  const numericSearch = needle?.startsWith('#') ? Number(needle.slice(1)) : Number(needle);

  const filtered = classifiedTasks
    .filter(({ task, flags, dueKey }) => {
      if (!flags[input.view]) return false;
      if (input.projectId && task.projectId !== input.projectId) return false;
      if (input.priority && task.priority !== input.priority) return false;
      if (input.status) {
        if (input.status === 'active' && task.isDoneColumn) return false;
        else if (input.status === 'completed' && !task.isDoneColumn) return false;
        else if (
          input.status !== 'active' &&
          input.status !== 'completed' &&
          task.columnName.toLowerCase() !== input.status.toLowerCase()
        ) {
          return false;
        }
      }
      if (
        input.labelName &&
        !task.labels.some((l) => l.name.toLowerCase() === input.labelName!.toLowerCase())
      ) {
        return false;
      }
      if (input.dueFrom && (!dueKey || dueKey < input.dueFrom)) return false;
      if (input.dueTo && (!dueKey || dueKey > input.dueTo)) return false;
      if (needle) {
        const titleMatch = task.title.toLowerCase().includes(needle);
        const descMatch = task.description?.toLowerCase().includes(needle) ?? false;
        const projMatch = task.projectName.toLowerCase().includes(needle);
        const numMatch =
          Number.isInteger(numericSearch) && numericSearch > 0 && task.taskNumber === numericSearch;
        if (!titleMatch && !descMatch && !projMatch && !numMatch) return false;
      }
      return true;
    })
    .map((entry) => entry.task);

  filtered.sort((a, b) => {
    const dir = input.sortDir === 'desc' ? -1 : 1;
    switch (input.sortBy) {
      case 'priority': {
        const diff = (getPriorityWeight(a.priority) - getPriorityWeight(b.priority)) * dir;
        return diff !== 0 ? diff : a.title.localeCompare(b.title);
      }
      case 'title':
        return a.title.localeCompare(b.title) * dir;
      case 'created_at':
        return (a.createdAt.getTime() - b.createdAt.getTime()) * dir;
      case 'updated_at':
        return (a.updatedAt.getTime() - b.updatedAt.getTime()) * dir;
      case 'due_date':
      default: {
        const aKey = toCalendarDateKey(a.dueDate);
        const bKey = toCalendarDateKey(b.dueDate);
        if (aKey && bKey) {
          if (aKey !== bKey) return aKey.localeCompare(bKey) * dir;
          return (getPriorityWeight(b.priority) - getPriorityWeight(a.priority));
        }
        if (aKey) return -1;
        if (bKey) return 1;
        return b.updatedAt.getTime() - a.updatedAt.getTime();
      }
    }
  });

  const { page, pageSize, offset } = clampPagination({
    page: input.page,
    pageSize: input.pageSize,
    defaultPageSize: 20,
    maxPageSize: 100,
  });
  const total = filtered.length;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const safePage = Math.min(page, totalPages);
  const safeOffset = (safePage - 1) * pageSize;

  return {
    tasks: filtered.slice(safeOffset, safeOffset + pageSize),
    countsByView,
    workspaces: accessibleWorkspaces,
    projects: accessibleProjects.map((p) => ({
      id: p.id,
      name: p.name,
      color: p.color,
      workspaceId: p.workspaceId,
      workspaceName: p.workspaceName,
    })),
    availableStatuses: Array.from(statusNameSet).sort((a, b) => a.localeCompare(b)),
    availableLabels: Array.from(labelSet).sort((a, b) => a.localeCompare(b)),
    pagination: {
      page: safePage,
      pageSize,
      total,
      totalPages,
    },
  };
}

export async function getCalendarTasks(
  actorUserId: string,
  input: {
    workspaceId: string;
    startDate: string;
    endDate: string;
    projectId?: string;
    status?: string;
    priority?: TaskPriority;
    assigneeId?: string;
    today?: string;
  },
) {
  if (input.endDate < input.startDate) {
    throw new AppError(400, 'Calendar end date must be on or after start date.', 'INVALID_DATE_RANGE');
  }

  const startMs = Date.parse(`${input.startDate}T00:00:00.000Z`);
  const endMs = Date.parse(`${input.endDate}T00:00:00.000Z`);
  if ((endMs - startMs) / 86_400_000 > 62) {
    throw new AppError(400, 'Calendar query range cannot exceed 62 days.', 'RANGE_TOO_LARGE');
  }

  const { projects: accessibleProjects } = await getAccessibleProjectsForUser(
    actorUserId,
    input.workspaceId,
  );

  const memberRows = await db
    .select({
      userId: users.id,
      name: users.name,
      email: users.email,
      avatarUrl: users.avatarUrl,
    })
    .from(workspaceMembers)
    .innerJoin(users, eq(workspaceMembers.userId, users.id))
    .where(eq(workspaceMembers.workspaceId, input.workspaceId))
    .orderBy(asc(users.name));

  if (accessibleProjects.length === 0) {
    return {
      scheduledTasks: [],
      unscheduledTasks: [],
      unscheduledTotalCount: 0,
      milestones: [],
      projects: [],
      members: memberRows,
      availableStatuses: [],
    };
  }

  if (input.projectId && !accessibleProjects.some((p) => p.id === input.projectId)) {
    throw new AppError(403, 'You do not have access to this project.', 'PROJECT_FORBIDDEN');
  }

  const targetProjectIds = input.projectId
    ? [input.projectId]
    : accessibleProjects.map((p) => p.id);

  const projectMap = new Map(accessibleProjects.map((p) => [p.id, p]));

  const [rawTasks, columnRows, milestoneRows] = await Promise.all([
    db.select().from(tasks).where(inArray(tasks.projectId, targetProjectIds)),
    getColumnsForProjects(targetProjectIds),
    db
      .select()
      .from(projectMilestones)
      .where(inArray(projectMilestones.projectId, targetProjectIds))
      .orderBy(asc(projectMilestones.targetDate)),
  ]);

  const columnMap = new Map(columnRows.map((c) => [c.id, c]));
  const columnsByProject = new Map<
    string,
    Array<{ id: string; name: string; position: number; isDoneColumn: boolean }>
  >();
  const statusSet = new Set<string>();
  for (const col of columnRows) {
    const list = columnsByProject.get(col.projectId) ?? [];
    list.push({ id: col.id, name: col.name, position: col.position, isDoneColumn: col.isDoneColumn });
    columnsByProject.set(col.projectId, list);
    statusSet.add(col.name);
  }

  const contextual = await hydrateContextualTasks({
    rawTasks,
    projectMap,
    columnMap,
    columnsByProject,
  });

  const filtered = contextual.filter((t) => {
    if (input.priority && t.priority !== input.priority) return false;
    if (input.status) {
      if (input.status === 'active' && t.isDoneColumn) return false;
      else if (input.status === 'completed' && !t.isDoneColumn) return false;
      else if (
        input.status !== 'active' &&
        input.status !== 'completed' &&
        t.columnName.toLowerCase() !== input.status.toLowerCase()
      ) {
        return false;
      }
    }
    if (
      input.assigneeId &&
      t.assigneeId !== input.assigneeId &&
      !t.assignees.some((a) => a.id === input.assigneeId)
    ) {
      return false;
    }
    return true;
  });

  const scheduledTasks = filtered
    .filter((t) => {
      const key = toCalendarDateKey(t.dueDate);
      return key !== null && key >= input.startDate && key <= input.endDate;
    })
    .sort((a, b) => {
      const ak = toCalendarDateKey(a.dueDate) ?? '';
      const bk = toCalendarDateKey(b.dueDate) ?? '';
      if (ak !== bk) return ak.localeCompare(bk);
      return getPriorityWeight(b.priority) - getPriorityWeight(a.priority);
    });

  const allUnscheduled = filtered
    .filter((t) => !toCalendarDateKey(t.dueDate))
    .sort((a, b) => {
      if (a.isDoneColumn !== b.isDoneColumn) return a.isDoneColumn ? 1 : -1;
      const pDiff = getPriorityWeight(b.priority) - getPriorityWeight(a.priority);
      return pDiff !== 0 ? pDiff : b.updatedAt.getTime() - a.updatedAt.getTime();
    });

  const milestonesInWindow = milestoneRows
    .filter((m) => {
      const key = toCalendarDateKey(m.targetDate);
      return key !== null && key >= input.startDate && key <= input.endDate;
    })
    .map((m) => ({
      id: m.id,
      projectId: m.projectId,
      projectName: projectMap.get(m.projectId)?.name ?? 'Project',
      projectColor: projectMap.get(m.projectId)?.color ?? ('indigo' as ProjectColor),
      title: m.title,
      targetDate: m.targetDate,
      isCompleted: m.isCompleted,
    }));

  return {
    scheduledTasks,
    unscheduledTasks: allUnscheduled.slice(0, 100),
    unscheduledTotalCount: allUnscheduled.length,
    milestones: milestonesInWindow,
    projects: accessibleProjects.map((p) => ({
      id: p.id,
      name: p.name,
      color: p.color,
      status: p.status,
    })),
    members: memberRows,
    availableStatuses: Array.from(statusSet).sort((a, b) => a.localeCompare(b)),
  };
}

export async function getProjectTaskList(
  projectId: string,
  actorUserId: string,
  input: {
    search?: string;
    columnId?: string;
    priority?: TaskPriority;
    assigneeId?: string;
    labelId?: string;
    dueState: 'all' | 'overdue' | 'upcoming' | 'no_due_date';
    sortBy: 'position' | 'task_number' | 'title' | 'status' | 'priority' | 'due_date' | 'updated_at';
    sortDir: 'asc' | 'desc';
    page: number;
    pageSize: number;
    today?: string;
  },
) {
  const ctx = await resolveProjectAccess(projectId, actorUserId);
  if (!canViewProject(ctx)) {
    throw new AppError(403, 'You do not have access to this project.', 'PROJECT_FORBIDDEN');
  }

  const todayKey = input.today ?? getLocalTodayDateKey();
  const upcomingCutoff = addDaysToDateKey(todayKey, 7);

  const [columnRows, rawTasks, projectLabels, memberRows] = await Promise.all([
    db
      .select()
      .from(boardColumns)
      .where(eq(boardColumns.projectId, projectId))
      .orderBy(asc(boardColumns.position), asc(boardColumns.createdAt)),
    db.select().from(tasks).where(eq(tasks.projectId, projectId)),
    db.select().from(labels).where(eq(labels.projectId, projectId)).orderBy(asc(labels.name)),
    db
      .select({
        id: projectMembers.id,
        userId: users.id,
        name: users.name,
        email: users.email,
        avatarUrl: users.avatarUrl,
      })
      .from(projectMembers)
      .innerJoin(users, eq(projectMembers.userId, users.id))
      .where(eq(projectMembers.projectId, projectId))
      .orderBy(asc(users.name)),
  ]);

  const columnMap = new Map(columnRows.map((c) => [c.id, c]));
  const hydrated = await hydrateTasksForBoard(projectId, rawTasks);
  const needle = input.search?.toLowerCase();
  const numericSearch = needle?.startsWith('#') ? Number(needle.slice(1)) : Number(needle);

  const filtered = hydrated
    .map((task) => {
      const col = columnMap.get(task.columnId);
      return {
        ...task,
        columnName: col?.name ?? 'Unknown',
        columnPosition: col?.position ?? 999,
        isDoneColumn: col?.isDoneColumn ?? false,
      };
    })
    .filter((task) => {
      if (input.columnId && task.columnId !== input.columnId) return false;
      if (input.priority && task.priority !== input.priority) return false;
      if (
        input.assigneeId &&
        task.assigneeId !== input.assigneeId &&
        !task.assignees.some((a) => a.id === input.assigneeId)
      ) {
        return false;
      }
      if (input.labelId && !task.labels.some((l) => l.id === input.labelId)) return false;

      const dueKey = toCalendarDateKey(task.dueDate);
      if (input.dueState === 'overdue') {
        if (!dueKey || task.isDoneColumn || dueKey >= todayKey) return false;
      } else if (input.dueState === 'upcoming') {
        if (!dueKey || task.isDoneColumn || dueKey < todayKey || dueKey > upcomingCutoff) return false;
      } else if (input.dueState === 'no_due_date') {
        if (dueKey !== null) return false;
      }

      if (needle) {
        const titleMatch = task.title.toLowerCase().includes(needle);
        const descMatch = task.description?.toLowerCase().includes(needle) ?? false;
        const numMatch =
          Number.isInteger(numericSearch) && numericSearch > 0 && task.taskNumber === numericSearch;
        if (!titleMatch && !descMatch && !numMatch) return false;
      }
      return true;
    });

  filtered.sort((a, b) => {
    const dir = input.sortDir === 'desc' ? -1 : 1;
    switch (input.sortBy) {
      case 'task_number':
        return (a.taskNumber - b.taskNumber) * dir;
      case 'title':
        return a.title.localeCompare(b.title) * dir;
      case 'status': {
        const posDiff = (a.columnPosition - b.columnPosition) * dir;
        return posDiff !== 0 ? posDiff : a.position - b.position;
      }
      case 'priority': {
        const pDiff = (getPriorityWeight(a.priority) - getPriorityWeight(b.priority)) * dir;
        return pDiff !== 0 ? pDiff : a.taskNumber - b.taskNumber;
      }
      case 'due_date': {
        const ak = toCalendarDateKey(a.dueDate);
        const bk = toCalendarDateKey(b.dueDate);
        if (ak && bk) return ak.localeCompare(bk) * dir;
        if (ak) return -1;
        if (bk) return 1;
        return a.taskNumber - b.taskNumber;
      }
      case 'updated_at':
        return (a.updatedAt.getTime() - b.updatedAt.getTime()) * dir;
      case 'position':
      default: {
        const colDiff = (a.columnPosition - b.columnPosition) * dir;
        return colDiff !== 0 ? colDiff : (a.position - b.position) * dir;
      }
    }
  });

  const { page, pageSize } = clampPagination({
    page: input.page,
    pageSize: input.pageSize,
    defaultPageSize: 25,
    maxPageSize: 100,
  });
  const total = filtered.length;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const safePage = Math.min(page, totalPages);
  const safeOffset = (safePage - 1) * pageSize;

  return {
    project: {
      id: ctx.project.id,
      workspaceId: ctx.project.workspaceId,
      name: ctx.project.name,
      description: ctx.project.description,
      status: ctx.project.status,
      color: ctx.project.color,
      ownerId: ctx.project.ownerId,
      startDate: ctx.project.startDate,
      dueDate: ctx.project.dueDate,
    },
    columns: columnRows,
    labels: projectLabels,
    members: memberRows,
    tasks: filtered.slice(safeOffset, safeOffset + pageSize),
    pagination: {
      page: safePage,
      pageSize,
      total,
      totalPages,
    },
    permissions: {
      canEditProject: canUpdateProject(ctx),
      canModifyTasks: canModifyBoardTasks(ctx),
    },
  };
}

export async function globalWorkspaceSearch(
  actorUserId: string,
  workspaceId: string,
  query: string,
) {
  const { projects: accessibleProjects } = await getAccessibleProjectsForUser(
    actorUserId,
    workspaceId,
  );

  const trimmed = query.trim();
  const escaped = `%${escapeLikePattern(trimmed)}%`;
  const needle = trimmed.toLowerCase();
  const numericLookup = needle.startsWith('#') ? Number(needle.slice(1)) : Number(needle);

  const matchedProjects = accessibleProjects
    .filter(
      (p) =>
        p.name.toLowerCase().includes(needle) ||
        (p.description?.toLowerCase().includes(needle) ?? false),
    )
    .slice(0, 8)
    .map((p) => ({
      id: p.id,
      name: p.name,
      description: p.description,
      color: p.color,
      status: p.status,
    }));

  const accessibleProjectIds = accessibleProjects.map((p) => p.id);
  const projectMap = new Map(accessibleProjects.map((p) => [p.id, p]));

  let matchedTasks: Array<{
    id: string;
    taskNumber: number;
    title: string;
    priority: TaskPriority;
    dueDate: Date | null;
    projectId: string;
    projectName: string;
    projectColor: ProjectColor;
    columnName: string;
    isDoneColumn: boolean;
  }> = [];

  if (accessibleProjectIds.length > 0) {
    const taskSearchConditions = [
      ilike(tasks.title, escaped),
      ilike(tasks.description, escaped),
    ];
    if (Number.isInteger(numericLookup) && numericLookup > 0) {
      taskSearchConditions.push(eq(tasks.taskNumber, numericLookup));
    }

    const taskRows = await db
      .select({
        id: tasks.id,
        taskNumber: tasks.taskNumber,
        title: tasks.title,
        priority: tasks.priority,
        dueDate: tasks.dueDate,
        projectId: tasks.projectId,
        columnName: boardColumns.name,
        isDoneColumn: boardColumns.isDoneColumn,
      })
      .from(tasks)
      .innerJoin(boardColumns, eq(tasks.columnId, boardColumns.id))
      .where(and(inArray(tasks.projectId, accessibleProjectIds), or(...taskSearchConditions)))
      .orderBy(desc(tasks.updatedAt))
      .limit(8);

    matchedTasks = taskRows.map((t) => ({
      id: t.id,
      taskNumber: t.taskNumber,
      title: t.title,
      priority: t.priority,
      dueDate: t.dueDate,
      projectId: t.projectId,
      projectName: projectMap.get(t.projectId)?.name ?? 'Project',
      projectColor: projectMap.get(t.projectId)?.color ?? 'indigo',
      columnName: t.columnName,
      isDoneColumn: t.isDoneColumn,
    }));
  }

  const matchedMembers = await db
    .select({
      userId: users.id,
      name: users.name,
      email: users.email,
      avatarUrl: users.avatarUrl,
      role: workspaceMembers.role,
    })
    .from(workspaceMembers)
    .innerJoin(users, eq(workspaceMembers.userId, users.id))
    .where(
      and(
        eq(workspaceMembers.workspaceId, workspaceId),
        or(ilike(users.name, escaped), ilike(users.email, escaped)),
      ),
    )
    .orderBy(asc(users.name))
    .limit(8);

  return {
    projects: matchedProjects,
    tasks: matchedTasks,
    members: matchedMembers,
  };
}

export async function getWorkspaceAnalytics(
  actorUserId: string,
  input: {
    workspaceId: string;
    range: '7d' | '30d' | '90d' | 'custom';
    startDate?: string;
    endDate?: string;
    today?: string;
  },
) {
  const todayKey = input.today ?? getLocalTodayDateKey();
  const rangeResult = resolveAnalyticsDateRange({
    preset: input.range,
    startDate: input.startDate,
    endDate: input.endDate,
    todayDateKey: todayKey,
  });

  if (!rangeResult.valid || !rangeResult.range) {
    throw new AppError(400, rangeResult.error ?? 'Invalid date range.', 'INVALID_DATE_RANGE');
  }

  const resolvedRange = rangeResult.range;
  const upcomingCutoff = addDaysToDateKey(todayKey, 7);

  const { projects: accessibleProjects } = await getAccessibleProjectsForUser(
    actorUserId,
    input.workspaceId,
  );

  if (accessibleProjects.length === 0) {
    return {
      dateRange: resolvedRange,
      summary: {
        totalProjects: 0,
        activeProjects: 0,
        totalTasks: 0,
        completedTasks: 0,
        inProgressTasks: 0,
        overdueTasks: 0,
        tasksDueSoon: 0,
        completionPercent: null,
      },
      projectProgress: [],
      statusDistribution: [],
      priorityDistribution: [
        { priority: 'urgent', count: 0 },
        { priority: 'high', count: 0 },
        { priority: 'medium', count: 0 },
        { priority: 'low', count: 0 },
      ],
      completionSeries: buildCompletionTimeSeries({
        completedDateKeys: [],
        startKey: resolvedRange.startKey,
        endKey: resolvedRange.endKey,
      }),
      overdueByPriority: { urgent: 0, high: 0, medium: 0, low: 0 },
      recentlyCompleted: [],
      dependencyInsights: {
        blockedTasks: [],
        blockingTasks: [],
      },
    };
  }

  const projectIds = accessibleProjects.map((p) => p.id);
  const projectMap = new Map(accessibleProjects.map((p) => [p.id, p]));

  const [rawTasks, columnRows] = await Promise.all([
    db.select().from(tasks).where(inArray(tasks.projectId, projectIds)),
    getColumnsForProjects(projectIds),
  ]);

  const columnMap = new Map(columnRows.map((c) => [c.id, c]));
  const taskIds = rawTasks.map((t) => t.id);

  const depRows =
    taskIds.length > 0
      ? await db
          .select({
            id: taskDependencies.id,
            predecessorTaskId: taskDependencies.predecessorTaskId,
            successorTaskId: taskDependencies.successorTaskId,
          })
          .from(taskDependencies)
          .where(
            or(
              inArray(taskDependencies.predecessorTaskId, taskIds),
              inArray(taskDependencies.successorTaskId, taskIds),
            ),
          )
      : [];

  let totalTasks = 0;
  let completedTasks = 0;
  let inProgressTasks = 0;
  let overdueTasks = 0;
  let tasksDueSoon = 0;

  const statusCounts = new Map<string, { label: string; isDone: boolean; count: number }>();
  const priorityCounts: Record<TaskPriority, number> = { urgent: 0, high: 0, medium: 0, low: 0 };
  const overdueByPriority: Record<TaskPriority, number> = { urgent: 0, high: 0, medium: 0, low: 0 };
  const completedDateKeys: string[] = [];

  const projectStats = new Map<
    string,
    { total: number; completed: number; overdue: number }
  >();
  for (const p of accessibleProjects) {
    projectStats.set(p.id, { total: 0, completed: 0, overdue: 0 });
  }

  const taskById = new Map(rawTasks.map((t) => [t.id, t]));
  const completedTaskRows: RawTaskRow[] = [];

  for (const task of rawTasks) {
    totalTasks += 1;
    const col = columnMap.get(task.columnId);
    const isDone = col?.isDoneColumn ?? false;
    const colName = col?.name ?? 'Unknown';
    const dueKey = toCalendarDateKey(task.dueDate);
    const updatedKey = toCalendarDateKey(task.updatedAt);

    priorityCounts[task.priority] += 1;

    const statusKey = `${colName.toLowerCase()}::${isDone ? 'done' : 'open'}`;
    const existingStatus = statusCounts.get(statusKey) ?? {
      label: colName,
      isDone,
      count: 0,
    };
    existingStatus.count += 1;
    statusCounts.set(statusKey, existingStatus);

    const pStat = projectStats.get(task.projectId)!;
    pStat.total += 1;

    if (isDone) {
      completedTasks += 1;
      pStat.completed += 1;
      if (updatedKey) completedDateKeys.push(updatedKey);
      completedTaskRows.push(task);
    } else {
      if (colName.toLowerCase().includes('progress') || colName.toLowerCase().includes('review')) {
        inProgressTasks += 1;
      }
      if (dueKey) {
        if (dueKey < todayKey) {
          overdueTasks += 1;
          overdueByPriority[task.priority] += 1;
          pStat.overdue += 1;
        } else if (dueKey <= upcomingCutoff) {
          tasksDueSoon += 1;
        }
      }
    }
  }

  // Recently completed tasks (hydrated for assignees)
  const topCompletedRaw = [...completedTaskRows]
    .sort((a, b) => b.updatedAt.getTime() - a.updatedAt.getTime())
    .slice(0, 8);
  const columnsByProject = new Map<
    string,
    Array<{ id: string; name: string; position: number; isDoneColumn: boolean }>
  >();
  for (const col of columnRows) {
    const list = columnsByProject.get(col.projectId) ?? [];
    list.push({ id: col.id, name: col.name, position: col.position, isDoneColumn: col.isDoneColumn });
    columnsByProject.set(col.projectId, list);
  }

  // Dependency insights across accessible projects
  const incompletePredecessorsBySuccessor = new Map<string, number>();
  const incompleteSuccessorsByPredecessor = new Map<string, number>();

  for (const edge of depRows) {
    const pred = taskById.get(edge.predecessorTaskId);
    const succ = taskById.get(edge.successorTaskId);
    if (!pred || !succ) continue;
    const predDone = columnMap.get(pred.columnId)?.isDoneColumn ?? false;
    const succDone = columnMap.get(succ.columnId)?.isDoneColumn ?? false;

    if (!predDone && !succDone) {
      incompletePredecessorsBySuccessor.set(
        succ.id,
        (incompletePredecessorsBySuccessor.get(succ.id) ?? 0) + 1,
      );
      incompleteSuccessorsByPredecessor.set(
        pred.id,
        (incompleteSuccessorsByPredecessor.get(pred.id) ?? 0) + 1,
      );
    }
  }

  const blockedRaw = rawTasks
    .filter((t) => incompletePredecessorsBySuccessor.has(t.id))
    .slice(0, 10);
  const blockingRaw = rawTasks
    .filter((t) => incompleteSuccessorsByPredecessor.has(t.id))
    .sort(
      (a, b) =>
        (incompleteSuccessorsByPredecessor.get(b.id) ?? 0) -
        (incompleteSuccessorsByPredecessor.get(a.id) ?? 0),
    )
    .slice(0, 10);

  const [recentlyCompleted, blockedTasksHydrated, blockingTasksHydrated] = await Promise.all([
    hydrateContextualTasks({
      rawTasks: topCompletedRaw,
      projectMap,
      columnMap,
      columnsByProject,
    }),
    hydrateContextualTasks({
      rawTasks: blockedRaw,
      projectMap,
      columnMap,
      columnsByProject,
    }),
    hydrateContextualTasks({
      rawTasks: blockingRaw,
      projectMap,
      columnMap,
      columnsByProject,
    }),
  ]);

  const projectProgress = accessibleProjects.map((p) => {
    const st = projectStats.get(p.id) ?? { total: 0, completed: 0, overdue: 0 };
    return {
      id: p.id,
      name: p.name,
      color: p.color,
      status: p.status,
      dueDate: p.dueDate,
      totalTasks: st.total,
      completedTasks: st.completed,
      remainingTasks: Math.max(0, st.total - st.completed),
      completionPercent: computeCompletionPercent(st.completed, st.total),
      overdueTasks: st.overdue,
    };
  });

  return {
    dateRange: resolvedRange,
    summary: {
      totalProjects: accessibleProjects.length,
      activeProjects: accessibleProjects.filter((p) => p.status === 'active').length,
      totalTasks,
      completedTasks,
      inProgressTasks,
      overdueTasks,
      tasksDueSoon,
      completionPercent: computeCompletionPercent(completedTasks, totalTasks),
    },
    projectProgress,
    statusDistribution: Array.from(statusCounts.values()).sort((a, b) => b.count - a.count),
    priorityDistribution: (['urgent', 'high', 'medium', 'low'] as const).map((priority) => ({
      priority,
      count: priorityCounts[priority],
    })),
    completionSeries: buildCompletionTimeSeries({
      completedDateKeys,
      startKey: resolvedRange.startKey,
      endKey: resolvedRange.endKey,
    }),
    overdueByPriority,
    recentlyCompleted,
    dependencyInsights: {
      blockedTasks: blockedTasksHydrated.map((t) => ({
        ...t,
        openBlockersCount: incompletePredecessorsBySuccessor.get(t.id) ?? t.blockedByCount,
      })),
      blockingTasks: blockingTasksHydrated.map((t) => ({
        ...t,
        openBlockingCount: incompleteSuccessorsByPredecessor.get(t.id) ?? t.blocksCount,
      })),
    },
  };
}

export async function getTeamWorkload(
  actorUserId: string,
  input: {
    workspaceId: string;
    projectId?: string;
    range: 'all' | '7d' | '30d' | '90d' | 'custom';
    startDate?: string;
    endDate?: string;
    today?: string;
  },
) {
  const todayKey = input.today ?? getLocalTodayDateKey();
  let resolvedRange: { startKey: string; endKey: string; preset: string } | null = null;
  if (input.range !== 'all') {
    const check = resolveAnalyticsDateRange({
      preset: input.range,
      startDate: input.startDate,
      endDate: input.endDate,
      todayDateKey: todayKey,
    });
    if (!check.valid || !check.range) {
      throw new AppError(400, check.error ?? 'Invalid date range.', 'INVALID_DATE_RANGE');
    }
    resolvedRange = check.range;
  }

  const { projects: accessibleProjects } = await getAccessibleProjectsForUser(
    actorUserId,
    input.workspaceId,
  );

  if (input.projectId && !accessibleProjects.some((p) => p.id === input.projectId)) {
    throw new AppError(403, 'You do not have access to this project.', 'PROJECT_FORBIDDEN');
  }

  const wsMembers = await db
    .select({
      userId: users.id,
      name: users.name,
      email: users.email,
      avatarUrl: users.avatarUrl,
      role: workspaceMembers.role,
    })
    .from(workspaceMembers)
    .innerJoin(users, eq(workspaceMembers.userId, users.id))
    .where(eq(workspaceMembers.workspaceId, input.workspaceId))
    .orderBy(asc(users.name));

  const targetProjectIds = input.projectId
    ? [input.projectId]
    : accessibleProjects.map((p) => p.id);

  if (targetProjectIds.length === 0) {
    return {
      dateRange: resolvedRange,
      projects: [],
      unassignedActiveCount: 0,
      members: wsMembers.map((m) => ({
        userId: m.userId,
        name: m.name,
        email: m.email,
        avatarUrl: m.avatarUrl,
        role: m.role,
        assignedActive: 0,
        completed: 0,
        overdueAssigned: 0,
        highPriorityActive: 0,
      })),
    };
  }

  const [rawTasks, columnRows] = await Promise.all([
    db.select().from(tasks).where(inArray(tasks.projectId, targetProjectIds)),
    getColumnsForProjects(targetProjectIds),
  ]);

  const taskIds = rawTasks.map((t) => t.id);
  const assigneeRows =
    taskIds.length > 0
      ? await db
          .select({ taskId: taskAssignees.taskId, userId: taskAssignees.userId })
          .from(taskAssignees)
          .where(inArray(taskAssignees.taskId, taskIds))
      : [];

  const columnMap = new Map(columnRows.map((c) => [c.id, c]));
  const assigneesByTask = new Map<string, Set<string>>();
  for (const row of assigneeRows) {
    const set = assigneesByTask.get(row.taskId) ?? new Set<string>();
    set.add(row.userId);
    assigneesByTask.set(row.taskId, set);
  }

  const statsByUser = new Map<
    string,
    { assignedActive: number; completed: number; overdueAssigned: number; highPriorityActive: number }
  >();
  for (const m of wsMembers) {
    statsByUser.set(m.userId, {
      assignedActive: 0,
      completed: 0,
      overdueAssigned: 0,
      highPriorityActive: 0,
    });
  }

  let unassignedActiveCount = 0;

  for (const task of rawTasks) {
    const dueKey = toCalendarDateKey(task.dueDate);
    const updatedKey = toCalendarDateKey(task.updatedAt);

    if (resolvedRange) {
      const inWindow =
        (dueKey !== null && dueKey >= resolvedRange.startKey && dueKey <= resolvedRange.endKey) ||
        (updatedKey !== null &&
          updatedKey >= resolvedRange.startKey &&
          updatedKey <= resolvedRange.endKey);
      if (!inWindow) continue;
    }

    const isDone = columnMap.get(task.columnId)?.isDoneColumn ?? false;
    const isOverdueTask = !isDone && dueKey !== null && dueKey < todayKey;
    const isHighPriority = task.priority === 'high' || task.priority === 'urgent';

    const assignedSet = assigneesByTask.get(task.id) ?? new Set<string>();
    if (assignedSet.size === 0 && task.assigneeId) {
      assignedSet.add(task.assigneeId);
    }

    if (assignedSet.size === 0) {
      if (!isDone) unassignedActiveCount += 1;
      continue;
    }

    for (const uid of assignedSet) {
      const bucket = statsByUser.get(uid);
      if (!bucket) continue;
      if (isDone) {
        bucket.completed += 1;
      } else {
        bucket.assignedActive += 1;
        if (isOverdueTask) bucket.overdueAssigned += 1;
        if (isHighPriority) bucket.highPriorityActive += 1;
      }
    }
  }

  return {
    dateRange: resolvedRange,
    projects: accessibleProjects.map((p) => ({ id: p.id, name: p.name, color: p.color })),
    unassignedActiveCount,
    members: wsMembers.map((m) => ({
      userId: m.userId,
      name: m.name,
      email: m.email,
      avatarUrl: m.avatarUrl,
      role: m.role,
      ...(statsByUser.get(m.userId) ?? {
        assignedActive: 0,
        completed: 0,
        overdueAssigned: 0,
        highPriorityActive: 0,
      }),
    })),
  };
}

export async function listSavedViews(actorUserId: string, workspaceId: string) {
  await getAccessibleProjectsForUser(actorUserId, workspaceId);
  const rows = await db
    .select()
    .from(savedViews)
    .where(
      and(
        eq(savedViews.userId, actorUserId),
        eq(savedViews.workspaceId, workspaceId),
        eq(savedViews.scope, 'my_tasks'),
      ),
    )
    .orderBy(asc(savedViews.name));

  return rows.map((row) => ({
    id: row.id,
    workspaceId: row.workspaceId,
    name: row.name,
    config: JSON.parse(row.configJson) as Record<string, unknown>,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  }));
}

export async function createSavedView(
  actorUserId: string,
  input: { workspaceId: string; name: string; config: Record<string, unknown> },
) {
  await getAccessibleProjectsForUser(actorUserId, input.workspaceId);
  try {
    const [created] = await db
      .insert(savedViews)
      .values({
        userId: actorUserId,
        workspaceId: input.workspaceId,
        scope: 'my_tasks',
        name: input.name.trim(),
        configJson: JSON.stringify(input.config),
      })
      .returning();

    return {
      id: created.id,
      workspaceId: created.workspaceId,
      name: created.name,
      config: JSON.parse(created.configJson) as Record<string, unknown>,
      createdAt: created.createdAt,
      updatedAt: created.updatedAt,
    };
  } catch (error) {
    if (isPgErrorCode(error, '23505')) {
      throw new AppError(
        409,
        'You already have a saved view with this name in the active workspace.',
        'DUPLICATE_SAVED_VIEW',
        { name: 'A saved view with this name already exists.' },
      );
    }
    throw error;
  }
}

export async function updateSavedView(
  viewId: string,
  actorUserId: string,
  input: { name?: string; config?: Record<string, unknown> },
) {
  const [existing] = await db
    .select()
    .from(savedViews)
    .where(eq(savedViews.id, viewId))
    .limit(1);

  if (!existing) {
    throw new AppError(404, 'Saved view not found.', 'SAVED_VIEW_NOT_FOUND');
  }
  if (existing.userId !== actorUserId) {
    throw new AppError(403, 'You do not have permission to edit this saved view.', 'FORBIDDEN');
  }

  try {
    const [updated] = await db
      .update(savedViews)
      .set({
        ...(input.name !== undefined ? { name: input.name.trim() } : {}),
        ...(input.config !== undefined ? { configJson: JSON.stringify(input.config) } : {}),
        updatedAt: new Date(),
      })
      .where(eq(savedViews.id, viewId))
      .returning();

    return {
      id: updated.id,
      workspaceId: updated.workspaceId,
      name: updated.name,
      config: JSON.parse(updated.configJson) as Record<string, unknown>,
      createdAt: updated.createdAt,
      updatedAt: updated.updatedAt,
    };
  } catch (error) {
    if (isPgErrorCode(error, '23505')) {
      throw new AppError(
        409,
        'You already have a saved view with this name in the active workspace.',
        'DUPLICATE_SAVED_VIEW',
        { name: 'A saved view with this name already exists.' },
      );
    }
    throw error;
  }
}

export async function deleteSavedView(viewId: string, actorUserId: string) {
  const [existing] = await db
    .select({ id: savedViews.id, userId: savedViews.userId })
    .from(savedViews)
    .where(eq(savedViews.id, viewId))
    .limit(1);

  if (!existing) {
    throw new AppError(404, 'Saved view not found.', 'SAVED_VIEW_NOT_FOUND');
  }
  if (existing.userId !== actorUserId) {
    throw new AppError(403, 'You do not have permission to delete this saved view.', 'FORBIDDEN');
  }

  await db.delete(savedViews).where(eq(savedViews.id, viewId));
}

export async function getProjectTimeline(projectId: string, actorUserId: string) {
  const ctx = await resolveProjectAccess(projectId, actorUserId);
  if (!canViewProject(ctx)) {
    throw new AppError(403, 'You do not have access to this project.', 'PROJECT_FORBIDDEN');
  }

  const [milestoneRows, columnRows, rawTasks] = await Promise.all([
    db
      .select({
        id: projectMilestones.id,
        projectId: projectMilestones.projectId,
        title: projectMilestones.title,
        description: projectMilestones.description,
        targetDate: projectMilestones.targetDate,
        isCompleted: projectMilestones.isCompleted,
        completedAt: projectMilestones.completedAt,
        createdById: projectMilestones.createdById,
        createdByName: users.name,
        createdAt: projectMilestones.createdAt,
        updatedAt: projectMilestones.updatedAt,
      })
      .from(projectMilestones)
      .leftJoin(users, eq(projectMilestones.createdById, users.id))
      .where(eq(projectMilestones.projectId, projectId))
      .orderBy(asc(projectMilestones.targetDate), asc(projectMilestones.createdAt)),
    db
      .select()
      .from(boardColumns)
      .where(eq(boardColumns.projectId, projectId))
      .orderBy(asc(boardColumns.position)),
    db.select().from(tasks).where(eq(tasks.projectId, projectId)),
  ]);

  const columnMap = new Map(columnRows.map((c) => [c.id, c]));
  const hydrated = await hydrateTasksForBoard(projectId, rawTasks);

  const timelineTasks = hydrated
    .map((t) => {
      const col = columnMap.get(t.columnId);
      return {
        ...t,
        columnName: col?.name ?? 'Unknown',
        isDoneColumn: col?.isDoneColumn ?? false,
      };
    })
    .sort((a, b) => {
      const ak = toCalendarDateKey(a.startDate) ?? toCalendarDateKey(a.dueDate) ?? '9999-99-99';
      const bk = toCalendarDateKey(b.startDate) ?? toCalendarDateKey(b.dueDate) ?? '9999-99-99';
      if (ak !== bk) return ak.localeCompare(bk);
      return a.taskNumber - b.taskNumber;
    });

  return {
    project: {
      id: ctx.project.id,
      workspaceId: ctx.project.workspaceId,
      name: ctx.project.name,
      description: ctx.project.description,
      status: ctx.project.status,
      color: ctx.project.color,
      startDate: ctx.project.startDate,
      dueDate: ctx.project.dueDate,
    },
    milestones: milestoneRows,
    tasks: timelineTasks,
    columns: columnRows,
    permissions: {
      canManageMilestones: canUpdateProject(ctx),
      canModifyTasks: canModifyBoardTasks(ctx),
    },
  };
}

export async function createProjectMilestone(
  projectId: string,
  actorUserId: string,
  input: { title: string; description: string | null; targetDate: string },
) {
  const ctx = await resolveProjectAccess(projectId, actorUserId);
  if (!canUpdateProject(ctx)) {
    throw new AppError(
      403,
      'You do not have permission to create milestones for this project.',
      'INSUFFICIENT_ROLE',
    );
  }

  const targetTs = normalizeCalendarTimestamp(input.targetDate);
  if (!targetTs) {
    throw new AppError(400, 'Enter a valid milestone target date.', 'INVALID_DATE');
  }

  const [created] = await db
    .insert(projectMilestones)
    .values({
      projectId,
      title: input.title.trim(),
      description: input.description,
      targetDate: targetTs,
      createdById: actorUserId,
    })
    .returning();

  const [creator] = await db
    .select({ name: users.name })
    .from(users)
    .where(eq(users.id, actorUserId))
    .limit(1);

  return {
    ...created,
    createdByName: creator?.name ?? null,
  };
}

export async function updateProjectMilestone(
  milestoneId: string,
  actorUserId: string,
  input: {
    title?: string;
    description?: string | null;
    targetDate?: string;
    isCompleted?: boolean;
  },
) {
  const [existing] = await db
    .select()
    .from(projectMilestones)
    .where(eq(projectMilestones.id, milestoneId))
    .limit(1);

  if (!existing) {
    throw new AppError(404, 'Milestone not found.', 'MILESTONE_NOT_FOUND');
  }

  const ctx = await resolveProjectAccess(existing.projectId, actorUserId);
  if (!canUpdateProject(ctx)) {
    throw new AppError(
      403,
      'You do not have permission to update milestones for this project.',
      'INSUFFICIENT_ROLE',
    );
  }

  const targetTs =
    input.targetDate !== undefined ? normalizeCalendarTimestamp(input.targetDate) : undefined;
  if (input.targetDate !== undefined && !targetTs) {
    throw new AppError(400, 'Enter a valid milestone target date.', 'INVALID_DATE');
  }

  const completedPatch =
    input.isCompleted !== undefined
      ? {
          isCompleted: input.isCompleted,
          completedAt: input.isCompleted ? existing.completedAt ?? new Date() : null,
        }
      : {};

  const [updated] = await db
    .update(projectMilestones)
    .set({
      ...(input.title !== undefined ? { title: input.title.trim() } : {}),
      ...(input.description !== undefined ? { description: input.description } : {}),
      ...(targetTs ? { targetDate: targetTs } : {}),
      ...completedPatch,
      updatedAt: new Date(),
    })
    .where(eq(projectMilestones.id, milestoneId))
    .returning();

  return updated;
}

export async function deleteProjectMilestone(milestoneId: string, actorUserId: string) {
  const [existing] = await db
    .select({ id: projectMilestones.id, projectId: projectMilestones.projectId })
    .from(projectMilestones)
    .where(eq(projectMilestones.id, milestoneId))
    .limit(1);

  if (!existing) {
    throw new AppError(404, 'Milestone not found.', 'MILESTONE_NOT_FOUND');
  }

  const ctx = await resolveProjectAccess(existing.projectId, actorUserId);
  if (!canUpdateProject(ctx)) {
    throw new AppError(
      403,
      'You do not have permission to delete milestones for this project.',
      'INSUFFICIENT_ROLE',
    );
  }

  await db.delete(projectMilestones).where(eq(projectMilestones.id, milestoneId));
}
