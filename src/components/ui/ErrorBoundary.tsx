import React from 'react';
import { ErrorState } from './ErrorState';

interface ErrorBoundaryState {
  hasError: boolean;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true };
  }

  override componentDidCatch(): void {
    // Error UI is displayed gracefully to the user.
  }

  private handleReset = () => {
    this.setState({ hasError: false });
  };

  override render() {
    if (this.state.hasError) {
      return (
        <div className="flex min-h-[60vh] items-center justify-center p-6">
          <ErrorState
            className="w-full max-w-lg"
            title="Unable to load this view"
            description="An unexpected issue interrupted this page. Try reloading the view to continue."
            onRetry={this.handleReset}
          />
        </div>
      );
    }

    return this.props.children;
  }
}
