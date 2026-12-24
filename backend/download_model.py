"""Fetch the YOLO26 model bundle before the server starts.

Render free instances have no persistent disk: the weights (best.pt) and the
custom architecture (models/*.py) live in a Cloudinary raw asset whose URL is
kept in the MODEL_URL secret. This script downloads and extracts them into
YOLO_MODEL_DIR on every cold start (~5 MB, a second or two) and exits early
when the bundle is already in place.

Usage:  python download_model.py   (run by the Render start command)
"""

from __future__ import annotations

import io
import os
import sys
import urllib.request
import zipfile
from pathlib import Path

BUNDLE_URL = os.environ.get("MODEL_URL", "").strip()
MODEL_DIR = Path(os.environ.get("YOLO_MODEL_DIR", "").strip() or "model")

REQUIRED = ("best.pt", "models/yolo26.py")


def _present() -> bool:
    return all((MODEL_DIR / rel).is_file() for rel in REQUIRED)


def _extract(data: bytes) -> None:
    MODEL_DIR.mkdir(parents=True, exist_ok=True)
    with zipfile.ZipFile(io.BytesIO(data)) as archive:
        for member in archive.infolist():
            # Archives built on Windows may use backslashes; normalize so
            # "models\yolo26.py" becomes a real path on Linux too.
            name = member.filename.replace("\\", "/")
            target = (MODEL_DIR / name).resolve()
            # Never write outside the model directory (zip-slip guard).
            if not str(target).startswith(str(MODEL_DIR.resolve())):
                raise RuntimeError(f"unsafe path in model bundle: {name}")
            if name.endswith("/"):
                target.mkdir(parents=True, exist_ok=True)
                continue
            target.parent.mkdir(parents=True, exist_ok=True)
            target.write_bytes(archive.read(member))


def main() -> int:
    if _present():
        print(f"[model] already present in {MODEL_DIR}", flush=True)
        return 0
    if not BUNDLE_URL:
        print("[model] MODEL_URL is not set; cannot download the weights.", file=sys.stderr)
        return 1

    print(f"[model] downloading bundle -> {MODEL_DIR}", flush=True)
    with urllib.request.urlopen(BUNDLE_URL, timeout=120) as response:
        data = response.read()
    _extract(data)

    if not _present():
        print("[model] bundle extracted but required files are missing.", file=sys.stderr)
        return 1
    print(f"[model] ready ({len(data) / 1024 / 1024:.1f} MB)", flush=True)
    return 0


if __name__ == "__main__":
    sys.exit(main())
