import type { RouteMeta } from '../types';

export const APP_ROUTES: RouteMeta[] = [
  {
    path: '/dashboard',
    label: 'Overview',
    title: 'Overview',
    description: 'Your workspace home for projects, tasks, and team updates.',
    group: 'workspace',
    icon: 'layout-dashboard',
    keywords: ['home', 'overview', 'dashboard', 'workspace', 'summary'],
  },
  {
    path: '/projects',
    label: 'Projects',
    title: 'Projects',
    description: 'Organize initiatives, milestones, and shared team boards.',
    group: 'workspace',
    icon: 'folder-kanban',
    keywords: ['projects', 'boards', 'kanban', 'initiatives'],
  },
  {
    path: '/my-tasks',
    label: 'My Tasks',
    title: 'My Tasks',
    description: 'Keep track of work assigned to you across your workspace.',
    group: 'workspace',
    icon: 'check-square',
    keywords: ['tasks', 'todo', 'assigned', 'work', 'checklist'],
  },
  {
    path: '/calendar',
    label: 'Calendar',
    title: 'Calendar',
    description: 'View upcoming deadlines, schedules, and key dates.',
    group: 'workspace',
    icon: 'calendar',
    keywords: ['calendar', 'schedule', 'dates', 'deadlines', 'month'],
  },
  {
    path: '/team',
    label: 'Team',
    title: 'Team',
    description: 'Manage workspace members, roles, and invitations.',
    group: 'workspace',
    icon: 'users',
    keywords: ['team', 'members', 'people', 'invite', 'roles'],
  },
  {
    path: '/activity',
    label: 'Activity',
    title: 'Activity',
    description: 'Follow recent workspace updates and collaboration history.',
    group: 'workspace',
    icon: 'activity',
    keywords: ['activity', 'feed', 'updates', 'history', 'notifications'],
  },
  {
    path: '/settings',
    label: 'Settings',
    title: 'Settings',
    description: 'Manage appearance, navigation, and workspace preferences.',
    group: 'system',
    icon: 'settings',
    keywords: ['settings', 'preferences', 'theme', 'dark mode', 'appearance', 'account'],
  },
  {
    path: '/login',
    label: 'Sign in',
    title: 'Sign in',
    description: 'Sign in to your Taskora workspace.',
    group: 'auth',
    icon: 'log-in',
    keywords: ['login', 'sign in', 'auth', 'account'],
  },
  {
    path: '/signup',
    label: 'Create account',
    title: 'Create account',
    description: 'Create your Taskora account to start collaborating.',
    group: 'auth',
    icon: 'user-plus',
    keywords: ['signup', 'sign up', 'register', 'create account'],
  },
  {
    path: '/forgot-password',
    label: 'Forgot password',
    title: 'Forgot password',
    description: 'Request instructions to reset your password.',
    group: 'auth',
    icon: 'key-round',
    keywords: ['forgot', 'reset', 'password', 'recovery'],
  },
  {
    path: '/reset-password',
    label: 'Reset password',
    title: 'Reset password',
    description: 'Choose a new password for your Taskora account.',
    group: 'auth',
    icon: 'key-round',
    keywords: ['reset', 'password', 'recovery'],
  },
  {
    path: '/verify-email',
    label: 'Verify email',
    title: 'Verify email',
    description: 'Confirm your email address for Taskora.',
    group: 'auth',
    icon: 'check-square',
    keywords: ['verify', 'email', 'confirm'],
  },
  {
    path: '/accept-invite',
    label: 'Accept invitation',
    title: 'Accept invitation',
    description: 'Join a Taskora workspace using your invitation link.',
    group: 'auth',
    icon: 'users',
    keywords: ['invite', 'invitation', 'join', 'workspace'],
  },
];

export const WORKSPACE_NAV_ROUTES = APP_ROUTES.filter((route) => route.group === 'workspace');
export const SYSTEM_NAV_ROUTES = APP_ROUTES.filter((route) => route.group === 'system');
export const AUTH_ROUTES = APP_ROUTES.filter((route) => route.group === 'auth');

export function getRouteMeta(pathname: string): RouteMeta | undefined {
  const normalized = pathname === '/' ? '/dashboard' : pathname.replace(/\/+$/, '');
  const exact = APP_ROUTES.find((route) => route.path === normalized);
  if (exact) return exact;
  if (/^\/projects\/[^/]+\/board$/.test(normalized)) {
    return {
      path: normalized,
      label: 'Board',
      title: 'Kanban board',
      description: 'Organize tasks across workflow columns.',
      group: 'workspace',
      icon: 'folder-kanban',
      keywords: ['board', 'kanban', 'tasks'],
    };
  }
  if (/^\/projects\/[^/]+\/list$/.test(normalized)) {
    return {
      path: normalized,
      label: 'List',
      title: 'Task list',
      description: 'Sort, filter, and manage project tasks in a structured table.',
      group: 'workspace',
      icon: 'check-square',
      keywords: ['list', 'table', 'tasks'],
    };
  }
  if (/^\/projects\/[^/]+\/timeline$/.test(normalized)) {
    return {
      path: normalized,
      label: 'Timeline',
      title: 'Timeline & milestones',
      description: 'Track project milestones, schedules, and task timelines.',
      group: 'workspace',
      icon: 'calendar',
      keywords: ['timeline', 'milestones', 'schedule'],
    };
  }
  if (/^\/projects\/[^/]+$/.test(normalized)) {
    return APP_ROUTES.find((route) => route.path === '/projects');
  }
  return undefined;
}

export interface BreadcrumbSegment {
  label: string;
  to?: string;
}

export function getBreadcrumbTrail(pathname: string): BreadcrumbSegment[] {
  const normalized = pathname === '/' ? '/dashboard' : pathname.replace(/\/+$/, '');

  const projectSubMatch = normalized.match(/^\/projects\/([^/]+)\/(board|list|timeline)$/);
  if (projectSubMatch) {
    const [, projectId, section] = projectSubMatch;
    const sectionLabel =
      section === 'board'
        ? 'Kanban board'
        : section === 'list'
          ? 'Task list'
          : 'Timeline';
    return [
      { label: 'Projects', to: '/projects' },
      { label: 'Overview', to: `/projects/${projectId}` },
      { label: sectionLabel },
    ];
  }

  const projectOverviewMatch = normalized.match(/^\/projects\/([^/]+)$/);
  if (projectOverviewMatch) {
    return [
      { label: 'Projects', to: '/projects' },
      { label: 'Project overview' },
    ];
  }

  const exact = APP_ROUTES.find((route) => route.path === normalized);
  if (exact) {
    return [{ label: exact.title }];
  }

  return [{ label: 'Page not found' }];
}

export function filterRoutesByQuery(routes: RouteMeta[], query: string): RouteMeta[] {
  const needle = query.trim().toLowerCase();
  if (!needle) return routes;

  return routes.filter((route) => {
    if (route.label.toLowerCase().includes(needle)) return true;
    if (route.description.toLowerCase().includes(needle)) return true;
    if (route.path.toLowerCase().includes(needle)) return true;
    return route.keywords.some((keyword) => keyword.toLowerCase().includes(needle));
  });
}

export interface CalendarDayCell {
  date: Date;
  isoKey: string;
  dayOfMonth: number;
  inCurrentMonth: boolean;
  isToday: boolean;
}

export function buildMonthGrid(year: number, monthIndex: number, today: Date = new Date()): CalendarDayCell[] {
  const firstOfMonth = new Date(year, monthIndex, 1);
  const startDayOfWeek = firstOfMonth.getDay(); // 0 (Sun) - 6 (Sat)
  const gridStart = new Date(year, monthIndex, 1 - startDayOfWeek);

  const todayKey = formatDateKey(today);
  const cells: CalendarDayCell[] = [];

  for (let i = 0; i < 42; i += 1) {
    const cellDate = new Date(gridStart.getFullYear(), gridStart.getMonth(), gridStart.getDate() + i);
    const isoKey = formatDateKey(cellDate);
    cells.push({
      date: cellDate,
      isoKey,
      dayOfMonth: cellDate.getDate(),
      inCurrentMonth: cellDate.getMonth() === monthIndex,
      isToday: isoKey === todayKey,
    });
  }

  return cells;
}

export function formatDateKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function formatMonthYear(year: number, monthIndex: number): string {
  return new Intl.DateTimeFormat('en-US', {
    month: 'long',
    year: 'numeric',
  }).format(new Date(year, monthIndex, 1));
}
