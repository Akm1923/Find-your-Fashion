"""Outfit detection with the locally trained YOLO26 model (no retraining).

The model lives outside the project (see YOLO_MODEL_DIR). It is loaded lazily on
the first detection request and reused for every request afterwards. Inference
runs in a worker thread with a lock so the event loop never blocks and the
shared model is never entered concurrently.
"""

from __future__ import annotations

import asyncio
import base64
import importlib.util
import logging
import math
import re
import sys
import threading
from pathlib import Path

import cv2
import numpy as np

from config import ConfigurationError, get_settings
from services.errors import SearchError

logger = logging.getLogger("visualfind.detection")

# Decoration-only classes the user's workflow discards (kept identical to the
# Colab notebook). Override with a comma-separated YOLO_EXCLUDED_CLASSES env var.
DEFAULT_EXCLUDED_CLASSES = frozenset(
    {
        "flower",
        "applique",
        "bead",
        "buckle",
        "collar",
        "fringe",
        "lapel",
        "neckline",
        "pocket",
        "ribbon",
        "rivet",
        "ruffle",
        "sequin",
        "sleeve",
        "tassel",
        "zipper",
    }
)

CONF_THRESHOLD = 0.25
IMAGE_SIZE = 640
ANNOTATED_MAX_SIDE = 1280
JPEG_QUALITY = 85

_model = None
_device: str | None = None
_load_lock = threading.Lock()
_predict_lock = threading.Lock()


def excluded_classes() -> frozenset[str]:
    override = get_settings().yolo_excluded_classes
    if override:
        return frozenset(name.strip().lower() for name in override.split(",") if name.strip())
    return DEFAULT_EXCLUDED_CLASSES


def detection_status() -> str:
    """Fast health check that never imports torch (imports take seconds)."""
    settings = get_settings()
    model_dir = Path(settings.yolo_model_dir)
    if not (model_dir / "best.pt").is_file():
        return "missing_model"
    try:
        if importlib.util.find_spec("torch") is None:
            return "missing_dependencies"
        if importlib.util.find_spec("ultralytics") is None:
            return "missing_dependencies"
    except Exception:  # noqa: BLE001
        return "missing_dependencies"
    return "ready"


def _load_model():
    """Load (once) and return ``(model, device)`` following the notebook."""
    global _model, _device

    if _model is not None:
        return _model, _device

    with _load_lock:
        if _model is not None:
            return _model, _device

        settings = get_settings()
        model_dir = Path(settings.yolo_model_dir)
        weights = model_dir / "best.pt"
        if not weights.is_file():
            raise ConfigurationError(
                f"Object detection model not found at {weights}. "
                "Set YOLO_MODEL_DIR in your .env file to the folder that contains best.pt."
            )

        try:
            import torch
            from ultralytics import YOLO
        except ImportError as exc:
            raise ConfigurationError(
                "Object detection dependencies are missing. "
                "Run: python -m pip install -r requirements.txt"
            ) from exc

        # The custom architecture must be imported before deserializing best.pt.
        model_dir_str = str(model_dir)
        if model_dir_str not in sys.path:
            sys.path.insert(0, model_dir_str)
        try:
            from models.yolo26 import CustomYOLO26  # noqa: F401
        except ImportError as exc:
            raise ConfigurationError(
                f"Custom YOLO26 architecture not found in {model_dir}. "
                "The models/yolo26.py file must sit next to best.pt."
            ) from exc

        try:
            model = YOLO(str(weights), task="detect")
            device = "cuda" if torch.cuda.is_available() else "cpu"
            model.to(device)
        except Exception as exc:  # noqa: BLE001
            raise SearchError(f"The detection model failed to load: {exc}", 500) from exc

        _model = model
        _device = device
        logger.info(
            "detection model loaded on %s with %d classes", device, len(model.names)
        )

    return _model, _device


def _allowed_class_ids(model) -> list[int]:
    excluded = excluded_classes()
    return [
        class_id
        for class_id, name in model.names.items()
        if str(name).strip().lower() not in excluded
    ]


def _encode_jpeg(image: np.ndarray, max_side: int | None = None) -> str:
    if max_side:
        height, width = image.shape[:2]
        longest = max(height, width)
        if longest > max_side:
            scale = max_side / longest
            image = cv2.resize(
                image,
                (max(1, int(width * scale)), max(1, int(height * scale))),
                interpolation=cv2.INTER_AREA,
            )
    ok, buffer = cv2.imencode(".jpg", image, [int(cv2.IMWRITE_JPEG_QUALITY), JPEG_QUALITY])
    if not ok:
        raise SearchError("Could not encode the detection image.", 500)
    return "data:image/jpeg;base64," + base64.b64encode(buffer.tobytes()).decode("ascii")


def _slug(name: str) -> str:
    return re.sub(r"[^a-z0-9]+", "-", str(name).strip().lower()).strip("-") or "item"


def _detect_sync(image_bgr: np.ndarray) -> dict:
    """Run the notebook's pipeline: predict -> best box per class -> crops."""
    model, device = _load_model()
    allowed = _allowed_class_ids(model)

    try:
        with _predict_lock:
            result = model.predict(
                source=image_bgr,
                conf=CONF_THRESHOLD,
                imgsz=IMAGE_SIZE,
                classes=allowed,
                device=device,
                verbose=False,
            )[0]
    except Exception as exc:  # noqa: BLE001
        raise SearchError(f"The detection model failed to process the image: {exc}", 500) from exc

    height, width = image_bgr.shape[:2]

    # Highest-confidence box per class (same rule as the notebook).
    best_objects: dict[int, dict] = {}
    for box in result.boxes:
        class_id = int(box.cls.item())
        confidence = float(box.conf.item())
        if class_id not in allowed:
            continue
        if (
            class_id not in best_objects
            or confidence > best_objects[class_id]["confidence"]
        ):
            best_objects[class_id] = {
                "confidence": confidence,
                "bbox": box.xyxy[0].tolist(),
            }

    annotated = image_bgr.copy()
    detections = []

    for class_id, obj in sorted(best_objects.items(), key=lambda kv: -kv[1]["confidence"]):
        class_name = str(model.names[class_id])
        confidence = obj["confidence"]
        x1, y1, x2, y2 = obj["bbox"]

        x1 = max(0, math.floor(x1))
        y1 = max(0, math.floor(y1))
        x2 = min(width, math.ceil(x2))
        y2 = min(height, math.ceil(y2))
        if x2 <= x1 or y2 <= y1:
            continue

        crop = image_bgr[y1:y2, x1:x2].copy()

        cv2.rectangle(annotated, (x1, y1), (x2, y2), (0, 255, 0), 2)
        cv2.putText(
            annotated,
            f"{class_name}: {confidence:.2f}",
            (x1, max(20, y1 - 10)),
            cv2.FONT_HERSHEY_SIMPLEX,
            0.6,
            (0, 255, 0),
            2,
        )

        detections.append(
            {
                "id": f"{class_id}-{_slug(class_name)}",
                "class_id": class_id,
                "class_name": class_name,
                "confidence": round(confidence, 4),
                "bbox": [x1, y1, x2, y2],
                "crop": _encode_jpeg(crop),
            }
        )

    return {
        "annotated_image": _encode_jpeg(annotated, max_side=ANNOTATED_MAX_SIDE),
        "device": device,
        "allowed_classes": len(allowed),
        "detections": detections,
    }


async def detect_outfit(image_bgr: np.ndarray) -> dict:
    """Detect fashion items in a decoded (BGR) image without blocking the loop."""
    return await asyncio.to_thread(_detect_sync, image_bgr)
