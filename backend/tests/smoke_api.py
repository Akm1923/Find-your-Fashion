"""Smoke test against the running backend + frontend dev servers."""

import io
import sys

import httpx
from PIL import Image

BACKEND = "http://127.0.0.1:8000"
FRONTEND = "http://127.0.0.1:5173"


def check(label, ok, detail=""):
    print(f"[{'PASS' if ok else 'FAIL'}] {label} {detail}")
    return ok


def main() -> int:
    ok = True

    try:
        health = httpx.get(f"{BACKEND}/api/health", timeout=10)
        body = health.json()
        ok &= check("backend /api/health", health.status_code == 200 and body.get("status") == "ok", str(body))
    except Exception as exc:  # noqa: BLE001
        ok &= check("backend /api/health", False, str(exc))
        return 1

    try:
        page = httpx.get(FRONTEND, timeout=10, follow_redirects=True)
        ok &= check("frontend dev server", page.status_code == 200 and "VisualFind" in page.text)
    except Exception as exc:  # noqa: BLE001
        ok &= check("frontend dev server", False, str(exc))

    # URL search: either a real provider response or a clear configuration error.
    try:
        response = httpx.post(
            f"{BACKEND}/api/search/url",
            json={"url": "https://images.unsplash.com/photo-1542291026-7eec264c27ff", "mode": "all"},
            timeout=90,
        )
        data = response.json()
        if response.status_code == 200 and data.get("success"):
            ok &= check(
                "url search returns products",
                data.get("total_results", 0) > 0,
                f"total={data.get('total_results')} indian={data.get('indian_results')} ms={data.get('search_time_ms')}",
            )
        else:
            ok &= check(
                "url search returns clear error",
                response.status_code in (400, 401, 402, 429) and bool(data.get("error")),
                f"status={response.status_code} error={data.get('error')}",
            )
    except Exception as exc:  # noqa: BLE001
        ok &= check("url search", False, str(exc))

    # Local image upload path: validation + processing must work without keys.
    buffer = io.BytesIO()
    Image.new("RGB", (400, 300), (30, 60, 160)).save(buffer, format="JPEG")
    try:
        response = httpx.post(
            f"{BACKEND}/api/search/image",
            files={"image": ("test.jpg", buffer.getvalue(), "image/jpeg")},
            data={"mode": "prioritize_india"},
            timeout=90,
        )
        data = response.json()
        accepted = response.status_code == 200 or bool(data.get("error"))
        ok &= check(
            "image upload endpoint responds",
            accepted,
            f"status={response.status_code} error={data.get('error')}",
        )
    except Exception as exc:  # noqa: BLE001
        ok &= check("image upload endpoint", False, str(exc))

    # Rejections that must never reach the provider.
    for label, payload, expected in [
        ("invalid image rejected", {"mode": "all"}, 422),
        ("localhost URL blocked", {"url": "http://127.0.0.1:8000/api/health", "mode": "all"}, 400),
        ("private URL blocked", {"url": "http://10.0.0.5/img.jpg", "mode": "all"}, 400),
        ("unknown mode rejected", {"url": "https://example.com/a.jpg", "mode": "bogus"}, 400),
    ]:
        try:
            if "invalid image" in label:
                response = httpx.post(
                    f"{BACKEND}/api/search/image",
                    files={"image": ("bad.txt", b"not an image", "text/plain")},
                    data={"mode": "all"},
                    timeout=30,
                )
            else:
                response = httpx.post(f"{BACKEND}/api/search/url", json=payload, timeout=30)
            data = response.json()
            ok &= check(
                label,
                response.status_code == expected and bool(data.get("error")),
                f"status={response.status_code} error={data.get('error')}",
            )
        except Exception as exc:  # noqa: BLE001
            ok &= check(label, False, str(exc))

    print("\nRESULT:", "ALL PASS" if ok else "FAILURES PRESENT")
    return 0 if ok else 1


if __name__ == "__main__":
    sys.exit(main())
