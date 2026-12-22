import { Router } from 'express';
import { changePasswordSchema, updateProfileSchema } from '../lib/validation.ts';
import { requireAuth, requireSameOrigin, type AuthenticatedRequest } from '../middleware/auth.ts';
import { changeUserPassword, updateUserProfile } from '../services/authService.ts';

export const usersRouter = Router();

usersRouter.get('/me', requireAuth, (req: AuthenticatedRequest, res) => {
  res.json({
    user: req.user,
    capabilities: {
      avatarUploadConfigured: false,
    },
  });
});

usersRouter.patch('/me', requireSameOrigin, requireAuth, async (req: AuthenticatedRequest, res, next) => {
  try {
    const parsed = updateProfileSchema.parse(req.body);
    const updated = await updateUserProfile(req.user!.id, parsed.name);
    res.json({ user: updated });
  } catch (error) {
    next(error);
  }
});

usersRouter.patch(
  '/me/password',
  requireSameOrigin,
  requireAuth,
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const parsed = changePasswordSchema.parse(req.body);
      await changeUserPassword({
        userId: req.user!.id,
        currentSessionId: req.sessionId!,
        currentPassword: parsed.currentPassword,
        newPassword: parsed.newPassword,
      });
      res.json({
        ok: true,
        message: 'Your password has been updated. Other active sessions were signed out.',
      });
    } catch (error) {
      next(error);
    }
  },
);
