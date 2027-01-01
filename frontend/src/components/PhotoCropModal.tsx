import React, { useEffect, useRef, useState } from "react";
import {
  Check,
  Loader2,
  Move,
  RotateCcw,
  UploadCloud,
  X,
  ZoomIn,
  ZoomOut,
} from "lucide-react";

interface Props {
  open: boolean;
  defaultAspect?: "portrait" | "square";
  busy?: boolean;
  onClose: () => void;
  onSaveCropped: (
    blob: Blob,
    filename: string,
    aspect: "portrait" | "square"
  ) => Promise<void>;
}

const MAX_FILE_BYTES = 10 * 1024 * 1024;

const PHOTO_MODAL_CSS = `
  .pcm-card {
    max-width: 540px;
    padding: 0 !important;
    overflow: hidden;
    border: 1px solid var(--border-strong);
  }

  .pcm-header {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 12px;
    padding: 15px 20px;
    background-color: var(--sidebar-bg);
    color: var(--sidebar-text);
    border-bottom: 1px solid var(--sidebar-border);
  }

  .pcm-header .btn {
    background-color: var(--sidebar-surface);
    border-color: var(--sidebar-border);
    color: var(--sidebar-text);
    padding: 6px 9px;
  }

  .pcm-body {
    padding: 18px 20px;
    display: flex;
    flex-direction: column;
    gap: 14px;
  }

  .pcm-privacy-note {
    margin: 0;
    padding: 9px 12px;
    border-radius: var(--radius-sm);
    background-color: var(--surface-tint);
    border: 1px solid #bfdbfe;
    color: var(--royal-deep);
    font-size: 0.8rem;
  }

  .pcm-aspect-toggle {
    display: inline-flex;
    padding: 3px;
    border-radius: 9px;
    background-color: var(--surface-alt);
    border: 1px solid var(--border);
    gap: 4px;
    width: fit-content;
  }

  .pcm-aspect-btn {
    padding: 6px 12px;
    border: none;
    border-radius: 7px;
    background: transparent;
    color: var(--muted);
    font-size: 0.8rem;
    font-weight: 600;
    cursor: pointer;
    transition: background-color var(--t-fast) ease, color var(--t-fast) ease;
  }

  .pcm-aspect-btn.active {
    background-color: var(--royal);
    color: #ffffff;
  }

  .pcm-stage {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 12px;
    padding: 16px;
    border-radius: var(--radius-sm);
    background-color: var(--surface-alt);
    border: 1px solid var(--border);
  }

  .pcm-frame {
    position: relative;
    overflow: hidden;
    background-color: #ffffff;
    border: 2px solid var(--royal);
    box-shadow: var(--shadow-lg);
    touch-action: none;
    user-select: none;
    transition: border-radius var(--t-med) var(--ease-out);
  }

  .pcm-grid {
    position: absolute;
    inset: 0;
    pointer-events: none;
    opacity: 0;
    transition: opacity var(--t-fast) ease;
    background-image:
      linear-gradient(to right, rgba(255, 255, 255, 0.55) 1px, transparent 1px),
      linear-gradient(to bottom, rgba(255, 255, 255, 0.55) 1px, transparent 1px);
    background-size: 33.333% 33.333%;
    box-shadow: inset 0 0 0 1px rgba(255, 255, 255, 0.35);
  }

  .pcm-frame.dragging .pcm-grid {
    opacity: 1;
  }

  .pcm-controls {
    display: flex;
    align-items: center;
    gap: 8px;
    width: 100%;
    max-width: 340px;
  }

  .pcm-footer {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 10px;
    padding: 13px 20px;
    background-color: var(--surface-alt);
    border-top: 1px solid var(--border);
  }
`;

export const PhotoCropModal: React.FC<Props> = ({
  open,
  defaultAspect = "portrait",
  busy = false,
  onClose,
  onSaveCropped,
}) => {
  const [aspect, setAspect] = useState<"portrait" | "square">(defaultAspect);
  const [imageUrl, setImageUrl] = useState<string | null>(null);
  const [filename, setFilename] = useState("profile_photo.jpg");
  const [imgSize, setImgSize] = useState<{ w: number; h: number } | null>(null);
  const [zoom, setZoom] = useState(1);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [dragging, setDragging] = useState(false);
  const [dropActive, setDropActive] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const dragStartRef = useRef<{
    x: number;
    y: number;
    ox: number;
    oy: number;
  } | null>(null);
  const imgElRef = useRef<HTMLImageElement | null>(null);

  useEffect(() => {
    if (open) setAspect(defaultAspect);
  }, [defaultAspect, open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !saving && !busy) onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose, saving, busy]);

  useEffect(() => {
    return () => {
      if (imageUrl) URL.revokeObjectURL(imageUrl);
    };
  }, [imageUrl]);

  if (!open) return null;

  const frameW = 240;
  const frameH = aspect === "square" ? 240 : 320;

  const computeBaseScale = (targetAspect = aspect) => {
    if (!imgSize) return 1;
    const h = targetAspect === "square" ? 240 : 320;
    return Math.max(frameW / imgSize.w, h / imgSize.h);
  };

  const clampOffset = (
    nx: number,
    ny: number,
    z: number,
    targetAspect = aspect
  ) => {
    if (!imgSize) return { x: 0, y: 0 };
    const h = targetAspect === "square" ? 240 : 320;
    const scale = computeBaseScale(targetAspect) * z;
    const maxX = Math.max(0, (imgSize.w * scale - frameW) / 2);
    const maxY = Math.max(0, (imgSize.h * scale - h) / 2);
    return {
      x: Math.max(-maxX, Math.min(maxX, nx)),
      y: Math.max(-maxY, Math.min(maxY, ny)),
    };
  };

  const switchAspect = (nextAspect: "portrait" | "square") => {
    setAspect(nextAspect);
    setOffset((prev) => clampOffset(prev.x, prev.y, zoom, nextAspect));
  };

  const handleFileChange = (file: File) => {
    setLocalError(null);
    if (file.size > MAX_FILE_BYTES) {
      setLocalError("Image exceeds 10 MB. Pick a smaller portrait file.");
      return;
    }
    if (file.type === "image/svg+xml" || /\.svg$/i.test(file.name)) {
      setLocalError("SVG files aren't supported. Use JPG, PNG, or WebP.");
      return;
    }
    if (
      file.type &&
      !file.type.startsWith("image/") &&
      !/\.(jpe?g|png|webp|gif|bmp|tiff?)$/i.test(file.name)
    ) {
      setLocalError("Unsupported format. Choose a JPG, PNG, or WebP photo.");
      return;
    }

    const url = URL.createObjectURL(file);
    const probe = new Image();
    probe.onload = () => {
      if (probe.naturalWidth < 60 || probe.naturalHeight < 60) {
        URL.revokeObjectURL(url);
        setLocalError("Image is too small (minimum 60×60 px).");
        return;
      }
      imgElRef.current = probe;
      setImageUrl(url);
      setFilename(file.name || "profile_photo.jpg");
      setImgSize({ w: probe.naturalWidth, h: probe.naturalHeight });
      setZoom(1);
      setOffset({ x: 0, y: 0 });
    };
    probe.onerror = () => {
      URL.revokeObjectURL(url);
      setLocalError("Could not decode that image. Try a standard JPG or PNG.");
    };
    probe.src = url;
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!imgSize) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    setDragging(true);
    dragStartRef.current = {
      x: e.clientX,
      y: e.clientY,
      ox: offset.x,
      oy: offset.y,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragging || !dragStartRef.current) return;
    const dx = e.clientX - dragStartRef.current.x;
    const dy = e.clientY - dragStartRef.current.y;
    setOffset(
      clampOffset(dragStartRef.current.ox + dx, dragStartRef.current.oy + dy, zoom)
    );
  };

  const handlePointerUp = () => {
    setDragging(false);
    dragStartRef.current = null;
  };

  const handleWheelZoom = (e: React.WheelEvent<HTMLDivElement>) => {
    if (!imgSize) return;
    e.preventDefault();
    const delta = e.deltaY < 0 ? 0.15 : -0.15;
    const nextZ = Math.min(3, Math.max(1, Number((zoom + delta).toFixed(2))));
    setZoom(nextZ);
    setOffset((prev) => clampOffset(prev.x, prev.y, nextZ));
  };

  const handleConfirm = async () => {
    if (!imgElRef.current || !imgSize) return;
    setSaving(true);
    setLocalError(null);
    try {
      const outW = 600;
      const outH = aspect === "square" ? 600 : 800;
      const canvas = document.createElement("canvas");
      canvas.width = outW;
      canvas.height = outH;
      const ctx = canvas.getContext("2d");
      if (!ctx) throw new Error("Canvas context unavailable.");

      ctx.fillStyle = "#FFFFFF";
      ctx.fillRect(0, 0, outW, outH);

      const scale = computeBaseScale(aspect) * zoom;
      const ratioX = outW / frameW;
      const ratioY = outH / frameH;
      const drawW = imgSize.w * scale * ratioX;
      const drawH = imgSize.h * scale * ratioY;
      const drawX = (outW - drawW) / 2 + offset.x * ratioX;
      const drawY = (outH - drawH) / 2 + offset.y * ratioY;

      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = "high";
      ctx.drawImage(imgElRef.current, drawX, drawY, drawW, drawH);

      const blob: Blob = await new Promise((resolve, reject) =>
        canvas.toBlob(
          (b) =>
            b ? resolve(b) : reject(new Error("Could not encode cropped JPEG.")),
          "image/jpeg",
          0.94
        )
      );
      await onSaveCropped(
        blob,
        filename.replace(/\.[^.]+$/, "") + ".jpg",
        aspect
      );
      onClose();
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : "Failed to save photo.");
    } finally {
      setSaving(false);
    }
  };

  const baseScale = computeBaseScale(aspect);
  const dispW = imgSize ? imgSize.w * baseScale * zoom : 0;
  const dispH = imgSize ? imgSize.h * baseScale * zoom : 0;

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="photo-crop-modal-title"
      onClick={() => !saving && !busy && onClose()}
    >
      <style>{PHOTO_MODAL_CSS}</style>

      <div
        className="modal-card pcm-card"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="pcm-header">
          <div>
            <h3
              id="photo-crop-modal-title"
              style={{ margin: 0, color: "#ffffff", fontSize: "1rem" }}
            >
              Portrait Framing Studio
            </h3>
            <div style={{ fontSize: "0.75rem", color: "var(--sidebar-muted)" }}>
              Crop, align, and export a clean CV headshot
            </div>
          </div>
          <button
            type="button"
            className="btn"
            aria-label="Close portrait dialog"
            disabled={saving || busy}
            onClick={onClose}
          >
            <X size={15} />
          </button>
        </div>

        <div className="pcm-body">
          <p className="pcm-privacy-note">
            Stored locally at <code>data/profile_photo.jpg</code> (git-ignored).
            Canvas export flattens alpha to white and strips EXIF/GPS tags.
          </p>

          {localError && (
            <div className="alert error" role="alert">
              {localError}
            </div>
          )}

          <div className="pcm-aspect-toggle" role="tablist" aria-label="Aspect ratio">
            <button
              type="button"
              role="tab"
              aria-selected={aspect === "portrait"}
              className={`pcm-aspect-btn ${aspect === "portrait" ? "active" : ""}`}
              onClick={() => switchAspect("portrait")}
            >
              3:4 Bewerbungsfoto
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={aspect === "square"}
              className={`pcm-aspect-btn ${aspect === "square" ? "active" : ""}`}
              onClick={() => switchAspect("square")}
            >
              1:1 Sidebar / Circle
            </button>
          </div>

          {!imageUrl ? (
            <div
              className={`dropzone ${dropActive ? "dragging" : ""}`}
              style={{ padding: 24 }}
              onDragOver={(e) => {
                e.preventDefault();
                setDropActive(true);
              }}
              onDragLeave={() => setDropActive(false)}
              onDrop={(e) => {
                e.preventDefault();
                setDropActive(false);
                const f = e.dataTransfer.files?.[0];
                if (f) handleFileChange(f);
              }}
            >
              <div className="dropzone-icon" style={{ width: 42, height: 42 }}>
                <UploadCloud size={20} />
              </div>
              <div style={{ fontWeight: 700, marginBottom: 4 }}>
                Drop a headshot here, or choose a file
              </div>
              <div className="muted" style={{ marginBottom: 12 }}>
                JPG, PNG, or WebP · Up to 10 MB · Min 60×60 px
              </div>
              <label className="btn primary" style={{ cursor: "pointer" }}>
                Browse Photo
                <input
                  type="file"
                  className="sr-only"
                  accept="image/jpeg,image/png,image/webp,image/gif"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) handleFileChange(f);
                    e.target.value = "";
                  }}
                />
              </label>
            </div>
          ) : (
            <div className="pcm-stage">
              <div
                className={`pcm-frame ${dragging ? "dragging" : ""}`}
                onPointerDown={handlePointerDown}
                onPointerMove={handlePointerMove}
                onPointerUp={handlePointerUp}
                onPointerCancel={handlePointerUp}
                onWheel={handleWheelZoom}
                style={{
                  width: frameW,
                  height: frameH,
                  borderRadius: aspect === "square" ? "50%" : 12,
                  cursor: dragging ? "grabbing" : "grab",
                }}
              >
                <img
                  src={imageUrl}
                  alt="Portrait crop preview"
                  draggable={false}
                  style={{
                    position: "absolute",
                    width: dispW,
                    height: dispH,
                    left: (frameW - dispW) / 2 + offset.x,
                    top: (frameH - dispH) / 2 + offset.y,
                    pointerEvents: "none",
                  }}
                />
                <div className="pcm-grid" aria-hidden="true" />
              </div>

              <div className="pcm-controls">
                <button
                  type="button"
                  className="btn"
                  style={{ padding: "5px 7px" }}
                  aria-label="Zoom out"
                  onClick={() => {
                    const nextZ = Math.max(1, Number((zoom - 0.15).toFixed(2)));
                    setZoom(nextZ);
                    setOffset((prev) => clampOffset(prev.x, prev.y, nextZ));
                  }}
                >
                  <ZoomOut size={14} />
                </button>
                <input
                  type="range"
                  min={1}
                  max={3}
                  step={0.05}
                  value={zoom}
                  aria-label="Zoom level"
                  onChange={(e) => {
                    const nextZ = parseFloat(e.target.value);
                    setZoom(nextZ);
                    setOffset((prev) => clampOffset(prev.x, prev.y, nextZ));
                  }}
                  style={{ flex: 1 }}
                />
                <button
                  type="button"
                  className="btn"
                  style={{ padding: "5px 7px" }}
                  aria-label="Zoom in"
                  onClick={() => {
                    const nextZ = Math.min(3, Number((zoom + 0.15).toFixed(2)));
                    setZoom(nextZ);
                    setOffset((prev) => clampOffset(prev.x, prev.y, nextZ));
                  }}
                >
                  <ZoomIn size={14} />
                </button>
                <span className="mono-tag">{zoom.toFixed(1)}×</span>
              </div>

              <div className="row" style={{ gap: 8, flexWrap: "wrap", justifyContent: "center" }}>
                <span className="muted row" style={{ fontSize: "0.77rem" }}>
                  <Move size={13} /> Drag or scroll to frame
                </span>
                <button
                  type="button"
                  className="btn"
                  style={{ padding: "5px 9px", fontSize: "0.76rem" }}
                  onClick={() => {
                    setZoom(1);
                    setOffset({ x: 0, y: 0 });
                  }}
                >
                  <RotateCcw size={12} />
                  Reset
                </button>
                <label
                  className="btn"
                  style={{ padding: "5px 10px", fontSize: "0.76rem", cursor: "pointer" }}
                >
                  Swap Photo
                  <input
                    type="file"
                    className="sr-only"
                    accept="image/jpeg,image/png,image/webp,image/gif"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) handleFileChange(f);
                      e.target.value = "";
                    }}
                  />
                </label>
              </div>
            </div>
          )}
        </div>

        <div className="pcm-footer">
          <button
            type="button"
            className="btn"
            disabled={saving || busy}
            onClick={onClose}
          >
            Cancel
          </button>
          <button
            type="button"
            className="btn primary"
            disabled={!imageUrl || saving || busy}
            onClick={() => void handleConfirm()}
          >
            {saving || busy ? (
              <>
                <Loader2 size={15} className="spin" /> Saving Portrait...
              </>
            ) : (
              <>
                <Check size={15} /> Save &amp; Apply
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
};