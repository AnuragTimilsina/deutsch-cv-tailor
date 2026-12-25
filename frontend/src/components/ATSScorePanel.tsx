import React, { useEffect, useMemo, useState } from "react";
import {
  CheckCircle2,
  FileCheck2,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  TrendingUp,
} from "lucide-react";
import type { ATSScoreReport } from "../types";

interface Props {
  report: ATSScoreReport;
  busy: boolean;
  onOptimize: (acceptedSuggestionIds: string[]) => void;
}

type KeywordFilter = "all" | "matched" | "partial" | "missing";

const ATS_PANEL_CSS = `
  .ats-card {
    border: 1px solid var(--border-strong);
    border-radius: var(--radius);
    background: var(--surface);
    box-shadow: var(--shadow);
    overflow: hidden;
    margin-bottom: 20px;
    animation: ui-fade-in var(--t-slow) var(--ease-out) both;
  }

  .ats-hero {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 18px;
    flex-wrap: wrap;
    padding: 18px 22px;
    background: var(--sidebar-bg);
    color: var(--sidebar-text);
    border-bottom: 1px solid var(--sidebar-border);
  }

  .ats-hero-title {
    display: flex;
    align-items: center;
    gap: 9px;
    margin: 0 0 5px;
    font-size: 1.04rem;
    font-weight: 700;
    color: #ffffff;
  }

  .ats-hero-sub {
    margin: 0;
    font-size: 0.84rem;
    color: var(--sidebar-muted);
    max-width: 640px;
  }

  .ats-score-cluster {
    display: flex;
    align-items: center;
    gap: 14px;
  }

  .ats-delta-box {
    text-align: right;
    display: flex;
    flex-direction: column;
    gap: 4px;
  }

  .ats-hero .score-ring-label strong {
    color: #ffffff;
  }

  .ats-hero .score-ring-label span {
    color: var(--sidebar-muted);
  }

  .ats-body {
    padding: 20px 22px;
    display: flex;
    flex-direction: column;
    gap: 20px;
  }

  .ats-metric-bar {
    height: 5px;
    width: 100%;
    border-radius: 999px;
    background: var(--surface-tint);
    overflow: hidden;
    margin-top: 8px;
  }

  .ats-metric-fill {
    height: 100%;
    border-radius: 999px;
    background: var(--royal);
    transition: width 500ms var(--ease-out);
  }

  .ats-section-head {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 10px;
    flex-wrap: wrap;
    margin-bottom: 10px;
  }

  .ats-section-title {
    display: inline-flex;
    align-items: center;
    gap: 7px;
    font-size: 0.9rem;
    font-weight: 700;
    color: var(--text);
  }

  .ats-filter-bar {
    display: inline-flex;
    gap: 3px;
    padding: 3px;
    border-radius: 8px;
    background: var(--surface-alt);
    border: 1px solid var(--border);
  }

  .ats-filter-btn {
    padding: 4px 9px;
    border: none;
    border-radius: 6px;
    background: transparent;
    color: var(--muted);
    font-size: 0.75rem;
    font-weight: 600;
    cursor: pointer;
    transition: background-color var(--t-fast) ease, color var(--t-fast) ease;
  }

  .ats-filter-btn:hover {
    color: var(--text);
  }

  .ats-filter-btn.active {
    background: var(--royal);
    color: #ffffff;
  }

  .ats-kw-grid {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
  }

  .ats-kw-pill {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    padding: 4px 10px;
    border-radius: 999px;
    border: 1px solid transparent;
    font-size: 0.76rem;
    font-weight: 600;
    cursor: pointer;
    transition: transform var(--t-fast) var(--ease-out), border-color var(--t-fast) ease;
  }

  .ats-kw-pill:hover {
    transform: translateY(-1px);
  }

  .ats-kw-pill.matched {
    background: #dbeafe;
    color: var(--royal-deep);
    border-color: #bfdbfe;
  }

  .ats-kw-pill.partial {
    background: #fef3c7;
    color: #92400e;
    border-color: #fde68a;
  }

  .ats-kw-pill.missing {
    background: #fee2e2;
    color: #991b1b;
    border-color: #fecaca;
  }

  .ats-kw-pill.selected {
    outline: 2px solid var(--royal);
    outline-offset: 1px;
  }

  .ats-evidence-banner {
    margin-top: 10px;
    padding: 10px 13px;
    border-radius: var(--radius-sm);
    background: var(--surface-tint);
    border: 1px solid #bfdbfe;
    color: var(--royal-deep);
    font-size: 0.82rem;
    animation: ui-slide-down var(--t-fast) var(--ease-out) both;
  }

  .ats-check-grid {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 10px;
  }

  @media (max-width: 720px) {
    .ats-check-grid {
      grid-template-columns: 1fr;
    }
  }

  .ats-check-card {
    display: flex;
    gap: 10px;
    align-items: flex-start;
    padding: 11px 13px;
    border-radius: var(--radius-sm);
    border: 1px solid var(--border);
    background: var(--surface);
  }

  .ats-check-card.fail {
    background: #fffafa;
    border-color: #fecaca;
  }

  .ats-sug-list {
    display: flex;
    flex-direction: column;
    gap: 9px;
  }

  .ats-sug-card {
    display: flex;
    gap: 12px;
    align-items: flex-start;
    padding: 12px 14px;
    border-radius: var(--radius-sm);
    border: 1px solid var(--border);
    border-left: 3px solid var(--border-strong);
    background: var(--surface);
    cursor: pointer;
    transition: border-color var(--t-fast) ease, background-color var(--t-fast) ease;
  }

  .ats-sug-card:hover {
    border-color: var(--border-strong);
    background: var(--surface-alt);
  }

  .ats-sug-card.accepted {
    border-color: #93c5fd;
    border-left-color: var(--royal);
    background: var(--surface-tint);
  }

  .ats-sug-quote {
    margin-top: 5px;
    padding: 7px 10px;
    border-radius: 6px;
    background: var(--surface);
    border: 1px solid var(--border);
    font-size: 0.85rem;
    color: var(--text);
  }
`;

/** Builds default approvals from safe `rephrase_existing` items. */
function buildInitialAccepted(report: ATSScoreReport): Record<string, boolean> {
  const initial: Record<string, boolean> = {};
  report.suggestions.forEach((s) => {
    initial[s.id] = s.suggestion_type === "rephrase_existing";
  });
  return initial;
}

/** Chooses the SVG ring stroke color based on score thresholds. */
function scoreStroke(score: number): string {
  if (score >= 80) return "#3b82f6";
  if (score >= 60) return "#d97706";
  return "#dc2626";
}

export const ATSScorePanel: React.FC<Props> = ({ report, busy, onOptimize }) => {
  const [accepted, setAccepted] = useState<Record<string, boolean>>(() =>
    buildInitialAccepted(report)
  );
  const [kwFilter, setKwFilter] = useState<KeywordFilter>("all");
  const [selectedKwIdx, setSelectedKwIdx] = useState<number | null>(null);

  useEffect(() => {
    setAccepted(buildInitialAccepted(report));
    setKwFilter("all");
    setSelectedKwIdx(null);
  }, [report]);

  const toggle = (id: string) =>
    setAccepted((prev) => ({ ...prev, [id]: !prev[id] }));

  const setAllSuggestions = (value: boolean) => {
    const next: Record<string, boolean> = {};
    report.suggestions.forEach((s) => {
      next[s.id] = value;
    });
    setAccepted(next);
  };

  const selectedIds = useMemo(
    () =>
      Object.entries(accepted)
        .filter(([, v]) => v)
        .map(([k]) => k),
    [accepted]
  );

  const kwCounts = useMemo(() => {
    let matched = 0;
    let partial = 0;
    let missing = 0;
    for (const kw of report.keywords) {
      if (kw.status === "matched") matched += 1;
      else if (kw.status === "partial") partial += 1;
      else missing += 1;
    }
    return { all: report.keywords.length, matched, partial, missing };
  }, [report.keywords]);

  const visibleKeywords = useMemo(() => {
    return report.keywords
      .map((kw, idx) => ({ kw, idx }))
      .filter(({ kw }) => kwFilter === "all" || kw.status === kwFilter);
  }, [report.keywords, kwFilter]);

  const selectedKeyword =
    selectedKwIdx != null ? report.keywords[selectedKwIdx] : null;

  const ringRadius = 35;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const ringOffset =
    ringCircumference * (1 - Math.min(100, Math.max(0, report.overall_score)) / 100);

  return (
    <section className="ats-card" aria-label="ATS Compatibility Report">
      <style>{ATS_PANEL_CSS}</style>

      {/* Editorial dark-royal header with score ring */}
      <div className="ats-hero">
        <div>
          <h3 className="ats-hero-title">
            <TrendingUp size={18} color="#93c5fd" />
            ATS Compatibility Audit
            <span className="mono-tag">{report.language.toUpperCase()}</span>
          </h3>
          <p className="ats-hero-sub">{report.summary}</p>
        </div>

        <div className="ats-score-cluster">
          {(report.baseline_score != null || report.score_delta != null) && (
            <div className="ats-delta-box">
              {report.baseline_score != null && (
                <span style={{ fontSize: "0.76rem", color: "var(--sidebar-muted)" }}>
                  Baseline <strong style={{ color: "#ffffff" }}>{report.baseline_score}%</strong>
                </span>
              )}
              {report.score_delta != null && (
                <span
                  className={`badge ${report.score_delta >= 0 ? "matched" : "missing"}`}
                >
                  {report.score_delta >= 0
                    ? `+${report.score_delta}`
                    : report.score_delta}{" "}
                  pts
                </span>
              )}
            </div>
          )}

          <div className="score-ring-wrap">
            <svg width="84" height="84" viewBox="0 0 84 84">
              <circle
                cx="42"
                cy="42"
                r={ringRadius}
                fill="none"
                stroke="rgba(148, 163, 184, 0.24)"
                strokeWidth="7"
              />
              <circle
                cx="42"
                cy="42"
                r={ringRadius}
                fill="none"
                stroke={scoreStroke(report.overall_score)}
                strokeWidth="7"
                strokeLinecap="round"
                strokeDasharray={ringCircumference}
                strokeDashoffset={ringOffset}
                transform="rotate(-90 42 42)"
                style={{ transition: "stroke-dashoffset 0.6s ease" }}
              />
            </svg>
            <div className="score-ring-label">
              <strong>{report.overall_score}%</strong>
              <span>ATS</span>
            </div>
          </div>
        </div>
      </div>

      <div className="ats-body">
        {/* Sub-scores with micro-bars */}
        <div className="grid-3">
          <div className="metric-tile">
            <div className="muted">Keyword Coverage</div>
            <strong>{report.keyword_score}%</strong>
            <div className="ats-metric-bar">
              <div
                className="ats-metric-fill"
                style={{ width: `${Math.min(100, report.keyword_score)}%` }}
              />
            </div>
          </div>

          <div className="metric-tile">
            <div className="muted">Semantic Alignment</div>
            <strong>{report.semantic_score}%</strong>
            <div className="ats-metric-bar">
              <div
                className="ats-metric-fill"
                style={{ width: `${Math.min(100, report.semantic_score)}%` }}
              />
            </div>
          </div>

          <div className="metric-tile">
            <div className="muted">Format &amp; PDF Parseability</div>
            <strong>
              {report.format_score}%
              {report.page_count ? ` · ${report.page_count}p` : ""}
            </strong>
            <div className="ats-metric-bar">
              <div
                className="ats-metric-fill"
                style={{ width: `${Math.min(100, report.format_score)}%` }}
              />
            </div>
          </div>
        </div>

        {/* Filterable keyword matrix */}
        <div>
          <div className="ats-section-head">
            <span className="ats-section-title">
              <ShieldCheck size={16} color="var(--royal)" />
              Job Keywords ({kwCounts.matched}/{kwCounts.all} matched)
            </span>

            <div className="ats-filter-bar" role="tablist" aria-label="Filter keywords">
              {(
                [
                  ["all", `All (${kwCounts.all})`],
                  ["matched", `Matched (${kwCounts.matched})`],
                  ["partial", `Partial (${kwCounts.partial})`],
                  ["missing", `Missing (${kwCounts.missing})`],
                ] as const
              ).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  role="tab"
                  aria-selected={kwFilter === id}
                  className={`ats-filter-btn ${kwFilter === id ? "active" : ""}`}
                  onClick={() => setKwFilter(id)}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          <div className="ats-kw-grid">
            {visibleKeywords.map(({ kw, idx }) => {
              const icon = kw.status === "matched" ? "✓" : kw.status === "partial" ? "~" : "✕";
              return (
                <button
                  key={`${kw.keyword}-${idx}`}
                  type="button"
                  className={`ats-kw-pill ${kw.status} ${selectedKwIdx === idx ? "selected" : ""}`}
                  onClick={() =>
                    setSelectedKwIdx((prev) => (prev === idx ? null : idx))
                  }
                >
                  <span>{icon}</span>
                  <span>{kw.keyword}</span>
                </button>
              );
            })}
          </div>

          {selectedKeyword && (
            <div className="ats-evidence-banner">
              <strong>{selectedKeyword.keyword}</strong>{" "}
              <span className="mono-tag">{selectedKeyword.priority}</span>{" "}
              — {selectedKeyword.evidence || "No evidence snippet recorded."}
            </div>
          )}
        </div>

        {/* Format checks */}
        <div>
          <div className="ats-section-head">
            <span className="ats-section-title">
              <FileCheck2 size={16} color="var(--royal)" />
              Parseability &amp; Layout Checks
            </span>
          </div>

          <div className="ats-check-grid">
            {report.format_checks.map((fc, idx) => (
              <div
                key={`${fc.name}-${idx}`}
                className={`ats-check-card ${fc.passed ? "" : "fail"}`}
              >
                <span className={`badge ${fc.passed ? "matched" : "missing"}`}>
                  {fc.passed ? "PASS" : "CHECK"}
                </span>
                <div>
                  <strong style={{ fontSize: "0.86rem" }}>{fc.name}</strong>
                  <div className="muted" style={{ marginTop: 2 }}>
                    {fc.detail}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* User-approvable suggestions */}
        <div>
          <div className="ats-section-head">
            <div>
              <span className="ats-section-title">
                <Sparkles size={16} color="var(--royal)" />
                Proposed Improvements ({selectedIds.length}/{report.suggestions.length} approved)
              </span>
              <div className="muted">
                Only checked items are sent to the optimizer; unchecked items stay untouched.
              </div>
            </div>

            <div className="row">
              {report.suggestions.length > 0 && (
                <>
                  <button
                    type="button"
                    className="btn"
                    disabled={busy}
                    onClick={() => setAccepted(buildInitialAccepted(report))}
                  >
                    <CheckCircle2 size={14} />
                    Safe defaults
                  </button>
                  <button
                    type="button"
                    className="btn"
                    disabled={busy || selectedIds.length === 0}
                    onClick={() => setAllSuggestions(false)}
                  >
                    <RotateCcw size={14} />
                    Clear
                  </button>
                </>
              )}
              <button
                type="button"
                className="btn primary"
                disabled={busy}
                onClick={() => onOptimize(selectedIds)}
              >
                {busy
                  ? "Optimizing & Re-Compiling..."
                  : `Optimize ATS (${selectedIds.length})`}
              </button>
            </div>
          </div>

          {report.suggestions.length === 0 ? (
            <p className="muted" style={{ margin: 0 }}>
              No additional optimization suggestions needed.
            </p>
          ) : (
            <div className="ats-sug-list">
              {report.suggestions.map((sug) => {
                const isAccepted = Boolean(accepted[sug.id]);
                return (
                  <label
                    key={sug.id}
                    className={`ats-sug-card ${isAccepted ? "accepted" : ""}`}
                  >
                    <input
                      type="checkbox"
                      checked={isAccepted}
                      onChange={() => toggle(sug.id)}
                      style={{ marginTop: 3, accentColor: "var(--royal)" }}
                    />
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div className="row" style={{ gap: 6, marginBottom: 3 }}>
                        <strong style={{ fontSize: "0.9rem" }}>{sug.keyword}</strong>
                        <span className="badge">{sug.target_section}</span>
                        <span className="badge partial">
                          {sug.suggestion_type.replace("_", " ")}
                        </span>
                      </div>
                      <div className="ats-sug-quote">{sug.proposed_addition}</div>
                      <div className="muted" style={{ marginTop: 5 }}>
                        {sug.rationale}
                      </div>
                    </div>
                  </label>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </section>
  );
};