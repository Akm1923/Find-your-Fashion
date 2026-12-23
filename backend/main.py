"""VisualFind API - image-to-image product search for Indian e-commerce."""

from __future__ import annotations

import hashlib
import logging
import os
import time
from typing import Any

import cv2
import numpy as np
from fastapi import FastAPI, File, Form, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from pydantic import BaseModel, Field

from config import VALID_MODES, ConfigurationError, get_settings, require_search_credentials
from providers import serpapi, serper
from services import image_processing, image_upload, object_detection, product_filter
from services.errors import SearchError
from services.url_safety import validate_public_url

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s: %(message)s")
logger = logging.getLogger("visualfind")

app = FastAPI(title="VisualFind API", version="1.0.0")

# Browser origins allowed to call this API. Defaults to all origins so local
# development keeps working; deployed services must set ALLOWED_ORIGINS to their
# frontend origin (comma separated) so other sites cannot spend API credits.
_allowed_origins = [
    origin.strip()
    for origin in os.environ.get("ALLOWED_ORIGINS", "").split(",")
    if origin.strip()
] or ["*"]

app.add_middleware(
    CORSMiddleware,
    allow_origins=_allowed_origins,
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)

CACHE_TTL_SECONDS = 600
_cache: dict[str, tuple[float, dict]] = {}

SENSITIVE_KEYS = {"api_key", "apikey", "x-api-key", "signature", "secret", "token", "password"}


# --------------------------------------------------------------------------- #
# Helpers
# --------------------------------------------------------------------------- #
class UrlSearchRequest(BaseModel):
    url: str = Field(..., min_length=8, description="Public image URL")
    mode: str = "prioritize_india"
    country: str | None = None
    language: str | None = None


def _cache_get(key: str) -> dict | None:
    entry = _cache.get(key)
    if not entry:
        return None
    timestamp, payload = entry
    if time.monotonic() - timestamp > CACHE_TTL_SECONDS:
        _cache.pop(key, None)
        return None
    return payload


def _cache_set(key: str, payload: dict) -> None:
    if len(_cache) > 128:
        _cache.clear()
    _cache[key] = (time.monotonic(), payload)


def _sanitize(value: Any, depth: int = 0) -> Any:
    """Strip anything credential shaped before exposing a raw response to the browser."""
    if depth > 8:
        return None
    if isinstance(value, dict):
        return {
            key: ("[redacted]" if str(key).lower() in SENSITIVE_KEYS else _sanitize(val, depth + 1))
            for key, val in value.items()
        }
    if isinstance(value, list):
        return [_sanitize(item, depth + 1) for item in value[:80]]
    return value


def _validate_mode(mode: str | None) -> str:
    cleaned = (mode or "prioritize_india").strip().lower()
    aliases = {
        "indian": "indian_only",
        "india_only": "indian_only",
        "indian_marketplaces_only": "indian_only",
        "indian_only": "indian_only",
        "prioritize_india": "prioritize_india",
        "priority_india": "prioritize_india",
        "default": "prioritize_india",
        "all": "all",
        "all_marketplaces": "all",
    }
    resolved = aliases.get(cleaned, cleaned)
    if resolved not in VALID_MODES:
        raise SearchError(
            "Unknown search mode. Use indian_only, prioritize_india or all.", 400
        )
    return resolved


def _empty_response(provider: str, country: str, search_time_ms: int, mode: str) -> dict:
    return {
        "success": True,
        "provider": provider,
        "country": country,
        "mode": mode,
        "search_time_ms": search_time_ms,
        "total_results": 0,
        "indian_results": 0,
        "marketplace_counts": {},
        "products": [],
        "cached": False,
        "raw": {},
    }


async def _run_search(
    *,
    image_bytes: bytes | None,
    image_url: str | None,
    mode: str,
    country: str | None,
    language: str | None,
) -> dict:
    settings = get_settings()
    mode = _validate_mode(mode)
    country = (country or settings.default_country).strip().lower()[:8]
    language = (language or settings.default_language).strip().lower()[:8]

    provider = settings.search_provider
    target_url: str | None = image_url
    hosted_public_id = ""

    # Validate and process the upload before anything can reach a provider.
    if image_bytes is not None:
        target_bytes = (
            serpapi.MAX_UPLOAD_BYTES if provider == "serpapi" else None
        )
        processed, content_type, digest = image_processing.process_image(
            image_bytes, target_max_bytes=target_bytes
        )
        cache_key = f"{provider}:{mode}:{country}:{language}:img:{digest}"
    else:
        processed = None
        content_type = "image/jpeg"
        normalized = (image_url or "").strip()
        cache_key = (
            f"{provider}:{mode}:{country}:"
            f"url:{hashlib.sha256(normalized.encode('utf-8')).hexdigest()}"
        )

    require_search_credentials()

    cached = _cache_get(cache_key)
    if cached is not None:
        response = dict(cached)
        response["cached"] = True
        return response

    started = time.perf_counter()

    try:
        if provider == "serper":
            if not target_url:
                target_url, hosted_public_id = await image_upload.upload_image(
                    processed, content_type
                )
            try:
                raw_data = await serper.search(target_url, country, language)
            finally:
                if hosted_public_id:
                    await image_upload.delete_image(hosted_public_id)
        else:
            raw_data = await serpapi.search(
                country=country,
                language=language,
                image_bytes=processed,
                image_url=image_url,
            )
    finally:
        search_time_ms = int((time.perf_counter() - started) * 1000)

    products = product_filter.normalize_results(raw_data, provider)
    products = product_filter.filter_products(products, mode, settings.max_results)
    indian_results, marketplace_counts = product_filter.build_stats(products)

    response = {
        "success": True,
        "provider": provider,
        "country": country,
        "mode": mode,
        "search_time_ms": search_time_ms,
        "total_results": len(products),
        "indian_results": indian_results,
        "marketplace_counts": marketplace_counts,
        "products": products,
        "cached": False,
        "raw": _sanitize(raw_data),
    }

    # Cache real results only: an empty response is usually a transient provider
    # hiccup, and replaying it for 10 minutes would hide a working search.
    if products:
        _cache_set(cache_key, {k: v for k, v in response.items() if k != "cached"})
    logger.info(
        "search provider=%s mode=%s country=%s results=%s indian=%s ms=%s",
        provider, mode, country, len(products), indian_results, search_time_ms,
    )
    return response


# --------------------------------------------------------------------------- #
# Endpoints
# --------------------------------------------------------------------------- #
@app.get("/api/health")
@app.get("/health")
async def health() -> dict:
    settings = get_settings()
    return {
        "status": "ok",
        "provider": settings.search_provider,
        "country": settings.default_country,
        "language": settings.default_language,
        "credentials_configured": settings.has_search_credentials,
        "image_hosting_configured": settings.image_hosting_configured,
        "object_detection": object_detection.detection_status(),
        "max_results": settings.max_results,
        "outfit_max_items": settings.outfit_max_items,
        "request_timeout": settings.request_timeout,
    }


@app.post("/api/search/image")
async def search_image(
    image: UploadFile = File(...),
    mode: str = Form("prioritize_india"),
    country: str | None = Form(None),
    language: str | None = Form(None),
) -> dict:
    raw = await image.read()
    return await _run_search(
        image_bytes=raw,
        image_url=None,
        mode=mode,
        country=country,
        language=language,
    )


@app.post("/api/search/url")
async def search_url(request: UrlSearchRequest) -> dict:
    url = validate_public_url(request.url)
    return await _run_search(
        image_bytes=None,
        image_url=url,
        mode=request.mode,
        country=request.country,
        language=request.language,
    )


@app.post("/api/detect/image")
async def detect_image(image: UploadFile = File(...)) -> dict:
    """Detect fashion items with the trained YOLO26 model and return crops.

    Each crop is searched separately by the client through /api/search/image,
    so every detected garment gets its own live product search.
    """
    raw = await image.read()
    processed, _content_type, _digest = image_processing.process_image(raw)

    decoded = cv2.imdecode(np.frombuffer(processed, dtype=np.uint8), cv2.IMREAD_COLOR)
    if decoded is None:
        raise SearchError("Could not decode the image.", 422)

    started = time.perf_counter()
    result = await object_detection.detect_outfit(decoded)
    detection_ms = int((time.perf_counter() - started) * 1000)

    detections = result["detections"]
    logger.info(
        "detection classes=%s device=%s ms=%s",
        len(detections), result["device"], detection_ms,
    )

    return {
        "success": True,
        "annotated_image": result["annotated_image"],
        "detections": detections,
        "total_detections": len(detections),
        "detection_ms": detection_ms,
        "device": result["device"],
        "allowed_classes": result["allowed_classes"],
        # Credit control: the client searches at most this many items
        # (highest confidence first). 0 = search every detected item.
        "search_limit": get_settings().outfit_max_items,
    }


# --------------------------------------------------------------------------- #
# Error handling
# --------------------------------------------------------------------------- #
@app.exception_handler(SearchError)
async def search_error_handler(_request, exc: SearchError) -> JSONResponse:
    return JSONResponse(
        status_code=exc.status_code,
        content={"success": False, "error": str(exc), "provider": get_settings().search_provider},
    )


@app.exception_handler(ConfigurationError)
async def configuration_error_handler(_request, exc: ConfigurationError) -> JSONResponse:
    return JSONResponse(
        status_code=400,
        content={
            "success": False,
            "error": str(exc),
            "provider": get_settings().search_provider,
        },
    )


@app.exception_handler(Exception)
async def unhandled_error_handler(_request, exc: Exception) -> JSONResponse:
    logger.exception("Unhandled error")
    return JSONResponse(
        status_code=500,
        content={
            "success": False,
            "error": "Unexpected server error. Please retry.",
            "provider": get_settings().search_provider,
        },
    )
