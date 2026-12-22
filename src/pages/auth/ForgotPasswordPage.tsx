import React, { useState } from 'react';
import { AlertCircle, ArrowLeft, CheckCircle2, Info } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Button, FormField, Input } from '../../components/ui';
import { AuthLayout } from '../../layouts/AuthLayout';
import { ApiError, apiFetch } from '../../lib/api';
import type { ValidationErrors } from '../../types';
import { focusFirstInvalidField } from '../../utils/focus';
import { hasValidationErrors, validateForgotPasswordForm } from '../../utils/validation';

export function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [errors, setErrors] = useState<ValidationErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<{
    text: string;
    sent: boolean;
  } | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setFormError(null);
    setStatusMessage(null);

    const nextErrors = validateForgotPasswordForm({ email });
    setErrors(nextErrors);

    if (hasValidationErrors(nextErrors)) {
      focusFirstInvalidField(['forgot-email']);
      return;
    }

    setSubmitting(true);
    try {
      const res = await apiFetch<{
        ok: boolean;
        emailProviderConfigured: boolean;
        emailSent: boolean;
        message: string;
      }>('/api/auth/forgot-password', {
        method: 'POST',
        body: JSON.stringify({ email }),
      });

      setStatusMessage({
        text: res.message,
        sent: res.emailSent,
      });
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.fieldErrors) setErrors(err.fieldErrors);
        setFormError(err.message);
      } else {
        setFormError('Could not process your request right now. Please try again.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthLayout>
      <div>
        <h1 className="font-display text-[26px] font-semibold tracking-[-0.02em] text-ink">
          Forgot your password?
        </h1>
        <p className="mt-1.5 text-[14px] leading-6 text-ink-secondary">
          Enter the email address associated with your account and we&apos;ll send instructions to
          reset your password.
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

        {statusMessage && (
          <div
            role="status"
            className="mt-5 flex items-start gap-2.5 rounded-[10px] border border-line bg-primary-soft/60 px-3.5 py-3 text-[13px] leading-5 text-ink"
          >
            {statusMessage.sent ? (
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-success" aria-hidden="true" />
            ) : (
              <Info className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
            )}
            <span>{statusMessage.text}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} noValidate className="mt-6 space-y-4">
          <FormField id="forgot-email" label="Email address" error={errors.email} required>
            <Input
              id="forgot-email"
              name="email"
              type="email"
              autoComplete="email"
              placeholder="name@company.com"
              value={email}
              disabled={submitting}
              hasError={Boolean(errors.email)}
              aria-describedby={errors.email ? 'forgot-email-error' : undefined}
              onChange={(event) => {
                setEmail(event.target.value);
                if (errors.email) setErrors((prev) => ({ ...prev, email: undefined }));
              }}
            />
          </FormField>

          <Button type="submit" fullWidth size="lg" loading={submitting}>
            Send reset link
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
