import React from "react";
import type { HealthStatus, SessionGeminiConfig } from "../types";

interface Props {
  open: boolean;
  onClose: () => void;
  session: SessionGeminiConfig;
  onChange: (next: SessionGeminiConfig) => void;
  health: HealthStatus | null;
}

export const SettingsModal: React.FC<Props> = ({
  open,
  onClose,
  session,
  onChange,
  health,
}) => {
  if (!open) return null;

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="row-between" style={{ marginBottom: 12 }}>
          <h3 style={{ margin: 0 }}>Gemini API &amp; Engine Settings</h3>
          <button className="btn" onClick={onClose}>
            Close
          </button>
        </div>

        <p className="muted" style={{ marginTop: 0 }}>
          Backend <code>.env</code> is used by default. Any key entered here is
          sent only in memory via request headers for this browser session and
          never written to disk.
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
              <option value="gemini-3.5-flash-lite">
                gemini-3.5-flash-lite (Recommended — fast &amp; Free-Tier friendly)
              </option>
              <option value="gemini-4-hydrogen">
                gemini-4-hydrogen (Balanced Gemini 4)
              </option>
              <option value="gemini-4-neon">
                gemini-4-neon (Frontier — Paid tier)
              </option>
              <option value="gemini-4-carbon">
                gemini-4-carbon (Strongest reasoning — Paid tier)
              </option>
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
            <div
              style={{
                fontFamily: '"JetBrains Mono", monospace',
                fontSize: "0.75rem",
                lineHeight: 1.45,
                overflowWrap: "anywhere",
                wordBreak: "break-word",
                width: "100%",
              }}
            >
              {health?.latex_compiler_path ||
                "Run scripts/setup_latex.sh to install tectonic."}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
