from __future__ import annotations

import hashlib
import io
from collections import OrderedDict
from threading import Lock
from typing import Literal

from PIL import Image, ImageCms, ImageDraw, ImageOps, UnidentifiedImageError

MAX_PHOTO_BYTES = 10 * 1024 * 1024  # 10 MB
# Explicit per-image decompression-bomb guard checked BEFORE img.load() (no process-global mutation)
MAX_PHOTO_PIXELS = 25_000_000  # 25 MP

AspectMode = Literal["portrait", "square"]
PhotoShape = Literal["rectangle", "rounded", "circle"]

_FRAMED_CACHE_MAX = 32
_framed_photo_cache: OrderedDict[str, bytes] = OrderedDict()
_framed_cache_lock = Lock()
_SRGB_PROFILE = ImageCms.createProfile("sRGB")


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


def _to_srgb_rgb(img: Image.Image) -> Image.Image:
    """Safely convert 16-bit, palette, RGBA/LA, CMYK, or ICC-profiled images into 8-bit sRGB RGB."""
    # Properly downscale 16-bit grayscale images instead of clipping >255 to pure white
    if img.mode.startswith("I;16") or img.mode == "I":
        img = img.point(lambda p: p * (255.0 / 65535.0)).convert("L")

    # Apply embedded ICC color profile (e.g. Display P3 / AdobeRGB / CMYK) to sRGB when present
    icc = img.info.get("icc_profile")
    if icc and img.mode in ("RGB", "RGBA", "CMYK", "L"):
        try:
            src_profile = ImageCms.ImageCmsProfile(io.BytesIO(icc))
            out_mode = "RGBA" if img.mode == "RGBA" else "RGB"
            converted = ImageCms.profileToProfile(
                img, src_profile, _SRGB_PROFILE, outputMode=out_mode
            )
            if converted is not None:
                img = converted
        except Exception:
            pass

    # Flatten transparency onto crisp white so PDF renderers never draw black cutouts
    if img.mode in ("RGBA", "LA") or (
        img.mode == "P" and "transparency" in img.info
    ):
        rgba = img.convert("RGBA")
        white_bg = Image.new("RGBA", rgba.size, (255, 255, 255, 255))
        return Image.alpha_composite(white_bg, rgba).convert("RGB")
    if img.mode != "RGB":
        return img.convert("RGB")
    return img


def render_framed_photo(
    raw_bytes: bytes,
    *,
    shape: PhotoShape = "rounded",
    accent_hex: str = "#183A63",
    bg_hex: str = "#FFFFFF",
) -> bytes:
    """Pre-mask a CV portrait photo into rectangle, rounded, or circle shape using Pillow.

    Eliminates \\usepackage{tikz} in LaTeX templates, cutting Tectonic compile time dramatically
    while rendering crisp anti-aliased borders across Tectonic, XeLaTeX, pdfLaTeX, and Overleaf.
    """
    h = hashlib.sha256()
    h.update(raw_bytes)
    h.update(f"|{shape}|{accent_hex.upper()}|{bg_hex.upper()}".encode("utf-8"))
    cache_key = h.hexdigest()

    with _framed_cache_lock:
        cached = _framed_photo_cache.get(cache_key)
        if cached is not None:
            _framed_photo_cache.move_to_end(cache_key)
            return cached

    accent_rgb = _parse_hex_rgb(accent_hex, (24, 58, 99))
    bg_rgb = _parse_hex_rgb(bg_hex, (255, 255, 255))

    try:
        img = Image.open(io.BytesIO(raw_bytes))
        if img.width * img.height > MAX_PHOTO_PIXELS:
            raise ValueError("Stored profile photo exceeds maximum pixel limit.")
        img = img.convert("RGBA")
    except (UnidentifiedImageError, OSError, SyntaxError) as exc:
        raise ValueError("Stored profile photo is corrupted and cannot be rendered.") from exc

    if shape == "circle":
        side = min(img.width, img.height)
        if img.width != img.height:
            img = ImageOps.fit(
                img,
                (side, side),
                method=Image.Resampling.LANCZOS,
                centering=(0.5, 0.35),
            )
        w, h_px = img.size
        ss = 2
        mask_hi = Image.new("L", (w * ss, h_px * ss), 0)
        draw_m = ImageDraw.Draw(mask_hi)
        inset = 4 * ss
        draw_m.ellipse((inset, inset, w * ss - 1 - inset, h_px * ss - 1 - inset), fill=255)
        mask = mask_hi.resize((w, h_px), Image.Resampling.LANCZOS)

        canvas = Image.new("RGBA", (w, h_px), (*bg_rgb, 255))
        canvas.paste(img, (0, 0), mask)

        ring_hi = Image.new("RGBA", (w * ss, h_px * ss), (0, 0, 0, 0))
        draw_r = ImageDraw.Draw(ring_hi)
        draw_r.ellipse(
            (inset, inset, w * ss - 1 - inset, h_px * ss - 1 - inset),
            outline=(*accent_rgb, 255),
            width=max(4, int(w * 0.012)) * ss,
        )
        ring = ring_hi.resize((w, h_px), Image.Resampling.LANCZOS)
        canvas = Image.alpha_composite(canvas, ring)
        final_rgb = canvas.convert("RGB")

    elif shape == "rounded":
        w, h_px = img.size
        ss = 2
        radius = int(min(w, h_px) * 0.09)
        inset = 3 * ss
        mask_hi = Image.new("L", (w * ss, h_px * ss), 0)
        draw_m = ImageDraw.Draw(mask_hi)
        draw_m.rounded_rectangle(
            (inset, inset, w * ss - 1 - inset, h_px * ss - 1 - inset),
            radius=radius * ss,
            fill=255,
        )
        mask = mask_hi.resize((w, h_px), Image.Resampling.LANCZOS)

        canvas = Image.new("RGBA", (w, h_px), (*bg_rgb, 255))
        canvas.paste(img, (0, 0), mask)

        border_hi = Image.new("RGBA", (w * ss, h_px * ss), (0, 0, 0, 0))
        draw_b = ImageDraw.Draw(border_hi)
        draw_b.rounded_rectangle(
            (inset, inset, w * ss - 1 - inset, h_px * ss - 1 - inset),
            radius=radius * ss,
            outline=(*accent_rgb, 255),
            width=max(3, int(min(w, h_px) * 0.009)) * ss,
        )
        border = border_hi.resize((w, h_px), Image.Resampling.LANCZOS)
        canvas = Image.alpha_composite(canvas, border)
        final_rgb = canvas.convert("RGB")

    else:
        final_rgb = img.convert("RGB")
        w, h_px = final_rgb.size
        draw = ImageDraw.Draw(final_rgb)
        stroke = max(3, int(min(w, h_px) * 0.008))
        draw.rectangle((0, 0, w - 1, h_px - 1), outline=accent_rgb, width=stroke)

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
    """Validate, sanitize, orient, color-manage, flatten, crop, and encode a CV profile photo."""
    if not raw_bytes:
        raise ValueError("Uploaded photo is empty.")
    if len(raw_bytes) > MAX_PHOTO_BYTES:
        raise ValueError("Photo exceeds the 10 MB limit. Please upload a smaller image.")

    head = raw_bytes[:256].lstrip().lower()
    if head.startswith((b"<svg", b"<?xml", b"<!doctype html", b"<html")):
        raise ValueError("SVG/HTML files are not supported for CV photos. Please upload a JPG, PNG, or WebP image.")

    try:
        img = Image.open(io.BytesIO(raw_bytes))
        # Inspect header dimensions BEFORE decoding pixels to block decompression bombs safely
        if img.width * img.height > MAX_PHOTO_PIXELS:
            raise ValueError(
                "Image resolution is dangerously large (exceeds 25 megapixels). Please upload a normal portrait photo."
            )
        img.load()
    except ValueError:
        raise
    except Image.DecompressionBombError as exc:
        raise ValueError("Image resolution is dangerously large. Please upload a normal portrait photo.") from exc
    except (UnidentifiedImageError, OSError, SyntaxError) as exc:
        raise ValueError(
            "Unsupported or corrupted image file. Please upload a valid JPG, PNG, or WebP photo."
        ) from exc

    if getattr(img, "is_animated", False):
        img.seek(0)
        img = img.copy()

    img = ImageOps.exif_transpose(img)

    if img.width < 60 or img.height < 60:
        raise ValueError("Photo resolution is too small (minimum 60x60 pixels).")

    img = _to_srgb_rgb(img)

    target_size = (600, 600) if aspect == "square" else (600, 800)
    target_ratio = target_size[0] / target_size[1]
    actual_ratio = img.width / img.height

    # Preserve exact user framing when already cropped to the target aspect ratio (e.g. from PhotoCropModal)
    if abs(actual_ratio - target_ratio) < 0.02:
        normalized = img.resize(target_size, Image.Resampling.LANCZOS)
    else:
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
        progressive=False,
    )
    return out.getvalue()
