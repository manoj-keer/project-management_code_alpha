import { and, eq, gt } from 'drizzle-orm';
import type { NextFunction, Request, Response } from 'express';
import rateLimit from 'express-rate-limit';
import { db } from '../../src/db/index.ts';
import { authSessions, users, workspaceMembers } from '../../src/db/schema.ts';
import type { WorkspaceRole } from '../lib/auth-policy.ts';
import { isRequestOriginAllowed, SESSION_COOKIE_NAME } from '../lib/cookies.ts';
import { hashToken } from '../lib/crypto.ts';
import { AppError } from '../lib/errors.ts';
import { uuidParamSchema } from '../lib/validation.ts';

export interface SafeUser {
  id: string;
  name: string;
  email: string;
  avatarUrl: string | null;
  emailVerifiedAt: Date | null;
  hasPassword: boolean;
  activeWorkspaceId: string | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface AuthenticatedRequest extends Request {
  user?: SafeUser;
  sessionId?: string;
  workspaceMembership?: {
    id: string;
    workspaceId: string;
    role: WorkspaceRole;
    joinedAt: Date;
  };
}

export function requireSameOrigin(req: Request, _res: Response, next: NextFunction): void {
  const method = req.method.toUpperCase();
  if (method === 'GET' || method === 'HEAD' || method === 'OPTIONS') {
    next();
    return;
  }

  if (!isRequestOriginAllowed(req)) {
    next(new AppError(403, 'Request origin is not permitted.', 'FORBIDDEN_ORIGIN'));
    return;
  }

  next();
}

export async function attachSession(
  req: AuthenticatedRequest,
  _res: Response,
  next: NextFunction,
): Promise<void> {
  const rawToken = req.cookies?.[SESSION_COOKIE_NAME];
  if (!rawToken || typeof rawToken !== 'string' || rawToken.length < 32) {
    next();
    return;
  }

  try {
    const tokenHash = hashToken(rawToken);
    const now = new Date();

    const rows = await db
      .select({
        sessionId: authSessions.id,
        userId: users.id,
        name: users.name,
        email: users.email,
        avatarUrl: users.avatarUrl,
        emailVerifiedAt: users.emailVerifiedAt,
        passwordHash: users.passwordHash,
        activeWorkspaceId: users.activeWorkspaceId,
        createdAt: users.createdAt,
        updatedAt: users.updatedAt,
      })
      .from(authSessions)
      .innerJoin(users, eq(authSessions.userId, users.id))
      .where(and(eq(authSessions.tokenHash, tokenHash), gt(authSessions.expiresAt, now)))
      .limit(1);

    const row = rows[0];
    if (row) {
      req.sessionId = row.sessionId;
      req.user = {
        id: row.userId,
        name: row.name,
        email: row.email,
        avatarUrl: row.avatarUrl,
        emailVerifiedAt: row.emailVerifiedAt,
        hasPassword: Boolean(row.passwordHash),
        activeWorkspaceId: row.activeWorkspaceId,
        createdAt: row.createdAt,
        updatedAt: row.updatedAt,
      };
    }

    next();
  } catch (error) {
    console.error('Session lookup failed:', error);
    next(new AppError(500, 'Unable to verify your session right now.', 'SESSION_ERROR'));
  }
}

export async function requireAuth(
  req: AuthenticatedRequest,
  _res: Response,
  next: NextFunction,
): Promise<void> {
  await attachSession(req, _res, (err?: unknown) => {
    if (err) {
      next(err);
      return;
    }
    if (!req.user || !req.sessionId) {
      next(new AppError(401, 'Please sign in to continue.', 'UNAUTHORIZED'));
      return;
    }
    next();
  });
}

export function requireWorkspaceMember(allowedRoles?: WorkspaceRole[]) {
  return async (
    req: AuthenticatedRequest,
    _res: Response,
    next: NextFunction,
  ): Promise<void> => {
    if (!req.user) {
      next(new AppError(401, 'Please sign in to continue.', 'UNAUTHORIZED'));
      return;
    }

    const parsedId = uuidParamSchema.safeParse(req.params['workspaceId']);
    if (!parsedId.success) {
      next(new AppError(400, 'Invalid workspace identifier.', 'INVALID_WORKSPACE_ID'));
      return;
    }

    try {
      const rows = await db
        .select({
          id: workspaceMembers.id,
          workspaceId: workspaceMembers.workspaceId,
          role: workspaceMembers.role,
          joinedAt: workspaceMembers.joinedAt,
        })
        .from(workspaceMembers)
        .where(
          and(
            eq(workspaceMembers.workspaceId, parsedId.data),
            eq(workspaceMembers.userId, req.user.id),
          ),
        )
        .limit(1);

      const membership = rows[0];
      if (!membership) {
        next(new AppError(403, 'You do not have access to this workspace.', 'WORKSPACE_FORBIDDEN'));
        return;
      }

      if (allowedRoles && !allowedRoles.includes(membership.role)) {
        next(
          new AppError(
            403,
            'You do not have permission to perform this action in this workspace.',
            'INSUFFICIENT_ROLE',
          ),
        );
        return;
      }

      req.workspaceMembership = membership;
      next();
    } catch (error) {
      console.error('Workspace membership check failed:', error);
      next(new AppError(500, 'Unable to verify workspace access.', 'MEMBERSHIP_CHECK_FAILED'));
    }
  };
}

export const authRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 25,
  standardHeaders: true,
  legacyHeaders: false,
  validate: { xForwardedForHeader: false },
  message: {
    error: 'Too many attempts. Please wait a few minutes and try again.',
    code: 'RATE_LIMITED',
  },
});

export const sensitiveTokenRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 10,
  standardHeaders: true,
  legacyHeaders: false,
  validate: { xForwardedForHeader: false },
  message: {
    error: 'Too many requests. Please wait a few minutes before trying again.',
    code: 'RATE_LIMITED',
  },
});
