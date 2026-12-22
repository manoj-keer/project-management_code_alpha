import React, { useState } from 'react';
import { AlertCircle } from 'lucide-react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  Button,
  Checkbox,
  Dialog,
  FormField,
  Input,
  PasswordInput,
  PasswordStrengthMeter,
} from '../../components/ui';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../hooks/useToast';
import { AuthLayout } from '../../layouts/AuthLayout';
import { ApiError } from '../../lib/api';
import type { ValidationErrors } from '../../types';
import { focusFirstInvalidField } from '../../utils/focus';
import { hasValidationErrors, validateSignupForm } from '../../utils/validation';
import { GoogleIcon } from './GoogleIcon';

function getSafeRedirect(raw: string | null): string {
  if (!raw || !raw.startsWith('/') || raw.startsWith('//')) return '/dashboard';
  return raw;
}

export function SignupPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const redirectTo = getSafeRedirect(searchParams.get('redirect'));

  const { signup, loginWithGoogle } = useAuth();
  const { showToast } = useToast();

  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [acceptTerms, setAcceptTerms] = useState(false);
  const [errors, setErrors] = useState<ValidationErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [termsDialogOpen, setTermsDialogOpen] = useState(false);

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setFormError(null);

    const nextErrors = validateSignupForm({
      fullName,
      email,
      password,
      confirmPassword,
      acceptTerms,
    });
    setErrors(nextErrors);

    if (hasValidationErrors(nextErrors)) {
      const invalidIds: string[] = [];
      if (nextErrors.fullName) invalidIds.push('signup-name');
      if (nextErrors.email) invalidIds.push('signup-email');
      if (nextErrors.password) invalidIds.push('signup-password');
      if (nextErrors.confirmPassword) invalidIds.push('signup-confirm-password');
      if (nextErrors.acceptTerms) invalidIds.push('signup-terms');
      focusFirstInvalidField(invalidIds);
      return;
    }

    setSubmitting(true);
    try {
      const result = await signup({
        fullName,
        email,
        password,
        confirmPassword,
        acceptTerms,
      });

      showToast({
        title: 'Account created',
        description: result.verification.emailSent
          ? 'Please check your inbox to verify your email address.'
          : 'Your account is ready. Email verification delivery is not configured yet.',
        variant: 'success',
      });
      navigate(redirectTo, { replace: true });
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.fieldErrors) setErrors(err.fieldErrors);
        setFormError(err.message);
      } else {
        setFormError('Could not create your account right now. Please try again.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleGoogleClick = async () => {
    setFormError(null);
    setGoogleLoading(true);
    try {
      await loginWithGoogle();
      showToast({
        title: 'Account connected',
        description: 'Welcome to Taskora.',
        variant: 'success',
      });
      navigate(redirectTo, { replace: true });
    } catch (err) {
      if (err instanceof ApiError) {
        setFormError(err.message);
      } else if (err instanceof Error && err.message.includes('popup-closed-by-user')) {
        setFormError(null);
      } else {
        setFormError('Google sign-up could not be completed. Please try again.');
      }
    } finally {
      setGoogleLoading(false);
    }
  };

  return (
    <AuthLayout>
      <div>
        <h1 className="font-display text-[26px] font-semibold tracking-[-0.02em] text-ink">
          Create your account
        </h1>
        <p className="mt-1.5 text-[14px] leading-6 text-ink-secondary">
          Get started with a calm workspace built for your team.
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
          <FormField id="signup-name" label="Full name" error={errors.fullName} required>
            <Input
              id="signup-name"
              name="fullName"
              type="text"
              autoComplete="name"
              placeholder="Enter your full name"
              value={fullName}
              disabled={submitting || googleLoading}
              hasError={Boolean(errors.fullName)}
              aria-describedby={errors.fullName ? 'signup-name-error' : undefined}
              onChange={(event) => {
                setFullName(event.target.value);
                if (errors.fullName) setErrors((prev) => ({ ...prev, fullName: undefined }));
              }}
            />
          </FormField>

          <FormField id="signup-email" label="Work or personal email" error={errors.email} required>
            <Input
              id="signup-email"
              name="email"
              type="email"
              autoComplete="email"
              placeholder="name@company.com"
              value={email}
              disabled={submitting || googleLoading}
              hasError={Boolean(errors.email)}
              aria-describedby={errors.email ? 'signup-email-error' : undefined}
              onChange={(event) => {
                setEmail(event.target.value);
                if (errors.email) setErrors((prev) => ({ ...prev, email: undefined }));
              }}
            />
          </FormField>

          <div className="space-y-2">
            <FormField id="signup-password" label="Password" error={errors.password} required>
              <PasswordInput
                id="signup-password"
                name="password"
                autoComplete="new-password"
                placeholder="Create a strong password"
                value={password}
                disabled={submitting || googleLoading}
                hasError={Boolean(errors.password)}
                aria-describedby={errors.password ? 'signup-password-error' : 'password-strength'}
                onChange={(event) => {
                  setPassword(event.target.value);
                  if (errors.password) setErrors((prev) => ({ ...prev, password: undefined }));
                }}
              />
            </FormField>

            <PasswordStrengthMeter password={password} id="password-strength" />
          </div>

          <FormField
            id="signup-confirm-password"
            label="Confirm password"
            error={errors.confirmPassword}
            required
          >
            <PasswordInput
              id="signup-confirm-password"
              name="confirmPassword"
              autoComplete="new-password"
              placeholder="Re-enter your password"
              value={confirmPassword}
              disabled={submitting || googleLoading}
              hasError={Boolean(errors.confirmPassword)}
              aria-describedby={
                errors.confirmPassword ? 'signup-confirm-password-error' : undefined
              }
              onChange={(event) => {
                setConfirmPassword(event.target.value);
                if (errors.confirmPassword) {
                  setErrors((prev) => ({ ...prev, confirmPassword: undefined }));
                }
              }}
            />
          </FormField>

          <div className="space-y-1.5 pt-1">
            <Checkbox
              id="signup-terms"
              checked={acceptTerms}
              disabled={submitting || googleLoading}
              hasError={Boolean(errors.acceptTerms)}
              onChange={(event) => {
                setAcceptTerms(event.target.checked);
                if (errors.acceptTerms) {
                  setErrors((prev) => ({ ...prev, acceptTerms: undefined }));
                }
              }}
              label={
                <span>
                  I agree to the{' '}
                  <button
                    type="button"
                    onClick={(event) => {
                      event.preventDefault();
                      setTermsDialogOpen(true);
                    }}
                    className="font-medium text-primary hover:underline cursor-pointer"
                  >
                    Terms of Service and Privacy Policy
                  </button>
                </span>
              }
            />
            {errors.acceptTerms && (
              <p role="alert" className="pl-[28px] text-[12px] text-danger-fg">
                {errors.acceptTerms}
              </p>
            )}
          </div>

          <Button type="submit" fullWidth size="lg" loading={submitting} disabled={googleLoading}>
            Create account
          </Button>
        </form>

        <div className="relative my-6">
          <div className="absolute inset-0 flex items-center" aria-hidden="true">
            <div className="w-full border-t border-line" />
          </div>
          <div className="relative flex justify-center text-[12px]">
            <span className="bg-surface px-3 text-ink-secondary">or continue with</span>
          </div>
        </div>

        <Button
          type="button"
          variant="outline"
          fullWidth
          size="lg"
          loading={googleLoading}
          disabled={submitting}
          onClick={() => void handleGoogleClick()}
        >
          <GoogleIcon />
          <span>Sign up with Google</span>
        </Button>

        <p className="mt-6 text-center text-[13px] text-ink-secondary">
          Already have an account?{' '}
          <Link
            to={redirectTo !== '/dashboard' ? `/login?redirect=${encodeURIComponent(redirectTo)}` : '/login'}
            className="font-medium text-primary hover:underline"
          >
            Sign in
          </Link>
        </p>
      </div>

      <Dialog
        open={termsDialogOpen}
        onClose={() => setTermsDialogOpen(false)}
        title="Terms and Privacy"
        description="How Taskora handles your account and workspace information."
        footer={
          <Button variant="primary" onClick={() => setTermsDialogOpen(false)}>
            Close
          </Button>
        }
      >
        <div className="space-y-3 text-[14px] leading-6 text-ink-secondary">
          <p>
            Taskora stores your account profile, workspace memberships, and invitations to power
            collaboration with your team.
          </p>
          <p>
            Passwords are stored strictly as one-way cryptographic hashes, and sessions are managed
            securely on the server rather than in browser local storage.
          </p>
        </div>
      </Dialog>
    </AuthLayout>
  );
}
