import React, { useMemo, useState } from "react";
import {
  Check,
  ChevronDown,
  ChevronRight,
  Copy,
  RefreshCw,
  Search,
  Terminal,
  Trash2,
  X,
} from "lucide-react";
import type { ActivityLogEntry } from "../types";

interface Props {
  open: boolean;
  logs: ActivityLogEntry[];
  onRefresh: () => void;
  onClear: () => void;
  onClose: () => void;
}

type LevelFilter = "all" | "error" | "warning" | "info";

const LOG_PANEL_CSS = `
  .diag-panel {
    border: 1px solid var(--border-strong);
    border-radius: var(--radius);
    background: var(--surface);
    box-shadow: var(--shadow-lg);
    overflow: hidden;
    margin-bottom: 20px;
    animation: ui-slide-down var(--t-med) var(--ease-out) both;
  }

  .diag-header {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 12px;
    flex-wrap: wrap;
    padding: 13px 18px;
    background: var(--sidebar-bg);
    color: var(--sidebar-text);
    border-bottom: 1px solid var(--sidebar-border);
  }

  .diag-title-wrap {
    display: flex;
    align-items: center;
    gap: 10px;
    flex-wrap: wrap;
  }

  .diag-icon-badge {
    width: 30px;
    height: 30px;
    border-radius: 8px;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    background: rgba(37, 99, 235, 0.22);
    color: #93c5fd;
    border: 1px solid rgba(147, 197, 253, 0.25);
  }

  .diag-live-dot {
    width: 7px;
    height: 7px;
    border-radius: 50%;
    background: #3b82f6;
    animation: ui-pulse-dot 2.4s ease-in-out infinite;
  }

  .diag-header .btn {
    background: var(--sidebar-surface);
    border-color: var(--sidebar-border);
    color: var(--sidebar-text);
    padding: 6px 11px;
    font-size: 0.79rem;
  }

  .diag-header .btn:hover:not(:disabled) {
    background: rgba(255, 255, 255, 0.09);
    border-color: rgba(147, 197, 253, 0.35);
  }

  .diag-header .btn.danger {
    color: #fca5a5;
    border-color: rgba(248, 113, 113, 0.32);
  }

  .diag-header .btn.danger:hover:not(:disabled) {
    background: rgba(185, 28, 28, 0.24);
  }

  .diag-toolbar {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 10px;
    flex-wrap: wrap;
    padding: 10px 16px;
    background: var(--surface-alt);
    border-bottom: 1px solid var(--border);
  }

  .diag-pills {
    display: inline-flex;
    gap: 4px;
    padding: 3px;
    border-radius: 8px;
    background: var(--surface);
    border: 1px solid var(--border);
  }

  .diag-pill {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    padding: 4px 10px;
    border: none;
    border-radius: 6px;
    background: transparent;
    color: var(--muted);
    font-size: 0.76rem;
    font-weight: 600;
    cursor: pointer;
    transition: background-color var(--t-fast) ease, color var(--t-fast) ease;
  }

  .diag-pill:hover {
    color: var(--text);
    background: var(--surface-alt);
  }

  .diag-pill.active {
    background: var(--royal);
    color: #ffffff;
  }

  .diag-search-wrap {
    position: relative;
    flex: 1 1 210px;
    max-width: 300px;
  }

  .diag-search-icon {
    position: absolute;
    left: 10px;
    top: 50%;
    transform: translateY(-50%);
    color: var(--muted);
    pointer-events: none;
  }

  .diag-search-input {
    width: 100%;
    padding: 6px 10px 6px 30px !important;
    font-size: 0.8rem !important;
    border-radius: 8px !important;
    background: var(--surface) !important;
  }

  .diag-stream {
    display: flex;
    flex-direction: column;
    gap: 6px;
    padding: 12px 14px;
    max-height: 340px;
    overflow-y: auto;
    background: var(--bg);
  }

  .diag-row {
    position: relative;
    border-radius: 9px;
    border: 1px solid var(--border);
    border-left-width: 3px;
    background: var(--surface);
    padding: 9px 12px;
    transition: border-color var(--t-fast) ease, transform var(--t-fast) var(--ease-out);
    animation: ui-fade-in var(--t-med) var(--ease-out) both;
  }

  .diag-row:hover {
    border-color: var(--border-strong);
  }

  .diag-row.level-error {
    border-left-color: var(--danger);
    background: #fffafa;
  }

  .diag-row.level-warning {
    border-left-color: var(--warn);
    background: #fffdf7;
  }

  .diag-row.level-info {
    border-left-color: var(--royal);
  }

  .diag-row-top {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
  }

  .diag-row-main {
    display: flex;
    align-items: center;
    gap: 7px;
    flex-wrap: wrap;
    min-width: 0;
    flex: 1;
  }

  .diag-time {
    font-family: "JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, monospace;
    font-size: 0.71rem;
    color: var(--muted);
    flex-shrink: 0;
  }

  .diag-source {
    font-family: "JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, monospace;
    font-size: 0.69rem;
    font-weight: 600;
    padding: 1px 7px;
    border-radius: 5px;
    background: var(--surface-tint);
    color: var(--royal-deep);
    border: 1px solid rgba(29, 78, 216, 0.16);
  }

  .diag-msg {
    font-size: 0.82rem;
    font-weight: 600;
    color: var(--text);
    overflow-wrap: anywhere;
  }

  .diag-copy-btn {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    padding: 3px 7px;
    border-radius: 6px;
    border: 1px solid transparent;
    background: transparent;
    color: var(--muted);
    font-size: 0.72rem;
    font-weight: 600;
    cursor: pointer;
    flex-shrink: 0;
    transition: background-color var(--t-fast) ease, color var(--t-fast) ease;
  }

  .diag-copy-btn:hover {
    background: var(--surface-alt);
    color: var(--royal-deep);
  }

  .diag-detail-toggle {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    margin-top: 6px;
    padding: 0;
    border: none;
    background: transparent;
    color: var(--royal);
    font-size: 0.74rem;
    font-weight: 600;
    cursor: pointer;
  }

  .diag-detail-box {
    margin-top: 6px;
    padding: 9px 11px;
    border-radius: 7px;
    background: var(--sidebar-bg);
    color: #dbeafe;
    font-family: "JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, monospace;
    font-size: 0.74rem;
    line-height: 1.5;
    white-space: pre-wrap;
    word-break: break-word;
    animation: ui-slide-down var(--t-fast) var(--ease-out) both;
  }

  .diag-empty {
    padding: 28px 18px;
    text-align: center;
    color: var(--muted);
    font-size: 0.84rem;
  }
`;

/** Formats an ISO timestamp into a compact HH:MM:SS readout. */
function formatTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
}

/** Maps a log severity to its badge variant class. */
function levelBadgeClass(level: ActivityLogEntry["level"]): string {
  if (level === "error") return "missing";
  if (level === "warning") return "partial";
  return "matched";
}

export const ActivityLogPanel: React.FC<Props> = ({
  open,
  logs,
  onRefresh,
  onClear,
  onClose,
}) => {
  const [filter, setFilter] = useState<LevelFilter>("all");
  const [query, setQuery] = useState("");
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({});
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  // Severity counts for filter pills
  const counts = useMemo(() => {
    let error = 0;
    let warning = 0;
    let info = 0;
    for (const entry of logs) {
      if (entry.level === "error") error += 1;
      else if (entry.level === "warning") warning += 1;
      else info += 1;
    }
    return { all: logs.length, error, warning, info };
  }, [logs]);

  // Filtered log entries by severity pill + free-text search
  const filteredLogs = useMemo(() => {
    const q = query.trim().toLowerCase();
    return logs.filter((entry) => {
      if (filter !== "all" && entry.level !== filter) return false;
      if (!q) return true;
      return (
        entry.message.toLowerCase().includes(q) ||
        entry.source.toLowerCase().includes(q) ||
        (entry.detail ?? "").toLowerCase().includes(q)
      );
    });
  }, [logs, filter, query]);

  if (!open) return null;

  const triggerRefresh = () => {
    setRefreshing(true);
    onRefresh();
    window.setTimeout(() => setRefreshing(false), 550);
  };

  const toggleDetail = (id: string) => {
    setExpandedIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const copyEntry = async (entry: ActivityLogEntry) => {
    const payload = [
      `[${formatTime(entry.timestamp)}] [${entry.level.toUpperCase()}] [${entry.source.toUpperCase()}] ${entry.message}`,
      entry.detail ? entry.detail : "",
    ]
      .filter(Boolean)
      .join("\n");

    try {
      await navigator.clipboard.writeText(payload);
      setCopiedId(entry.id);
      window.setTimeout(() => {
        setCopiedId((curr) => (curr === entry.id ? null : curr));
      }, 1400);
    } catch {
      // Ignore clipboard permission errors
    }
  };

  const filterPills: Array<{ id: LevelFilter; label: string; count: number }> = [
    { id: "all", label: "All", count: counts.all },
    { id: "error", label: "Errors", count: counts.error },
    { id: "warning", label: "Warnings", count: counts.warning },
    { id: "info", label: "Info", count: counts.info },
  ];

  return (
    <section className="diag-panel" aria-label="System and AI Diagnostics Log">
      <style>{LOG_PANEL_CSS}</style>

      {/* Dark royal header */}
      <div className="diag-header">
        <div className="diag-title-wrap">
          <span className="diag-icon-badge">
            <Terminal size={15} />
          </span>
          <span className="diag-live-dot" aria-hidden="true" />
          <h3 style={{ margin: 0, color: "#ffffff", fontSize: "0.96rem" }}>
            Diagnostics Stream
          </h3>
          <span className="mono-tag">{filteredLogs.length} / {logs.length}</span>
        </div>

        <div className="row">
          <button className="btn" onClick={triggerRefresh} title="Refresh logs">
            <RefreshCw size={13} className={refreshing ? "spin" : undefined} />
            Refresh
          </button>
          <button
            className="btn danger"
            onClick={onClear}
            disabled={logs.length === 0}
            title="Clear all logs"
          >
            <Trash2 size={13} />
            Clear
          </button>
          <button className="btn" onClick={onClose} title="Close diagnostics">
            <X size={13} />
            Close
          </button>
        </div>
      </div>

      {/* Filter pills + search */}
      {logs.length > 0 && (
        <div className="diag-toolbar">
          <div className="diag-pills" role="tablist" aria-label="Filter by severity">
            {filterPills.map((pill) => (
              <button
                key={pill.id}
                role="tab"
                aria-selected={filter === pill.id}
                className={`diag-pill ${filter === pill.id ? "active" : ""}`}
                onClick={() => setFilter(pill.id)}
              >
                {pill.label}
                <span>{pill.count}</span>
              </button>
            ))}
          </div>

          <div className="diag-search-wrap">
            <Search size={13} className="diag-search-icon" aria-hidden="true" />
            <input
              type="text"
              className="diag-search-input"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Filter message, source, trace..."
              aria-label="Filter diagnostics log"
            />
          </div>
        </div>
      )}

      {/* Event feed */}
      {filteredLogs.length === 0 ? (
        <div className="diag-empty">
          {logs.length === 0
            ? "No backend events logged yet. Model fallbacks, PDF extraction details, LaTeX compiler output, and API errors will stream here."
            : "No log entries match the current filter."}
        </div>
      ) : (
        <div className="diag-stream">
          {filteredLogs.map((entry) => {
            const isExpanded = Boolean(expandedIds[entry.id]);
            const isCopied = copiedId === entry.id;

            return (
              <div
                key={entry.id}
                className={`diag-row level-${entry.level}`}
              >
                <div className="diag-row-top">
                  <div className="diag-row-main">
                    <span className="diag-time">{formatTime(entry.timestamp)}</span>
                    <span className={`badge ${levelBadgeClass(entry.level)}`}>
                      {entry.level.toUpperCase()}
                    </span>
                    <span className="diag-source">{entry.source.toUpperCase()}</span>
                    <span className="diag-msg">{entry.message}</span>
                  </div>

                  <button
                    type="button"
                    className="diag-copy-btn"
                    onClick={() => void copyEntry(entry)}
                    title="Copy log entry"
                  >
                    {isCopied ? <Check size={12} /> : <Copy size={12} />}
                    {isCopied ? "Copied" : "Copy"}
                  </button>
                </div>

                {entry.detail && (
                  <>
                    <button
                      type="button"
                      className="diag-detail-toggle"
                      onClick={() => toggleDetail(entry.id)}
                      aria-expanded={isExpanded}
                    >
                      {isExpanded ? (
                        <ChevronDown size={13} />
                      ) : (
                        <ChevronRight size={13} />
                      )}
                      {isExpanded ? "Hide detail" : "Inspect detail"}
                    </button>

                    {isExpanded && (
                      <pre className="diag-detail-box">{entry.detail}</pre>
                    )}
                  </>
                )}
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
};