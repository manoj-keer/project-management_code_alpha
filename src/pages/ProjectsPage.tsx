import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Calendar,
  FolderKanban,
  LayoutGrid,
  List,
  Pencil,
  Plus,
  Search,
  Trash2,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { ProjectFormDialog } from '../components/projects/ProjectFormDialog';
import {
  Avatar,
  AvatarGroup,
  Badge,
  Button,
  buttonStyles,
  Card,
  Dialog,
  EmptyState,
  ErrorState,
  Input,
  LoadingSkeleton,
  PageHeader,
  Select,
} from '../components/ui';
import { CreateWorkspaceDialog } from '../components/workspace/CreateWorkspaceDialog';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../hooks/useToast';
import { ApiError, apiFetch } from '../lib/api';
import type { ProjectStatus, ProjectSummary, WorkspaceMember } from '../types';
import { cn } from '../utils/cn';
import {
  formatShortDate,
  getInitials,
  isOverdue,
  PROJECT_COLOR_META,
  PROJECT_STATUS_META,
} from '../utils/projects';

type ViewMode = 'grid' | 'list';
type SortOption = 'updated' | 'name' | 'due_date' | 'progress';

export function ProjectsPage() {
  const { user, activeWorkspace, loading: authLoading } = useAuth();
  const { showToast } = useToast();

  const [projects, setProjects] = useState<ProjectSummary[]>([]);
  const [workspaceMembers, setWorkspaceMembers] = useState<WorkspaceMember[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [viewMode, setViewMode] = useState<ViewMode>('grid');
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | ProjectStatus>('all');
  const [ownerFilter, setOwnerFilter] = useState<string>('all');
  const [sortBy, setSortBy] = useState<SortOption>('updated');

  const [createWorkspaceOpen, setCreateWorkspaceOpen] = useState(false);
  const [projectDialogOpen, setProjectDialogOpen] = useState(false);
  const [editingProject, setEditingProject] = useState<ProjectSummary | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<ProjectSummary | null>(null);
  const [deleting, setDeleting] = useState(false);

  const loadProjects = useCallback(async () => {
    if (!user || !activeWorkspace) return;
    setLoading(true);
    setError(null);
    try {
      const [projectsRes, membersRes] = await Promise.all([
        apiFetch<{ projects: ProjectSummary[] }>(`/api/workspaces/${activeWorkspace.id}/projects`),
        apiFetch<{ members: WorkspaceMember[] }>(`/api/workspaces/${activeWorkspace.id}/members`),
      ]);
      setProjects(projectsRes.projects);
      setWorkspaceMembers(membersRes.members);
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : 'Could not load projects right now. Please try again.',
      );
    } finally {
      setLoading(false);
    }
  }, [activeWorkspace, user]);

  useEffect(() => {
    void loadProjects();
  }, [loadProjects]);

  const ownerOptions = useMemo(() => {
    const map = new Map<string, string>();
    for (const p of projects) {
      if (p.owner) map.set(p.owner.id, p.owner.name);
    }
    return Array.from(map.entries()).map(([id, name]) => ({ id, name }));
  }, [projects]);

  const filteredProjects = useMemo(() => {
    const needle = searchQuery.trim().toLowerCase();
    const list = projects.filter((project) => {
      if (statusFilter !== 'all' && project.status !== statusFilter) return false;
      if (ownerFilter !== 'all' && project.ownerId !== ownerFilter) return false;
      if (needle) {
        const hay = `${project.name} ${project.description ?? ''}`.toLowerCase();
        if (!hay.includes(needle)) return false;
      }
      return true;
    });

    const sorted = [...list];
    sorted.sort((a, b) => {
      if (sortBy === 'name') return a.name.localeCompare(b.name);
      if (sortBy === 'due_date') {
        const da = a.dueDate ? Date.parse(a.dueDate) : Number.POSITIVE_INFINITY;
        const db = b.dueDate ? Date.parse(b.dueDate) : Number.POSITIVE_INFINITY;
        return da - db;
      }
      if (sortBy === 'progress') {
        return (b.progress ?? -1) - (a.progress ?? -1);
      }
      return Date.parse(b.updatedAt) - Date.parse(a.updatedAt);
    });
    return sorted;
  }, [projects, searchQuery, statusFilter, ownerFilter, sortBy]);

  const handleSavedProject = useCallback((saved: ProjectSummary) => {
    setProjects((prev) => {
      const exists = prev.some((p) => p.id === saved.id);
      if (exists) return prev.map((p) => (p.id === saved.id ? saved : p));
      return [saved, ...prev];
    });
  }, []);

  const handleDeleteConfirm = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await apiFetch(`/api/projects/${deleteTarget.id}`, { method: 'DELETE' });
      setProjects((prev) => prev.filter((p) => p.id !== deleteTarget.id));
      showToast({
        title: 'Project deleted',
        description: `${deleteTarget.name} has been removed.`,
        variant: 'info',
      });
      setDeleteTarget(null);
    } catch (err) {
      showToast({
        title: 'Could not delete project',
        description: err instanceof ApiError ? err.message : 'Please try again.',
        variant: 'error',
      });
    } finally {
      setDeleting(false);
    }
  };

  if (authLoading) {
    return (
      <div className="space-y-6">
        <PageHeader title="Projects" description="Plan initiatives and track work with shared boards." />
        <LoadingSkeleton rows={4} />
      </div>
    );
  }

  if (!user) {
    return (
      <div className="space-y-8">
        <PageHeader title="Projects" description="Plan initiatives and track work with shared boards." />
        <EmptyState
          icon={<FolderKanban className="h-5 w-5" aria-hidden="true" />}
          title="Sign in to manage projects"
          description="Create an account or sign in to create projects, collaborate with your team, and organize work on Kanban boards."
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
        <PageHeader title="Projects" description="Plan initiatives and track work with shared boards." />
        <EmptyState
          icon={<FolderKanban className="h-5 w-5" aria-hidden="true" />}
          title="Create a workspace first"
          description="Projects live inside workspaces. Set up a workspace to start organizing boards and tasks."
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

  const hasFilters =
    searchQuery.trim().length > 0 || statusFilter !== 'all' || ownerFilter !== 'all';

  return (
    <div className="space-y-6">
      <PageHeader
        title="Projects"
        description={`Shared initiatives and Kanban boards in ${activeWorkspace.name}.`}
        actions={
          <Button
            variant="primary"
            onClick={() => {
              setEditingProject(null);
              setProjectDialogOpen(true);
            }}
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>New project</span>
          </Button>
        }
      />

      {/* Toolbar */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-1 flex-col gap-2.5 sm:flex-row sm:items-center">
          <div className="w-full sm:max-w-xs">
            <Input
              aria-label="Search projects"
              placeholder="Search projects..."
              value={searchQuery}
              onChange={(event) => setSearchQuery(event.target.value)}
              leftAdornment={<Search className="h-4 w-4" aria-hidden="true" />}
            />
          </div>

          <Select
            aria-label="Filter by status"
            wrapperClassName="w-full sm:w-auto"
            value={statusFilter}
            onChange={(event) => setStatusFilter(event.target.value as 'all' | ProjectStatus)}
          >
            <option value="all">All statuses</option>
            <option value="active">Active</option>
            <option value="on_hold">On hold</option>
            <option value="completed">Completed</option>
            <option value="archived">Archived</option>
          </Select>

          {ownerOptions.length > 0 && (
            <Select
              aria-label="Filter by owner"
              wrapperClassName="w-full sm:w-auto"
              value={ownerFilter}
              onChange={(event) => setOwnerFilter(event.target.value)}
            >
              <option value="all">All owners</option>
              {ownerOptions.map((owner) => (
                <option key={owner.id} value={owner.id}>
                  {owner.name}
                </option>
              ))}
            </Select>
          )}
        </div>

        <div className="flex items-center justify-between gap-2.5 sm:justify-end">
          <Select
            aria-label="Sort projects"
            wrapperClassName="flex-1 sm:flex-initial"
            value={sortBy}
            onChange={(event) => setSortBy(event.target.value as SortOption)}
          >
            <option value="updated">Recently updated</option>
            <option value="name">Name (A–Z)</option>
            <option value="due_date">Due date</option>
            <option value="progress">Progress</option>
          </Select>

          <div
            role="group"
            aria-label="Project layout"
            className="inline-flex h-10 items-center rounded-[10px] border border-line bg-canvas p-1"
          >
            <button
              type="button"
              onClick={() => setViewMode('grid')}
              aria-label="Grid view"
              aria-pressed={viewMode === 'grid'}
              className={cn(
                'inline-flex h-8 w-8 items-center justify-center rounded-[7px] transition-colors cursor-pointer',
                viewMode === 'grid'
                  ? 'bg-surface text-ink shadow-surface-sm'
                  : 'text-ink-secondary hover:text-ink',
              )}
            >
              <LayoutGrid className="h-4 w-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => setViewMode('list')}
              aria-label="List view"
              aria-pressed={viewMode === 'list'}
              className={cn(
                'inline-flex h-8 w-8 items-center justify-center rounded-[7px] transition-colors cursor-pointer',
                viewMode === 'list'
                  ? 'bg-surface text-ink shadow-surface-sm'
                  : 'text-ink-secondary hover:text-ink',
              )}
            >
              <List className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>
      </div>

      {error ? (
        <ErrorState
          title="Could not load projects"
          description={error}
          onRetry={() => void loadProjects()}
        />
      ) : loading ? (
        <LoadingSkeleton rows={4} />
      ) : projects.length === 0 ? (
        <EmptyState
          icon={<FolderKanban className="h-5 w-5" aria-hidden="true" />}
          title="No projects yet"
          description="Create your first project to organize team members, track milestones, and start moving tasks on a Kanban board."
          action={
            <Button
              variant="primary"
              onClick={() => {
                setEditingProject(null);
                setProjectDialogOpen(true);
              }}
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>Create project</span>
            </Button>
          }
        />
      ) : filteredProjects.length === 0 ? (
        <EmptyState
          compact
          icon={<Search className="h-5 w-5" aria-hidden="true" />}
          title="No matching projects"
          description="Try clearing your search or adjusting the status and owner filters."
          action={
            hasFilters ? (
              <Button
                variant="outline"
                onClick={() => {
                  setSearchQuery('');
                  setStatusFilter('all');
                  setOwnerFilter('all');
                }}
              >
                Clear filters
              </Button>
            ) : undefined
          }
        />
      ) : viewMode === 'grid' ? (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {filteredProjects.map((project) => {
            const colorMeta = PROJECT_COLOR_META[project.color] ?? PROJECT_COLOR_META.indigo;
            const statusMeta = PROJECT_STATUS_META[project.status];
            const overdue = isOverdue(project.dueDate, project.status);

            return (
              <Card
                key={project.id}
                className="flex flex-col p-5 transition-colors hover:border-line-strong"
              >
                <div className="flex items-start justify-between gap-3">
                  <Link
                    to={`/projects/${project.id}`}
                    className="flex min-w-0 items-center gap-2.5 group focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus rounded-[6px]"
                  >
                    <span
                      className={cn(
                        'h-2.5 w-2.5 shrink-0 rounded-full',
                        colorMeta.dotClass,
                      )}
                      aria-hidden="true"
                    />
                    <h2 className="truncate font-display text-[16px] font-semibold text-ink group-hover:text-primary transition-colors">
                      {project.name}
                    </h2>
                  </Link>
                  <Badge variant={statusMeta.variant}>{statusMeta.label}</Badge>
                </div>

                <p className="mt-2 line-clamp-2 min-h-[40px] text-[13px] leading-5 text-ink-secondary">
                  {project.description || 'No description added yet.'}
                </p>

                <div className="mt-4 space-y-2">
                  <div className="flex items-center justify-between text-[12px]">
                    <span className="text-ink-secondary">
                      {project.taskCount === 0
                        ? 'No tasks yet'
                        : `${project.doneTaskCount} of ${project.taskCount} done`}
                    </span>
                    {project.progress !== null && (
                      <span className="font-medium text-ink tabular-nums">{project.progress}%</span>
                    )}
                  </div>
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-subtle">
                    <div
                      className={cn('h-full rounded-full transition-all', colorMeta.dotClass)}
                      style={{ width: `${project.progress ?? 0}%` }}
                    />
                  </div>
                </div>

                <div className="mt-4 flex items-center justify-between gap-3 pt-4 border-t border-line">
                  <div className="flex items-center gap-2 min-w-0">
                    <AvatarGroup max={3}>
                      {project.members.map((m) => (
                        <Avatar
                          key={m.id}
                          alt={m.name}
                          initials={getInitials(m.name)}
                          src={m.avatarUrl ?? undefined}
                          size="sm"
                        />
                      ))}
                    </AvatarGroup>
                    <span className="truncate text-[12px] text-ink-secondary">
                      {project.owner?.name ?? 'Unassigned'}
                    </span>
                  </div>

                  {project.dueDate && (
                    <span
                      className={cn(
                        'inline-flex shrink-0 items-center gap-1 text-[12px]',
                        overdue ? 'font-medium text-danger-fg' : 'text-ink-secondary',
                      )}
                    >
                      <Calendar className="h-3.5 w-3.5" aria-hidden="true" />
                      {formatShortDate(project.dueDate)}
                    </span>
                  )}
                </div>

                <div className="mt-3.5 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Link
                      to={`/projects/${project.id}/board`}
                      className={buttonStyles({ variant: 'secondary', size: 'sm' })}
                    >
                      Open board
                    </Link>
                    <Link
                      to={`/projects/${project.id}`}
                      className={buttonStyles({ variant: 'ghost', size: 'sm' })}
                    >
                      Overview
                    </Link>
                  </div>

                  {(project.permissions.canEdit || project.permissions.canDelete) && (
                    <div className="flex items-center gap-1">
                      {project.permissions.canEdit && (
                        <button
                          type="button"
                          aria-label={`Edit ${project.name}`}
                          onClick={() => {
                            setEditingProject(project);
                            setProjectDialogOpen(true);
                          }}
                          className="inline-flex h-8 w-8 items-center justify-center rounded-[8px] text-ink-secondary hover:bg-hover hover:text-ink transition-colors cursor-pointer"
                        >
                          <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      )}
                      {project.permissions.canDelete && (
                        <button
                          type="button"
                          aria-label={`Delete ${project.name}`}
                          onClick={() => setDeleteTarget(project)}
                          className="inline-flex h-8 w-8 items-center justify-center rounded-[8px] text-ink-secondary hover:bg-danger-soft hover:text-danger-fg transition-colors cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      )}
                    </div>
                  )}
                </div>
              </Card>
            );
          })}
        </div>
      ) : (
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[680px] text-left">
              <thead>
                <tr className="border-b border-line bg-canvas/60 text-[12px] font-medium text-ink-secondary">
                  <th className="px-5 py-3">Project</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Owner</th>
                  <th className="px-4 py-3">Members</th>
                  <th className="px-4 py-3">Progress</th>
                  <th className="px-4 py-3">Due date</th>
                  <th className="px-5 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {filteredProjects.map((project) => {
                  const colorMeta = PROJECT_COLOR_META[project.color] ?? PROJECT_COLOR_META.indigo;
                  const statusMeta = PROJECT_STATUS_META[project.status];
                  const overdue = isOverdue(project.dueDate, project.status);
                  return (
                    <tr key={project.id} className="hover:bg-canvas/40 transition-colors">
                      <td className="px-5 py-3.5">
                        <Link
                          to={`/projects/${project.id}`}
                          className="flex items-center gap-2.5 group min-w-0"
                        >
                          <span
                            className={cn('h-2.5 w-2.5 shrink-0 rounded-full', colorMeta.dotClass)}
                            aria-hidden="true"
                          />
                          <div className="min-w-0">
                            <div className="truncate text-[14px] font-medium text-ink group-hover:text-primary transition-colors">
                              {project.name}
                            </div>
                            {project.description && (
                              <div className="truncate max-w-[260px] text-[12px] text-ink-secondary">
                                {project.description}
                              </div>
                            )}
                          </div>
                        </Link>
                      </td>
                      <td className="px-4 py-3.5">
                        <Badge variant={statusMeta.variant}>{statusMeta.label}</Badge>
                      </td>
                      <td className="px-4 py-3.5 text-[13px] text-ink-secondary">
                        {project.owner?.name ?? 'Unassigned'}
                      </td>
                      <td className="px-4 py-3.5">
                        <AvatarGroup max={3}>
                          {project.members.map((m) => (
                            <Avatar
                              key={m.id}
                              alt={m.name}
                              initials={getInitials(m.name)}
                              src={m.avatarUrl ?? undefined}
                              size="sm"
                            />
                          ))}
                        </AvatarGroup>
                      </td>
                      <td className="px-4 py-3.5 text-[13px] text-ink-secondary tabular-nums">
                        {project.progress === null ? 'No tasks' : `${project.progress}%`}
                      </td>
                      <td
                        className={cn(
                          'px-4 py-3.5 text-[13px]',
                          overdue ? 'font-medium text-danger-fg' : 'text-ink-secondary',
                        )}
                      >
                        {formatShortDate(project.dueDate)}
                      </td>
                      <td className="px-5 py-3.5">
                        <div className="flex items-center justify-end gap-1.5">
                          <Link
                            to={`/projects/${project.id}/board`}
                            className={buttonStyles({ variant: 'secondary', size: 'sm' })}
                          >
                            Board
                          </Link>
                          {project.permissions.canEdit && (
                            <button
                              type="button"
                              aria-label={`Edit ${project.name}`}
                              onClick={() => {
                                setEditingProject(project);
                                setProjectDialogOpen(true);
                              }}
                              className="inline-flex h-8 w-8 items-center justify-center rounded-[8px] text-ink-secondary hover:bg-hover hover:text-ink cursor-pointer"
                            >
                              <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                            </button>
                          )}
                          {project.permissions.canDelete && (
                            <button
                              type="button"
                              aria-label={`Delete ${project.name}`}
                              onClick={() => setDeleteTarget(project)}
                              className="inline-flex h-8 w-8 items-center justify-center rounded-[8px] text-ink-secondary hover:bg-danger-soft hover:text-danger-fg cursor-pointer"
                            >
                              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      <ProjectFormDialog
        open={projectDialogOpen}
        onClose={() => setProjectDialogOpen(false)}
        workspaceId={activeWorkspace.id}
        workspaceMembers={workspaceMembers}
        project={editingProject}
        onSaved={handleSavedProject}
      />

      <Dialog
        open={Boolean(deleteTarget)}
        onClose={() => {
          if (!deleting) setDeleteTarget(null);
        }}
        title="Delete project?"
        description={
          deleteTarget
            ? `This permanently deletes "${deleteTarget.name}" along with its board columns and tasks.`
            : undefined
        }
        size="sm"
        footer={
          <>
            <Button variant="outline" disabled={deleting} onClick={() => setDeleteTarget(null)}>
              Cancel
            </Button>
            <Button variant="danger" loading={deleting} onClick={() => void handleDeleteConfirm()}>
              Delete project
            </Button>
          </>
        }
      >
        <p className="text-[14px] leading-6 text-ink-secondary">
          This action cannot be undone. All tasks and columns inside this project will be removed.
        </p>
      </Dialog>
    </div>
  );
}
