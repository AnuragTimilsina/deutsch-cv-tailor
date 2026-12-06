import React, { useEffect, useState } from "react";
import type { ATSScoreReport } from "../types";

interface Props {
  report: ATSScoreReport;
  busy: boolean;
  onOptimize: (acceptedSuggestionIds: string[]) => void;
}

export const ATSScorePanel: React.FC<Props> = ({ report, busy, onOptimize }) => {
  const [accepted, setAccepted] = useState<Record<string, boolean>>({});

  useEffect(() => {
    const initial: Record<string, boolean> = {};
    report.suggestions.forEach((s) => {
      initial[s.id] = s.suggestion_type === "rephrase_existing";
    });
    setAccepted(initial);
  }, [report]);

  const toggle = (id: string) =>
    setAccepted((prev) => ({ ...prev, [id]: !prev[id] }));

  const selectedIds = Object.entries(accepted)
    .filter(([, v]) => v)
    .map(([k]) => k);

  return (
    <div className="card">
      <div className="row-between" style={{ marginBottom: 14 }}>
        <div>
          <h3 style={{ marginBottom: 4 }}>
            Final ATS Score &amp; Compatibility Audit ({report.language.toUpperCase()})
          </h3>
          <p className="muted" style={{ margin: 0 }}>
            {report.summary}
          </p>
        </div>

        <div className="row" style={{ gap: 14 }}>
          {report.baseline_score != null && (
            <div style={{ textAlign: "center" }}>
              <div className="muted" style={{ fontSize: "0.75rem" }}>
                Baseline
              </div>
              <div style={{ fontWeight: 700, fontSize: "1.1rem" }}>
                {report.baseline_score}%
              </div>
            </div>
          )}
          <div
            className="score-circle"
            style={{
              borderColor:
                report.overall_score >= 80
                  ? "var(--success)"
                  : report.overall_score >= 60
                  ? "var(--warn)"
                  : "var(--danger)",
            }}
          >
            <span>{report.overall_score}%</span>
            <span style={{ fontSize: "0.6rem", fontWeight: 500 }}>ATS</span>
          </div>
          {report.score_delta != null && (
            <span
              className={`badge ${
                report.score_delta >= 0 ? "matched" : "missing"
              }`}
            >
              {report.score_delta >= 0 ? `+${report.score_delta}` : report.score_delta}{" "}
              pts
            </span>
          )}
        </div>
      </div>

      <div className="grid-3" style={{ marginBottom: 14 }}>
        <div
          style={{
            padding: 10,
            borderRadius: 8,
            background: "var(--surface-alt)",
          }}
        >
          <div className="muted">Keyword Coverage</div>
          <strong>{report.keyword_score}%</strong>
        </div>
        <div
          style={{
            padding: 10,
            borderRadius: 8,
            background: "var(--surface-alt)",
          }}
        >
          <div className="muted">Semantic Alignment</div>
          <strong>{report.semantic_score}%</strong>
        </div>
        <div
          style={{
            padding: 10,
            borderRadius: 8,
            background: "var(--surface-alt)",
          }}
        >
          <div className="muted">Format &amp; PDF Parseability</div>
          <strong>
            {report.format_score}%
            {report.page_count ? ` (${report.page_count}p)` : ""}
          </strong>
        </div>
      </div>

      {/* Keyword Pills */}
      <div style={{ marginBottom: 16 }}>
        <div style={{ fontWeight: 600, marginBottom: 6 }}>
          Job Keyword Coverage ({report.keywords.filter((k) => k.status === "matched").length}/
          {report.keywords.length} exact matches)
        </div>
        <div className="row" style={{ gap: 6 }}>
          {report.keywords.map((kw, idx) => (
            <span
              key={idx}
              className={`badge ${kw.status}`}
              title={`${kw.priority}: ${kw.evidence}`}
            >
              {kw.status === "matched"
                ? "✓"
                : kw.status === "partial"
                ? "~"
                : "✗"}{" "}
              {kw.keyword}
            </span>
          ))}
        </div>
      </div>

      {/* Format Checks */}
      <div style={{ marginBottom: 16 }}>
        <div style={{ fontWeight: 600, marginBottom: 6 }}>
          ATS Format &amp; Parseability Checks
        </div>
        <div className="grid-2">
          {report.format_checks.map((fc, idx) => (
            <div
              key={idx}
              style={{
                padding: 8,
                borderRadius: 8,
                border: "1px solid var(--border)",
                fontSize: "0.85rem",
              }}
            >
              <span className={`badge ${fc.passed ? "matched" : "missing"}`}>
                {fc.passed ? "PASS" : "CHECK"}
              </span>{" "}
              <strong>{fc.name}</strong>
              <div className="muted" style={{ marginTop: 2 }}>
                {fc.detail}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* User-Approvable Suggestions */}
      <div>
        <div className="row-between" style={{ marginBottom: 8 }}>
          <div>
            <strong>Proposed ATS Improvements (Approve what is true for you)</strong>
            <div className="muted">
              Only checked suggestions will be applied; unchecked ones are
              strictly ignored.
            </div>
          </div>
          <button
            className="btn accent"
            disabled={busy}
            onClick={() => onOptimize(selectedIds)}
          >
            {busy
              ? "Optimizing & Re-Compiling..."
              : `Optimize for ATS (${selectedIds.length} approved)`}
          </button>
        </div>

        {report.suggestions.length === 0 ? (
          <p className="muted">No additional optimization suggestions needed.</p>
        ) : (
          <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            {report.suggestions.map((sug) => (
              <label
                key={sug.id}
                style={{
                  display: "flex",
                  gap: 10,
                  alignItems: "flex-start",
                  padding: 10,
                  borderRadius: 8,
                  border: "1px solid var(--border)",
                  cursor: "pointer",
                  background: accepted[sug.id] ? "var(--surface-alt)" : "#fff",
                }}
              >
                <input
                  type="checkbox"
                  checked={!!accepted[sug.id]}
                  onChange={() => toggle(sug.id)}
                  style={{ marginTop: 4 }}
                />
                <div>
                  <div className="row" style={{ marginBottom: 2 }}>
                    <strong>{sug.keyword}</strong>
                    <span className="badge">{sug.target_section}</span>
                    <span className="badge partial">
                      {sug.suggestion_type.replace("_", " ")}
                    </span>
                  </div>
                  <div style={{ fontSize: "0.88rem" }}>
                    {sug.proposed_addition}
                  </div>
                  <div className="muted">{sug.rationale}</div>
                </div>
              </label>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
