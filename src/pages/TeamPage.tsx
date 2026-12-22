import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  ArrowLeftRight,
  BarChart3,
  Clock,
  Info,
  Mail,
  Plus,
  Trash2,
  UserPlus,
  Users,
} from 'lucide-react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  Avatar,
  Badge,
  Button,
  buttonStyles,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Dialog,
  EmptyState,
  ErrorState,
  FormField,
  Input,
  LoadingSkeleton,
  PageHeader,
} from '../components/ui';
import { CreateWorkspaceDialog } from '../components/workspace/CreateWorkspaceDialog';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../hooks/useToast';
import { ApiError, apiFetch } from '../lib/api';
import type {
  InvitationStatus,
  TeamWorkloadResponse,
  WorkspaceInvitation,
  WorkspaceMember,
  WorkspaceRole,
} from '../types';
import { toDateKey } from '../utils/calendar';
import { cn } from '../utils/cn';

function roleBadgeVariant(role: WorkspaceRole) {
  if (role === 'owner') return 'primary' as const;
  if (role === 'admin') return 'success' as const;
  return 'neutral' as const;
}

function invitationBadgeVariant(status: InvitationStatus) {
  if (status === 'accepted') return 'success' as const;
  if (status === 'pending') return 'warning' as const;
  if (status === 'revoked') return 'danger' as const;
  return 'neutral' as const;
}

function formatRoleLabel(role: WorkspaceRole) {
  return role[0].toUpperCase() + role.slice(1);
}

function formatDate(iso: string) {
  try {
    return new Intl.DateTimeFormat(undefined, {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    }).format(new Date(iso));
  } catch {
    return '';
  }
}

function getInitials(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'U';
  if (parts.length === 1) return parts[0].slice(0, 2);
  return `${parts[0][0]}${parts[parts.length - 1][0]}`;
}

export function TeamPage() {
  const { user, activeWorkspace, capabilities, loading: authLoading, refreshSession } = useAuth();
  const { showToast } = useToast();
  const [searchParams, setSearchParams] = useSearchParams();

  const initialTab = searchParams.get('tab') === 'workload' ? 'workload' : 'members';
  const [activeTab, setActiveTab] = useState<'members' | 'workload'>(initialTab);

  const [members, setMembers] = useState<WorkspaceMember[]>([]);
  const [invitations, setInvitations] = useState<WorkspaceInvitation[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Workload state
  const [workloadProjectId, setWorkloadProjectId] = useState('all');
  const [workloadRange, setWorkloadRange] = useState<'all' | '7d' | '30d' | '90d'>('all');
  const [workload, setWorkload] = useState<TeamWorkloadResponse | null>(null);
  const [workloadLoading, setWorkloadLoading] = useState(false);
  const [workloadError, setWorkloadError] = useState<string | null>(null);

  const [createWorkspaceOpen, setCreateWorkspaceOpen] = useState(false);
  const [inviteOpen, setInviteOpen] = useState(false);
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteRole, setInviteRole] = useState<'admin' | 'member'>('member');
  const [inviteError, setInviteError] = useState<string | null>(null);
  const [inviteEmailError, setInviteEmailError] = useState<string | undefined>(undefined);
  const [inviting, setInviting] = useState(false);

  const [roleUpdatingId, setRoleUpdatingId] = useState<string | null>(null);
  const [revokingId, setRevokingId] = useState<string | null>(null);

  const [removeTarget, setRemoveTarget] = useState<WorkspaceMember | null>(null);
  const [removing, setRemoving] = useState(false);

  const [transferTarget, setTransferTarget] = useState<WorkspaceMember | null>(null);
  const [transferring, setTransferring] = useState(false);

  const canManageTeam =
    activeWorkspace?.role === 'owner' || activeWorkspace?.role === 'admin';
  const isOwner = activeWorkspace?.role === 'owner';

  const loadTeamData = useCallback(async () => {
    if (!user || !activeWorkspace) return;
    setLoading(true);
    setError(null);
    try {
      const membersPromise = apiFetch<{ members: WorkspaceMember[] }>(
        `/api/workspaces/${activeWorkspace.id}/members`,
      );
      const invitesPromise =
        activeWorkspace.role === 'owner' || activeWorkspace.role === 'admin'
          ? apiFetch<{ invitations: WorkspaceInvitation[] }>(
              `/api/workspaces/${activeWorkspace.id}/invitations`,
            )
          : Promise.resolve({ invitations: [] });

      const [membersRes, invitesRes] = await Promise.all([membersPromise, invitesPromise]);
      setMembers(membersRes.members);
      setInvitations(invitesRes.invitations);
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : 'Could not load your team right now. Please try again.',
      );
    } finally {
      setLoading(false);
    }
  }, [activeWorkspace, user]);

  const loadWorkloadData = useCallback(async () => {
    if (!user || !activeWorkspace) return;
    setWorkloadLoading(true);
    setWorkloadError(null);
    try {
      const params = new URLSearchParams({
        workspaceId: activeWorkspace.id,
        range: workloadRange,
        today: toDateKey(),
      });
      if (workloadProjectId !== 'all') {
        params.set('projectId', workloadProjectId);
      }
      const res = await apiFetch<TeamWorkloadResponse>(`/api/workload?${params.toString()}`);
      setWorkload(res);
    } catch (err) {
      setWorkloadError(
        err instanceof ApiError ? err.message : 'Could not load team workload right now.',
      );
    } finally {
      setWorkloadLoading(false);
    }
  }, [user, activeWorkspace, workloadProjectId, workloadRange]);

  useEffect(() => {
    void loadTeamData();
  }, [loadTeamData]);

  useEffect(() => {
    if (activeTab === 'workload') {
      void loadWorkloadData();
    }
  }, [activeTab, loadWorkloadData]);

  useEffect(() => {
    const paramTab = searchParams.get('tab');
    if (paramTab === 'workload' && activeTab !== 'workload') {
      setActiveTab('workload');
    }
  }, [searchParams, activeTab]);

  const switchTab = (next: 'members' | 'workload') => {
    setActiveTab(next);
    const nextParams = new URLSearchParams(searchParams);
    if (next === 'workload') {
      nextParams.set('tab', 'workload');
    } else {
      nextParams.delete('tab');
    }
    setSearchParams(nextParams, { replace: true });
  };

  const handleInviteSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!activeWorkspace) return;
    setInviteError(null);
    setInviteEmailError(undefined);

    const trimmedEmail = inviteEmail.trim();
    if (!trimmedEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      setInviteEmailError('Enter a valid email address.');
      return;
    }

    setInviting(true);
    try {
      const res = await apiFetch<{
        invitation: WorkspaceInvitation;
        emailSent: boolean;
        emailProviderConfigured: boolean;
      }>(`/api/workspaces/${activeWorkspace.id}/invitations`, {
        method: 'POST',
        body: JSON.stringify({ email: trimmedEmail, role: inviteRole }),
      });
      setInvitations((prev) => [
        { ...res.invitation, invitedByName: user?.name ?? null },
        ...prev,
      ]);
      setInviteEmail('');
      setInviteRole('member');
      setInviteOpen(false);
      showToast({
        title: res.emailSent ? 'Invitation sent' : 'Invitation saved',
        description: res.emailSent
          ? `We sent an invitation email to ${res.invitation.email}.`
          : `Saved for ${res.invitation.email}, though outgoing email is not configured yet.`,
        variant: res.emailSent ? 'success' : 'warning',
      });
    } catch (err) {
      if (err instanceof ApiError) {
        setInviteEmailError(err.fieldErrors?.email);
        setInviteError(err.message);
      } else {
        setInviteError('Could not create invitation. Please try again.');
      }
    } finally {
      setInviting(false);
    }
  };

  const handleRoleChange = async (member: WorkspaceMember, newRole: 'admin' | 'member') => {
    if (!activeWorkspace || member.role === newRole) return;
    setRoleUpdatingId(member.id);
    try {
      await apiFetch(`/api/workspaces/${activeWorkspace.id}/members/${member.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ role: newRole }),
      });
      setMembers((prev) => prev.map((m) => (m.id === member.id ? { ...m, role: newRole } : m)));
      showToast({
        title: 'Role updated',
        description: `${member.name} is now ${formatRoleLabel(newRole)}.`,
        variant: 'success',
      });
    } catch (err) {
      showToast({
        title: 'Could not update role',
        description: err instanceof ApiError ? err.message : 'Please try again.',
        variant: 'error',
      });
    } finally {
      setRoleUpdatingId(null);
    }
  };

  const handleRemoveConfirm = async () => {
    if (!activeWorkspace || !removeTarget) return;
    const isSelf = removeTarget.userId === user?.id;
    setRemoving(true);
    try {
      await apiFetch(`/api/workspaces/${activeWorkspace.id}/members/${removeTarget.id}`, {
        method: 'DELETE',
      });
      if (isSelf) {
        await refreshSession();
        showToast({
          title: 'Left workspace',
          description: `You are no longer a member of ${activeWorkspace.name}.`,
          variant: 'info',
        });
      } else {
        setMembers((prev) => prev.filter((m) => m.id !== removeTarget.id));
        showToast({
          title: 'Member removed',
          description: `${removeTarget.name} was removed from ${activeWorkspace.name}.`,
          variant: 'success',
        });
      }
      setRemoveTarget(null);
    } catch (err) {
      showToast({
        title: isSelf ? 'Could not leave workspace' : 'Could not remove member',
        description: err instanceof ApiError ? err.message : 'Please try again.',
        variant: 'error',
      });
    } finally {
      setRemoving(false);
    }
  };

  const handleTransferConfirm = async () => {
    if (!activeWorkspace || !transferTarget) return;
    setTransferring(true);
    try {
      await apiFetch(`/api/workspaces/${activeWorkspace.id}/transfer-ownership`, {
        method: 'POST',
        body: JSON.stringify({ newOwnerMemberId: transferTarget.id }),
      });
      await refreshSession();
      await loadTeamData();
      showToast({
        title: 'Ownership transferred',
        description: `${transferTarget.name} is now the workspace owner.`,
        variant: 'success',
      });
      setTransferTarget(null);
    } catch (err) {
      showToast({
        title: 'Could not transfer ownership',
        description: err instanceof ApiError ? err.message : 'Please try again.',
        variant: 'error',
      });
    } finally {
      setTransferring(false);
    }
  };

  const handleRevokeInvitation = async (invitation: WorkspaceInvitation) => {
    if (!activeWorkspace) return;
    setRevokingId(invitation.id);
    try {
      await apiFetch(
        `/api/workspaces/${activeWorkspace.id}/invitations/${invitation.id}`,
        { method: 'DELETE' },
      );
      setInvitations((prev) =>
        prev.map((inv) => (inv.id === invitation.id ? { ...inv, status: 'revoked' } : inv)),
      );
      showToast({
        title: 'Invitation revoked',
        description: `The invitation for ${invitation.email} is no longer valid.`,
        variant: 'info',
      });
    } catch (err) {
      showToast({
        title: 'Could not revoke invitation',
        description: err instanceof ApiError ? err.message : 'Please try again.',
        variant: 'error',
      });
    } finally {
      setRevokingId(null);
    }
  };

  if (authLoading) {
    return (
      <div className="space-y-6">
        <PageHeader
          title="Team"
          description="Bring collaborators together, assign clear responsibilities, and manage workspace access."
        />
        <LoadingSkeleton rows={4} />
      </div>
    );
  }

  if (!user) {
    return (
      <div className="space-y-8">
        <PageHeader
          title="Team"
          description="Bring collaborators together, assign clear responsibilities, and manage workspace access."
        />
        <EmptyState
          icon={<Users className="h-5 w-5" aria-hidden="true" />}
          title="Sign in to manage your team"
          description="Create an account or sign in to view workspace members, assign roles, and invite collaborators."
          action={
            <Link to="/signup" className={buttonStyles({ variant: 'primary' })}>
              Create account
            </Link>
          }
          secondaryAction={
            <Link to="/login" className={buttonStyles({ variant: 'outline' })}>
              Sign in
            </Link>
          }
        />
      </div>
    );
  }

  if (!activeWorkspace) {
    return (
      <div className="space-y-8">
        <PageHeader
          title="Team"
          description="Bring collaborators together, assign clear responsibilities, and manage workspace access."
        />
        <EmptyState
          icon={<Users className="h-5 w-5" aria-hidden="true" />}
          title="No workspace selected"
          description="Create your first workspace to invite teammates and manage roles."
          action={
            <Button variant="primary" onClick={() => setCreateWorkspaceOpen(true)}>
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>Create workspace</span>
            </Button>
          }
        />
        <CreateWorkspaceDialog
          open={createWorkspaceOpen}
          onClose={() => setCreateWorkspaceOpen(false)}
        />
      </div>
    );
  }

  const pendingCount = invitations.filter((inv) => inv.status === 'pending').length;

  return (
    <div className="space-y-6 max-w-5xl">
      <PageHeader
        title="Team"
        description={`Members, workload distribution, and access settings for ${activeWorkspace.name}.`}
        actions={
          canManageTeam ? (
            <Button variant="primary" onClick={() => setInviteOpen(true)}>
              <UserPlus className="h-4 w-4" aria-hidden="true" />
              <span>Invite member</span>
            </Button>
          ) : null
        }
      />

      {/* Team Section Tabs */}
      <div
        role="tablist"
        aria-label="Team views"
        className="inline-flex rounded-[10px] border border-line bg-subtle p-1"
      >
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'members'}
          onClick={() => switchTab('members')}
          className={cn(
            'inline-flex items-center gap-2 rounded-[7px] px-3.5 py-1.5 text-[13px] font-medium cursor-pointer transition-colors',
            activeTab === 'members'
              ? 'bg-surface text-ink shadow-surface-xs'
              : 'text-ink-secondary hover:text-ink',
          )}
        >
          <Users className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Members &amp; Invitations</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'workload'}
          onClick={() => switchTab('workload')}
          className={cn(
            'inline-flex items-center gap-2 rounded-[7px] px-3.5 py-1.5 text-[13px] font-medium cursor-pointer transition-colors',
            activeTab === 'workload'
              ? 'bg-surface text-ink shadow-surface-xs'
              : 'text-ink-secondary hover:text-ink',
          )}
        >
          <BarChart3 className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Workload</span>
        </button>
      </div>

      {activeTab === 'workload' ? (
        <div className="space-y-4">
          {/* Workload filters */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2.5">
              <select
                aria-label="Filter workload by project"
                value={workloadProjectId}
                onChange={(event) => setWorkloadProjectId(event.target.value)}
                className="h-9 rounded-[10px] border border-line bg-surface px-3 text-[13px] font-medium text-ink focus:border-primary focus:outline-none"
              >
                <option value="all">All accessible projects</option>
                {(workload?.projects ?? []).map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>

              <select
                aria-label="Filter workload by date range"
                value={workloadRange}
                onChange={(event) =>
                  setWorkloadRange(event.target.value as 'all' | '7d' | '30d' | '90d')
                }
                className="h-9 rounded-[10px] border border-line bg-surface px-3 text-[13px] font-medium text-ink focus:border-primary focus:outline-none"
              >
                <option value="all">All time</option>
                <option value="7d">Last 7 days</option>
                <option value="30d">Last 30 days</option>
                <option value="90d">Last 90 days</option>
              </select>
            </div>

            {workload && (
              <span className="text-[12px] text-ink-secondary tabular-nums">
                Unassigned active tasks: {workload.unassignedActiveCount}
              </span>
            )}
          </div>

          {workloadError ? (
            <ErrorState
              title="Could not load team workload"
              description={workloadError}
              onRetry={() => void loadWorkloadData()}
            />
          ) : workloadLoading && !workload ? (
            <LoadingSkeleton rows={4} />
          ) : workload ? (
            <Card className="overflow-hidden">
              <CardHeader>
                <CardTitle>Team workload</CardTitle>
                <CardDescription>
                  Real task counts assigned per workspace member across accessible projects.
                </CardDescription>
              </CardHeader>
              <CardContent className="p-0">
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[660px] border-collapse text-left">
                    <thead>
                      <tr className="border-y border-line bg-canvas/60 text-[12px] font-semibold uppercase tracking-[0.03em] text-ink-secondary">
                        <th className="px-5 py-2.5">Member</th>
                        <th className="px-4 py-2.5 text-right">Assigned active</th>
                        <th className="px-4 py-2.5 text-right">Completed</th>
                        <th className="px-4 py-2.5 text-right">Overdue</th>
                        <th className="px-5 py-2.5 text-right">High / Urgent active</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-line">
                      {workload.members.map((m) => {
                        const maxActive = Math.max(
                          1,
                          ...workload.members.map((x) => x.assignedActive),
                        );
                        const barWidth = Math.round((m.assignedActive / maxActive) * 100);
                        return (
                          <tr key={m.userId} className="hover:bg-canvas/50 transition-colors">
                            <td className="px-5 py-3.5">
                              <div className="flex items-center gap-3">
                                <Avatar
                                  alt={m.name}
                                  initials={getInitials(m.name)}
                                  src={m.avatarUrl ?? undefined}
                                  size="sm"
                                />
                                <div className="min-w-0">
                                  <div className="flex items-center gap-2">
                                    <span className="truncate text-[14px] font-medium text-ink">
                                      {m.name}
                                    </span>
                                    <Badge variant={roleBadgeVariant(m.role)}>
                                      {formatRoleLabel(m.role)}
                                    </Badge>
                                  </div>
                                  <div className="truncate text-[12px] text-ink-secondary">
                                    {m.email}
                                  </div>
                                </div>
                              </div>
                            </td>
                            <td className="px-4 py-3.5 text-right">
                              <div className="inline-flex items-center gap-2.5">
                                <div className="hidden sm:block h-1.5 w-20 overflow-hidden rounded-full bg-subtle">
                                  <div
                                    className="h-full rounded-full bg-primary"
                                    style={{ width: `${barWidth}%` }}
                                  />
                                </div>
                                <span className="font-semibold text-[14px] text-ink tabular-nums">
                                  {m.assignedActive}
                                </span>
                              </div>
                            </td>
                            <td className="px-4 py-3.5 text-right text-[14px] text-success-fg font-medium tabular-nums">
                              {m.completed}
                            </td>
                            <td className="px-4 py-3.5 text-right text-[14px] tabular-nums">
                              <span
                                className={
                                  m.overdueAssigned > 0
                                    ? 'font-semibold text-danger-fg'
                                    : 'text-ink-secondary'
                                }
                              >
                                {m.overdueAssigned}
                              </span>
                            </td>
                            <td className="px-5 py-3.5 text-right text-[14px] text-ink tabular-nums">
                              {m.highPriorityActive}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </CardContent>
            </Card>
          ) : null}
        </div>
      ) : error ? (
        <ErrorState
          title="Could not load team"
          description={error}
          onRetry={() => void loadTeamData()}
        />
      ) : loading ? (
        <LoadingSkeleton rows={4} />
      ) : (
        <>
          {/* Members card */}
          <Card>
            <CardHeader>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <CardTitle>Members ({members.length})</CardTitle>
                  <CardDescription>
                    People who currently have access to this workspace.
                  </CardDescription>
                </div>
                <Badge variant={roleBadgeVariant(activeWorkspace.role)}>
                  Your role: {formatRoleLabel(activeWorkspace.role)}
                </Badge>
              </div>
            </CardHeader>
            <CardContent className="p-0">
              <div className="divide-y divide-line">
                {members.map((member) => {
                  const isSelf = member.userId === user.id;
                  const canEditRole = member.role !== 'owner' && !isSelf && isOwner;
                  const canRemove =
                    !isSelf &&
                    (isOwner
                      ? member.role !== 'owner'
                      : activeWorkspace.role === 'admin' && member.role === 'member');
                  const canLeave = isSelf && member.role !== 'owner';
                  const canTransfer = isOwner && !isSelf;

                  return (
                    <div
                      key={member.id}
                      className="flex flex-col gap-3 px-6 py-4 sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <Avatar
                          alt={member.name}
                          initials={getInitials(member.name)}
                          src={member.avatarUrl ?? undefined}
                          size="md"
                        />
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="truncate text-[14px] font-medium text-ink">
                              {member.name}
                            </span>
                            {isSelf && <Badge variant="neutral">You</Badge>}
                          </div>
                          <div className="truncate text-[13px] text-ink-secondary">
                            {member.email}
                          </div>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 sm:justify-end">
                        {canEditRole ? (
                          <label className="inline-flex items-center">
                            <span className="sr-only">Role for {member.name}</span>
                            <select
                              value={member.role}
                              disabled={roleUpdatingId === member.id}
                              onChange={(event) =>
                                void handleRoleChange(
                                  member,
                                  event.target.value as 'admin' | 'member',
                                )
                              }
                              className="h-9 rounded-[8px] border border-line bg-surface px-2.5 text-[13px] font-medium text-ink focus:border-focus focus:outline-none disabled:opacity-60"
                            >
                              <option value="member">Member</option>
                              <option value="admin">Admin</option>
                            </select>
                          </label>
                        ) : (
                          <Badge variant={roleBadgeVariant(member.role)}>
                            {formatRoleLabel(member.role)}
                          </Badge>
                        )}

                        {canTransfer && (
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => setTransferTarget(member)}
                          >
                            <ArrowLeftRight className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>Make owner</span>
                          </Button>
                        )}

                        {(canRemove || canLeave) && (
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => setRemoveTarget(member)}
                            className="text-danger hover:bg-danger-soft hover:text-danger-fg"
                          >
                            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>{canLeave ? 'Leave' : 'Remove'}</span>
                          </Button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </CardContent>
          </Card>

          {/* Invitations card (Owner/Admin only) */}
          {canManageTeam && (
            <Card>
              <CardHeader>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <CardTitle>Invitations</CardTitle>
                    <CardDescription>
                      Track pending and past invitations for {activeWorkspace.name}.
                    </CardDescription>
                  </div>
                  {pendingCount > 0 && <Badge variant="warning">{pendingCount} pending</Badge>}
                </div>
              </CardHeader>
              <CardContent className="space-y-4">
                {!capabilities.emailDeliveryConfigured && (
                  <div className="flex items-start gap-2.5 rounded-[10px] border border-warning/30 bg-warning-soft px-3.5 py-3 text-[13px] text-warning-fg">
                    <Info className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>
                      Outgoing email delivery is not configured yet. Invitations you create will be
                      saved here, but emails will not be sent automatically until email delivery is
                      enabled.
                    </span>
                  </div>
                )}

                {invitations.length === 0 ? (
                  <div className="flex flex-col items-center justify-center rounded-[10px] border border-dashed border-line bg-canvas/50 px-6 py-8 text-center">
                    <Mail className="h-5 w-5 text-ink-secondary" aria-hidden="true" />
                    <p className="mt-2 text-[14px] font-medium text-ink">No invitations yet</p>
                    <p className="mt-1 text-[13px] text-ink-secondary">
                      Invite teammates by email to collaborate inside this workspace.
                    </p>
                  </div>
                ) : (
                  <div className="divide-y divide-line rounded-[10px] border border-line">
                    {invitations.map((invitation) => (
                      <div
                        key={invitation.id}
                        className="flex flex-col gap-3 px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between"
                      >
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="truncate text-[14px] font-medium text-ink">
                              {invitation.email}
                            </span>
                            <Badge variant={invitationBadgeVariant(invitation.status)}>
                              {invitation.status[0].toUpperCase() + invitation.status.slice(1)}
                            </Badge>
                            <Badge variant="neutral">{formatRoleLabel(invitation.role)}</Badge>
                          </div>
                          <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[12px] text-ink-secondary">
                            <span className="inline-flex items-center gap-1">
                              <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                              Expires {formatDate(invitation.expiresAt)}
                            </span>
                            {invitation.invitedByName && (
                              <span>Invited by {invitation.invitedByName}</span>
                            )}
                          </div>
                        </div>

                        {invitation.status === 'pending' && (
                          <Button
                            variant="outline"
                            size="sm"
                            loading={revokingId === invitation.id}
                            onClick={() => void handleRevokeInvitation(invitation)}
                          >
                            Revoke
                          </Button>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          )}
        </>
      )}

      {/* Invite dialog */}
      <Dialog
        open={inviteOpen}
        onClose={() => {
          if (inviting) return;
          setInviteOpen(false);
          setInviteError(null);
          setInviteEmailError(undefined);
        }}
        title="Invite a teammate"
        description={`Send an invitation to join ${activeWorkspace.name}.`}
        size="sm"
        footer={
          <>
            <Button
              variant="outline"
              disabled={inviting}
              onClick={() => setInviteOpen(false)}
            >
              Cancel
            </Button>
            <Button type="submit" form="invite-member-form" loading={inviting}>
              Send invite
            </Button>
          </>
        }
      >
        <form id="invite-member-form" onSubmit={handleInviteSubmit} className="space-y-4">
          {inviteError && !inviteEmailError && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-[10px] border border-danger/30 bg-danger-soft px-3 py-2.5 text-[13px] text-danger-fg"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{inviteError}</span>
            </div>
          )}

          {!capabilities.emailDeliveryConfigured && (
            <div className="flex items-start gap-2 rounded-[10px] border border-warning/30 bg-warning-soft px-3 py-2.5 text-[12px] text-warning-fg">
              <Info className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <span>
                Email delivery is not configured yet. This invitation will be recorded, though the
                email will not go out automatically.
              </span>
            </div>
          )}

          <FormField id="invite-email" label="Email address" error={inviteEmailError} required>
            <Input
              id="invite-email"
              type="email"
              placeholder="teammate@company.com"
              value={inviteEmail}
              hasError={Boolean(inviteEmailError)}
              onChange={(event) => {
                setInviteEmail(event.target.value);
                if (inviteEmailError) setInviteEmailError(undefined);
              }}
            />
          </FormField>

          <FormField id="invite-role" label="Workspace role" required>
            <select
              id="invite-role"
              value={isOwner ? inviteRole : 'member'}
              disabled={!isOwner}
              onChange={(event) => setInviteRole(event.target.value as 'admin' | 'member')}
              className="h-10 w-full rounded-[10px] border border-line bg-surface px-3 text-[14px] text-ink focus:border-focus focus:outline-none disabled:opacity-70"
            >
              <option value="member">Member — can collaborate in the workspace</option>
              {isOwner && (
                <option value="admin">Admin — can manage settings and invite members</option>
              )}
            </select>
          </FormField>
        </form>
      </Dialog>

      {/* Remove / Leave confirmation dialog */}
      <Dialog
        open={Boolean(removeTarget)}
        onClose={() => {
          if (!removing) setRemoveTarget(null);
        }}
        title={
          removeTarget?.userId === user.id ? 'Leave workspace?' : 'Remove team member?'
        }
        description={
          removeTarget?.userId === user.id
            ? `You will lose access to ${activeWorkspace.name} unless invited back.`
            : removeTarget
              ? `${removeTarget.name} will lose access to ${activeWorkspace.name}.`
              : undefined
        }
        size="sm"
        footer={
          <>
            <Button variant="outline" disabled={removing} onClick={() => setRemoveTarget(null)}>
              Cancel
            </Button>
            <Button variant="danger" loading={removing} onClick={() => void handleRemoveConfirm()}>
              {removeTarget?.userId === user.id ? 'Leave workspace' : 'Remove member'}
            </Button>
          </>
        }
      >
        <p className="text-[14px] leading-6 text-ink-secondary">
          This action takes effect immediately. You can invite them back later if needed.
        </p>
      </Dialog>

      {/* Transfer ownership confirmation dialog */}
      <Dialog
        open={Boolean(transferTarget)}
        onClose={() => {
          if (!transferring) setTransferTarget(null);
        }}
        title="Transfer workspace ownership?"
        description={
          transferTarget
            ? `${transferTarget.name} will become the Owner of ${activeWorkspace.name}.`
            : undefined
        }
        size="sm"
        footer={
          <>
            <Button
              variant="outline"
              disabled={transferring}
              onClick={() => setTransferTarget(null)}
            >
              Cancel
            </Button>
            <Button
              variant="primary"
              loading={transferring}
              onClick={() => void handleTransferConfirm()}
            >
              Transfer ownership
            </Button>
          </>
        }
      >
        <p className="text-[14px] leading-6 text-ink-secondary">
          Your role will change to Admin, and only the new owner will be able to delete this
          workspace or transfer ownership again.
        </p>
      </Dialog>
    </div>
  );
}
