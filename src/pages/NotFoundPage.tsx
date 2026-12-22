import { Compass } from 'lucide-react';
import { Link } from 'react-router-dom';
import { buttonStyles, EmptyState } from '../components/ui';

export function NotFoundPage() {
  return (
    <div className="flex min-h-[60vh] items-center justify-center">
      <EmptyState
        className="w-full max-w-lg"
        icon={<Compass className="h-5 w-5" aria-hidden="true" />}
        title="Page not found"
        description="The page you were looking for doesn't exist or may have been moved."
        action={
          <Link to="/dashboard" className={buttonStyles({ variant: 'primary' })}>
            Go to overview
          </Link>
        }
      />
    </div>
  );
}
