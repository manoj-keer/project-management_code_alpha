import { and, asc, eq, inArray, or, sql } from 'drizzle-orm';
import { db } from '../../src/db/index.ts';
import {
  boardColumns,
  labels,
  projectMembers,
  subtasks,
  taskAssignees,
  taskAttachments,
  taskDependencies,
  taskLabels,
  tasks,
  users,
} from '../../src/db/schema.ts';
import { validateAttachmentUpload } from '../lib/attachment-policy.ts';
import {
  buildSignedAttachmentDeliveryUrl,
  deleteAttachmentFromStorage,
  isAttachmentStorageConfigured,
  uploadAttachmentToStorage,
} from '../lib/attachment-storage.ts';
import { AppError, isPgErrorCode } from '../lib/errors.ts';
import { canModifyBoardTasks, canViewProject } from '../lib/project-policy.ts';
import {
  isValidTaskDateRange,
  toCalendarDateKey,
  wouldCreateDependencyCycle,
  type LabelColor,
  type TaskPriority,
} from '../lib/task-policy.ts';
import { resolveProjectAccess } from './projectAccess.ts';

export interface RawTaskRow {
  id: string;
  projectId: string;
  columnId: string;
  taskNumber: number;
  title: string;
  description: string | null;
  priority: TaskPriority;
  position: number;
  assigneeId: string | null;
  createdById: string | null;
  startDate: Date | null;
  dueDate: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export async function assertUsersAreProjectMembers(
  projectId: string,
  projectOwnerId: string | null,
  userIds: readonly string[],
) {
  const uniqueIds = Array.from(new Set(userIds));
  if (uniqueIds.length === 0) return;

  const memberRows = await db
    .select({ userId: projectMembers.userId })
    .from(projectMembers)
    .where(and(eq(projectMembers.projectId, projectId), inArray(projectMembers.userId, uniqueIds)));

  const allowedSet = new Set(memberRows.map((r) => r.userId));
  if (projectOwnerId) {
    allowedSet.add(projectOwnerId);
  }

  for (const uid of uniqueIds) {
    if (!allowedSet.has(uid)) {
      throw new AppError(
        400,
        'Task assignees must be members of this project.',
        'INVALID_TASK_ASSIGNEE',
      );
    }
  }
}

export async function assertLabelsBelongToProject(projectId: string, labelIds: readonly string[]) {
  const uniqueIds = Array.from(new Set(labelIds));
  if (uniqueIds.length === 0) return;

  const labelRows = await db
    .select({ id: labels.id })
    .from(labels)
    .where(and(eq(labels.projectId, projectId), inArray(labels.id, uniqueIds)));

  if (labelRows.length !== uniqueIds.length) {
    throw new AppError(
      400,
      'All task labels must belong to this project.',
      'CROSS_PROJECT_LABEL',
    );
  }
}

export async function hydrateTasksForBoard(projectId: string, rawTasks: RawTaskRow[]) {
  if (rawTasks.length === 0) return [];

  const taskIds = rawTasks.map((t) => t.id);
  const creatorIds = Array.from(
    new Set(rawTasks.map((t) => t.createdById).filter((id): id is string => Boolean(id))),
  );
  const legacyAssigneeIds = Array.from(
    new Set(rawTasks.map((t) => t.assigneeId).filter((id): id is string => Boolean(id))),
  );

  const [
    assigneeRows,
    labelRows,
    subtaskStatRows,
    attachmentCountRows,
    blockedByRows,
    blockingRows,
    creatorRows,
  ] = await Promise.all([
    db
      .select({
        taskId: taskAssignees.taskId,
        userId: users.id,
        name: users.name,
        email: users.email,
        avatarUrl: users.avatarUrl,
      })
      .from(taskAssignees)
      .innerJoin(users, eq(taskAssignees.userId, users.id))
      .where(inArray(taskAssignees.taskId, taskIds))
      .orderBy(asc(taskAssignees.createdAt)),
    db
      .select({
        taskId: taskLabels.taskId,
        id: labels.id,
        projectId: labels.projectId,
        name: labels.name,
        color: labels.color,
        createdAt: labels.createdAt,
        updatedAt: labels.updatedAt,
      })
      .from(taskLabels)
      .innerJoin(labels, eq(taskLabels.labelId, labels.id))
      .where(inArray(taskLabels.taskId, taskIds))
      .orderBy(asc(labels.name)),
    db
      .select({
        taskId: subtasks.taskId,
        total: sql<number>`count(*)::int`,
        completed: sql<number>`count(*) filter (where ${subtasks.isCompleted} = true)::int`,
      })
      .from(subtasks)
      .where(inArray(subtasks.taskId, taskIds))
      .groupBy(subtasks.taskId),
    db
      .select({
        taskId: taskAttachments.taskId,
        count: sql<number>`count(*)::int`,
      })
      .from(taskAttachments)
      .where(inArray(taskAttachments.taskId, taskIds))
      .groupBy(taskAttachments.taskId),
    db
      .select({
        successorTaskId: taskDependencies.successorTaskId,
        predecessorId: tasks.id,
        isDoneColumn: boardColumns.isDoneColumn,
      })
      .from(taskDependencies)
      .innerJoin(tasks, eq(taskDependencies.predecessorTaskId, tasks.id))
      .innerJoin(boardColumns, eq(tasks.columnId, boardColumns.id))
      .where(inArray(taskDependencies.successorTaskId, taskIds)),
    db
      .select({
        predecessorTaskId: taskDependencies.predecessorTaskId,
        count: sql<number>`count(*)::int`,
      })
      .from(taskDependencies)
      .where(inArray(taskDependencies.predecessorTaskId, taskIds))
      .groupBy(taskDependencies.predecessorTaskId),
    creatorIds.length > 0 || legacyAssigneeIds.length > 0
      ? db
          .select({
            id: users.id,
            name: users.name,
            email: users.email,
            avatarUrl: users.avatarUrl,
          })
          .from(users)
          .where(inArray(users.id, Array.from(new Set([...creatorIds, ...legacyAssigneeIds]))))
      : Promise.resolve([]),
  ]);

  const userMap = new Map(creatorRows.map((u) => [u.id, u]));

  const assigneesByTask = new Map<
    string,
    { id: string; name: string; email: string; avatarUrl: string | null }[]
  >();
  for (const row of assigneeRows) {
    const list = assigneesByTask.get(row.taskId) ?? [];
    list.push({
      id: row.userId,
      name: row.name,
      email: row.email,
      avatarUrl: row.avatarUrl,
    });
    assigneesByTask.set(row.taskId, list);
  }

  const labelsByTask = new Map<
    string,
    {
      id: string;
      projectId: string;
      name: string;
      color: LabelColor;
      createdAt: Date;
      updatedAt: Date;
    }[]
  >();
  for (const row of labelRows) {
    const list = labelsByTask.get(row.taskId) ?? [];
    list.push({
      id: row.id,
      projectId: row.projectId,
      name: row.name,
      color: row.color as LabelColor,
      createdAt: row.createdAt,
      updatedAt: row.updatedAt,
    });
    labelsByTask.set(row.taskId, list);
  }

  const subtasksByTask = new Map<string, { completed: number; total: number }>();
  for (const row of subtaskStatRows) {
    subtasksByTask.set(row.taskId, {
      completed: Number(row.completed) || 0,
      total: Number(row.total) || 0,
    });
  }

  const attachmentsByTask = new Map<string, number>();
  for (const row of attachmentCountRows) {
    attachmentsByTask.set(row.taskId, Number(row.count) || 0);
  }

  const blockedByMap = new Map<string, { total: number; incomplete: number }>();
  for (const row of blockedByRows) {
    const entry = blockedByMap.get(row.successorTaskId) ?? { total: 0, incomplete: 0 };
    entry.total += 1;
    if (!row.isDoneColumn) entry.incomplete += 1;
    blockedByMap.set(row.successorTaskId, entry);
  }

  const blocksCountMap = new Map<string, number>();
  for (const row of blockingRows) {
    blocksCountMap.set(row.predecessorTaskId, Number(row.count) || 0);
  }

  return rawTasks.map((t) => {
    let assignees = assigneesByTask.get(t.id) ?? [];
    if (assignees.length === 0 && t.assigneeId) {
      const legacy = userMap.get(t.assigneeId);
      if (legacy) assignees = [legacy];
    }
    const primaryAssignee = assignees[0] ?? null;
    const blockedInfo = blockedByMap.get(t.id) ?? { total: 0, incomplete: 0 };

    return {
      id: t.id,
      projectId: t.projectId,
      columnId: t.columnId,
      taskNumber: t.taskNumber,
      title: t.title,
      description: t.description,
      priority: t.priority,
      position: t.position,
      assigneeId: primaryAssignee?.id ?? null,
      assignee: primaryAssignee,
      assignees,
      labels: labelsByTask.get(t.id) ?? [],
      subtaskStats: subtasksByTask.get(t.id) ?? { completed: 0, total: 0 },
      attachmentCount: attachmentsByTask.get(t.id) ?? 0,
      isBlocked: blockedInfo.incomplete > 0,
      blockedByCount: blockedInfo.total,
      blocksCount: blocksCountMap.get(t.id) ?? 0,
      startDate: t.startDate,
      dueDate: t.dueDate,
      createdById: t.createdById,
      createdBy: t.createdById ? (userMap.get(t.createdById) ?? null) : null,
      createdAt: t.createdAt,
      updatedAt: t.updatedAt,
    };
  });
}

async function resolveTaskAccess(taskId: string, userId: string) {
  const [task] = await db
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
    .where(eq(tasks.id, taskId))
    .limit(1);

  if (!task) {
    throw new AppError(404, 'Task not found.', 'TASK_NOT_FOUND');
  }

  const ctx = await resolveProjectAccess(task.projectId, userId);
  return { task, ctx };
}

export async function getTaskDetails(taskId: string, actorUserId: string) {
  const { task, ctx } = await resolveTaskAccess(taskId, actorUserId);
  if (!canViewProject(ctx)) {
    throw new AppError(403, 'You do not have access to this task.', 'PROJECT_FORBIDDEN');
  }

  const [hydrated] = await hydrateTasksForBoard(task.projectId, [task]);

  const [[columnRow], subtaskRows, attachmentRows, blockedByRows, blocksRows] = await Promise.all([
    db
      .select({
        id: boardColumns.id,
        name: boardColumns.name,
        isDoneColumn: boardColumns.isDoneColumn,
      })
      .from(boardColumns)
      .where(eq(boardColumns.id, task.columnId))
      .limit(1),
    db
      .select()
      .from(subtasks)
      .where(eq(subtasks.taskId, taskId))
      .orderBy(asc(subtasks.position), asc(subtasks.createdAt)),
    db
      .select({
        id: taskAttachments.id,
        taskId: taskAttachments.taskId,
        uploadedById: taskAttachments.uploadedById,
        uploadedByName: users.name,
        fileName: taskAttachments.fileName,
        storageProvider: taskAttachments.storageProvider,
        mimeType: taskAttachments.mimeType,
        fileSize: taskAttachments.fileSize,
        createdAt: taskAttachments.createdAt,
      })
      .from(taskAttachments)
      .leftJoin(users, eq(taskAttachments.uploadedById, users.id))
      .where(eq(taskAttachments.taskId, taskId))
      .orderBy(asc(taskAttachments.createdAt)),
    db
      .select({
        dependencyId: taskDependencies.id,
        taskId: tasks.id,
        taskNumber: tasks.taskNumber,
        title: tasks.title,
        columnId: tasks.columnId,
        columnName: boardColumns.name,
        isDoneColumn: boardColumns.isDoneColumn,
        priority: tasks.priority,
      })
      .from(taskDependencies)
      .innerJoin(tasks, eq(taskDependencies.predecessorTaskId, tasks.id))
      .innerJoin(boardColumns, eq(tasks.columnId, boardColumns.id))
      .where(eq(taskDependencies.successorTaskId, taskId))
      .orderBy(asc(tasks.taskNumber)),
    db
      .select({
        dependencyId: taskDependencies.id,
        taskId: tasks.id,
        taskNumber: tasks.taskNumber,
        title: tasks.title,
        columnId: tasks.columnId,
        columnName: boardColumns.name,
        isDoneColumn: boardColumns.isDoneColumn,
        priority: tasks.priority,
      })
      .from(taskDependencies)
      .innerJoin(tasks, eq(taskDependencies.successorTaskId, tasks.id))
      .innerJoin(boardColumns, eq(tasks.columnId, boardColumns.id))
      .where(eq(taskDependencies.predecessorTaskId, taskId))
      .orderBy(asc(tasks.taskNumber)),
  ]);

  return {
    ...hydrated,
    column: columnRow ?? { id: task.columnId, name: 'Unknown', isDoneColumn: false },
    subtasks: subtaskRows,
    dependencies: {
      blockedBy: blockedByRows,
      blocks: blocksRows,
    },
    attachments: attachmentRows.map((a) => ({
      ...a,
      downloadUrl: `/api/attachments/${a.id}/download`,
    })),
    attachmentStorageConfigured: isAttachmentStorageConfigured(),
    permissions: {
      canModify: canModifyBoardTasks(ctx),
    },
  };
}

export async function addTaskAssignee(taskId: string, actorUserId: string, targetUserId: string) {
  const { task, ctx } = await resolveTaskAccess(taskId, actorUserId);
  if (!canModifyBoardTasks(ctx)) {
    throw new AppError(403, 'You do not have permission to assign tasks.', 'INSUFFICIENT_ROLE');
  }

  await assertUsersAreProjectMembers(task.projectId, ctx.project.ownerId, [targetUserId]);

  await db.transaction(async (tx) => {
    await tx
      .insert(taskAssignees)
      .values({ taskId, userId: targetUserId })
      .onConflictDoNothing();

    if (!task.assigneeId) {
      await tx
        .update(tasks)
        .set({ assigneeId: targetUserId, updatedAt: new Date() })
        .where(eq(tasks.id, taskId));
    } else {
      await tx.update(tasks).set({ updatedAt: new Date() }).where(eq(tasks.id, taskId));
    }
  });

  const [hydrated] = await hydrateTasksForBoard(task.projectId, [
    { ...task, updatedAt: new Date() },
  ]);
  return hydrated;
}

export async function removeTaskAssignee(taskId: string, actorUserId: string, targetUserId: string) {
  const { task, ctx } = await resolveTaskAccess(taskId, actorUserId);
  if (!canModifyBoardTasks(ctx)) {
    throw new AppError(403, 'You do not have permission to update assignees.', 'INSUFFICIENT_ROLE');
  }

  await db.transaction(async (tx) => {
    await tx
      .delete(taskAssignees)
      .where(and(eq(taskAssignees.taskId, taskId), eq(taskAssignees.userId, targetUserId)));

    const remaining = await tx
      .select({ userId: taskAssignees.userId })
      .from(taskAssignees)
      .where(eq(taskAssignees.taskId, taskId))
      .orderBy(asc(taskAssignees.createdAt))
      .limit(1);

    await tx
      .update(tasks)
      .set({ assigneeId: remaining[0]?.userId ?? null, updatedAt: new Date() })
      .where(eq(tasks.id, taskId));
  });

  const [freshTask] = await db.select().from(tasks).where(eq(tasks.id, taskId)).limit(1);
  if (!freshTask) {
    throw new AppError(404, 'Task not found.', 'TASK_NOT_FOUND');
  }
  const [hydrated] = await hydrateTasksForBoard(task.projectId, [freshTask]);
  return hydrated;
}

export async function createSubtask(taskId: string, actorUserId: string, title: string) {
  const { task, ctx } = await resolveTaskAccess(taskId, actorUserId);
  if (!canModifyBoardTasks(ctx)) {
    throw new AppError(403, 'You do not have permission to create subtasks.', 'INSUFFICIENT_ROLE');
  }

  const created = await db.transaction(async (tx) => {
    const [{ maxPos }] = await tx
      .select({ maxPos: sql<number>`coalesce(max(${subtasks.position}), -1)::int` })
      .from(subtasks)
      .where(eq(subtasks.taskId, taskId));

    const [row] = await tx
      .insert(subtasks)
      .values({
        taskId,
        title: title.trim(),
        position: Number(maxPos) + 1,
      })
      .returning();

    await tx.update(tasks).set({ updatedAt: new Date() }).where(eq(tasks.id, taskId));
    return row;
  });

  return created;
}

export async function updateSubtask(
  subtaskId: string,
  actorUserId: string,
  input: { title?: string; isCompleted?: boolean },
) {
  const [existing] = await db.select().from(subtasks).where(eq(subtasks.id, subtaskId)).limit(1);
  if (!existing) {
    throw new AppError(404, 'Subtask not found.', 'SUBTASK_NOT_FOUND');
  }

  const { task, ctx } = await resolveTaskAccess(existing.taskId, actorUserId);
  if (!canModifyBoardTasks(ctx)) {
    throw new AppError(403, 'You do not have permission to update subtasks.', 'INSUFFICIENT_ROLE');
  }

  const updated = await db.transaction(async (tx) => {
    const [row] = await tx
      .update(subtasks)
      .set({
        ...(input.title !== undefined ? { title: input.title.trim() } : {}),
        ...(input.isCompleted !== undefined ? { isCompleted: input.isCompleted } : {}),
        updatedAt: new Date(),
      })
      .where(eq(subtasks.id, subtaskId))
      .returning();

    await tx.update(tasks).set({ updatedAt: new Date() }).where(eq(tasks.id, task.id));
    return row;
  });

  return updated;
}

export async function deleteSubtask(subtaskId: string, actorUserId: string) {
  const [existing] = await db.select().from(subtasks).where(eq(subtasks.id, subtaskId)).limit(1);
  if (!existing) {
    throw new AppError(404, 'Subtask not found.', 'SUBTASK_NOT_FOUND');
  }

  const { task, ctx } = await resolveTaskAccess(existing.taskId, actorUserId);
  if (!canModifyBoardTasks(ctx)) {
    throw new AppError(403, 'You do not have permission to delete subtasks.', 'INSUFFICIENT_ROLE');
  }

  await db.transaction(async (tx) => {
    await tx.delete(subtasks).where(eq(subtasks.id, subtaskId));
    const remaining = await tx
      .select({ id: subtasks.id })
      .from(subtasks)
      .where(eq(subtasks.taskId, task.id))
      .orderBy(asc(subtasks.position), asc(subtasks.createdAt));

    for (let i = 0; i < remaining.length; i += 1) {
      await tx.update(subtasks).set({ position: i }).where(eq(subtasks.id, remaining[i].id));
    }
    await tx.update(tasks).set({ updatedAt: new Date() }).where(eq(tasks.id, task.id));
  });
}

export async function reorderSubtasks(taskId: string, actorUserId: string, subtaskIds: string[]) {
  const { ctx } = await resolveTaskAccess(taskId, actorUserId);
  if (!canModifyBoardTasks(ctx)) {
    throw new AppError(403, 'You do not have permission to reorder subtasks.', 'INSUFFICIENT_ROLE');
  }

  const existing = await db
    .select({ id: subtasks.id })
    .from(subtasks)
    .where(eq(subtasks.taskId, taskId));

  const existingSet = new Set(existing.map((s) => s.id));
  const requestedSet = new Set(subtaskIds);

  if (requestedSet.size !== existingSet.size || subtaskIds.some((id) => !existingSet.has(id))) {
    throw new AppError(400, 'Invalid subtask order provided.', 'INVALID_SUBTASK_ORDER');
  }

  await db.transaction(async (tx) => {
    const now = new Date();
    for (let i = 0; i < subtaskIds.length; i += 1) {
      await tx
        .update(subtasks)
        .set({ position: i, updatedAt: now })
        .where(and(eq(subtasks.id, subtaskIds[i]), eq(subtasks.taskId, taskId)));
    }
    await tx.update(tasks).set({ updatedAt: now }).where(eq(tasks.id, taskId));
  });

  return db.select().from(subtasks).where(eq(subtasks.taskId, taskId)).orderBy(asc(subtasks.position));
}

export async function listProjectLabels(projectId: string, actorUserId: string) {
  const ctx = await resolveProjectAccess(projectId, actorUserId);
  if (!canViewProject(ctx)) {
    throw new AppError(403, 'You do not have access to this project.', 'PROJECT_FORBIDDEN');
  }

  return db.select().from(labels).where(eq(labels.projectId, projectId)).orderBy(asc(labels.name));
}

export async function createProjectLabel(
  projectId: string,
  actorUserId: string,
  input: { name: string; color: LabelColor },
) {
  const ctx = await resolveProjectAccess(projectId, actorUserId);
  if (!canModifyBoardTasks(ctx)) {
    throw new AppError(403, 'You do not have permission to create project labels.', 'INSUFFICIENT_ROLE');
  }

  try {
    const [created] = await db
      .insert(labels)
      .values({
        projectId,
        name: input.name.trim(),
        color: input.color,
      })
      .returning();
    return created;
  } catch (error) {
    if (isPgErrorCode(error, '23505')) {
      throw new AppError(
        409,
        'A label with this name already exists in this project.',
        'DUPLICATE_LABEL',
        { name: 'A label with this name already exists in this project.' },
      );
    }
    throw error;
  }
}

export async function updateProjectLabel(
  labelId: string,
  actorUserId: string,
  input: { name?: string; color?: LabelColor },
) {
  const [label] = await db.select().from(labels).where(eq(labels.id, labelId)).limit(1);
  if (!label) {
    throw new AppError(404, 'Label not found.', 'LABEL_NOT_FOUND');
  }

  const ctx = await resolveProjectAccess(label.projectId, actorUserId);
  if (!canModifyBoardTasks(ctx)) {
    throw new AppError(403, 'You do not have permission to update labels.', 'INSUFFICIENT_ROLE');
  }

  try {
    const [updated] = await db
      .update(labels)
      .set({
        ...(input.name !== undefined ? { name: input.name.trim() } : {}),
        ...(input.color !== undefined ? { color: input.color } : {}),
        updatedAt: new Date(),
      })
      .where(eq(labels.id, labelId))
      .returning();
    return updated;
  } catch (error) {
    if (isPgErrorCode(error, '23505')) {
      throw new AppError(
        409,
        'A label with this name already exists in this project.',
        'DUPLICATE_LABEL',
        { name: 'A label with this name already exists in this project.' },
      );
    }
    throw error;
  }
}

export async function deleteProjectLabel(labelId: string, actorUserId: string) {
  const [label] = await db.select().from(labels).where(eq(labels.id, labelId)).limit(1);
  if (!label) {
    throw new AppError(404, 'Label not found.', 'LABEL_NOT_FOUND');
  }

  const ctx = await resolveProjectAccess(label.projectId, actorUserId);
  if (!canModifyBoardTasks(ctx)) {
    throw new AppError(403, 'You do not have permission to delete labels.', 'INSUFFICIENT_ROLE');
  }

  await db.delete(labels).where(eq(labels.id, labelId));
}

export async function assignLabelToTask(taskId: string, actorUserId: string, labelId: string) {
  const { task, ctx } = await resolveTaskAccess(taskId, actorUserId);
  if (!canModifyBoardTasks(ctx)) {
    throw new AppError(403, 'You do not have permission to update task labels.', 'INSUFFICIENT_ROLE');
  }

  const [label] = await db.select().from(labels).where(eq(labels.id, labelId)).limit(1);
  if (!label) {
    throw new AppError(404, 'Label not found.', 'LABEL_NOT_FOUND');
  }
  if (label.projectId !== task.projectId) {
    throw new AppError(
      400,
      'Cannot assign a label from another project.',
      'CROSS_PROJECT_LABEL',
    );
  }

  await db.transaction(async (tx) => {
    await tx.insert(taskLabels).values({ taskId, labelId }).onConflictDoNothing();
    await tx.update(tasks).set({ updatedAt: new Date() }).where(eq(tasks.id, taskId));
  });

  const [hydrated] = await hydrateTasksForBoard(task.projectId, [
    { ...task, updatedAt: new Date() },
  ]);
  return hydrated;
}

export async function removeLabelFromTask(taskId: string, actorUserId: string, labelId: string) {
  const { task, ctx } = await resolveTaskAccess(taskId, actorUserId);
  if (!canModifyBoardTasks(ctx)) {
    throw new AppError(403, 'You do not have permission to update task labels.', 'INSUFFICIENT_ROLE');
  }

  await db.transaction(async (tx) => {
    await tx
      .delete(taskLabels)
      .where(and(eq(taskLabels.taskId, taskId), eq(taskLabels.labelId, labelId)));
    await tx.update(tasks).set({ updatedAt: new Date() }).where(eq(tasks.id, taskId));
  });

  const [hydrated] = await hydrateTasksForBoard(task.projectId, [
    { ...task, updatedAt: new Date() },
  ]);
  return hydrated;
}

export async function listTaskDependencies(taskId: string, actorUserId: string) {
  const { task, ctx } = await resolveTaskAccess(taskId, actorUserId);
  if (!canViewProject(ctx)) {
    throw new AppError(403, 'You do not have access to this task.', 'PROJECT_FORBIDDEN');
  }

  const [blockedBy, blocks] = await Promise.all([
    db
      .select({
        dependencyId: taskDependencies.id,
        taskId: tasks.id,
        taskNumber: tasks.taskNumber,
        title: tasks.title,
        columnId: tasks.columnId,
        columnName: boardColumns.name,
        isDoneColumn: boardColumns.isDoneColumn,
        priority: tasks.priority,
      })
      .from(taskDependencies)
      .innerJoin(tasks, eq(taskDependencies.predecessorTaskId, tasks.id))
      .innerJoin(boardColumns, eq(tasks.columnId, boardColumns.id))
      .where(eq(taskDependencies.successorTaskId, taskId))
      .orderBy(asc(tasks.taskNumber)),
    db
      .select({
        dependencyId: taskDependencies.id,
        taskId: tasks.id,
        taskNumber: tasks.taskNumber,
        title: tasks.title,
        columnId: tasks.columnId,
        columnName: boardColumns.name,
        isDoneColumn: boardColumns.isDoneColumn,
        priority: tasks.priority,
      })
      .from(taskDependencies)
      .innerJoin(tasks, eq(taskDependencies.successorTaskId, tasks.id))
      .innerJoin(boardColumns, eq(tasks.columnId, boardColumns.id))
      .where(eq(taskDependencies.predecessorTaskId, taskId))
      .orderBy(asc(tasks.taskNumber)),
  ]);

  return { blockedBy, blocks };
}

export async function addTaskDependency(
  taskId: string,
  actorUserId: string,
  input: { targetTaskId: string; direction: 'blocked_by' | 'blocks' },
) {
  const { task, ctx } = await resolveTaskAccess(taskId, actorUserId);
  if (!canModifyBoardTasks(ctx)) {
    throw new AppError(
      403,
      'You do not have permission to manage task dependencies.',
      'INSUFFICIENT_ROLE',
    );
  }

  if (input.targetTaskId === taskId) {
    throw new AppError(400, 'A task cannot depend on itself.', 'SELF_DEPENDENCY');
  }

  const [targetTask] = await db
    .select({ id: tasks.id, projectId: tasks.projectId })
    .from(tasks)
    .where(eq(tasks.id, input.targetTaskId))
    .limit(1);

  if (!targetTask) {
    throw new AppError(404, 'Referenced task not found.', 'TASK_NOT_FOUND');
  }

  if (targetTask.projectId !== task.projectId) {
    throw new AppError(
      400,
      'Dependencies can only connect tasks within the same project.',
      'CROSS_PROJECT_DEPENDENCY',
    );
  }

  const predecessorTaskId = input.direction === 'blocked_by' ? targetTask.id : task.id;
  const successorTaskId = input.direction === 'blocked_by' ? task.id : targetTask.id;

  const projectTasks = await db
    .select({ id: tasks.id })
    .from(tasks)
    .where(eq(tasks.projectId, task.projectId));
  const projectTaskIds = projectTasks.map((t) => t.id);

  const existingEdges =
    projectTaskIds.length > 0
      ? await db
          .select({
            predecessorTaskId: taskDependencies.predecessorTaskId,
            successorTaskId: taskDependencies.successorTaskId,
          })
          .from(taskDependencies)
          .where(inArray(taskDependencies.predecessorTaskId, projectTaskIds))
      : [];

  if (wouldCreateDependencyCycle(existingEdges, predecessorTaskId, successorTaskId)) {
    throw new AppError(
      400,
      'This dependency would create a circular dependency chain.',
      'CIRCULAR_DEPENDENCY',
    );
  }

  try {
    await db.transaction(async (tx) => {
      await tx.insert(taskDependencies).values({
        predecessorTaskId,
        successorTaskId,
        dependencyType: 'blocks',
      });
      await tx.update(tasks).set({ updatedAt: new Date() }).where(eq(tasks.id, taskId));
    });
  } catch (error) {
    if (isPgErrorCode(error, '23505')) {
      throw new AppError(409, 'This task dependency already exists.', 'DUPLICATE_DEPENDENCY');
    }
    throw error;
  }

  return listTaskDependencies(taskId, actorUserId);
}

export async function removeTaskDependency(
  taskId: string,
  actorUserId: string,
  dependencyId: string,
) {
  const { ctx } = await resolveTaskAccess(taskId, actorUserId);
  if (!canModifyBoardTasks(ctx)) {
    throw new AppError(
      403,
      'You do not have permission to remove task dependencies.',
      'INSUFFICIENT_ROLE',
    );
  }

  const [dep] = await db
    .select({ id: taskDependencies.id })
    .from(taskDependencies)
    .where(
      and(
        eq(taskDependencies.id, dependencyId),
        or(
          eq(taskDependencies.predecessorTaskId, taskId),
          eq(taskDependencies.successorTaskId, taskId),
        ),
      ),
    )
    .limit(1);

  if (!dep) {
    throw new AppError(404, 'Dependency not found.', 'DEPENDENCY_NOT_FOUND');
  }

  await db.transaction(async (tx) => {
    await tx.delete(taskDependencies).where(eq(taskDependencies.id, dependencyId));
    await tx.update(tasks).set({ updatedAt: new Date() }).where(eq(tasks.id, taskId));
  });
}

export async function listTaskAttachments(taskId: string, actorUserId: string) {
  const { ctx } = await resolveTaskAccess(taskId, actorUserId);
  if (!canViewProject(ctx)) {
    throw new AppError(403, 'You do not have access to this task.', 'PROJECT_FORBIDDEN');
  }

  const rows = await db
    .select({
      id: taskAttachments.id,
      taskId: taskAttachments.taskId,
      uploadedById: taskAttachments.uploadedById,
      uploadedByName: users.name,
      fileName: taskAttachments.fileName,
      storageProvider: taskAttachments.storageProvider,
      mimeType: taskAttachments.mimeType,
      fileSize: taskAttachments.fileSize,
      createdAt: taskAttachments.createdAt,
    })
    .from(taskAttachments)
    .leftJoin(users, eq(taskAttachments.uploadedById, users.id))
    .where(eq(taskAttachments.taskId, taskId))
    .orderBy(asc(taskAttachments.createdAt));

  return {
    attachments: rows.map((a) => ({
      ...a,
      downloadUrl: `/api/attachments/${a.id}/download`,
    })),
    storageConfigured: isAttachmentStorageConfigured(),
  };
}

export async function createTaskAttachment(
  taskId: string,
  actorUserId: string,
  file: { fileName: string; mimeType: string; buffer: Buffer },
) {
  const { ctx } = await resolveTaskAccess(taskId, actorUserId);
  if (!canModifyBoardTasks(ctx)) {
    throw new AppError(
      403,
      'You do not have permission to upload attachments to this task.',
      'INSUFFICIENT_ROLE',
    );
  }

  const validation = validateAttachmentUpload({
    fileName: file.fileName,
    claimedMimeType: file.mimeType,
    buffer: file.buffer,
  });
  if (!validation.valid) {
    throw new AppError(validation.statusCode, validation.message, validation.code);
  }

  const uploaded = await uploadAttachmentToStorage({
    taskId,
    fileName: validation.safeFileName,
    mimeType: validation.resolvedMimeType,
    buffer: file.buffer,
  });

  const [created] = await db.transaction(async (tx) => {
    const [row] = await tx
      .insert(taskAttachments)
      .values({
        taskId,
        uploadedById: actorUserId,
        fileName: validation.safeFileName,
        storageProvider: uploaded.storageProvider,
        storageKey: uploaded.storageKey,
        fileUrl: uploaded.fileUrl,
        mimeType: validation.resolvedMimeType,
        fileSize: validation.fileSize,
      })
      .returning();
    await tx.update(tasks).set({ updatedAt: new Date() }).where(eq(tasks.id, taskId));
    return [row];
  });

  const [uploader] = await db
    .select({ name: users.name })
    .from(users)
    .where(eq(users.id, actorUserId))
    .limit(1);

  return {
    id: created.id,
    taskId: created.taskId,
    uploadedById: created.uploadedById,
    uploadedByName: uploader?.name ?? null,
    fileName: created.fileName,
    storageProvider: created.storageProvider,
    mimeType: created.mimeType,
    fileSize: created.fileSize,
    downloadUrl: `/api/attachments/${created.id}/download`,
    createdAt: created.createdAt,
  };
}

export async function getAuthorizedAttachmentDownload(attachmentId: string, actorUserId: string) {
  const [attachment] = await db
    .select()
    .from(taskAttachments)
    .where(eq(taskAttachments.id, attachmentId))
    .limit(1);

  if (!attachment) {
    throw new AppError(404, 'Attachment not found.', 'ATTACHMENT_NOT_FOUND');
  }

  const { ctx } = await resolveTaskAccess(attachment.taskId, actorUserId);
  if (!canViewProject(ctx)) {
    throw new AppError(403, 'You do not have access to this attachment.', 'PROJECT_FORBIDDEN');
  }

  return {
    fileName: attachment.fileName,
    mimeType: attachment.mimeType,
    deliveryUrl: buildSignedAttachmentDeliveryUrl({
      storageKey: attachment.storageKey,
      fileUrl: attachment.fileUrl,
      mimeType: attachment.mimeType,
    }),
  };
}

export async function deleteTaskAttachment(attachmentId: string, actorUserId: string) {
  const [attachment] = await db
    .select()
    .from(taskAttachments)
    .where(eq(taskAttachments.id, attachmentId))
    .limit(1);

  if (!attachment) {
    throw new AppError(404, 'Attachment not found.', 'ATTACHMENT_NOT_FOUND');
  }

  const { task, ctx } = await resolveTaskAccess(attachment.taskId, actorUserId);
  if (!canModifyBoardTasks(ctx)) {
    throw new AppError(
      403,
      'You do not have permission to delete this attachment.',
      'INSUFFICIENT_ROLE',
    );
  }

  if (attachment.storageProvider === 'cloudinary') {
    await deleteAttachmentFromStorage({
      storageKey: attachment.storageKey,
      mimeType: attachment.mimeType,
    });
  }

  await db.transaction(async (tx) => {
    await tx.delete(taskAttachments).where(eq(taskAttachments.id, attachmentId));
    await tx.update(tasks).set({ updatedAt: new Date() }).where(eq(tasks.id, task.id));
  });
}

export function normalizeCalendarTimestamp(value: string | null | undefined): Date | null {
  if (!value) return null;
  const key = toCalendarDateKey(value);
  if (!key) return null;
  return new Date(`${key}T00:00:00.000Z`);
}

export function assertValidTaskDatesOrThrow(
  startDate: Date | string | null | undefined,
  dueDate: Date | string | null | undefined,
) {
  if (!isValidTaskDateRange(startDate, dueDate)) {
    throw new AppError(
      400,
      'Due date cannot be earlier than start date.',
      'INVALID_DATE_RANGE',
      { dueDate: 'Due date cannot be earlier than start date.' },
    );
  }
}
