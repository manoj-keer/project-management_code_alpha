import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Info,
  LogOut,
  Mail,
  ShieldAlert,
  Trash2,
} from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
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
  Checkbox,
  Dialog,
  FormField,
  Input,
  PageHeader,
  PasswordInput,
  PasswordStrengthMeter,
  ThemeSwitcher,
} from '../components/ui';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../hooks/useToast';
import { ApiError, apiFetch } from '../lib/api';
import { useTheme } from '../theme/ThemeProvider';
import type { AuthUser, WorkspaceSummary } from '../types';
import { focusFirstInvalidField } from '../utils/focus';
import {
  SIDEBAR_COLLAPSED_STORAGE_KEY,
  readStoredBoolean,
  writeStoredBoolean,
} from '../utils/theme';

function formatDate(iso: string) {
  try {
    return new Intl.DateTimeFormat(undefined, {
      month: 'long',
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

export function SettingsPage() {
  const navigate = useNavigate();
  const { theme, resolvedTheme } = useTheme();
  const {
    user,
    activeWorkspace,
    capabilities,
    loading: authLoading,
    logout,
    refreshSession,
    setUser,
    setActiveWorkspace,
  } = useAuth();
  const { showToast } = useToast();

  const [compactSidebar, setCompactSidebar] = useState<boolean>(() =>
    readStoredBoolean(
      SIDEBAR_COLLAPSED_STORAGE_KEY,
      false,
      typeof window !== 'undefined' ? window.localStorage : null,
    ),
  );

  // Profile form state
  const [profileName, setProfileName] = useState(user?.name ?? '');
  const [profileNameError, setProfileNameError] = useState<string | undefined>(undefined);
  const [savingProfile, setSavingProfile] = useState(false);
  const [resendingVerification, setResendingVerification] = useState(false);

  // Password form state
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [passwordFieldErrors, setPasswordFieldErrors] = useState<Record<string, string>>({});
  const [savingPassword, setSavingPassword] = useState(false);

  // Workspace settings state
  const [workspaceName, setWorkspaceName] = useState(activeWorkspace?.name ?? '');
  const [workspaceDescription, setWorkspaceDescription] = useState(
    activeWorkspace?.description ?? '',
  );
  const [workspaceError, setWorkspaceError] = useState<string | null>(null);
  const [workspaceNameError, setWorkspaceNameError] = useState<string | undefined>(undefined);
  const [savingWorkspace, setSavingWorkspace] = useState(false);

  // Delete workspace dialog
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [deleteConfirmName, setDeleteConfirmName] = useState('');
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [deletingWorkspace, setDeletingWorkspace] = useState(false);

  useEffect(() => {
    setProfileName(user?.name ?? '');
  }, [user?.name]);

  useEffect(() => {
    setWorkspaceName(activeWorkspace?.name ?? '');
    setWorkspaceDescription(activeWorkspace?.description ?? '');
    setWorkspaceError(null);
    setWorkspaceNameError(undefined);
  }, [activeWorkspace?.id, activeWorkspace?.name, activeWorkspace?.description]);

  const handleThemeChange = (mode: 'light' | 'dark' | 'system') => {
    const label =
      mode === 'system'
        ? 'System preference'
        : `${mode[0].toUpperCase()}${mode.slice(1)} theme`;
    showToast({
      title: 'Appearance updated',
      description: `Switched to ${label.toLowerCase()}.`,
      variant: 'success',
    });
  };

  const handleSidebarDefaultChange = (checked: boolean) => {
    setCompactSidebar(checked);
    writeStoredBoolean(
      SIDEBAR_COLLAPSED_STORAGE_KEY,
      checked,
      typeof window !== 'undefined' ? window.localStorage : null,
    );
    window.dispatchEvent(new CustomEvent('taskora:sidebar-preference', { detail: checked }));
    showToast({
      title: 'Preference saved',
      description: checked
        ? 'Sidebar collapsed and saved as your default.'
        : 'Sidebar expanded and saved as your default.',
      variant: 'info',
    });
  };

  const handleSaveProfile = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setProfileNameError(undefined);
    const trimmed = profileName.trim();
    if (trimmed.length < 2) {
      setProfileNameError('Name must be at least 2 characters.');
      focusFirstInvalidField(['profile-name']);
      return;
    }

    setSavingProfile(true);
    try {
      const res = await apiFetch<{ user: AuthUser }>('/api/users/me', {
        method: 'PATCH',
        body: JSON.stringify({ name: trimmed }),
      });
      setUser(res.user);
      showToast({
        title: 'Profile updated',
        description: 'Your display name has been saved.',
        variant: 'success',
      });
    } catch (err) {
      if (err instanceof ApiError) {
        setProfileNameError(err.fieldErrors?.name ?? err.message);
      } else {
        setProfileNameError('Could not update profile. Please try again.');
      }
    } finally {
      setSavingProfile(false);
    }
  };

  const handleResendVerification = async () => {
    setResendingVerification(true);
    try {
      const res = await apiFetch<{ emailSent: boolean; message: string }>(
        '/api/auth/resend-verification',
        { method: 'POST' },
      );
      showToast({
        title: res.emailSent ? 'Verification email sent' : 'Email delivery unavailable',
        description: res.message,
        variant: res.emailSent ? 'success' : 'warning',
      });
    } catch (err) {
      showToast({
        title: 'Could not send email',
        description: err instanceof ApiError ? err.message : 'Please try again.',
        variant: 'error',
      });
    } finally {
      setResendingVerification(false);
    }
  };

  const handleChangePassword = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setPasswordError(null);
    setPasswordFieldErrors({});

    if (newPassword !== confirmNewPassword) {
      setPasswordFieldErrors({ confirmNewPassword: 'Passwords do not match.' });
      focusFirstInvalidField(['settings-confirm-password']);
      return;
    }

    setSavingPassword(true);
    try {
      const res = await apiFetch<{ ok: boolean; message: string }>('/api/users/me/password', {
        method: 'PATCH',
        body: JSON.stringify({
          currentPassword: user?.hasPassword ? currentPassword : '',
          newPassword,
          confirmNewPassword,
        }),
      });
      setCurrentPassword('');
      setNewPassword('');
      setConfirmNewPassword('');
      setUser((prev) => (prev ? { ...prev, hasPassword: true } : prev));
      showToast({
        title: 'Password updated',
        description: res.message,
        variant: 'success',
      });
    } catch (err) {
      if (err instanceof ApiError) {
        setPasswordFieldErrors(err.fieldErrors ?? {});
        setPasswordError(err.message);
      } else {
        setPasswordError('Could not update your password. Please try again.');
      }
    } finally {
      setSavingPassword(false);
    }
  };

  const handleSaveWorkspace = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!activeWorkspace) return;
    setWorkspaceError(null);
    setWorkspaceNameError(undefined);

    const trimmedName = workspaceName.trim();
    if (trimmedName.length < 2) {
      setWorkspaceNameError('Workspace name must be at least 2 characters.');
      focusFirstInvalidField(['settings-workspace-name']);
      return;
    }

    setSavingWorkspace(true);
    try {
      const res = await apiFetch<{ workspace: WorkspaceSummary }>(
        `/api/workspaces/${activeWorkspace.id}`,
        {
          method: 'PATCH',
          body: JSON.stringify({
            name: trimmedName,
            description: workspaceDescription.trim() || null,
          }),
        },
      );
      setActiveWorkspace(res.workspace);
      await refreshSession();
      showToast({
        title: 'Workspace updated',
        description: 'Changes have been saved.',
        variant: 'success',
      });
    } catch (err) {
      if (err instanceof ApiError) {
        setWorkspaceNameError(err.fieldErrors?.name);
        setWorkspaceError(err.message);
      } else {
        setWorkspaceError('Could not save workspace settings. Please try again.');
      }
    } finally {
      setSavingWorkspace(false);
    }
  };

  const handleDeleteWorkspace = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!activeWorkspace) return;
    setDeleteError(null);

    if (deleteConfirmName.trim() !== activeWorkspace.name) {
      setDeleteError('Type the exact workspace name to confirm deletion.');
      return;
    }

    setDeletingWorkspace(true);
    try {
      await apiFetch(`/api/workspaces/${activeWorkspace.id}`, {
        method: 'DELETE',
        body: JSON.stringify({ confirmName: deleteConfirmName.trim() }),
      });
      const deletedName = activeWorkspace.name;
      setDeleteDialogOpen(false);
      setDeleteConfirmName('');
      await refreshSession();
      showToast({
        title: 'Workspace deleted',
        description: `${deletedName} has been permanently removed.`,
        variant: 'info',
      });
      navigate('/dashboard');
    } catch (err) {
      setDeleteError(
        err instanceof ApiError ? err.message : 'Could not delete workspace. Please try again.',
      );
    } finally {
      setDeletingWorkspace(false);
    }
  };

  const handleSignOut = async () => {
    await logout();
    showToast({
      title: 'Signed out',
      description: 'You have been signed out of Taskora.',
      variant: 'info',
    });
    navigate('/login');
  };

  const canEditWorkspace =
    activeWorkspace?.role === 'owner' || activeWorkspace?.role === 'admin';
  const isOwner = activeWorkspace?.role === 'owner';

  return (
    <div className="space-y-6 max-w-3xl">
      <PageHeader
        title="Settings"
        description="Manage your preferences, profile, and workspace configuration."
      />

      {/* Appearance */}
      <Card>
        <CardHeader>
          <CardTitle>Appearance</CardTitle>
          <CardDescription>
            Choose a theme mode for your workspace. System automatically matches your device
            setting.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-5">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <div className="text-[14px] font-medium text-ink">Color theme</div>
              <div className="text-[13px] text-ink-secondary">
                Currently displaying {resolvedTheme} mode
                {theme === 'system' ? ' (following system preference)' : ''}.
              </div>
            </div>
            <ThemeSwitcher variant="segmented" onSelect={handleThemeChange} />
          </div>

          <div className="border-t border-line pt-5">
            <Checkbox
              id="settings-compact-sidebar"
              checked={compactSidebar}
              onChange={(event) => handleSidebarDefaultChange(event.target.checked)}
              label="Collapse sidebar by default"
              description="Keep more horizontal room for workspace content on desktop screens. You can also press [ anytime."
            />
          </div>
        </CardContent>
      </Card>

      {/* Account / Profile */}
      {!authLoading && !user ? (
        <Card>
          <CardHeader>
            <CardTitle>Account</CardTitle>
            <CardDescription>
              Sign in to manage your profile and collaborate inside shared workspaces.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <div className="text-[14px] font-medium text-ink">Not signed in</div>
                <div className="text-[13px] text-ink-secondary">
                  Appearance preferences on this page are saved locally on this device.
                </div>
              </div>
              <div className="flex items-center gap-2.5 shrink-0">
                <Link to="/login" className={buttonStyles({ variant: 'outline' })}>
                  Sign in
                </Link>
                <Link to="/signup" className={buttonStyles({ variant: 'primary' })}>
                  Create account
                </Link>
              </div>
            </div>
          </CardContent>
        </Card>
      ) : user ? (
        <>
          <Card>
            <CardHeader>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <CardTitle>Profile</CardTitle>
                  <CardDescription>
                    Update how your name appears to teammates across Taskora.
                  </CardDescription>
                </div>
                <Button variant="outline" size="sm" onClick={() => void handleSignOut()}>
                  <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Sign out</span>
                </Button>
              </div>
            </CardHeader>
            <CardContent className="space-y-6">
              <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
                <Avatar
                  alt={user.name}
                  initials={getInitials(user.name)}
                  src={user.avatarUrl ?? undefined}
                  size="lg"
                />
                <div className="space-y-1">
                  <div className="text-[14px] font-medium text-ink">Profile photo</div>
                  <p className="text-[13px] text-ink-secondary">
                    {capabilities.avatarUploadConfigured
                      ? 'Upload a square image for your profile.'
                      : 'Photo uploads are not available right now. Your initials are shown instead.'}
                  </p>
                </div>
              </div>

              <form onSubmit={handleSaveProfile} className="space-y-4">
                <FormField
                  id="profile-name"
                  label="Full name"
                  error={profileNameError}
                  required
                >
                  <Input
                    id="profile-name"
                    value={profileName}
                    maxLength={100}
                    hasError={Boolean(profileNameError)}
                    onChange={(event) => {
                      setProfileName(event.target.value);
                      if (profileNameError) setProfileNameError(undefined);
                    }}
                  />
                </FormField>

                <div className="flex flex-col gap-2 rounded-[10px] border border-line bg-canvas/60 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="truncate text-[14px] font-medium text-ink">
                        {user.email}
                      </span>
                      {user.emailVerifiedAt ? (
                        <Badge variant="success">
                          <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                          Verified
                        </Badge>
                      ) : (
                        <Badge variant="warning">Unverified</Badge>
                      )}
                    </div>
                    <p className="mt-0.5 text-[12px] text-ink-secondary">
                      {user.emailVerifiedAt
                        ? 'Your email address has been verified.'
                        : capabilities.emailDeliveryConfigured
                          ? 'Verify your email address to keep your account protected.'
                          : 'Verification emails are not configured yet on this server.'}
                    </p>
                  </div>
                  {!user.emailVerifiedAt && (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      loading={resendingVerification}
                      onClick={() => void handleResendVerification()}
                    >
                      <Mail className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Resend email</span>
                    </Button>
                  )}
                </div>

                <div className="flex justify-end">
                  <Button
                    type="submit"
                    loading={savingProfile}
                    disabled={profileName.trim() === user.name}
                  >
                    Save profile
                  </Button>
                </div>
              </form>
            </CardContent>
          </Card>

          {/* Security / Password */}
          <Card>
            <CardHeader>
              <CardTitle>{user.hasPassword ? 'Change password' : 'Set a password'}</CardTitle>
              <CardDescription>
                {user.hasPassword
                  ? 'Updating your password will sign out your other active sessions.'
                  : 'Add a password so you can also sign in with your email address.'}
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleChangePassword} className="space-y-4">
                {passwordError && Object.keys(passwordFieldErrors).length === 0 && (
                  <div
                    role="alert"
                    className="flex items-start gap-2 rounded-[10px] border border-danger/30 bg-danger-soft px-3 py-2.5 text-[13px] text-danger-fg"
                  >
                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>{passwordError}</span>
                  </div>
                )}

                {user.hasPassword && (
                  <FormField
                    id="settings-current-password"
                    label="Current password"
                    error={passwordFieldErrors.currentPassword}
                    required
                  >
                    <PasswordInput
                      id="settings-current-password"
                      autoComplete="current-password"
                      value={currentPassword}
                      hasError={Boolean(passwordFieldErrors.currentPassword)}
                      onChange={(event) => {
                        setCurrentPassword(event.target.value);
                        if (passwordFieldErrors.currentPassword) {
                          setPasswordFieldErrors((prev) => ({ ...prev, currentPassword: '' }));
                        }
                      }}
                    />
                  </FormField>
                )}

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div className="space-y-2">
                    <FormField
                      id="settings-new-password"
                      label="New password"
                      hint="At least 8 characters with letters, numbers, or symbols."
                      error={passwordFieldErrors.newPassword}
                      required
                    >
                      <PasswordInput
                        id="settings-new-password"
                        autoComplete="new-password"
                        value={newPassword}
                        hasError={Boolean(passwordFieldErrors.newPassword)}
                        aria-describedby={
                          passwordFieldErrors.newPassword
                            ? 'settings-new-password-error'
                            : 'settings-password-strength'
                        }
                        onChange={(event) => {
                          setNewPassword(event.target.value);
                          if (passwordFieldErrors.newPassword) {
                            setPasswordFieldErrors((prev) => ({ ...prev, newPassword: '' }));
                          }
                        }}
                      />
                    </FormField>
                    <PasswordStrengthMeter
                      password={newPassword}
                      id="settings-password-strength"
                      showChecklist={false}
                    />
                  </div>

                  <FormField
                    id="settings-confirm-password"
                    label="Confirm new password"
                    error={passwordFieldErrors.confirmNewPassword}
                    required
                  >
                    <PasswordInput
                      id="settings-confirm-password"
                      autoComplete="new-password"
                      value={confirmNewPassword}
                      hasError={Boolean(passwordFieldErrors.confirmNewPassword)}
                      onChange={(event) => {
                        setConfirmNewPassword(event.target.value);
                        if (passwordFieldErrors.confirmNewPassword) {
                          setPasswordFieldErrors((prev) => ({ ...prev, confirmNewPassword: '' }));
                        }
                      }}
                    />
                  </FormField>
                </div>

                <div className="flex justify-end">
                  <Button type="submit" loading={savingPassword}>
                    {user.hasPassword ? 'Update password' : 'Set password'}
                  </Button>
                </div>
              </form>
            </CardContent>
          </Card>

          {/* Workspace settings */}
          {activeWorkspace && (
            <Card>
              <CardHeader>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <CardTitle>Workspace settings</CardTitle>
                    <CardDescription>
                      Details for {activeWorkspace.name}. Created{' '}
                      {formatDate(activeWorkspace.createdAt)}.
                    </CardDescription>
                  </div>
                  <Badge variant={activeWorkspace.role === 'owner' ? 'primary' : 'neutral'}>
                    {activeWorkspace.role[0].toUpperCase() + activeWorkspace.role.slice(1)}
                  </Badge>
                </div>
              </CardHeader>
              <CardContent className="space-y-4">
                {!canEditWorkspace && (
                  <div className="flex items-start gap-2 rounded-[10px] border border-line bg-canvas/60 px-3.5 py-3 text-[13px] text-ink-secondary">
                    <Info className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>
                      Only workspace owners and admins can edit these settings.
                    </span>
                  </div>
                )}

                {workspaceError && !workspaceNameError && (
                  <div
                    role="alert"
                    className="flex items-start gap-2 rounded-[10px] border border-danger/30 bg-danger-soft px-3 py-2.5 text-[13px] text-danger-fg"
                  >
                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>{workspaceError}</span>
                  </div>
                )}

                <form onSubmit={handleSaveWorkspace} className="space-y-4">
                  <FormField
                    id="settings-workspace-name"
                    label="Workspace name"
                    error={workspaceNameError}
                    required
                  >
                    <Input
                      id="settings-workspace-name"
                      value={workspaceName}
                      maxLength={80}
                      disabled={!canEditWorkspace}
                      hasError={Boolean(workspaceNameError)}
                      onChange={(event) => {
                        setWorkspaceName(event.target.value);
                        if (workspaceNameError) setWorkspaceNameError(undefined);
                      }}
                    />
                  </FormField>

                  <FormField
                    id="settings-workspace-description"
                    label="Description"
                    hint="Optional summary of your team or initiative."
                  >
                    <Input
                      id="settings-workspace-description"
                      value={workspaceDescription}
                      maxLength={280}
                      disabled={!canEditWorkspace}
                      placeholder="What is this workspace for?"
                      onChange={(event) => setWorkspaceDescription(event.target.value)}
                    />
                  </FormField>

                  {canEditWorkspace && (
                    <div className="flex justify-end">
                      <Button type="submit" loading={savingWorkspace}>
                        Save workspace
                      </Button>
                    </div>
                  )}
                </form>
              </CardContent>
            </Card>
          )}

          {/* Danger zone for Owners */}
          {activeWorkspace && isOwner && (
            <Card className="border-danger/30">
              <CardHeader>
                <div className="flex items-center gap-2">
                  <ShieldAlert className="h-4 w-4 text-danger" aria-hidden="true" />
                  <CardTitle className="text-danger-fg">Danger zone</CardTitle>
                </div>
                <CardDescription>
                  Deleting a workspace permanently removes its memberships and invitations. This
                  cannot be undone.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <div className="text-[14px] font-medium text-ink">Delete workspace</div>
                    <div className="text-[13px] text-ink-secondary">
                      Permanently delete <strong>{activeWorkspace.name}</strong>.
                    </div>
                  </div>
                  <Button
                    variant="danger"
                    onClick={() => {
                      setDeleteConfirmName('');
                      setDeleteError(null);
                      setDeleteDialogOpen(true);
                    }}
                  >
                    <Trash2 className="h-4 w-4" aria-hidden="true" />
                    <span>Delete workspace</span>
                  </Button>
                </div>
              </CardContent>
            </Card>
          )}
        </>
      ) : null}

      {/* Delete workspace confirmation dialog */}
      {activeWorkspace && (
        <Dialog
          open={deleteDialogOpen}
          onClose={() => {
            if (!deletingWorkspace) setDeleteDialogOpen(false);
          }}
          title={`Delete ${activeWorkspace.name}?`}
          description="This permanently removes the workspace, all memberships, and pending invitations."
          size="sm"
          footer={
            <>
              <Button
                variant="outline"
                disabled={deletingWorkspace}
                onClick={() => setDeleteDialogOpen(false)}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                form="delete-workspace-form"
                variant="danger"
                loading={deletingWorkspace}
                disabled={deleteConfirmName.trim() !== activeWorkspace.name}
              >
                Delete permanently
              </Button>
            </>
          }
        >
          <form id="delete-workspace-form" onSubmit={handleDeleteWorkspace} className="space-y-4">
            <p className="text-[13px] leading-5 text-ink-secondary">
              Type <strong className="text-ink">{activeWorkspace.name}</strong> to confirm deletion.
            </p>
            <FormField
              id="delete-workspace-confirm"
              label="Workspace name"
              error={deleteError ?? undefined}
              required
            >
              <Input
                id="delete-workspace-confirm"
                value={deleteConfirmName}
                placeholder={activeWorkspace.name}
                hasError={Boolean(deleteError)}
                onChange={(event) => {
                  setDeleteConfirmName(event.target.value);
                  if (deleteError) setDeleteError(null);
                }}
              />
            </FormField>
          </form>
        </Dialog>
      )}
    </div>
  );
}
