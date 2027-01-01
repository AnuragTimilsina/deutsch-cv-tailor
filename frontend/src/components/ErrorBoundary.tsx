import React from "react";
import {
  AlertTriangle,
  Check,
  ChevronDown,
  ChevronRight,
  Copy,
  RotateCcw,
  Terminal,
} from "lucide-react";

interface Props {
  children: React.ReactNode;
  onReset?: () => void;
}

interface State {
  hasError: boolean;
  message: string;
  stack: string;
  showDetails: boolean;
  copied: boolean;
  resetKey: number;
}

const ERROR_BOUNDARY_CSS = `
  .err-shell {
    min-height: 100vh;
    display: flex;
    align-items: center;
    justify-content: center;
    padding: 24px;
    background-color: var(--bg);
    color: var(--text);
  }

  .err-card {
    width: 100%;
    max-width: 540px;
    background-color: var(--surface);
    border: 1px solid var(--border-strong);
    border-radius: var(--radius);
    box-shadow: var(--shadow-lg);
    overflow: hidden;
    animation: ui-modal-appear var(--t-med) var(--ease-out) both;
  }

  .err-header {
    display: flex;
    align-items: center;
    gap: 12px;
    padding: 16px 20px;
    background-color: var(--sidebar-bg);
    color: var(--sidebar-text);
    border-bottom: 1px solid var(--sidebar-border);
  }

  .err-icon-wrap {
    width: 36px;
    height: 36px;
    border-radius: 9px;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    background-color: rgba(185, 28, 28, 0.22);
    border: 1px solid rgba(248, 113, 113, 0.35);
    color: #fca5a5;
    flex-shrink: 0;
  }

  .err-body {
    padding: 20px;
    display: flex;
    flex-direction: column;
    gap: 14px;
  }

  .err-message {
    margin: 0;
    padding: 11px 13px;
    border-radius: var(--radius-sm);
    background-color: #fef2f2;
    border: 1px solid #fecaca;
    color: var(--danger);
    font-size: 0.86rem;
    font-weight: 500;
    overflow-wrap: anywhere;
  }

  .err-actions {
    display: flex;
    gap: 10px;
    flex-wrap: wrap;
  }

  .err-details-toggle {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    padding: 0;
    border: none;
    background: transparent;
    color: var(--royal);
    font-size: 0.8rem;
    font-weight: 600;
    cursor: pointer;
  }

  .err-details-toggle:hover {
    color: var(--royal-deep);
  }

  .err-trace-box {
    border-radius: var(--radius-sm);
    border: 1px solid var(--sidebar-border);
    background-color: var(--sidebar-bg);
    color: #dbeafe;
    overflow: hidden;
    animation: ui-slide-down var(--t-fast) var(--ease-out) both;
  }

  .err-trace-bar {
    display: flex;
    justify-content: space-between;
    align-items: center;
    padding: 7px 12px;
    border-bottom: 1px solid var(--sidebar-border);
    font-size: 0.74rem;
    color: var(--sidebar-muted);
  }

  .err-trace-pre {
    margin: 0;
    padding: 12px;
    max-height: 210px;
    overflow: auto;
    font-family: "JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, monospace;
    font-size: 0.74rem;
    line-height: 1.5;
    white-space: pre-wrap;
    word-break: break-word;
  }
`;

export class ErrorBoundary extends React.Component<Props, State> {
  private copyTimer: number | null = null;

  state: State = {
    hasError: false,
    message: "",
    stack: "",
    showDetails: false,
    copied: false,
    resetKey: 0,
  };

  static getDerivedStateFromError(error: Error): Partial<State> {
    return {
      hasError: true,
      message: error?.message || "An unexpected UI error occurred.",
      stack: error?.stack || "",
    };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo) {
    console.error("Deutsch CV Tailor UI error:", error, info.componentStack);
  }

  componentWillUnmount() {
    if (this.copyTimer !== null) {
      window.clearTimeout(this.copyTimer);
    }
  }

  private handleReset = () => {
    this.props.onReset?.();
    this.setState((prev) => ({
      hasError: false,
      message: "",
      stack: "",
      showDetails: false,
      copied: false,
      resetKey: prev.resetKey + 1,
    }));
  };

  private handleCopy = async () => {
    const payload = [this.state.message, this.state.stack]
      .filter(Boolean)
      .join("\n\n");
    try {
      await navigator.clipboard.writeText(payload);
      this.setState({ copied: true });
      if (this.copyTimer !== null) window.clearTimeout(this.copyTimer);
      this.copyTimer = window.setTimeout(() => {
        this.setState({ copied: false });
      }, 1500);
    } catch {
      // Ignore clipboard permission errors
    }
  };

  render() {
    if (this.state.hasError) {
      return (
        <div className="err-shell">
          <style>{ERROR_BOUNDARY_CSS}</style>

          <div className="err-card" role="dialog" aria-labelledby="err-title">
            <div className="err-header">
              <span className="err-icon-wrap" aria-hidden="true">
                <AlertTriangle size={18} />
              </span>
              <div>
                <h2
                  id="err-title"
                  style={{ margin: 0, fontSize: "1.05rem", color: "#ffffff" }}
                >
                  Rendering Interrupted
                </h2>
                <div style={{ fontSize: "0.76rem", color: "var(--sidebar-muted)" }}>
                  Deutsch CV Tailor caught a client-side exception
                </div>
              </div>
            </div>

            <div className="err-body">
              <p className="err-message" role="alert">
                {this.state.message}
              </p>

              <div className="err-actions">
                <button
                  type="button"
                  className="btn primary"
                  onClick={this.handleReset}
                >
                  <RotateCcw size={14} />
                  Try again
                </button>
                <button
                  type="button"
                  className="btn"
                  onClick={() => window.location.reload()}
                >
                  Reload app
                </button>
              </div>

              {this.state.stack && (
                <div>
                  <button
                    type="button"
                    className="err-details-toggle"
                    aria-expanded={this.state.showDetails}
                    onClick={() =>
                      this.setState((prev) => ({
                        showDetails: !prev.showDetails,
                      }))
                    }
                  >
                    {this.state.showDetails ? (
                      <ChevronDown size={14} />
                    ) : (
                      <ChevronRight size={14} />
                    )}
                    {this.state.showDetails
                      ? "Hide stack trace"
                      : "Inspect stack trace"}
                  </button>

                  {this.state.showDetails && (
                    <div className="err-trace-box" style={{ marginTop: 8 }}>
                      <div className="err-trace-bar">
                        <span className="row" style={{ gap: 5 }}>
                          <Terminal size={12} />
                          Error Stack
                        </span>
                        <button
                          type="button"
                          className="btn"
                          style={{ padding: "3px 8px", fontSize: "0.72rem" }}
                          onClick={() => void this.handleCopy()}
                        >
                          {this.state.copied ? (
                            <Check size={12} />
                          ) : (
                            <Copy size={12} />
                          )}
                          {this.state.copied ? "Copied" : "Copy"}
                        </button>
                      </div>
                      <pre className="err-trace-pre">{this.state.stack}</pre>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      );
    }

    return (
      <React.Fragment key={this.state.resetKey}>
        {this.props.children}
      </React.Fragment>
    );
  }
}