import React, { useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import type { SideCV } from "../types";

interface Props {
  sideCVs: SideCV[];
  maxSideCVs: number;
  busy: boolean;
  onUploadSideCV: (label: string, file: File) => void;
  onCreateSideCVText: (label: string, content: string) => void;
  onToggleSideCV: (id: string, active: boolean) => void;
  onDeleteSideCV: (id: string) => void;
}

export const SideCVManager: React.FC<Props> = ({
  sideCVs,
  maxSideCVs,
  busy,
  onUploadSideCV,
  onCreateSideCVText,
  onToggleSideCV,
  onDeleteSideCV,
}) => {
  const [sideLabel, setSideLabel] = useState("");
  const [sideText, setSideText] = useState("");

  return (
    <div className="card">
      <div className="row-between" style={{ marginBottom: 10 }}>
        <div>
          <h3>
            Side CVs for Extra Context ({sideCVs.length}/{maxSideCVs})
          </h3>
          <span className="muted">
            Attach up to {maxSideCVs} specialized CVs (e.g. Research CV, Backend
            CV, German Lebenslauf). Active Side CVs enrich gap analysis and
            tailoring automatically.
          </span>
        </div>
      </div>

      {sideCVs.length > 0 && (
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            gap: 8,
            marginBottom: 14,
          }}
        >
          {sideCVs.map((scv) => (
            <div
              key={scv.id}
              className="row-between"
              style={{
                padding: "10px 12px",
                border: "1px solid var(--border)",
                borderRadius: 10,
                background: scv.active ? "var(--surface-tint)" : "#fff",
              }}
            >
              <div>
                <strong>{scv.label}</strong>{" "}
                <span className="mono-tag">
                  {scv.source_type.toUpperCase()}
                </span>
                <div className="muted" style={{ fontSize: "0.78rem" }}>
                  {scv.content.slice(0, 130)}
                  {scv.content.length > 130 ? "..." : ""}
                </div>
              </div>
              <div className="row">
                <label className="row" style={{ fontSize: "0.84rem" }}>
                  <input
                    type="checkbox"
                    checked={scv.active}
                    onChange={(e) => onToggleSideCV(scv.id, e.target.checked)}
                  />
                  Active
                </label>
                <button
                  className="btn danger"
                  onClick={() => onDeleteSideCV(scv.id)}
                >
                  <Trash2 size={14} />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {sideCVs.length < maxSideCVs && (
        <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
          <div className="grid-2">
            <label className="field">
              Side CV Label
              <input
                type="text"
                placeholder="e.g. ML Research CV or Backend Werkstudent CV"
                value={sideLabel}
                onChange={(e) => setSideLabel(e.target.value)}
              />
            </label>
            <label className="field">
              Upload PDF / .tex / .txt
              <input
                type="file"
                accept=".pdf,.tex,.txt,.md,application/pdf"
                disabled={busy || !sideLabel.trim()}
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file && sideLabel.trim()) {
                    onUploadSideCV(sideLabel.trim(), file);
                    setSideLabel("");
                  }
                  e.target.value = "";
                }}
              />
            </label>
          </div>
          <label className="field">
            Or paste Side CV text directly
            <textarea
              rows={2}
              placeholder="Paste additional CV bullets, projects, or notes..."
              value={sideText}
              onChange={(e) => setSideText(e.target.value)}
            />
          </label>
          <div>
            <button
              className="btn"
              disabled={busy || !sideLabel.trim() || !sideText.trim()}
              onClick={() => {
                onCreateSideCVText(sideLabel.trim(), sideText.trim());
                setSideLabel("");
                setSideText("");
              }}
            >
              <Plus size={15} />
              Add Side CV from Text
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
