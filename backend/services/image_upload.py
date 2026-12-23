"""Temporary hosting for local images so visual-search providers can fetch them."""

from __future__ import annotations

import base64
import hashlib
import logging
import time

import httpx

from config import ConfigurationError, get_settings
from services.errors import ProviderError, map_provider_transport_error

logger = logging.getLogger("visualfind.hosting")

CLOUDINARY_UPLOAD_URL = "https://api.cloudinary.com/v1_1/{cloud}/image/upload"
CLOUDINARY_DESTROY_URL = "https://api.cloudinary.com/v1_1/{cloud}/image/destroy"


def _to_sign(payload: dict[str, str]) -> str:
    return "&".join(f"{key}={payload[key]}" for key in sorted(payload))


def _signature(payload: dict[str, str], api_secret: str) -> str:
    return hashlib.sha1((_to_sign(payload) + api_secret).encode("utf-8")).hexdigest()


async def upload_image(data: bytes, content_type: str = "image/jpeg") -> tuple[str, str]:
    """Upload image bytes to Cloudinary. Returns ``(secure_url, public_id)``."""
    settings = get_settings()

    if not settings.image_hosting_configured:
        raise ConfigurationError(
            "Image hosting is not configured. Set CLOUDINARY_CLOUD_NAME, "
            "CLOUDINARY_API_KEY and CLOUDINARY_API_SECRET in your .env file, "
            "or search using a public image URL instead."
        )

    timestamp = str(int(time.time()))
    signed = {"folder": "visualfind", "timestamp": timestamp}
    signature = _signature(signed, settings.cloudinary_api_secret)

    payload = {
        "file": f"data:{content_type};base64,{base64.b64encode(data).decode('ascii')}",
        "api_key": settings.cloudinary_api_key,
        **signed,
        "signature": signature,
    }

    try:
        async with httpx.AsyncClient(timeout=settings.request_timeout) as client:
            response = await client.post(
                CLOUDINARY_UPLOAD_URL.format(cloud=settings.cloudinary_cloud_name),
                data=payload,
            )
    except httpx.HTTPError as exc:
        raise map_provider_transport_error(exc, "the image hosting service") from exc

    if response.status_code >= 400:
        # Surface the provider's reason (never the secret) for easier debugging.
        try:
            reason = (response.json().get("error") or {}).get("message", "")
        except Exception:  # noqa: BLE001
            reason = ""
        detail = f" ({reason})" if reason else ""
        logger.warning(
            "cloudinary upload rejected: to_sign=%r signature=%s secret_fp=%s api_key=%s",
            _to_sign(signed),
            signature,
            hashlib.sha256(settings.cloudinary_api_secret.encode()).hexdigest()[:12],
            settings.cloudinary_api_key,
        )
        raise ProviderError(
            "The image hosting service rejected the upload. "
            "Check your Cloudinary credentials in the .env file."
            + detail,
            502,
        )

    body = response.json()
    secure_url = body.get("secure_url")
    public_id = body.get("public_id")
    if not secure_url:
        raise ProviderError("The image hosting service returned no image URL.", 502)

    return secure_url, public_id or ""


async def delete_image(public_id: str) -> None:
    """Best-effort removal of the temporary hosted image."""
    if not public_id:
        return

    settings = get_settings()
    if not settings.image_hosting_configured:
        return

    timestamp = str(int(time.time()))
    payload = {"public_id": public_id, "timestamp": timestamp}
    signature = _signature(payload, settings.cloudinary_api_secret)

    try:
        async with httpx.AsyncClient(timeout=15) as client:
            response = await client.post(
                CLOUDINARY_DESTROY_URL.format(cloud=settings.cloudinary_cloud_name),
                data={**payload, "api_key": settings.cloudinary_api_key, "signature": signature},
            )
        if response.status_code < 400:
            logger.info("temporary hosted image removed: %s", public_id)
        else:
            logger.info(
                "temporary image cleanup returned HTTP %s for %s",
                response.status_code,
                public_id,
            )
    except httpx.HTTPError:
        logger.info("Temporary image cleanup skipped for %s", public_id)
