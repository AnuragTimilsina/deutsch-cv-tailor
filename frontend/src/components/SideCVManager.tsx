import React, { useState } from "react";
import {
  CheckCircle2,
  FileText,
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

function labelFromFilename(filename: string): string {
  const stem = filename.replace(/\.[^.]+$/, "");
  const cleaned = stem.replace(/[_-]+/g, " ").replace(/\s+/g, " ").trim();
  return cleaned || "Side CV";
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
  const [sideLabel, setSideLabel] = useState("");
  const [sideText, setSideText] = useState("");

  const isFull = sideCVs.length >= maxSideCVs;
  const showComposer = !isFull && (sideCVs.length === 0 || composerOpen);

  const handleFileSelected = (file: File) => {
    const resolvedLabel = sideLabel.trim() || labelFromFilename(file.name);
    onUploadSideCV(resolvedLabel, file);
    setSideLabel("");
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
    const trimmedText = sideText.trim();
    if (!trimmedText) return;
    const resolvedLabel =
      sideLabel.trim() || `Side CV ${sideCVs.length + 1}`;
    onCreateSideCVText(resolvedLabel, trimmedText);
    setSideLabel("");
    setSideText("");
    setComposerOpen(false);
  };

  return (
    <div className="card">
      <div className="row-between" style={{ marginBottom: 10 }}>
        <div>
          <h3>
            Side CVs for Extra Context ({sideCVs.length}/{maxSideCVs})
          </h3>
        </div>

        {isFull ? (
          <span className="badge matched">
            <CheckCircle2 size={13} />
            Max {maxSideCVs}/{maxSideCVs} Attached
          </span>
        ) : sideCVs.length > 0 && !composerOpen ? (
          <button
            className="btn primary"
            disabled={busy}
            onClick={() => setComposerOpen(true)}
          >
            <Plus size={15} />
            Add Another Side CV ({sideCVs.length}/{maxSideCVs})
          </button>
        ) : null}
      </div>

      <div className="alert info" style={{ marginBottom: 14 }}>
        <span>
          <strong>What are Side CVs?</strong> Up to {maxSideCVs} optional
          specialized resumes (e.g. Research CV, Backend CV, German Lebenslauf)
          that supply extra verified projects, metrics, and skills beyond your
          Master CV — reducing repetitive gap questions without inventing
          experience.
        </span>
      </div>

      {/* Uploaded Side CV Cards */}
      {sideCVs.length > 0 && (
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            gap: 10,
            marginBottom: showComposer ? 16 : 0,
          }}
        >
          {sideCVs.map((scv, idx) => (
            <div
              key={scv.id}
              style={{
                padding: "12px 14px",
                border: "1px solid var(--border)",
                borderRadius: 12,
                background: scv.active ? "var(--surface-tint)" : "#fff",
              }}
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
                        ({scv.filename})
                      </span>
                    )}
                  </div>
                  <div
                    className="muted"
                    style={{
                      fontSize: "0.8rem",
                      overflow: "hidden",
                      textOverflow: "ellipsis",
                      display: "-webkit-box",
                      WebkitLineClamp: 2,
                      WebkitBoxOrient: "vertical",
                    }}
                  >
                    {scv.content}
                  </div>
                </div>

                <div className="row" style={{ flexShrink: 0, gap: 8 }}>
                  <label
                    className="row"
                    style={{ fontSize: "0.82rem", cursor: "pointer" }}
                  >
                    <input
                      type="checkbox"
                      checked={scv.active}
                      onChange={(e) => onToggleSideCV(scv.id, e.target.checked)}
                    />
                    Active
                  </label>
                  <button
                    className="btn danger"
                    title="Delete Side CV"
                    aria-label="Delete Side CV"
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

      {/* Consistent Dropzone / Paste Composer (only while < 3) */}
      {showComposer && (
        <div
          style={{
            padding: 16,
            borderRadius: 12,
            border: "1px solid var(--border)",
            background: "#fafbfe",
          }}
        >
          <div className="row-between" style={{ marginBottom: 12 }}>
            <div className="row" style={{ gap: 6 }}>
              <button
                type="button"
                className={`btn ${inputTab === "file" ? "primary" : ""}`}
                style={{ padding: "6px 12px", fontSize: "0.82rem" }}
                onClick={() => setInputTab("file")}
              >
                <UploadCloud size={14} />
                Upload PDF / .tex
              </button>
              <button
                type="button"
                className={`btn ${inputTab === "paste" ? "primary" : ""}`}
                style={{ padding: "6px 12px", fontSize: "0.82rem" }}
                onClick={() => setInputTab("paste")}
              >
                <FileText size={14} />
                Paste Text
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
                Close
              </button>
            )}
          </div>

          <label className="field" style={{ marginBottom: 12 }}>
            Side CV Label (optional — auto-fills from filename)
            <input
              type="text"
              placeholder="e.g. ML Research CV, Backend Werkstudent CV, German Lebenslauf"
              value={sideLabel}
              onChange={(e) => setSideLabel(e.target.value)}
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
              <div style={{ fontWeight: 600, marginBottom: 4 }}>
                Drop a Side CV here, or click to upload
              </div>
              <div className="muted" style={{ marginBottom: 12 }}>
                Supports any <code>.pdf</code>, <code>.tex</code>,{" "}
                <code>.md</code>, or <code>.txt</code> ({sideCVs.length}/
                {maxSideCVs} slots used)
              </div>
              <label
                className="btn primary"
                style={{ cursor: busy ? "wait" : "pointer" }}
              >
                <FileText size={15} />
                {busy ? "Uploading Side CV..." : "Choose Side CV File"}
                <input
                  type="file"
                  accept=".pdf,.tex,.txt,.md,application/pdf"
                  style={{ display: "none" }}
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
            <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
              <label className="field">
                Paste Side CV content
                <textarea
                  rows={4}
                  placeholder="Paste additional CV bullets, research projects, publications, or notes..."
                  value={sideText}
                  onChange={(e) => setSideText(e.target.value)}
                />
              </label>
              <div>
                <button
                  type="button"
                  className="btn primary"
                  disabled={busy || !sideText.trim()}
                  onClick={handlePasteSubmit}
                >
                  <Plus size={15} />
                  Add Side CV
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
