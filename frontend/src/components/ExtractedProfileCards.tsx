import React from "react";
import type { MasterCV } from "../types";

interface Props {
  masterCV: MasterCV;
}

export const ExtractedProfileCards: React.FC<Props> = ({ masterCV }) => {
  const publications = masterCV.publications || [];
  const hobbies = masterCV.hobbies || [];

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
      {/* Contact & Summary */}
      <div className="entity-card">
        <div className="entity-card-title">
          <strong>{masterCV.contact.full_name || "Unnamed Candidate"}</strong>
          <span className="mono-tag">CONTACT</span>
        </div>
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
      </div>

      {/* Experience */}
      {masterCV.experience.length > 0 && (
        <div>
          <h3 style={{ marginBottom: 6 }}>
            Experience ({masterCV.experience.length})
          </h3>
          {masterCV.experience.map((exp, idx) => (
            <div key={idx} className="entity-card">
              <div className="entity-card-title">
                <strong>
                  {exp.role} ·{" "}
                  <span style={{ color: "var(--primary)" }}>{exp.company}</span>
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
          Publications ({publications.length})
        </h3>
        {publications.length === 0 ? (
          <div className="entity-card muted">
            No publications extracted yet. Add journal/conference papers via
            JSON Schema or import a CV containing publications.
          </div>
        ) : (
          publications.map((pub, idx) => (
            <div key={idx} className="entity-card">
              <div className="entity-card-title">
                <strong>{pub.title}</strong>
                {pub.date && <span className="mono-tag">{pub.date}</span>}
              </div>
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
          <div className="entity-card muted">No skills extracted yet.</div>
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
          Hobbies &amp; Interests ({hobbies.length})
        </h3>
        {hobbies.length === 0 ? (
          <div className="entity-card muted">
            No hobbies or personal interests extracted yet.
          </div>
        ) : (
          <div className="entity-card">
            <div className="row" style={{ gap: 6 }}>
              {hobbies.map((hobby, idx) => (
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
};
