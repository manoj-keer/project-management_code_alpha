import {
  Activity,
  Calendar,
  CheckSquare,
  FolderKanban,
  KeyRound,
  LayoutDashboard,
  LogIn,
  Settings,
  UserPlus,
  Users,
} from 'lucide-react';
import type { RouteIconName } from '../../types';

interface RouteIconProps {
  name: RouteIconName;
  className?: string;
}

export function RouteIcon({ name, className }: RouteIconProps) {
  switch (name) {
    case 'layout-dashboard':
      return <LayoutDashboard className={className} aria-hidden="true" />;
    case 'folder-kanban':
      return <FolderKanban className={className} aria-hidden="true" />;
    case 'check-square':
      return <CheckSquare className={className} aria-hidden="true" />;
    case 'calendar':
      return <Calendar className={className} aria-hidden="true" />;
    case 'users':
      return <Users className={className} aria-hidden="true" />;
    case 'activity':
      return <Activity className={className} aria-hidden="true" />;
    case 'settings':
      return <Settings className={className} aria-hidden="true" />;
    case 'log-in':
      return <LogIn className={className} aria-hidden="true" />;
    case 'user-plus':
      return <UserPlus className={className} aria-hidden="true" />;
    case 'key-round':
      return <KeyRound className={className} aria-hidden="true" />;
    default:
      return <LayoutDashboard className={className} aria-hidden="true" />;
  }
}
