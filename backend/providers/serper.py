"""Serper.dev Google Lens provider."""

from __future__ import annotations

import httpx

from config import get_settings
from services.errors import ProviderError, map_provider_http_error, map_provider_transport_error

LENS_ENDPOINT = "https://google.serper.dev/lens"


async def search(image_url: str, country: str, language: str) -> dict:
    """Run a Google Lens search against Serper.dev using a public image URL."""
    settings = get_settings()

    headers = {
        "X-API-KEY": settings.serper_api_key,
        "Content-Type": "application/json",
    }
    payload = {
        "url": image_url,
        "gl": country,
        "hl": language,
    }

    try:
        async with httpx.AsyncClient(timeout=settings.request_timeout) as client:
            response = await client.post(LENS_ENDPOINT, headers=headers, json=payload)
    except httpx.HTTPError as exc:
        raise map_provider_transport_error(exc, "Serper.dev") from exc

    if response.status_code >= 400:
        raise map_provider_http_error(response, "Serper.dev")

    try:
        data = response.json()
    except ValueError as exc:
        raise ProviderError("Serper.dev returned an unreadable response.", 502) from exc

    if data.get("error"):
        raise ProviderError(f"Serper.dev error: {data['error']}", 502)

    return data
