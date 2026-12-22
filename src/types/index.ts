export type ThemeMode = 'light' | 'dark' | 'system';
export type ResolvedTheme = 'light' | 'dark';

export type RouteGroup = 'workspace' | 'system' | 'auth';

export type RouteIconName =
  | 'layout-dashboard'
  | 'folder-kanban'
  | 'check-square'
  | 'calendar'
  | 'users'
  | 'activity'
  | 'settings'
  | 'log-in'
  | 'user-plus'
  | 'key-round';

export interface RouteMeta {
  path: string;
  label: string;
  title: string;
  description: string;
  group: RouteGroup;
  icon: RouteIconName;
  keywords: string[];
}

export type ToastVariant = 'info' | 'success' | 'warning' | 'error';

export interface ToastItem {
  id: string;
  title: string;
  description?: string;
  variant: ToastVariant;
  durationMs: number;
}

export type PasswordStrengthLevel = 'empty' | 'weak' | 'fair' | 'good' | 'strong';

export interface PasswordStrengthResult {
  score: number; // 0..4
  level: PasswordStrengthLevel;
  label: string;
  checks: {
    minLength: boolean;
    hasUppercase: boolean;
    hasLowercase: boolean;
    hasNumber: boolean;
    hasSymbol: boolean;
  };
}

export interface ValidationErrors {
  [field: string]: string | undefined;
}

export type WorkspaceRole = 'owner' | 'admin' | 'member';
export type InvitationStatus = 'pending' | 'accepted' | 'revoked' | 'expired';

export interface AuthUser {
  id: string;
  name: string;
  email: string;
  avatarUrl: string | null;
  emailVerifiedAt: string | null;
  hasPassword: boolean;
  activeWorkspaceId: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface WorkspaceSummary {
  id: string;
  name: string;
  description: string | null;
  avatarUrl: string | null;
  role: WorkspaceRole;
  joinedAt?: string;
  createdAt: string;
  updatedAt: string;
  memberCount?: number;
}

export interface WorkspaceMember {
  id: string;
  userId: string;
  role: WorkspaceRole;
  joinedAt: string;
  name: string;
  email: string;
  avatarUrl: string | null;
  emailVerifiedAt: string | null;
}

export interface WorkspaceInvitation {
  id: string;
  workspaceId: string;
  email: string;
  role: WorkspaceRole;
  status: InvitationStatus;
  expiresAt: string;
  acceptedAt: string | null;
  createdAt: string;
  invitedByName: string | null;
}

export interface AuthCapabilities {
  emailDeliveryConfigured: boolean;
  avatarUploadConfigured: boolean;
}

export type ProjectStatus = 'active' | 'on_hold' | 'completed' | 'archived';
export type ProjectColor = 'indigo' | 'blue' | 'emerald' | 'amber' | 'rose' | 'violet' | 'slate';

export interface ProjectUserRef {
  id: string;
  name: string;
  email: string;
  avatarUrl: string | null;
}

export interface ProjectMember {
  id: string;
  projectId?: string;
  userId: string;
  name: string;
  email: string;
  avatarUrl: string | null;
  createdAt?: string;
}

export interface ProjectColumnSummary {
  id: string;
  name: string;
  position: number;
  isDoneColumn: boolean;
  taskCount: number;
}

export interface ProjectSummary {
  id: string;
  workspaceId: string;
  name: string;
  description: string | null;
  ownerId: string | null;
  owner: ProjectUserRef | null;
  status: ProjectStatus;
  color: ProjectColor;
  startDate: string | null;
  dueDate: string | null;
  createdAt: string;
  updatedAt: string;
  members: ProjectMember[];
  memberCount: number;
  taskCount: number;
  doneTaskCount: number;
  progress: number | null;
  columnSummary?: ProjectColumnSummary[];
  permissions: {
    canEdit: boolean;
    canDelete: boolean;
    canManageMembers: boolean;
    canManageColumns?: boolean;
    canModifyTasks?: boolean;
  };
}

export interface BoardColumn {
  id: string;
  projectId: string;
  name: string;
  position: number;
  isDoneColumn: boolean;
  createdAt: string;
  updatedAt: string;
}

export type TaskPriority = 'low' | 'medium' | 'high' | 'urgent';
export type LabelColor = ProjectColor;

export interface ProjectLabel {
  id: string;
  projectId: string;
  name: string;
  color: LabelColor;
  createdAt: string;
  updatedAt: string;
}

export interface TaskSubtask {
  id: string;
  taskId: string;
  title: string;
  isCompleted: boolean;
  position: number;
  createdAt: string;
  updatedAt: string;
}

export interface TaskAttachment {
  id: string;
  taskId: string;
  uploadedById: string | null;
  uploadedByName: string | null;
  fileName: string;
  storageProvider: string;
  mimeType: string;
  fileSize: number;
  downloadUrl: string;
  createdAt: string;
}

export interface TaskDependencyRef {
  dependencyId: string;
  taskId: string;
  taskNumber: number;
  title: string;
  columnId: string;
  columnName: string;
  isDoneColumn: boolean;
  priority: TaskPriority;
}

export interface BoardTask {
  id: string;
  projectId: string;
  columnId: string;
  taskNumber: number;
  title: string;
  description: string | null;
  priority: TaskPriority;
  position: number;
  assigneeId: string | null;
  assignee: ProjectUserRef | null;
  assignees: ProjectUserRef[];
  labels: ProjectLabel[];
  subtaskStats: {
    completed: number;
    total: number;
  };
  attachmentCount: number;
  isBlocked: boolean;
  blockedByCount: number;
  blocksCount: number;
  startDate: string | null;
  dueDate: string | null;
  createdById: string | null;
  createdBy: ProjectUserRef | null;
  createdAt: string;
  updatedAt: string;
}

export interface TaskDetail extends BoardTask {
  column: {
    id: string;
    name: string;
    isDoneColumn: boolean;
  };
  subtasks: TaskSubtask[];
  dependencies: {
    blockedBy: TaskDependencyRef[];
    blocks: TaskDependencyRef[];
  };
  attachments: TaskAttachment[];
  attachmentStorageConfigured: boolean;
  permissions: {
    canModify: boolean;
  };
}

export interface ProjectBoardData {
  project: {
    id: string;
    workspaceId: string;
    name: string;
    description: string | null;
    status: ProjectStatus;
    color: ProjectColor;
    ownerId: string | null;
    startDate: string | null;
    dueDate: string | null;
  };
  columns: BoardColumn[];
  tasks: BoardTask[];
  labels: ProjectLabel[];
  members: ProjectMember[];
  capabilities: {
    attachmentStorageConfigured: boolean;
  };
  permissions: {
    canEditProject: boolean;
    canManageColumns: boolean;
    canModifyTasks: boolean;
  };
}

export type MyTaskViewTab =
  | 'assigned'
  | 'created'
  | 'due_today'
  | 'upcoming'
  | 'overdue'
  | 'completed';

export interface ContextualTask extends BoardTask {
  workspaceId: string | null;
  workspaceName: string | null;
  projectName: string;
  projectColor: ProjectColor;
  columnName: string;
  isDoneColumn: boolean;
  canModify: boolean;
  projectColumns: Array<{
    id: string;
    name: string;
    position: number;
    isDoneColumn: boolean;
  }>;
}

export interface PaginationMeta {
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
}

export interface MyTasksResponse {
  tasks: ContextualTask[];
  countsByView: Record<MyTaskViewTab, number>;
  workspaces: Array<{ id: string; name: string; role: WorkspaceRole }>;
  projects: Array<{
    id: string;
    name: string;
    color: ProjectColor;
    workspaceId: string;
    workspaceName: string;
  }>;
  availableStatuses: string[];
  availableLabels: string[];
  pagination: PaginationMeta;
}

export interface SavedViewConfig {
  view: MyTaskViewTab;
  workspaceScope?: 'all' | 'active';
  projectId?: string | null;
  status?: string | null;
  priority?: TaskPriority | null;
  labelName?: string | null;
  dueFrom?: string | null;
  dueTo?: string | null;
  search?: string | null;
  sortBy: 'due_date' | 'priority' | 'created_at' | 'updated_at' | 'title';
  sortDir: 'asc' | 'desc';
}

export interface SavedView {
  id: string;
  workspaceId: string;
  name: string;
  config: SavedViewConfig;
  createdAt: string;
  updatedAt: string;
}

export interface CalendarMilestoneRef {
  id: string;
  projectId: string;
  projectName: string;
  projectColor: ProjectColor;
  title: string;
  targetDate: string;
  isCompleted: boolean;
}

export interface CalendarResponse {
  scheduledTasks: ContextualTask[];
  unscheduledTasks: ContextualTask[];
  unscheduledTotalCount: number;
  milestones: CalendarMilestoneRef[];
  projects: Array<{
    id: string;
    name: string;
    color: ProjectColor;
    status: ProjectStatus;
  }>;
  members: Array<{
    userId: string;
    name: string;
    email: string;
    avatarUrl: string | null;
  }>;
  availableStatuses: string[];
}

export interface ProjectListTask extends BoardTask {
  columnName: string;
  columnPosition: number;
  isDoneColumn: boolean;
}

export interface ProjectTaskListResponse {
  project: ProjectBoardData['project'];
  columns: BoardColumn[];
  labels: ProjectLabel[];
  members: ProjectMember[];
  tasks: ProjectListTask[];
  pagination: PaginationMeta;
  permissions: {
    canEditProject: boolean;
    canModifyTasks: boolean;
  };
}

export interface GlobalSearchResponse {
  projects: Array<{
    id: string;
    name: string;
    description: string | null;
    color: ProjectColor;
    status: ProjectStatus;
  }>;
  tasks: Array<{
    id: string;
    taskNumber: number;
    title: string;
    priority: TaskPriority;
    dueDate: string | null;
    projectId: string;
    projectName: string;
    projectColor: ProjectColor;
    columnName: string;
    isDoneColumn: boolean;
  }>;
  members: Array<{
    userId: string;
    name: string;
    email: string;
    avatarUrl: string | null;
    role: WorkspaceRole;
  }>;
}

export interface WorkspaceAnalyticsResponse {
  dateRange: {
    preset: '7d' | '30d' | '90d' | 'custom';
    startKey: string;
    endKey: string;
    dayCount: number;
  };
  summary: {
    totalProjects: number;
    activeProjects: number;
    totalTasks: number;
    completedTasks: number;
    inProgressTasks: number;
    overdueTasks: number;
    tasksDueSoon: number;
    completionPercent: number | null;
  };
  projectProgress: Array<{
    id: string;
    name: string;
    color: ProjectColor;
    status: ProjectStatus;
    dueDate: string | null;
    totalTasks: number;
    completedTasks: number;
    remainingTasks: number;
    completionPercent: number | null;
    overdueTasks: number;
  }>;
  statusDistribution: Array<{
    label: string;
    isDone: boolean;
    count: number;
  }>;
  priorityDistribution: Array<{
    priority: TaskPriority;
    count: number;
  }>;
  completionSeries: {
    granularity: 'day' | 'week';
    points: Array<{
      dateKey: string;
      label: string;
      count: number;
    }>;
  };
  overdueByPriority: Record<TaskPriority, number>;
  recentlyCompleted: ContextualTask[];
  dependencyInsights: {
    blockedTasks: Array<ContextualTask & { openBlockersCount: number }>;
    blockingTasks: Array<ContextualTask & { openBlockingCount: number }>;
  };
}

export interface TeamWorkloadMember {
  userId: string;
  name: string;
  email: string;
  avatarUrl: string | null;
  role: WorkspaceRole;
  assignedActive: number;
  completed: number;
  overdueAssigned: number;
  highPriorityActive: number;
}

export interface TeamWorkloadResponse {
  dateRange: {
    preset: string;
    startKey: string;
    endKey: string;
  } | null;
  projects: Array<{
    id: string;
    name: string;
    color: ProjectColor;
  }>;
  unassignedActiveCount: number;
  members: TeamWorkloadMember[];
}

export interface ProjectMilestone {
  id: string;
  projectId: string;
  title: string;
  description: string | null;
  targetDate: string;
  isCompleted: boolean;
  completedAt: string | null;
  createdById: string | null;
  createdByName: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface TimelineTask extends BoardTask {
  columnName: string;
  isDoneColumn: boolean;
}

export interface ProjectTimelineResponse {
  project: ProjectBoardData['project'];
  milestones: ProjectMilestone[];
  tasks: TimelineTask[];
  columns: BoardColumn[];
  permissions: {
    canManageMilestones: boolean;
    canModifyTasks: boolean;
  };
}


