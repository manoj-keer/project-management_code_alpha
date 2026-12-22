import React, { useState } from 'react';
import { AlertCircle } from 'lucide-react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Button, Checkbox, FormField, Input, PasswordInput } from '../../components/ui';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../hooks/useToast';
import { AuthLayout } from '../../layouts/AuthLayout';
import { ApiError } from '../../lib/api';
import type { ValidationErrors } from '../../types';
import { focusFirstInvalidField } from '../../utils/focus';
import { hasValidationErrors, validateLoginForm } from '../../utils/validation';
import { GoogleIcon } from './GoogleIcon';

function getSafeRedirect(raw: string | null): string {
  if (!raw || !raw.startsWith('/') || raw.startsWith('//')) return '/dashboard';
  return raw;
}

export function LoginPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const redirectTo = getSafeRedirect(searchParams.get('redirect'));

  const { login, loginWithGoogle } = useAuth();
  const { showToast } = useToast();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [rememberMe, setRememberMe] = useState(false);
  const [errors, setErrors] = useState<ValidationErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setFormError(null);

    const nextErrors = validateLoginForm({ email, password, rememberMe });
    setErrors(nextErrors);

    if (hasValidationErrors(nextErrors)) {
      const invalidIds: string[] = [];
      if (nextErrors.email) invalidIds.push('login-email');
      if (nextErrors.password) invalidIds.push('login-password');
      focusFirstInvalidField(invalidIds);
      return;
    }

    setSubmitting(true);
    try {
      await login({ email, password, rememberMe });
      showToast({
        title: 'Welcome back',
        description: 'You are now signed in to Taskora.',
        variant: 'success',
      });
      navigate(redirectTo, { replace: true });
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.fieldErrors) setErrors(err.fieldErrors);
        setFormError(err.message);
      } else {
        setFormError('Could not sign in right now. Please try again.');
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
        title: 'Signed in with Google',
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
        setFormError('Google sign-in could not be completed. Please try again.');
      }
    } finally {
      setGoogleLoading(false);
    }
  };

  return (
    <AuthLayout>
      <div>
        <h1 className="font-display text-[26px] font-semibold tracking-[-0.02em] text-ink">
          Welcome back
        </h1>
        <p className="mt-1.5 text-[14px] leading-6 text-ink-secondary">
          Sign in to your Taskora workspace to continue collaborating.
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
          <FormField id="login-email" label="Email address" error={errors.email} required>
            <Input
              id="login-email"
              name="email"
              type="email"
              autoComplete="email"
              placeholder="name@company.com"
              value={email}
              disabled={submitting || googleLoading}
              hasError={Boolean(errors.email)}
              aria-describedby={errors.email ? 'login-email-error' : undefined}
              onChange={(event) => {
                setEmail(event.target.value);
                if (errors.email) setErrors((prev) => ({ ...prev, email: undefined }));
              }}
            />
          </FormField>

          <FormField
            id="login-password"
            label="Password"
            error={errors.password}
            required
            labelAction={
              <Link
                to="/forgot-password"
                className="text-[13px] font-medium text-primary hover:underline"
              >
                Forgot password?
              </Link>
            }
          >
            <PasswordInput
              id="login-password"
              name="password"
              autoComplete="current-password"
              placeholder="Enter your password"
              value={password}
              disabled={submitting || googleLoading}
              hasError={Boolean(errors.password)}
              aria-describedby={errors.password ? 'login-password-error' : undefined}
              onChange={(event) => {
                setPassword(event.target.value);
                if (errors.password) setErrors((prev) => ({ ...prev, password: undefined }));
              }}
            />
          </FormField>

          <Checkbox
            id="login-remember"
            checked={rememberMe}
            disabled={submitting || googleLoading}
            onChange={(event) => setRememberMe(event.target.checked)}
            label="Remember me on this device"
          />

          <Button type="submit" fullWidth size="lg" loading={submitting} disabled={googleLoading}>
            Sign in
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
          <span>Continue with Google</span>
        </Button>

        <p className="mt-6 text-center text-[13px] text-ink-secondary">
          New to Taskora?{' '}
          <Link
            to={redirectTo !== '/dashboard' ? `/signup?redirect=${encodeURIComponent(redirectTo)}` : '/signup'}
            className="font-medium text-primary hover:underline"
          >
            Create your account
          </Link>
        </p>
      </div>
    </AuthLayout>
  );
}
