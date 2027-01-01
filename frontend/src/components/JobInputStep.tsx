import React from "react";
import {
  Briefcase,
  CheckCircle2,
  ClipboardPaste,
  FileText,
  Globe2,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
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

const JOB_STEP_CSS = `
  .ji-card {
    border: 1px solid var(--border-strong);
    border-radius: var(--radius);
    background-color: var(--surface);
    box-shadow: var(--shadow);
    overflow: hidden;
  }

  .ji-hero {
    display: flex;
    justify-content: space-between;
    align-items: flex-start;
    gap: 14px;
    flex-wrap: wrap;
    padding: 18px 22px;
    background-color: var(--sidebar-bg);
    color: var(--sidebar-text);
    border-bottom: 1px solid var(--sidebar-border);
  }

  .ji-hero h2 {
    margin: 0 0 4px;
    color: #ffffff;
    font-size: 1.22rem;
  }

  .ji-hero .muted {
    color: var(--sidebar-muted);
  }

  .ji-body {
    padding: 20px 22px;
    display: flex;
    flex-direction: column;
    gap: 16px;
  }

  .ji-context-strip {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    align-items: center;
    padding: 10px 13px;
    border-radius: var(--radius-sm);
    background-color: var(--surface-tint);
    border: 1px solid #bfdbfe;
    color: var(--royal-deep);
    font-size: 0.82rem;
  }

  .ji-textarea-wrap {
    position: relative;
  }

  .ji-meter-row {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 10px;
    margin-top: 6px;
    font-size: 0.78rem;
  }

  .ji-de-box {
    padding: 16px 18px;
    border-radius: var(--radius-sm);
    background-color: var(--surface-alt);
    border: 1px solid var(--border-strong);
    border-left: 3px solid var(--royal);
    animation: ui-slide-down var(--t-fast) var(--ease-out) both;
  }

  .ji-de-checks {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(210px, 1fr));
    gap: 10px;
    margin-top: 10px;
  }

  .ji-check-tile {
    display: flex;
    align-items: flex-start;
    gap: 9px;
    padding: 10px 12px;
    border-radius: 8px;
    border: 1px solid var(--border);
    background-color: var(--surface);
    cursor: pointer;
    transition: border-color var(--t-fast) ease, background-color var(--t-fast) ease;
  }

  .ji-check-tile.checked {
    border-color: #93c5fd;
    background-color: var(--surface-tint);
  }

  .ji-footer {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 12px;
    flex-wrap: wrap;
    padding-top: 6px;
  }
`;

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
      desc: "Makes both a German Lebenslauf and an English CV from the same facts.",
    },
    {
      id: "de",
      title: "German Only",
      tag: "DE",
      desc: "One German Lebenslauf styled for DACH hiring managers.",
    },
    {
      id: "en",
      title: "English Only",
      tag: "EN",
      desc: "One English CV tuned for ATS scanners and international teams.",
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
  const trimmedLen = job.description.trim().length;
  const minChars = 20;
  const isReady = trimmedLen >= minChars;

  return (
    <section className="ji-card" aria-label="Job Description and Language">
      <style>{JOB_STEP_CSS}</style>

      <div className="ji-hero">
        <div>
          <h2>2. Drop the Job Posting</h2>
          <p className="muted" style={{ margin: 0 }}>
            Copy-paste the ad below. No scraping, no guessing—we compare it
            against what you actually have.
          </p>
        </div>
        <span className="mono-tag">
          <Globe2 size={13} style={{ verticalAlign: "-2px", marginRight: 5 }} />
          Paste-Only
        </span>
      </div>

      <div className="ji-body">
        <div className="ji-context-strip">
          <ShieldCheck size={16} style={{ flexShrink: 0 }} />
          <span>
            <strong>Using:</strong> Vault CV +{" "}
            <strong>{activeSideCVCount}</strong> active Secondary CV(s) +
            saved Q&amp;A answers. Missing stuff turns into a quick quiz next.
          </span>
        </div>

        {/* Language selector */}
        <div>
          <div
            style={{
              fontWeight: 700,
              fontSize: "0.84rem",
              marginBottom: 8,
              color: "var(--text)",
            }}
          >
            What should we spit out?
          </div>
          <div className="mode-grid" style={{ marginBottom: 0 }}>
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
                      <CheckCircle2 size={16} color="var(--royal)" />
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
        </div>

        {/* Optional labels */}
        <div className="grid-2">
          <label className="field">
            <span className="row" style={{ gap: 5 }}>
              <Briefcase size={13} color="var(--royal)" />
              Job Title (optional)
            </span>
            <input
              type="text"
              placeholder="e.g., Working Student AI / Backend"
              value={job.role_title}
              onChange={(e) =>
                onChangeJob({ ...job, role_title: e.target.value })
              }
            />
          </label>
          <label className="field">
            <span className="row" style={{ gap: 5 }}>
              <FileText size={13} color="var(--royal)" />
              Company Name (optional)
            </span>
            <input
              type="text"
              placeholder="e.g., Siemens, SAP, local startup"
              value={job.company}
              onChange={(e) => onChangeJob({ ...job, company: e.target.value })}
            />
          </label>
        </div>

        {/* Job description */}
        <div className="ji-textarea-wrap">
          <label className="field">
            <span className="row" style={{ gap: 5 }}>
              <ClipboardPaste size={13} color="var(--royal)" />
              Job Description (paste the whole thing)
            </span>
            <textarea
              rows={11}
              placeholder="Paste duties, must-haves, nice-to-haves, and requirements here..."
              value={job.description}
              onChange={(e) =>
                onChangeJob({ ...job, description: e.target.value })
              }
            />
          </label>
          <div className="ji-meter-row">
            <span className="muted">
              {isReady
                ? "Looks solid—ready to spot keyword gaps."
                : `Paste at least ${minChars} characters so we have something to grade.`}
            </span>
            <span className="mono-tag">{trimmedLen} chars</span>
          </div>
        </div>

        {/* German-specific toggles */}
        {(languageMode === "de" || languageMode === "both") && (
          <div className="ji-de-box">
            <div
              style={{
                fontWeight: 700,
                fontSize: "0.88rem",
                color: "var(--royal-deep)",
              }}
            >
              German CV Extras (optional)
            </div>
            <div className="muted" style={{ fontSize: "0.79rem", marginTop: 2 }}>
              Toggle classic German PDF add-ons. Leave off if you want a
              minimalist ATS look.
            </div>

            <div className="ji-de-checks">
              <label
                className={`ji-check-tile ${germanOptions.include_signature_block ? "checked" : ""
                  }`}
              >
                <input
                  type="checkbox"
                  checked={germanOptions.include_signature_block}
                  onChange={(e) =>
                    onChangeGermanOptions({
                      ...germanOptions,
                      include_signature_block: e.target.checked,
                    })
                  }
                  style={{ marginTop: 2, accentColor: "var(--royal)" }}
                />
                <div>
                  <div style={{ fontWeight: 600, fontSize: "0.84rem" }}>
                    City, Date &amp; Sign Line
                  </div>
                  <div className="muted" style={{ fontSize: "0.75rem" }}>
                    Classic bottom sign-off block.
                  </div>
                </div>
              </label>

              <label
                className={`ji-check-tile ${germanOptions.include_personal_details ? "checked" : ""
                  }`}
              >
                <input
                  type="checkbox"
                  checked={germanOptions.include_personal_details}
                  onChange={(e) =>
                    onChangeGermanOptions({
                      ...germanOptions,
                      include_personal_details: e.target.checked,
                    })
                  }
                  style={{ marginTop: 2, accentColor: "var(--royal)" }}
                />
                <div>
                  <div style={{ fontWeight: 600, fontSize: "0.84rem" }}>
                    Personal Info Row
                  </div>
                  <div className="muted" style={{ fontSize: "0.75rem" }}>
                    Birthday, nationality, visa/permit.
                  </div>
                </div>
              </label>

              <label
                className={`ji-check-tile ${germanOptions.include_photo_placeholder ? "checked" : ""
                  }`}
              >
                <input
                  type="checkbox"
                  checked={germanOptions.include_photo_placeholder}
                  onChange={(e) =>
                    onChangeGermanOptions({
                      ...germanOptions,
                      include_photo_placeholder: e.target.checked,
                    })
                  }
                  style={{ marginTop: 2, accentColor: "var(--royal)" }}
                />
                <div>
                  <div style={{ fontWeight: 600, fontSize: "0.84rem" }}>
                    Photo Slot
                  </div>
                  <div className="muted" style={{ fontSize: "0.75rem" }}>
                    Reserves space for a headshot.
                  </div>
                </div>
              </label>
            </div>

            {germanOptions.include_signature_block && (
              <div className="grid-2" style={{ marginTop: 12 }}>
                <label className="field">
                  Sign-off City (optional)
                  <input
                    type="text"
                    placeholder="Uses your CV city if blank"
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
                  Sign-off Date (optional)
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

        <div className="ji-footer">
          <button type="button" className="btn" onClick={onBack}>
            ← Back to Vault
          </button>
          <button
            type="button"
            className="btn primary"
            disabled={busy || !isReady}
            onClick={onAnalyze}
          >
            <Sparkles size={15} />
            {busy ? "Checking Gaps..." : "Find Gaps & Make Quiz →"}
          </button>
        </div>
      </div>
    </section>
  );
};