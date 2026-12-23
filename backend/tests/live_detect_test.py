"""Live test for POST /api/detect/image."""

import sys
from pathlib import Path

import httpx

BACKEND = "http://127.0.0.1:8000"
# Repo fixture first, temp download as fallback.
IMAGE_CANDIDATES = [
    Path(__file__).resolve().parent / "assets" / "outfit-woman.jpg",
    Path(r"C:\Users\amitk\AppData\Local\Temp\opencode\outfit_test\woman-fashion.jpg"),
]
IMAGE = next((path for path in IMAGE_CANDIDATES if path.is_file()), IMAGE_CANDIDATES[0])


def main() -> int:
    health = httpx.get(f"{BACKEND}/api/health", timeout=10).json()
    print("health:", health)
    if health.get("object_detection") != "ready":
        print("FAIL: object_detection not ready")
        return 1

    with open(IMAGE, "rb") as handle:
        data = handle.read()

    response = httpx.post(
        f"{BACKEND}/api/detect/image",
        files={"image": ("outfit.jpg", data, "image/jpeg")},
        timeout=120,
    )
    body = response.json()
    if response.status_code != 200 or not body.get("success"):
        print(f"FAIL: {response.status_code} {body.get('error')}")
        return 1

    print(
        f"\ndetections={body['total_detections']} ms={body['detection_ms']} "
        f"device={body['device']} allowed={body['allowed_classes']} "
        f"annotated={len(body['annotated_image'])} chars"
    )
    for det in body["detections"]:
        print(
            f"  {det['id']:34} conf={det['confidence']:.2f} "
            f"bbox={det['bbox']} crop={len(det['crop'])} chars"
        )

    # A second call must work too (model already loaded, predict lock works).
    again = httpx.post(
        f"{BACKEND}/api/detect/image",
        files={"image": ("outfit.jpg", data, "image/jpeg")},
        timeout=120,
    ).json()
    print(f"\nsecond call: detections={again['total_detections']} ms={again['detection_ms']}")

    # Invalid input must be rejected before any model work.
    bad = httpx.post(
        f"{BACKEND}/api/detect/image",
        files={"image": ("x.txt", b"hello", "text/plain")},
        timeout=30,
    )
    print(f"invalid file: {bad.status_code} {bad.json().get('error')}")
    assert bad.status_code == 422

    print("\nRESULT: ALL PASS")
    return 0


if __name__ == "__main__":
    sys.exit(main())
