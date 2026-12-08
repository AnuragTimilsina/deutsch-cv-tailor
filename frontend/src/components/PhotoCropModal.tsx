import React, { useEffect, useRef, useState } from "react";
import { Check, Loader2, Move, UploadCloud, X, ZoomIn } from "lucide-react";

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
  const [localError, setLocalError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const dragStartRef = useRef<{ x: number; y: number; ox: number; oy: number } | null>(
    null
  );
  const imgElRef = useRef<HTMLImageElement | null>(null);

  useEffect(() => {
    setAspect(defaultAspect);
  }, [defaultAspect, open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  useEffect(() => {
    return () => {
      if (imageUrl) URL.revokeObjectURL(imageUrl);
    };
  }, [imageUrl]);

  if (!open) return null;

  const frameW = 240;
  const frameH = aspect === "square" ? 240 : 320;

  const computeBaseScale = () => {
    if (!imgSize) return 1;
    return Math.max(frameW / imgSize.w, frameH / imgSize.h);
  };

  const clampOffset = (nx: number, ny: number, z: number) => {
    if (!imgSize) return { x: 0, y: 0 };
    const scale = computeBaseScale() * z;
    const dispW = imgSize.w * scale;
    const dispH = imgSize.h * scale;
    const maxX = Math.max(0, (dispW - frameW) / 2);
    const maxY = Math.max(0, (dispH - frameH) / 2);
    return {
      x: Math.max(-maxX, Math.min(maxX, nx)),
      y: Math.max(-maxY, Math.min(maxY, ny)),
    };
  };

  const handleFileChange = (file: File) => {
    setLocalError(null);
    if (file.size > MAX_FILE_BYTES) {
      setLocalError("Image exceeds 10 MB limit. Please pick a smaller photo.");
      return;
    }
    if (
      file.type &&
      !file.type.startsWith("image/") &&
      !/\.(jpe?g|png|webp|gif|bmp|tiff?)$/i.test(file.name)
    ) {
      setLocalError("Please choose a valid JPG, PNG, or WebP photo.");
      return;
    }
    if (file.type === "image/svg+xml" || /\.svg$/i.test(file.name)) {
      setLocalError("SVG vector files are not supported. Please upload a raster photo (JPG/PNG/WebP).");
      return;
    }

    const url = URL.createObjectURL(file);
    const probe = new Image();
    probe.onload = () => {
      if (probe.naturalWidth < 60 || probe.naturalHeight < 60) {
        URL.revokeObjectURL(url);
        setLocalError("Photo resolution is too small (minimum 60×60 px).");
        return;
      }
      // Previous imageUrl is revoked cleanly by the useEffect([imageUrl]) cleanup
      imgElRef.current = probe;
      setImageUrl(url);
      setFilename(file.name || "profile_photo.jpg");
      setImgSize({ w: probe.naturalWidth, h: probe.naturalHeight });
      setZoom(1);
      setOffset({ x: 0, y: 0 });
    };
    probe.onerror = () => {
      URL.revokeObjectURL(url);
      setLocalError("Could not decode this image file. Try a standard JPG or PNG photo.");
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
      if (!ctx) throw new Error("Canvas context unavailable");

      // Flatten any transparency onto crisp white
      ctx.fillStyle = "#FFFFFF";
      ctx.fillRect(0, 0, outW, outH);

      const scale = computeBaseScale() * zoom;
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
          (b) => (b ? resolve(b) : reject(new Error("Could not encode cropped image."))),
          "image/jpeg",
          0.94
        )
      );
      await onSaveCropped(blob, filename.replace(/\.[^.]+$/, "") + ".jpg", aspect);
      onClose();
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : "Failed to save photo.");
    } finally {
      setSaving(false);
    }
  };

  const baseScale = computeBaseScale();
  const dispW = imgSize ? imgSize.w * baseScale * zoom : 0;
  const dispH = imgSize ? imgSize.h * baseScale * zoom : 0;

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="photo-crop-modal-title"
      onClick={onClose}
    >
      <div
        className="modal-card"
        style={{ maxWidth: 520 }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="row-between" style={{ marginBottom: 12 }}>
          <h3 id="photo-crop-modal-title" style={{ margin: 0 }}>
            Upload &amp; Frame CV Photo
          </h3>
          <button
            type="button"
            className="btn"
            aria-label="Close photo dialog"
            onClick={onClose}
          >
            <X size={15} />
          </button>
        </div>

        <p className="muted" style={{ marginTop: 0, marginBottom: 12 }}>
          Saved locally in <code>data/profile_photo.jpg</code> (never committed
          to Git). Transparency is flattened to white and EXIF/GPS metadata is
          stripped automatically.
        </p>

        {localError && <div className="alert error">{localError}</div>}

        {/* Aspect Ratio Selector */}
        <div className="row" style={{ marginBottom: 14 }}>
          <button
            type="button"
            className={`btn ${aspect === "portrait" ? "primary" : ""}`}
            style={{ padding: "6px 11px", fontSize: "0.8rem" }}
            onClick={() => {
              setAspect("portrait");
              setOffset({ x: 0, y: 0 });
            }}
          >
            3:4 Portrait (Bewerbungsfoto)
          </button>
          <button
            type="button"
            className={`btn ${aspect === "square" ? "primary" : ""}`}
            style={{ padding: "6px 11px", fontSize: "0.8rem" }}
            onClick={() => {
              setAspect("square");
              setOffset({ x: 0, y: 0 });
            }}
          >
            1:1 Square (Circle / Sidebar)
          </button>
        </div>

        {!imageUrl ? (
          <div className="dropzone" style={{ marginBottom: 14, padding: 24 }}>
            <div className="dropzone-icon" style={{ width: 42, height: 42 }}>
              <UploadCloud size={20} />
            </div>
            <div style={{ fontWeight: 600, marginBottom: 4 }}>
              Choose a portrait photo (JPG, PNG, WebP)
            </div>
            <div className="muted" style={{ marginBottom: 12 }}>
              Up to 10 MB · Auto-rotates phone portraits
            </div>
            <label className="btn primary" style={{ cursor: "pointer" }}>
              Select Photo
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
          <div
            style={{
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              gap: 12,
              marginBottom: 14,
            }}
          >
            <div
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
              onPointerCancel={handlePointerUp}
              style={{
                width: frameW,
                height: frameH,
                position: "relative",
                overflow: "hidden",
                borderRadius: aspect === "square" ? "50%" : 12,
                border: "2px solid var(--primary)",
                background: "#ffffff",
                cursor: dragging ? "grabbing" : "grab",
                touchAction: "none",
                userSelect: "none",
                boxShadow: "var(--shadow)",
              }}
            >
              <img
                src={imageUrl}
                alt="Crop preview"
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
            </div>

            <div className="row" style={{ width: "100%", maxWidth: 320 }}>
              <ZoomIn size={15} color="var(--muted)" />
              <input
                type="range"
                min={1}
                max={3}
                step={0.05}
                value={zoom}
                onChange={(e) => {
                  const nextZ = parseFloat(e.target.value);
                  setZoom(nextZ);
                  setOffset((prev) => clampOffset(prev.x, prev.y, nextZ));
                }}
                style={{ flex: 1 }}
              />
              <span className="mono-tag">{zoom.toFixed(1)}×</span>
            </div>

            <div className="row" style={{ gap: 8 }}>
              <span className="muted row" style={{ fontSize: "0.78rem" }}>
                <Move size={13} /> Drag photo to center your face
              </span>
              <label
                className="btn"
                style={{ padding: "5px 10px", fontSize: "0.78rem", cursor: "pointer" }}
              >
                Pick Different Photo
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

        <div className="row-between">
          <button className="btn" onClick={onClose}>
            Cancel
          </button>
          <button
            className="btn primary"
            disabled={!imageUrl || saving || busy}
            onClick={() => void handleConfirm()}
          >
            {saving || busy ? (
              <>
                <Loader2 size={15} className="spin" /> Saving Photo...
              </>
            ) : (
              <>
                <Check size={15} /> Save &amp; Apply Photo
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
};
