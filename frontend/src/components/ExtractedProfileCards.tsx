import React, { useEffect, useState } from "react";
import { Check, Pencil, Plus, Trash2, X } from "lucide-react";
import type { MasterCV } from "../types";

/** Non-lossy multi-line editor: preserves trailing newlines/spaces while typing, commits cleanly on blur. */
const LinesTextarea: React.FC<{
  rows?: number;
  value: string[];
  onCommit: (lines: string[]) => void;
}> = ({ rows = 4, value, onCommit }) => {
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

/** Non-lossy comma-separated input: preserves trailing commas while typing, commits cleanly on blur. */
const CsvInput: React.FC<{
  value: string[];
  onCommit: (items: string[]) => void;
}> = ({ value, onCommit }) => {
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

  const updateExperience = (
    idx: number,
    patch: Partial<MasterCV["experience"][number]>
  ) => {
    const next = masterCV.experience.map((item, i) =>
      i === idx ? { ...item, ...patch } : item
    );
    onChange({ ...masterCV, experience: next });
  };

  const updateEducation = (
    idx: number,
    patch: Partial<MasterCV["education"][number]>
  ) => {
    const next = masterCV.education.map((item, i) =>
      i === idx ? { ...item, ...patch } : item
    );
    onChange({ ...masterCV, education: next });
  };

  const updateProject = (
    idx: number,
    patch: Partial<MasterCV["projects"][number]>
  ) => {
    const next = masterCV.projects.map((item, i) =>
      i === idx ? { ...item, ...patch } : item
    );
    onChange({ ...masterCV, projects: next });
  };

  const updatePublication = (
    idx: number,
    patch: Partial<MasterCV["publications"][number]>
  ) => {
    const next = publications.map((item, i) =>
      i === idx ? { ...item, ...patch } : item
    );
    onChange({ ...masterCV, publications: next });
  };

  const updateSkillGroup = (
    idx: number,
    patch: Partial<MasterCV["skills"][number]>
  ) => {
    const next = masterCV.skills.map((item, i) =>
      i === idx ? { ...item, ...patch } : item
    );
    onChange({ ...masterCV, skills: next });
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

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
      {/* Contact & Summary */}
      <div className="entity-card">
        <div className="entity-card-title">
          <strong>{masterCV.contact.full_name || "Unnamed Candidate"}</strong>
          <div className="row" style={{ gap: 6 }}>
            <span className="mono-tag">CONTACT</span>
            <button
              className="btn"
              style={{ padding: "4px 8px", fontSize: "0.75rem" }}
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
        </div>

        {editingKey === "contact" ? (
          <div style={{ display: "flex", flexDirection: "column", gap: 8, marginTop: 8 }}>
            <div className="grid-2">
              <label className="field">
                Full Name
                <input
                  type="text"
                  value={masterCV.contact.full_name}
                  onChange={(e) =>
                    onChange({
                      ...masterCV,
                      contact: { ...masterCV.contact, full_name: e.target.value },
                    })
                  }
                />
              </label>
              <label className="field">
                Headline
                <input
                  type="text"
                  value={masterCV.contact.headline}
                  onChange={(e) =>
                    onChange({
                      ...masterCV,
                      contact: { ...masterCV.contact, headline: e.target.value },
                    })
                  }
                />
              </label>
              <label className="field">
                Email
                <input
                  type="email"
                  value={masterCV.contact.email}
                  onChange={(e) =>
                    onChange({
                      ...masterCV,
                      contact: { ...masterCV.contact, email: e.target.value },
                    })
                  }
                />
              </label>
              <label className="field">
                Location
                <input
                  type="text"
                  value={masterCV.contact.location}
                  onChange={(e) =>
                    onChange({
                      ...masterCV,
                      contact: { ...masterCV.contact, location: e.target.value },
                    })
                  }
                />
              </label>
              <label className="field">
                Phone
                <input
                  type="text"
                  value={masterCV.contact.phone}
                  onChange={(e) =>
                    onChange({
                      ...masterCV,
                      contact: { ...masterCV.contact, phone: e.target.value },
                    })
                  }
                />
              </label>
              <label className="field">
                GitHub
                <input
                  type="text"
                  value={masterCV.contact.github}
                  onChange={(e) =>
                    onChange({
                      ...masterCV,
                      contact: { ...masterCV.contact, github: e.target.value },
                    })
                  }
                />
              </label>
              <label className="field">
                LinkedIn
                <input
                  type="text"
                  value={masterCV.contact.linkedin}
                  onChange={(e) =>
                    onChange({
                      ...masterCV,
                      contact: { ...masterCV.contact, linkedin: e.target.value },
                    })
                  }
                />
              </label>
              <label className="field">
                Website / Portfolio
                <input
                  type="text"
                  value={masterCV.contact.website}
                  onChange={(e) =>
                    onChange({
                      ...masterCV,
                      contact: { ...masterCV.contact, website: e.target.value },
                    })
                  }
                />
              </label>
              <label className="field">
                Date of Birth (DE optional)
                <input
                  type="text"
                  placeholder="DD.MM.YYYY"
                  value={masterCV.contact.date_of_birth}
                  onChange={(e) =>
                    onChange({
                      ...masterCV,
                      contact: {
                        ...masterCV.contact,
                        date_of_birth: e.target.value,
                      },
                    })
                  }
                />
              </label>
              <label className="field">
                Nationality (DE optional)
                <input
                  type="text"
                  value={masterCV.contact.nationality}
                  onChange={(e) =>
                    onChange({
                      ...masterCV,
                      contact: {
                        ...masterCV.contact,
                        nationality: e.target.value,
                      },
                    })
                  }
                />
              </label>
              <label className="field">
                Work Permit / Visa (DE optional)
                <input
                  type="text"
                  value={masterCV.contact.work_permit}
                  onChange={(e) =>
                    onChange({
                      ...masterCV,
                      contact: {
                        ...masterCV.contact,
                        work_permit: e.target.value,
                      },
                    })
                  }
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
                  fontSize: "0.88rem",
                  color: "var(--primary)",
                  marginBottom: 4,
                }}
              >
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
          </>
        )}
      </div>

      {/* Experience */}
      <div>
        <div className="row-between" style={{ marginBottom: 6 }}>
          <h3 style={{ margin: 0 }}>
            Experience ({masterCV.experience.length})
          </h3>
          <button
            className="btn"
            style={{ padding: "4px 9px", fontSize: "0.76rem" }}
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
            <Plus size={13} /> Add
          </button>
        </div>
        {masterCV.experience.map((exp, idx) => {
          const isEd = editingKey === `exp-${idx}`;
          return (
            <div key={idx} className="entity-card">
              <div className="entity-card-title">
                <strong>
                  {exp.role || "New Role"} ·{" "}
                  <span style={{ color: "var(--primary)" }}>
                    {exp.company || "Company"}
                  </span>
                </strong>
                <div className="row" style={{ gap: 6, flexShrink: 0 }}>
                  {!isEd && (
                    <span className="mono-tag">
                      {exp.start_date}
                      {exp.end_date ? ` – ${exp.end_date}` : ""}
                    </span>
                  )}
                  <button
                    className="btn"
                    style={{ padding: "4px 7px" }}
                    title="Edit experience"
                    aria-label={`Edit ${exp.role || "experience"}`}
                    onClick={() => setEditingKey(isEd ? null : `exp-${idx}`)}
                  >
                    {isEd ? <Check size={13} /> : <Pencil size={13} />}
                  </button>
                  <button
                    className="btn danger"
                    style={{ padding: "4px 7px" }}
                    title="Remove experience"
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
                    marginTop: 8,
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
                    Bullets (one per line)
                    <LinesTextarea
                      rows={4}
                      value={exp.bullets}
                      onCommit={(bullets) => updateExperience(idx, { bullets })}
                    />
                  </label>
                </div>
              ) : (
                <>
                  {exp.location && (
                    <div className="muted" style={{ marginBottom: 6 }}>
                      {exp.location}
                    </div>
                  )}
                  {exp.bullets.length > 0 && (
                    <ul
                      style={{ margin: 0, paddingLeft: 18, fontSize: "0.86rem" }}
                    >
                      {exp.bullets.map((b, bi) => (
                        <li key={bi} style={{ marginBottom: 2 }}>
                          {b}
                        </li>
                      ))}
                    </ul>
                  )}
                </>
              )}
            </div>
          );
        })}
      </div>

      {/* Education */}
      <div>
        <div className="row-between" style={{ marginBottom: 6 }}>
          <h3 style={{ margin: 0 }}>
            Education ({masterCV.education.length})
          </h3>
          <button
            className="btn"
            style={{ padding: "4px 9px", fontSize: "0.76rem" }}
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
            <Plus size={13} /> Add
          </button>
        </div>
        {masterCV.education.map((edu, idx) => {
          const isEd = editingKey === `edu-${idx}`;
          return (
            <div key={idx} className="entity-card">
              <div className="entity-card-title">
                <strong>{edu.degree || "Degree"}</strong>
                <div className="row" style={{ gap: 6, flexShrink: 0 }}>
                  {!isEd && (
                    <span className="mono-tag">
                      {edu.start_date}
                      {edu.end_date ? ` – ${edu.end_date}` : ""}
                    </span>
                  )}
                  <button
                    className="btn"
                    style={{ padding: "4px 7px" }}
                    aria-label={`Edit ${edu.degree || "education"}`}
                    onClick={() => setEditingKey(isEd ? null : `edu-${idx}`)}
                  >
                    {isEd ? <Check size={13} /> : <Pencil size={13} />}
                  </button>
                  <button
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
                    marginTop: 8,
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
                    Thesis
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
                <>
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
                </>
              )}
            </div>
          );
        })}
      </div>

      {/* Projects */}
      <div>
        <div className="row-between" style={{ marginBottom: 6 }}>
          <h3 style={{ margin: 0 }}>Projects ({masterCV.projects.length})</h3>
          <button
            className="btn"
            style={{ padding: "4px 9px", fontSize: "0.76rem" }}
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
            <Plus size={13} /> Add
          </button>
        </div>
        {masterCV.projects.map((proj, idx) => {
          const isEd = editingKey === `proj-${idx}`;
          return (
            <div key={idx} className="entity-card">
              <div className="entity-card-title">
                <strong>{proj.name || "Project"}</strong>
                <div className="row" style={{ gap: 6, flexShrink: 0 }}>
                  {!isEd && proj.date && (
                    <span className="mono-tag">{proj.date}</span>
                  )}
                  <button
                    className="btn"
                    style={{ padding: "4px 7px" }}
                    aria-label={`Edit ${proj.name || "project"}`}
                    onClick={() => setEditingKey(isEd ? null : `proj-${idx}`)}
                  >
                    {isEd ? <Check size={13} /> : <Pencil size={13} />}
                  </button>
                  <button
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
                    marginTop: 8,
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
                    Tech Stack (comma-separated)
                    <CsvInput
                      value={proj.tech_stack}
                      onCommit={(tech_stack) =>
                        updateProject(idx, { tech_stack })
                      }
                    />
                  </label>
                  <label className="field">
                    Bullets (one per line)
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
                    <div className="row" style={{ gap: 5, marginBottom: 6 }}>
                      {proj.tech_stack.map((t, ti) => (
                        <span key={ti} className="badge">
                          {t}
                        </span>
                      ))}
                    </div>
                  )}
                  {proj.bullets.length > 0 && (
                    <ul
                      style={{ margin: 0, paddingLeft: 18, fontSize: "0.85rem" }}
                    >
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
        <div className="row-between" style={{ marginBottom: 6 }}>
          <h3 style={{ margin: 0 }}>Publications ({publications.length})</h3>
          <button
            className="btn"
            style={{ padding: "4px 9px", fontSize: "0.76rem" }}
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
            <Plus size={13} /> Add
          </button>
        </div>
        {publications.length === 0 ? (
          <div className="entity-card muted">No publications yet.</div>
        ) : (
          publications.map((pub, idx) => {
            const isEd = editingKey === `pub-${idx}`;
            return (
              <div key={idx} className="entity-card">
                <div className="entity-card-title">
                  <strong>{pub.title || "Publication Title"}</strong>
                  <div className="row" style={{ gap: 6, flexShrink: 0 }}>
                    {!isEd && pub.date && (
                      <span className="mono-tag">{pub.date}</span>
                    )}
                    <button
                      className="btn"
                      style={{ padding: "4px 7px" }}
                      onClick={() => setEditingKey(isEd ? null : `pub-${idx}`)}
                    >
                      {isEd ? <Check size={13} /> : <Pencil size={13} />}
                    </button>
                    <button
                      className="btn danger"
                      style={{ padding: "4px 7px" }}
                      onClick={() =>
                        onChange({
                          ...masterCV,
                          publications: publications.filter(
                            (_, i) => i !== idx
                          ),
                        })
                      }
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
                      marginTop: 8,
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
                    {pub.venue && (
                      <div
                        style={{
                          fontSize: "0.85rem",
                          color: "var(--primary)",
                          marginBottom: 2,
                        }}
                      >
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
                  </>
                )}
              </div>
            );
          })
        )}
      </div>

      {/* Technical Skills */}
      <div>
        <div className="row-between" style={{ marginBottom: 6 }}>
          <h3 style={{ margin: 0 }}>
            Technical Skills ({masterCV.skills.length} Groups)
          </h3>
          <button
            className="btn"
            style={{ padding: "4px 9px", fontSize: "0.76rem" }}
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
          <div className="entity-card muted">No skills extracted yet.</div>
        ) : (
          masterCV.skills.map((sg, idx) => {
            const isEd = editingKey === `skill-${idx}`;
            return (
              <div key={idx} className="entity-card">
                <div className="entity-card-title">
                  <strong style={{ color: "var(--primary)", fontSize: "0.86rem" }}>
                    {sg.category || "Skill Category"}
                  </strong>
                  <div className="row" style={{ gap: 6, flexShrink: 0 }}>
                    <button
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
                      marginTop: 8,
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
                  <div className="row" style={{ gap: 5, marginTop: 4 }}>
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
      <div className="entity-card">
        <div className="entity-card-title" style={{ marginBottom: 8 }}>
          <strong>Languages ({masterCV.languages.length})</strong>
        </div>
        <div className="row" style={{ gap: 6, marginBottom: 10 }}>
          {masterCV.languages.map((l, idx) => (
            <span key={idx} className="mono-tag row" style={{ gap: 4 }}>
              {l.language}: {l.level}
              <button
                type="button"
                aria-label={`Remove ${l.language}`}
                onClick={() =>
                  onChange({
                    ...masterCV,
                    languages: masterCV.languages.filter((_, i) => i !== idx),
                  })
                }
                style={{
                  border: "none",
                  background: "transparent",
                  cursor: "pointer",
                  padding: 0,
                  display: "inline-flex",
                  color: "var(--muted)",
                }}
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
            placeholder="Level (C1)"
            value={newLangLevel}
            onChange={(e) => setNewLangLevel(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && addLanguage()}
            style={{ maxWidth: 90, padding: "6px 9px", fontSize: "0.82rem" }}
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

      {/* Hobbies & Interests */}
      <div className="entity-card">
        <div className="entity-card-title" style={{ marginBottom: 8 }}>
          <strong>Hobbies &amp; Interests ({hobbies.length})</strong>
        </div>
        <div className="row" style={{ gap: 6, marginBottom: 10 }}>
          {hobbies.length === 0 ? (
            <span className="muted">No hobbies added yet.</span>
          ) : (
            hobbies.map((hobby, idx) => (
              <span key={idx} className="badge" style={{ gap: 5 }}>
                {hobby}
                <button
                  type="button"
                  aria-label={`Remove ${hobby}`}
                  onClick={() =>
                    onChange({
                      ...masterCV,
                      hobbies: hobbies.filter((_, i) => i !== idx),
                    })
                  }
                  style={{
                    border: "none",
                    background: "transparent",
                    cursor: "pointer",
                    padding: 0,
                    display: "inline-flex",
                    color: "var(--primary)",
                  }}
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
            placeholder="Add a hobby or interest..."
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
