import { NavLink } from 'react-router-dom';
import type { RouteMeta } from '../../types';
import { cn } from '../../utils/cn';
import { RouteIcon } from '../ui/RouteIcon';
import { Tooltip } from '../ui/Tooltip';

interface SidebarNavItemProps {
  route: RouteMeta;
  collapsed?: boolean;
  onNavigate?: () => void;
}

export function SidebarNavItem({ route, collapsed = false, onNavigate }: SidebarNavItemProps) {
  const link = (
    <NavLink
      to={route.path}
      onClick={onNavigate}
      aria-label={collapsed ? route.label : undefined}
      className={({ isActive }) =>
        cn(
          'group flex items-center gap-3 rounded-[10px] text-[14px] font-medium whitespace-nowrap',
          'transition-colors duration-150',
          'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus',
          collapsed ? 'h-10 w-10 justify-center mx-auto px-0' : 'h-10 px-3 w-full',
          isActive
            ? 'bg-primary-soft text-primary-soft-fg'
            : 'text-ink-secondary hover:bg-hover hover:text-ink',
        )
      }
    >
      {({ isActive }) => (
        <>
          <RouteIcon
            name={route.icon}
            className={cn(
              'h-[18px] w-[18px] shrink-0 transition-colors',
              isActive ? 'text-primary' : 'text-ink-secondary group-hover:text-ink',
            )}
          />
          {!collapsed && <span className="truncate">{route.label}</span>}
        </>
      )}
    </NavLink>
  );

  if (collapsed) {
    return (
      <Tooltip content={route.label} side="right" className="w-full justify-center">
        {link}
      </Tooltip>
    );
  }

  return link;
}
