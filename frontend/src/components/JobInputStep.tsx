import React from "react";
import type { GermanCVOptions, LanguageMode, PastedJobInput } from "../types";

interface Props {
  job: PastedJobInput;
  languageMode: LanguageMode;
  germanOptions: GermanCVOptions;
  activeSideCVCount: number;
  busy: boolean;
  onChangeJob: (job: PastedJobInput) => void;
  onChangeLanguageMode: (mode: LanguageMode) => void;
  onChangeGermanOptions: (opts: GermanCVOptions) => void;
  onBack: () => void;
  onAnalyze: () => void;
}

export const JobInputStep: React.FC<Props> = ({
  job,
  languageMode,
  germanOptions,
  activeSideCVCount,
  busy,
  onChangeJob,
  onChangeLanguageMode,
  onChangeGermanOptions,
  onBack,
  onAnalyze,
}) => {
  return (
    <div className="card">
      <h2 style={{ marginBottom: 4 }}>2. Paste Job Description &amp; Language</h2>
      <p className="muted" style={{ marginTop: 0 }}>
        Paste the full job description below (German or English). Gap analysis
        will check your Master CV + <strong>{activeSideCVCount}</strong> active
        Side CV(s) + saved Q&amp;A memory.
      </p>

      <div className="grid-3" style={{ marginBottom: 14 }}>
        <label className="field">
          Role Title (optional)
          <input
            type="text"
            placeholder="e.g. Werkstudent AI & Backend"
            value={job.role_title}
            onChange={(e) => onChangeJob({ ...job, role_title: e.target.value })}
          />
        </label>
        <label className="field">
          Company (optional)
          <input
            type="text"
            placeholder="e.g. Siemens / SAP / Startup GmbH"
            value={job.company}
            onChange={(e) => onChangeJob({ ...job, company: e.target.value })}
          />
        </label>
        <label className="field">
          Output CV Language
          <select
            value={languageMode}
            onChange={(e) =>
              onChangeLanguageMode(e.target.value as LanguageMode)
            }
          >
            <option value="both">Both (German Lebenslauf + English CV)</option>
            <option value="de">German only (Lebenslauf)</option>
            <option value="en">English only (CV)</option>
          </select>
        </label>
      </div>

      <label className="field" style={{ marginBottom: 16 }}>
        Job Description (paste full posting)
        <textarea
          rows={11}
          placeholder="Paste the job responsibilities, requirements, and qualifications here..."
          value={job.description}
          onChange={(e) => onChangeJob({ ...job, description: e.target.value })}
        />
      </label>

      {(languageMode === "de" || languageMode === "both") && (
        <div
          style={{
            padding: 14,
            borderRadius: 8,
            background: "var(--surface-alt)",
            marginBottom: 16,
          }}
        >
          <div style={{ fontWeight: 600, marginBottom: 8 }}>
            German Lebenslauf LaTeX Options
          </div>
          <div className="row" style={{ gap: 18 }}>
            <label className="row" style={{ fontSize: "0.88rem" }}>
              <input
                type="checkbox"
                checked={germanOptions.include_signature_block}
                onChange={(e) =>
                  onChangeGermanOptions({
                    ...germanOptions,
                    include_signature_block: e.target.checked,
                  })
                }
              />
              Include Ort, Datum &amp; Signature Footer
            </label>
            <label className="row" style={{ fontSize: "0.88rem" }}>
              <input
                type="checkbox"
                checked={germanOptions.include_personal_details}
                onChange={(e) =>
                  onChangeGermanOptions({
                    ...germanOptions,
                    include_personal_details: e.target.checked,
                  })
                }
              />
              Include Birth Date / Nationality / Work Permit
            </label>
            <label className="row" style={{ fontSize: "0.88rem" }}>
              <input
                type="checkbox"
                checked={germanOptions.include_photo_placeholder}
                onChange={(e) =>
                  onChangeGermanOptions({
                    ...germanOptions,
                    include_photo_placeholder: e.target.checked,
                  })
                }
              />
              Include Bewerbungsfoto Placeholder Box
            </label>
          </div>
        </div>
      )}

      <div className="row-between">
        <button className="btn" onClick={onBack}>
          ← Back to Profile
        </button>
        <button
          className="btn primary"
          disabled={busy || job.description.trim().length < 20}
          onClick={onAnalyze}
        >
          {busy ? "Analyzing Gaps with Gemini..." : "Analyze Gaps & Build Questionnaire →"}
        </button>
      </div>
    </div>
  );
};
