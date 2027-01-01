import React, { useEffect, useMemo, useState } from "react";
import {
  Check,
  History,
  MoreVertical,
  Pencil,
  Pin,
  PinOff,
  Plus,
  Search,
  Settings,
  Trash2,
  X,
} from "lucide-react";
import type { ApplicationSummary, HealthStatus } from "../types";
import { StudioLogoCanvas } from "./StudioLogoCanvas";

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
  activeProviderLabel: string;
  activeProviderReady: boolean;
}

const SIDEBAR_SPICE_CSS = `
  .hs-brand-badge {
    width: 38px;
    height: 38px;
    border-radius: 10px;
    padding: 5px;
    background: var(--sidebar-surface);
    border: 1px solid rgba(147, 197, 253, 0.25);
    object-fit: contain;
    flex-shrink: 0;
  }

  .hs-new-btn {
    width: 100%;
    justify-content: center;
    background-color: var(--royal-bright) !important;
    border-color: var(--royal-bright) !important;
    box-shadow: 0 6px 18px rgba(37, 99, 235, 0.28);
  }

  .hs-new-btn:hover:not(:disabled) {
    background-color: var(--royal) !important;
    transform: translateY(-1px);
  }

  .hs-search-wrap {
    position: relative;
    margin-top: 8px;
    margin-bottom: 10px;
  }

  .hs-search-icon {
    position: absolute;
    left: 9px;
    top: 50%;
    transform: translateY(-50%);
    color: var(--sidebar-muted);
    pointer-events: none;
  }

  .hs-search-input {
    width: 100%;
    padding: 6px 10px 6px 28px !important;
    font-size: 0.78rem !important;
    border-radius: 8px !important;
    background-color: var(--sidebar-surface) !important;
    border-color: var(--sidebar-border) !important;
    color: var(--sidebar-text) !important;
  }

  .hs-search-input::placeholder {
    color: var(--sidebar-muted);
  }

  .hs-item-wrap {
    position: relative;
    border-radius: 10px;
    transition: transform var(--t-fast) var(--ease-out);
  }

  .hs-item-wrap:hover,
  .hs-item-wrap.menu-open {
    z-index: 5;
  }

  .hs-item {
    width: 100%;
    text-align: left;
    display: block;
    padding: 10px 36px 10px 12px;
    border-radius: 10px;
    border: 1px solid transparent;
    border-left: 3px solid transparent;
    background-color: rgba(255, 255, 255, 0.025);
    color: var(--sidebar-text);
    cursor: pointer;
    transition: background-color var(--t-fast) ease, border-color var(--t-fast) ease;
  }

  .hs-item:hover {
    background-color: var(--sidebar-surface);
    border-color: var(--sidebar-border);
  }

  .hs-item.active {
    background-color: rgba(37, 99, 235, 0.18);
    border-color: rgba(147, 197, 253, 0.34);
    border-left-color: #60a5fa;
  }

  .hs-item.pinned:not(.active) {
    border-left-color: rgba(129, 140, 248, 0.65);
  }

  .hs-score-chip {
    display: inline-flex;
    align-items: center;
    padding: 2px 7px;
    border-radius: 999px;
    font-family: "JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, monospace;
    font-size: 0.68rem;
    font-weight: 600;
    background-color: rgba(59, 130, 246, 0.18);
    color: #bfdbfe;
    border: 1px solid rgba(147, 197, 253, 0.25);
  }

  .hs-rename-box {
    padding: 9px 10px;
    border-radius: 10px;
    background-color: var(--sidebar-surface);
    border: 1px solid rgba(147, 197, 253, 0.45);
    animation: ui-fade-in var(--t-fast) var(--ease-out) both;
  }

  .hs-rename-input {
    width: 100%;
    padding: 5px 8px !important;
    font-size: 0.8rem !important;
    margin-bottom: 7px;
    background-color: var(--sidebar-bg) !important;
    border-color: var(--sidebar-border) !important;
    color: #ffffff !important;
  }

  .hs-footer-btn {
    width: 100%;
    justify-content: center;
    background-color: var(--sidebar-surface) !important;
    border-color: var(--sidebar-border) !important;
    color: var(--sidebar-text) !important;
  }

  .hs-footer-btn:hover:not(:disabled) {
    background-color: rgba(255, 255, 255, 0.09) !important;
    border-color: rgba(147, 197, 253, 0.35) !important;
  }
`;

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
  activeProviderLabel,
  activeProviderReady,
}) => {
  const [openMenuId, setOpenMenuId] = useState<string | null>(null);
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState("");
  const [searchQuery, setSearchQuery] = useState("");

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

  const orderedApps = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const filtered = q
      ? applications.filter((app) =>
        [app.custom_title, app.role_title, app.company, app.language_mode]
          .filter(Boolean)
          .some((v) => v!.toLowerCase().includes(q))
      )
      : applications;

    return [...filtered].sort((a, b) => Number(b.pinned) - Number(a.pinned));
  }, [applications, searchQuery]);

  const pinnedCount = useMemo(
    () => applications.filter((a) => a.pinned).length,
    [applications]
  );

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
      <style>{SIDEBAR_SPICE_CSS}</style>

      <div className="brand">
        <div className="brand-top" style={{ gap: 12 }}>
          <StudioLogoCanvas size={38} accent="#60a5fa" />
          <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
            <h1>Deutsch CV Tailor</h1>
            <span>DE &amp; EN ATS Studio</span>
          </div>
        </div>
      </div>

      <button
        type="button"
        className="btn primary hs-new-btn"
        onClick={onNewApplication}
      >
        <Plus size={16} />
        New Application
      </button>

      <div className="sidebar-history">
        <div className="row-between">
          <span
            className="row"
            style={{
              gap: 5,
              color: "var(--sidebar-muted)",
              fontWeight: 700,
              fontSize: "0.71rem",
              letterSpacing: "0.07em",
              textTransform: "uppercase",
            }}
          >
            <History size={12} />
            Run History ({applications.length})
          </span>
          {pinnedCount > 0 && (
            <span className="mono-tag">{pinnedCount} pinned</span>
          )}
        </div>

        {applications.length > 2 && (
          <div className="hs-search-wrap">
            <Search size={13} className="hs-search-icon" aria-hidden="true" />
            <input
              type="text"
              className="hs-search-input"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Filter roles or firms..."
              aria-label="Filter application history"
            />
          </div>
        )}

        {orderedApps.length === 0 ? (
          <p
            style={{
              margin: "6px 0",
              fontSize: "0.79rem",
              color: "var(--sidebar-muted)",
            }}
          >
            {applications.length === 0
              ? "Tailored runs and ATS snapshots will appear here."
              : "No matching applications."}
          </p>
        ) : (
          orderedApps.map((app) => {
            const scores = Object.entries(app.latest_ats_scores)
              .map(([k, v]) => `${k.toUpperCase()} ${v}%`)
              .join(" · ");
            const isActive = activeAppId === app.application_id;
            const isMenuOpen = openMenuId === app.application_id;
            const isRenaming = renamingId === app.application_id;
            const displayTitle =
              app.custom_title || app.role_title || "Untitled Role";

            if (isRenaming) {
              return (
                <div key={app.application_id} className="hs-rename-box">
                  <input
                    type="text"
                    autoFocus
                    className="hs-rename-input"
                    value={renameDraft}
                    onChange={(e) => setRenameDraft(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") commitRename(app.application_id);
                      if (e.key === "Escape") setRenamingId(null);
                    }}
                  />
                  <div className="row" style={{ gap: 6 }}>
                    <button
                      type="button"
                      className="btn primary"
                      style={{ padding: "4px 8px", fontSize: "0.74rem" }}
                      onClick={() => commitRename(app.application_id)}
                    >
                      <Check size={12} />
                      Save
                    </button>
                    <button
                      type="button"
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
                className={`hs-item-wrap ${isMenuOpen ? "menu-open" : ""}`}
              >
                <button
                  type="button"
                  className={`hs-item ${isActive ? "active" : ""} ${app.pinned ? "pinned" : ""
                    }`}
                  onClick={() => onSelectApplication(app.application_id)}
                >
                  <div
                    style={{
                      fontWeight: 600,
                      fontSize: "0.84rem",
                      display: "flex",
                      alignItems: "center",
                      gap: 5,
                      color: isActive ? "#ffffff" : "var(--sidebar-text)",
                    }}
                  >
                    {app.pinned && (
                      <Pin
                        size={12}
                        color="#93c5fd"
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
                      {displayTitle}
                    </span>
                  </div>
                  <div
                    style={{
                      fontSize: "0.73rem",
                      color: "var(--sidebar-muted)",
                      marginTop: 2,
                    }}
                  >
                    {app.company || "Company"} ·{" "}
                    {app.language_mode.toUpperCase()}
                  </div>
                  {scores && (
                    <div style={{ marginTop: 6 }}>
                      <span className="hs-score-chip">{scores}</span>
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
            className={`status-dot ${activeProviderReady ? "ok" : "warn"}`}
          />
          <span>
            {activeProviderLabel}:{" "}
            <strong style={{ color: "#fff" }}>
              {activeProviderReady ? "Ready" : "Set API Key"}
            </strong>
          </span>
        </div>
        <button
          type="button"
          className="btn hs-footer-btn"
          onClick={onOpenSettings}
        >
          <Settings size={15} />
          AI Provider &amp; Keys
        </button>
      </div>
    </aside>
  );
};