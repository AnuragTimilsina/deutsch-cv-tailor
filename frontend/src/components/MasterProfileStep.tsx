import React, { useEffect, useState } from "react";
import {
  CheckCircle2,
  Code2,
  Eye,
  FileText,
  Layers,
  Loader2,
  Plus,
  Save,
  Trash2,
  UploadCloud,
  X,
} from "lucide-react";
import type { MasterCV, QAMemoryEntry, SideCV } from "../types";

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
  onImportFile: (file: File) => void;
  onUploadSideCV: (label: string, file: File) => void;
  onCreateSideCVText: (label: string, content: string) => void;
  onToggleSideCV: (id: string, active: boolean) => void;
  onDeleteSideCV: (id: string) => void;
  onDeleteQAMemory: (id: string) => void;
  onNext: () => void;
}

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
  onImportFile,
  onUploadSideCV,
  onCreateSideCVText,
  onToggleSideCV,
  onDeleteSideCV,
  onDeleteQAMemory,
  onNext,
}) => {
  const [dragging, setDragging] = useState(false);
  const [showSplitWorkbench, setShowSplitWorkbench] = useState(true);
  const [viewTab, setViewTab] = useState<"cards" | "form" | "json">("cards");
  const [jsonDraft, setJsonDraft] = useState("");
  const [jsonError, setJsonError] = useState<string | null>(null);

  const [sideLabel, setSideLabel] = useState("");
  const [sideText, setSideText] = useState("");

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

  const handleApplyJson = () => {
    try {
      const parsed = JSON.parse(jsonDraft) as MasterCV;
      onUpdateMasterCV(parsed);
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
    { id: 1, label: "Uploading document" },
    { id: 2, label: "Reading PDF layout" },
    { id: 3, label: "Extracting CV entities" },
    { id: 4, label: "Validating & saving" },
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

  const renderStructuredCards = () => (
    <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
      {/* Contact & Summary */}
      <div className="entity-card">
        <div className="entity-card-title">
          <strong>{masterCV.contact.full_name || "Unnamed Candidate"}</strong>
          <span className="mono-tag">CONTACT</span>
        </div>
        {masterCV.contact.headline && (
          <div style={{ fontSize: "0.88rem", color: "var(--primary)", marginBottom: 4 }}>
            {masterCV.contact.headline}
          </div>
        )}
        <div className="row" style={{ gap: 6, marginBottom: 8 }}>
          {[
            masterCV.contact.location,
            masterCV.contact.email,
            masterCV.contact.phone,
            masterCV.contact.github,
            masterCV.contact.linkedin,
          ]
            .filter(Boolean)
            .map((item, i) => (
              <span key={i} className="mono-tag">
                {item}
              </span>
            ))}
        </div>
        {masterCV.summary && (
          <p className="muted" style={{ margin: 0, color: "var(--text)" }}>
            {masterCV.summary}
          </p>
        )}
      </div>

      {/* Experience */}
      {masterCV.experience.length > 0 && (
        <div>
          <div className="row-between" style={{ marginBottom: 6 }}>
            <h3>Experience ({masterCV.experience.length})</h3>
          </div>
          {masterCV.experience.map((exp, idx) => (
            <div key={idx} className="entity-card">
              <div className="entity-card-title">
                <strong>
                  {exp.role} · <span style={{ color: "var(--primary)" }}>{exp.company}</span>
                </strong>
                <span className="mono-tag">
                  {exp.start_date}
                  {exp.end_date ? ` – ${exp.end_date}` : ""}
                </span>
              </div>
              {exp.location && (
                <div className="muted" style={{ marginBottom: 6 }}>
                  {exp.location}
                </div>
              )}
              {exp.bullets.length > 0 && (
                <ul style={{ margin: 0, paddingLeft: 18, fontSize: "0.86rem" }}>
                  {exp.bullets.map((b, bi) => (
                    <li key={bi} style={{ marginBottom: 2 }}>
                      {b}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          ))}
        </div>
      )}

      {/* Education */}
      {masterCV.education.length > 0 && (
        <div>
          <h3 style={{ marginBottom: 6 }}>
            Education ({masterCV.education.length})
          </h3>
          {masterCV.education.map((edu, idx) => (
            <div key={idx} className="entity-card">
              <div className="entity-card-title">
                <strong>{edu.degree}</strong>
                <span className="mono-tag">
                  {edu.start_date}
                  {edu.end_date ? ` – ${edu.end_date}` : ""}
                </span>
              </div>
              <div className="muted">
                {edu.institution}
                {edu.location ? `, ${edu.location}` : ""}
                {edu.grade ? ` · Grade: ${edu.grade}` : ""}
              </div>
              {edu.thesis && (
                <div style={{ fontSize: "0.84rem", marginTop: 4 }}>
                  <strong>Thesis:</strong> {edu.thesis}
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {/* Projects */}
      {masterCV.projects.length > 0 && (
        <div>
          <h3 style={{ marginBottom: 6 }}>
            Projects ({masterCV.projects.length})
          </h3>
          {masterCV.projects.map((proj, idx) => (
            <div key={idx} className="entity-card">
              <div className="entity-card-title">
                <strong>{proj.name}</strong>
                {proj.date && <span className="mono-tag">{proj.date}</span>}
              </div>
              {proj.tech_stack.length > 0 && (
                <div className="row" style={{ gap: 5, marginBottom: 6 }}>
                  {proj.tech_stack.map((t, ti) => (
                    <span key={ti} className="badge">
                      {t}
                    </span>
                  ))}
                </div>
              )}
              {proj.bullets.length > 0 && (
                <ul style={{ margin: 0, paddingLeft: 18, fontSize: "0.85rem" }}>
                  {proj.bullets.map((b, bi) => (
                    <li key={bi}>{b}</li>
                  ))}
                </ul>
              )}
            </div>
          ))}
        </div>
      )}

      {/* Publications */}
      <div>
        <h3 style={{ marginBottom: 6 }}>
          Publications ({(masterCV.publications || []).length})
        </h3>
        {(masterCV.publications || []).length === 0 ? (
          <div className="entity-card muted">
            No publications extracted yet. Add journal/conference papers via
            JSON Schema or import a CV containing publications.
          </div>
        ) : (
          (masterCV.publications || []).map((pub, idx) => (
            <div key={idx} className="entity-card">
              <div className="entity-card-title">
                <strong>{pub.title}</strong>
                {pub.date && <span className="mono-tag">{pub.date}</span>}
              </div>
              {pub.venue && (
                <div style={{ fontSize: "0.85rem", color: "var(--primary)", marginBottom: 2 }}>
                  {pub.venue}
                </div>
              )}
              {pub.authors && (
                <div className="muted" style={{ fontSize: "0.82rem" }}>
                  {pub.authors}
                </div>
              )}
              {pub.summary && (
                <div style={{ fontSize: "0.84rem", marginTop: 4 }}>
                  {pub.summary}
                </div>
              )}
              {pub.link && (
                <div style={{ marginTop: 4 }}>
                  <span className="mono-tag">{pub.link}</span>
                </div>
              )}
            </div>
          ))
        )}
      </div>

      {/* Technical Skills */}
      <div>
        <h3 style={{ marginBottom: 6 }}>
          Technical Skills ({masterCV.skills.length} Groups)
        </h3>
        {masterCV.skills.length === 0 ? (
          <div className="entity-card muted">
            No skills extracted yet.
          </div>
        ) : (
          <div className="entity-card">
            <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
              {masterCV.skills.map((sg, idx) => (
                <div key={idx}>
                  <div
                    style={{
                      fontSize: "0.82rem",
                      fontWeight: 600,
                      marginBottom: 4,
                      color: "var(--primary)",
                    }}
                  >
                    {sg.category}
                  </div>
                  <div className="row" style={{ gap: 5 }}>
                    {sg.items.map((skill, si) => (
                      <span key={si} className="badge">
                        {skill}
                      </span>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Languages */}
      {masterCV.languages.length > 0 && (
        <div className="entity-card">
          <div className="entity-card-title">
            <strong>Languages</strong>
            <span className="mono-tag">{masterCV.languages.length}</span>
          </div>
          <div className="row" style={{ gap: 6 }}>
            {masterCV.languages.map((l, idx) => (
              <span key={idx} className="mono-tag">
                {l.language}: {l.level}
              </span>
            ))}
          </div>
        </div>
      )}

      {/* Hobbies & Interests */}
      <div>
        <h3 style={{ marginBottom: 6 }}>
          Hobbies &amp; Interests ({(masterCV.hobbies || []).length})
        </h3>
        {(masterCV.hobbies || []).length === 0 ? (
          <div className="entity-card muted">
            No hobbies or personal interests extracted yet.
          </div>
        ) : (
          <div className="entity-card">
            <div className="row" style={{ gap: 6 }}>
              {(masterCV.hobbies || []).map((hobby, idx) => (
                <span key={idx} className="badge">
                  {hobby}
                </span>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );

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
          GitHub / LinkedIn
          <input
            type="text"
            value={masterCV.contact.github}
            onChange={(e) => updateContact("github", e.target.value)}
            placeholder="github.com/username"
          />
        </label>
      </div>

      <label className="field">
        Professional Summary / Kurzprofil
        <textarea
          rows={3}
          value={masterCV.summary}
          onChange={(e) =>
            onUpdateMasterCV({ ...masterCV, summary: e.target.value })
          }
        />
      </label>

      <label className="field">
        Additional Context &amp; Notes (courses, tools, availability, metrics)
        <textarea
          rows={3}
          value={masterCV.additional_notes}
          onChange={(e) =>
            onUpdateMasterCV({
              ...masterCV,
              additional_notes: e.target.value,
            })
          }
          placeholder="E.g. Available 20h/week as Werkstudent, built Docker CI/CD pipelines in lab..."
        />
      </label>
    </div>
  );

  return (
    <div>
      {/* Top Studio Document Dropzone */}
      <div className="card">
        <div className="row-between" style={{ marginBottom: 14 }}>
          <div>
            <h2>1. Master CV Extraction Workbench</h2>
            <span className="muted">
              Drop any PDF (LaTeX, Word, Canva, Figma, or scanned) or{" "}
              <code>.tex</code> file — Gemini reads the visual layout directly
              into verified structured entities.
            </span>
          </div>
          <div className="row">
            {uploadedSource && (
              <button
                className="btn"
                onClick={() => setShowSplitWorkbench((v) => !v)}
              >
                <Eye size={15} />
                {showSplitWorkbench ? "Hide Source Preview" : "Show Source Preview"}
              </button>
            )}
            <button
              className="btn primary"
              disabled={busy}
              onClick={onSaveMasterCV}
            >
              <Save size={15} />
              Save Master CV
            </button>
          </div>
        </div>

        {/* Live 4-Stage Extraction Pipeline Progress */}
        {importProgress?.active ? (
          <div className="pipeline-card">
            <div className="row-between">
              <div className="row">
                <Loader2 size={18} className="spin" color="var(--primary)" />
                <div>
                  <strong style={{ fontSize: "0.94rem" }}>
                    Extracting {importProgress.filename}
                  </strong>
                  <div className="muted" style={{ fontSize: "0.78rem" }}>
                    {formatBytes(importProgress.fileSizeBytes)} · Multimodal
                    document parser · Elapsed{" "}
                    <span className="mono-tag">
                      {formatTimer(importProgress.elapsedSeconds)}
                    </span>
                  </div>
                </div>
              </div>
              <button className="btn danger" onClick={onCancelImport}>
                <X size={15} />
                Cancel
              </button>
            </div>

            <div className="pipeline-bar-track">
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
                    className={`pipeline-step ${
                      isDone ? "done" : isActive ? "active" : ""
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
              <UploadCloud size={20} />
            </div>
            <div style={{ fontWeight: 600, marginBottom: 4 }}>
              Drop your Master CV here, or click to browse
            </div>
            <div className="muted" style={{ marginBottom: 12 }}>
              Supports every PDF (text, multi-column, Canva, scanned) as well as{" "}
              <code>.tex</code>, <code>.md</code>, and <code>.txt</code> up to
              15 MB
            </div>
            <label className="btn primary" style={{ cursor: "pointer" }}>
              <FileText size={15} />
              Choose PDF or .tex File
              <input
                type="file"
                accept=".pdf,.tex,.txt,.md,application/pdf"
                style={{ display: "none" }}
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

        {/* Extraction Coverage Summary & View Switcher */}
        <div className="row-between" style={{ marginBottom: 14 }}>
          <div className="row" style={{ gap: 6 }}>
            <span className="badge">
              {masterCV.experience.length} Experience
            </span>
            <span className="badge">
              {masterCV.education.length} Education
            </span>
            <span className="badge">{masterCV.projects.length} Projects</span>
            <span className="badge">
              {(masterCV.publications || []).length} Publications
            </span>
            <span className="badge">{masterCV.skills.length} Skill Groups</span>
            <span className="badge">
              {(masterCV.hobbies || []).length} Hobbies
            </span>
          </div>

          <div className="row" style={{ gap: 6 }}>
            <button
              className={`btn ${viewTab === "cards" ? "primary" : ""}`}
              onClick={() => setViewTab("cards")}
            >
              <Layers size={14} />
              Extracted Cards
            </button>
            <button
              className={`btn ${viewTab === "form" ? "primary" : ""}`}
              onClick={() => setViewTab("form")}
            >
              Contact &amp; Notes
            </button>
            <button
              className={`btn ${viewTab === "json" ? "primary" : ""}`}
              onClick={() => {
                setJsonDraft(JSON.stringify(masterCV, null, 2));
                setJsonError(null);
                setViewTab("json");
              }}
            >
              <Code2 size={14} />
              JSON Schema
            </button>
          </div>
        </div>

        {jsonError && <div className="alert error">{jsonError}</div>}

        {/* Split-Screen Source-to-Structured Workbench when a file was uploaded */}
        {uploadedSource && showSplitWorkbench ? (
          <div className="workbench-split">
            <div className="workbench-pane">
              <div className="workbench-pane-header">
                <span>Original Source: {uploadedSource.filename}</span>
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
                <span>Extracted Structured Profile</span>
                <span className="badge matched">Verified Schema</span>
              </div>
              <div style={{ padding: 14, maxHeight: 560, overflowY: "auto" }}>
                {viewTab === "json" ? (
                  <div>
                    <textarea
                      rows={18}
                      value={jsonDraft}
                      onChange={(e) => setJsonDraft(e.target.value)}
                      style={{
                        fontFamily: "ui-monospace, monospace",
                        fontSize: "0.8rem",
                      }}
                    />
                    <div className="row" style={{ marginTop: 10 }}>
                      <button
                        className="btn primary"
                        onClick={handleApplyJson}
                      >
                        Apply JSON Changes
                      </button>
                    </div>
                  </div>
                ) : viewTab === "form" ? (
                  renderQuickForm()
                ) : (
                  renderStructuredCards()
                )}
              </div>
            </div>
          </div>
        ) : viewTab === "json" ? (
          <div>
            <textarea
              rows={18}
              value={jsonDraft}
              onChange={(e) => setJsonDraft(e.target.value)}
              style={{
                fontFamily: "ui-monospace, monospace",
                fontSize: "0.82rem",
              }}
            />
            <div className="row" style={{ marginTop: 10 }}>
              <button className="btn primary" onClick={handleApplyJson}>
                Apply JSON Changes
              </button>
            </div>
          </div>
        ) : viewTab === "form" || !hasStructuredData ? (
          renderQuickForm()
        ) : (
          renderStructuredCards()
        )}
      </div>

      {/* Side CVs (up to 3) */}
      <div className="card">
        <div className="row-between" style={{ marginBottom: 10 }}>
          <div>
            <h3>
              Side CVs for Extra Context ({sideCVs.length}/{maxSideCVs})
            </h3>
            <span className="muted">
              Attach up to {maxSideCVs} specialized CVs (e.g. Research CV,
              Backend CV, German Lebenslauf). Active Side CVs enrich gap
              analysis and tailoring automatically.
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
                  borderRadius: 9,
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

      {/* Saved Q&A Memory */}
      {qaMemory.length > 0 && (
        <div className="card">
          <h3>Saved Q&amp;A Memory ({qaMemory.length})</h3>
          <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            {qaMemory.map((entry) => (
              <div
                key={entry.id}
                className="row-between"
                style={{
                  padding: "8px 12px",
                  border: "1px solid var(--border)",
                  borderRadius: 8,
                }}
              >
                <div>
                  <div style={{ fontSize: "0.86rem", fontWeight: 600 }}>
                    {entry.question}
                  </div>
                  <div className="muted">{entry.answer}</div>
                </div>
                <button
                  className="btn danger"
                  onClick={() => onDeleteQAMemory(entry.id)}
                >
                  <Trash2 size={14} />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="row-between">
        <span className="muted">
          Next: Paste your target job description &amp; choose DE / EN / Both.
        </span>
        <button className="btn primary" onClick={onNext}>
          Continue to Job Description →
        </button>
      </div>
    </div>
  );
};
