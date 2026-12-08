import React from "react";
import { CheckCircle2, Globe2, Sparkles } from "lucide-react";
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

const LANGUAGE_CARDS: {
  id: LanguageMode;
  title: string;
  tag: string;
  desc: string;
}[] = [
  {
    id: "both",
    title: "German + English",
    tag: "DE + EN",
    desc: "Generate both a German Lebenslauf and an English ATS CV in sync.",
  },
  {
    id: "de",
    title: "German Only",
    tag: "DE",
    desc: "Tailored German Lebenslauf following DIN & DACH conventions.",
  },
  {
    id: "en",
    title: "English Only",
    tag: "EN",
    desc: "Clean international English ATS CV for tech & research roles.",
  },
];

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
      <div className="row-between" style={{ marginBottom: 14 }}>
        <div>
          <h2>2. Paste Job Description &amp; Choose Language</h2>
          <p className="muted" style={{ margin: 0 }}>
            Paste any German or English job posting. Gemini will cross-check your
            Master CV + <strong>{activeSideCVCount}</strong> active Side CV(s) +
            Q&amp;A memory.
          </p>
        </div>
        <span className="badge">
          <Globe2 size={13} />
          Paste-Only · Zero Scraping
        </span>
      </div>

      {/* Modern Selectable Language Cards */}
      <div className="mode-grid">
        {LANGUAGE_CARDS.map((card) => {
          const selected = languageMode === card.id;
          return (
            <button
              key={card.id}
              type="button"
              aria-pressed={selected}
              className={`mode-card ${selected ? "selected" : ""}`}
              onClick={() => onChangeLanguageMode(card.id)}
            >
              <div className="mode-card-title">
                <span>{card.title}</span>
                {selected ? (
                  <CheckCircle2 size={16} color="var(--primary)" />
                ) : (
                  <span className="mono-tag">{card.tag}</span>
                )}
              </div>
              <span className="muted" style={{ fontSize: "0.78rem" }}>
                {card.desc}
              </span>
            </button>
          );
        })}
      </div>

      <div className="grid-2" style={{ marginBottom: 14 }}>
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
            padding: 15,
            borderRadius: 12,
            background: "var(--surface-tint)",
            border: "1px solid #c7d2fe",
            marginBottom: 18,
          }}
        >
          <div
            style={{
              fontWeight: 700,
              fontSize: "0.86rem",
              marginBottom: 8,
              color: "var(--primary)",
            }}
          >
            German Lebenslauf LaTeX Options
          </div>
          <div className="row" style={{ gap: 18 }}>
            <label className="row" style={{ fontSize: "0.86rem" }}>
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
              Ort, Datum &amp; Signature Footer
            </label>
            <label className="row" style={{ fontSize: "0.86rem" }}>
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
              Birth Date / Nationality / Work Permit
            </label>
            <label className="row" style={{ fontSize: "0.86rem" }}>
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
              Bewerbungsfoto Placeholder Box
            </label>
          </div>
          {germanOptions.include_signature_block && (
            <div className="grid-2" style={{ marginTop: 10 }}>
              <label className="field">
                Signature Place / Ort (optional)
                <input
                  type="text"
                  placeholder="Defaults to your CV location"
                  value={germanOptions.signature_place}
                  onChange={(e) =>
                    onChangeGermanOptions({
                      ...germanOptions,
                      signature_place: e.target.value,
                    })
                  }
                />
              </label>
              <label className="field">
                Signature Date / Datum (optional)
                <input
                  type="text"
                  placeholder="DD.MM.YYYY (defaults to today)"
                  value={germanOptions.signature_date}
                  onChange={(e) =>
                    onChangeGermanOptions({
                      ...germanOptions,
                      signature_date: e.target.value,
                    })
                  }
                />
              </label>
            </div>
          )}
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
          <Sparkles size={15} />
          {busy
            ? "Analyzing Gaps..."
            : "Analyze Gaps & Build Questionnaire →"}
        </button>
      </div>
    </div>
  );
};
