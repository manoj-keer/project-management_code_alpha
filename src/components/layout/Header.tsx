import {
  Bell,
  BellOff,
  ChevronRight,
  Keyboard,
  LogIn,
  LogOut,
  Menu,
  Search,
  Settings,
  UserPlus,
} from 'lucide-react';
import { Fragment } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../hooks/useToast';
import { getBreadcrumbTrail } from '../../utils/routes';
import {
  Avatar,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
  ThemeSwitcher,
} from '../ui';

interface HeaderProps {
  onOpenMobileMenu: () => void;
  onOpenSearch: () => void;
  onOpenShortcuts: () => void;
}

export function Header({ onOpenMobileMenu, onOpenSearch, onOpenShortcuts }: HeaderProps) {
  const location = useLocation();
  const navigate = useNavigate();
  const { user, activeWorkspace, logout } = useAuth();
  const { showToast } = useToast();
  const breadcrumbs = getBreadcrumbTrail(location.pathname);
  const currentBreadcrumb = breadcrumbs[breadcrumbs.length - 1]?.label ?? 'Page not found';
  const rootLabel = activeWorkspace?.name || 'Taskora';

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
    <header className="sticky top-0 z-30 flex h-16 shrink-0 items-center justify-between gap-4 border-b border-line bg-surface/95 backdrop-blur-sm px-4 sm:px-6 lg:px-8">
      {/* Left: Mobile Menu + Contextual Breadcrumb */}
      <div className="flex min-w-0 items-center gap-3">
        <button
          type="button"
          onClick={onOpenMobileMenu}
          aria-label="Open navigation menu"
          className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-[10px] border border-line text-ink hover:bg-hover transition-colors lg:hidden cursor-pointer"
        >
          <Menu className="h-[18px] w-[18px]" aria-hidden="true" />
        </button>

        <nav aria-label="Breadcrumb" className="flex min-w-0 items-center gap-1.5 text-[14px]">
          <Link
            to="/dashboard"
            className="hidden sm:inline truncate max-w-[160px] text-ink-secondary hover:text-ink transition-colors whitespace-nowrap rounded-[4px]"
          >
            {rootLabel}
          </Link>
          {breadcrumbs.map((segment, index) => {
            const isLast = index === breadcrumbs.length - 1;
            return (
              <Fragment key={`${segment.label}-${index}`}>
                <ChevronRight
                  className={
                    isLast
                      ? 'hidden sm:inline h-3.5 w-3.5 shrink-0 text-ink-secondary/70'
                      : 'hidden md:inline h-3.5 w-3.5 shrink-0 text-ink-secondary/70'
                  }
                  aria-hidden="true"
                />
                {segment.to && !isLast ? (
                  <Link
                    to={segment.to}
                    className="hidden md:inline truncate max-w-[140px] text-ink-secondary hover:text-ink transition-colors whitespace-nowrap rounded-[4px]"
                  >
                    {segment.label}
                  </Link>
                ) : (
                  <span
                    className="truncate font-display font-semibold text-ink"
                    aria-current={isLast ? 'page' : undefined}
                  >
                    {isLast ? currentBreadcrumb : segment.label}
                  </span>
                )}
              </Fragment>
            );
          })}
        </nav>
      </div>

      {/* Right: Search, Notifications, Theme, Profile */}
      <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
        <button
          type="button"
          onClick={onOpenSearch}
          aria-label="Search workspace"
          className="inline-flex h-10 items-center gap-2.5 rounded-[10px] border border-line bg-canvas px-3 text-[13px] text-ink-secondary hover:border-line-strong hover:text-ink transition-colors cursor-pointer sm:w-52 md:w-64 justify-between"
        >
          <span className="flex items-center gap-2 min-w-0">
            <Search className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span className="hidden sm:inline truncate">Search workspace...</span>
          </span>
          <kbd className="hidden sm:inline-flex items-center rounded-[5px] border border-line bg-surface px-1.5 py-0.5 font-mono text-[11px] text-ink-secondary shrink-0">
            ⌘K
          </kbd>
        </button>

        {/* Notifications Entry Point */}
        <DropdownMenu>
          <DropdownMenuTrigger>
            {(triggerProps) => (
              <button
                type="button"
                onClick={triggerProps.toggle}
                aria-label="Notifications"
                aria-expanded={triggerProps['aria-expanded']}
                aria-haspopup={triggerProps['aria-haspopup']}
                aria-controls={triggerProps['aria-controls']}
                className="inline-flex h-10 w-10 items-center justify-center rounded-[10px] border border-transparent text-ink-secondary hover:border-line hover:bg-hover hover:text-ink transition-colors cursor-pointer"
              >
                <Bell className="h-[18px] w-[18px]" aria-hidden="true" />
              </button>
            )}
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-[300px] sm:w-[320px] p-0 overflow-hidden">
            <div className="flex items-center justify-between border-b border-line px-4 py-3">
              <span className="font-display text-[14px] font-semibold text-ink">Notifications</span>
            </div>
            <div className="flex flex-col items-center justify-center px-6 py-9 text-center">
              <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-[10px] bg-subtle text-ink-secondary">
                <BellOff className="h-4 w-4" aria-hidden="true" />
              </div>
              <p className="text-[14px] font-medium text-ink">You&apos;re all caught up!</p>
              <p className="mt-1 text-[12px] leading-5 text-ink-secondary">
                Updates about projects, mentions, and due dates will appear here.
              </p>
            </div>
          </DropdownMenuContent>
        </DropdownMenu>

        <ThemeSwitcher variant="dropdown" />

        {/* Profile Menu */}
        <DropdownMenu>
          <DropdownMenuTrigger>
            {(triggerProps) => (
              <button
                type="button"
                onClick={triggerProps.toggle}
                aria-label="User profile menu"
                aria-expanded={triggerProps['aria-expanded']}
                aria-haspopup={triggerProps['aria-haspopup']}
                aria-controls={triggerProps['aria-controls']}
                className="inline-flex h-10 items-center gap-2 rounded-[10px] px-1.5 hover:bg-hover transition-colors cursor-pointer"
              >
                <Avatar
                  size="sm"
                  src={user?.avatarUrl ?? undefined}
                  initials={initials}
                  alt={user ? user.name : 'Guest account'}
                />
              </button>
            )}
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="min-w-[228px]">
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
                  onClick={() => navigate('/settings')}
                >
                  Profile & settings
                </DropdownMenuItem>
                <DropdownMenuItem
                  icon={<Keyboard className="h-4 w-4" aria-hidden="true" />}
                  onClick={onOpenShortcuts}
                >
                  Keyboard shortcuts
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
                  <div className="text-[13px] font-medium text-ink">Not signed in</div>
                  <div className="text-[12px] font-normal text-ink-secondary mt-0.5">
                    Guest view
                  </div>
                </DropdownMenuLabel>
                <DropdownMenuSeparator />
                <DropdownMenuItem
                  icon={<LogIn className="h-4 w-4" aria-hidden="true" />}
                  onClick={() => navigate('/login')}
                >
                  Sign in
                </DropdownMenuItem>
                <DropdownMenuItem
                  icon={<UserPlus className="h-4 w-4" aria-hidden="true" />}
                  onClick={() => navigate('/signup')}
                >
                  Create account
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem
                  icon={<Settings className="h-4 w-4" aria-hidden="true" />}
                  onClick={() => navigate('/settings')}
                >
                  Settings
                </DropdownMenuItem>
                <DropdownMenuItem
                  icon={<Keyboard className="h-4 w-4" aria-hidden="true" />}
                  onClick={onOpenShortcuts}
                >
                  Keyboard shortcuts
                </DropdownMenuItem>
              </>
            )}
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </header>
  );
}
