"""End-to-end API test with a real Indian product image."""

import sys

import httpx

BACKEND = "http://127.0.0.1:8000"

FLIPKART_IMAGE = (
    "https://rukmini1.flixcart.com/image/1500/1500/xif0q/headphone/m/e/a/"
    "-original-imahpsh48gghzm7h.jpeg?q=70"
)


def main() -> int:
    health = httpx.get(f"{BACKEND}/api/health", timeout=10).json()
    print("health:", health)

    for mode in ("prioritize_india", "indian_only"):
        response = httpx.post(
            f"{BACKEND}/api/search/url",
            json={"url": FLIPKART_IMAGE, "mode": mode, "country": "in", "language": "en"},
            timeout=120,
        )
        data = response.json()
        if response.status_code != 200 or not data.get("success"):
            print(f"FAIL {mode}: {response.status_code} {data.get('error')}")
            return 1

        print(
            f"\n=== mode={mode} === total={data['total_results']} "
            f"indian={data['indian_results']} ms={data['search_time_ms']} "
            f"counts={data['marketplace_counts']}"
        )
        for product in data["products"][:8]:
            print(
                f"  [{'IN' if product['is_indian_marketplace'] else '--'}] "
                f"{product['source']!r:20} {str(product['title'])[:46]!r} "
                f"price={product['price']} stock={product['in_stock']}"
            )
            print(f"       {product['product_url'][:110]}")

        # Sanity: every product URL must be real and marketplace-labelled correctly.
        assert all(p["product_url"].startswith("http") for p in data["products"])
        if mode == "indian_only":
            assert all(p["is_indian_marketplace"] for p in data["products"]), "leak in indian_only"
            assert data["total_results"] == data["indian_results"]

    # Local upload still reports the missing secret clearly (until it is configured).
    import io

    from PIL import Image

    buffer = io.BytesIO()
    Image.new("RGB", (800, 800), (20, 90, 200)).save(buffer, format="JPEG")
    upload = httpx.post(
        f"{BACKEND}/api/search/image",
        files={"image": ("photo.jpg", buffer.getvalue(), "image/jpeg")},
        data={"mode": "prioritize_india"},
        timeout=30,
    )
    print("\nlocal upload:", upload.status_code, upload.json().get("error"))

    print("\nRESULT: ALL PASS")
    return 0


if __name__ == "__main__":
    sys.exit(main())
