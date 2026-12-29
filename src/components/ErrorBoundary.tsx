import { Component, type ErrorInfo, type ReactNode } from "react";
import { RefreshCw } from "lucide-react";

interface Props {
  children: ReactNode;
  fallbackTitle?: string;
  compact?: boolean;
  onReset?: () => void;
}

interface State {
  error: Error | null;
}

export class ErrorBoundary extends Component<Props, State> {
  state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error("ErrorBoundary caught:", error, info);
  }

  reset = () => {
    this.setState({ error: null });
    this.props.onReset?.();
  };

  render() {
    if (!this.state.error) return this.props.children;
    if (this.props.compact) {
      return (
        <div className="my-2 rounded-md border border-err/40 bg-err/5 px-3 py-2.5 text-[12.5px] text-ink2">
          <div className="flex items-center justify-between gap-2">
            <span className="font-medium text-err">{this.props.fallbackTitle || "Could not display this block"}</span>
            <button
              onClick={this.reset}
              className="focus-ring inline-flex items-center gap-1 rounded border border-line px-2 py-0.5 text-[11px] text-ink hover:border-linehard"
            >
              <RefreshCw size={11} /> Retry
            </button>
          </div>
          <p className="mt-1 font-mono text-[11px] text-ink3">{this.state.error.message}</p>
        </div>
      );
    }

    return (
      <div className="flex h-full w-full items-center justify-center bg-desk p-6">
        <div className="sheet max-w-md rounded-xl p-6">
          <p className="smallcaps text-err">Recovered from display error</p>
          <h2 className="display mt-1.5 text-[18px] text-ink">Something in this view failed to render</h2>
          <p className="mt-2 rounded bg-paper2 p-2.5 font-mono text-[11.5px] text-ink2">
            {this.state.error.message}
          </p>
          <div className="mt-4 flex gap-2">
            <button
              onClick={this.reset}
              className="focus-ring inline-flex items-center gap-1.5 rounded-md bg-ink px-3.5 py-2 text-[13px] text-paper hover:bg-ink2"
            >
              <RefreshCw size={13} /> Recover view
            </button>
            <button
              onClick={() => location.reload()}
              className="focus-ring rounded-md border border-line px-3.5 py-2 text-[13px] text-ink2 hover:border-linehard"
            >
              Reload page
            </button>
          </div>
        </div>
      </div>
    );
  }
}
