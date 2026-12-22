import { Building2, Check, ChevronsUpDown, Plus } from 'lucide-react';
import { useState } from 'react';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../hooks/useToast';
import { ApiError } from '../../lib/api';
import { cn } from '../../utils/cn';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
  Tooltip,
} from '../ui';
import { CreateWorkspaceDialog } from './CreateWorkspaceDialog';

function getWorkspaceInitials(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'WS';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
}

export function WorkspaceSwitcher({ collapsed = false }: { collapsed?: boolean }) {
  const { user, workspaces, activeWorkspace, switchWorkspace } = useAuth();
  const { showToast } = useToast();
  const [createOpen, setCreateOpen] = useState(false);

  if (!user) return null;

  const handleSwitch = async (workspaceId: string, workspaceName: string) => {
    if (workspaceId === activeWorkspace?.id) return;
    try {
      await switchWorkspace(workspaceId);
      showToast({
        title: 'Switched workspace',
        description: `Now viewing ${workspaceName}.`,
        variant: 'info',
      });
    } catch (err) {
      showToast({
        title: 'Could not switch workspace',
        description: err instanceof ApiError ? err.message : 'Please try again.',
        variant: 'error',
      });
    }
  };

  const label = activeWorkspace ? activeWorkspace.name : 'Create workspace';

  return (
    <>
      <DropdownMenu className="w-full">
        <DropdownMenuTrigger>
          {(triggerProps) => {
            const button = (
              <button
                type="button"
                onClick={triggerProps.toggle}
                aria-label="Switch workspace"
                aria-expanded={triggerProps['aria-expanded']}
                aria-haspopup={triggerProps['aria-haspopup']}
                aria-controls={triggerProps['aria-controls']}
                className={cn(
                  'flex items-center gap-2.5 rounded-[10px] border border-line bg-canvas text-left hover:bg-hover transition-colors cursor-pointer',
                  collapsed ? 'h-10 w-10 justify-center mx-auto px-0' : 'w-full px-2.5 py-2',
                )}
              >
                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-[6px] bg-primary-soft text-primary-soft-fg text-[11px] font-semibold">
                  {activeWorkspace ? (
                    getWorkspaceInitials(activeWorkspace.name)
                  ) : (
                    <Building2 className="h-3.5 w-3.5" aria-hidden="true" />
                  )}
                </span>
                {!collapsed && (
                  <>
                    <span className="min-w-0 flex-1 truncate text-[13px] font-medium text-ink">
                      {label}
                    </span>
                    <ChevronsUpDown
                      className="h-3.5 w-3.5 shrink-0 text-ink-secondary"
                      aria-hidden="true"
                    />
                  </>
                )}
              </button>
            );

            return collapsed ? (
              <Tooltip content={label} side="right" className="w-full justify-center">
                {button}
              </Tooltip>
            ) : (
              button
            );
          }}
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start" className="min-w-[232px]">
          <DropdownMenuLabel>Your workspaces</DropdownMenuLabel>
          {workspaces.length === 0 ? (
            <div className="px-2.5 py-2 text-[12px] text-ink-secondary">
              No workspaces created yet.
            </div>
          ) : (
            workspaces.map((ws) => {
              const isActive = ws.id === activeWorkspace?.id;
              return (
                <DropdownMenuItem
                  key={ws.id}
                  active={isActive}
                  icon={
                    isActive ? (
                      <Check className="h-4 w-4 text-primary" aria-hidden="true" />
                    ) : (
                      <Building2 className="h-4 w-4" aria-hidden="true" />
                    )
                  }
                  onClick={() => void handleSwitch(ws.id, ws.name)}
                >
                  <div className="flex items-center justify-between gap-2 min-w-0">
                    <span className="truncate">{ws.name}</span>
                    <span className="text-[11px] capitalize text-ink-secondary shrink-0">
                      {ws.role}
                    </span>
                  </div>
                </DropdownMenuItem>
              );
            })
          )}
          <DropdownMenuSeparator />
          <DropdownMenuItem
            icon={<Plus className="h-4 w-4" aria-hidden="true" />}
            onClick={() => setCreateOpen(true)}
          >
            Create workspace
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      <CreateWorkspaceDialog open={createOpen} onClose={() => setCreateOpen(false)} />
    </>
  );
}
