import React from "react";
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
  return (
    <div>
      <div className="card">
        <div className="row-between" style={{ marginBottom: 12 }}>
          <div>
            <h2 style={{ marginBottom: 4 }}>3. Gap Analysis &amp; Questionnaire</h2>
            <span className="muted">
              Target:{" "}
              <strong>
                {analysis.job_requirements.role_title || "Role"}
                {analysis.job_requirements.company
                  ? ` @ ${analysis.job_requirements.company}`
                  : ""}
              </strong>{" "}
              · Detected JD language:{" "}
              <strong>
                {analysis.job_requirements.detected_language.toUpperCase()}
              </strong>
            </span>
          </div>
          <div className="score-circle" title="Baseline ATS match before tailoring">
            <span>{analysis.baseline_ats_score}%</span>
            <span style={{ fontSize: "0.62rem", fontWeight: 500 }}>BASE</span>
          </div>
        </div>

        {analysis.active_side_cvs_used.length > 0 && (
          <div className="alert info">
            Checked against Master CV + Side CVs:{" "}
            <strong>{analysis.active_side_cvs_used.join(", ")}</strong>
          </div>
        )}

        <div className="grid-2">
          <div>
            <h3>Verified Strengths</h3>
            <ul style={{ marginTop: 0, paddingLeft: 18 }}>
              {analysis.strengths.map((s, idx) => (
                <li key={idx} style={{ marginBottom: 4 }}>
                  {s}
                </li>
              ))}
            </ul>
          </div>
          <div>
            <h3>Identified Gaps</h3>
            {analysis.gaps.length === 0 ? (
              <p className="muted">No major gaps detected!</p>
            ) : (
              <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                {analysis.gaps.map((g, idx) => (
                  <div
                    key={idx}
                    style={{
                      padding: 10,
                      borderRadius: 8,
                      border: "1px solid var(--border)",
                    }}
                  >
                    <div className="row" style={{ marginBottom: 4 }}>
                      <strong>{g.requirement}</strong>
                      <span
                        className={`badge ${
                          g.category === "likely_unmentioned"
                            ? "partial"
                            : "missing"
                        }`}
                      >
                        {g.category === "likely_unmentioned"
                          ? "Likely Unmentioned"
                          : "Hard Gap"}
                      </span>
                      {g.found_in_side_cv && (
                        <span className="badge matched">
                          Found in {g.found_in_side_cv}
                        </span>
                      )}
                    </div>
                    <div className="muted">{g.reason}</div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      <div className="card">
        <h3>Targeted Gap-Filling Questions</h3>
        <p className="muted" style={{ marginTop: 0 }}>
          Answer any questions where you have real experience, coursework, or
          project context. Leave blank to skip — Gemini will never fabricate
          missing skills.
        </p>

        {analysis.questions.length === 0 ? (
          <p className="muted">
            Your Master CV and Side CVs already cover the job requirements well.
            Proceed directly to tailoring!
          </p>
        ) : (
          <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
            {analysis.questions.map((q, idx) => {
              const current =
                answers.find((a) => a.question_id === q.id)?.answer || "";
              return (
                <div
                  key={q.id}
                  style={{
                    padding: 14,
                    borderRadius: 8,
                    border: "1px solid var(--border)",
                    background: "var(--surface-alt)",
                  }}
                >
                  <div className="row" style={{ marginBottom: 6 }}>
                    <span className="badge">Q{idx + 1}</span>
                    {q.target_requirement && (
                      <span className="badge partial">
                        {q.target_requirement}
                      </span>
                    )}
                  </div>
                  <div style={{ fontWeight: 600, marginBottom: 4 }}>
                    {q.question}
                  </div>
                  {q.hint && (
                    <div className="muted" style={{ marginBottom: 8 }}>
                      Hint: {q.hint}
                    </div>
                  )}
                  <textarea
                    rows={2}
                    placeholder="Type concrete tools, project details, metrics — or leave blank to skip..."
                    value={current}
                    onChange={(e) => onChangeAnswer(q.id, e.target.value)}
                  />
                </div>
              );
            })}
          </div>
        )}

        <div className="row-between" style={{ marginTop: 18 }}>
          <label className="row" style={{ fontSize: "0.9rem" }}>
            <input
              type="checkbox"
              checked={saveToMemory}
              onChange={(e) => onToggleSaveToMemory(e.target.checked)}
            />
            Save non-empty answers to my Master Q&amp;A Memory for future jobs
          </label>
        </div>
      </div>

      <div className="row-between">
        <button className="btn" onClick={onBack}>
          ← Back to Job Description
        </button>
        <button className="btn primary" disabled={busy} onClick={onTailor}>
          {busy
            ? "Tailoring CV, Compiling LaTeX & Auditing ATS..."
            : "Generate Tailored CV & Run ATS Check →"}
        </button>
      </div>
    </div>
  );
};
