"""Runtime configuration. All secrets come from environment variables."""

from __future__ import annotations

import os
from dataclasses import dataclass, field
from functools import lru_cache
from pathlib import Path

from dotenv import load_dotenv

# backend/ -> visual-product-search/
PROJECT_ROOT = Path(__file__).resolve().parent.parent
load_dotenv(PROJECT_ROOT / ".env")

VALID_MODES = ("indian_only", "prioritize_india", "all")
VALID_PROVIDERS = ("serper", "serpapi")


class ConfigurationError(Exception):
    """Raised when the server is not configured correctly."""


def _int_env(name: str, default: int, minimum: int = 1, maximum: int = 600) -> int:
    raw = os.environ.get(name, "").strip()
    if not raw:
        return default
    try:
        value = int(raw)
    except ValueError:
        return default
    return max(minimum, min(maximum, value))


@dataclass(frozen=True)
class Settings:
    search_provider: str = "serper"
    serper_api_key: str = ""
    serpapi_key: str = ""
    cloudinary_cloud_name: str = ""
    cloudinary_api_key: str = ""
    cloudinary_api_secret: str = ""
    yolo_model_dir: str = r"C:\Users\amitk\Downloads\Custom_YOLO26_Final"
    yolo_excluded_classes: str = ""
    # Credit controls: how many listings one search may return, and how many
    # detected garments one outfit photo may search (each search = 1 credit).
    max_results: int = 10
    outfit_max_items: int = 6
    default_country: str = "in"
    default_language: str = "en"
    request_timeout: int = 60
    extra: dict = field(default_factory=dict)

    @property
    def image_hosting_configured(self) -> bool:
        return bool(
            self.cloudinary_cloud_name
            and self.cloudinary_api_key
            and self.cloudinary_api_secret
        )

    @property
    def has_search_credentials(self) -> bool:
        if self.search_provider == "serpapi":
            return bool(self.serpapi_key)
        return bool(self.serper_api_key)


@lru_cache(maxsize=1)
def get_settings() -> Settings:
    provider = os.environ.get("SEARCH_PROVIDER", "serper").strip().lower() or "serper"

    serper_key = os.environ.get("SERPER_API_KEY", "").strip()
    serpapi_key = os.environ.get("SERPAPI_KEY", "").strip()

    # Explicit value wins. Otherwise fall back to whichever key is present.
    if provider not in VALID_PROVIDERS:
        if serpapi_key and not serper_key:
            provider = "serpapi"
        else:
            provider = "serper"

    if provider == "serpapi" and not serpapi_key and serper_key:
        provider = "serper"
    if provider == "serper" and not serper_key and serpapi_key:
        provider = "serpapi"

    return Settings(
        search_provider=provider,
        serper_api_key=serper_key,
        serpapi_key=serpapi_key,
        cloudinary_cloud_name=os.environ.get("CLOUDINARY_CLOUD_NAME", "").strip(),
        cloudinary_api_key=os.environ.get("CLOUDINARY_API_KEY", "").strip(),
        cloudinary_api_secret=os.environ.get("CLOUDINARY_API_SECRET", "").strip(),
        yolo_model_dir=(
            os.environ.get("YOLO_MODEL_DIR", "").strip()
            or r"C:\Users\amitk\Downloads\Custom_YOLO26_Final"
        ),
        yolo_excluded_classes=os.environ.get("YOLO_EXCLUDED_CLASSES", "").strip(),
        default_country=(os.environ.get("DEFAULT_COUNTRY", "in").strip() or "in").lower(),
        default_language=(os.environ.get("DEFAULT_LANGUAGE", "en").strip() or "en").lower(),
        max_results=_int_env("MAX_RESULTS", 10),
        outfit_max_items=_int_env("OUTFIT_MAX_ITEMS", 6, minimum=0, maximum=50),
        request_timeout=_int_env("REQUEST_TIMEOUT", 60, minimum=5, maximum=300),
    )


def require_search_credentials() -> Settings:
    settings = get_settings()
    if settings.search_provider == "serpapi" and not settings.serpapi_key:
        raise ConfigurationError(
            "SerpApi is selected but SERPAPI_KEY is not set. "
            "Add it to your .env file (see .env.example)."
        )
    if settings.search_provider == "serper" and not settings.serper_api_key:
        raise ConfigurationError(
            "Serper.dev is selected but SERPER_API_KEY is not set. "
            "Add it to your .env file (see .env.example)."
        )
    return settings
