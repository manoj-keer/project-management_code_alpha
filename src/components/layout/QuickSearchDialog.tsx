import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  CheckSquare,
  FolderKanban,
  Loader2,
  Monitor,
  Moon,
  Search,
  Sun,
  Users,
  X,
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { ApiError, apiFetch } from '../../lib/api';
import { useTheme } from '../../theme/ThemeProvider';
import type { GlobalSearchResponse } from '../../types';
import { cn } from '../../utils/cn';
import { PROJECT_COLOR_META } from '../../utils/projects';
import { APP_ROUTES, filterRoutesByQuery } from '../../utils/routes';
import { TASK_PRIORITY_META } from '../../utils/tasks';
import { Dialog, RouteIcon } from '../ui';

interface QuickSearchDialogProps {
  open: boolean;
  onClose: () => void;
}

type SearchGroup = 'Tasks' | 'Projects' | 'Team members' | 'Pages' | 'Appearance' | 'Account';

interface CommandItem {
  id: string;
  label: string;
  description: string;
  badgeText?: string;
  group: SearchGroup;
  icon: React.ReactNode;
  onSelect: () => void;
}

export function QuickSearchDialog({ open, onClose }: QuickSearchDialogProps) {
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const [remoteResults, setRemoteResults] = useState<GlobalSearchResponse | null>(null);
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);

  const inputRef = useRef<HTMLInputElement>(null);
  const navigate = useNavigate();
  const { setTheme } = useTheme();
  const { user, activeWorkspace } = useAuth();

  useEffect(() => {
    if (open) {
      setQuery('');
      setActiveIndex(0);
      setRemoteResults(null);
      setSearchError(null);
      window.setTimeout(() => {
        inputRef.current?.focus();
      }, 10);
    }
  }, [open]);

  // Debounced live search across accessible Projects, Tasks, and Team members
  useEffect(() => {
    const trimmed = query.trim();
    if (!open || !user || !activeWorkspace || trimmed.length === 0) {
      setRemoteResults(null);
      setSearching(false);
      setSearchError(null);
      return;
    }

    let cancelled = false;
    setSearching(true);
    setSearchError(null);

    const timer = window.setTimeout(async () => {
      try {
        const params = new URLSearchParams({
          workspaceId: activeWorkspace.id,
          q: trimmed,
        });
        const data = await apiFetch<GlobalSearchResponse>(`/api/search?${params.toString()}`);
        if (!cancelled) {
          setRemoteResults(data);
        }
      } catch (err) {
        if (!cancelled) {
          setSearchError(err instanceof ApiError ? err.message : 'Search failed.');
          setRemoteResults(null);
        }
      } finally {
        if (!cancelled) {
          setSearching(false);
        }
      }
    }, 220);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [open, query, user, activeWorkspace]);

  const commands = useMemo<CommandItem[]>(() => {
    const items: CommandItem[] = [];

    if (remoteResults) {
      for (const task of remoteResults.tasks) {
        items.push({
          id: `task-${task.id}`,
          label: `#${task.taskNumber} ${task.title}`,
          description: `${task.projectName} · ${task.columnName} · ${TASK_PRIORITY_META[task.priority].label}`,
          group: 'Tasks',
          icon: <CheckSquare className="h-4 w-4" aria-hidden="true" />,
          onSelect: () => {
            navigate(`/projects/${task.projectId}/board?task=${task.id}`);
            onClose();
          },
        });
      }

      for (const project of remoteResults.projects) {
        const colorMeta = PROJECT_COLOR_META[project.color] ?? PROJECT_COLOR_META.indigo;
        items.push({
          id: `project-${project.id}`,
          label: project.name,
          description: project.description || `Project · ${project.status.replace('_', ' ')}`,
          group: 'Projects',
          icon: (
            <span className="relative flex items-center justify-center">
              <FolderKanban className="h-4 w-4" aria-hidden="true" />
              <span
                className={cn(
                  'absolute -right-1 -top-1 h-2 w-2 rounded-full ring-2 ring-surface',
                  colorMeta.dotClass,
                )}
              />
            </span>
          ),
          onSelect: () => {
            navigate(`/projects/${project.id}/board`);
            onClose();
          },
        });
      }

      for (const member of remoteResults.members) {
        items.push({
          id: `member-${member.userId}`,
          label: member.name,
          description: `${member.email} · ${member.role}`,
          group: 'Team members',
          icon: <Users className="h-4 w-4" aria-hidden="true" />,
          onSelect: () => {
            navigate('/team');
            onClose();
          },
        });
      }
    }

    const matchedRoutes = filterRoutesByQuery(APP_ROUTES, query);
    for (const route of matchedRoutes.filter((r) => r.group !== 'auth')) {
      items.push({
        id: `route-${route.path}`,
        label: route.label,
        description: route.description,
        group: 'Pages',
        icon: <RouteIcon name={route.icon} className="h-4 w-4" />,
        onSelect: () => {
          navigate(route.path);
          onClose();
        },
      });
    }

    const needle = query.trim().toLowerCase();
    const allThemeOptions: CommandItem[] = [
      {
        id: 'theme-light',
        label: 'Switch to light theme',
        description: 'Use bright surfaces across the workspace',
        group: 'Appearance',
        icon: <Sun className="h-4 w-4" aria-hidden="true" />,
        onSelect: () => {
          setTheme('light');
          onClose();
        },
      },
      {
        id: 'theme-dark',
        label: 'Switch to dark theme',
        description: 'Use dark slate surfaces for low-light focus',
        group: 'Appearance',
        icon: <Moon className="h-4 w-4" aria-hidden="true" />,
        onSelect: () => {
          setTheme('dark');
          onClose();
        },
      },
      {
        id: 'theme-system',
        label: 'Use system theme',
        description: 'Follow your device appearance setting',
        group: 'Appearance',
        icon: <Monitor className="h-4 w-4" aria-hidden="true" />,
        onSelect: () => {
          setTheme('system');
          onClose();
        },
      },
    ];

    for (const opt of allThemeOptions) {
      if (
        !needle ||
        opt.label.toLowerCase().includes(needle) ||
        opt.description.toLowerCase().includes(needle) ||
        'theme appearance'.includes(needle)
      ) {
        items.push(opt);
      }
    }

    if (!user) {
      for (const route of matchedRoutes.filter((r) => r.group === 'auth')) {
        items.push({
          id: `auth-${route.path}`,
          label: route.label,
          description: route.description,
          group: 'Account',
          icon: <RouteIcon name={route.icon} className="h-4 w-4" />,
          onSelect: () => {
            navigate(route.path);
            onClose();
          },
        });
      }
    }

    return items;
  }, [remoteResults, query, navigate, onClose, setTheme, user]);

  useEffect(() => {
    setActiveIndex(0);
  }, [query, remoteResults]);

  const handleKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (commands.length === 0) return;

    if (event.key === 'ArrowDown') {
      event.preventDefault();
      setActiveIndex((prev) => (prev + 1) % commands.length);
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      setActiveIndex((prev) => (prev - 1 + commands.length) % commands.length);
    } else if (event.key === 'Enter') {
      event.preventDefault();
      commands[activeIndex]?.onSelect();
    }
  };

  const groups: SearchGroup[] = [
    'Tasks',
    'Projects',
    'Team members',
    'Pages',
    'Appearance',
    'Account',
  ];
  let runningIndex = -1;

  return (
    <Dialog open={open} onClose={onClose} title="Global search" hideHeader size="md">
      <div className="flex items-center gap-3 border-b border-line px-4 py-3">
        {searching ? (
          <Loader2 className="h-4 w-4 shrink-0 animate-spin text-primary" aria-hidden="true" />
        ) : (
          <Search className="h-4 w-4 shrink-0 text-ink-secondary" aria-hidden="true" />
        )}
        <input
          ref={inputRef}
          type="text"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          onKeyDown={handleKeyDown}
          placeholder={
            activeWorkspace
              ? `Search tasks, projects, teammates in ${activeWorkspace.name}...`
              : 'Search pages or switch theme...'
          }
          aria-label="Global workspace search"
          className="flex-1 bg-transparent text-[14px] text-ink placeholder:text-ink-secondary focus:outline-none"
        />
        {query.trim().length > 0 && (
          <button
            type="button"
            onClick={() => {
              setQuery('');
              inputRef.current?.focus();
            }}
            aria-label="Clear search"
            className="inline-flex h-6 w-6 items-center justify-center rounded-[6px] text-ink-secondary hover:bg-hover hover:text-ink cursor-pointer"
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        )}
        <kbd className="inline-flex items-center rounded-[5px] border border-line bg-subtle px-1.5 py-0.5 font-mono text-[11px] text-ink-secondary">
          Esc
        </kbd>
      </div>

      <div className="max-h-[400px] overflow-y-auto p-2">
        {searchError && (
          <div
            role="alert"
            className="mx-1 mb-2 flex items-center gap-2 rounded-[8px] border border-danger/30 bg-danger-soft px-3 py-2 text-[12px] text-danger-fg"
          >
            <AlertCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>{searchError}</span>
          </div>
        )}

        {commands.length === 0 ? (
          <div className="px-4 py-10 text-center">
            <p className="text-[14px] font-medium text-ink">
              {searching ? 'Searching workspace...' : 'No matching results'}
            </p>
            <p className="mt-1 text-[13px] text-ink-secondary">
              {searching
                ? 'Checking accessible projects, tasks, and team members.'
                : 'Try searching by task title, #number, project name, or teammate.'}
            </p>
          </div>
        ) : (
          groups.map((groupName) => {
            const groupItems = commands.filter((item) => item.group === groupName);
            if (groupItems.length === 0) return null;

            return (
              <div key={groupName} className="mb-2 last:mb-0">
                <div className="px-2.5 py-1.5 text-[11px] font-semibold uppercase tracking-[0.04em] text-ink-secondary">
                  {groupName}
                </div>
                <div className="space-y-0.5">
                  {groupItems.map((item) => {
                    runningIndex += 1;
                    const itemIdx = runningIndex;
                    const isActive = itemIdx === activeIndex;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onMouseEnter={() => setActiveIndex(itemIdx)}
                        onClick={item.onSelect}
                        className={cn(
                          'flex w-full items-center gap-3 rounded-[9px] px-2.5 py-2 text-left transition-colors cursor-pointer',
                          isActive
                            ? 'bg-primary-soft text-primary-soft-fg'
                            : 'text-ink hover:bg-hover',
                        )}
                      >
                        <span
                          className={cn(
                            'flex h-8 w-8 shrink-0 items-center justify-center rounded-[8px] border border-line bg-surface',
                            isActive ? 'text-primary border-primary/30' : 'text-ink-secondary',
                          )}
                        >
                          {item.icon}
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-[13px] font-medium">
                            {item.label}
                          </span>
                          <span className="block truncate text-[12px] text-ink-secondary">
                            {item.description}
                          </span>
                        </span>
                        <ArrowRight
                          className={cn(
                            'h-3.5 w-3.5 shrink-0 transition-opacity',
                            isActive ? 'opacity-90' : 'opacity-0',
                          )}
                          aria-hidden="true"
                        />
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })
        )}
      </div>

      <div className="flex items-center justify-between border-t border-line bg-canvas/60 px-4 py-2.5 text-[12px] text-ink-secondary">
        <span>Use ↑↓ to navigate</span>
        <span>Press Enter to open</span>
      </div>
    </Dialog>
  );
}
