import { Activity } from 'lucide-react';
import { Link } from 'react-router-dom';
import { buttonStyles, EmptyState, PageHeader } from '../components/ui';

export function ActivityPage() {
  return (
    <div className="space-y-8">
      <PageHeader
        title="Activity"
        description="Keep up with comments, task updates, and shared progress across your workspace."
      />

      <EmptyState
        icon={<Activity className="h-5 w-5" aria-hidden="true" />}
        title="You're all caught up!"
        description="Recent project updates, task assignments, and team comments will appear here once collaboration begins."
        action={
          <Link to="/dashboard" className={buttonStyles({ variant: 'secondary' })}>
            Return to overview
          </Link>
        }
      />
    </div>
  );
}
