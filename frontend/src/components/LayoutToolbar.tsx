import React from "react";
import {
  Camera,
  Check,
  CheckCircle2,
  Image as ImageIcon,
  LayoutTemplate,
  Palette,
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

const LAYOUT_TOOLBAR_CSS = `
  .lt-shell {
    border: 1px solid var(--border-strong);
    border-radius: var(--radius);
    background-color: var(--surface);
    box-shadow: var(--shadow);
    overflow: hidden;
    margin-bottom: 16px;
    animation: ui-fade-in var(--t-med) var(--ease-out) both;
  }

  .lt-header {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 12px;
    flex-wrap: wrap;
    padding: 12px 18px;
    background-color: var(--sidebar-bg);
    color: var(--sidebar-text);
    border-bottom: 1px solid var(--sidebar-border);
  }

  .lt-body {
    padding: 16px 18px;
    background-color: var(--surface-alt);
  }

  .lt-swatch {
    width: 24px;
    height: 24px;
    border-radius: 50%;
    padding: 0;
    cursor: pointer;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    border: 2px solid #ffffff;
    box-shadow: 0 0 0 1px var(--border-strong);
    transition: transform var(--t-fast) var(--ease-out), box-shadow var(--t-fast) ease;
  }

  .lt-swatch:hover:not(:disabled) {
    transform: translateY(-1px) scale(1.06);
  }

  .lt-swatch.active {
    border-color: #ffffff;
    box-shadow: 0 0 0 2px var(--royal), 0 4px 10px rgba(29, 78, 216, 0.25);
  }

  .lt-controls-bar {
    display: flex;
    justify-content: space-between;
    align-items: center;
    flex-wrap: wrap;
    gap: 14px;
    margin-top: 14px;
    padding: 12px 14px;
    border-radius: var(--radius-sm);
    background-color: var(--surface);
    border: 1px solid var(--border);
  }

  .lt-photo-thumb {
    width: 36px;
    height: 36px;
    object-fit: cover;
    border: 1.5px solid var(--royal);
    flex-shrink: 0;
    transition: border-radius var(--t-fast) ease;
  }

  .lt-photo-empty {
    width: 36px;
    height: 36px;
    border-radius: 8px;
    background-color: var(--surface-tint);
    border: 1px solid #bfdbfe;
    color: var(--royal);
    display: inline-flex;
    align-items: center;
    justify-content: center;
    flex-shrink: 0;
  }

  .lt-shape-group {
    display: inline-flex;
    padding: 2px;
    border-radius: 8px;
    background-color: var(--surface-alt);
    border: 1px solid var(--border);
    gap: 2px;
  }

  .lt-shape-btn {
    padding: 4px 9px;
    border: none;
    border-radius: 6px;
    background: transparent;
    color: var(--muted);
    font-size: 0.74rem;
    font-weight: 600;
    cursor: pointer;
  }

  .lt-shape-btn.active {
    background-color: var(--royal);
    color: #ffffff;
  }
`;

const ACCENT_SWATCHES: { hex: string; name: string }[] = [
  { hex: "#1D4ED8", name: "Royal Cobalt" },
  { hex: "#183A63", name: "Prussian Blue" },
  { hex: "#263238", name: "Slate Charcoal" },
  { hex: "#0F5132", name: "Forest Emerald" },
  { hex: "#6B1D2F", name: "Academic Burgundy" },
  { hex: "#111827", name: "Classic Black" },
];

const PHOTO_SHAPES: { id: PhotoShape; label: string }[] = [
  { id: "rectangle", label: "Rect" },
  { id: "rounded", label: "Rounded" },
  { id: "circle", label: "Circle" },
];

function renderMiniSchematic(templateId: string, accent: string) {
  if (templateId === "sidebar_modern") {
    return (
      <svg width="42" height="54" viewBox="0 0 42 54" fill="none">
        <rect x="0.5" y="0.5" width="41" height="53" rx="4" fill="#fff" stroke="#cbd5e1" />
        <rect x="1" y="1" width="13" height="52" rx="3" fill="#eff6ff" />
        <circle cx="7.5" cy="10" r="4" fill={accent} opacity="0.88" />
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
        <rect x="30" y="4" width="8" height="10" rx="1.5" fill="#eff6ff" stroke={accent} strokeWidth="0.9" />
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
      <rect x="30" y="5" width="8" height="10" rx="2" fill="#eff6ff" stroke="#cbd5e1" />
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
        ? layoutOptions.include_photo ||
        (spec.id === "sidebar_modern" && hasPhoto)
        : false,
      photo_shape: spec.default_photo_shape,
    });
  };

  const photoRadius =
    layoutOptions.photo_shape === "circle"
      ? "50%"
      : layoutOptions.photo_shape === "rounded"
        ? 9
        : 3;

  return (
    <section className="lt-shell" aria-label="Overleaf CV Layout and Photo Studio">
      <style>{LAYOUT_TOOLBAR_CSS}</style>

      <div className="lt-header">
        <div className="row" style={{ gap: 8 }}>
          <LayoutTemplate size={16} color="#93c5fd" />
          <strong style={{ fontSize: "0.92rem", color: "#ffffff" }}>
            Layout &amp; Portrait Studio
          </strong>
          {activeTemplate && (
            <span className="mono-tag">{activeTemplate.short_name}</span>
          )}
        </div>
        <span style={{ fontSize: "0.78rem", color: "var(--sidebar-muted)" }}>
          Hot-swap Overleaf layouts without touching your tailored text
        </span>
      </div>

      <div className="lt-body">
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
                  <div
                    className="row-between"
                    style={{ gap: 4, marginBottom: 3 }}
                  >
                    <strong style={{ fontSize: "0.84rem" }}>
                      {spec.short_name}
                    </strong>
                    {selected && (
                      <CheckCircle2 size={14} color="var(--royal)" />
                    )}
                  </div>
                  <div
                    className="muted"
                    style={{
                      fontSize: "0.73rem",
                      lineHeight: 1.35,
                      marginBottom: 6,
                    }}
                  >
                    {spec.recommended_for}
                  </div>
                  <div className="row" style={{ gap: 4 }}>
                    <span
                      className={`badge ${spec.ats_optimized ? "matched" : "partial"
                        }`}
                    >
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

        <div className="lt-controls-bar">
          {/* Accent Swatches */}
          <div className="row" style={{ gap: 8 }}>
            <Palette size={14} color="var(--royal)" aria-hidden="true" />
            <span style={{ fontSize: "0.8rem", fontWeight: 700 }}>Accent</span>
            {ACCENT_SWATCHES.map((sw) => {
              const active =
                layoutOptions.accent_color.toUpperCase() ===
                sw.hex.toUpperCase();
              return (
                <button
                  key={sw.hex}
                  type="button"
                  title={sw.name}
                  aria-label={`Accent color ${sw.name}`}
                  aria-pressed={active}
                  disabled={busy}
                  className={`lt-swatch ${active ? "active" : ""}`}
                  style={{ backgroundColor: sw.hex }}
                  onClick={() =>
                    onChangeLayout({ ...layoutOptions, accent_color: sw.hex })
                  }
                >
                  {active && <Check size={12} color="#fff" />}
                </button>
              );
            })}
          </div>

          {/* Portrait Controls */}
          {activeTemplate?.supports_photo ? (
            <div className="row" style={{ gap: 9, flexWrap: "wrap" }}>
              {hasPhoto ? (
                <img
                  src={`/api/profile/photo?v=${photoVersion}`}
                  alt="CV portrait preview"
                  className="lt-photo-thumb"
                  style={{ borderRadius: photoRadius }}
                />
              ) : (
                <div className="lt-photo-empty" aria-hidden="true">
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
                {hasPhoto ? "Reframe Photo" : "Add Photo"}
              </button>

              {hasPhoto && (
                <>
                  <label
                    className="row"
                    style={{ fontSize: "0.81rem", fontWeight: 600, cursor: "pointer" }}
                  >
                    <input
                      type="checkbox"
                      checked={layoutOptions.include_photo}
                      disabled={busy}
                      style={{ accentColor: "var(--royal)" }}
                      onChange={(e) =>
                        onChangeLayout({
                          ...layoutOptions,
                          include_photo: e.target.checked,
                        })
                      }
                    />
                    Show
                  </label>

                  {layoutOptions.include_photo && (
                    <div className="lt-shape-group" role="group" aria-label="Photo shape">
                      {PHOTO_SHAPES.map((sh) => {
                        const active = layoutOptions.photo_shape === sh.id;
                        return (
                          <button
                            key={sh.id}
                            type="button"
                            aria-pressed={active}
                            disabled={busy}
                            className={`lt-shape-btn ${active ? "active" : ""}`}
                            onClick={() =>
                              onChangeLayout({
                                ...layoutOptions,
                                photo_shape: sh.id,
                              })
                            }
                          >
                            {sh.label}
                          </button>
                        );
                      })}
                    </div>
                  )}

                  <button
                    type="button"
                    className="btn danger"
                    title="Remove saved portrait"
                    aria-label="Remove saved portrait"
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
              <strong>{activeTemplate?.short_name}</strong> omits portraits for
              clean ATS parsing—your saved headshot stays intact for other
              templates.
            </span>
          )}
        </div>
      </div>
    </section>
  );
};