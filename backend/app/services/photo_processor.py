from __future__ import annotations

import io
from typing import Literal

from PIL import Image, ImageOps, UnidentifiedImageError

MAX_PHOTO_BYTES = 10 * 1024 * 1024  # 10 MB
# Guard against decompression bombs (e.g., crafted 20000x20000 PNG)
Image.MAX_IMAGE_PIXELS = 40_000_000

AspectMode = Literal["portrait", "square"]


def sanitize_and_normalize_photo(
    raw_bytes: bytes,
    aspect: AspectMode = "portrait",
) -> bytes:
    """Validate, sanitize, orient, flatten, crop, and encode a CV profile photo.

    Edge cases handled:
    - Rejects empty, oversized (>10 MB), SVG/HTML/fake, corrupted, or bomb images.
    - Applies EXIF orientation auto-rotation so phone portrait photos never render sideways.
    - Extracts frame 0 for animated GIF/WebP inputs.
    - Composites RGBA/LA/palette transparency onto crisp white (#FFFFFF) to avoid black PDF boxes.
    - Converts CMYK, grayscale, or 16-bit modes to standard 8-bit sRGB RGB.
    - Center-crops to exact target ratio (3:4 portrait -> 600x800, 1:1 square -> 600x600)
      so LaTeX never stretches or squishes the face.
    - Strips all private EXIF/GPS metadata and writes baseline (non-progressive) JPEG
      for universal Tectonic / XeLaTeX / pdfLaTeX / Overleaf compatibility.
    """
    if not raw_bytes:
        raise ValueError("Uploaded photo is empty.")
    if len(raw_bytes) > MAX_PHOTO_BYTES:
        raise ValueError("Photo exceeds the 10 MB limit. Please upload a smaller image.")

    head = raw_bytes[:256].lstrip().lower()
    if head.startswith((b"<svg", b"<?xml", b"<!doctype html", b"<html")):
        raise ValueError("SVG/HTML files are not supported for CV photos. Please upload a JPG, PNG, or WebP image.")

    try:
        img = Image.open(io.BytesIO(raw_bytes))
        img.load()
    except Image.DecompressionBombError as exc:
        raise ValueError("Image resolution is dangerously large. Please upload a normal portrait photo.") from exc
    except (UnidentifiedImageError, OSError, SyntaxError) as exc:
        raise ValueError(
            "Unsupported or corrupted image file. Please upload a valid JPG, PNG, or WebP photo."
        ) from exc

    # Use first frame for animated GIF/WebP
    if getattr(img, "is_animated", False):
        img.seek(0)
        img = img.copy()

    # Auto-rotate according to EXIF orientation tag (iPhone / Android portraits)
    img = ImageOps.exif_transpose(img)

    if img.width < 60 or img.height < 60:
        raise ValueError("Photo resolution is too small (minimum 60x60 pixels).")

    # Flatten transparency onto white background so PDF renderers never draw black cutouts
    if img.mode in ("RGBA", "LA") or (
        img.mode == "P" and "transparency" in img.info
    ):
        rgba = img.convert("RGBA")
        white_bg = Image.new("RGBA", rgba.size, (255, 255, 255, 255))
        img = Image.alpha_composite(white_bg, rgba).convert("RGB")
    elif img.mode != "RGB":
        img = img.convert("RGB")

    # Target exact ratio and crisp 300-DPI-equivalent size
    target_size = (600, 600) if aspect == "square" else (600, 800)
    # Center-crop slightly higher (0.5, 0.35) so faces near the top of portraits aren't clipped
    normalized = ImageOps.fit(
        img,
        target_size,
        method=Image.Resampling.LANCZOS,
        centering=(0.5, 0.35),
    )

    out = io.BytesIO()
    normalized.save(
        out,
        format="JPEG",
        quality=92,
        optimize=True,
        progressive=False,  # Baseline JPEG is universally safe in LaTeX engines
    )
    return out.getvalue()
