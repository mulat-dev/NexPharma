import React from 'react';
import {
  Warning as AlertTriangle,
  ArrowCounterClockwise as RotateCcw,
} from '@phosphor-icons/react';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error.message || 'An unexpected error occurred.',
    };
  }

  componentDidCatch(error: Error) {
    console.error('Application ErrorBoundary caught:', error);
  }

  render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    let friendlyTitle = 'Unable to complete action';
    let friendlyDetail = this.state.message;
    try {
      const parsed = JSON.parse(this.state.message) as {
        error?: string;
        operationType?: string;
        path?: string | null;
      };
      if (parsed.error && parsed.operationType) {
        friendlyTitle = 'Database access error';
        friendlyDetail = parsed.error.toLowerCase().includes('quota exceeded')
          ? 'Daily Firestore free-tier quota exceeded. Quota resets at midnight Pacific.'
          : `${parsed.operationType.toUpperCase()} on ${parsed.path ?? 'database'} failed: ${parsed.error}`;
      }
    } catch {
      // Keep original error message
    }

    return (
      <div className="min-h-screen bg-light-background flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-light-surface border border-light-outline-variant rounded-2xl p-6 shadow-sm flex flex-col gap-4">
          <div className="flex items-center gap-3">
            <span className="w-10 h-10 rounded-xl bg-error-container text-error flex items-center justify-center shrink-0">
              <AlertTriangle className="w-5 h-5" />
            </span>
            <div>
              <h1 className="text-lg font-semibold text-light-on-surface">{friendlyTitle}</h1>
              <p className="text-xs text-light-on-surface-variant">NexPharma Operations Suite</p>
            </div>
          </div>
          <p className="text-sm text-light-on-surface-variant break-words">{friendlyDetail}</p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="inline-flex items-center justify-center gap-2 min-h-[42px] px-4 rounded-lg bg-primary text-on-primary hover:bg-primary-dark text-sm font-semibold"
          >
            <RotateCcw className="w-4 h-4" />
            Reload Application
          </button>
        </div>
      </div>
    );
  }
}
