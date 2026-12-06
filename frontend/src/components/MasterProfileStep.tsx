import React, { useState } from "react";
import type { MasterCV, QAMemoryEntry, SideCV } from "../types";

interface Props {
  masterCV: MasterCV;
  sideCVs: SideCV[];
  qaMemory: QAMemoryEntry[];
  maxSideCVs: number;
  busy: boolean;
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

export const MasterProfileStep: React.FC<Props> = ({
  masterCV,
  sideCVs,
  qaMemory,
  maxSideCVs,
  busy,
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
  const [jsonMode, setJsonMode] = useState(false);
  const [jsonDraft, setJsonDraft] = useState("");
  const [jsonError, setJsonError] = useState<string | null>(null);

  const [sideLabel, setSideLabel] = useState("");
  const [sideText, setSideText] = useState("");

  const toggleJsonEditor = () => {
    if (!jsonMode) {
      setJsonDraft(JSON.stringify(masterCV, null, 2));
      setJsonError(null);
      setJsonMode(true);
    } else {
      try {
        const parsed = JSON.parse(jsonDraft) as MasterCV;
        onUpdateMasterCV(parsed);
        setJsonError(null);
        setJsonMode(false);
      } catch (err) {
        setJsonError(
          err instanceof Error ? err.message : "Invalid JSON syntax"
        );
      }
    }
  };

  const updateContact = (field: keyof MasterCV["contact"], value: string) => {
    onUpdateMasterCV({
      ...masterCV,
      contact: { ...masterCV.contact, [field]: value },
    });
  };

  return (
    <div>
      <div className="card">
        <div className="row-between" style={{ marginBottom: 12 }}>
          <div>
            <h2 style={{ marginBottom: 4 }}>1. Master CV Profile</h2>
            <span className="muted">
              Import an existing PDF or LaTeX (.tex) CV once, or edit your
              structured Master CV below.
            </span>
          </div>
          <div className="row">
            <label className="btn" style={{ cursor: busy ? "wait" : "pointer" }}>
              {busy ? "Importing CV..." : "Import PDF / .tex"}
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
            <button className="btn" onClick={toggleJsonEditor}>
              {jsonMode ? "Apply JSON" : "Edit Full JSON"}
            </button>
            <button
              className="btn primary"
              disabled={busy}
              onClick={onSaveMasterCV}
            >
              Save Master CV
            </button>
          </div>
        </div>

        {jsonError && <div className="alert error">{jsonError}</div>}

        {jsonMode ? (
          <textarea
            rows={20}
            value={jsonDraft}
            onChange={(e) => setJsonDraft(e.target.value)}
            style={{ fontFamily: "ui-monospace, monospace", fontSize: "0.84rem" }}
          />
        ) : (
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
              Additional Context &amp; Notes (courses, tools, metrics not yet in bullets)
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

            <div className="muted">
              Structured sections currently loaded:{" "}
              <strong>{masterCV.experience.length}</strong> experience,{" "}
              <strong>{masterCV.education.length}</strong> education,{" "}
              <strong>{masterCV.projects.length}</strong> projects,{" "}
              <strong>{masterCV.skills.length}</strong> skill groups. Use{" "}
              <em>Import PDF / .tex</em> or <em>Edit Full JSON</em> to edit all
              entries.
            </div>
          </div>
        )}
      </div>

      {/* Side CVs (up to 3) */}
      <div className="card">
        <div className="row-between" style={{ marginBottom: 10 }}>
          <div>
            <h3 style={{ marginBottom: 2 }}>
              Side CVs for Extra Context ({sideCVs.length}/{maxSideCVs})
            </h3>
            <span className="muted">
              Add up to {maxSideCVs} specialized CVs (e.g. Research CV, Backend
              CV, German Lebenslauf). Active side CVs are automatically used in
              gap analysis and grounded tailoring.
            </span>
          </div>
        </div>

        {sideCVs.length > 0 && (
          <div style={{ display: "flex", flexDirection: "column", gap: 8, marginBottom: 14 }}>
            {sideCVs.map((scv) => (
              <div
                key={scv.id}
                className="row-between"
                style={{
                  padding: "10px 12px",
                  border: "1px solid var(--border)",
                  borderRadius: 8,
                  background: scv.active ? "var(--surface-alt)" : "#fff",
                }}
              >
                <div>
                  <strong>{scv.label}</strong>{" "}
                  <span className="badge">{scv.source_type.toUpperCase()}</span>
                  <div className="muted" style={{ fontSize: "0.78rem" }}>
                    {scv.content.slice(0, 120)}
                    {scv.content.length > 120 ? "..." : ""}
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
                    Delete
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
                  accept=".pdf,.tex,.txt,.md"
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
                rows={3}
                placeholder="Paste additional CV bullets, projects, or text..."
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
                + Add Side CV from Text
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
                  Remove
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
