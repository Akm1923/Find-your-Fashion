"""Image validation, metadata stripping and compression."""

from __future__ import annotations

import hashlib
import io

from PIL import Image, ImageOps, UnidentifiedImageError

from services.errors import ImageValidationError

MAX_UPLOAD_BYTES = 10 * 1024 * 1024  # 10 MB hard limit for the request body
ALLOWED_FORMATS = {"JPEG", "PNG", "WEBP", "GIF", "BMP"}
MAX_DIMENSION = 2000
# (quality, max side) fallback ladder used when a size target must be met.
COMPRESSION_STEPS = (
    (88, MAX_DIMENSION),
    (85, 1600),
    (80, 1280),
    (75, 1024),
    (70, 800),
    (60, 640),
)


def process_image(raw: bytes, target_max_bytes: int | None = None) -> tuple[bytes, str, str]:
    """Validate, strip metadata (including GPS EXIF), compress and hash an upload.

    Returns ``(jpeg_bytes, content_type, sha256_hex)``.
    """
    if not raw:
        raise ImageValidationError("The uploaded file is empty.")
    if len(raw) > MAX_UPLOAD_BYTES:
        raise ImageValidationError(
            f"Image is too large ({len(raw) // (1024 * 1024)} MB). "
            f"Maximum allowed size is {MAX_UPLOAD_BYTES // (1024 * 1024)} MB."
        )

    try:
        image = Image.open(io.BytesIO(raw))
        image.load()
    except (UnidentifiedImageError, OSError, ValueError) as exc:
        raise ImageValidationError(
            "The file is not a valid image or uses an unsupported format."
        ) from exc

    image_format = (image.format or "").upper()
    if image_format not in ALLOWED_FORMATS:
        raise ImageValidationError(
            f"Unsupported image format '{image_format or 'unknown'}'. "
            "Use JPEG, PNG, WEBP, GIF or BMP."
        )

    if getattr(image, "is_animated", False):
        try:
            image.seek(0)
        except EOFError:
            pass

    # Orientation correction; the original EXIF block (incl. GPS) is dropped on save.
    image = ImageOps.exif_transpose(image)

    if image.mode in ("RGBA", "LA") or (image.mode == "P" and "transparency" in image.info):
        image = image.convert("RGBA")
        background = Image.new("RGB", image.size, (255, 255, 255))
        background.paste(image, mask=image.split()[-1])
        image = background
    elif image.mode != "RGB":
        image = image.convert("RGB")

    data = _encode(image, target_max_bytes)
    digest = hashlib.sha256(data).hexdigest()
    return data, "image/jpeg", digest


def _encode(image: Image.Image, target_max_bytes: int | None) -> bytes:
    data = b""

    for quality, max_dimension in COMPRESSION_STEPS:
        candidate = image.copy()
        if max(candidate.size) > max_dimension:
            candidate.thumbnail((max_dimension, max_dimension), Image.LANCZOS)

        buffer = io.BytesIO()
        candidate.save(buffer, format="JPEG", quality=quality, optimize=True, progressive=True)
        data = buffer.getvalue()

        if target_max_bytes is None or len(data) <= target_max_bytes:
            return data

    if target_max_bytes is not None and len(data) > target_max_bytes:
        raise ImageValidationError(
            "The image could not be compressed below the provider upload limit."
        )
    return data
