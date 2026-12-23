"""End-to-end local-photo test: Pillow -> Cloudinary -> Serper Lens -> cleanup."""

import sys

import httpx

BACKEND = "http://127.0.0.1:8000"

# A real product photo, fetched to simulate a camera shot on the device.
PHOTO_URL = (
    "https://rukmini1.flixcart.com/image/1500/1500/xif0q/headphone/m/e/a/"
    "-original-imahpsh48gghzm7h.jpeg?q=70"
)


def main() -> int:
    health = httpx.get(f"{BACKEND}/api/health", timeout=10).json()
    print("health:", health)
    if not health.get("image_hosting_configured"):
        print("FAIL: Cloudinary not configured")
        return 1
    if not health.get("credentials_configured"):
        print("FAIL: search provider not configured")
        return 1

    photo = httpx.get(PHOTO_URL, timeout=30).content
    print(f"downloaded photo: {len(photo) // 1024} KB")

    first = httpx.post(
        f"{BACKEND}/api/search/image",
        files={"image": ("camera-photo.jpg", photo, "image/jpeg")},
        data={"mode": "prioritize_india", "country": "in"},
        timeout=120,
    )
    data = first.json()
    if first.status_code != 200 or not data.get("success"):
        print(f"FAIL upload search: {first.status_code} {data.get('error')}")
        return 1

    print(
        f"\nlocal photo search: total={data['total_results']} "
        f"indian={data['indian_results']} ms={data['search_time_ms']} "
        f"counts={data['marketplace_counts']} cached={data['cached']}"
    )
    for product in data["products"][:5]:
        print(
            f"  [{'IN' if product['is_indian_marketplace'] else '--'}] "
            f"{product['source']!r:18} {str(product['title'])[:48]!r}"
        )
        print(f"       {product['product_url'][:100]}")

    assert data["total_results"] > 0, "no results for local photo"
    assert all(p["product_url"].startswith("http") for p in data["products"])

    # Second identical upload must hit the image-hash cache (no new credits).
    again = httpx.post(
        f"{BACKEND}/api/search/image",
        files={"image": ("camera-photo.jpg", photo, "image/jpeg")},
        data={"mode": "prioritize_india", "country": "in"},
        timeout=120,
    ).json()
    print(f"\nrepeat upload cached={again.get('cached')} total={again.get('total_results')}")
    if not again.get("cached"):
        print("FAIL: expected cache hit for identical image")
        return 1

    # Broken inputs must be rejected before any provider call.
    bad = httpx.post(
        f"{BACKEND}/api/search/image",
        files={"image": ("notes.txt", b"hello", "text/plain")},
        data={"mode": "all"},
        timeout=30,
    )
    print("text file upload:", bad.status_code, bad.json().get("error"))
    assert bad.status_code == 422

    print("\nRESULT: ALL PASS")
    return 0


if __name__ == "__main__":
    sys.exit(main())
