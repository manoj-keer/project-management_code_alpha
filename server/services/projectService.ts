import { and, asc, desc, eq, inArray, sql } from 'drizzle-orm';
import { db } from '../../src/db/index.ts';
import {
  boardColumns,
  labels,
  projectMembers,
  projects,
  taskAssignees,
  taskLabels,
  tasks,
  users,
  workspaceMembers,
} from '../../src/db/schema.ts';
import type { WorkspaceRole } from '../lib/auth-policy.ts';
import { isAttachmentStorageConfigured } from '../lib/attachment-storage.ts';
import { AppError, isPgErrorCode } from '../lib/errors.ts';
import {
  canCreateProject,
  canDeleteProject,
  canManageBoardColumns,
  canManageProjectMembers,
  canModifyBoardTasks,
  canUpdateProject,
  canViewProject,
  computeProjectProgress,
  DEFAULT_BOARD_COLUMNS,
  reorderIds,
  type ProjectColor,
  type ProjectStatus,
} from '../lib/project-policy.ts';
import type { LabelColor, TaskPriority } from '../lib/task-policy.ts';
import { assertUserInWorkspace, resolveProjectAccess } from './projectAccess.ts';
import {
  assertLabelsBelongToProject,
  assertUsersAreProjectMembers,
  assertValidTaskDatesOrThrow,
  hydrateTasksForBoard,
  normalizeCalendarTimestamp,
} from './taskService.ts';

export async function listProjectsForWorkspace(
  workspaceId: string,
  userId: string,
  workspaceRole: WorkspaceRole,
) {
  const allProjects = await db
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
      createdAt: projects.createdAt,
      updatedAt: projects.updatedAt,
      ownerName: users.name,
      ownerEmail: users.email,
      ownerAvatarUrl: users.avatarUrl,
    })
    .from(projects)
    .leftJoin(users, eq(projects.ownerId, users.id))
    .where(eq(projects.workspaceId, workspaceId))
    .orderBy(desc(projects.updatedAt));

  if (allProjects.length === 0) return [];

  const projectIds = allProjects.map((p) => p.id);

  const memberRows = await db
    .select({
      id: projectMembers.id,
      projectId: projectMembers.projectId,
      userId: projectMembers.userId,
      name: users.name,
      email: users.email,
      avatarUrl: users.avatarUrl,
    })
    .from(projectMembers)
    .innerJoin(users, eq(projectMembers.userId, users.id))
    .where(inArray(projectMembers.projectId, projectIds))
    .orderBy(asc(projectMembers.createdAt));

  const taskStatsRows = await db
    .select({
      projectId: tasks.projectId,
      totalTasks: sql<number>`count(*)::int`,
      doneTasks: sql<number>`count(*) filter (where ${boardColumns.isDoneColumn} = true)::int`,
    })
    .from(tasks)
    .innerJoin(boardColumns, eq(tasks.columnId, boardColumns.id))
    .where(inArray(tasks.projectId, projectIds))
    .groupBy(tasks.projectId);

  const membersByProject = new Map<string, typeof memberRows>();
  for (const row of memberRows) {
    const existing = membersByProject.get(row.projectId) ?? [];
    existing.push(row);
    membersByProject.set(row.projectId, existing);
  }

  const statsByProject = new Map<string, { totalTasks: number; doneTasks: number }>();
  for (const row of taskStatsRows) {
    statsByProject.set(row.projectId, {
      totalTasks: Number(row.totalTasks) || 0,
      doneTasks: Number(row.doneTasks) || 0,
    });
  }

  return allProjects
    .filter((proj) => {
      const members = membersByProject.get(proj.id) ?? [];
      return canViewProject({
        workspaceRole,
        isProjectOwner: proj.ownerId === userId,
        isProjectMember: members.some((m) => m.userId === userId),
      });
    })
    .map((proj) => {
      const members = membersByProject.get(proj.id) ?? [];
      const stats = statsByProject.get(proj.id) ?? { totalTasks: 0, doneTasks: 0 };
      const isProjectOwner = proj.ownerId === userId;
      return {
        id: proj.id,
        workspaceId: proj.workspaceId,
        name: proj.name,
        description: proj.description,
        ownerId: proj.ownerId,
        owner: proj.ownerId
          ? {
              id: proj.ownerId,
              name: proj.ownerName ?? 'Former member',
              email: proj.ownerEmail ?? '',
              avatarUrl: proj.ownerAvatarUrl ?? null,
            }
          : null,
        status: proj.status,
        color: proj.color as ProjectColor,
        startDate: proj.startDate,
        dueDate: proj.dueDate,
        createdAt: proj.createdAt,
        updatedAt: proj.updatedAt,
        members: members.map((m) => ({
          id: m.id,
          userId: m.userId,
          name: m.name,
          email: m.email,
          avatarUrl: m.avatarUrl,
        })),
        memberCount: members.length,
        taskCount: stats.totalTasks,
        doneTaskCount: stats.doneTasks,
        progress: computeProjectProgress(stats.totalTasks, stats.doneTasks),
        permissions: {
          canEdit: canUpdateProject({ workspaceRole, isProjectOwner }),
          canDelete: canDeleteProject({ workspaceRole, isProjectOwner }),
          canManageMembers: canManageProjectMembers({ workspaceRole, isProjectOwner }),
        },
      };
    });
}

export async function createProject(input: {
  workspaceId: string;
  actorUserId: string;
  workspaceRole: WorkspaceRole;
  name: string;
  description: string | null;
  ownerId?: string;
  memberIds?: string[];
  status: ProjectStatus;
  color: ProjectColor;
  startDate: string | null;
  dueDate: string | null;
}) {
  if (!canCreateProject(input.workspaceRole)) {
    throw new AppError(403, 'You do not have permission to create projects.', 'INSUFFICIENT_ROLE');
  }

  const resolvedOwnerId = input.ownerId ?? input.actorUserId;
  await assertUserInWorkspace(
    input.workspaceId,
    resolvedOwnerId,
    'Project owner must be a member of this workspace.',
  );

  const uniqueMemberIds = new Set<string>([
    input.actorUserId,
    resolvedOwnerId,
    ...(input.memberIds ?? []),
  ]);

  // Verify every assigned member belongs to this workspace (prevents cross-workspace assignment).
  const wsMembers = await db
    .select({ userId: workspaceMembers.userId })
    .from(workspaceMembers)
    .where(
      and(
        eq(workspaceMembers.workspaceId, input.workspaceId),
        inArray(workspaceMembers.userId, Array.from(uniqueMemberIds)),
      ),
    );
  const validUserSet = new Set(wsMembers.map((m) => m.userId));
  for (const memberId of uniqueMemberIds) {
    if (!validUserSet.has(memberId)) {
      throw new AppError(
        400,
        'All project members must belong to this workspace.',
        'INVALID_PROJECT_MEMBER',
      );
    }
  }

  const created = await db.transaction(async (tx) => {
    const [project] = await tx
      .insert(projects)
      .values({
        workspaceId: input.workspaceId,
        name: input.name.trim(),
        description: input.description,
        ownerId: resolvedOwnerId,
        status: input.status,
        color: input.color,
        startDate: input.startDate ? new Date(input.startDate) : null,
        dueDate: input.dueDate ? new Date(input.dueDate) : null,
      })
      .returning();

    await tx.insert(projectMembers).values(
      Array.from(uniqueMemberIds).map((uid) => ({
        projectId: project.id,
        userId: uid,
      })),
    );

    await tx.insert(boardColumns).values(
      DEFAULT_BOARD_COLUMNS.map((col) => ({
        projectId: project.id,
        name: col.name,
        position: col.position,
        isDoneColumn: col.isDoneColumn,
      })),
    );

    return project;
  });

  return getProjectDetails(created.id, input.actorUserId);
}

export async function getProjectDetails(projectId: string, userId: string) {
  const ctx = await resolveProjectAccess(projectId, userId);
  if (!canViewProject(ctx)) {
    throw new AppError(403, 'You do not have access to this project.', 'PROJECT_FORBIDDEN');
  }

  const [ownerRow] = ctx.project.ownerId
    ? await db
        .select({
          id: users.id,
          name: users.name,
          email: users.email,
          avatarUrl: users.avatarUrl,
        })
        .from(users)
        .where(eq(users.id, ctx.project.ownerId))
        .limit(1)
    : [null];

  const members = await db
    .select({
      id: projectMembers.id,
      userId: projectMembers.userId,
      createdAt: projectMembers.createdAt,
      name: users.name,
      email: users.email,
      avatarUrl: users.avatarUrl,
    })
    .from(projectMembers)
    .innerJoin(users, eq(projectMembers.userId, users.id))
    .where(eq(projectMembers.projectId, projectId))
    .orderBy(asc(projectMembers.createdAt));

  const columns = await db
    .select({
      id: boardColumns.id,
      name: boardColumns.name,
      position: boardColumns.position,
      isDoneColumn: boardColumns.isDoneColumn,
      taskCount: sql<number>`count(${tasks.id})::int`,
    })
    .from(boardColumns)
    .leftJoin(tasks, eq(tasks.columnId, boardColumns.id))
    .where(eq(boardColumns.projectId, projectId))
    .groupBy(boardColumns.id)
    .orderBy(asc(boardColumns.position));

  const totalTasks = columns.reduce((sum, c) => sum + (Number(c.taskCount) || 0), 0);
  const doneTasks = columns
    .filter((c) => c.isDoneColumn)
    .reduce((sum, c) => sum + (Number(c.taskCount) || 0), 0);

  return {
    ...ctx.project,
    color: ctx.project.color as ProjectColor,
    owner: ownerRow ?? null,
    members,
    memberCount: members.length,
    columnSummary: columns.map((c) => ({
      ...c,
      taskCount: Number(c.taskCount) || 0,
    })),
    taskCount: totalTasks,
    doneTaskCount: doneTasks,
    progress: computeProjectProgress(totalTasks, doneTasks),
    permissions: {
      canEdit: canUpdateProject(ctx),
      canDelete: canDeleteProject(ctx),
      canManageMembers: canManageProjectMembers(ctx),
      canManageColumns: canManageBoardColumns(ctx),
      canModifyTasks: canModifyBoardTasks(ctx),
    },
  };
}

export async function updateProject(input: {
  projectId: string;
  actorUserId: string;
  name?: string;
  description?: string | null;
  ownerId?: string;
  status?: ProjectStatus;
  color?: ProjectColor;
  startDate?: string | null;
  dueDate?: string | null;
}) {
  const ctx = await resolveProjectAccess(input.projectId, input.actorUserId);
  if (!canUpdateProject(ctx)) {
    throw new AppError(403, 'You do not have permission to update this project.', 'INSUFFICIENT_ROLE');
  }

  const nextStart =
    input.startDate !== undefined
      ? input.startDate
        ? new Date(input.startDate)
        : null
      : ctx.project.startDate;
  const nextDue =
    input.dueDate !== undefined
      ? input.dueDate
        ? new Date(input.dueDate)
        : null
      : ctx.project.dueDate;

  if (nextStart && nextDue && nextDue.getTime() < nextStart.getTime()) {
    throw new AppError(
      400,
      'Due date cannot be earlier than start date.',
      'INVALID_DATE_RANGE',
      { dueDate: 'Due date cannot be earlier than start date.' },
    );
  }

  if (input.ownerId !== undefined) {
    await assertUserInWorkspace(
      ctx.project.workspaceId,
      input.ownerId,
      'Project owner must belong to this workspace.',
    );
  }

  await db.transaction(async (tx) => {
    await tx
      .update(projects)
      .set({
        ...(input.name !== undefined ? { name: input.name.trim() } : {}),
        ...(input.description !== undefined ? { description: input.description } : {}),
        ...(input.ownerId !== undefined ? { ownerId: input.ownerId } : {}),
        ...(input.status !== undefined ? { status: input.status } : {}),
        ...(input.color !== undefined ? { color: input.color } : {}),
        ...(input.startDate !== undefined ? { startDate: nextStart } : {}),
        ...(input.dueDate !== undefined ? { dueDate: nextDue } : {}),
        updatedAt: new Date(),
      })
      .where(eq(projects.id, input.projectId));

    if (input.ownerId !== undefined) {
      await tx
        .insert(projectMembers)
        .values({ projectId: input.projectId, userId: input.ownerId })
        .onConflictDoNothing();
    }
  });

  return getProjectDetails(input.projectId, input.actorUserId);
}

export async function deleteProject(projectId: string, actorUserId: string) {
  const ctx = await resolveProjectAccess(projectId, actorUserId);
  if (!canDeleteProject(ctx)) {
    throw new AppError(403, 'You do not have permission to delete this project.', 'INSUFFICIENT_ROLE');
  }

  await db.delete(projects).where(eq(projects.id, projectId));
}

export async function listProjectMembers(projectId: string, userId: string) {
  const ctx = await resolveProjectAccess(projectId, userId);
  if (!canViewProject(ctx)) {
    throw new AppError(403, 'You do not have access to this project.', 'PROJECT_FORBIDDEN');
  }

  return db
    .select({
      id: projectMembers.id,
      projectId: projectMembers.projectId,
      userId: projectMembers.userId,
      createdAt: projectMembers.createdAt,
      name: users.name,
      email: users.email,
      avatarUrl: users.avatarUrl,
    })
    .from(projectMembers)
    .innerJoin(users, eq(projectMembers.userId, users.id))
    .where(eq(projectMembers.projectId, projectId))
    .orderBy(asc(projectMembers.createdAt));
}

export async function addProjectMember(projectId: string, actorUserId: string, targetUserId: string) {
  const ctx = await resolveProjectAccess(projectId, actorUserId);
  if (!canManageProjectMembers(ctx)) {
    throw new AppError(403, 'You do not have permission to manage project members.', 'INSUFFICIENT_ROLE');
  }

  await assertUserInWorkspace(
    ctx.project.workspaceId,
    targetUserId,
    'Only members of this workspace can be added to this project.',
  );

  try {
    const [inserted] = await db
      .insert(projectMembers)
      .values({ projectId, userId: targetUserId })
      .returning();

    const [user] = await db
      .select({ name: users.name, email: users.email, avatarUrl: users.avatarUrl })
      .from(users)
      .where(eq(users.id, targetUserId))
      .limit(1);

    return {
      ...inserted,
      name: user?.name ?? '',
      email: user?.email ?? '',
      avatarUrl: user?.avatarUrl ?? null,
    };
  } catch (error) {
    if (isPgErrorCode(error, '23505')) {
      throw new AppError(409, 'This person is already a member of the project.', 'ALREADY_MEMBER');
    }
    throw error;
  }
}

export async function removeProjectMember(projectId: string, actorUserId: string, memberId: string) {
  const ctx = await resolveProjectAccess(projectId, actorUserId);
  if (!canManageProjectMembers(ctx)) {
    throw new AppError(403, 'You do not have permission to manage project members.', 'INSUFFICIENT_ROLE');
  }

  const [target] = await db
    .select({ id: projectMembers.id, userId: projectMembers.userId })
    .from(projectMembers)
    .where(and(eq(projectMembers.id, memberId), eq(projectMembers.projectId, projectId)))
    .limit(1);

  if (!target) {
    throw new AppError(404, 'Project member not found.', 'MEMBER_NOT_FOUND');
  }

  if (target.userId === ctx.project.ownerId) {
    throw new AppError(
      400,
      'Reassign the project owner before removing them from the project.',
      'CANNOT_REMOVE_OWNER',
    );
  }

  await db
    .delete(projectMembers)
    .where(and(eq(projectMembers.id, memberId), eq(projectMembers.projectId, projectId)));
}

export async function getProjectBoard(projectId: string, userId: string) {
  const ctx = await resolveProjectAccess(projectId, userId);
  if (!canViewProject(ctx)) {
    throw new AppError(403, 'You do not have access to this board.', 'PROJECT_FORBIDDEN');
  }

  const [columns, rawTasks, memberRows, projectLabelRows] = await Promise.all([
    db
      .select({
        id: boardColumns.id,
        projectId: boardColumns.projectId,
        name: boardColumns.name,
        position: boardColumns.position,
        isDoneColumn: boardColumns.isDoneColumn,
        createdAt: boardColumns.createdAt,
        updatedAt: boardColumns.updatedAt,
      })
      .from(boardColumns)
      .where(eq(boardColumns.projectId, projectId))
      .orderBy(asc(boardColumns.position)),
    db
      .select({
        id: tasks.id,
        projectId: tasks.projectId,
        columnId: tasks.columnId,
        taskNumber: tasks.taskNumber,
        title: tasks.title,
        description: tasks.description,
        priority: tasks.priority,
        position: tasks.position,
        assigneeId: tasks.assigneeId,
        createdById: tasks.createdById,
        startDate: tasks.startDate,
        dueDate: tasks.dueDate,
        createdAt: tasks.createdAt,
        updatedAt: tasks.updatedAt,
      })
      .from(tasks)
      .where(eq(tasks.projectId, projectId))
      .orderBy(asc(tasks.position), asc(tasks.createdAt)),
    db
      .select({
        id: projectMembers.id,
        userId: projectMembers.userId,
        name: users.name,
        email: users.email,
        avatarUrl: users.avatarUrl,
      })
      .from(projectMembers)
      .innerJoin(users, eq(projectMembers.userId, users.id))
      .where(eq(projectMembers.projectId, projectId))
      .orderBy(asc(projectMembers.createdAt)),
    db.select().from(labels).where(eq(labels.projectId, projectId)).orderBy(asc(labels.name)),
  ]);

  const hydratedTasks = await hydrateTasksForBoard(projectId, rawTasks);

  return {
    project: {
      id: ctx.project.id,
      workspaceId: ctx.project.workspaceId,
      name: ctx.project.name,
      description: ctx.project.description,
      status: ctx.project.status,
      color: ctx.project.color as ProjectColor,
      ownerId: ctx.project.ownerId,
      startDate: ctx.project.startDate,
      dueDate: ctx.project.dueDate,
    },
    columns,
    tasks: hydratedTasks,
    labels: projectLabelRows.map((l) => ({
      ...l,
      color: l.color as LabelColor,
    })),
    members: memberRows,
    capabilities: {
      attachmentStorageConfigured: isAttachmentStorageConfigured(),
    },
    permissions: {
      canEditProject: canUpdateProject(ctx),
      canManageColumns: canManageBoardColumns(ctx),
      canModifyTasks: canModifyBoardTasks(ctx),
    },
  };
}

export async function createBoardColumn(
  projectId: string,
  actorUserId: string,
  input: { name: string; isDoneColumn: boolean },
) {
  const ctx = await resolveProjectAccess(projectId, actorUserId);
  if (!canManageBoardColumns(ctx)) {
    throw new AppError(403, 'You do not have permission to manage board columns.', 'INSUFFICIENT_ROLE');
  }

  const [{ maxPos }] = await db
    .select({ maxPos: sql<number>`coalesce(max(${boardColumns.position}), -1)::int` })
    .from(boardColumns)
    .where(eq(boardColumns.projectId, projectId));

  const [created] = await db
    .insert(boardColumns)
    .values({
      projectId,
      name: input.name.trim(),
      position: Number(maxPos) + 1,
      isDoneColumn: input.isDoneColumn,
    })
    .returning();

  return created;
}

export async function updateBoardColumn(
  columnId: string,
  actorUserId: string,
  input: { name?: string; isDoneColumn?: boolean },
) {
  const [column] = await db
    .select({ id: boardColumns.id, projectId: boardColumns.projectId })
    .from(boardColumns)
    .where(eq(boardColumns.id, columnId))
    .limit(1);

  if (!column) {
    throw new AppError(404, 'Board column not found.', 'COLUMN_NOT_FOUND');
  }

  const ctx = await resolveProjectAccess(column.projectId, actorUserId);
  if (!canManageBoardColumns(ctx)) {
    throw new AppError(403, 'You do not have permission to update board columns.', 'INSUFFICIENT_ROLE');
  }

  const [updated] = await db
    .update(boardColumns)
    .set({
      ...(input.name !== undefined ? { name: input.name.trim() } : {}),
      ...(input.isDoneColumn !== undefined ? { isDoneColumn: input.isDoneColumn } : {}),
      updatedAt: new Date(),
    })
    .where(eq(boardColumns.id, columnId))
    .returning();

  return updated;
}

export async function deleteBoardColumn(columnId: string, actorUserId: string) {
  const [column] = await db
    .select({ id: boardColumns.id, projectId: boardColumns.projectId })
    .from(boardColumns)
    .where(eq(boardColumns.id, columnId))
    .limit(1);

  if (!column) {
    throw new AppError(404, 'Board column not found.', 'COLUMN_NOT_FOUND');
  }

  const ctx = await resolveProjectAccess(column.projectId, actorUserId);
  if (!canManageBoardColumns(ctx)) {
    throw new AppError(403, 'You do not have permission to delete board columns.', 'INSUFFICIENT_ROLE');
  }

  const allColumns = await db
    .select({ id: boardColumns.id })
    .from(boardColumns)
    .where(eq(boardColumns.projectId, column.projectId))
    .orderBy(asc(boardColumns.position));

  if (allColumns.length <= 1) {
    throw new AppError(400, 'A board must keep at least one column.', 'LAST_COLUMN');
  }

  const [{ taskCount }] = await db
    .select({ taskCount: sql<number>`count(*)::int` })
    .from(tasks)
    .where(eq(tasks.columnId, columnId));

  if (Number(taskCount) > 0) {
    throw new AppError(
      400,
      'Move tasks out of this column before deleting it.',
      'COLUMN_NOT_EMPTY',
    );
  }

  await db.transaction(async (tx) => {
    await tx.delete(boardColumns).where(eq(boardColumns.id, columnId));
    const remaining = allColumns.filter((c) => c.id !== columnId);
    for (let i = 0; i < remaining.length; i += 1) {
      await tx
        .update(boardColumns)
        .set({ position: i, updatedAt: new Date() })
        .where(eq(boardColumns.id, remaining[i].id));
    }
  });
}

export async function reorderBoardColumns(
  projectId: string,
  actorUserId: string,
  columnIds: string[],
) {
  const ctx = await resolveProjectAccess(projectId, actorUserId);
  if (!canManageBoardColumns(ctx)) {
    throw new AppError(403, 'You do not have permission to reorder board columns.', 'INSUFFICIENT_ROLE');
  }

  const existing = await db
    .select({ id: boardColumns.id })
    .from(boardColumns)
    .where(eq(boardColumns.projectId, projectId))
    .orderBy(asc(boardColumns.position));

  const existingSet = new Set(existing.map((c) => c.id));
  const uniqueRequested = new Set(columnIds);

  if (
    uniqueRequested.size !== existingSet.size ||
    columnIds.some((id) => !existingSet.has(id))
  ) {
    throw new AppError(400, 'Invalid column order provided.', 'INVALID_COLUMN_ORDER');
  }

  await db.transaction(async (tx) => {
    for (let i = 0; i < columnIds.length; i += 1) {
      await tx
        .update(boardColumns)
        .set({ position: i, updatedAt: new Date() })
        .where(and(eq(boardColumns.id, columnIds[i]), eq(boardColumns.projectId, projectId)));
    }
  });

  return db
    .select()
    .from(boardColumns)
    .where(eq(boardColumns.projectId, projectId))
    .orderBy(asc(boardColumns.position));
}

export async function listProjectTasks(projectId: string, userId: string) {
  const board = await getProjectBoard(projectId, userId);
  return board.tasks;
}

export async function createTask(
  projectId: string,
  actorUserId: string,
  input: {
    columnId: string;
    title: string;
    description: string | null;
    priority?: TaskPriority;
    assigneeId?: string | null;
    assigneeIds?: string[];
    labelIds?: string[];
    startDate?: string | null;
    dueDate?: string | null;
  },
) {
  const ctx = await resolveProjectAccess(projectId, actorUserId);
  if (!canModifyBoardTasks(ctx)) {
    throw new AppError(403, 'You do not have permission to create tasks in this project.', 'INSUFFICIENT_ROLE');
  }

  const [column] = await db
    .select({ id: boardColumns.id })
    .from(boardColumns)
    .where(and(eq(boardColumns.id, input.columnId), eq(boardColumns.projectId, projectId)))
    .limit(1);

  if (!column) {
    throw new AppError(400, 'Selected column does not belong to this project.', 'INVALID_COLUMN');
  }

  const nextStart = normalizeCalendarTimestamp(input.startDate);
  const nextDue = normalizeCalendarTimestamp(input.dueDate);
  assertValidTaskDatesOrThrow(nextStart, nextDue);

  const uniqueAssigneeIds = Array.from(
    new Set(
      input.assigneeIds !== undefined
        ? input.assigneeIds
        : input.assigneeId
          ? [input.assigneeId]
          : [],
    ),
  );
  await assertUsersAreProjectMembers(projectId, ctx.project.ownerId, uniqueAssigneeIds);

  const uniqueLabelIds = Array.from(new Set(input.labelIds ?? []));
  await assertLabelsBelongToProject(projectId, uniqueLabelIds);

  const created = await db.transaction(async (tx) => {
    const [{ maxPos, maxTaskNum }] = await tx
      .select({
        maxPos: sql<number>`coalesce(max(${tasks.position}) filter (where ${tasks.columnId} = ${input.columnId}), -1)::int`,
        maxTaskNum: sql<number>`coalesce(max(${tasks.taskNumber}), 0)::int`,
      })
      .from(tasks)
      .where(eq(tasks.projectId, projectId));

    const [row] = await tx
      .insert(tasks)
      .values({
        projectId,
        columnId: input.columnId,
        taskNumber: Number(maxTaskNum) + 1,
        title: input.title.trim(),
        description: input.description,
        priority: input.priority ?? 'medium',
        position: Number(maxPos) + 1,
        assigneeId: uniqueAssigneeIds[0] ?? null,
        createdById: actorUserId,
        startDate: nextStart,
        dueDate: nextDue,
      })
      .returning();

    if (uniqueAssigneeIds.length > 0) {
      await tx.insert(taskAssignees).values(
        uniqueAssigneeIds.map((uid) => ({
          taskId: row.id,
          userId: uid,
        })),
      );
    }

    if (uniqueLabelIds.length > 0) {
      await tx.insert(taskLabels).values(
        uniqueLabelIds.map((lid) => ({
          taskId: row.id,
          labelId: lid,
        })),
      );
    }

    return row;
  });

  const [hydrated] = await hydrateTasksForBoard(projectId, [created]);
  return hydrated;
}

export async function updateTask(
  taskId: string,
  actorUserId: string,
  input: {
    title?: string;
    description?: string | null;
    priority?: TaskPriority;
    assigneeId?: string | null;
    assigneeIds?: string[];
    labelIds?: string[];
    startDate?: string | null;
    dueDate?: string | null;
  },
) {
  const [task] = await db
    .select({
      id: tasks.id,
      projectId: tasks.projectId,
      startDate: tasks.startDate,
      dueDate: tasks.dueDate,
    })
    .from(tasks)
    .where(eq(tasks.id, taskId))
    .limit(1);

  if (!task) {
    throw new AppError(404, 'Task not found.', 'TASK_NOT_FOUND');
  }

  const ctx = await resolveProjectAccess(task.projectId, actorUserId);
  if (!canModifyBoardTasks(ctx)) {
    throw new AppError(403, 'You do not have permission to update this task.', 'INSUFFICIENT_ROLE');
  }

  const nextStart =
    input.startDate !== undefined ? normalizeCalendarTimestamp(input.startDate) : task.startDate;
  const nextDue =
    input.dueDate !== undefined ? normalizeCalendarTimestamp(input.dueDate) : task.dueDate;
  assertValidTaskDatesOrThrow(nextStart, nextDue);

  const hasAssigneeUpdate = input.assigneeIds !== undefined || input.assigneeId !== undefined;
  const nextAssigneeIds = hasAssigneeUpdate
    ? Array.from(
        new Set(
          input.assigneeIds !== undefined
            ? input.assigneeIds
            : input.assigneeId
              ? [input.assigneeId]
              : [],
        ),
      )
    : undefined;

  if (nextAssigneeIds) {
    await assertUsersAreProjectMembers(task.projectId, ctx.project.ownerId, nextAssigneeIds);
  }

  const nextLabelIds =
    input.labelIds !== undefined ? Array.from(new Set(input.labelIds)) : undefined;
  if (nextLabelIds) {
    await assertLabelsBelongToProject(task.projectId, nextLabelIds);
  }

  const updated = await db.transaction(async (tx) => {
    const [row] = await tx
      .update(tasks)
      .set({
        ...(input.title !== undefined ? { title: input.title.trim() } : {}),
        ...(input.description !== undefined ? { description: input.description } : {}),
        ...(input.priority !== undefined ? { priority: input.priority } : {}),
        ...(input.startDate !== undefined ? { startDate: nextStart } : {}),
        ...(input.dueDate !== undefined ? { dueDate: nextDue } : {}),
        ...(nextAssigneeIds !== undefined ? { assigneeId: nextAssigneeIds[0] ?? null } : {}),
        updatedAt: new Date(),
      })
      .where(eq(tasks.id, taskId))
      .returning();

    if (nextAssigneeIds !== undefined) {
      await tx.delete(taskAssignees).where(eq(taskAssignees.taskId, taskId));
      if (nextAssigneeIds.length > 0) {
        await tx.insert(taskAssignees).values(
          nextAssigneeIds.map((uid) => ({
            taskId,
            userId: uid,
          })),
        );
      }
    }

    if (nextLabelIds !== undefined) {
      await tx.delete(taskLabels).where(eq(taskLabels.taskId, taskId));
      if (nextLabelIds.length > 0) {
        await tx.insert(taskLabels).values(
          nextLabelIds.map((lid) => ({
            taskId,
            labelId: lid,
          })),
        );
      }
    }

    return row;
  });

  const [hydrated] = await hydrateTasksForBoard(task.projectId, [updated]);
  return hydrated;
}

export async function deleteTask(taskId: string, actorUserId: string) {
  const [task] = await db
    .select({ id: tasks.id, projectId: tasks.projectId, columnId: tasks.columnId })
    .from(tasks)
    .where(eq(tasks.id, taskId))
    .limit(1);

  if (!task) {
    throw new AppError(404, 'Task not found.', 'TASK_NOT_FOUND');
  }

  const ctx = await resolveProjectAccess(task.projectId, actorUserId);
  if (!canModifyBoardTasks(ctx)) {
    throw new AppError(403, 'You do not have permission to delete this task.', 'INSUFFICIENT_ROLE');
  }

  await db.transaction(async (tx) => {
    await tx.delete(tasks).where(eq(tasks.id, taskId));
    const remaining = await tx
      .select({ id: tasks.id })
      .from(tasks)
      .where(and(eq(tasks.projectId, task.projectId), eq(tasks.columnId, task.columnId)))
      .orderBy(asc(tasks.position), asc(tasks.createdAt));

    for (let i = 0; i < remaining.length; i += 1) {
      await tx
        .update(tasks)
        .set({ position: i })
        .where(eq(tasks.id, remaining[i].id));
    }
  });
}

export async function moveTaskPosition(input: {
  taskId: string;
  actorUserId: string;
  targetColumnId: string;
  targetPosition: number;
}) {
  const [task] = await db
    .select({
      id: tasks.id,
      projectId: tasks.projectId,
      columnId: tasks.columnId,
      position: tasks.position,
    })
    .from(tasks)
    .where(eq(tasks.id, input.taskId))
    .limit(1);

  if (!task) {
    throw new AppError(404, 'Task not found.', 'TASK_NOT_FOUND');
  }

  const ctx = await resolveProjectAccess(task.projectId, input.actorUserId);
  if (!canModifyBoardTasks(ctx)) {
    throw new AppError(403, 'You do not have permission to move tasks on this board.', 'INSUFFICIENT_ROLE');
  }

  const [targetColumn] = await db
    .select({ id: boardColumns.id })
    .from(boardColumns)
    .where(
      and(eq(boardColumns.id, input.targetColumnId), eq(boardColumns.projectId, task.projectId)),
    )
    .limit(1);

  if (!targetColumn) {
    throw new AppError(400, 'Target column does not belong to this project.', 'INVALID_COLUMN');
  }

  const sourceColumnId = task.columnId;
  const targetColumnId = input.targetColumnId;

  await db.transaction(async (tx) => {
    const now = new Date();
    if (sourceColumnId === targetColumnId) {
      const colTasks = await tx
        .select({ id: tasks.id })
        .from(tasks)
        .where(and(eq(tasks.projectId, task.projectId), eq(tasks.columnId, sourceColumnId)))
        .orderBy(asc(tasks.position), asc(tasks.createdAt));

      const reordered = reorderIds(
        colTasks.map((t) => t.id),
        task.id,
        input.targetPosition,
      );

      for (let i = 0; i < reordered.length; i += 1) {
        await tx
          .update(tasks)
          .set({ position: i, updatedAt: now })
          .where(eq(tasks.id, reordered[i]));
      }
    } else {
      const sourceTasks = await tx
        .select({ id: tasks.id })
        .from(tasks)
        .where(and(eq(tasks.projectId, task.projectId), eq(tasks.columnId, sourceColumnId)))
        .orderBy(asc(tasks.position), asc(tasks.createdAt));

      const remainingSource = sourceTasks.map((t) => t.id).filter((id) => id !== task.id);
      for (let i = 0; i < remainingSource.length; i += 1) {
        await tx
          .update(tasks)
          .set({ position: i })
          .where(eq(tasks.id, remainingSource[i]));
      }

      const targetTasks = await tx
        .select({ id: tasks.id })
        .from(tasks)
        .where(and(eq(tasks.projectId, task.projectId), eq(tasks.columnId, targetColumnId)))
        .orderBy(asc(tasks.position), asc(tasks.createdAt));

      const targetIds = targetTasks.map((t) => t.id).filter((id) => id !== task.id);
      const bounded = Math.max(0, Math.min(input.targetPosition, targetIds.length));
      targetIds.splice(bounded, 0, task.id);

      for (let i = 0; i < targetIds.length; i += 1) {
        await tx
          .update(tasks)
          .set({
            columnId: targetColumnId,
            position: i,
            ...(targetIds[i] === task.id ? { updatedAt: now } : {}),
          })
          .where(eq(tasks.id, targetIds[i]));
      }
    }
  });

  const [updated] = await db
    .select({
      id: tasks.id,
      projectId: tasks.projectId,
      columnId: tasks.columnId,
      position: tasks.position,
      updatedAt: tasks.updatedAt,
    })
    .from(tasks)
    .where(eq(tasks.id, task.id))
    .limit(1);

  return updated;
}

export async function updateTaskStatus(taskId: string, actorUserId: string, targetColumnId: string) {
  const [task] = await db
    .select({ id: tasks.id, projectId: tasks.projectId })
    .from(tasks)
    .where(eq(tasks.id, taskId))
    .limit(1);

  if (!task) {
    throw new AppError(404, 'Task not found.', 'TASK_NOT_FOUND');
  }

  const [{ count }] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(tasks)
    .where(and(eq(tasks.projectId, task.projectId), eq(tasks.columnId, targetColumnId)));

  return moveTaskPosition({
    taskId,
    actorUserId,
    targetColumnId,
    targetPosition: Number(count),
  });
}
