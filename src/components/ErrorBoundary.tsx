import React from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

interface ErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, errorMessage: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    let readableMessage = error.message || 'An unexpected application error occurred.';
    try {
      const parsed = JSON.parse(error.message) as {
        error?: string;
        operationType?: string;
        path?: string;
      };
      if (parsed && parsed.error && parsed.operationType) {
        readableMessage = `Database ${parsed.operationType} failed on ${
          parsed.path || 'unknown path'
        }: ${parsed.error}`;
      }
    } catch {
      // Non-JSON error message; keep original message
    }
    return { hasError: true, errorMessage: readableMessage };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo): void {
    console.error('SignalReach ErrorBoundary caught error:', error, info);
  }

  handleReload = () => {
    this.setState({ hasError: false, errorMessage: '' });
  };

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center p-6 neo-grid-canvas text-black dark:text-white">
          <div className="w-full max-w-md neo-card p-6 space-y-4">
            <div className="w-11 h-11 rounded-lg bg-[#FACC15] border-2 border-black shadow-[2px_2px_0px_#000000] flex items-center justify-center text-black">
              <AlertTriangle className="w-5 h-5" aria-hidden="true" />
            </div>
            <div>
              <h1 className="font-display text-base font-bold uppercase tracking-wide">
                Something Went Wrong
              </h1>
              <p className="mt-1.5 text-xs text-neutral-700 dark:text-neutral-300 leading-relaxed break-words">
                {this.state.errorMessage}
              </p>
            </div>
            <button
              type="button"
              onClick={this.handleReload}
              className="neo-btn-primary inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-bold uppercase tracking-wide"
            >
              <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Try Again</span>
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
