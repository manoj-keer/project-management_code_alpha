import React, { useState } from 'react';
import { AlertCircle, ArrowLeft, CheckCircle2 } from 'lucide-react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  Button,
  buttonStyles,
  FormField,
  PasswordInput,
  PasswordStrengthMeter,
} from '../../components/ui';
import { AuthLayout } from '../../layouts/AuthLayout';
import { ApiError, apiFetch } from '../../lib/api';
import { focusFirstInvalidField } from '../../utils/focus';
import { evaluatePasswordStrength } from '../../utils/validation';

export function ResetPasswordPage() {
  const [searchParams] = useSearchParams();
  const token = searchParams.get('token') || '';

  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [fieldErrors, setFieldErrors] = useState<{ password?: string; confirmPassword?: string }>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [completed, setCompleted] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setFormError(null);
    const nextErrors: { password?: string; confirmPassword?: string } = {};

    if (password.length < 8) {
      nextErrors.password = 'Use at least 8 characters for your password.';
    } else if (evaluatePasswordStrength(password).score < 2) {
      nextErrors.password = 'Mix letters, numbers, or symbols for a stronger password.';
    }

    if (confirmPassword !== password) {
      nextErrors.confirmPassword = 'Passwords do not match.';
    }

    setFieldErrors(nextErrors);
    if (nextErrors.password || nextErrors.confirmPassword) {
      const invalidIds: string[] = [];
      if (nextErrors.password) invalidIds.push('reset-password');
      if (nextErrors.confirmPassword) invalidIds.push('reset-confirm-password');
      focusFirstInvalidField(invalidIds);
      return;
    }

    setSubmitting(true);
    try {
      await apiFetch<{ ok: boolean; message: string }>('/api/auth/reset-password', {
        method: 'POST',
        body: JSON.stringify({ token, password, confirmPassword }),
      });
      setCompleted(true);
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.fieldErrors) setFieldErrors(err.fieldErrors);
        setFormError(err.message);
      } else {
        setFormError('Could not update your password. Please try again.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  if (!token) {
    return (
      <AuthLayout>
        <div className="space-y-4">
          <h1 className="font-display text-[26px] font-semibold tracking-[-0.02em] text-ink">
            Invalid reset link
          </h1>
          <p className="text-[14px] leading-6 text-ink-secondary">
            This password reset link is missing a valid token. Request a new link to continue.
          </p>
          <Link to="/forgot-password" className={buttonStyles({ variant: 'primary', fullWidth: true })}>
            Request a new reset link
          </Link>
        </div>
      </AuthLayout>
    );
  }

  if (completed) {
    return (
      <AuthLayout>
        <div className="space-y-5">
          <div className="flex h-11 w-11 items-center justify-center rounded-[12px] bg-success-soft text-success-fg">
            <CheckCircle2 className="h-5 w-5" aria-hidden="true" />
          </div>
          <div>
            <h1 className="font-display text-[26px] font-semibold tracking-[-0.02em] text-ink">
              Password updated
            </h1>
            <p className="mt-1.5 text-[14px] leading-6 text-ink-secondary">
              Your password has been changed and previous sessions have been signed out.
            </p>
          </div>
          <Link to="/login" className={buttonStyles({ variant: 'primary', fullWidth: true, size: 'lg' })}>
            Sign in with new password
          </Link>
        </div>
      </AuthLayout>
    );
  }

  return (
    <AuthLayout>
      <div>
        <h1 className="font-display text-[26px] font-semibold tracking-[-0.02em] text-ink">
          Set a new password
        </h1>
        <p className="mt-1.5 text-[14px] leading-6 text-ink-secondary">
          Choose a strong password that you haven&apos;t used before.
        </p>

        {formError && (
          <div
            role="alert"
            className="mt-5 flex items-start gap-2.5 rounded-[10px] border border-danger/30 bg-danger-soft px-3.5 py-3 text-[13px] leading-5 text-danger-fg"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{formError}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} noValidate className="mt-6 space-y-4">
          <div className="space-y-2">
            <FormField id="reset-password" label="New password" error={fieldErrors.password} required>
              <PasswordInput
                id="reset-password"
                autoComplete="new-password"
                placeholder="Create a strong password"
                value={password}
                disabled={submitting}
                hasError={Boolean(fieldErrors.password)}
                aria-describedby={
                  fieldErrors.password ? 'reset-password-error' : 'reset-password-strength'
                }
                onChange={(event) => {
                  setPassword(event.target.value);
                  if (fieldErrors.password) setFieldErrors((prev) => ({ ...prev, password: undefined }));
                }}
              />
            </FormField>

            <PasswordStrengthMeter password={password} id="reset-password-strength" />
          </div>

          <FormField
            id="reset-confirm-password"
            label="Confirm new password"
            error={fieldErrors.confirmPassword}
            required
          >
            <PasswordInput
              id="reset-confirm-password"
              autoComplete="new-password"
              placeholder="Re-enter your new password"
              value={confirmPassword}
              disabled={submitting}
              hasError={Boolean(fieldErrors.confirmPassword)}
              onChange={(event) => {
                setConfirmPassword(event.target.value);
                if (fieldErrors.confirmPassword) {
                  setFieldErrors((prev) => ({ ...prev, confirmPassword: undefined }));
                }
              }}
            />
          </FormField>

          <Button type="submit" fullWidth size="lg" loading={submitting}>
            Update password
          </Button>
        </form>

        <div className="mt-6 text-center">
          <Link
            to="/login"
            className="inline-flex items-center gap-1.5 text-[13px] font-medium text-ink-secondary hover:text-ink transition-colors"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Back to sign in</span>
          </Link>
        </div>
      </div>
    </AuthLayout>
  );
}
