import { and, eq, gt, isNull, ne } from 'drizzle-orm';
import { db } from '../../src/db/index.ts';
import {
  authSessions,
  emailVerificationTokens,
  passwordResetTokens,
  users,
} from '../../src/db/schema.ts';
import { adminAuth } from '../../src/lib/firebase-admin.ts';
import { getAppUrl } from '../lib/cookies.ts';
import {
  generateSecureToken,
  hashPassword,
  hashToken,
  normalizeEmail,
  verifyPassword,
} from '../lib/crypto.ts';
import { escapeHtml, isEmailProviderConfigured, sendTransactionalEmail } from '../lib/email.ts';
import { AppError, isPgErrorCode } from '../lib/errors.ts';
import type { SafeUser } from '../middleware/auth.ts';

const SHORT_SESSION_MS = 24 * 60 * 60 * 1000; // 24 hours
const REMEMBER_SESSION_MS = 30 * 24 * 60 * 60 * 1000; // 30 days
const RESET_TOKEN_MS = 60 * 60 * 1000; // 1 hour
const VERIFY_TOKEN_MS = 24 * 60 * 60 * 1000; // 24 hours

function toSafeUser(row: {
  id: string;
  name: string;
  email: string;
  avatarUrl: string | null;
  emailVerifiedAt: Date | null;
  passwordHash: string | null;
  activeWorkspaceId: string | null;
  createdAt: Date;
  updatedAt: Date;
}): SafeUser {
  return {
    id: row.id,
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

export async function createSession(
  userId: string,
  rememberMe: boolean,
): Promise<{ rawToken: string; expiresAt: Date; sessionId: string }> {
  const rawToken = generateSecureToken(32);
  const tokenHash = hashToken(rawToken);
  const expiresAt = new Date(Date.now() + (rememberMe ? REMEMBER_SESSION_MS : SHORT_SESSION_MS));

  const [created] = await db
    .insert(authSessions)
    .values({
      userId,
      tokenHash,
      rememberMe,
      expiresAt,
    })
    .returning({ id: authSessions.id });

  return { rawToken, expiresAt, sessionId: created.id };
}

export async function revokeSessionById(sessionId: string): Promise<void> {
  await db.delete(authSessions).where(eq(authSessions.id, sessionId));
}

export async function revokeOtherUserSessions(
  userId: string,
  keepSessionId?: string,
): Promise<void> {
  if (keepSessionId) {
    await db
      .delete(authSessions)
      .where(and(eq(authSessions.userId, userId), ne(authSessions.id, keepSessionId)));
  } else {
    await db.delete(authSessions).where(eq(authSessions.userId, userId));
  }
}

export async function issueEmailVerification(user: {
  id: string;
  name: string;
  email: string;
}): Promise<{ emailSent: boolean; emailProviderConfigured: boolean; message?: string }> {
  const rawToken = generateSecureToken(32);
  const tokenHash = hashToken(rawToken);
  const expiresAt = new Date(Date.now() + VERIFY_TOKEN_MS);

  await db.transaction(async (tx) => {
    await tx
      .update(emailVerificationTokens)
      .set({ usedAt: new Date() })
      .where(and(eq(emailVerificationTokens.userId, user.id), isNull(emailVerificationTokens.usedAt)));

    await tx.insert(emailVerificationTokens).values({
      userId: user.id,
      tokenHash,
      expiresAt,
    });
  });

  const verifyUrl = `${getAppUrl()}/verify-email?token=${encodeURIComponent(rawToken)}`;
  const delivery = await sendTransactionalEmail({
    to: user.email,
    subject: 'Verify your Taskora email address',
    text: `Hi ${user.name},\n\nConfirm your email address for Taskora by opening this link (valid for 24 hours):\n${verifyUrl}\n\nIf you did not create a Taskora account, you can ignore this email.`,
    html: `<p>Hi ${escapeHtml(user.name)},</p><p>Confirm your email address for Taskora by selecting the link below (valid for 24 hours):</p><p><a href="${escapeHtml(verifyUrl)}">Verify email address</a></p><p>If you did not create a Taskora account, you can ignore this email.</p>`,
  });

  return {
    emailSent: delivery.delivered,
    emailProviderConfigured: delivery.configured,
    message: delivery.reason,
  };
}

export async function signupWithEmail(input: {
  fullName: string;
  email: string;
  password: string;
}): Promise<{
  user: SafeUser;
  session: { rawToken: string; expiresAt: Date; sessionId: string };
  verification: { emailSent: boolean; emailProviderConfigured: boolean; message?: string };
}> {
  const email = normalizeEmail(input.email);
  const passwordHash = await hashPassword(input.password);

  try {
    const [created] = await db
      .insert(users)
      .values({
        name: input.fullName.trim(),
        email,
        passwordHash,
      })
      .returning();

    const session = await createSession(created.id, false);
    const verification = await issueEmailVerification({
      id: created.id,
      name: created.name,
      email: created.email,
    });

    return {
      user: toSafeUser(created),
      session,
      verification,
    };
  } catch (error) {
    if (isPgErrorCode(error, '23505')) {
      throw new AppError(
        409,
        'An account with this email address already exists. Try signing in instead.',
        'EMAIL_EXISTS',
        { email: 'An account with this email address already exists.' },
      );
    }
    console.error('Signup failed:', error);
    throw new AppError(500, 'Could not create your account right now.', 'SIGNUP_FAILED');
  }
}

export async function loginWithEmail(input: {
  email: string;
  password: string;
  rememberMe: boolean;
}): Promise<{
  user: SafeUser;
  session: { rawToken: string; expiresAt: Date; sessionId: string };
}> {
  const email = normalizeEmail(input.email);

  const rows = await db.select().from(users).where(eq(users.email, email)).limit(1);
  const user = rows[0];

  if (!user || !user.passwordHash) {
    // Perform a dummy verify to reduce timing differences.
    await verifyPassword(input.password, 'scrypt$00000000000000000000000000000000$00');
    throw new AppError(401, 'Invalid email or password.', 'INVALID_CREDENTIALS');
  }

  const valid = await verifyPassword(input.password, user.passwordHash);
  if (!valid) {
    throw new AppError(401, 'Invalid email or password.', 'INVALID_CREDENTIALS');
  }

  const session = await createSession(user.id, input.rememberMe);
  return { user: toSafeUser(user), session };
}

export async function authenticateWithGoogleIdToken(input: {
  idToken: string;
  rememberMe: boolean;
}): Promise<{
  user: SafeUser;
  session: { rawToken: string; expiresAt: Date; sessionId: string };
}> {
  let decoded;
  try {
    decoded = await adminAuth.verifyIdToken(input.idToken);
  } catch (error) {
    console.error('Google ID token verification failed:', error);
    throw new AppError(401, 'Google sign-in could not be verified. Please try again.', 'INVALID_GOOGLE_TOKEN');
  }

  const email = decoded.email ? normalizeEmail(decoded.email) : '';
  if (!email) {
    throw new AppError(400, 'Your Google account did not provide an email address.', 'MISSING_EMAIL');
  }

  if (decoded.email_verified === false) {
    throw new AppError(403, 'Please verify your email address with Google before signing in.', 'UNVERIFIED_GOOGLE_EMAIL');
  }

  const displayName =
    (typeof decoded.name === 'string' && decoded.name.trim()) ||
    email.split('@')[0] ||
    'Taskora user';
  const picture = typeof decoded.picture === 'string' ? decoded.picture : null;

  try {
    // 1. Check by firebaseUid first.
    const byUid = await db
      .select()
      .from(users)
      .where(eq(users.firebaseUid, decoded.uid))
      .limit(1);

    let userRecord = byUid[0];

    if (!userRecord) {
      // 2. Link existing verified-email account instead of creating a duplicate user.
      const byEmail = await db.select().from(users).where(eq(users.email, email)).limit(1);
      if (byEmail[0]) {
        const [updated] = await db
          .update(users)
          .set({
            firebaseUid: decoded.uid,
            emailVerifiedAt: byEmail[0].emailVerifiedAt ?? new Date(),
            avatarUrl: byEmail[0].avatarUrl ?? picture,
            updatedAt: new Date(),
          })
          .where(eq(users.id, byEmail[0].id))
          .returning();
        userRecord = updated;
      } else {
        const [inserted] = await db
          .insert(users)
          .values({
            firebaseUid: decoded.uid,
            name: displayName.slice(0, 100),
            email,
            avatarUrl: picture,
            emailVerifiedAt: new Date(),
          })
          .returning();
        userRecord = inserted;
      }
    }

    const session = await createSession(userRecord.id, input.rememberMe);
    return { user: toSafeUser(userRecord), session };
  } catch (error) {
    console.error('Google account sync failed:', error);
    throw new AppError(500, 'Could not complete Google sign-in right now.', 'GOOGLE_AUTH_FAILED');
  }
}

export async function requestPasswordReset(emailInput: string): Promise<{
  emailProviderConfigured: boolean;
  emailSent: boolean;
}> {
  const email = normalizeEmail(emailInput);
  const configured = isEmailProviderConfigured();

  const rows = await db
    .select({ id: users.id, name: users.name, email: users.email })
    .from(users)
    .where(eq(users.email, email))
    .limit(1);

  const user = rows[0];
  if (!user) {
    // Never reveal whether the account exists.
    return { emailProviderConfigured: configured, emailSent: false };
  }

  const rawToken = generateSecureToken(32);
  const tokenHash = hashToken(rawToken);
  const expiresAt = new Date(Date.now() + RESET_TOKEN_MS);

  await db.transaction(async (tx) => {
    await tx
      .update(passwordResetTokens)
      .set({ usedAt: new Date() })
      .where(and(eq(passwordResetTokens.userId, user.id), isNull(passwordResetTokens.usedAt)));

    await tx.insert(passwordResetTokens).values({
      userId: user.id,
      tokenHash,
      expiresAt,
    });
  });

  const resetUrl = `${getAppUrl()}/reset-password?token=${encodeURIComponent(rawToken)}`;
  const delivery = await sendTransactionalEmail({
    to: user.email,
    subject: 'Reset your Taskora password',
    text: `Hi ${user.name},\n\nWe received a request to reset your Taskora password. Open this link within 1 hour to choose a new password:\n${resetUrl}\n\nIf you did not request this, you can safely ignore this email.`,
    html: `<p>Hi ${escapeHtml(user.name)},</p><p>We received a request to reset your Taskora password. Select the link below within 1 hour to choose a new password:</p><p><a href="${escapeHtml(resetUrl)}">Reset password</a></p><p>If you did not request this, you can safely ignore this email.</p>`,
  });

  return {
    emailProviderConfigured: delivery.configured,
    emailSent: delivery.delivered,
  };
}

export async function resetPasswordWithToken(input: {
  token: string;
  password: string;
}): Promise<void> {
  const tokenHash = hashToken(input.token);
  const now = new Date();
  const newPasswordHash = await hashPassword(input.password);

  await db.transaction(async (tx) => {
    // Single-use atomic claim prevents concurrent token reuse races.
    const [claimed] = await tx
      .update(passwordResetTokens)
      .set({ usedAt: now })
      .where(
        and(
          eq(passwordResetTokens.tokenHash, tokenHash),
          isNull(passwordResetTokens.usedAt),
          gt(passwordResetTokens.expiresAt, now),
        ),
      )
      .returning({ id: passwordResetTokens.id, userId: passwordResetTokens.userId });

    if (!claimed) {
      throw new AppError(
        400,
        'This password reset link is invalid, expired, or has already been used.',
        'INVALID_RESET_TOKEN',
      );
    }

    await tx
      .update(users)
      .set({
        passwordHash: newPasswordHash,
        updatedAt: now,
      })
      .where(eq(users.id, claimed.userId));

    // Invalidate all existing sessions after password reset.
    await tx.delete(authSessions).where(eq(authSessions.userId, claimed.userId));
  });
}

export async function verifyEmailWithToken(rawToken: string): Promise<void> {
  const tokenHash = hashToken(rawToken);
  const now = new Date();

  await db.transaction(async (tx) => {
    const [claimed] = await tx
      .update(emailVerificationTokens)
      .set({ usedAt: now })
      .where(
        and(
          eq(emailVerificationTokens.tokenHash, tokenHash),
          isNull(emailVerificationTokens.usedAt),
          gt(emailVerificationTokens.expiresAt, now),
        ),
      )
      .returning({ id: emailVerificationTokens.id, userId: emailVerificationTokens.userId });

    if (!claimed) {
      throw new AppError(
        400,
        'This verification link is invalid, expired, or has already been used.',
        'INVALID_VERIFICATION_TOKEN',
      );
    }

    await tx
      .update(users)
      .set({
        emailVerifiedAt: now,
        updatedAt: now,
      })
      .where(eq(users.id, claimed.userId));
  });
}

export async function updateUserProfile(userId: string, name: string): Promise<SafeUser> {
  const [updated] = await db
    .update(users)
    .set({
      name: name.trim(),
      updatedAt: new Date(),
    })
    .where(eq(users.id, userId))
    .returning();

  if (!updated) {
    throw new AppError(404, 'Account not found.', 'USER_NOT_FOUND');
  }

  return toSafeUser(updated);
}

export async function changeUserPassword(params: {
  userId: string;
  currentSessionId: string;
  currentPassword?: string;
  newPassword: string;
}): Promise<void> {
  const rows = await db
    .select({ id: users.id, passwordHash: users.passwordHash })
    .from(users)
    .where(eq(users.id, params.userId))
    .limit(1);

  const user = rows[0];
  if (!user) {
    throw new AppError(404, 'Account not found.', 'USER_NOT_FOUND');
  }

  if (user.passwordHash) {
    if (!params.currentPassword) {
      throw new AppError(400, 'Please enter your current password.', 'CURRENT_PASSWORD_REQUIRED', {
        currentPassword: 'Please enter your current password.',
      });
    }
    const valid = await verifyPassword(params.currentPassword, user.passwordHash);
    if (!valid) {
      throw new AppError(400, 'Your current password is incorrect.', 'WRONG_CURRENT_PASSWORD', {
        currentPassword: 'Your current password is incorrect.',
      });
    }
  }

  const newHash = await hashPassword(params.newPassword);
  await db
    .update(users)
    .set({ passwordHash: newHash, updatedAt: new Date() })
    .where(eq(users.id, params.userId));

  // Revoke all other sessions while keeping the current active session alive.
  await revokeOtherUserSessions(params.userId, params.currentSessionId);
}
