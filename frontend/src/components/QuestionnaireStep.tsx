import React, { useMemo } from "react";
import { BrainCircuit, CheckCircle2, Sparkles } from "lucide-react";
import type { AnalyzeResponse, QuestionnaireAnswer } from "../types";

interface Props {
  analysis: AnalyzeResponse;
  answers: QuestionnaireAnswer[];
  saveToMemory: boolean;
  busy: boolean;
  onChangeAnswer: (questionId: string, value: string) => void;
  onToggleSaveToMemory: (save: boolean) => void;
  onBack: () => void;
  onTailor: () => void;
}

const QUESTIONNAIRE_CSS = `
  .qs-shell {
    display: flex;
    flex-direction: column;
    gap: 14px;
  }

  .qs-hero {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 16px;
    padding: 18px 22px;
    border-radius: var(--radius);
    background:
      radial-gradient(circle at 92% 18%, rgba(37, 99, 235, 0.28), transparent 46%),
      var(--sidebar-bg);
    color: var(--sidebar-text);
    border: 1px solid var(--sidebar-border);
    box-shadow: var(--shadow);
  }

  .qs-hero h2 {
    margin: 0 0 4px;
    color: #ffffff;
    font-size: 1.2rem;
  }

  .qs-ring {
    width: 66px;
    height: 66px;
    border-radius: 50%;
    flex-shrink: 0;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    background: rgba(37, 99, 235, 0.24);
    border: 2px solid #60a5fa;
    color: #ffffff;
    line-height: 1.05;
  }

  .qs-ring strong {
    font-family: "JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, monospace;
    font-size: 1.05rem;
  }

  .qs-ring span {
    font-size: 0.62rem;
    letter-spacing: 0.08em;
    color: #bfdbfe;
  }

  .qs-card {
    padding: 18px 20px;
    border-radius: var(--radius);
    background-color: var(--surface);
    border: 1px solid var(--border-strong);
    box-shadow: var(--shadow);
  }

  .qs-chips {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
  }

  .qs-chip {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    padding: 4px 10px;
    border-radius: 999px;
    font-size: 0.78rem;
    background-color: var(--surface-tint);
    color: var(--royal-deep);
    border: 1px solid #bfdbfe;
  }

  .qs-gap-row {
    display: flex;
    justify-content: space-between;
    align-items: baseline;
    gap: 10px;
    flex-wrap: wrap;
    padding: 8px 12px;
    border-radius: 8px;
    background-color: var(--surface-alt);
    border: 1px solid var(--border);
    border-left: 3px solid var(--royal);
    font-size: 0.84rem;
  }

  .qs-gap-row.hard {
    border-left-color: #dc2626;
  }

  .qs-q-card {
    padding: 14px 16px;
    border-radius: 10px;
    background-color: var(--surface-alt);
    border: 1px solid var(--border);
    transition: border-color var(--t-fast) ease;
  }

  .qs-q-card.answered {
    border-color: #93c5fd;
    background-color: var(--surface-tint);
  }

  .qs-footer {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 12px;
    flex-wrap: wrap;
    padding-top: 4px;
  }
`;

export const QuestionnaireStep: React.FC<Props> = ({
  analysis,
  answers,
  saveToMemory,
  busy,
  onChangeAnswer,
  onToggleSaveToMemory,
  onBack,
  onTailor,
}) => {
  const answeredCount = useMemo(
    () => answers.filter((a) => a.answer.trim().length > 0).length,
    [answers]
  );

  const roleLabel = `${analysis.job_requirements.role_title || "Role"}${analysis.job_requirements.company
      ? ` @ ${analysis.job_requirements.company}`
      : ""
    }`;

  return (
    <div className="qs-shell">
      <style>{QUESTIONNAIRE_CSS}</style>

      {/* Compact Command Header */}
      <section className="qs-hero">
        <div>
          <h2>3. Gap Check &amp; Quick Quiz</h2>
          <div
            className="row"
            style={{ gap: 8, flexWrap: "wrap", fontSize: "0.82rem" }}
          >
            <strong style={{ color: "#ffffff" }}>{roleLabel}</strong>
            <span className="mono-tag">
              JD {analysis.job_requirements.detected_language.toUpperCase()}
            </span>
            {analysis.active_side_cvs_used.length > 0 && (
              <span style={{ color: "var(--sidebar-muted)" }}>
                · Vault + {analysis.active_side_cvs_used.join(", ")}
              </span>
            )}
          </div>
        </div>
        <div className="qs-ring" title="Baseline ATS score before tailoring">
          <strong>{analysis.baseline_ats_score}%</strong>
          <span>BASE</span>
        </div>
      </section>

      {/* Slim Strengths & Gaps Summary */}
      <section className="qs-card">
        <div className="grid-2" style={{ gap: 16 }}>
          <div>
            <div
              style={{
                fontWeight: 700,
                fontSize: "0.84rem",
                marginBottom: 8,
                color: "var(--royal-deep)",
              }}
            >
              Matched Strengths ({analysis.strengths.length})
            </div>
            <div className="qs-chips">
              {analysis.strengths.map((s, idx) => (
                <span key={idx} className="qs-chip">
                  <CheckCircle2 size={12} />
                  {s}
                </span>
              ))}
            </div>
          </div>

          <div>
            <div
              style={{
                fontWeight: 700,
                fontSize: "0.84rem",
                marginBottom: 8,
                color: "var(--text)",
              }}
            >
              Gaps to Watch ({analysis.gaps.length})
            </div>
            {analysis.gaps.length === 0 ? (
              <span className="muted" style={{ fontSize: "0.82rem" }}>
                Clean sweep—no major gaps spotted.
              </span>
            ) : (
              <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                {analysis.gaps.map((g, idx) => {
                  const isHard = g.category !== "likely_unmentioned";
                  return (
                    <div
                      key={idx}
                      className={`qs-gap-row ${isHard ? "hard" : ""}`}
                    >
                      <div className="row" style={{ gap: 6 }}>
                        <strong>{g.requirement}</strong>
                        <span
                          className={`badge ${isHard ? "missing" : "partial"}`}
                        >
                          {isHard ? "Hard Gap" : "Unmentioned"}
                        </span>
                        {g.found_in_side_cv && (
                          <span className="badge matched">
                            {g.found_in_side_cv}
                          </span>
                        )}
                      </div>
                      <span className="muted" style={{ fontSize: "0.77rem" }}>
                        {g.reason}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Focused Gap-Filling Questions */}
      <section className="qs-card">
        <div className="row-between" style={{ marginBottom: 10 }}>
          <div className="row" style={{ gap: 7 }}>
            <BrainCircuit size={17} color="var(--royal)" />
            <h3 style={{ margin: 0 }}>Receipts Only (Skip What You Don&apos;t Have)</h3>
          </div>
          {analysis.questions.length > 0 && (
            <span className="mono-tag">
              {answeredCount}/{analysis.questions.length} answered
            </span>
          )}
        </div>

        {analysis.questions.length === 0 ? (
          <p className="muted" style={{ margin: 0, fontSize: "0.85rem" }}>
            Nothing missing worth asking. Hit generate to tailor your CV.
          </p>
        ) : (
          <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
            {analysis.questions.map((q, idx) => {
              const current =
                answers.find((a) => a.question_id === q.id)?.answer || "";
              const hasAnswer = current.trim().length > 0;
              return (
                <div
                  key={q.id}
                  className={`qs-q-card ${hasAnswer ? "answered" : ""}`}
                >
                  <div className="row" style={{ gap: 6, marginBottom: 5 }}>
                    <span className="mono-tag">Q{idx + 1}</span>
                    {q.target_requirement && (
                      <span className="badge partial">
                        {q.target_requirement}
                      </span>
                    )}
                  </div>
                  <div
                    style={{
                      fontWeight: 600,
                      fontSize: "0.9rem",
                      marginBottom: q.hint ? 3 : 7,
                    }}
                  >
                    {q.question}
                  </div>
                  {q.hint && (
                    <div
                      className="muted"
                      style={{ fontSize: "0.78rem", marginBottom: 7 }}
                    >
                      {q.hint}
                    </div>
                  )}
                  <textarea
                    rows={2}
                    placeholder="Real tools, numbers, or leave blank to skip..."
                    value={current}
                    onChange={(e) => onChangeAnswer(q.id, e.target.value)}
                  />
                </div>
              );
            })}
          </div>
        )}

        <label
          className="row"
          style={{
            marginTop: 14,
            fontSize: "0.84rem",
            cursor: "pointer",
            color: "var(--text)",
          }}
        >
          <input
            type="checkbox"
            checked={saveToMemory}
            style={{ accentColor: "var(--royal)" }}
            onChange={(e) => onToggleSaveToMemory(e.target.checked)}
          />
          Save answers to Q&amp;A Memory for future applications
        </label>
      </section>

      <div className="qs-footer">
        <button type="button" className="btn" onClick={onBack}>
          ← Back to Job
        </button>
        <button
          type="button"
          className="btn primary"
          disabled={busy}
          onClick={onTailor}
        >
          <Sparkles size={15} />
          {busy ? "Forging CV & ATS Audit..." : "Forge Tailored CV & ATS →"}
        </button>
      </div>
    </div>
  );
};