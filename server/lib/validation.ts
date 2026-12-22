import { z } from 'zod';

const strongPasswordSchema = z
  .string()
  .min(8, 'Use at least 8 characters for your password.')
  .max(128, 'Password must be 128 characters or fewer.')
  .refine(
    (pw) => {
      let variety = 0;
      if (/[a-z]/.test(pw)) variety += 1;
      if (/[A-Z]/.test(pw)) variety += 1;
      if (/[0-9]/.test(pw)) variety += 1;
      if (/[^A-Za-z0-9]/.test(pw)) variety += 1;
      return variety >= 2;
    },
    'Mix letters, numbers, or symbols for a stronger password.',
  );

export const emailSchema = z
  .string()
  .trim()
  .min(1, 'Please enter your email address.')
  .max(254, 'Email address is too long.')
  .email('Enter a valid email address.')
  .transform((val) => val.toLowerCase());

export const signupSchema = z
  .object({
    fullName: z
      .string()
      .trim()
      .min(2, 'Name must be at least 2 characters.')
      .max(100, 'Name must be 100 characters or fewer.'),
    email: emailSchema,
    password: strongPasswordSchema,
    confirmPassword: z.string().min(1, 'Please confirm your password.'),
    acceptTerms: z.literal(true, {
      message: 'Please accept the terms and privacy policy to continue.',
    }),
  })
  .refine((data) => data.password === data.confirmPassword, {
    path: ['confirmPassword'],
    message: 'Passwords do not match.',
  });

export const loginSchema = z.object({
  email: emailSchema,
  password: z.string().min(1, 'Please enter your password.').max(128),
  rememberMe: z.boolean().optional().default(false),
});

export const googleAuthSchema = z.object({
  idToken: z.string().min(20, 'Missing Google authentication token.'),
  rememberMe: z.boolean().optional().default(true),
});

export const forgotPasswordSchema = z.object({
  email: emailSchema,
});

export const resetPasswordSchema = z
  .object({
    token: z.string().trim().min(16, 'Invalid reset token.').max(256),
    password: strongPasswordSchema,
    confirmPassword: z.string().min(1, 'Please confirm your new password.'),
  })
  .refine((data) => data.password === data.confirmPassword, {
    path: ['confirmPassword'],
    message: 'Passwords do not match.',
  });

export const verifyEmailSchema = z.object({
  token: z.string().trim().min(16, 'Invalid verification token.').max(256),
});

export const updateProfileSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, 'Name must be at least 2 characters.')
    .max(100, 'Name must be 100 characters or fewer.'),
});

export const changePasswordSchema = z
  .object({
    currentPassword: z.string().max(128).optional().default(''),
    newPassword: strongPasswordSchema,
    confirmNewPassword: z.string().min(1, 'Please confirm your new password.'),
  })
  .refine((data) => data.newPassword === data.confirmNewPassword, {
    path: ['confirmNewPassword'],
    message: 'Passwords do not match.',
  });

export const workspaceCreateSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, 'Workspace name must be at least 2 characters.')
    .max(80, 'Workspace name must be 80 characters or fewer.'),
  description: z
    .string()
    .trim()
    .max(280, 'Description must be 280 characters or fewer.')
    .optional()
    .nullable()
    .transform((val) => (val && val.length > 0 ? val : null)),
});

export const workspaceUpdateSchema = workspaceCreateSchema;

export const workspaceDeleteSchema = z.object({
  confirmName: z.string().trim().min(1, 'Please enter the workspace name to confirm deletion.'),
});

export const inviteMemberSchema = z.object({
  email: emailSchema,
  role: z.enum(['admin', 'member']),
});

export const acceptInvitationSchema = z.object({
  token: z.string().trim().min(16, 'Invalid invitation token.').max(256),
});

export const updateMemberRoleSchema = z.object({
  role: z.enum(['admin', 'member']),
});

export const transferOwnershipSchema = z.object({
  newOwnerMemberId: z.string().uuid('Invalid member identifier.'),
});

export const uuidParamSchema = z.string().uuid('Invalid identifier.');
