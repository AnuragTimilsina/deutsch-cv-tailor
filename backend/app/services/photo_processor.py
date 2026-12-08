from __future__ import annotations

import hashlib
import io
from collections import OrderedDict
from threading import Lock
from typing import Literal

from PIL import Image, ImageDraw, ImageOps, UnidentifiedImageError

MAX_PHOTO_BYTES = 10 * 1024 * 1024  # 10 MB
# Guard against decompression bombs (e.g., crafted 20000x20000 PNG)
Image.MAX_IMAGE_PIXELS = 40_000_000

AspectMode = Literal["portrait", "square"]
PhotoShape = Literal["rectangle", "rounded", "circle"]

_FRAMED_CACHE_MAX = 32
_framed_photo_cache: OrderedDict[str, bytes] = OrderedDict()
_framed_cache_lock = Lock()


def _parse_hex_rgb(hex_color: str, fallback: tuple[int, int, int]) -> tuple[int, int, int]:
    cleaned = (hex_color or "").strip().lstrip("#")
    if len(cleaned) == 6:
        try:
            return (
                int(cleaned[0:2], 16),
                int(cleaned[2:4], 16),
                int(cleaned[4:6], 16),
            )
        except ValueError:
            pass
    return fallback


def render_framed_photo(
    raw_bytes: bytes,
    *,
    shape: PhotoShape = "rounded",
    accent_hex: str = "#183A63",
    bg_hex: str = "#FFFFFF",
) -> bytes:
    """Pre-mask a CV portrait photo into rectangle, rounded, or circle shape using Pillow.

    This eliminates the need for \\usepackage{tikz} in LaTeX templates, cutting Tectonic
    compile time from 5-30s down to <1s while rendering crisp anti-aliased borders that
    work identically across Tectonic, XeLaTeX, pdfLaTeX, and Overleaf.
    """
    cache_key = hashlib.sha256(
        raw_bytes + f"|{shape}|{accent_hex.upper()}|{bg_hex.upper()}".encode("utf-8")
    ).hexdigest()
    with _framed_cache_lock:
        cached = _framed_photo_cache.get(cache_key)
        if cached is not None:
            _framed_photo_cache.move_to_end(cache_key)
            return cached

    accent_rgb = _parse_hex_rgb(accent_hex, (24, 58, 99))
    bg_rgb = _parse_hex_rgb(bg_hex, (255, 255, 255))

    img = Image.open(io.BytesIO(raw_bytes)).convert("RGBA")

    if shape == "circle":
        side = min(img.width, img.height)
        img = ImageOps.fit(
            img,
            (side, side),
            method=Image.Resampling.LANCZOS,
            centering=(0.5, 0.35),
        )
        w, h = img.size
        # 2x supersampled mask for silky smooth anti-aliased edges
        ss = 2
        mask_hi = Image.new("L", (w * ss, h * ss), 0)
        draw_m = ImageDraw.Draw(mask_hi)
        inset = 4 * ss
        draw_m.ellipse((inset, inset, w * ss - 1 - inset, h * ss - 1 - inset), fill=255)
        mask = mask_hi.resize((w, h), Image.Resampling.LANCZOS)

        canvas = Image.new("RGBA", (w, h), (*bg_rgb, 255))
        canvas.paste(img, (0, 0), mask)

        # Anti-aliased accent border ring
        ring_hi = Image.new("RGBA", (w * ss, h * ss), (0, 0, 0, 0))
        draw_r = ImageDraw.Draw(ring_hi)
        draw_r.ellipse(
            (inset, inset, w * ss - 1 - inset, h * ss - 1 - inset),
            outline=(*accent_rgb, 255),
            width=max(4, int(w * 0.012)) * ss,
        )
        ring = ring_hi.resize((w, h), Image.Resampling.LANCZOS)
        canvas = Image.alpha_composite(canvas, ring)
        final_rgb = canvas.convert("RGB")

    elif shape == "rounded":
        w, h = img.size
        ss = 2
        radius = int(min(w, h) * 0.09)
        inset = 3 * ss
        mask_hi = Image.new("L", (w * ss, h * ss), 0)
        draw_m = ImageDraw.Draw(mask_hi)
        draw_m.rounded_rectangle(
            (inset, inset, w * ss - 1 - inset, h * ss - 1 - inset),
            radius=radius * ss,
            fill=255,
        )
        mask = mask_hi.resize((w, h), Image.Resampling.LANCZOS)

        canvas = Image.new("RGBA", (w, h), (*bg_rgb, 255))
        canvas.paste(img, (0, 0), mask)

        border_hi = Image.new("RGBA", (w * ss, h * ss), (0, 0, 0, 0))
        draw_b = ImageDraw.Draw(border_hi)
        draw_b.rounded_rectangle(
            (inset, inset, w * ss - 1 - inset, h * ss - 1 - inset),
            radius=radius * ss,
            outline=(*accent_rgb, 255),
            width=max(3, int(min(w, h) * 0.009)) * ss,
        )
        border = border_hi.resize((w, h), Image.Resampling.LANCZOS)
        canvas = Image.alpha_composite(canvas, border)
        final_rgb = canvas.convert("RGB")

    else:
        # Clean rectangle with crisp hairline accent border
        final_rgb = img.convert("RGB")
        w, h = final_rgb.size
        draw = ImageDraw.Draw(final_rgb)
        stroke = max(3, int(min(w, h) * 0.008))
        draw.rectangle((0, 0, w - 1, h - 1), outline=accent_rgb, width=stroke)

    out = io.BytesIO()
    final_rgb.save(
        out,
        format="JPEG",
        quality=90,
        optimize=True,
        progressive=False,
    )
    result = out.getvalue()

    with _framed_cache_lock:
        _framed_photo_cache[cache_key] = result
        while len(_framed_photo_cache) > _FRAMED_CACHE_MAX:
            _framed_photo_cache.popitem(last=False)

    return result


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
