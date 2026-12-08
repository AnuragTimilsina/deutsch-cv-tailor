import React from "react";
import { RefreshCw, Terminal, Trash2, X } from "lucide-react";
import type { ActivityLogEntry } from "../types";

interface Props {
  open: boolean;
  logs: ActivityLogEntry[];
  onRefresh: () => void;
  onClear: () => void;
  onClose: () => void;
}

function formatTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
}

export const ActivityLogPanel: React.FC<Props> = ({
  open,
  logs,
  onRefresh,
  onClear,
  onClose,
}) => {
  if (!open) return null;

  return (
    <div className="card" style={{ borderColor: "#cbd5e1" }}>
      <div className="row-between" style={{ marginBottom: 10 }}>
        <div className="row">
          <Terminal size={16} color="var(--primary)" />
          <h3 style={{ margin: 0 }}>System &amp; AI Diagnostics Log</h3>
          <span className="mono-tag">{logs.length} events</span>
        </div>
        <div className="row">
          <button className="btn" onClick={onRefresh}>
            <RefreshCw size={14} />
            Refresh
          </button>
          <button className="btn danger" onClick={onClear}>
            <Trash2 size={14} />
            Clear
          </button>
          <button className="btn" onClick={onClose}>
            <X size={14} />
            Close
          </button>
        </div>
      </div>

      {logs.length === 0 ? (
        <p className="muted" style={{ margin: 0 }}>
          No backend events logged yet. Model fallbacks, PDF extraction details,
          LaTeX compiler output, and API errors will appear here automatically.
        </p>
      ) : (
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            gap: 6,
            maxHeight: 280,
            overflowY: "auto",
          }}
        >
          {logs.map((entry) => {
            const badgeClass =
              entry.level === "error"
                ? "missing"
                : entry.level === "warning"
                ? "partial"
                : "matched";
            return (
              <div
                key={entry.id}
                style={{
                  padding: "8px 10px",
                  borderRadius: 8,
                  border: "1px solid var(--border)",
                  background:
                    entry.level === "error"
                      ? "#fef2f2"
                      : entry.level === "warning"
                      ? "#fffbeb"
                      : "var(--bg)",
                  fontSize: "0.82rem",
                }}
              >
                <div className="row" style={{ gap: 6, marginBottom: entry.detail ? 4 : 0 }}>
                  <span className="mono-tag">{formatTime(entry.timestamp)}</span>
                  <span className={`badge ${badgeClass}`}>
                    {entry.level.toUpperCase()}
                  </span>
                  <span className="mono-tag">{entry.source.toUpperCase()}</span>
                  <span style={{ fontWeight: 500 }}>{entry.message}</span>
                </div>
                {entry.detail && (
                  <div
                    className="muted"
                    style={{
                      fontFamily: "ui-monospace, monospace",
                      fontSize: "0.75rem",
                      whiteSpace: "pre-wrap",
                      wordBreak: "break-word",
                    }}
                  >
                    {entry.detail}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
