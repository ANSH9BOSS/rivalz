import React from 'react';
import { RotateCcw, Home, ShieldAlert } from 'lucide-react';

interface RouteErrorBoundaryProps {
  resetKey: string;
  children: React.ReactNode;
}

interface RouteErrorBoundaryState {
  hasError: boolean;
  errorMessage: string | null;
}

export class RouteErrorBoundary extends React.Component<
  RouteErrorBoundaryProps,
  RouteErrorBoundaryState
> {
  constructor(props: RouteErrorBoundaryProps) {
    super(props);
    this.state = {
      hasError: false,
      errorMessage: null,
    };
  }

  static getDerivedStateFromError(error: unknown): RouteErrorBoundaryState {
    const message =
      error instanceof Error && error.message
        ? error.message
        : 'An unexpected rendering error occurred on this route.';
    return {
      hasError: true,
      errorMessage: message,
    };
  }

  componentDidUpdate(prevProps: RouteErrorBoundaryProps): void {
    if (prevProps.resetKey !== this.props.resetKey && this.state.hasError) {
      this.setState({ hasError: false, errorMessage: null });
    }
  }

  private handleRetry = () => {
    this.setState({ hasError: false, errorMessage: null });
  };

  private handleHardReload = () => {
    if (typeof window !== 'undefined') {
      window.location.reload();
    }
  };

  render(): React.ReactNode {
    if (!this.state.hasError) {
      return this.props.children;
    }

    return (
      <div className="flex min-h-[100dvh] w-full items-center justify-center bg-[#000000] px-6 py-24 text-[#F4F2F7]">
        <div className="w-full max-w-lg border border-white/12 bg-[#07060A] p-7 sm:p-9">
          <div className="flex items-center gap-2.5 font-mono text-[10px] uppercase tracking-[0.22em] text-[#A855F7]">
            <ShieldAlert className="h-3.5 w-3.5" />
            <span>Route Recovery</span>
          </div>
          <h1 className="mt-3 font-minecraft text-2xl sm:text-3xl tracking-tight text-white">
            Unable to Render View
          </h1>
          <p className="mt-3 text-sm leading-relaxed text-[#A4A0AC]">
            This view encountered a client or asset interruption and was isolated to keep
            the platform responsive.
          </p>
          {this.state.errorMessage && (
            <p className="mt-3 border border-white/10 bg-black/50 px-3 py-2 font-mono text-[11px] text-[#C8C4D0] break-words">
              {this.state.errorMessage}
            </p>
          )}
          <div className="mt-6 flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={this.handleRetry}
              className="inline-flex min-h-[44px] items-center gap-2 border border-[#8429E8] bg-[#8429E8]/20 px-4 py-2 font-mono text-xs uppercase tracking-[0.14em] text-white transition-colors hover:bg-[#8429E8]/35"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>Retry View</span>
            </button>
            <button
              type="button"
              onClick={this.handleHardReload}
              className="inline-flex min-h-[44px] items-center gap-2 border border-white/15 px-4 py-2 font-mono text-xs uppercase tracking-[0.14em] text-[#D4D0DE] transition-colors hover:border-white/35 hover:text-white"
            >
              <span>Reload Page</span>
            </button>
            <a
              href="/"
              className="inline-flex min-h-[44px] items-center gap-2 border border-white/10 px-4 py-2 font-mono text-xs uppercase tracking-[0.14em] text-[#8E8B98] transition-colors hover:text-white"
            >
              <Home className="h-3.5 w-3.5" />
              <span>Home</span>
            </a>
          </div>
        </div>
      </div>
    );
  }
}
