"""Credit-control configuration: results per search, items per outfit photo."""

from __future__ import annotations

from config import Settings, _int_env


def test_defaults_keep_searches_small():
    settings = Settings()
    assert settings.max_results == 10, "each search should return at most 10 listings"
    assert settings.outfit_max_items == 6, "each outfit photo should search at most 6 items"


def test_outfit_limit_allows_zero_for_unlimited(monkeypatch):
    monkeypatch.setenv("OUTFIT_MAX_ITEMS", "0")
    assert _int_env("OUTFIT_MAX_ITEMS", 6, minimum=0, maximum=50) == 0


def test_outfit_limit_is_clamped(monkeypatch):
    monkeypatch.setenv("OUTFIT_MAX_ITEMS", "9999")
    assert _int_env("OUTFIT_MAX_ITEMS", 6, minimum=0, maximum=50) == 50

    monkeypatch.setenv("OUTFIT_MAX_ITEMS", "not-a-number")
    assert _int_env("OUTFIT_MAX_ITEMS", 6, minimum=0, maximum=50) == 6


def test_max_results_env_is_clamped(monkeypatch):
    monkeypatch.setenv("MAX_RESULTS", "3")
    assert _int_env("MAX_RESULTS", 10) == 3

    monkeypatch.setenv("MAX_RESULTS", "0")
    assert _int_env("MAX_RESULTS", 10) == 1, "at least one result must be kept"
