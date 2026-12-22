import { and, desc, eq, sql } from 'drizzle-orm';
import { db } from '../../src/db/index.ts';
import {
  users,
  workspaceInvitations,
  workspaceMembers,
  workspaces,
} from '../../src/db/schema.ts';
import {
  canChangeMemberRole,
  canDeleteWorkspace,
  canInviteRole,
  canManageInvitations,
  canManageWorkspaceSettings,
  canRemoveMember,
  canTransferOwnership,
  type WorkspaceRole,
} from '../lib/auth-policy.ts';
import { getAppUrl } from '../lib/cookies.ts';
import { generateSecureToken, hashToken, normalizeEmail } from '../lib/crypto.ts';
import { escapeHtml, sendTransactionalEmail } from '../lib/email.ts';
import { AppError, isPgErrorCode } from '../lib/errors.ts';

const INVITATION_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 days

export async function listWorkspacesForUser(userId: string) {
  return db
    .select({
      id: workspaces.id,
      name: workspaces.name,
      description: workspaces.description,
      avatarUrl: workspaces.avatarUrl,
      role: workspaceMembers.role,
      joinedAt: workspaceMembers.joinedAt,
      createdAt: workspaces.createdAt,
      updatedAt: workspaces.updatedAt,
    })
    .from(workspaceMembers)
    .innerJoin(workspaces, eq(workspaceMembers.workspaceId, workspaces.id))
    .where(eq(workspaceMembers.userId, userId))
    .orderBy(desc(workspaceMembers.joinedAt));
}

export async function createWorkspace(input: {
  userId: string;
  name: string;
  description: string | null;
}) {
  return db.transaction(async (tx) => {
    const [workspace] = await tx
      .insert(workspaces)
      .values({
        name: input.name.trim(),
        description: input.description,
        createdById: input.userId,
      })
      .returning();

    const [membership] = await tx
      .insert(workspaceMembers)
      .values({
        workspaceId: workspace.id,
        userId: input.userId,
        role: 'owner',
      })
      .returning();

    await tx
      .update(users)
      .set({
        activeWorkspaceId: workspace.id,
        updatedAt: new Date(),
      })
      .where(eq(users.id, input.userId));

    return {
      ...workspace,
      role: membership.role,
      joinedAt: membership.joinedAt,
    };
  });
}

export async function getWorkspaceDetails(workspaceId: string, role: WorkspaceRole) {
  const rows = await db
    .select({
      id: workspaces.id,
      name: workspaces.name,
      description: workspaces.description,
      avatarUrl: workspaces.avatarUrl,
      createdAt: workspaces.createdAt,
      updatedAt: workspaces.updatedAt,
    })
    .from(workspaces)
    .where(eq(workspaces.id, workspaceId))
    .limit(1);

  const workspace = rows[0];
  if (!workspace) {
    throw new AppError(404, 'Workspace not found.', 'WORKSPACE_NOT_FOUND');
  }

  const [{ memberCount }] = await db
    .select({ memberCount: sql<number>`count(*)::int` })
    .from(workspaceMembers)
    .where(eq(workspaceMembers.workspaceId, workspaceId));

  return {
    ...workspace,
    role,
    memberCount,
  };
}

export async function updateWorkspace(input: {
  workspaceId: string;
  actorRole: WorkspaceRole;
  name: string;
  description: string | null;
}) {
  if (!canManageWorkspaceSettings(input.actorRole)) {
    throw new AppError(403, 'You do not have permission to update workspace settings.', 'INSUFFICIENT_ROLE');
  }

  const [updated] = await db
    .update(workspaces)
    .set({
      name: input.name.trim(),
      description: input.description,
      updatedAt: new Date(),
    })
    .where(eq(workspaces.id, input.workspaceId))
    .returning();

  if (!updated) {
    throw new AppError(404, 'Workspace not found.', 'WORKSPACE_NOT_FOUND');
  }

  return {
    ...updated,
    role: input.actorRole,
  };
}

export async function switchActiveWorkspace(userId: string, workspaceId: string) {
  const membership = await db
    .select({
      id: workspaces.id,
      name: workspaces.name,
      description: workspaces.description,
      avatarUrl: workspaces.avatarUrl,
      role: workspaceMembers.role,
      createdAt: workspaces.createdAt,
      updatedAt: workspaces.updatedAt,
    })
    .from(workspaceMembers)
    .innerJoin(workspaces, eq(workspaceMembers.workspaceId, workspaces.id))
    .where(and(eq(workspaceMembers.userId, userId), eq(workspaceMembers.workspaceId, workspaceId)))
    .limit(1);

  const workspace = membership[0];
  if (!workspace) {
    throw new AppError(403, 'You do not belong to this workspace.', 'WORKSPACE_FORBIDDEN');
  }

  await db
    .update(users)
    .set({ activeWorkspaceId: workspaceId, updatedAt: new Date() })
    .where(eq(users.id, userId));

  return workspace;
}

export async function deleteWorkspace(input: {
  workspaceId: string;
  actorUserId: string;
  actorRole: WorkspaceRole;
  confirmName: string;
}) {
  if (!canDeleteWorkspace(input.actorRole)) {
    throw new AppError(403, 'Only a workspace owner can delete this workspace.', 'INSUFFICIENT_ROLE');
  }

  const [workspace] = await db
    .select({ id: workspaces.id, name: workspaces.name })
    .from(workspaces)
    .where(eq(workspaces.id, input.workspaceId))
    .limit(1);

  if (!workspace) {
    throw new AppError(404, 'Workspace not found.', 'WORKSPACE_NOT_FOUND');
  }

  if (input.confirmName.trim() !== workspace.name) {
    throw new AppError(
      400,
      'Please enter the exact workspace name to confirm deletion.',
      'CONFIRM_NAME_MISMATCH',
    );
  }

  await db.transaction(async (tx) => {
    await tx.delete(workspaces).where(eq(workspaces.id, input.workspaceId));
    // Clear activeWorkspaceId for any users pointing to the deleted workspace.
    await tx
      .update(users)
      .set({ activeWorkspaceId: null, updatedAt: new Date() })
      .where(eq(users.activeWorkspaceId, input.workspaceId));
  });
}

export async function listWorkspaceMembers(workspaceId: string) {
  return db
    .select({
      id: workspaceMembers.id,
      userId: workspaceMembers.userId,
      role: workspaceMembers.role,
      joinedAt: workspaceMembers.joinedAt,
      name: users.name,
      email: users.email,
      avatarUrl: users.avatarUrl,
      emailVerifiedAt: users.emailVerifiedAt,
    })
    .from(workspaceMembers)
    .innerJoin(users, eq(workspaceMembers.userId, users.id))
    .where(eq(workspaceMembers.workspaceId, workspaceId))
    .orderBy(workspaceMembers.joinedAt);
}

export async function updateWorkspaceMemberRole(input: {
  workspaceId: string;
  targetMemberId: string;
  actorUserId: string;
  actorRole: WorkspaceRole;
  newRole: WorkspaceRole;
}) {
  return db.transaction(async (tx) => {
    const members = await tx
      .select({
        id: workspaceMembers.id,
        userId: workspaceMembers.userId,
        role: workspaceMembers.role,
      })
      .from(workspaceMembers)
      .where(eq(workspaceMembers.workspaceId, input.workspaceId));

    const target = members.find((m) => m.id === input.targetMemberId);
    if (!target) {
      throw new AppError(404, 'Member not found in this workspace.', 'MEMBER_NOT_FOUND');
    }

    const ownerCount = members.filter((m) => m.role === 'owner').length;
    const check = canChangeMemberRole({
      actorRole: input.actorRole,
      targetCurrentRole: target.role,
      targetNewRole: input.newRole,
      isSelf: target.userId === input.actorUserId,
      ownerCount,
    });

    if (!check.allowed) {
      throw new AppError(403, check.reason || 'Role change is not permitted.', 'ROLE_CHANGE_DENIED');
    }

    const [updated] = await tx
      .update(workspaceMembers)
      .set({ role: input.newRole })
      .where(
        and(
          eq(workspaceMembers.id, target.id),
          eq(workspaceMembers.workspaceId, input.workspaceId),
        ),
      )
      .returning();

    return updated;
  });
}

export async function removeWorkspaceMember(input: {
  workspaceId: string;
  targetMemberId: string;
  actorUserId: string;
  actorRole: WorkspaceRole;
}) {
  await db.transaction(async (tx) => {
    const members = await tx
      .select({
        id: workspaceMembers.id,
        userId: workspaceMembers.userId,
        role: workspaceMembers.role,
      })
      .from(workspaceMembers)
      .where(eq(workspaceMembers.workspaceId, input.workspaceId));

    const target = members.find((m) => m.id === input.targetMemberId);
    if (!target) {
      throw new AppError(404, 'Member not found in this workspace.', 'MEMBER_NOT_FOUND');
    }

    const ownerCount = members.filter((m) => m.role === 'owner').length;
    const check = canRemoveMember({
      actorRole: input.actorRole,
      targetRole: target.role,
      isSelf: target.userId === input.actorUserId,
      ownerCount,
    });

    if (!check.allowed) {
      throw new AppError(403, check.reason || 'Member removal is not permitted.', 'REMOVE_DENIED');
    }

    await tx
      .delete(workspaceMembers)
      .where(
        and(
          eq(workspaceMembers.id, target.id),
          eq(workspaceMembers.workspaceId, input.workspaceId),
        ),
      );

    await tx
      .update(users)
      .set({ activeWorkspaceId: null, updatedAt: new Date() })
      .where(and(eq(users.id, target.userId), eq(users.activeWorkspaceId, input.workspaceId)));
  });
}

export async function transferWorkspaceOwnership(input: {
  workspaceId: string;
  actorUserId: string;
  actorMemberId: string;
  actorRole: WorkspaceRole;
  newOwnerMemberId: string;
}) {
  if (!canTransferOwnership(input.actorRole, input.actorMemberId === input.newOwnerMemberId)) {
    throw new AppError(
      403,
      'Only a workspace owner can transfer ownership to another member.',
      'TRANSFER_DENIED',
    );
  }

  await db.transaction(async (tx) => {
    const [target] = await tx
      .select({ id: workspaceMembers.id, userId: workspaceMembers.userId })
      .from(workspaceMembers)
      .where(
        and(
          eq(workspaceMembers.id, input.newOwnerMemberId),
          eq(workspaceMembers.workspaceId, input.workspaceId),
        ),
      )
      .limit(1);

    if (!target) {
      throw new AppError(404, 'Selected member was not found in this workspace.', 'MEMBER_NOT_FOUND');
    }

    await tx
      .update(workspaceMembers)
      .set({ role: 'admin' })
      .where(
        and(
          eq(workspaceMembers.id, input.actorMemberId),
          eq(workspaceMembers.workspaceId, input.workspaceId),
        ),
      );

    await tx
      .update(workspaceMembers)
      .set({ role: 'owner' })
      .where(
        and(
          eq(workspaceMembers.id, target.id),
          eq(workspaceMembers.workspaceId, input.workspaceId),
        ),
      );
  });
}

export async function createWorkspaceInvitation(input: {
  workspaceId: string;
  workspaceName: string;
  inviterUserId: string;
  inviterName: string;
  actorRole: WorkspaceRole;
  email: string;
  role: WorkspaceRole;
}) {
  if (!canManageInvitations(input.actorRole) || !canInviteRole(input.actorRole, input.role)) {
    throw new AppError(
      403,
      'You do not have permission to invite someone with that role.',
      'INVITE_ROLE_FORBIDDEN',
    );
  }

  const email = normalizeEmail(input.email);

  // Prevent inviting someone who is already a workspace member.
  const existingMember = await db
    .select({ id: workspaceMembers.id })
    .from(workspaceMembers)
    .innerJoin(users, eq(workspaceMembers.userId, users.id))
    .where(and(eq(workspaceMembers.workspaceId, input.workspaceId), eq(users.email, email)))
    .limit(1);

  if (existingMember[0]) {
    throw new AppError(409, 'This person is already a member of the workspace.', 'ALREADY_MEMBER');
  }

  // Mark any expired pending invitations for this email before inserting.
  await db
    .update(workspaceInvitations)
    .set({ status: 'expired' })
    .where(
      and(
        eq(workspaceInvitations.workspaceId, input.workspaceId),
        eq(workspaceInvitations.email, email),
        eq(workspaceInvitations.status, 'pending'),
        sql`${workspaceInvitations.expiresAt} <= now()`,
      ),
    );

  const rawToken = generateSecureToken(32);
  const tokenHash = hashToken(rawToken);
  const expiresAt = new Date(Date.now() + INVITATION_TTL_MS);

  try {
    const [invitation] = await db
      .insert(workspaceInvitations)
      .values({
        workspaceId: input.workspaceId,
        email,
        role: input.role,
        tokenHash,
        invitedById: input.inviterUserId,
        status: 'pending',
        expiresAt,
      })
      .returning({
        id: workspaceInvitations.id,
        workspaceId: workspaceInvitations.workspaceId,
        email: workspaceInvitations.email,
        role: workspaceInvitations.role,
        status: workspaceInvitations.status,
        expiresAt: workspaceInvitations.expiresAt,
        createdAt: workspaceInvitations.createdAt,
      });

    const inviteUrl = `${getAppUrl()}/accept-invite?token=${encodeURIComponent(rawToken)}`;
    const delivery = await sendTransactionalEmail({
      to: email,
      subject: `You've been invited to join ${input.workspaceName} on Taskora`,
      text: `${input.inviterName} invited you to join ${input.workspaceName} as ${input.role}.\n\nAccept your invitation (valid for 7 days):\n${inviteUrl}`,
      html: `<p>${escapeHtml(input.inviterName)} invited you to join <strong>${escapeHtml(input.workspaceName)}</strong> as <strong>${escapeHtml(input.role)}</strong>.</p><p><a href="${escapeHtml(inviteUrl)}">Accept invitation</a></p><p>This invitation expires in 7 days.</p>`,
    });

    return {
      invitation,
      emailSent: delivery.delivered,
      emailProviderConfigured: delivery.configured,
      deliveryMessage: delivery.reason,
    };
  } catch (error) {
    if (isPgErrorCode(error, '23505')) {
      throw new AppError(
        409,
        'An active invitation has already been sent to this email address.',
        'DUPLICATE_INVITATION',
      );
    }
    console.error('Create invitation failed:', error);
    throw new AppError(500, 'Could not create invitation right now.', 'INVITE_FAILED');
  }
}

export async function listWorkspaceInvitations(workspaceId: string) {
  return db
    .select({
      id: workspaceInvitations.id,
      workspaceId: workspaceInvitations.workspaceId,
      email: workspaceInvitations.email,
      role: workspaceInvitations.role,
      status: workspaceInvitations.status,
      expiresAt: workspaceInvitations.expiresAt,
      acceptedAt: workspaceInvitations.acceptedAt,
      createdAt: workspaceInvitations.createdAt,
      invitedByName: users.name,
    })
    .from(workspaceInvitations)
    .leftJoin(users, eq(workspaceInvitations.invitedById, users.id))
    .where(eq(workspaceInvitations.workspaceId, workspaceId))
    .orderBy(desc(workspaceInvitations.createdAt));
}

export async function revokeWorkspaceInvitation(input: {
  workspaceId: string;
  invitationId: string;
  actorRole: WorkspaceRole;
}) {
  if (!canManageInvitations(input.actorRole)) {
    throw new AppError(403, 'You do not have permission to revoke invitations.', 'INSUFFICIENT_ROLE');
  }

  const [revoked] = await db
    .update(workspaceInvitations)
    .set({ status: 'revoked' })
    .where(
      and(
        eq(workspaceInvitations.id, input.invitationId),
        eq(workspaceInvitations.workspaceId, input.workspaceId),
        eq(workspaceInvitations.status, 'pending'),
      ),
    )
    .returning({ id: workspaceInvitations.id, status: workspaceInvitations.status });

  if (!revoked) {
    throw new AppError(404, 'Pending invitation not found.', 'INVITATION_NOT_FOUND');
  }

  return revoked;
}

export async function acceptWorkspaceInvitation(input: {
  rawToken: string;
  userId: string;
  userEmail: string;
}) {
  const tokenHash = hashToken(input.rawToken);
  const userEmail = normalizeEmail(input.userEmail);
  const now = new Date();

  return db.transaction(async (tx) => {
    const [invite] = await tx
      .select()
      .from(workspaceInvitations)
      .where(eq(workspaceInvitations.tokenHash, tokenHash))
      .limit(1);

    if (!invite) {
      throw new AppError(404, 'This invitation link is invalid.', 'INVITATION_NOT_FOUND');
    }

    if (invite.status === 'revoked') {
      throw new AppError(400, 'This invitation has been revoked.', 'INVITATION_REVOKED');
    }

    if (invite.status === 'accepted') {
      throw new AppError(400, 'This invitation has already been accepted.', 'INVITATION_USED');
    }

    if (invite.expiresAt <= now || invite.status === 'expired') {
      if (invite.status === 'pending') {
        await tx
          .update(workspaceInvitations)
          .set({ status: 'expired' })
          .where(eq(workspaceInvitations.id, invite.id));
      }
      throw new AppError(400, 'This invitation has expired.', 'INVITATION_EXPIRED');
    }

    if (normalizeEmail(invite.email) !== userEmail) {
      throw new AppError(
        403,
        'This invitation was sent to a different email address.',
        'INVITATION_EMAIL_MISMATCH',
      );
    }

    // Race-safe atomic claim ensures single acceptance even under concurrent requests.
    const [claimed] = await tx
      .update(workspaceInvitations)
      .set({ status: 'accepted', acceptedAt: now })
      .where(and(eq(workspaceInvitations.id, invite.id), eq(workspaceInvitations.status, 'pending')))
      .returning({ id: workspaceInvitations.id });

    if (!claimed) {
      throw new AppError(400, 'This invitation has already been processed.', 'INVITATION_USED');
    }

    await tx
      .insert(workspaceMembers)
      .values({
        workspaceId: invite.workspaceId,
        userId: input.userId,
        role: invite.role,
      })
      .onConflictDoNothing();

    await tx
      .update(users)
      .set({ activeWorkspaceId: invite.workspaceId, updatedAt: now })
      .where(eq(users.id, input.userId));

    const [workspace] = await tx
      .select({
        id: workspaces.id,
        name: workspaces.name,
        description: workspaces.description,
      })
      .from(workspaces)
      .where(eq(workspaces.id, invite.workspaceId))
      .limit(1);

    return {
      workspace,
      role: invite.role,
    };
  });
}
