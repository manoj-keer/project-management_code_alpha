import { useEffect, useState } from 'react';
import { AlertCircle, CheckCircle2, Loader2 } from 'lucide-react';
import { Link, useSearchParams } from 'react-router-dom';
import { buttonStyles } from '../../components/ui';
import { useAuth } from '../../context/AuthContext';
import { AuthLayout } from '../../layouts/AuthLayout';
import { ApiError, apiFetch } from '../../lib/api';

export function VerifyEmailPage() {
  const [searchParams] = useSearchParams();
  const token = searchParams.get('token') || '';
  const { refreshSession } = useAuth();

  const [status, setStatus] = useState<'verifying' | 'success' | 'error'>(
    token ? 'verifying' : 'error',
  );
  const [message, setMessage] = useState<string>(
    token
      ? 'Confirming your email address...'
      : 'This verification link is missing a valid token.',
  );

  useEffect(() => {
    if (!token) return;
    let active = true;

    (async () => {
      try {
        const res = await apiFetch<{ ok: boolean; message: string }>('/api/auth/verify-email', {
          method: 'POST',
          body: JSON.stringify({ token }),
        });
        if (!active) return;
        setStatus('success');
        setMessage(res.message);
        await refreshSession();
      } catch (err) {
        if (!active) return;
        setStatus('error');
        setMessage(
          err instanceof ApiError
            ? err.message
            : 'This verification link is invalid or has expired.',
        );
      }
    })();

    return () => {
      active = false;
    };
  }, [token, refreshSession]);

  return (
    <AuthLayout>
      <div className="space-y-5">
        {status === 'verifying' && (
          <div className="flex h-11 w-11 items-center justify-center rounded-[12px] bg-primary-soft text-primary">
            <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" />
          </div>
        )}
        {status === 'success' && (
          <div className="flex h-11 w-11 items-center justify-center rounded-[12px] bg-success-soft text-success-fg">
            <CheckCircle2 className="h-5 w-5" aria-hidden="true" />
          </div>
        )}
        {status === 'error' && (
          <div className="flex h-11 w-11 items-center justify-center rounded-[12px] bg-danger-soft text-danger-fg">
            <AlertCircle className="h-5 w-5" aria-hidden="true" />
          </div>
        )}

        <div>
          <h1 className="font-display text-[26px] font-semibold tracking-[-0.02em] text-ink">
            {status === 'verifying'
              ? 'Verifying email'
              : status === 'success'
                ? 'Email verified'
                : 'Verification failed'}
          </h1>
          <p className="mt-1.5 text-[14px] leading-6 text-ink-secondary">{message}</p>
        </div>

        <Link
          to="/dashboard"
          className={buttonStyles({ variant: 'primary', fullWidth: true, size: 'lg' })}
        >
          Go to workspace
        </Link>
      </div>
    </AuthLayout>
  );
}
