"""Live end-to-end search test against Serper.dev."""

import sys

import httpx

BACKEND = "http://127.0.0.1:8000"

# Public sample images (never published product listings).
TEST_IMAGES = {
    "sneaker": "https://images.unsplash.com/photo-1542291026-7eec264c27ff",
    "sunglasses": "https://images.unsplash.com/photo-1572635196237-14b3f281503f",
    "watch": "https://images.unsplash.com/photo-1523275335684-37898b6baf30",
}


def report(label: str, data: dict) -> None:
    print(f"\n=== {label} ===")
    print(f"provider={data.get('provider')} country={data.get('country')} mode={data.get('mode')}")
    print(
        f"total={data.get('total_results')} indian={data.get('indian_results')} "
        f"ms={data.get('search_time_ms')} cached={data.get('cached')}"
    )
    print(f"marketplace_counts={data.get('marketplace_counts')}")
    for product in data.get("products", [])[:6]:
        price = product.get("price")
        print(
            f"  - [{product.get('source')}] {str(product.get('title'))[:60]!r} "
            f"price={price} {product.get('currency')} stock={product.get('in_stock')}"
        )
        print(f"    {product.get('product_url')}")


def main() -> int:
    failures = 0

    health = httpx.get(f"{BACKEND}/api/health", timeout=10).json()
    print("health:", health)
    if not health.get("credentials_configured"):
        print("FAIL: Serper key not loaded")
        return 1

    for label, url in TEST_IMAGES.items():
        modes = ("prioritize_india", "all") if label == "sneaker" else ("prioritize_india",)
        for mode in modes:
            try:
                response = httpx.post(
                    f"{BACKEND}/api/search/url",
                    json={"url": url, "mode": mode, "country": "in", "language": "en"},
                    timeout=120,
                )
                data = response.json()
            except Exception as exc:  # noqa: BLE001
                print(f"FAIL {label}/{mode}: {exc}")
                failures += 1
                continue

            if response.status_code != 200 or not data.get("success"):
                print(f"FAIL {label}/{mode}: {response.status_code} {data.get('error')}")
                failures += 1
                continue

            report(f"{label} / {mode}", data)
            if data.get("total_results", 0) == 0:
                print("  WARN: zero results returned by the provider for this image")

    # Cache check: same image + mode again must be served from cache.
    cached = httpx.post(
        f"{BACKEND}/api/search/url",
        json={"url": TEST_IMAGES["sneaker"], "mode": "prioritize_india", "country": "in"},
        timeout=120,
    ).json()
    print("\ncache replay cached =", cached.get("cached"))
    if not cached.get("cached"):
        print("FAIL: expected cached response on repeat search")
        failures += 1

    # Local upload path without Cloudinary must fail with a clear config message.
    import io

    from PIL import Image

    buffer = io.BytesIO()
    Image.new("RGB", (640, 480), (120, 40, 200)).save(buffer, format="JPEG")
    upload = httpx.post(
        f"{BACKEND}/api/search/image",
        files={"image": ("photo.jpg", buffer.getvalue(), "image/jpeg")},
        data={"mode": "all"},
        timeout=30,
    )
    print("local upload status:", upload.status_code, upload.json().get("error"))

    print("\nRESULT:", "ALL PASS" if failures == 0 else f"{failures} FAILURES")
    return 0 if failures == 0 else 1


if __name__ == "__main__":
    sys.exit(main())
