"""SerpApi.com Google Lens provider (optional alternative to Serper.dev)."""

from __future__ import annotations

import httpx

from config import get_settings
from services.errors import ProviderError, map_provider_http_error, map_provider_transport_error

SEARCH_ENDPOINT = "https://serpapi.com/search.json"
IMAGE_UPLOAD_ENDPOINT = "https://serpapi.com/image"
MAX_UPLOAD_BYTES = 500 * 1024  # SerpApi upload limit


async def _upload_image(image_bytes: bytes) -> str:
    settings = get_settings()

    try:
        async with httpx.AsyncClient(timeout=settings.request_timeout) as client:
            response = await client.post(
                IMAGE_UPLOAD_ENDPOINT,
                files={"image": ("product.jpg", image_bytes, "image/jpeg")},
                data={"api_key": settings.serpapi_key},
            )
    except httpx.HTTPError as exc:
        raise map_provider_transport_error(exc, "SerpApi") from exc

    if response.status_code >= 400:
        raise map_provider_http_error(response, "SerpApi")

    body = response.json()
    if body.get("error"):
        raise ProviderError(f"SerpApi error: {body['error']}", 502)

    image_id = body.get("image_id")
    if not image_id:
        raise ProviderError("SerpApi did not return an image id for the upload.", 502)
    return image_id


async def search(
    country: str,
    language: str,
    image_bytes: bytes | None = None,
    image_url: str | None = None,
) -> dict:
    """Run a Google Lens search through SerpApi using bytes or a public URL."""
    settings = get_settings()

    if image_bytes is not None and len(image_bytes) > MAX_UPLOAD_BYTES:
        raise ProviderError("The image exceeds the SerpApi 500 KB upload limit.", 422)

    params: dict[str, str] = {
        "engine": "google_lens",
        "country": country,
        "hl": language,
        "type": "visual_matches",
        "safe": "active",
        "api_key": settings.serpapi_key,
    }

    if image_bytes is not None:
        params["image_id"] = await _upload_image(image_bytes)
    else:
        params["url"] = image_url or ""

    try:
        async with httpx.AsyncClient(timeout=settings.request_timeout) as client:
            response = await client.get(SEARCH_ENDPOINT, params=params)
    except httpx.HTTPError as exc:
        raise map_provider_transport_error(exc, "SerpApi") from exc

    if response.status_code >= 400:
        raise map_provider_http_error(response, "SerpApi")

    try:
        data = response.json()
    except ValueError as exc:
        raise ProviderError("SerpApi returned an unreadable response.", 502) from exc

    if data.get("error"):
        raise ProviderError(f"SerpApi error: {data['error']}", 502)

    return data
