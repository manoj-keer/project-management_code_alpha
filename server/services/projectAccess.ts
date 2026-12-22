import { and, eq } from 'drizzle-orm';
import { db } from '../../src/db/index.ts';
import { projectMembers, projects, workspaceMembers } from '../../src/db/schema.ts';
import type { WorkspaceRole } from '../lib/auth-policy.ts';
import { AppError } from '../lib/errors.ts';
import type { ProjectStatus } from '../lib/project-policy.ts';

export interface ProjectAccessContext {
  project: {
    id: string;
    workspaceId: string;
    name: string;
    description: string | null;
    ownerId: string | null;
    status: ProjectStatus;
    color: string;
    startDate: Date | null;
    dueDate: Date | null;
    createdAt: Date;
    updatedAt: Date;
  };
  workspaceRole: WorkspaceRole;
  isProjectOwner: boolean;
  isProjectMember: boolean;
}

export async function resolveProjectAccess(
  projectId: string,
  userId: string,
): Promise<ProjectAccessContext> {
  const [project] = await db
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
    })
    .from(projects)
    .where(eq(projects.id, projectId))
    .limit(1);

  if (!project) {
    throw new AppError(404, 'Project not found.', 'PROJECT_NOT_FOUND');
  }

  const [wsMembership] = await db
    .select({ role: workspaceMembers.role })
    .from(workspaceMembers)
    .where(
      and(eq(workspaceMembers.workspaceId, project.workspaceId), eq(workspaceMembers.userId, userId)),
    )
    .limit(1);

  if (!wsMembership) {
    throw new AppError(403, 'You do not have access to this project.', 'PROJECT_FORBIDDEN');
  }

  const [projMembership] = await db
    .select({ id: projectMembers.id })
    .from(projectMembers)
    .where(and(eq(projectMembers.projectId, projectId), eq(projectMembers.userId, userId)))
    .limit(1);

  return {
    project,
    workspaceRole: wsMembership.role,
    isProjectOwner: project.ownerId === userId,
    isProjectMember: Boolean(projMembership),
  };
}

export async function assertUserInWorkspace(
  workspaceId: string,
  userId: string,
  message: string,
) {
  const [membership] = await db
    .select({ id: workspaceMembers.id })
    .from(workspaceMembers)
    .where(and(eq(workspaceMembers.workspaceId, workspaceId), eq(workspaceMembers.userId, userId)))
    .limit(1);
  if (!membership) {
    throw new AppError(400, message, 'INVALID_WORKSPACE_MEMBER');
  }
}
