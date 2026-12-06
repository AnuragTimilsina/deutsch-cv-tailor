import React from "react";
import { Plus, Settings, Sparkles } from "lucide-react";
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
        <div className="brand-top">
          <span className="brand-mark">
            <Sparkles size={16} />
          </span>
          <h1>Deutsch CV Tailor</h1>
        </div>
        <span>AI German &amp; English ATS Studio</span>
      </div>

      <button className="btn primary" onClick={onNewApplication}>
        <Plus size={16} />
        New Application
      </button>

      <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
        <div className="row-between">
          <span
            className="muted"
            style={{
              fontWeight: 700,
              fontSize: "0.72rem",
              letterSpacing: "0.06em",
              textTransform: "uppercase",
            }}
          >
            History ({applications.length})
          </span>
        </div>
        {applications.length === 0 ? (
          <p className="muted" style={{ margin: "4px 0", fontSize: "0.8rem" }}>
            Your tailored applications will appear here.
          </p>
        ) : (
          applications.map((app) => {
            const scores = Object.entries(app.latest_ats_scores)
              .map(([k, v]) => `${k.toUpperCase()} ${v}%`)
              .join(" · ");
            const isActive = activeAppId === app.application_id;
            return (
              <button
                key={app.application_id}
                className={`history-item ${isActive ? "active" : ""}`}
                onClick={() => onSelectApplication(app.application_id)}
              >
                <div style={{ fontWeight: 600, fontSize: "0.86rem" }}>
                  {app.role_title || "Untitled Role"}
                </div>
                <div className="muted" style={{ fontSize: "0.75rem" }}>
                  {app.company || "Company"} · {app.language_mode.toUpperCase()}
                </div>
                {scores && (
                  <div style={{ marginTop: 5 }}>
                    <span className="badge matched">{scores}</span>
                  </div>
                )}
              </button>
            );
          })
        )}
      </div>

      <div
        style={{
          marginTop: "auto",
          display: "flex",
          flexDirection: "column",
          gap: 8,
          paddingTop: 14,
          borderTop: "1px solid var(--sidebar-border)",
        }}
      >
        <div className="status-pill">
          <span
            className={`status-dot ${health?.latex_compiler ? "ok" : "warn"}`}
          />
          <span>
            LaTeX:{" "}
            <strong style={{ color: "#fff" }}>
              {health?.latex_compiler || "Not installed"}
            </strong>
          </span>
        </div>
        <div className="status-pill">
          <span
            className={`status-dot ${health?.gemini_configured ? "ok" : "warn"}`}
          />
          <span>
            Gemini:{" "}
            <strong style={{ color: "#fff" }}>
              {health?.gemini_configured ? "Connected" : "Set API Key"}
            </strong>
          </span>
        </div>
        <button className="btn" onClick={onOpenSettings}>
          <Settings size={15} />
          Settings &amp; API Key
        </button>
      </div>
    </aside>
  );
};
