"""Check how many Lens results each detected crop yields."""

import base64
import sys
from pathlib import Path

import httpx

BACKEND = "http://127.0.0.1:8000"
IMAGE = Path(r"C:\Users\amitk\AppData\Local\Temp\opencode\outfit_test\woman-fashion.jpg")
OUT = Path(r"C:\Users\amitk\AppData\Local\Temp\opencode\outfit_test\crops")
OUT.mkdir(parents=True, exist_ok=True)


def main() -> int:
    with IMAGE.open("rb") as handle:
        data = handle.read()

    detect = httpx.post(
        f"{BACKEND}/api/detect/image",
        files={"image": ("outfit.jpg", data, "image/jpeg")},
        timeout=120,
    ).json()

    for det in detect["detections"]:
        crop_bytes = base64.b64decode(det["crop"].split(",", 1)[1])
        crop_path = OUT / f"{det['id']}.jpg"
        crop_path.write_bytes(crop_bytes)

        search = httpx.post(
            f"{BACKEND}/api/search/image",
            files={"image": (crop_path.name, crop_bytes, "image/jpeg")},
            data={"mode": "prioritize_india", "country": "in"},
            timeout=90,
        )
        body = search.json()
        if not body.get("success"):
            print(f"{det['id']}: SEARCH FAIL {search.status_code} {body.get('error')}")
            continue
        print(
            f"{det['id']:34} crop={len(crop_bytes):>7}B "
            f"total={body['total_results']:>3} indian={body['indian_results']:>3} "
            f"cached={body['cached']} raw_keys={list((body.get('raw') or {}).keys())}"
        )

    return 0


if __name__ == "__main__":
    sys.exit(main())
