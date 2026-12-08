import React from "react";

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  State
> {
  state: State = { hasError: false, message: "" };

  static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      message: error?.message || "An unexpected UI error occurred.",
    };
  }

  componentDidCatch(error: Error) {
    console.error("Deutsch CV Tailor UI error:", error);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div
          style={{
            minHeight: "100vh",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            padding: 24,
            background: "var(--bg)",
          }}
        >
          <div className="card" style={{ maxWidth: 480, width: "100%" }}>
            <h2 style={{ marginTop: 0 }}>Something went wrong</h2>
            <p className="muted" role="alert">
              {this.state.message}
            </p>
            <button
              type="button"
              className="btn primary"
              onClick={() => window.location.reload()}
            >
              Reload Deutsch CV Tailor
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
