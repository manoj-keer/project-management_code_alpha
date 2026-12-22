import { Router } from 'express';
import { clearSessionCookie, setSessionCookie } from '../lib/cookies.ts';
import { isEmailProviderConfigured } from '../lib/email.ts';
import { AppError } from '../lib/errors.ts';
import {
  forgotPasswordSchema,
  googleAuthSchema,
  loginSchema,
  resetPasswordSchema,
  signupSchema,
  verifyEmailSchema,
} from '../lib/validation.ts';
import {
  attachSession,
  authRateLimiter,
  requireAuth,
  requireSameOrigin,
  sensitiveTokenRateLimiter,
  type AuthenticatedRequest,
} from '../middleware/auth.ts';
import {
  authenticateWithGoogleIdToken,
  issueEmailVerification,
  loginWithEmail,
  requestPasswordReset,
  resetPasswordWithToken,
  revokeSessionById,
  signupWithEmail,
  verifyEmailWithToken,
} from '../services/authService.ts';
import { listWorkspacesForUser } from '../services/workspaceService.ts';

export const authRouter = Router();

authRouter.get('/me', attachSession, async (req: AuthenticatedRequest, res, next) => {
  try {
    if (!req.user) {
      res.json({
        authenticated: false,
        user: null,
        workspaces: [],
        activeWorkspace: null,
        capabilities: {
          emailDeliveryConfigured: isEmailProviderConfigured(),
          avatarUploadConfigured: false,
        },
      });
      return;
    }

    const userWorkspaces = await listWorkspacesForUser(req.user.id);
    const activeWorkspace =
      userWorkspaces.find((w) => w.id === req.user!.activeWorkspaceId) ??
      userWorkspaces[0] ??
      null;

    res.json({
      authenticated: true,
      user: req.user,
      workspaces: userWorkspaces,
      activeWorkspace,
      capabilities: {
        emailDeliveryConfigured: isEmailProviderConfigured(),
        avatarUploadConfigured: false,
      },
    });
  } catch (error) {
    next(error);
  }
});

authRouter.post('/signup', requireSameOrigin, authRateLimiter, async (req, res, next) => {
  try {
    const parsed = signupSchema.parse(req.body);
    const result = await signupWithEmail(parsed);
    setSessionCookie(req, res, result.session.rawToken, result.session.expiresAt);

    res.status(201).json({
      user: result.user,
      workspaces: [],
      activeWorkspace: null,
      verification: result.verification,
    });
  } catch (error) {
    next(error);
  }
});

authRouter.post('/login', requireSameOrigin, authRateLimiter, async (req, res, next) => {
  try {
    const parsed = loginSchema.parse(req.body);
    const result = await loginWithEmail(parsed);
    setSessionCookie(req, res, result.session.rawToken, result.session.expiresAt);

    const userWorkspaces = await listWorkspacesForUser(result.user.id);
    const activeWorkspace =
      userWorkspaces.find((w) => w.id === result.user.activeWorkspaceId) ??
      userWorkspaces[0] ??
      null;

    res.json({
      user: result.user,
      workspaces: userWorkspaces,
      activeWorkspace,
    });
  } catch (error) {
    next(error);
  }
});

authRouter.post('/google', requireSameOrigin, authRateLimiter, async (req, res, next) => {
  try {
    const parsed = googleAuthSchema.parse(req.body);
    const result = await authenticateWithGoogleIdToken(parsed);
    setSessionCookie(req, res, result.session.rawToken, result.session.expiresAt);

    const userWorkspaces = await listWorkspacesForUser(result.user.id);
    const activeWorkspace =
      userWorkspaces.find((w) => w.id === result.user.activeWorkspaceId) ??
      userWorkspaces[0] ??
      null;

    res.json({
      user: result.user,
      workspaces: userWorkspaces,
      activeWorkspace,
    });
  } catch (error) {
    next(error);
  }
});

authRouter.post('/logout', requireSameOrigin, attachSession, async (req: AuthenticatedRequest, res, next) => {
  try {
    if (req.sessionId) {
      await revokeSessionById(req.sessionId);
    }
    clearSessionCookie(req, res);
    res.json({ ok: true });
  } catch (error) {
    next(error);
  }
});

authRouter.post(
  '/forgot-password',
  requireSameOrigin,
  sensitiveTokenRateLimiter,
  async (req, res, next) => {
    try {
      const parsed = forgotPasswordSchema.parse(req.body);
      const delivery = await requestPasswordReset(parsed.email);

      // Identical response regardless of whether email exists (prevents account enumeration).
      res.json({
        ok: true,
        emailProviderConfigured: delivery.emailProviderConfigured,
        emailSent: delivery.emailSent,
        message: delivery.emailProviderConfigured
          ? 'If an account matches that email address, we have sent password reset instructions.'
          : 'Email delivery is not configured on this server yet, so reset emails cannot be sent right now.',
      });
    } catch (error) {
      next(error);
    }
  },
);

authRouter.post(
  '/reset-password',
  requireSameOrigin,
  sensitiveTokenRateLimiter,
  async (req, res, next) => {
    try {
      const parsed = resetPasswordSchema.parse(req.body);
      await resetPasswordWithToken({
        token: parsed.token,
        password: parsed.password,
      });
      clearSessionCookie(req, res);
      res.json({
        ok: true,
        message: 'Your password has been updated. Please sign in with your new password.',
      });
    } catch (error) {
      next(error);
    }
  },
);

authRouter.post(
  '/verify-email',
  requireSameOrigin,
  sensitiveTokenRateLimiter,
  async (req, res, next) => {
    try {
      const parsed = verifyEmailSchema.parse(req.body);
      await verifyEmailWithToken(parsed.token);
      res.json({
        ok: true,
        message: 'Your email address has been verified.',
      });
    } catch (error) {
      next(error);
    }
  },
);

authRouter.post(
  '/resend-verification',
  requireSameOrigin,
  sensitiveTokenRateLimiter,
  requireAuth,
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const user = req.user!;
      if (user.emailVerifiedAt) {
        throw new AppError(400, 'Your email address is already verified.', 'ALREADY_VERIFIED');
      }

      const result = await issueEmailVerification({
        id: user.id,
        name: user.name,
        email: user.email,
      });

      res.json({
        ok: result.emailSent,
        emailProviderConfigured: result.emailProviderConfigured,
        emailSent: result.emailSent,
        message: result.emailSent
          ? 'Verification email sent. Please check your inbox.'
          : 'Email delivery is not configured on this server yet, so the verification email could not be sent.',
      });
    } catch (error) {
      next(error);
    }
  },
);
