import React, { Component, type ErrorInfo, type ReactNode } from 'react';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  errorMessage: string;
}

export class ErrorBoundary extends Component<Props, State> {
  public state: State = {
    hasError: false,
    errorMessage: '',
  };

  public static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      errorMessage: error.message || 'An unexpected error occurred.',
    };
  }

  public componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error('Uncaught application error:', error, errorInfo);
  }

  public render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#FAF9F7] text-[#18181B] flex items-center justify-center p-6">
          <div className="max-w-md w-full border border-[#E5E4E0] bg-white p-8 space-y-4">
            <p className="text-xs font-mono tracking-widest text-[#71717A]">STUDIO NOTICE</p>
            <h1 className="text-2xl font-display font-medium text-[#18181B]">
              Something interrupted the gallery view.
            </h1>
            <p className="text-sm text-[#52525B] leading-relaxed break-words">
              {this.state.errorMessage}
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="px-5 py-2.5 bg-[#18181B] text-[#FAF9F7] text-xs font-medium hover:bg-zinc-800 transition-colors"
            >
              Reload Studio
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
