import { useState } from 'react';
import { AlertCircle, CheckCircle2, Users } from 'lucide-react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Button, buttonStyles } from '../../components/ui';
import { useAuth } from '../../context/AuthContext';
import { AuthLayout } from '../../layouts/AuthLayout';
import { ApiError, apiFetch } from '../../lib/api';

export function AcceptInvitePage() {
  const [searchParams] = useSearchParams();
  const token = searchParams.get('token') || '';
  const navigate = useNavigate();
  const { user, loading, refreshSession } = useAuth();

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [joinedWorkspaceName, setJoinedWorkspaceName] = useState<string | null>(null);

  const currentUrl = `/accept-invite?token=${encodeURIComponent(token)}`;

  const handleAccept = async () => {
    setError(null);
    setSubmitting(true);
    try {
      const res = await apiFetch<{
        workspace: { id: string; name: string };
        role: string;
      }>('/api/invitations/accept', {
        method: 'POST',
        body: JSON.stringify({ token }),
      });
      setJoinedWorkspaceName(res.workspace.name);
      await refreshSession();
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : 'Could not accept this invitation. Please try again.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  if (!token) {
    return (
      <AuthLayout>
        <div className="space-y-4">
          <h1 className="font-display text-[26px] font-semibold tracking-[-0.02em] text-ink">
            Invalid invitation link
          </h1>
          <p className="text-[14px] leading-6 text-ink-secondary">
            This invitation link is missing a valid token. Ask your workspace admin to send a new
            invitation.
          </p>
          <Link to="/dashboard" className={buttonStyles({ variant: 'primary', fullWidth: true })}>
            Go to workspace
          </Link>
        </div>
      </AuthLayout>
    );
  }

  if (joinedWorkspaceName) {
    return (
      <AuthLayout>
        <div className="space-y-5">
          <div className="flex h-11 w-11 items-center justify-center rounded-[12px] bg-success-soft text-success-fg">
            <CheckCircle2 className="h-5 w-5" aria-hidden="true" />
          </div>
          <div>
            <h1 className="font-display text-[26px] font-semibold tracking-[-0.02em] text-ink">
              You&apos;re in
            </h1>
            <p className="mt-1.5 text-[14px] leading-6 text-ink-secondary">
              You joined <strong className="font-medium text-ink">{joinedWorkspaceName}</strong>.
            </p>
          </div>
          <Button fullWidth size="lg" onClick={() => navigate('/team')}>
            Open workspace team
          </Button>
        </div>
      </AuthLayout>
    );
  }

  return (
    <AuthLayout>
      <div className="space-y-5">
        <div className="flex h-11 w-11 items-center justify-center rounded-[12px] bg-primary-soft text-primary">
          <Users className="h-5 w-5" aria-hidden="true" />
        </div>
        <div>
          <h1 className="font-display text-[26px] font-semibold tracking-[-0.02em] text-ink">
            Workspace invitation
          </h1>
          <p className="mt-1.5 text-[14px] leading-6 text-ink-secondary">
            {user
              ? `Signed in as ${user.email}. Accept this invitation to join the workspace.`
              : 'Sign in or create an account using the invited email address to join this workspace.'}
          </p>
        </div>

        {error && (
          <div
            role="alert"
            className="flex items-start gap-2.5 rounded-[10px] border border-danger/30 bg-danger-soft px-3.5 py-3 text-[13px] leading-5 text-danger-fg"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{error}</span>
          </div>
        )}

        {loading ? (
          <Button fullWidth size="lg" loading disabled>
            Checking account...
          </Button>
        ) : user ? (
          <Button fullWidth size="lg" loading={submitting} onClick={() => void handleAccept()}>
            Accept invitation
          </Button>
        ) : (
          <div className="space-y-2.5">
            <Link
              to={`/login?redirect=${encodeURIComponent(currentUrl)}`}
              className={buttonStyles({ variant: 'primary', fullWidth: true, size: 'lg' })}
            >
              Sign in to accept
            </Link>
            <Link
              to={`/signup?redirect=${encodeURIComponent(currentUrl)}`}
              className={buttonStyles({ variant: 'outline', fullWidth: true, size: 'lg' })}
            >
              Create account
            </Link>
          </div>
        )}
      </div>
    </AuthLayout>
  );
}
