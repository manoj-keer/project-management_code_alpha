import { Link } from 'react-router-dom';
import { cn } from '../../utils/cn';

interface ProjectViewTabsProps {
  projectId: string;
  activeTab: 'overview' | 'board' | 'list' | 'timeline';
}

export function ProjectViewTabs({ projectId, activeTab }: ProjectViewTabsProps) {
  const tabs: Array<{
    id: ProjectViewTabsProps['activeTab'];
    label: string;
    to: string;
  }> = [
    { id: 'overview', label: 'Overview', to: `/projects/${projectId}` },
    { id: 'board', label: 'Kanban board', to: `/projects/${projectId}/board` },
    { id: 'list', label: 'List', to: `/projects/${projectId}/list` },
    { id: 'timeline', label: 'Timeline', to: `/projects/${projectId}/timeline` },
  ];

  return (
    <nav
      aria-label="Project sections"
      className="flex items-center gap-1 overflow-x-auto border-b border-line"
    >
      {tabs.map((tab) => {
        const isActive = tab.id === activeTab;
        return (
          <Link
            key={tab.id}
            to={tab.to}
            aria-current={isActive ? 'page' : undefined}
            className={cn(
              'shrink-0 whitespace-nowrap border-b-2 px-3.5 py-2.5 text-[14px] font-medium transition-colors',
              isActive
                ? 'border-primary text-ink'
                : 'border-transparent text-ink-secondary hover:text-ink',
            )}
          >
            {tab.label}
          </Link>
        );
      })}
    </nav>
  );
}
