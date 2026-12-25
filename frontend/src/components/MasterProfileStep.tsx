import React, { useEffect, useMemo, useState } from "react";
import {
  Camera,
  Check,
  CheckCircle2,
  Code2,
  Eye,
  FileText,
  Layers,
  Loader2,
  Pencil,
  Save,
  Search,
  Trash2,
  UploadCloud,
  X,
} from "lucide-react";
import type { MasterCV, QAMemoryEntry, SideCV } from "../types";
import { ExtractedProfileCards } from "./ExtractedProfileCards";
import { SideCVManager } from "./SideCVManager";

export interface ImportProgressState {
  active: boolean;
  filename: string;
  fileSizeBytes: number;
  stage: 1 | 2 | 3 | 4;
  elapsedSeconds: number;
}

interface Props {
  masterCV: MasterCV;
  sideCVs: SideCV[];
  qaMemory: QAMemoryEntry[];
  maxSideCVs: number;
  busy: boolean;
  importProgress: ImportProgressState | null;
  uploadedSource: {
    filename: string;
    isPdf: boolean;
    objectUrl?: string;
    textContent?: string;
  } | null;
  onCancelImport: () => void;
  onUpdateMasterCV: (cv: MasterCV) => void;
  onSaveMasterCV: () => void;
  onClearMasterCV: () => void;
  onImportFile: (file: File) => void;
  onUploadSideCV: (label: string, file: File) => void;
  onCreateSideCVText: (label: string, content: string) => void;
  onToggleSideCV: (id: string, active: boolean) => void;
  onDeleteSideCV: (id: string) => void;
  onUpdateQAMemory: (id: string, answer: string) => void;
  onDeleteQAMemory: (id: string) => void;
  hasPhoto: boolean;
  photoVersion: number;
  onOpenPhotoUpload: () => void;
  onDeletePhoto: () => void;
  onNext: () => void;
}

const MASTER_STEP_CSS = `
  .mp-banner {
    display: flex;
    justify-content: space-between;
    align-items: flex-start;
    gap: 16px;
    flex-wrap: wrap;
    padding: 18px 22px;
    margin-bottom: 16px;
    border-radius: var(--radius);
    background-color: var(--sidebar-bg);
    color: var(--sidebar-text);
    border: 1px solid var(--sidebar-border);
  }

  .mp-banner h2 {
    margin: 0 0 4px;
    color: #ffffff;
    font-size: 1.24rem;
  }

  .mp-banner .muted {
    color: var(--sidebar-muted);
  }

  .mp-banner .btn {
    background-color: var(--sidebar-surface);
    border-color: var(--sidebar-border);
    color: var(--sidebar-text);
  }

  .mp-banner .btn:hover:not(:disabled) {
    background-color: rgba(255, 255, 255, 0.09);
  }

  .mp-banner .btn.primary {
    background-color: var(--royal-bright);
    border-color: var(--royal-bright);
    color: #ffffff;
  }

  .mp-banner .btn.primary:hover:not(:disabled) {
    background-color: var(--royal);
  }

  .mp-avatar {
    width: 36px;
    height: 36px;
    border-radius: 8px;
    object-fit: cover;
    border: 1.5px solid #60a5fa;
  }

  .mp-summary-strip {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 12px;
    flex-wrap: wrap;
    margin-bottom: 14px;
    padding-bottom: 12px;
    border-bottom: 1px solid var(--border);
  }

  .mp-qa-card {
    padding: 12px 14px;
    border-radius: var(--radius-sm);
    border: 1px solid var(--border);
    border-left: 3px solid transparent;
    background-color: var(--surface);
    transition: border-color var(--t-fast) ease, background-color var(--t-fast) ease;
  }

  .mp-qa-card.editing {
    border-color: #93c5fd;
    border-left-color: var(--royal);
    background-color: var(--surface-tint);
  }

  .mp-footer-bar {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 12px;
    flex-wrap: wrap;
    padding: 14px 20px;
    border-radius: var(--radius);
    background-color: var(--surface);
    border: 1px solid var(--border);
    box-shadow: var(--shadow);
  }
`;

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function formatTimer(seconds: number): string {
  const m = Math.floor(seconds / 60)
    .toString()
    .padStart(2, "0");
  const s = (seconds % 60).toString().padStart(2, "0");
  return `${m}:${s}`;
}

export const MasterProfileStep: React.FC<Props> = ({
  masterCV,
  sideCVs,
  qaMemory,
  maxSideCVs,
  busy,
  importProgress,
  uploadedSource,
  onCancelImport,
  onUpdateMasterCV,
  onSaveMasterCV,
  onClearMasterCV,
  onImportFile,
  onUploadSideCV,
  onCreateSideCVText,
  onToggleSideCV,
  onDeleteSideCV,
  onUpdateQAMemory,
  onDeleteQAMemory,
  hasPhoto,
  photoVersion,
  onOpenPhotoUpload,
  onDeletePhoto,
  onNext,
}) => {
  const [dragging, setDragging] = useState(false);
  const [showSplitWorkbench, setShowSplitWorkbench] = useState(true);
  const [viewTab, setViewTab] = useState<"cards" | "form" | "json">("cards");
  const [jsonDraft, setJsonDraft] = useState("");
  const [jsonError, setJsonError] = useState<string | null>(null);
  const [editingQaId, setEditingQaId] = useState<string | null>(null);
  const [qaDraft, setQaDraft] = useState("");
  const [qaQuery, setQaQuery] = useState("");

  const hasStructuredData =
    Boolean(masterCV.contact.full_name) ||
    masterCV.experience.length > 0 ||
    masterCV.education.length > 0 ||
    masterCV.projects.length > 0;

  useEffect(() => {
    if (viewTab === "json") {
      setJsonDraft(JSON.stringify(masterCV, null, 2));
    }
  }, [masterCV, viewTab]);

  const filteredQA = useMemo(() => {
    const q = qaQuery.trim().toLowerCase();
    if (!q) return qaMemory;
    return qaMemory.filter(
      (entry) =>
        entry.question.toLowerCase().includes(q) ||
        entry.answer.toLowerCase().includes(q)
    );
  }, [qaMemory, qaQuery]);

  const handleApplyJson = () => {
    try {
      const parsed: unknown = JSON.parse(jsonDraft);
      if (
        !parsed ||
        typeof parsed !== "object" ||
        Array.isArray(parsed) ||
        typeof (parsed as { contact?: unknown }).contact !== "object" ||
        (parsed as { contact?: unknown }).contact === null
      ) {
        setJsonError(
          "JSON must be a MasterCV object containing a 'contact' object."
        );
        return;
      }
      const p = parsed as Partial<MasterCV>;
      onUpdateMasterCV({
        ...masterCV,
        ...p,
        contact: { ...masterCV.contact, ...(p.contact || {}) },
        experience: Array.isArray(p.experience)
          ? p.experience
          : masterCV.experience,
        education: Array.isArray(p.education)
          ? p.education
          : masterCV.education,
        projects: Array.isArray(p.projects) ? p.projects : masterCV.projects,
        publications: Array.isArray(p.publications)
          ? p.publications
          : masterCV.publications,
        skills: Array.isArray(p.skills) ? p.skills : masterCV.skills,
        languages: Array.isArray(p.languages)
          ? p.languages
          : masterCV.languages,
        certifications: Array.isArray(p.certifications)
          ? p.certifications
          : masterCV.certifications,
        hobbies: Array.isArray(p.hobbies) ? p.hobbies : masterCV.hobbies,
      });
      setJsonError(null);
      setViewTab("cards");
    } catch (err) {
      setJsonError(err instanceof Error ? err.message : "Invalid JSON syntax");
    }
  };

  const updateContact = (field: keyof MasterCV["contact"], value: string) => {
    onUpdateMasterCV({
      ...masterCV,
      contact: { ...masterCV.contact, [field]: value },
    });
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setDragging(false);
    if (busy) return;
    const file = e.dataTransfer.files?.[0];
    if (file) onImportFile(file);
  };

  const stages = [
    { id: 1, label: "Uploading file" },
    { id: 2, label: "Parsing layout" },
    { id: 3, label: "Structuring CV" },
    { id: 4, label: "Verifying profile" },
  ] as const;

  const progressPct = importProgress
    ? importProgress.stage === 1
      ? 18
      : importProgress.stage === 2
        ? 48
        : importProgress.stage === 3
          ? 78
          : 95
    : 0;

  const renderQuickForm = () => (
    <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
      <div className="grid-3">
        <label className="field">
          Full Name
          <input
            type="text"
            value={masterCV.contact.full_name}
            onChange={(e) => updateContact("full_name", e.target.value)}
            placeholder="Max Müller"
          />
        </label>
        <label className="field">
          Headline
          <input
            type="text"
            value={masterCV.contact.headline}
            onChange={(e) => updateContact("headline", e.target.value)}
            placeholder="M.Sc. Computer Science · AI & Backend"
          />
        </label>
        <label className="field">
          Email
          <input
            type="email"
            value={masterCV.contact.email}
            onChange={(e) => updateContact("email", e.target.value)}
            placeholder="max@example.de"
          />
        </label>
        <label className="field">
          Location
          <input
            type="text"
            value={masterCV.contact.location}
            onChange={(e) => updateContact("location", e.target.value)}
            placeholder="Kaiserslautern, Germany"
          />
        </label>
        <label className="field">
          Phone
          <input
            type="text"
            value={masterCV.contact.phone}
            onChange={(e) => updateContact("phone", e.target.value)}
            placeholder="+49 ..."
          />
        </label>
        <label className="field">
          GitHub
          <input
            type="text"
            value={masterCV.contact.github}
            onChange={(e) => updateContact("github", e.target.value)}
            placeholder="github.com/username"
          />
        </label>
        <label className="field">
          LinkedIn
          <input
            type="text"
            value={masterCV.contact.linkedin}
            onChange={(e) => updateContact("linkedin", e.target.value)}
            placeholder="linkedin.com/in/username"
          />
        </label>
        <label className="field">
          Website / Portfolio
          <input
            type="text"
            value={masterCV.contact.website}
            onChange={(e) => updateContact("website", e.target.value)}
            placeholder="https://example.dev"
          />
        </label>
        <label className="field">
          Date of Birth (DE optional)
          <input
            type="text"
            value={masterCV.contact.date_of_birth}
            onChange={(e) => updateContact("date_of_birth", e.target.value)}
            placeholder="DD.MM.YYYY"
          />
        </label>
        <label className="field">
          Nationality (DE optional)
          <input
            type="text"
            value={masterCV.contact.nationality}
            onChange={(e) => updateContact("nationality", e.target.value)}
            placeholder="e.g. German / Nepali"
          />
        </label>
        <label className="field">
          Work Permit (DE optional)
          <input
            type="text"
            value={masterCV.contact.work_permit}
            onChange={(e) => updateContact("work_permit", e.target.value)}
            placeholder="e.g. EU Blue Card / Student Permit"
          />
        </label>
      </div>

      <label className="field">
        Executive Summary / Kurzprofil
        <textarea
          rows={3}
          value={masterCV.summary}
          onChange={(e) =>
            onUpdateMasterCV({ ...masterCV, summary: e.target.value })
          }
        />
      </label>

      <label className="field">
        Supporting Context &amp; Notes (availability, lab tooling, metrics)
        <textarea
          rows={3}
          value={masterCV.additional_notes}
          onChange={(e) =>
            onUpdateMasterCV({
              ...masterCV,
              additional_notes: e.target.value,
            })
          }
          placeholder="e.g., 20h/week Werkstudent availability, maintained GitHub Actions & Docker pipelines..."
        />
      </label>
    </div>
  );

  const renderProfileEditor = () => {
    if (viewTab === "json") {
      return (
        <div>
          <textarea
            rows={18}
            value={jsonDraft}
            onChange={(e) => setJsonDraft(e.target.value)}
            style={{
              fontFamily: '"JetBrains Mono", monospace',
              fontSize: "0.8rem",
            }}
          />
          <div className="row" style={{ marginTop: 10 }}>
            <button className="btn primary" onClick={handleApplyJson}>
              Apply JSON Changes
            </button>
          </div>
        </div>
      );
    }
    if (viewTab === "form" || !hasStructuredData) {
      return renderQuickForm();
    }
    return (
      <ExtractedProfileCards masterCV={masterCV} onChange={onUpdateMasterCV} />
    );
  };

  return (
    <div>
      <style>{MASTER_STEP_CSS}</style>

      <div className="card">
        <div className="mp-banner">
          <div>
            <h2>1. Career Vault &amp; CV Parser</h2>
            <span className="muted">
              Import a PDF or <code>.tex</code> resume to build your verified
              career record.
            </span>
          </div>

          <div className="row">
            {hasPhoto && (
              <img
                src={`/api/profile/photo?v=${photoVersion}`}
                alt="Saved CV portrait"
                title="Auto-applied to photo-enabled templates"
                className="mp-avatar"
              />
            )}
            <button
              type="button"
              className="btn"
              disabled={busy}
              onClick={onOpenPhotoUpload}
              title="Crop and save portrait locally (data/profile_photo.jpg)"
            >
              <Camera size={15} />
              {hasPhoto ? "Replace Portrait" : "Add Portrait"}
            </button>
            {hasPhoto && (
              <button
                type="button"
                className="btn danger"
                disabled={busy}
                title="Remove saved portrait"
                aria-label="Remove saved portrait"
                style={{ padding: "8px 9px" }}
                onClick={onDeletePhoto}
              >
                <Trash2 size={14} />
              </button>
            )}
            {uploadedSource && (
              <button
                type="button"
                className="btn"
                onClick={() => setShowSplitWorkbench((v) => !v)}
              >
                <Eye size={15} />
                {showSplitWorkbench ? "Hide Original" : "Compare Original"}
              </button>
            )}
            {hasStructuredData && (
              <button
                type="button"
                className="btn danger"
                disabled={busy}
                onClick={onClearMasterCV}
              >
                <Trash2 size={15} />
                Reset Vault
              </button>
            )}
            <button
              type="button"
              className="btn primary"
              disabled={busy}
              onClick={onSaveMasterCV}
            >
              <Save size={15} />
              Save Vault
            </button>
          </div>
        </div>

        <div className="alert info" style={{ marginBottom: 16 }}>
          <span>
            <strong>Grounded Source of Truth:</strong> Store every role, degree,
            project, publication, and skill here. Tailoring draws strictly from
            verified facts in your vault—never fabricating claims.
          </span>
        </div>

        {importProgress?.active ? (
          <div className="pipeline-card">
            <div className="row-between">
              <div className="row">
                <Loader2 size={18} className="spin" color="var(--royal)" />
                <div>
                  <strong style={{ fontSize: "0.94rem" }}>
                    Parsing {importProgress.filename}
                  </strong>
                  <div className="muted" style={{ fontSize: "0.78rem" }}>
                    {formatBytes(importProgress.fileSizeBytes)} · Hybrid
                    document parser · Elapsed{" "}
                    <span className="mono-tag">
                      {formatTimer(importProgress.elapsedSeconds)}
                    </span>
                  </div>
                </div>
              </div>
              <button
                type="button"
                className="btn danger"
                onClick={onCancelImport}
              >
                <X size={15} />
                Cancel
              </button>
            </div>

            <div
              className="pipeline-bar-track"
              role="progressbar"
              aria-valuenow={progressPct}
              aria-valuemin={0}
              aria-valuemax={100}
            >
              <div
                className="pipeline-bar-fill"
                style={{ width: `${progressPct}%` }}
              />
            </div>

            <div className="pipeline-steps">
              {stages.map((st) => {
                const isDone = importProgress.stage > st.id;
                const isActive = importProgress.stage === st.id;
                return (
                  <div
                    key={st.id}
                    className={`pipeline-step ${isDone ? "done" : isActive ? "active" : ""
                      }`}
                  >
                    {isDone ? (
                      <CheckCircle2 size={14} />
                    ) : isActive ? (
                      <Loader2 size={14} className="spin" />
                    ) : (
                      <span className="mono-tag">{st.id}</span>
                    )}
                    <span>{st.label}</span>
                  </div>
                );
              })}
            </div>
          </div>
        ) : (
          <div
            className={`dropzone ${dragging ? "dragging" : ""}`}
            onDragOver={(e) => {
              e.preventDefault();
              setDragging(true);
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={handleDrop}
          >
            <div className="dropzone-icon">
              <UploadCloud size={22} />
            </div>
            <div style={{ fontWeight: 700, marginBottom: 4 }}>
              Drop a resume file here, or browse from disk
            </div>
            <div className="muted" style={{ marginBottom: 14 }}>
              Multi-column PDFs, LaTeX (<code>.tex</code>), Markdown (
              <code>.md</code>), and plain text up to 15 MB
            </div>
            <label className="btn primary" style={{ cursor: "pointer" }}>
              <FileText size={15} />
              Select Resume File
              <input
                type="file"
                className="sr-only"
                accept=".pdf,.tex,.txt,.md,application/pdf"
                disabled={busy}
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) onImportFile(file);
                  e.target.value = "";
                }}
              />
            </label>
          </div>
        )}

        <div className="mp-summary-strip">
          <div className="row" style={{ gap: 6 }}>
            <span className="badge">{masterCV.experience.length} Roles</span>
            <span className="badge">{masterCV.education.length} Degrees</span>
            <span className="badge">{masterCV.projects.length} Projects</span>
            <span className="badge">
              {(masterCV.publications || []).length} Publications
            </span>
            <span className="badge">{masterCV.skills.length} Skill Groups</span>
            <span className="badge">
              {(masterCV.hobbies || []).length} Interests
            </span>
          </div>

          <div className="row" style={{ gap: 6 }}>
            <button
              type="button"
              className={`btn ${viewTab === "cards" ? "primary" : ""}`}
              onClick={() => setViewTab("cards")}
            >
              <Layers size={14} />
              Structured Cards
            </button>
            <button
              type="button"
              className={`btn ${viewTab === "form" ? "primary" : ""}`}
              onClick={() => setViewTab("form")}
            >
              Identity &amp; Notes
            </button>
            <button
              type="button"
              className={`btn ${viewTab === "json" ? "primary" : ""}`}
              onClick={() => {
                setJsonDraft(JSON.stringify(masterCV, null, 2));
                setJsonError(null);
                setViewTab("json");
              }}
            >
              <Code2 size={14} />
              JSON
            </button>
          </div>
        </div>

        {jsonError && <div className="alert error">{jsonError}</div>}

        {uploadedSource && showSplitWorkbench ? (
          <div className="workbench-split">
            <div className="workbench-pane">
              <div className="workbench-pane-header">
                <span>Source: {uploadedSource.filename}</span>
                <span className="mono-tag">
                  {uploadedSource.isPdf ? "PDF" : "TEXT / TEX"}
                </span>
              </div>
              {uploadedSource.isPdf && uploadedSource.objectUrl ? (
                <iframe
                  className="pdf-frame"
                  src={uploadedSource.objectUrl}
                  title="Uploaded CV Source"
                />
              ) : (
                <pre className="code-box" style={{ borderRadius: 0 }}>
                  {uploadedSource.textContent || ""}
                </pre>
              )}
            </div>

            <div className="workbench-pane">
              <div className="workbench-pane-header">
                <span>Structured Profile</span>
                <span className="badge matched">Schema Verified</span>
              </div>
              <div style={{ padding: 14, maxHeight: 560, overflowY: "auto" }}>
                {renderProfileEditor()}
              </div>
            </div>
          </div>
        ) : (
          renderProfileEditor()
        )}
      </div>

      <SideCVManager
        sideCVs={sideCVs}
        maxSideCVs={maxSideCVs}
        busy={busy}
        onUploadSideCV={onUploadSideCV}
        onCreateSideCVText={onCreateSideCVText}
        onToggleSideCV={onToggleSideCV}
        onDeleteSideCV={onDeleteSideCV}
      />

      {qaMemory.length > 0 && (
        <div className="card">
          <div className="row-between" style={{ marginBottom: 10 }}>
            <h3 style={{ margin: 0 }}>
              Verified Answer Vault{" "}
              <span className="mono-tag">{filteredQA.length}/{qaMemory.length}</span>
            </h3>
            <div style={{ position: "relative", width: 240, maxWidth: "100%" }}>
              <Search
                size={13}
                aria-hidden="true"
                style={{
                  position: "absolute",
                  left: 10,
                  top: "50%",
                  transform: "translateY(-50%)",
                  color: "var(--muted)",
                  pointerEvents: "none",
                }}
              />
              <input
                type="text"
                value={qaQuery}
                onChange={(e) => setQaQuery(e.target.value)}
                placeholder="Search saved answers..."
                aria-label="Search saved Q&A memory"
                style={{ padding: "6px 10px 6px 30px", fontSize: "0.8rem" }}
              />
            </div>
          </div>

          <div className="alert info" style={{ marginBottom: 14 }}>
            <span>
              <strong>Reusable Clarifications:</strong> Answers from past gap
              audits are automatically retrieved for matching roles so you
              never re-explain context.
            </span>
          </div>

          {filteredQA.length === 0 ? (
            <p className="muted" style={{ margin: 0 }}>
              No saved answers match &ldquo;{qaQuery}&rdquo;.
            </p>
          ) : (
            <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
              {filteredQA.map((entry) => {
                const isEditing = editingQaId === entry.id;
                return (
                  <div
                    key={entry.id}
                    className={`mp-qa-card ${isEditing ? "editing" : ""}`}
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
                        <div
                          style={{
                            fontSize: "0.88rem",
                            fontWeight: 600,
                            marginBottom: 4,
                          }}
                        >
                          {entry.question}
                        </div>
                        {isEditing ? (
                          <div style={{ marginTop: 6 }}>
                            <textarea
                              rows={2}
                              autoFocus
                              value={qaDraft}
                              onChange={(e) => setQaDraft(e.target.value)}
                            />
                            <div className="row" style={{ marginTop: 8 }}>
                              <button
                                type="button"
                                className="btn primary"
                                style={{ padding: "5px 11px", fontSize: "0.8rem" }}
                                disabled={busy || !qaDraft.trim()}
                                onClick={() => {
                                  onUpdateQAMemory(entry.id, qaDraft.trim());
                                  setEditingQaId(null);
                                }}
                              >
                                <Check size={14} />
                                Save
                              </button>
                              <button
                                type="button"
                                className="btn"
                                style={{ padding: "5px 11px", fontSize: "0.8rem" }}
                                onClick={() => setEditingQaId(null)}
                              >
                                <X size={14} />
                                Cancel
                              </button>
                            </div>
                          </div>
                        ) : (
                          <div className="muted">{entry.answer}</div>
                        )}
                      </div>

                      {!isEditing && (
                        <div className="row" style={{ flexShrink: 0, gap: 6 }}>
                          <button
                            type="button"
                            className="btn"
                            title="Edit answer"
                            aria-label="Edit answer"
                            style={{ padding: "6px 9px" }}
                            onClick={() => {
                              setEditingQaId(entry.id);
                              setQaDraft(entry.answer);
                            }}
                          >
                            <Pencil size={14} />
                          </button>
                          <button
                            type="button"
                            className="btn danger"
                            title="Remove answer"
                            aria-label="Remove answer"
                            style={{ padding: "6px 9px" }}
                            onClick={() => onDeleteQAMemory(entry.id)}
                          >
                            <Trash2 size={14} />
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      <div className="mp-footer-bar">
        <span className="muted">
          Next: Paste the target role description &amp; select DE / EN / Both.
        </span>
        <button type="button" className="btn primary" onClick={onNext}>
          Proceed to Job Analysis →
        </button>
      </div>
    </div>
  );
};