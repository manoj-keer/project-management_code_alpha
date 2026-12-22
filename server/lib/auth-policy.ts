export type WorkspaceRole = 'owner' | 'admin' | 'member';

export function isWorkspaceRole(value: unknown): value is WorkspaceRole {
  return value === 'owner' || value === 'admin' || value === 'member';
}

export function canManageWorkspaceSettings(role: WorkspaceRole): boolean {
  return role === 'owner' || role === 'admin';
}

export function canManageInvitations(role: WorkspaceRole): boolean {
  return role === 'owner' || role === 'admin';
}

export function canInviteRole(actorRole: WorkspaceRole, targetRole: WorkspaceRole): boolean {
  if (targetRole === 'owner') return false; // Ownership is only transferred explicitly.
  if (actorRole === 'owner') return targetRole === 'admin' || targetRole === 'member';
  if (actorRole === 'admin') return targetRole === 'member';
  return false;
}

export function canChangeMemberRole(params: {
  actorRole: WorkspaceRole;
  targetCurrentRole: WorkspaceRole;
  targetNewRole: WorkspaceRole;
  isSelf: boolean;
  ownerCount: number;
}): { allowed: boolean; reason?: string } {
  const { actorRole, targetCurrentRole, targetNewRole, isSelf, ownerCount } = params;

  if (targetNewRole === 'owner') {
    return {
      allowed: false,
      reason: 'Use ownership transfer to assign a new workspace owner.',
    };
  }

  if (targetCurrentRole === 'owner') {
    if (ownerCount <= 1) {
      return {
        allowed: false,
        reason: 'The final workspace owner cannot be demoted.',
      };
    }
    if (actorRole !== 'owner') {
      return { allowed: false, reason: 'Only an owner can modify another owner.' };
    }
  }

  if (actorRole === 'member') {
    return { allowed: false, reason: 'Members cannot change workspace roles.' };
  }

  if (actorRole === 'admin') {
    if (isSelf) {
      return { allowed: false, reason: 'Admins cannot change their own role.' };
    }
    if (targetCurrentRole !== 'member') {
      return { allowed: false, reason: 'Admins can only manage Member roles.' };
    }
    if (targetNewRole !== 'member') {
      return { allowed: false, reason: 'Only an owner can promote members to Admin.' };
    }
  }

  return { allowed: true };
}

export function canRemoveMember(params: {
  actorRole: WorkspaceRole;
  targetRole: WorkspaceRole;
  isSelf: boolean;
  ownerCount: number;
}): { allowed: boolean; reason?: string } {
  const { actorRole, targetRole, isSelf, ownerCount } = params;

  if (targetRole === 'owner' && ownerCount <= 1) {
    return {
      allowed: false,
      reason: 'Transfer ownership or delete the workspace before removing the final owner.',
    };
  }

  if (isSelf) {
    return { allowed: true };
  }

  if (actorRole === 'owner') {
    return { allowed: true };
  }

  if (actorRole === 'admin' && targetRole === 'member') {
    return { allowed: true };
  }

  return { allowed: false, reason: 'You do not have permission to remove this member.' };
}

export function canTransferOwnership(actorRole: WorkspaceRole, isSelf: boolean): boolean {
  return actorRole === 'owner' && !isSelf;
}

export function canDeleteWorkspace(actorRole: WorkspaceRole): boolean {
  return actorRole === 'owner';
}
