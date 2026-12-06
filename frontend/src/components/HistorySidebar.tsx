import React from "react";
import type { ApplicationSummary, HealthStatus } from "../types";

interface Props {
  applications: ApplicationSummary[];
  activeAppId: string | null;
  onSelectApplication: (id: string) => void;
  onNewApplication: () => void;
  onOpenSettings: () => void;
  health: HealthStatus | null;
}

export const HistorySidebar: React.FC<Props> = ({
  applications,
  activeAppId,
  onSelectApplication,
  onNewApplication,
  onOpenSettings,
  health,
}) => {
  return (
    <aside className="sidebar">
      <div className="brand">
        <h1>Deutsch CV Tailor</h1>
        <span>DE / EN ATS LaTeX CV Studio</span>
      </div>

      <button className="btn primary" onClick={onNewApplication}>
        + New Application
      </button>

      <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
        <div className="row-between">
          <span className="muted" style={{ fontWeight: 600 }}>
            Past Applications ({applications.length})
          </span>
        </div>
        {applications.length === 0 ? (
          <p className="muted" style={{ margin: "4px 0" }}>
            No saved applications yet.
          </p>
        ) : (
          applications.map((app) => {
            const scores = Object.entries(app.latest_ats_scores)
              .map(([k, v]) => `${k.toUpperCase()}: ${v}%`)
              .join(" · ");
            return (
              <button
                key={app.application_id}
                className="history-item"
                style={{
                  borderColor:
                    activeAppId === app.application_id
                      ? "var(--primary)"
                      : undefined,
                }}
                onClick={() => onSelectApplication(app.application_id)}
              >
                <div style={{ fontWeight: 600, fontSize: "0.88rem" }}>
                  {app.role_title || "Untitled Role"}
                </div>
                <div className="muted" style={{ fontSize: "0.78rem" }}>
                  {app.company || "Company"} · {app.language_mode.toUpperCase()}
                </div>
                {scores && (
                  <div style={{ marginTop: 4 }}>
                    <span className="badge matched">{scores}</span>
                  </div>
                )}
              </button>
            );
          })
        )}
      </div>

      <div style={{ marginTop: "auto", display: "flex", flexDirection: "column", gap: 8 }}>
        <div className="muted" style={{ fontSize: "0.78rem" }}>
          LaTeX:{" "}
          <strong>{health?.latex_compiler || "Not installed"}</strong>
          <br />
          Gemini:{" "}
          <strong>
            {health?.gemini_configured ? "Configured (.env)" : "Set key in Settings"}
          </strong>
        </div>
        <button className="btn" onClick={onOpenSettings}>
          Settings &amp; API Key
        </button>
      </div>
    </aside>
  );
};
