import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  canChangeMemberRole,
  canDeleteWorkspace,
  canInviteRole,
  canManageInvitations,
  canManageWorkspaceSettings,
  canRemoveMember,
  canTransferOwnership,
  isWorkspaceRole,
} from './auth-policy.ts';

describe('workspace RBAC policy', () => {
  it('validates workspace role values', () => {
    assert.equal(isWorkspaceRole('owner'), true);
    assert.equal(isWorkspaceRole('admin'), true);
    assert.equal(isWorkspaceRole('member'), true);
    assert.equal(isWorkspaceRole('superadmin'), false);
  });

  it('gates settings, invitations, and deletion properly', () => {
    assert.equal(canManageWorkspaceSettings('owner'), true);
    assert.equal(canManageWorkspaceSettings('admin'), true);
    assert.equal(canManageWorkspaceSettings('member'), false);

    assert.equal(canManageInvitations('owner'), true);
    assert.equal(canManageInvitations('admin'), true);
    assert.equal(canManageInvitations('member'), false);

    assert.equal(canDeleteWorkspace('owner'), true);
    assert.equal(canDeleteWorkspace('admin'), false);
    assert.equal(canDeleteWorkspace('member'), false);
  });

  it('restricts invitation target roles by inviter role', () => {
    assert.equal(canInviteRole('owner', 'owner'), false);
    assert.equal(canInviteRole('owner', 'admin'), true);
    assert.equal(canInviteRole('owner', 'member'), true);
    assert.equal(canInviteRole('admin', 'owner'), false);
    assert.equal(canInviteRole('admin', 'admin'), false);
    assert.equal(canInviteRole('admin', 'member'), true);
    assert.equal(canInviteRole('member', 'member'), false);
  });

  it('protects the final owner and blocks privilege escalation', () => {
    assert.equal(
      canChangeMemberRole({
        actorRole: 'owner',
        targetCurrentRole: 'owner',
        targetNewRole: 'admin',
        isSelf: true,
        ownerCount: 1,
      }).allowed,
      false,
    );
    assert.equal(
      canChangeMemberRole({
        actorRole: 'owner',
        targetCurrentRole: 'member',
        targetNewRole: 'owner',
        isSelf: false,
        ownerCount: 1,
      }).allowed,
      false,
    );
    assert.equal(
      canChangeMemberRole({
        actorRole: 'owner',
        targetCurrentRole: 'member',
        targetNewRole: 'admin',
        isSelf: false,
        ownerCount: 1,
      }).allowed,
      true,
    );
    assert.equal(
      canChangeMemberRole({
        actorRole: 'admin',
        targetCurrentRole: 'member',
        targetNewRole: 'admin',
        isSelf: false,
        ownerCount: 1,
      }).allowed,
      false,
    );
    assert.equal(
      canChangeMemberRole({
        actorRole: 'member',
        targetCurrentRole: 'member',
        targetNewRole: 'admin',
        isSelf: false,
        ownerCount: 1,
      }).allowed,
      false,
    );
  });

  it('protects final owner from removal and allows valid departures', () => {
    assert.equal(
      canRemoveMember({ actorRole: 'owner', targetRole: 'owner', isSelf: true, ownerCount: 1 })
        .allowed,
      false,
    );
    assert.equal(
      canRemoveMember({ actorRole: 'member', targetRole: 'member', isSelf: true, ownerCount: 1 })
        .allowed,
      true,
    );
    assert.equal(
      canRemoveMember({ actorRole: 'admin', targetRole: 'member', isSelf: false, ownerCount: 1 })
        .allowed,
      true,
    );
    assert.equal(
      canRemoveMember({ actorRole: 'admin', targetRole: 'admin', isSelf: false, ownerCount: 1 })
        .allowed,
      false,
    );
    assert.equal(
      canRemoveMember({ actorRole: 'member', targetRole: 'member', isSelf: false, ownerCount: 1 })
        .allowed,
      false,
    );
  });

  it('restricts ownership transfer to owners targeting another member', () => {
    assert.equal(canTransferOwnership('owner', false), true);
    assert.equal(canTransferOwnership('owner', true), false);
    assert.equal(canTransferOwnership('admin', false), false);
    assert.equal(canTransferOwnership('member', false), false);
  });
});
