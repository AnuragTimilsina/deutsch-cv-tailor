import React, { useState } from "react";
import {
  CheckCircle2,
  FileText,
  Layers,
  Plus,
  Trash2,
  UploadCloud,
  X,
} from "lucide-react";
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

const SECONDARY_CV_CSS = `
  .scv-card {
    border: 1px solid var(--border);
    border-radius: var(--radius);
    background-color: var(--surface);
    box-shadow: var(--shadow);
    overflow: hidden;
    margin-bottom: 18px;
  }

  .scv-header {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 12px;
    flex-wrap: wrap;
    padding: 14px 20px;
    background-color: var(--surface-alt);
    border-bottom: 1px solid var(--border);
  }

  .scv-body {
    padding: 18px 20px;
    display: flex;
    flex-direction: column;
    gap: 14px;
  }

  .scv-item {
    padding: 12px 15px;
    border-radius: var(--radius-sm);
    border: 1px solid var(--border);
    border-left: 3px solid var(--border-strong);
    background-color: var(--surface);
    transition: border-color var(--t-fast) ease, background-color var(--t-fast) ease;
  }

  .scv-item.active {
    border-color: #93c5fd;
    border-left-color: var(--royal);
    background-color: var(--surface-tint);
  }

  .scv-item.inactive {
    opacity: 0.78;
  }

  .scv-excerpt {
    font-size: 0.81rem;
    color: var(--muted);
    overflow: hidden;
    text-overflow: ellipsis;
    display: -webkit-box;
    -webkit-line-clamp: 2;
    -webkit-box-orient: vertical;
  }

  .scv-toggle {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    padding: 5px 10px;
    border-radius: 999px;
    border: 1px solid var(--border);
    background-color: var(--surface);
    font-size: 0.78rem;
    font-weight: 600;
    color: var(--text);
    cursor: pointer;
    transition: border-color var(--t-fast) ease, background-color var(--t-fast) ease;
  }

  .scv-item.active .scv-toggle {
    border-color: #93c5fd;
    background-color: #ffffff;
    color: var(--royal-deep);
  }

  .scv-composer {
    padding: 16px;
    border-radius: var(--radius-sm);
    border: 1px solid var(--border-strong);
    background-color: var(--surface-alt);
    animation: ui-slide-down var(--t-fast) var(--ease-out) both;
  }

  .scv-tabs {
    display: inline-flex;
    padding: 3px;
    border-radius: 9px;
    background-color: var(--surface);
    border: 1px solid var(--border);
    gap: 3px;
  }

  .scv-tab {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    padding: 5px 11px;
    border: none;
    border-radius: 7px;
    background: transparent;
    color: var(--muted);
    font-size: 0.8rem;
    font-weight: 600;
    cursor: pointer;
  }

  .scv-tab.active {
    background-color: var(--royal);
    color: #ffffff;
  }
`;

function labelFromFilename(filename: string): string {
  const stem = filename.replace(/\.[^.]+$/, "");
  const cleaned = stem.replace(/[_-]+/g, " ").replace(/\s+/g, " ").trim();
  return cleaned || "Secondary CV";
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
  const [composerOpen, setComposerOpen] = useState(false);
  const [inputTab, setInputTab] = useState<"file" | "paste">("file");
  const [dragging, setDragging] = useState(false);
  const [secondaryLabel, setSecondaryLabel] = useState("");
  const [secondaryText, setSecondaryText] = useState("");

  const isFull = sideCVs.length >= maxSideCVs;
  const showComposer = !isFull && (sideCVs.length === 0 || composerOpen);
  const activeCount = sideCVs.filter((s) => s.active).length;

  const handleFileSelected = (file: File) => {
    const resolvedLabel =
      secondaryLabel.trim() || labelFromFilename(file.name);
    onUploadSideCV(resolvedLabel, file);
    setSecondaryLabel("");
    setComposerOpen(false);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setDragging(false);
    if (busy || isFull) return;
    const file = e.dataTransfer.files?.[0];
    if (file) handleFileSelected(file);
  };

  const handlePasteSubmit = () => {
    const trimmedText = secondaryText.trim();
    if (!trimmedText) return;
    const resolvedLabel =
      secondaryLabel.trim() || `Secondary CV ${sideCVs.length + 1}`;
    onCreateSideCVText(resolvedLabel, trimmedText);
    setSecondaryLabel("");
    setSecondaryText("");
    setComposerOpen(false);
  };

  return (
    <section className="scv-card" aria-label="Secondary CVs">
      <style>{SECONDARY_CV_CSS}</style>

      <div className="scv-header">
        <div className="row" style={{ gap: 8 }}>
          <Layers size={16} color="var(--royal)" />
          <h3 style={{ margin: 0 }}>Secondary CVs</h3>
          <span className="mono-tag">
            {activeCount} active · {sideCVs.length}/{maxSideCVs} slots
          </span>
        </div>

        {isFull ? (
          <span className="badge matched">
            <CheckCircle2 size={13} />
            Slot Limit Reached ({maxSideCVs}/{maxSideCVs})
          </span>
        ) : sideCVs.length > 0 && !composerOpen ? (
          <button
            type="button"
            className="btn primary"
            disabled={busy}
            onClick={() => setComposerOpen(true)}
          >
            <Plus size={15} />
            Attach Secondary CV ({sideCVs.length}/{maxSideCVs})
          </button>
        ) : null}
      </div>

      <div className="scv-body">
        <div className="alert info" style={{ margin: 0 }}>
          <span>
            <strong>Companion Resumes:</strong> Attach up to {maxSideCVs}{" "}
            targeted variants (e.g. Research CV, Systems Track, German{" "}
            <em>Lebenslauf</em>) to supply extra verified metrics and projects
            without cluttering your vault.
          </span>
        </div>

        {sideCVs.length > 0 && (
          <div style={{ display: "flex", flexDirection: "column", gap: 9 }}>
            {sideCVs.map((scv, idx) => (
              <div
                key={scv.id}
                className={`scv-item ${scv.active ? "active" : "inactive"}`}
              >
                <div
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "flex-start",
                    gap: 12,
                  }}
                >
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div className="row" style={{ gap: 6, marginBottom: 4 }}>
                      <span className="mono-tag">#{idx + 1}</span>
                      <strong>{scv.label}</strong>
                      <span className="mono-tag">
                        {scv.source_type.toUpperCase()}
                      </span>
                      {scv.filename && (
                        <span className="muted" style={{ fontSize: "0.75rem" }}>
                          {scv.filename}
                        </span>
                      )}
                    </div>
                    <div className="scv-excerpt">{scv.content}</div>
                  </div>

                  <div className="row" style={{ flexShrink: 0, gap: 7 }}>
                    <label className="scv-toggle">
                      <input
                        type="checkbox"
                        checked={scv.active}
                        onChange={(e) =>
                          onToggleSideCV(scv.id, e.target.checked)
                        }
                        style={{ accentColor: "var(--royal)" }}
                      />
                      {scv.active ? "Included" : "Paused"}
                    </label>
                    <button
                      type="button"
                      className="btn danger"
                      title="Remove secondary CV"
                      aria-label={`Remove ${scv.label}`}
                      style={{ padding: "6px 9px" }}
                      onClick={() => onDeleteSideCV(scv.id)}
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}

        {showComposer && (
          <div className="scv-composer">
            <div className="row-between" style={{ marginBottom: 12 }}>
              <div className="scv-tabs" role="tablist">
                <button
                  type="button"
                  role="tab"
                  aria-selected={inputTab === "file"}
                  className={`scv-tab ${inputTab === "file" ? "active" : ""}`}
                  onClick={() => setInputTab("file")}
                >
                  <UploadCloud size={14} />
                  Upload File
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={inputTab === "paste"}
                  className={`scv-tab ${inputTab === "paste" ? "active" : ""}`}
                  onClick={() => setInputTab("paste")}
                >
                  <FileText size={14} />
                  Paste Excerpt
                </button>
              </div>

              {sideCVs.length > 0 && (
                <button
                  type="button"
                  className="btn"
                  style={{ padding: "5px 10px", fontSize: "0.78rem" }}
                  onClick={() => setComposerOpen(false)}
                >
                  <X size={13} />
                  Cancel
                </button>
              )}
            </div>

            <label className="field" style={{ marginBottom: 12 }}>
              Variant Label (optional — defaults to filename)
              <input
                type="text"
                placeholder="e.g., Embedded Systems Track, Thesis & Papers, DE Lebenslauf"
                value={secondaryLabel}
                onChange={(e) => setSecondaryLabel(e.target.value)}
              />
            </label>

            {inputTab === "file" ? (
              <div
                className={`dropzone ${dragging ? "dragging" : ""}`}
                style={{ marginBottom: 0, padding: "20px 16px" }}
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragging(true);
                }}
                onDragLeave={() => setDragging(false)}
                onDrop={handleDrop}
              >
                <div
                  className="dropzone-icon"
                  style={{ width: 40, height: 40, marginBottom: 8 }}
                >
                  <UploadCloud size={18} />
                </div>
                <div style={{ fontWeight: 700, marginBottom: 4 }}>
                  Drop a secondary CV here, or browse
                </div>
                <div className="muted" style={{ marginBottom: 12 }}>
                  <code>.pdf</code>, <code>.tex</code>, <code>.md</code>, or{" "}
                  <code>.txt</code> ({sideCVs.length}/{maxSideCVs} slots used)
                </div>
                <label
                  className="btn primary"
                  style={{ cursor: busy ? "wait" : "pointer" }}
                >
                  <FileText size={15} />
                  {busy ? "Uploading Secondary CV..." : "Choose Secondary CV"}
                  <input
                    type="file"
                    className="sr-only"
                    accept=".pdf,.tex,.txt,.md,application/pdf"
                    disabled={busy}
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (file) handleFileSelected(file);
                      e.target.value = "";
                    }}
                  />
                </label>
              </div>
            ) : (
              <div
                style={{ display: "flex", flexDirection: "column", gap: 10 }}
              >
                <label className="field">
                  Secondary CV Content
                  <textarea
                    rows={4}
                    placeholder="Paste supplementary bullets, lab work, awards, or domain notes..."
                    value={secondaryText}
                    onChange={(e) => setSecondaryText(e.target.value)}
                  />
                </label>
                <div>
                  <button
                    type="button"
                    className="btn primary"
                    disabled={busy || !secondaryText.trim()}
                    onClick={handlePasteSubmit}
                  >
                    <Plus size={15} />
                    Save Secondary CV
                  </button>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </section>
  );
};