import {
  ChevronLeft,
  ChevronRight,
  LogIn,
  LogOut,
  Monitor,
  Moon,
  Settings,
  Sun,
  UserPlus,
  X,
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../hooks/useToast';
import { useTheme } from '../../theme/ThemeProvider';
import type { ThemeMode } from '../../types';
import { cn } from '../../utils/cn';
import { SYSTEM_NAV_ROUTES, WORKSPACE_NAV_ROUTES } from '../../utils/routes';
import {
  Avatar,
  BrandMark,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
  Tooltip,
} from '../ui';
import { WorkspaceSwitcher } from '../workspace/WorkspaceSwitcher';
import { SidebarNavItem } from './SidebarNavItem';

interface SidebarProps {
  collapsed: boolean;
  onToggleCollapse: () => void;
  mobileOpen?: boolean;
  onCloseMobile?: () => void;
  isMobileDrawer?: boolean;
}

const THEME_MODES: Array<{ value: ThemeMode; label: string; icon: typeof Sun }> = [
  { value: 'light', label: 'Light', icon: Sun },
  { value: 'dark', label: 'Dark', icon: Moon },
  { value: 'system', label: 'System', icon: Monitor },
];

export function Sidebar({
  collapsed,
  onToggleCollapse,
  onCloseMobile,
  isMobileDrawer = false,
}: SidebarProps) {
  const navigate = useNavigate();
  const { user, logout } = useAuth();
  const { showToast } = useToast();
  const { theme, resolvedTheme, setTheme } = useTheme();
  const isCollapsed = !isMobileDrawer && collapsed;
  const ActiveThemeIcon = resolvedTheme === 'dark' ? Moon : Sun;

  const initials = user
    ? user.name
        .split(' ')
        .map((part) => part[0])
        .join('')
        .slice(0, 2)
    : undefined;

  const handleLogout = async () => {
    try {
      await logout();
      onCloseMobile?.();
      showToast({
        title: 'Signed out',
        description: 'You have been signed out of Taskora.',
        variant: 'info',
      });
      navigate('/login');
    } catch {
      showToast({
        title: 'Could not sign out',
        description: 'Please try again.',
        variant: 'error',
      });
    }
  };

  return (
    <aside
      aria-label="Workspace navigation"
      className={cn(
        'flex h-full flex-col border-r border-line bg-surface shrink-0',
        isMobileDrawer ? 'w-[272px]' : isCollapsed ? 'w-[72px]' : 'w-[248px]',
        'transition-[width] duration-200 ease-out',
      )}
    >
      {/* Brand Header */}
      <div
        className={cn(
          'flex h-16 shrink-0 items-center border-b border-line',
          isCollapsed ? 'justify-center px-2' : 'justify-between px-4',
        )}
      >
        <button
          type="button"
          onClick={() => {
            navigate('/dashboard');
            onCloseMobile?.();
          }}
          aria-label="Go to Taskora overview"
          className="flex min-w-0 items-center rounded-[10px] py-1 text-left cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
        >
          <BrandMark compact={isCollapsed} showTagline={!isCollapsed} />
        </button>

        {isMobileDrawer ? (
          <button
            type="button"
            onClick={onCloseMobile}
            aria-label="Close navigation menu"
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] text-ink-secondary hover:bg-hover hover:text-ink transition-colors cursor-pointer"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        ) : !isCollapsed ? (
          <Tooltip content="Collapse sidebar" side="right">
            <button
              type="button"
              onClick={onToggleCollapse}
              aria-label="Collapse sidebar"
              className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-[8px] text-ink-secondary hover:bg-hover hover:text-ink transition-colors cursor-pointer"
            >
              <ChevronLeft className="h-4 w-4" aria-hidden="true" />
            </button>
          </Tooltip>
        ) : null}
      </div>

      {/* Main Navigation */}
      <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-4">
        {isCollapsed && !isMobileDrawer && (
          <div className="flex justify-center pb-1">
            <Tooltip content="Expand sidebar" side="right">
              <button
                type="button"
                onClick={onToggleCollapse}
                aria-label="Expand sidebar"
                className="inline-flex h-9 w-10 items-center justify-center rounded-[10px] border border-line bg-canvas text-ink-secondary hover:bg-hover hover:text-ink transition-colors cursor-pointer"
              >
                <ChevronRight className="h-4 w-4" aria-hidden="true" />
              </button>
            </Tooltip>
          </div>
        )}

        {user && (
          <div className="pb-1">
            <WorkspaceSwitcher collapsed={isCollapsed} />
          </div>
        )}

        <div>
          {!isCollapsed && (
            <div className="mb-2 px-3 text-[12px] font-medium text-ink-secondary">Workspace</div>
          )}
          <div className="space-y-1">
            {WORKSPACE_NAV_ROUTES.map((route) => (
              <SidebarNavItem
                key={route.path}
                route={route}
                collapsed={isCollapsed}
                onNavigate={onCloseMobile}
              />
            ))}
          </div>
        </div>
      </nav>

      {/* Bottom Controls */}
      <div className="border-t border-line px-3 py-3 space-y-1">
        {SYSTEM_NAV_ROUTES.map((route) => (
          <SidebarNavItem
            key={route.path}
            route={route}
            collapsed={isCollapsed}
            onNavigate={onCloseMobile}
          />
        ))}

        {/* Theme Preference Control */}
        <DropdownMenu className="w-full">
          <DropdownMenuTrigger>
            {(triggerProps) => {
              const btn = (
                <button
                  type="button"
                  onClick={triggerProps.toggle}
                  aria-label="Theme preferences"
                  aria-expanded={triggerProps['aria-expanded']}
                  aria-haspopup={triggerProps['aria-haspopup']}
                  aria-controls={triggerProps['aria-controls']}
                  className={cn(
                    'flex items-center gap-3 rounded-[10px] text-[14px] font-medium text-ink-secondary hover:bg-hover hover:text-ink transition-colors cursor-pointer',
                    isCollapsed ? 'h-10 w-10 justify-center mx-auto px-0' : 'h-10 px-3 w-full',
                  )}
                >
                  <ActiveThemeIcon className="h-[18px] w-[18px] shrink-0" aria-hidden="true" />
                  {!isCollapsed && (
                    <>
                      <span className="truncate flex-1 text-left">Theme</span>
                      <span className="text-[12px] text-ink-secondary capitalize shrink-0">
                        {theme}
                      </span>
                    </>
                  )}
                </button>
              );

              return isCollapsed ? (
                <Tooltip content={`Theme (${theme})`} side="right" className="w-full justify-center">
                  {btn}
                </Tooltip>
              ) : (
                btn
              );
            }}
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start" side="top" className="min-w-[180px]">
            <DropdownMenuLabel>Appearance</DropdownMenuLabel>
            {THEME_MODES.map((mode) => {
              const Icon = mode.icon;
              return (
                <DropdownMenuItem
                  key={mode.value}
                  active={theme === mode.value}
                  icon={<Icon className="h-4 w-4" aria-hidden="true" />}
                  onClick={() => setTheme(mode.value)}
                >
                  {mode.label}
                </DropdownMenuItem>
              );
            })}
          </DropdownMenuContent>
        </DropdownMenu>

        {/* User Profile Area */}
        <div className="pt-2 mt-1 border-t border-line">
          <DropdownMenu className="w-full">
            <DropdownMenuTrigger>
              {(triggerProps) => (
                <button
                  type="button"
                  onClick={triggerProps.toggle}
                  aria-label="Account menu"
                  aria-expanded={triggerProps['aria-expanded']}
                  aria-haspopup={triggerProps['aria-haspopup']}
                  aria-controls={triggerProps['aria-controls']}
                  className={cn(
                    'flex items-center gap-2.5 rounded-[10px] hover:bg-hover transition-colors cursor-pointer',
                    isCollapsed
                      ? 'h-11 w-10 justify-center mx-auto px-0'
                      : 'w-full px-2 py-2 text-left',
                  )}
                >
                  <Avatar
                    size="sm"
                    src={user?.avatarUrl ?? undefined}
                    initials={initials}
                    alt={user ? user.name : 'Guest session'}
                  />
                  {!isCollapsed && (
                    <div className="min-w-0 flex-1 leading-tight">
                      <div className="truncate text-[13px] font-medium text-ink">
                        {user ? user.name : 'Guest workspace'}
                      </div>
                      <div className="truncate text-[12px] text-ink-secondary">
                        {user ? user.email : 'Not signed in'}
                      </div>
                    </div>
                  )}
                </button>
              )}
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start" side="top" className="min-w-[224px]">
              {user ? (
                <>
                  <DropdownMenuLabel>
                    <div className="truncate text-[13px] font-medium text-ink">{user.name}</div>
                    <div className="truncate text-[12px] font-normal text-ink-secondary mt-0.5">
                      {user.email}
                    </div>
                  </DropdownMenuLabel>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem
                    icon={<Settings className="h-4 w-4" aria-hidden="true" />}
                    onClick={() => {
                      navigate('/settings');
                      onCloseMobile?.();
                    }}
                  >
                    Profile & settings
                  </DropdownMenuItem>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem
                    danger
                    icon={<LogOut className="h-4 w-4" aria-hidden="true" />}
                    onClick={() => void handleLogout()}
                  >
                    Sign out
                  </DropdownMenuItem>
                </>
              ) : (
                <>
                  <DropdownMenuLabel>
                    <div className="text-[13px] font-medium text-ink">Guest workspace</div>
                    <div className="text-[12px] font-normal text-ink-secondary mt-0.5">
                      Sign in to access your team
                    </div>
                  </DropdownMenuLabel>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem
                    icon={<LogIn className="h-4 w-4" aria-hidden="true" />}
                    onClick={() => {
                      navigate('/login');
                      onCloseMobile?.();
                    }}
                  >
                    Sign in
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    icon={<UserPlus className="h-4 w-4" aria-hidden="true" />}
                    onClick={() => {
                      navigate('/signup');
                      onCloseMobile?.();
                    }}
                  >
                    Create account
                  </DropdownMenuItem>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem
                    icon={<Settings className="h-4 w-4" aria-hidden="true" />}
                    onClick={() => {
                      navigate('/settings');
                      onCloseMobile?.();
                    }}
                  >
                    Settings
                  </DropdownMenuItem>
                </>
              )}
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>
    </aside>
  );
}
