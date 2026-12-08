import React from "react";
import {
  Camera,
  Check,
  CheckCircle2,
  Image as ImageIcon,
  LayoutTemplate,
  Trash2,
} from "lucide-react";
import type {
  LatexTemplateSpec,
  LayoutStyleOptions,
  PhotoShape,
} from "../types";

interface Props {
  templates: LatexTemplateSpec[];
  layoutOptions: LayoutStyleOptions;
  hasPhoto: boolean;
  photoVersion: number;
  busy: boolean;
  onChangeLayout: (next: LayoutStyleOptions) => void;
  onOpenPhotoUpload: () => void;
  onDeletePhoto: () => void;
}

const ACCENT_SWATCHES: { hex: string; name: string }[] = [
  { hex: "#183A63", name: "Prussian Blue" },
  { hex: "#263238", name: "Slate Charcoal" },
  { hex: "#0F5132", name: "Forest Emerald" },
  { hex: "#6B1D2F", name: "Academic Burgundy" },
  { hex: "#111827", name: "Classic Black" },
];

const PHOTO_SHAPES: { id: PhotoShape; label: string }[] = [
  { id: "rectangle", label: "Rectangle" },
  { id: "rounded", label: "Rounded" },
  { id: "circle", label: "Circle" },
];

function renderMiniSchematic(templateId: string, accent: string) {
  if (templateId === "sidebar_modern") {
    return (
      <svg width="42" height="54" viewBox="0 0 42 54" fill="none">
        <rect x="0.5" y="0.5" width="41" height="53" rx="4" fill="#fff" stroke="#cbd5e1" />
        <rect x="1" y="1" width="13" height="52" rx="3" fill="#eef2ff" />
        <circle cx="7.5" cy="10" r="4" fill={accent} opacity="0.85" />
        <rect x="3" y="18" width="9" height="2" rx="1" fill="#94a3b8" />
        <rect x="3" y="23" width="7" height="2" rx="1" fill="#cbd5e1" />
        <rect x="17" y="6" width="20" height="3" rx="1" fill={accent} />
        <rect x="17" y="13" width="21" height="2" rx="1" fill="#94a3b8" />
        <rect x="17" y="18" width="18" height="2" rx="1" fill="#cbd5e1" />
        <rect x="17" y="26" width="15" height="2.5" rx="1" fill={accent} />
        <rect x="17" y="32" width="21" height="2" rx="1" fill="#94a3b8" />
      </svg>
    );
  }
  if (templateId === "german_moderncv") {
    return (
      <svg width="42" height="54" viewBox="0 0 42 54" fill="none">
        <rect x="0.5" y="0.5" width="41" height="53" rx="4" fill="#fff" stroke="#cbd5e1" />
        <rect x="4" y="5" width="22" height="3.5" rx="1" fill={accent} />
        <rect x="30" y="4" width="8" height="10" rx="1.5" fill="#e2e8f0" stroke={accent} strokeWidth="0.8" />
        <rect x="4" y="18" width="9" height="2" rx="1" fill={accent} />
        <rect x="15" y="18" width="22" height="2" rx="1" fill={accent} />
        <rect x="4" y="24" width="8" height="2" rx="1" fill="#cbd5e1" />
        <rect x="15" y="24" width="22" height="2" rx="1" fill="#94a3b8" />
        <rect x="15" y="29" width="18" height="2" rx="1" fill="#cbd5e1" />
        <rect x="4" y="37" width="9" height="2" rx="1" fill={accent} />
        <rect x="15" y="37" width="20" height="2" rx="1" fill={accent} />
      </svg>
    );
  }
  if (templateId === "jakes_resume") {
    return (
      <svg width="42" height="54" viewBox="0 0 42 54" fill="none">
        <rect x="0.5" y="0.5" width="41" height="53" rx="4" fill="#fff" stroke="#cbd5e1" />
        <rect x="11" y="5" width="20" height="3.5" rx="1" fill="#0f172a" />
        <rect x="8" y="10" width="26" height="1.8" rx="0.9" fill="#94a3b8" />
        <rect x="4" y="16" width="34" height="1.2" fill={accent} />
        <rect x="4" y="20" width="32" height="2" rx="1" fill="#64748b" />
        <rect x="4" y="24" width="28" height="2" rx="1" fill="#cbd5e1" />
        <rect x="4" y="30" width="34" height="1.2" fill={accent} />
        <rect x="4" y="34" width="30" height="2" rx="1" fill="#64748b" />
        <rect x="4" y="38" width="26" height="2" rx="1" fill="#cbd5e1" />
        <rect x="4" y="44" width="34" height="1.2" fill={accent} />
      </svg>
    );
  }
  return (
    <svg width="42" height="54" viewBox="0 0 42 54" fill="none">
      <rect x="0.5" y="0.5" width="41" height="53" rx="4" fill="#fff" stroke="#cbd5e1" />
      <rect x="4" y="6" width="22" height="3.5" rx="1" fill="#0f172a" />
      <rect x="30" y="5" width="8" height="10" rx="2" fill="#eef2ff" stroke="#cbd5e1" />
      <rect x="4" y="18" width="34" height="1.4" fill={accent} />
      <rect x="4" y="22" width="32" height="2" rx="1" fill="#94a3b8" />
      <rect x="4" y="27" width="26" height="2" rx="1" fill="#cbd5e1" />
      <rect x="4" y="34" width="34" height="1.4" fill={accent} />
      <rect x="4" y="38" width="30" height="2" rx="1" fill="#94a3b8" />
    </svg>
  );
}

export const LayoutToolbar: React.FC<Props> = ({
  templates,
  layoutOptions,
  hasPhoto,
  photoVersion,
  busy,
  onChangeLayout,
  onOpenPhotoUpload,
  onDeletePhoto,
}) => {
  const activeTemplate =
    templates.find((t) => t.id === layoutOptions.template_id) || templates[0];

  const handleSelectTemplate = (spec: LatexTemplateSpec) => {
    if (spec.id === layoutOptions.template_id) return;
    onChangeLayout({
      ...layoutOptions,
      template_id: spec.id,
      include_photo: spec.supports_photo
        ? layoutOptions.include_photo || (spec.id === "sidebar_modern" && hasPhoto)
        : false,
      photo_shape: spec.default_photo_shape,
    });
  };

  return (
    <div
      style={{
        padding: 16,
        borderRadius: 14,
        border: "1px solid var(--border)",
        background: "#f8fafc",
        marginBottom: 16,
      }}
    >
      <div className="row-between" style={{ marginBottom: 10 }}>
        <div className="row" style={{ gap: 7 }}>
          <LayoutTemplate size={16} color="var(--primary)" />
          <strong style={{ fontSize: "0.9rem" }}>
            Overleaf CV Layout &amp; Photo Studio
          </strong>
        </div>
        <span className="muted" style={{ fontSize: "0.78rem" }}>
          Switch layouts instantly without losing your tailored content
        </span>
      </div>

      {/* 4 Overleaf Template Cards */}
      <div className="template-grid">
        {templates.map((spec) => {
          const selected = spec.id === layoutOptions.template_id;
          return (
            <button
              key={spec.id}
              type="button"
              aria-pressed={selected}
              disabled={busy}
              className={`template-card ${selected ? "selected" : ""}`}
              onClick={() => handleSelectTemplate(spec)}
            >
              <div style={{ flexShrink: 0 }}>
                {renderMiniSchematic(spec.id, layoutOptions.accent_color)}
              </div>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div className="row-between" style={{ gap: 4, marginBottom: 3 }}>
                  <strong style={{ fontSize: "0.84rem" }}>
                    {spec.short_name}
                  </strong>
                  {selected && <CheckCircle2 size={14} color="var(--primary)" />}
                </div>
                <div
                  className="muted"
                  style={{ fontSize: "0.73rem", lineHeight: 1.35, marginBottom: 5 }}
                >
                  {spec.recommended_for}
                </div>
                <div className="row" style={{ gap: 4 }}>
                  <span className={`badge ${spec.ats_optimized ? "matched" : "partial"}`}>
                    {spec.ats_optimized ? "ATS" : "2-Col"}
                  </span>
                  <span className="mono-tag">
                    {spec.supports_photo ? "Photo" : "No Photo"}
                  </span>
                </div>
              </div>
            </button>
          );
        })}
      </div>

      {/* Bottom Row: Accent Color Swatches + Photo Upload & Shape Controls */}
      <div
        className="row-between"
        style={{
          marginTop: 14,
          paddingTop: 12,
          borderTop: "1px solid var(--border)",
          gap: 14,
        }}
      >
        {/* Accent Color Swatches */}
        <div className="row" style={{ gap: 8 }}>
          <span style={{ fontSize: "0.8rem", fontWeight: 600 }}>Accent:</span>
          {ACCENT_SWATCHES.map((sw) => {
            const active =
              layoutOptions.accent_color.toUpperCase() === sw.hex.toUpperCase();
            return (
              <button
                key={sw.hex}
                type="button"
                title={sw.name}
                aria-label={`Accent color ${sw.name}`}
                aria-pressed={active}
                disabled={busy}
                onClick={() =>
                  onChangeLayout({ ...layoutOptions, accent_color: sw.hex })
                }
                style={{
                  width: 24,
                  height: 24,
                  borderRadius: "50%",
                  border: active ? "2px solid var(--primary)" : "2px solid #fff",
                  boxShadow: active
                    ? "0 0 0 2px rgba(79,70,229,0.35)"
                    : "0 0 0 1px #cbd5e1",
                  background: sw.hex,
                  cursor: "pointer",
                  display: "inline-flex",
                  alignItems: "center",
                  justifyContent: "center",
                  padding: 0,
                }}
              >
                {active && <Check size={12} color="#fff" />}
              </button>
            );
          })}
        </div>

        {/* Photo Controls */}
        {activeTemplate?.supports_photo ? (
          <div className="row" style={{ gap: 10 }}>
            {hasPhoto ? (
              <img
                src={`/api/profile/photo?v=${photoVersion}`}
                alt="CV Profile"
                style={{
                  width: 34,
                  height: 34,
                  objectFit: "cover",
                  borderRadius:
                    layoutOptions.photo_shape === "circle"
                      ? "50%"
                      : layoutOptions.photo_shape === "rounded"
                      ? 8
                      : 3,
                  border: "1.5px solid var(--primary)",
                }}
              />
            ) : (
              <div
                style={{
                  width: 34,
                  height: 34,
                  borderRadius: 8,
                  background: "#e2e8f0",
                  display: "inline-flex",
                  alignItems: "center",
                  justifyContent: "center",
                  color: "var(--muted)",
                }}
              >
                <ImageIcon size={16} />
              </div>
            )}

            <button
              type="button"
              className="btn"
              style={{ padding: "6px 11px", fontSize: "0.8rem" }}
              disabled={busy}
              onClick={onOpenPhotoUpload}
            >
              <Camera size={14} />
              {hasPhoto ? "Change Photo" : "Upload Photo"}
            </button>

            {hasPhoto && (
              <>
                <label
                  className="row"
                  style={{ fontSize: "0.82rem", cursor: "pointer" }}
                >
                  <input
                    type="checkbox"
                    checked={layoutOptions.include_photo}
                    disabled={busy}
                    onChange={(e) =>
                      onChangeLayout({
                        ...layoutOptions,
                        include_photo: e.target.checked,
                      })
                    }
                  />
                  Show Photo
                </label>

                {layoutOptions.include_photo && (
                  <div className="row" style={{ gap: 4 }}>
                    {PHOTO_SHAPES.map((sh) => (
                      <button
                        key={sh.id}
                        type="button"
                        aria-pressed={layoutOptions.photo_shape === sh.id}
                        disabled={busy}
                        className={`btn ${
                          layoutOptions.photo_shape === sh.id ? "primary" : ""
                        }`}
                        style={{ padding: "4px 8px", fontSize: "0.74rem" }}
                        onClick={() =>
                          onChangeLayout({
                            ...layoutOptions,
                            photo_shape: sh.id,
                          })
                        }
                      >
                        {sh.label}
                      </button>
                    ))}
                  </div>
                )}

                <button
                  type="button"
                  className="btn danger"
                  title="Remove saved photo"
                  aria-label="Remove saved photo"
                  style={{ padding: "5px 8px" }}
                  disabled={busy}
                  onClick={onDeletePhoto}
                >
                  <Trash2 size={14} />
                </button>
              </>
            )}
          </div>
        ) : (
          <span className="muted" style={{ fontSize: "0.78rem" }}>
            {activeTemplate?.short_name} is photo-free for maximum ATS density —
            your saved photo stays safe for other layouts.
          </span>
        )}
      </div>
    </div>
  );
};
