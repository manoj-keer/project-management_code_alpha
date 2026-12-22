import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  Calendar,
  Kanban,
  Pencil,
  Trash2,
  UserMinus,
  UserPlus,
} from 'lucide-react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ProjectFormDialog } from '../components/projects/ProjectFormDialog';
import { ProjectViewTabs } from '../components/projects/ProjectViewTabs';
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
  ErrorState,
  LoadingSkeleton,
  PageHeader,
  Select,
} from '../components/ui';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../hooks/useToast';
import { ApiError, apiFetch } from '../lib/api';
import type { ProjectMember, ProjectSummary, WorkspaceMember } from '../types';
import { cn } from '../utils/cn';
import {
  formatShortDate,
  getInitials,
  isOverdue,
  PROJECT_COLOR_META,
  PROJECT_STATUS_META,
} from '../utils/projects';

export function ProjectOverviewPage() {
  const { projectId } = useParams<{ projectId: string }>();
  const navigate = useNavigate();
  const { user, loading: authLoading } = useAuth();
  const { showToast } = useToast();

  const [project, setProject] = useState<ProjectSummary | null>(null);
  const [workspaceMembers, setWorkspaceMembers] = useState<WorkspaceMember[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [editOpen, setEditOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const [selectedUserId, setSelectedUserId] = useState('');
  const [addingMember, setAddingMember] = useState(false);
  const [removeTarget, setRemoveTarget] = useState<ProjectMember | null>(null);
  const [removingMember, setRemovingMember] = useState(false);

  const loadProject = useCallback(async () => {
    if (!projectId || !user) return;
    setLoading(true);
    setError(null);
    try {
      const res = await apiFetch<{ project: ProjectSummary }>(`/api/projects/${projectId}`);
      setProject(res.project);
      const wsMembersRes = await apiFetch<{ members: WorkspaceMember[] }>(
        `/api/workspaces/${res.project.workspaceId}/members`,
      );
      setWorkspaceMembers(wsMembersRes.members);
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : 'Could not load this project right now.',
      );
    } finally {
      setLoading(false);
    }
  }, [projectId, user]);

  useEffect(() => {
    if (!authLoading && user) {
      void loadProject();
    }
  }, [authLoading, user, loadProject]);

  const availableMembersToAdd = useMemo(() => {
    if (!project) return [];
    const existingIds = new Set(project.members.map((m) => m.userId));
    return workspaceMembers.filter((m) => !existingIds.has(m.userId));
  }, [project, workspaceMembers]);

  useEffect(() => {
    if (availableMembersToAdd.length === 0) {
      setSelectedUserId('');
    } else if (!availableMembersToAdd.some((m) => m.userId === selectedUserId)) {
      setSelectedUserId(availableMembersToAdd[0].userId);
    }
  }, [availableMembersToAdd, selectedUserId]);

  const handleAddMember = async () => {
    if (!project || !selectedUserId) return;
    setAddingMember(true);
    try {
      const res = await apiFetch<{ member: ProjectMember }>(
        `/api/projects/${project.id}/members`,
        {
          method: 'POST',
          body: JSON.stringify({ userId: selectedUserId }),
        },
      );
      setProject((prev) =>
        prev
          ? {
              ...prev,
              members: [...prev.members, res.member],
              memberCount: prev.memberCount + 1,
            }
          : prev,
      );
      showToast({
        title: 'Member added',
        description: `${res.member.name} joined ${project.name}.`,
        variant: 'success',
      });
    } catch (err) {
      showToast({
        title: 'Could not add member',
        description: err instanceof ApiError ? err.message : 'Please try again.',
        variant: 'error',
      });
    } finally {
      setAddingMember(false);
    }
  };

  const handleRemoveMemberConfirm = async () => {
    if (!project || !removeTarget) return;
    setRemovingMember(true);
    try {
      await apiFetch(`/api/projects/${project.id}/members/${removeTarget.id}`, {
        method: 'DELETE',
      });
      setProject((prev) =>
        prev
          ? {
              ...prev,
              members: prev.members.filter((m) => m.id !== removeTarget.id),
              memberCount: Math.max(0, prev.memberCount - 1),
            }
          : prev,
      );
      showToast({
        title: 'Member removed',
        description: `${removeTarget.name} was removed from ${project.name}.`,
        variant: 'info',
      });
      setRemoveTarget(null);
    } catch (err) {
      showToast({
        title: 'Could not remove member',
        description: err instanceof ApiError ? err.message : 'Please try again.',
        variant: 'error',
      });
    } finally {
      setRemovingMember(false);
    }
  };

  const handleDeleteProject = async () => {
    if (!project) return;
    setDeleting(true);
    try {
      await apiFetch(`/api/projects/${project.id}`, { method: 'DELETE' });
      showToast({
        title: 'Project deleted',
        description: `${project.name} has been removed.`,
        variant: 'info',
      });
      navigate('/projects');
    } catch (err) {
      showToast({
        title: 'Could not delete project',
        description: err instanceof ApiError ? err.message : 'Please try again.',
        variant: 'error',
      });
      setDeleting(false);
    }
  };

  if (authLoading) {
    return (
      <div className="space-y-6 max-w-5xl">
        <LoadingSkeleton rows={5} />
      </div>
    );
  }

  if (!user) {
    return (
      <ErrorState
        title="Sign in required"
        description="Sign in to view this project and its board."
      />
    );
  }

  if (loading) {
    return (
      <div className="space-y-6 max-w-5xl">
        <LoadingSkeleton rows={5} />
      </div>
    );
  }

  if (error || !project) {
    return (
      <div className="space-y-4">
        <Link to="/projects" className={buttonStyles({ variant: 'ghost', size: 'sm' })}>
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          <span>Back to projects</span>
        </Link>
        <ErrorState
          title="Project unavailable"
          description={error ?? 'This project could not be found.'}
          onRetry={() => void loadProject()}
        />
      </div>
    );
  }

  const colorMeta = PROJECT_COLOR_META[project.color] ?? PROJECT_COLOR_META.indigo;
  const statusMeta = PROJECT_STATUS_META[project.status];
  const overdue = isOverdue(project.dueDate, project.status);

  return (
    <div className="space-y-6 max-w-5xl">
      <div>
        <Link
          to="/projects"
          className="inline-flex items-center gap-1.5 text-[13px] font-medium text-ink-secondary hover:text-ink transition-colors"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          <span>All projects</span>
        </Link>
      </div>

      <PageHeader
        title={project.name}
        description={project.description || 'No description added yet.'}
        actions={
          <>
            <Badge variant={statusMeta.variant}>{statusMeta.label}</Badge>
            {project.permissions.canEdit && (
              <Button variant="outline" onClick={() => setEditOpen(true)}>
                <Pencil className="h-4 w-4" aria-hidden="true" />
                <span>Edit</span>
              </Button>
            )}
            <Link
              to={`/projects/${project.id}/board`}
              className={buttonStyles({ variant: 'primary' })}
            >
              <Kanban className="h-4 w-4" aria-hidden="true" />
              <span>Open board</span>
            </Link>
          </>
        }
      />

      <ProjectViewTabs projectId={project.id} activeTab="overview" />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {/* Left main column */}
        <div className="space-y-6 lg:col-span-2">
          {/* Task summary & real progress */}
          <Card>
            <CardHeader>
              <div className="flex items-center justify-between gap-3">
                <div>
                  <CardTitle>Task progress</CardTitle>
                  <CardDescription>
                    {project.taskCount === 0
                      ? 'Add tasks on the Kanban board to track progress.'
                      : `${project.doneTaskCount} of ${project.taskCount} tasks completed.`}
                  </CardDescription>
                </div>
                {project.progress !== null && (
                  <span className="font-display text-[22px] font-semibold text-ink tabular-nums">
                    {project.progress}%
                  </span>
                )}
              </div>
            </CardHeader>
            <CardContent className="space-y-5">
              <div className="h-2 w-full overflow-hidden rounded-full bg-subtle">
                <div
                  className={cn('h-full rounded-full transition-all', colorMeta.dotClass)}
                  style={{ width: `${project.progress ?? 0}%` }}
                />
              </div>

              {project.columnSummary && project.columnSummary.length > 0 && (
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                  {project.columnSummary.map((col) => (
                    <div
                      key={col.id}
                      className="rounded-[10px] border border-line bg-canvas/60 px-3.5 py-3"
                    >
                      <div className="truncate text-[12px] font-medium text-ink-secondary">
                        {col.name}
                      </div>
                      <div className="mt-1 font-display text-[20px] font-semibold text-ink tabular-nums">
                        {col.taskCount}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>

          {/* Members management */}
          <Card>
            <CardHeader>
              <CardTitle>Project members ({project.members.length})</CardTitle>
              <CardDescription>
                Workspace members assigned to collaborate on this project and its board.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              {project.permissions.canManageMembers && availableMembersToAdd.length > 0 && (
                <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                  <Select
                    aria-label="Select workspace member to add"
                    wrapperClassName="w-full sm:flex-1"
                    value={selectedUserId}
                    onChange={(event) => setSelectedUserId(event.target.value)}
                  >
                    {availableMembersToAdd.map((member) => (
                      <option key={member.userId} value={member.userId}>
                        {member.name} ({member.email})
                      </option>
                    ))}
                  </Select>
                  <Button
                    variant="secondary"
                    loading={addingMember}
                    onClick={() => void handleAddMember()}
                  >
                    <UserPlus className="h-4 w-4" aria-hidden="true" />
                    <span>Add member</span>
                  </Button>
                </div>
              )}

              <div className="divide-y divide-line rounded-[10px] border border-line">
                {project.members.map((member) => {
                  const isProjectOwner = member.userId === project.ownerId;
                  return (
                    <div
                      key={member.id}
                      className="flex items-center justify-between gap-3 px-4 py-3"
                    >
                      <div className="flex min-w-0 items-center gap-3">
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
                            {isProjectOwner && <Badge variant="primary">Owner</Badge>}
                          </div>
                          <div className="truncate text-[12px] text-ink-secondary">
                            {member.email}
                          </div>
                        </div>
                      </div>

                      {project.permissions.canManageMembers && !isProjectOwner && (
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => setRemoveTarget(member)}
                          className="text-danger hover:bg-danger-soft hover:text-danger-fg"
                        >
                          <UserMinus className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Remove</span>
                        </Button>
                      )}
                    </div>
                  );
                })}
              </div>
            </CardContent>
          </Card>

          {/* Activity note (honest empty state) */}
          <Card>
            <CardHeader>
              <CardTitle>Recent activity</CardTitle>
              <CardDescription>
                Activity history will appear here once event tracking is enabled.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <p className="text-[13px] text-ink-secondary">
                No project activity records yet.
              </p>
            </CardContent>
          </Card>
        </div>

        {/* Right details column */}
        <div className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle>Details</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-1">
                <div className="text-[12px] font-medium text-ink-secondary">Project owner</div>
                {project.owner ? (
                  <div className="flex items-center gap-2.5 pt-0.5">
                    <Avatar
                      alt={project.owner.name}
                      initials={getInitials(project.owner.name)}
                      src={project.owner.avatarUrl ?? undefined}
                      size="sm"
                    />
                    <span className="truncate text-[14px] font-medium text-ink">
                      {project.owner.name}
                    </span>
                  </div>
                ) : (
                  <span className="text-[14px] text-ink-secondary">Unassigned</span>
                )}
              </div>

              <div className="space-y-1 border-t border-line pt-4">
                <div className="text-[12px] font-medium text-ink-secondary">Status</div>
                <div className="flex items-center gap-2 pt-0.5">
                  <span className={cn('h-2.5 w-2.5 rounded-full', colorMeta.dotClass)} />
                  <span className="text-[14px] font-medium text-ink">{statusMeta.label}</span>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3 border-t border-line pt-4">
                <div>
                  <div className="text-[12px] font-medium text-ink-secondary">Start date</div>
                  <div className="mt-1 inline-flex items-center gap-1.5 text-[13px] text-ink">
                    <Calendar className="h-3.5 w-3.5 text-ink-secondary" aria-hidden="true" />
                    {formatShortDate(project.startDate)}
                  </div>
                </div>
                <div>
                  <div className="text-[12px] font-medium text-ink-secondary">Due date</div>
                  <div
                    className={cn(
                      'mt-1 inline-flex items-center gap-1.5 text-[13px]',
                      overdue ? 'font-medium text-danger-fg' : 'text-ink',
                    )}
                  >
                    <Calendar className="h-3.5 w-3.5" aria-hidden="true" />
                    {formatShortDate(project.dueDate)}
                  </div>
                </div>
              </div>

              {project.permissions.canDelete && (
                <div className="border-t border-line pt-4">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setDeleteOpen(true)}
                    className="w-full text-danger border-danger/30 hover:bg-danger-soft hover:text-danger-fg"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Delete project</span>
                  </Button>
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      </div>

      <ProjectFormDialog
        open={editOpen}
        onClose={() => setEditOpen(false)}
        workspaceId={project.workspaceId}
        workspaceMembers={workspaceMembers}
        project={project}
        onSaved={(updated) => setProject(updated)}
      />

      <Dialog
        open={Boolean(removeTarget)}
        onClose={() => {
          if (!removingMember) setRemoveTarget(null);
        }}
        title="Remove project member?"
        description={
          removeTarget ? `${removeTarget.name} will be removed from ${project.name}.` : undefined
        }
        size="sm"
        footer={
          <>
            <Button
              variant="outline"
              disabled={removingMember}
              onClick={() => setRemoveTarget(null)}
            >
              Cancel
            </Button>
            <Button
              variant="danger"
              loading={removingMember}
              onClick={() => void handleRemoveMemberConfirm()}
            >
              Remove
            </Button>
          </>
        }
      >
        <p className="text-[14px] leading-6 text-ink-secondary">
          They will keep their workspace membership and can be re-added anytime.
        </p>
      </Dialog>

      <Dialog
        open={deleteOpen}
        onClose={() => {
          if (!deleting) setDeleteOpen(false);
        }}
        title={`Delete ${project.name}?`}
        description="This permanently removes the project, all columns, and all tasks."
        size="sm"
        footer={
          <>
            <Button variant="outline" disabled={deleting} onClick={() => setDeleteOpen(false)}>
              Cancel
            </Button>
            <Button variant="danger" loading={deleting} onClick={() => void handleDeleteProject()}>
              Delete project
            </Button>
          </>
        }
      >
        <p className="text-[14px] leading-6 text-ink-secondary">
          This action cannot be undone.
        </p>
      </Dialog>
    </div>
  );
}
