import React, { useEffect, useState } from "react";
import {
  Check,
  MoreVertical,
  Pencil,
  Pin,
  PinOff,
  Plus,
  Settings,
  Trash2,
  X,
} from "lucide-react";
import type { ApplicationSummary, HealthStatus } from "../types";

interface Props {
  applications: ApplicationSummary[];
  activeAppId: string | null;
  onSelectApplication: (id: string) => void;
  onPinApplication: (id: string, pinned: boolean) => void;
  onRenameApplication: (id: string, title: string) => void;
  onDeleteApplication: (id: string) => void;
  onNewApplication: () => void;
  onOpenSettings: () => void;
  health: HealthStatus | null;
  hasSessionApiKey?: boolean;
}

export const HistorySidebar: React.FC<Props> = ({
  applications,
  activeAppId,
  onSelectApplication,
  onPinApplication,
  onRenameApplication,
  onDeleteApplication,
  onNewApplication,
  onOpenSettings,
  health,
  hasSessionApiKey = false,
}) => {
  const [openMenuId, setOpenMenuId] = useState<string | null>(null);
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState("");

  useEffect(() => {
    if (!openMenuId) return;
    const closeMenu = () => setOpenMenuId(null);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpenMenuId(null);
    };
    window.addEventListener("click", closeMenu);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("click", closeMenu);
      window.removeEventListener("keydown", onKey);
    };
  }, [openMenuId]);

  const startRename = (app: ApplicationSummary) => {
    setOpenMenuId(null);
    setRenamingId(app.application_id);
    setRenameDraft(app.custom_title || app.role_title || "");
  };

  const commitRename = (id: string) => {
    onRenameApplication(id, renameDraft.trim());
    setRenamingId(null);
  };

  return (
    <aside className="sidebar">
      <div className="brand">
        <div className="brand-top" style={{ gap: 12 }}>
          <img
            src="/logo.svg"
            alt="Deutsch CV Tailor logo"
            className="brand-logo"
          />
          <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
            <h1>Deutsch CV Tailor</h1>
            <span>AI German &amp; English ATS Studio</span>
          </div>
        </div>
      </div>

      <button className="btn primary" onClick={onNewApplication}>
        <Plus size={16} />
        New Application
      </button>

      <div className="sidebar-history">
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
            const isMenuOpen = openMenuId === app.application_id;
            const isRenaming = renamingId === app.application_id;

            if (isRenaming) {
              return (
                <div
                  key={app.application_id}
                  className="history-item active"
                  style={{ padding: "8px 10px" }}
                >
                  <input
                    type="text"
                    autoFocus
                    value={renameDraft}
                    onChange={(e) => setRenameDraft(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") commitRename(app.application_id);
                      if (e.key === "Escape") setRenamingId(null);
                    }}
                    style={{
                      padding: "5px 8px",
                      fontSize: "0.82rem",
                      marginBottom: 6,
                    }}
                  />
                  <div className="row" style={{ gap: 6 }}>
                    <button
                      className="btn primary"
                      style={{ padding: "4px 8px", fontSize: "0.74rem" }}
                      onClick={() => commitRename(app.application_id)}
                    >
                      <Check size={12} />
                      Save
                    </button>
                    <button
                      className="btn"
                      style={{ padding: "4px 8px", fontSize: "0.74rem" }}
                      onClick={() => setRenamingId(null)}
                    >
                      <X size={12} />
                      Cancel
                    </button>
                  </div>
                </div>
              );
            }

            return (
              <div
                key={app.application_id}
                className={`history-item-wrap ${isMenuOpen ? "menu-open" : ""}`}
              >
                <button
                  className={`history-item ${isActive ? "active" : ""}`}
                  onClick={() => onSelectApplication(app.application_id)}
                >
                  <div
                    style={{
                      fontWeight: 600,
                      fontSize: "0.85rem",
                      display: "flex",
                      alignItems: "center",
                      gap: 5,
                    }}
                  >
                    {app.pinned && (
                      <Pin
                        size={12}
                        color="#818cf8"
                        style={{ flexShrink: 0 }}
                      />
                    )}
                    <span
                      style={{
                        overflow: "hidden",
                        textOverflow: "ellipsis",
                        whiteSpace: "nowrap",
                      }}
                    >
                      {app.role_title || "Untitled Role"}
                    </span>
                  </div>
                  <div className="muted" style={{ fontSize: "0.74rem" }}>
                    {app.company || "Company"} ·{" "}
                    {app.language_mode.toUpperCase()}
                  </div>
                  {scores && (
                    <div style={{ marginTop: 5 }}>
                      <span className="badge matched">{scores}</span>
                    </div>
                  )}
                </button>

                <button
                  type="button"
                  className="history-menu-btn"
                  aria-label="Application actions"
                  aria-haspopup="menu"
                  aria-expanded={isMenuOpen}
                  onClick={(e) => {
                    e.stopPropagation();
                    setOpenMenuId(isMenuOpen ? null : app.application_id);
                  }}
                >
                  <MoreVertical size={15} />
                </button>

                {isMenuOpen && (
                  <div
                    className="history-popover"
                    role="menu"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <button
                      type="button"
                      role="menuitem"
                      className="history-popover-item"
                      onClick={() => {
                        setOpenMenuId(null);
                        onPinApplication(app.application_id, !app.pinned);
                      }}
                    >
                      {app.pinned ? <PinOff size={14} /> : <Pin size={14} />}
                      {app.pinned ? "Unpin" : "Pin"}
                    </button>
                    <button
                      type="button"
                      role="menuitem"
                      className="history-popover-item"
                      onClick={() => startRename(app)}
                    >
                      <Pencil size={14} />
                      Rename
                    </button>
                    <button
                      type="button"
                      role="menuitem"
                      className="history-popover-item danger"
                      onClick={() => {
                        setOpenMenuId(null);
                        onDeleteApplication(app.application_id);
                      }}
                    >
                      <Trash2 size={14} />
                      Delete
                    </button>
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>

      <div className="sidebar-footer">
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
            className={`status-dot ${
              health?.gemini_configured || hasSessionApiKey ? "ok" : "warn"
            }`}
          />
          <span>
            Gemini:{" "}
            <strong style={{ color: "#fff" }}>
              {health?.gemini_configured || hasSessionApiKey
                ? "Connected"
                : "Set API Key"}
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
