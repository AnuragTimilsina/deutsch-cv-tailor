import React, { useEffect, useState } from "react";
import {
  Award,
  BookOpen,
  Briefcase,
  Check,
  FolderGit2,
  Globe,
  Heart,
  Pencil,
  Plus,
  Trash2,
  User,
  Wrench,
  X,
} from "lucide-react";
import type { MasterCV } from "../types";

const PROFILE_CARDS_CSS = `
  .epc-stack {
    display: flex;
    flex-direction: column;
    gap: 16px;
  }

  .epc-section-head {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 10px;
    padding: 8px 12px;
    margin-bottom: 8px;
    border-radius: var(--radius-sm);
    background-color: var(--surface-alt);
    border: 1px solid var(--border);
    border-left: 3px solid var(--royal);
  }

  .epc-section-title {
    display: inline-flex;
    align-items: center;
    gap: 7px;
    margin: 0;
    font-size: 0.92rem;
    font-weight: 700;
    color: var(--text);
  }

  .epc-card {
    padding: 13px 15px;
    margin-bottom: 8px;
    border-radius: var(--radius-sm);
    border: 1px solid var(--border);
    background-color: var(--surface);
    transition: border-color var(--t-fast) ease, background-color var(--t-fast) ease;
  }

  .epc-card:last-child {
    margin-bottom: 0;
  }

  .epc-card.editing {
    border-color: #93c5fd;
    border-left: 3px solid var(--royal);
    background-color: var(--surface-tint);
  }

  .epc-card-head {
    display: flex;
    justify-content: space-between;
    align-items: flex-start;
    gap: 10px;
  }

  .epc-meta-chips {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
    margin: 8px 0;
  }

  .epc-bullets {
    margin: 6px 0 0;
    padding-left: 18px;
    font-size: 0.85rem;
    line-height: 1.5;
    color: var(--text);
  }

  .epc-bullets li + li {
    margin-top: 3px;
  }

  .epc-inline-chip {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    padding: 4px 9px;
    border-radius: 999px;
    font-size: 0.77rem;
    font-weight: 600;
    background-color: var(--surface-tint);
    color: var(--royal-deep);
    border: 1px solid #bfdbfe;
  }

  .epc-chip-remove {
    border: none;
    background: transparent;
    color: inherit;
    padding: 0;
    display: inline-flex;
    cursor: pointer;
    opacity: 0.75;
  }

  .epc-chip-remove:hover {
    opacity: 1;
  }
`;

/** Non-lossy multi-line editor: preserves trailing newlines/spaces while typing, commits on blur. */
const LinesTextarea: React.FC<{
  rows?: number;
  value: string[];
  placeholder?: string;
  onCommit: (lines: string[]) => void;
}> = ({ rows = 4, value, placeholder, onCommit }) => {
  const joined = value.join("\n");
  const [draft, setDraft] = useState(joined);
  const [focused, setFocused] = useState(false);

  useEffect(() => {
    if (!focused) setDraft(joined);
  }, [joined, focused]);

  return (
    <textarea
      rows={rows}
      value={draft}
      placeholder={placeholder}
      onFocus={() => setFocused(true)}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={() => {
        setFocused(false);
        onCommit(
          draft
            .split("\n")
            .map((s) => s.trim())
            .filter(Boolean)
        );
      }}
    />
  );
};

/** Non-lossy comma-separated input: preserves trailing commas while typing, commits on blur. */
const CsvInput: React.FC<{
  value: string[];
  placeholder?: string;
  onCommit: (items: string[]) => void;
}> = ({ value, placeholder, onCommit }) => {
  const joined = value.join(", ");
  const [draft, setDraft] = useState(joined);
  const [focused, setFocused] = useState(false);

  useEffect(() => {
    if (!focused) setDraft(joined);
  }, [joined, focused]);

  return (
    <input
      type="text"
      value={draft}
      placeholder={placeholder}
      onFocus={() => setFocused(true)}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={() => {
        setFocused(false);
        onCommit(
          draft
            .split(",")
            .map((s) => s.trim())
            .filter(Boolean)
        );
      }}
    />
  );
};

interface Props {
  masterCV: MasterCV;
  onChange: (next: MasterCV) => void;
}

export const ExtractedProfileCards: React.FC<Props> = ({
  masterCV,
  onChange,
}) => {
  const [editingKey, setEditingKey] = useState<string | null>(null);
  const [newHobby, setNewHobby] = useState("");
  const [newLangName, setNewLangName] = useState("");
  const [newLangLevel, setNewLangLevel] = useState("C1");

  const publications = masterCV.publications || [];
  const hobbies = masterCV.hobbies || [];

  const updateContact = (
    field: keyof MasterCV["contact"],
    value: string
  ) => {
    onChange({
      ...masterCV,
      contact: { ...masterCV.contact, [field]: value },
    });
  };

  const updateExperience = (
    idx: number,
    patch: Partial<MasterCV["experience"][number]>
  ) => {
    onChange({
      ...masterCV,
      experience: masterCV.experience.map((item, i) =>
        i === idx ? { ...item, ...patch } : item
      ),
    });
  };

  const updateEducation = (
    idx: number,
    patch: Partial<MasterCV["education"][number]>
  ) => {
    onChange({
      ...masterCV,
      education: masterCV.education.map((item, i) =>
        i === idx ? { ...item, ...patch } : item
      ),
    });
  };

  const updateProject = (
    idx: number,
    patch: Partial<MasterCV["projects"][number]>
  ) => {
    onChange({
      ...masterCV,
      projects: masterCV.projects.map((item, i) =>
        i === idx ? { ...item, ...patch } : item
      ),
    });
  };

  const updatePublication = (
    idx: number,
    patch: Partial<MasterCV["publications"][number]>
  ) => {
    onChange({
      ...masterCV,
      publications: publications.map((item, i) =>
        i === idx ? { ...item, ...patch } : item
      ),
    });
  };

  const updateSkillGroup = (
    idx: number,
    patch: Partial<MasterCV["skills"][number]>
  ) => {
    onChange({
      ...masterCV,
      skills: masterCV.skills.map((item, i) =>
        i === idx ? { ...item, ...patch } : item
      ),
    });
  };

  const addHobby = () => {
    const clean = newHobby.trim();
    if (!clean) return;
    onChange({ ...masterCV, hobbies: [...hobbies, clean] });
    setNewHobby("");
  };

  const addLanguage = () => {
    const clean = newLangName.trim();
    if (!clean) return;
    onChange({
      ...masterCV,
      languages: [
        ...masterCV.languages,
        { language: clean, level: newLangLevel.trim() || "B2" },
      ],
    });
    setNewLangName("");
  };

  const contactChips = [
    masterCV.contact.location,
    masterCV.contact.email,
    masterCV.contact.phone,
    masterCV.contact.github,
    masterCV.contact.linkedin,
    masterCV.contact.website,
  ].filter(Boolean);

  return (
    <div className="epc-stack">
      <style>{PROFILE_CARDS_CSS}</style>

      {/* Contact & Summary */}
      <div className={`epc-card ${editingKey === "contact" ? "editing" : ""}`}>
        <div className="epc-card-head">
          <div className="row" style={{ gap: 8 }}>
            <User size={16} color="var(--royal)" />
            <strong style={{ fontSize: "0.98rem" }}>
              {masterCV.contact.full_name || "Unnamed Candidate"}
            </strong>
            <span className="mono-tag">IDENTITY</span>
          </div>
          <button
            type="button"
            className="btn"
            style={{ padding: "4px 9px", fontSize: "0.75rem" }}
            onClick={() =>
              setEditingKey(editingKey === "contact" ? null : "contact")
            }
          >
            {editingKey === "contact" ? (
              <>
                <Check size={12} /> Done
              </>
            ) : (
              <>
                <Pencil size={12} /> Edit
              </>
            )}
          </button>
        </div>

        {editingKey === "contact" ? (
          <div
            style={{
              display: "flex",
              flexDirection: "column",
              gap: 8,
              marginTop: 10,
            }}
          >
            <div className="grid-2">
              <label className="field">
                Full Name
                <input
                  type="text"
                  value={masterCV.contact.full_name}
                  onChange={(e) => updateContact("full_name", e.target.value)}
                />
              </label>
              <label className="field">
                Headline
                <input
                  type="text"
                  value={masterCV.contact.headline}
                  onChange={(e) => updateContact("headline", e.target.value)}
                />
              </label>
              <label className="field">
                Email
                <input
                  type="email"
                  value={masterCV.contact.email}
                  onChange={(e) => updateContact("email", e.target.value)}
                />
              </label>
              <label className="field">
                Location
                <input
                  type="text"
                  value={masterCV.contact.location}
                  onChange={(e) => updateContact("location", e.target.value)}
                />
              </label>
              <label className="field">
                Phone
                <input
                  type="text"
                  value={masterCV.contact.phone}
                  onChange={(e) => updateContact("phone", e.target.value)}
                />
              </label>
              <label className="field">
                GitHub
                <input
                  type="text"
                  value={masterCV.contact.github}
                  onChange={(e) => updateContact("github", e.target.value)}
                />
              </label>
              <label className="field">
                LinkedIn
                <input
                  type="text"
                  value={masterCV.contact.linkedin}
                  onChange={(e) => updateContact("linkedin", e.target.value)}
                />
              </label>
              <label className="field">
                Website / Portfolio
                <input
                  type="text"
                  value={masterCV.contact.website}
                  onChange={(e) => updateContact("website", e.target.value)}
                />
              </label>
              <label className="field">
                Date of Birth (DE optional)
                <input
                  type="text"
                  placeholder="DD.MM.YYYY"
                  value={masterCV.contact.date_of_birth}
                  onChange={(e) =>
                    updateContact("date_of_birth", e.target.value)
                  }
                />
              </label>
              <label className="field">
                Nationality (DE optional)
                <input
                  type="text"
                  value={masterCV.contact.nationality}
                  onChange={(e) => updateContact("nationality", e.target.value)}
                />
              </label>
              <label className="field">
                Work Permit / Visa (DE optional)
                <input
                  type="text"
                  value={masterCV.contact.work_permit}
                  onChange={(e) => updateContact("work_permit", e.target.value)}
                />
              </label>
            </div>
            <label className="field">
              Summary
              <textarea
                rows={3}
                value={masterCV.summary}
                onChange={(e) =>
                  onChange({ ...masterCV, summary: e.target.value })
                }
              />
            </label>
          </div>
        ) : (
          <>
            {masterCV.contact.headline && (
              <div
                style={{
                  fontSize: "0.86rem",
                  fontWeight: 600,
                  color: "var(--royal)",
                  marginTop: 4,
                }}
              >
                {masterCV.contact.headline}
              </div>
            )}
            {contactChips.length > 0 && (
              <div className="epc-meta-chips">
                {contactChips.map((item, i) => (
                  <span key={i} className="mono-tag">
                    {item}
                  </span>
                ))}
              </div>
            )}
            {masterCV.summary && (
              <p
                style={{
                  margin: "6px 0 0",
                  fontSize: "0.85rem",
                  lineHeight: 1.5,
                }}
              >
                {masterCV.summary}
              </p>
            )}
          </>
        )}
      </div>

      {/* Experience */}
      <div>
        <div className="epc-section-head">
          <h3 className="epc-section-title">
            <Briefcase size={15} color="var(--royal)" />
            Experience ({masterCV.experience.length})
          </h3>
          <button
            type="button"
            className="btn"
            style={{ padding: "4px 9px", fontSize: "0.75rem" }}
            onClick={() => {
              const idx = masterCV.experience.length;
              onChange({
                ...masterCV,
                experience: [
                  ...masterCV.experience,
                  {
                    role: "",
                    company: "",
                    location: "",
                    start_date: "",
                    end_date: "",
                    bullets: [],
                  },
                ],
              });
              setEditingKey(`exp-${idx}`);
            }}
          >
            <Plus size={13} /> Add Role
          </button>
        </div>

        {masterCV.experience.map((exp, idx) => {
          const isEd = editingKey === `exp-${idx}`;
          return (
            <div key={idx} className={`epc-card ${isEd ? "editing" : ""}`}>
              <div className="epc-card-head">
                <div>
                  <strong style={{ fontSize: "0.92rem" }}>
                    {exp.role || "New Role"}
                  </strong>
                  <span
                    style={{
                      color: "var(--royal)",
                      fontWeight: 600,
                      fontSize: "0.86rem",
                    }}
                  >
                    {" "}
                    · {exp.company || "Company"}
                  </span>
                  {exp.location && (
                    <div className="muted" style={{ fontSize: "0.78rem" }}>
                      {exp.location}
                    </div>
                  )}
                </div>
                <div className="row" style={{ gap: 6, flexShrink: 0 }}>
                  {!isEd && (exp.start_date || exp.end_date) && (
                    <span className="mono-tag">
                      {exp.start_date}
                      {exp.end_date ? ` – ${exp.end_date}` : ""}
                    </span>
                  )}
                  <button
                    type="button"
                    className="btn"
                    style={{ padding: "4px 7px" }}
                    aria-label={`Edit ${exp.role || "experience"}`}
                    onClick={() => setEditingKey(isEd ? null : `exp-${idx}`)}
                  >
                    {isEd ? <Check size={13} /> : <Pencil size={13} />}
                  </button>
                  <button
                    type="button"
                    className="btn danger"
                    style={{ padding: "4px 7px" }}
                    aria-label={`Remove ${exp.role || "experience"}`}
                    onClick={() => {
                      setEditingKey(null);
                      onChange({
                        ...masterCV,
                        experience: masterCV.experience.filter(
                          (_, i) => i !== idx
                        ),
                      });
                    }}
                  >
                    <Trash2 size={13} />
                  </button>
                </div>
              </div>

              {isEd ? (
                <div
                  style={{
                    display: "flex",
                    flexDirection: "column",
                    gap: 8,
                    marginTop: 10,
                  }}
                >
                  <div className="grid-2">
                    <label className="field">
                      Role
                      <input
                        type="text"
                        value={exp.role}
                        onChange={(e) =>
                          updateExperience(idx, { role: e.target.value })
                        }
                      />
                    </label>
                    <label className="field">
                      Company
                      <input
                        type="text"
                        value={exp.company}
                        onChange={(e) =>
                          updateExperience(idx, { company: e.target.value })
                        }
                      />
                    </label>
                    <label className="field">
                      Start – End Date
                      <div className="row" style={{ flexWrap: "nowrap" }}>
                        <input
                          type="text"
                          placeholder="04/2025"
                          value={exp.start_date}
                          onChange={(e) =>
                            updateExperience(idx, { start_date: e.target.value })
                          }
                        />
                        <input
                          type="text"
                          placeholder="Present"
                          value={exp.end_date}
                          onChange={(e) =>
                            updateExperience(idx, { end_date: e.target.value })
                          }
                        />
                      </div>
                    </label>
                    <label className="field">
                      Location
                      <input
                        type="text"
                        value={exp.location}
                        onChange={(e) =>
                          updateExperience(idx, { location: e.target.value })
                        }
                      />
                    </label>
                  </div>
                  <label className="field">
                    Highlights (one bullet per line)
                    <LinesTextarea
                      rows={4}
                      value={exp.bullets}
                      onCommit={(bullets) => updateExperience(idx, { bullets })}
                    />
                  </label>
                </div>
              ) : (
                exp.bullets.length > 0 && (
                  <ul className="epc-bullets">
                    {exp.bullets.map((b, bi) => (
                      <li key={bi}>{b}</li>
                    ))}
                  </ul>
                )
              )}
            </div>
          );
        })}
      </div>

      {/* Education */}
      <div>
        <div className="epc-section-head">
          <h3 className="epc-section-title">
            <BookOpen size={15} color="var(--royal)" />
            Education ({masterCV.education.length})
          </h3>
          <button
            type="button"
            className="btn"
            style={{ padding: "4px 9px", fontSize: "0.75rem" }}
            onClick={() => {
              const idx = masterCV.education.length;
              onChange({
                ...masterCV,
                education: [
                  ...masterCV.education,
                  {
                    degree: "",
                    institution: "",
                    location: "",
                    start_date: "",
                    end_date: "",
                    grade: "",
                    thesis: "",
                    highlights: [],
                  },
                ],
              });
              setEditingKey(`edu-${idx}`);
            }}
          >
            <Plus size={13} /> Add Degree
          </button>
        </div>

        {masterCV.education.map((edu, idx) => {
          const isEd = editingKey === `edu-${idx}`;
          return (
            <div key={idx} className={`epc-card ${isEd ? "editing" : ""}`}>
              <div className="epc-card-head">
                <div>
                  <strong style={{ fontSize: "0.92rem" }}>
                    {edu.degree || "Degree"}
                  </strong>
                  <div className="muted" style={{ fontSize: "0.81rem" }}>
                    {edu.institution}
                    {edu.location ? ` · ${edu.location}` : ""}
                    {edu.grade ? ` · Grade: ${edu.grade}` : ""}
                  </div>
                </div>
                <div className="row" style={{ gap: 6, flexShrink: 0 }}>
                  {!isEd && (edu.start_date || edu.end_date) && (
                    <span className="mono-tag">
                      {edu.start_date}
                      {edu.end_date ? ` – ${edu.end_date}` : ""}
                    </span>
                  )}
                  <button
                    type="button"
                    className="btn"
                    style={{ padding: "4px 7px" }}
                    aria-label={`Edit ${edu.degree || "education"}`}
                    onClick={() => setEditingKey(isEd ? null : `edu-${idx}`)}
                  >
                    {isEd ? <Check size={13} /> : <Pencil size={13} />}
                  </button>
                  <button
                    type="button"
                    className="btn danger"
                    style={{ padding: "4px 7px" }}
                    aria-label={`Remove ${edu.degree || "education"}`}
                    onClick={() => {
                      setEditingKey(null);
                      onChange({
                        ...masterCV,
                        education: masterCV.education.filter(
                          (_, i) => i !== idx
                        ),
                      });
                    }}
                  >
                    <Trash2 size={13} />
                  </button>
                </div>
              </div>

              {isEd ? (
                <div
                  style={{
                    display: "flex",
                    flexDirection: "column",
                    gap: 8,
                    marginTop: 10,
                  }}
                >
                  <div className="grid-2">
                    <label className="field">
                      Degree
                      <input
                        type="text"
                        value={edu.degree}
                        onChange={(e) =>
                          updateEducation(idx, { degree: e.target.value })
                        }
                      />
                    </label>
                    <label className="field">
                      Institution
                      <input
                        type="text"
                        value={edu.institution}
                        onChange={(e) =>
                          updateEducation(idx, { institution: e.target.value })
                        }
                      />
                    </label>
                    <label className="field">
                      Dates
                      <div className="row" style={{ flexWrap: "nowrap" }}>
                        <input
                          type="text"
                          placeholder="10/2024"
                          value={edu.start_date}
                          onChange={(e) =>
                            updateEducation(idx, { start_date: e.target.value })
                          }
                        />
                        <input
                          type="text"
                          placeholder="Present"
                          value={edu.end_date}
                          onChange={(e) =>
                            updateEducation(idx, { end_date: e.target.value })
                          }
                        />
                      </div>
                    </label>
                    <label className="field">
                      Grade / GPA
                      <input
                        type="text"
                        value={edu.grade}
                        onChange={(e) =>
                          updateEducation(idx, { grade: e.target.value })
                        }
                      />
                    </label>
                  </div>
                  <label className="field">
                    Thesis / Focus
                    <input
                      type="text"
                      value={edu.thesis}
                      onChange={(e) =>
                        updateEducation(idx, { thesis: e.target.value })
                      }
                    />
                  </label>
                </div>
              ) : (
                edu.thesis && (
                  <div style={{ fontSize: "0.83rem", marginTop: 6 }}>
                    <strong>Thesis:</strong> {edu.thesis}
                  </div>
                )
              )}
            </div>
          );
        })}
      </div>

      {/* Projects */}
      <div>
        <div className="epc-section-head">
          <h3 className="epc-section-title">
            <FolderGit2 size={15} color="var(--royal)" />
            Projects ({masterCV.projects.length})
          </h3>
          <button
            type="button"
            className="btn"
            style={{ padding: "4px 9px", fontSize: "0.75rem" }}
            onClick={() => {
              const idx = masterCV.projects.length;
              onChange({
                ...masterCV,
                projects: [
                  ...masterCV.projects,
                  {
                    name: "",
                    role: "",
                    date: "",
                    tech_stack: [],
                    link: "",
                    bullets: [],
                  },
                ],
              });
              setEditingKey(`proj-${idx}`);
            }}
          >
            <Plus size={13} /> Add Project
          </button>
        </div>

        {masterCV.projects.map((proj, idx) => {
          const isEd = editingKey === `proj-${idx}`;
          return (
            <div key={idx} className={`epc-card ${isEd ? "editing" : ""}`}>
              <div className="epc-card-head">
                <strong style={{ fontSize: "0.92rem" }}>
                  {proj.name || "Project"}
                </strong>
                <div className="row" style={{ gap: 6, flexShrink: 0 }}>
                  {!isEd && proj.date && (
                    <span className="mono-tag">{proj.date}</span>
                  )}
                  <button
                    type="button"
                    className="btn"
                    style={{ padding: "4px 7px" }}
                    aria-label={`Edit ${proj.name || "project"}`}
                    onClick={() => setEditingKey(isEd ? null : `proj-${idx}`)}
                  >
                    {isEd ? <Check size={13} /> : <Pencil size={13} />}
                  </button>
                  <button
                    type="button"
                    className="btn danger"
                    style={{ padding: "4px 7px" }}
                    aria-label={`Remove ${proj.name || "project"}`}
                    onClick={() => {
                      setEditingKey(null);
                      onChange({
                        ...masterCV,
                        projects: masterCV.projects.filter((_, i) => i !== idx),
                      });
                    }}
                  >
                    <Trash2 size={13} />
                  </button>
                </div>
              </div>

              {isEd ? (
                <div
                  style={{
                    display: "flex",
                    flexDirection: "column",
                    gap: 8,
                    marginTop: 10,
                  }}
                >
                  <div className="grid-2">
                    <label className="field">
                      Project Name
                      <input
                        type="text"
                        value={proj.name}
                        onChange={(e) =>
                          updateProject(idx, { name: e.target.value })
                        }
                      />
                    </label>
                    <label className="field">
                      Date
                      <input
                        type="text"
                        value={proj.date}
                        onChange={(e) =>
                          updateProject(idx, { date: e.target.value })
                        }
                      />
                    </label>
                  </div>
                  <label className="field">
                    Stack (comma-separated)
                    <CsvInput
                      value={proj.tech_stack}
                      onCommit={(tech_stack) =>
                        updateProject(idx, { tech_stack })
                      }
                    />
                  </label>
                  <label className="field">
                    Highlights (one bullet per line)
                    <LinesTextarea
                      rows={3}
                      value={proj.bullets}
                      onCommit={(bullets) => updateProject(idx, { bullets })}
                    />
                  </label>
                </div>
              ) : (
                <>
                  {proj.tech_stack.length > 0 && (
                    <div className="epc-meta-chips">
                      {proj.tech_stack.map((t, ti) => (
                        <span key={ti} className="badge">
                          {t}
                        </span>
                      ))}
                    </div>
                  )}
                  {proj.bullets.length > 0 && (
                    <ul className="epc-bullets">
                      {proj.bullets.map((b, bi) => (
                        <li key={bi}>{b}</li>
                      ))}
                    </ul>
                  )}
                </>
              )}
            </div>
          );
        })}
      </div>

      {/* Publications */}
      <div>
        <div className="epc-section-head">
          <h3 className="epc-section-title">
            <Award size={15} color="var(--royal)" />
            Publications ({publications.length})
          </h3>
          <button
            type="button"
            className="btn"
            style={{ padding: "4px 9px", fontSize: "0.75rem" }}
            onClick={() => {
              const idx = publications.length;
              onChange({
                ...masterCV,
                publications: [
                  ...publications,
                  {
                    title: "",
                    authors: "",
                    venue: "",
                    date: "",
                    link: "",
                    summary: "",
                  },
                ],
              });
              setEditingKey(`pub-${idx}`);
            }}
          >
            <Plus size={13} /> Add Entry
          </button>
        </div>

        {publications.length === 0 ? (
          <div className="epc-card muted">No publications recorded.</div>
        ) : (
          publications.map((pub, idx) => {
            const isEd = editingKey === `pub-${idx}`;
            return (
              <div key={idx} className={`epc-card ${isEd ? "editing" : ""}`}>
                <div className="epc-card-head">
                  <div>
                    <strong style={{ fontSize: "0.9rem" }}>
                      {pub.title || "Publication Title"}
                    </strong>
                    {!isEd && pub.venue && (
                      <div
                        style={{
                          fontSize: "0.82rem",
                          color: "var(--royal)",
                          fontWeight: 500,
                        }}
                      >
                        {pub.venue}
                      </div>
                    )}
                  </div>
                  <div className="row" style={{ gap: 6, flexShrink: 0 }}>
                    {!isEd && pub.date && (
                      <span className="mono-tag">{pub.date}</span>
                    )}
                    <button
                      type="button"
                      className="btn"
                      style={{ padding: "4px 7px" }}
                      onClick={() => setEditingKey(isEd ? null : `pub-${idx}`)}
                    >
                      {isEd ? <Check size={13} /> : <Pencil size={13} />}
                    </button>
                    <button
                      type="button"
                      className="btn danger"
                      style={{ padding: "4px 7px" }}
                      onClick={() => {
                        setEditingKey(null);
                        onChange({
                          ...masterCV,
                          publications: publications.filter(
                            (_, i) => i !== idx
                          ),
                        });
                      }}
                    >
                      <Trash2 size={13} />
                    </button>
                  </div>
                </div>
                {isEd ? (
                  <div
                    style={{
                      display: "flex",
                      flexDirection: "column",
                      gap: 8,
                      marginTop: 10,
                    }}
                  >
                    <label className="field">
                      Title
                      <input
                        type="text"
                        value={pub.title}
                        onChange={(e) =>
                          updatePublication(idx, { title: e.target.value })
                        }
                      />
                    </label>
                    <div className="grid-2">
                      <label className="field">
                        Venue / Journal
                        <input
                          type="text"
                          value={pub.venue}
                          onChange={(e) =>
                            updatePublication(idx, { venue: e.target.value })
                          }
                        />
                      </label>
                      <label className="field">
                        Year / Date
                        <input
                          type="text"
                          value={pub.date}
                          onChange={(e) =>
                            updatePublication(idx, { date: e.target.value })
                          }
                        />
                      </label>
                    </div>
                    <label className="field">
                      Authors
                      <input
                        type="text"
                        value={pub.authors}
                        onChange={(e) =>
                          updatePublication(idx, { authors: e.target.value })
                        }
                      />
                    </label>
                  </div>
                ) : (
                  <>
                    {pub.authors && (
                      <div className="muted" style={{ fontSize: "0.8rem" }}>
                        {pub.authors}
                      </div>
                    )}
                    {pub.summary && (
                      <div style={{ fontSize: "0.83rem", marginTop: 4 }}>
                        {pub.summary}
                      </div>
                    )}
                  </>
                )}
              </div>
            );
          })
        )}
      </div>

      {/* Technical Skills */}
      <div>
        <div className="epc-section-head">
          <h3 className="epc-section-title">
            <Wrench size={15} color="var(--royal)" />
            Skills ({masterCV.skills.length} Groups)
          </h3>
          <button
            type="button"
            className="btn"
            style={{ padding: "4px 9px", fontSize: "0.75rem" }}
            onClick={() => {
              const idx = masterCV.skills.length;
              onChange({
                ...masterCV,
                skills: [...masterCV.skills, { category: "", items: [] }],
              });
              setEditingKey(`skill-${idx}`);
            }}
          >
            <Plus size={13} /> Add Group
          </button>
        </div>

        {masterCV.skills.length === 0 ? (
          <div className="epc-card muted">No skill groups extracted yet.</div>
        ) : (
          masterCV.skills.map((sg, idx) => {
            const isEd = editingKey === `skill-${idx}`;
            return (
              <div key={idx} className={`epc-card ${isEd ? "editing" : ""}`}>
                <div className="epc-card-head">
                  <strong
                    style={{ color: "var(--royal)", fontSize: "0.88rem" }}
                  >
                    {sg.category || "Skill Category"}
                  </strong>
                  <div className="row" style={{ gap: 6, flexShrink: 0 }}>
                    <button
                      type="button"
                      className="btn"
                      style={{ padding: "4px 7px" }}
                      aria-label={`Edit ${sg.category || "skill group"}`}
                      onClick={() =>
                        setEditingKey(isEd ? null : `skill-${idx}`)
                      }
                    >
                      {isEd ? <Check size={13} /> : <Pencil size={13} />}
                    </button>
                    <button
                      type="button"
                      className="btn danger"
                      style={{ padding: "4px 7px" }}
                      aria-label={`Remove ${sg.category || "skill group"}`}
                      onClick={() => {
                        setEditingKey(null);
                        onChange({
                          ...masterCV,
                          skills: masterCV.skills.filter((_, i) => i !== idx),
                        });
                      }}
                    >
                      <Trash2 size={13} />
                    </button>
                  </div>
                </div>

                {isEd ? (
                  <div
                    style={{
                      display: "flex",
                      flexDirection: "column",
                      gap: 8,
                      marginTop: 10,
                    }}
                  >
                    <label className="field">
                      Category Name
                      <input
                        type="text"
                        value={sg.category}
                        onChange={(e) =>
                          updateSkillGroup(idx, { category: e.target.value })
                        }
                      />
                    </label>
                    <label className="field">
                      Skills (comma-separated)
                      <CsvInput
                        value={sg.items}
                        onCommit={(items) => updateSkillGroup(idx, { items })}
                      />
                    </label>
                  </div>
                ) : (
                  <div className="epc-meta-chips" style={{ marginBottom: 0 }}>
                    {sg.items.map((skill, si) => (
                      <span key={si} className="badge">
                        {skill}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>

      {/* Languages */}
      <div className="epc-card">
        <div className="epc-section-title" style={{ marginBottom: 8 }}>
          <Globe size={15} color="var(--royal)" />
          Languages ({masterCV.languages.length})
        </div>
        <div className="epc-meta-chips">
          {masterCV.languages.map((l, idx) => (
            <span key={idx} className="epc-inline-chip">
              {l.language} · {l.level}
              <button
                type="button"
                className="epc-chip-remove"
                aria-label={`Remove ${l.language}`}
                onClick={() =>
                  onChange({
                    ...masterCV,
                    languages: masterCV.languages.filter((_, i) => i !== idx),
                  })
                }
              >
                <X size={12} />
              </button>
            </span>
          ))}
        </div>
        <div className="row" style={{ gap: 6 }}>
          <input
            type="text"
            placeholder="Language (e.g. German)"
            value={newLangName}
            onChange={(e) => setNewLangName(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && addLanguage()}
            style={{ maxWidth: 180, padding: "6px 9px", fontSize: "0.82rem" }}
          />
          <input
            type="text"
            placeholder="CEFR / Level"
            value={newLangLevel}
            onChange={(e) => setNewLangLevel(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && addLanguage()}
            style={{ maxWidth: 96, padding: "6px 9px", fontSize: "0.82rem" }}
          />
          <button
            type="button"
            className="btn"
            style={{ padding: "6px 10px", fontSize: "0.8rem" }}
            onClick={addLanguage}
          >
            <Plus size={13} /> Add
          </button>
        </div>
      </div>

      {/* Interests & Hobbies */}
      <div className="epc-card">
        <div className="epc-section-title" style={{ marginBottom: 8 }}>
          <Heart size={15} color="var(--royal)" />
          Interests &amp; Hobbies ({hobbies.length})
        </div>
        <div className="epc-meta-chips">
          {hobbies.length === 0 ? (
            <span className="muted" style={{ fontSize: "0.82rem" }}>
              No interests added yet.
            </span>
          ) : (
            hobbies.map((hobby, idx) => (
              <span key={idx} className="epc-inline-chip">
                {hobby}
                <button
                  type="button"
                  className="epc-chip-remove"
                  aria-label={`Remove ${hobby}`}
                  onClick={() =>
                    onChange({
                      ...masterCV,
                      hobbies: hobbies.filter((_, i) => i !== idx),
                    })
                  }
                >
                  <X size={12} />
                </button>
              </span>
            ))
          )}
        </div>
        <div className="row" style={{ gap: 6 }}>
          <input
            type="text"
            placeholder="Add an interest or hobby..."
            value={newHobby}
            onChange={(e) => setNewHobby(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && addHobby()}
            style={{ maxWidth: 240, padding: "6px 9px", fontSize: "0.82rem" }}
          />
          <button
            type="button"
            className="btn"
            style={{ padding: "6px 10px", fontSize: "0.8rem" }}
            onClick={addHobby}
          >
            <Plus size={13} /> Add
          </button>
        </div>
      </div>
    </div>
  );
};