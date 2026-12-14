import React from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

interface WorkspaceErrorBoundaryProps {
  moduleName: string;
  children: React.ReactNode;
}

interface WorkspaceErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
}

/**
 * Isolates unexpected runtime errors inside an individual workspace module
 * (Karaoke Console, DJ Dual-Deck, Game Mode, Live Stream, or Stage Display)
 * so one glitch never crashes the full booth or interrupts audio in another deck.
 */
export class WorkspaceErrorBoundary extends React.Component<
  WorkspaceErrorBoundaryProps,
  WorkspaceErrorBoundaryState
> {
  constructor(props: WorkspaceErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false, errorMessage: '' };
  }

  static getDerivedStateFromError(error: Error): WorkspaceErrorBoundaryState {
    return {
      hasError: true,
      errorMessage: error?.message || 'Unexpected module error.',
    };
  }

  componentDidCatch(error: Error) {
    console.error(`[ShowDrive] Isolated error in ${this.props.moduleName}:`, error);
  }

  handleRecover = () => {
    this.setState({ hasError: false, errorMessage: '' });
  };

  render() {
    if (this.state.hasError) {
      return (
        <div className="w-full rounded-2xl bg-neutral-900 border border-amber-500/40 p-6 text-center space-y-3 my-4">
          <div className="w-10 h-10 rounded-xl bg-amber-500/15 border border-amber-500/30 text-amber-300 flex items-center justify-center mx-auto">
            <AlertTriangle className="w-5 h-5" />
          </div>
          <div className="space-y-1">
            <h3 className="text-sm font-bold text-white">
              {this.props.moduleName} paused to protect live audio
            </h3>
            <p className="text-xs text-neutral-400 max-w-md mx-auto">
              Other decks and stage screens remain unaffected. Reload this module to continue.
            </p>
            {this.state.errorMessage && (
              <p className="text-[11px] font-mono text-neutral-500 max-w-md mx-auto truncate">
                {this.state.errorMessage}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={this.handleRecover}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold transition cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Reload {this.props.moduleName}</span>
          </button>
        </div>
      );
    }

    return this.props.children;
  }
}
