'use client';

import { Component, ReactNode } from 'react';
import { RefreshCw } from 'lucide-react';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  error: string | null;
}

export class MatchErrorBoundary extends Component<Props, State> {
  state: State = { hasError: false, error: null };

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, error: error.message || String(error) };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo): void {
    console.error('[MatchErrorBoundary] caught', error, info.componentStack);
  }

  render(): ReactNode {
    if (!this.state.hasError) return this.props.children;

    return (
      <div
        className="mx-auto max-w-3xl px-3 sm:px-4 pb-12 pt-6 text-sm"
        aria-label="Something went wrong"
      >
        <div className="broadcast-card p-5">
          <div className="flex items-start gap-3">
            <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-rose/15 text-rose shadow-md shadow-rose/20">
              <RefreshCw className="h-4.5 w-4.5" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <h2 className="text-base font-bold text-text-primary">
                Match centre ran into an issue
              </h2>
              <p className="mt-1 text-xs text-text-dim leading-relaxed">
                The live scorecard could not load properly. Reload to try again —
                your predictions and chat are stored locally.
              </p>
              <pre className="mt-3 max-h-[120px] overflow-auto rounded-lg bg-bg-deep/60 p-3 text-[11px] font-mono text-rose/80">
                {this.state.error}
              </pre>
            </div>
          </div>
          <div className="mt-4 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="btn-premium inline-flex items-center gap-1.5 rounded-lg border border-accent/50 bg-accent/15 px-3.5 py-2 text-xs font-semibold text-accent-light shadow-md shadow-accent/10 transition hover:bg-accent/25 hover:shadow-lg hover:shadow-accent/20"
            >
              Reload page
            </button>
          </div>
        </div>
      </div>
    );
  }
}
