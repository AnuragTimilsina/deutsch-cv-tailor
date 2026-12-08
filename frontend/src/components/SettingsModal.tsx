import React, { useEffect } from "react";
import type { HealthStatus, SessionGeminiConfig } from "../types";

interface Props {
  open: boolean;
  onClose: () => void;
  session: SessionGeminiConfig;
  onChange: (next: SessionGeminiConfig) => void;
  health: HealthStatus | null;
}

const KNOWN_MODELS = [
  {
    value: "gemini-3.5-flash-lite",
    label: "gemini-3.5-flash-lite (Recommended — fast & Free-Tier friendly)",
  },
  {
    value: "gemini-4-hydrogen",
    label: "gemini-4-hydrogen (Balanced Gemini 4)",
  },
  {
    value: "gemini-4-neon",
    label: "gemini-4-neon (Frontier — Paid tier)",
  },
  {
    value: "gemini-4-carbon",
    label: "gemini-4-carbon (Strongest reasoning — Paid tier)",
  },
];

export const SettingsModal: React.FC<Props> = ({
  open,
  onClose,
  session,
  onChange,
  health,
}) => {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;

  const hasCustomModel =
    Boolean(session.model) &&
    !KNOWN_MODELS.some((m) => m.value === session.model);

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="settings-modal-title"
      onClick={onClose}
    >
      <div className="modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="row-between" style={{ marginBottom: 12 }}>
          <h3 id="settings-modal-title" style={{ margin: 0 }}>
            Gemini API &amp; Engine Settings
          </h3>
          <button type="button" className="btn" onClick={onClose}>
            Close
          </button>
        </div>

        <p className="muted" style={{ marginTop: 0 }}>
          Backend <code>.env</code> is used by default. Any key entered here is
          sent only in memory via request headers for this browser session and
          never written to disk. Note: CV text (and scanned PDFs) + job
          descriptions are sent to the Google Gemini API for inference.
        </p>

        <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
          <label className="field">
            Session GEMINI_API_KEY (optional override)
            <input
              type="password"
              placeholder={
                health?.gemini_configured
                  ? "Using backend .env key (leave blank to keep)"
                  : "Paste your Gemini API key..."
              }
              value={session.apiKey}
              onChange={(e) =>
                onChange({ ...session, apiKey: e.target.value })
              }
            />
          </label>

          <label className="field">
            Gemini Model
            <select
              value={session.model}
              onChange={(e) => onChange({ ...session, model: e.target.value })}
            >
              {hasCustomModel && (
                <option value={session.model}>
                  {session.model} (Configured in backend .env)
                </option>
              )}
              {KNOWN_MODELS.map((m) => (
                <option key={m.value} value={m.value}>
                  {m.label}
                </option>
              ))}
            </select>
          </label>

          <div
            className="alert info"
            style={{
              marginBottom: 0,
              flexDirection: "column",
              gap: 4,
            }}
          >
            <div className="row" style={{ gap: 6 }}>
              <strong>LaTeX Compiler:</strong>
              {health?.latex_compiler ? (
                <span className="badge matched">{health.latex_compiler}</span>
              ) : (
                <span className="badge missing">Not detected</span>
              )}
            </div>
            <div className="muted" style={{ fontSize: "0.78rem" }}>
              {health?.latex_compiler
                ? "Local TeX engine ready for direct PDF compilation."
                : "Run scripts/setup_latex.sh to install tectonic."}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
