import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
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
} from './project-policy.ts';

describe('project and Kanban policy', () => {
  it('defines the four default Kanban columns with Done marked complete', () => {
    assert.deepEqual(
      DEFAULT_BOARD_COLUMNS.map((c) => c.name),
      ['To Do', 'In Progress', 'In Review', 'Done'],
    );
    assert.equal(DEFAULT_BOARD_COLUMNS[3].isDoneColumn, true);
    assert.equal(DEFAULT_BOARD_COLUMNS.filter((c) => c.isDoneColumn).length, 1);
  });

  it('enforces project viewing and modification permissions cleanly', () => {
    assert.equal(canCreateProject('owner'), true);
    assert.equal(canCreateProject('admin'), true);
    assert.equal(canCreateProject('member'), true);

    assert.equal(
      canViewProject({ workspaceRole: 'owner', isProjectOwner: false, isProjectMember: false }),
      true,
    );
    assert.equal(
      canViewProject({ workspaceRole: 'admin', isProjectOwner: false, isProjectMember: false }),
      true,
    );
    assert.equal(
      canViewProject({ workspaceRole: 'member', isProjectOwner: false, isProjectMember: false }),
      false,
    );
    assert.equal(
      canViewProject({ workspaceRole: 'member', isProjectOwner: false, isProjectMember: true }),
      true,
    );

    assert.equal(canUpdateProject({ workspaceRole: 'member', isProjectOwner: false }), false);
    assert.equal(canUpdateProject({ workspaceRole: 'member', isProjectOwner: true }), true);
    assert.equal(canDeleteProject({ workspaceRole: 'member', isProjectOwner: false }), false);
    assert.equal(canDeleteProject({ workspaceRole: 'admin', isProjectOwner: false }), true);
    assert.equal(
      canManageProjectMembers({ workspaceRole: 'member', isProjectOwner: false }),
      false,
    );
    assert.equal(
      canManageBoardColumns({ workspaceRole: 'member', isProjectOwner: false }),
      false,
    );
    assert.equal(
      canModifyBoardTasks({
        workspaceRole: 'member',
        isProjectOwner: false,
        isProjectMember: true,
      }),
      true,
    );
    assert.equal(
      canModifyBoardTasks({
        workspaceRole: 'member',
        isProjectOwner: false,
        isProjectMember: false,
      }),
      false,
    );
  });

  it('calculates real project progress and returns null when empty', () => {
    assert.equal(computeProjectProgress(0, 0), null);
    assert.equal(computeProjectProgress(4, 0), 0);
    assert.equal(computeProjectProgress(4, 1), 25);
    assert.equal(computeProjectProgress(3, 2), 67);
    assert.equal(computeProjectProgress(4, 4), 100);
    assert.equal(computeProjectProgress(2, 5), 100);
  });

  it('reorders board and task IDs cleanly within bounds', () => {
    assert.deepEqual(reorderIds(['a', 'b', 'c', 'd'], 'd', 1), ['a', 'd', 'b', 'c']);
    assert.deepEqual(reorderIds(['a', 'b', 'c'], 'a', 99), ['b', 'c', 'a']);
    assert.deepEqual(reorderIds(['a', 'b', 'c'], 'c', -3), ['c', 'a', 'b']);
    assert.deepEqual(reorderIds(['a', 'b'], 'missing', 0), ['a', 'b']);
  });
});
