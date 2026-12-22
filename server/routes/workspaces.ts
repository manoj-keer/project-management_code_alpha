import { Router } from 'express';
import { AppError } from '../lib/errors.ts';
import {
  acceptInvitationSchema,
  inviteMemberSchema,
  transferOwnershipSchema,
  updateMemberRoleSchema,
  uuidParamSchema,
  workspaceCreateSchema,
  workspaceDeleteSchema,
  workspaceUpdateSchema,
} from '../lib/validation.ts';
import {
  requireAuth,
  requireSameOrigin,
  requireWorkspaceMember,
  sensitiveTokenRateLimiter,
  type AuthenticatedRequest,
} from '../middleware/auth.ts';
import {
  acceptWorkspaceInvitation,
  createWorkspace,
  createWorkspaceInvitation,
  deleteWorkspace,
  getWorkspaceDetails,
  listWorkspaceInvitations,
  listWorkspaceMembers,
  listWorkspacesForUser,
  removeWorkspaceMember,
  revokeWorkspaceInvitation,
  switchActiveWorkspace,
  transferWorkspaceOwnership,
  updateWorkspace,
  updateWorkspaceMemberRole,
} from '../services/workspaceService.ts';

export const workspacesRouter = Router();
export const invitationsRouter = Router();

workspacesRouter.get('/', requireAuth, async (req: AuthenticatedRequest, res, next) => {
  try {
    const workspaces = await listWorkspacesForUser(req.user!.id);
    const activeWorkspace =
      workspaces.find((w) => w.id === req.user!.activeWorkspaceId) ?? workspaces[0] ?? null;

    res.json({ workspaces, activeWorkspace });
  } catch (error) {
    next(error);
  }
});

workspacesRouter.post('/', requireSameOrigin, requireAuth, async (req: AuthenticatedRequest, res, next) => {
  try {
    const parsed = workspaceCreateSchema.parse(req.body);
    const workspace = await createWorkspace({
      userId: req.user!.id,
      name: parsed.name,
      description: parsed.description,
    });
    res.status(201).json({ workspace });
  } catch (error) {
    next(error);
  }
});

workspacesRouter.get(
  '/:workspaceId',
  requireAuth,
  requireWorkspaceMember(),
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const workspace = await getWorkspaceDetails(
        req.workspaceMembership!.workspaceId,
        req.workspaceMembership!.role,
      );
      res.json({ workspace });
    } catch (error) {
      next(error);
    }
  },
);

workspacesRouter.patch(
  '/:workspaceId',
  requireSameOrigin,
  requireAuth,
  requireWorkspaceMember(['owner', 'admin']),
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const parsed = workspaceUpdateSchema.parse(req.body);
      const workspace = await updateWorkspace({
        workspaceId: req.workspaceMembership!.workspaceId,
        actorRole: req.workspaceMembership!.role,
        name: parsed.name,
        description: parsed.description,
      });
      res.json({ workspace });
    } catch (error) {
      next(error);
    }
  },
);

workspacesRouter.delete(
  '/:workspaceId',
  requireSameOrigin,
  requireAuth,
  requireWorkspaceMember(['owner']),
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const parsed = workspaceDeleteSchema.parse(req.body);
      await deleteWorkspace({
        workspaceId: req.workspaceMembership!.workspaceId,
        actorUserId: req.user!.id,
        actorRole: req.workspaceMembership!.role,
        confirmName: parsed.confirmName,
      });
      res.json({ ok: true });
    } catch (error) {
      next(error);
    }
  },
);

workspacesRouter.post(
  '/:workspaceId/switch',
  requireSameOrigin,
  requireAuth,
  requireWorkspaceMember(),
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const workspace = await switchActiveWorkspace(
        req.user!.id,
        req.workspaceMembership!.workspaceId,
      );
      res.json({ activeWorkspace: workspace });
    } catch (error) {
      next(error);
    }
  },
);

workspacesRouter.get(
  '/:workspaceId/members',
  requireAuth,
  requireWorkspaceMember(),
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const members = await listWorkspaceMembers(req.workspaceMembership!.workspaceId);
      res.json({ members });
    } catch (error) {
      next(error);
    }
  },
);

workspacesRouter.patch(
  '/:workspaceId/members/:memberId',
  requireSameOrigin,
  requireAuth,
  requireWorkspaceMember(['owner', 'admin']),
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const memberId = uuidParamSchema.parse(req.params['memberId']);
      const parsed = updateMemberRoleSchema.parse(req.body);
      const member = await updateWorkspaceMemberRole({
        workspaceId: req.workspaceMembership!.workspaceId,
        targetMemberId: memberId,
        actorUserId: req.user!.id,
        actorRole: req.workspaceMembership!.role,
        newRole: parsed.role,
      });
      res.json({ member });
    } catch (error) {
      next(error);
    }
  },
);

workspacesRouter.delete(
  '/:workspaceId/members/:memberId',
  requireSameOrigin,
  requireAuth,
  requireWorkspaceMember(),
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const memberId = uuidParamSchema.parse(req.params['memberId']);
      await removeWorkspaceMember({
        workspaceId: req.workspaceMembership!.workspaceId,
        targetMemberId: memberId,
        actorUserId: req.user!.id,
        actorRole: req.workspaceMembership!.role,
      });
      res.json({ ok: true });
    } catch (error) {
      next(error);
    }
  },
);

workspacesRouter.post(
  '/:workspaceId/transfer-ownership',
  requireSameOrigin,
  requireAuth,
  requireWorkspaceMember(['owner']),
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const parsed = transferOwnershipSchema.parse(req.body);
      await transferWorkspaceOwnership({
        workspaceId: req.workspaceMembership!.workspaceId,
        actorUserId: req.user!.id,
        actorMemberId: req.workspaceMembership!.id,
        actorRole: req.workspaceMembership!.role,
        newOwnerMemberId: parsed.newOwnerMemberId,
      });
      res.json({ ok: true });
    } catch (error) {
      next(error);
    }
  },
);

workspacesRouter.get(
  '/:workspaceId/invitations',
  requireAuth,
  requireWorkspaceMember(['owner', 'admin']),
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const invitations = await listWorkspaceInvitations(req.workspaceMembership!.workspaceId);
      res.json({ invitations });
    } catch (error) {
      next(error);
    }
  },
);

workspacesRouter.post(
  '/:workspaceId/invitations',
  requireSameOrigin,
  requireAuth,
  requireWorkspaceMember(['owner', 'admin']),
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const parsed = inviteMemberSchema.parse(req.body);
      const workspace = await getWorkspaceDetails(
        req.workspaceMembership!.workspaceId,
        req.workspaceMembership!.role,
      );
      const result = await createWorkspaceInvitation({
        workspaceId: workspace.id,
        workspaceName: workspace.name,
        inviterUserId: req.user!.id,
        inviterName: req.user!.name,
        actorRole: req.workspaceMembership!.role,
        email: parsed.email,
        role: parsed.role,
      });
      res.status(201).json(result);
    } catch (error) {
      next(error);
    }
  },
);

workspacesRouter.delete(
  '/:workspaceId/invitations/:invitationId',
  requireSameOrigin,
  requireAuth,
  requireWorkspaceMember(['owner', 'admin']),
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const invitationId = uuidParamSchema.parse(req.params['invitationId']);
      const result = await revokeWorkspaceInvitation({
        workspaceId: req.workspaceMembership!.workspaceId,
        invitationId,
        actorRole: req.workspaceMembership!.role,
      });
      res.json({ invitation: result });
    } catch (error) {
      next(error);
    }
  },
);

invitationsRouter.post(
  '/accept',
  requireSameOrigin,
  sensitiveTokenRateLimiter,
  requireAuth,
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const parsed = acceptInvitationSchema.parse(req.body);
      const result = await acceptWorkspaceInvitation({
        rawToken: parsed.token,
        userId: req.user!.id,
        userEmail: req.user!.email,
      });
      res.json(result);
    } catch (error) {
      if (error instanceof AppError) {
        next(error);
        return;
      }
      next(error);
    }
  },
);
