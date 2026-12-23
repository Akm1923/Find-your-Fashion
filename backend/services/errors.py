"""Shared error types mapped to HTTP responses."""

from __future__ import annotations

import httpx


class SearchError(Exception):
    status_code = 500

    def __init__(self, message: str, status_code: int | None = None):
        super().__init__(message)
        if status_code is not None:
            self.status_code = status_code


class ImageValidationError(SearchError):
    status_code = 422


class ProviderError(SearchError):
    status_code = 502


def map_provider_http_error(response: httpx.Response, provider_name: str) -> ProviderError:
    """Translate a provider HTTP status code into a user friendly message."""
    status = response.status_code

    if status in (401, 403):
        return ProviderError(
            f"{provider_name} rejected the API key. Check your credentials in the .env file.",
            401,
        )
    if status == 402:
        return ProviderError(
            f"{provider_name} reported insufficient credits or an expired plan.",
            402,
        )
    if status == 429:
        return ProviderError(
            f"{provider_name} rate limit reached. Wait a moment and try again.",
            429,
        )
    if status >= 500:
        return ProviderError(f"{provider_name} is currently unavailable (HTTP {status}).", 502)

    detail = ""
    try:
        body = response.json()
        detail = str(body.get("error") or body.get("message") or "")
    except Exception:
        detail = (response.text or "")[:200]

    message = f"{provider_name} request failed (HTTP {status})."
    if detail:
        message = f"{message} {detail}"
    return ProviderError(message, 502)


def map_provider_transport_error(exc: Exception, provider_name: str) -> ProviderError:
    if isinstance(exc, httpx.TimeoutException):
        return ProviderError(
            f"The visual search request to {provider_name} timed out. Please retry.",
            504,
        )
    if isinstance(exc, httpx.HTTPError):
        return ProviderError(
            f"Could not reach {provider_name}. Check your network connection and retry.",
            502,
        )
    return ProviderError(f"{provider_name} request failed. Please retry.", 502)
