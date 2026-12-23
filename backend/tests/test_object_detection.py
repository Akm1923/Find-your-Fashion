"""Unit tests for the YOLO26 detection service (no model load, no inference)."""

from __future__ import annotations

import base64
from pathlib import Path

import cv2
import numpy as np
import pytest

from config import Settings
from services import object_detection as od


class FakeModel:
    """Stands in for the ultralytics YOLO model's ``names`` mapping."""

    names = {
        0: "applique",
        1: "belt",
        2: "collar",
        3: "pants",
        4: "pocket",
        5: "shirt- blouse",
        6: "sleeve",
        7: "zipper",
    }


def test_default_excluded_classes_are_the_decorative_ones():
    excluded = od.excluded_classes()
    for name in ("flower", "collar", "pocket", "sleeve", "zipper", "sequin"):
        assert name in excluded
    for name in ("pants", "shirt- blouse", "jacket", "shoe"):
        assert name not in excluded


def test_excluded_classes_env_override(monkeypatch):
    monkeypatch.setattr(
        od,
        "get_settings",
        lambda: Settings(yolo_excluded_classes=" pants , ZIPPER ,"),
    )
    assert od.excluded_classes() == {"pants", "zipper"}


def test_allowed_class_ids_skip_excluded_classes():
    allowed = od._allowed_class_ids(FakeModel())
    # applique/collar/pocket/sleeve/zipper dropped, belt + pants + shirt kept
    assert allowed == [1, 3, 5]


def test_detection_status_missing_model(tmp_path, monkeypatch):
    monkeypatch.setattr(od, "get_settings", lambda: Settings(yolo_model_dir=str(tmp_path)))
    assert od.detection_status() == "missing_model"


def test_detection_status_ready_when_weights_exist(monkeypatch):
    model_dir = Path(od.get_settings().yolo_model_dir)
    if not (model_dir / "best.pt").is_file():
        pytest.skip("trained model not present on this machine")
    monkeypatch.setattr(od, "get_settings", lambda: Settings(yolo_model_dir=str(model_dir)))
    assert od.detection_status() == "ready"


def test_slug_sanitizes_class_names():
    assert od._slug("top- t-shirt- sweatshirt") == "top-t-shirt-sweatshirt"
    assert od._slug("bag- wallet") == "bag-wallet"
    assert od._slug("!!!") == "item"


def test_encode_jpeg_returns_data_url_and_respects_max_side():
    image = np.full((400, 800, 3), 128, dtype=np.uint8)
    encoded = od._encode_jpeg(image, max_side=200)
    assert encoded.startswith("data:image/jpeg;base64,")

    decoded = np.frombuffer(base64.b64decode(encoded.split(",", 1)[1]), dtype=np.uint8)
    parsed = cv2.imdecode(decoded, cv2.IMREAD_COLOR)
    assert parsed is not None
    height, width = parsed.shape[:2]
    assert max(height, width) == 200
    assert width > height  # aspect ratio preserved
