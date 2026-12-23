"""Test Indian-marketplace coverage using a real Indian product image."""

import asyncio
import os
import sys
from pathlib import Path

import httpx

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from dotenv import load_dotenv  # noqa: E402

load_dotenv(Path(__file__).resolve().parents[2] / ".env")

from services.product_filter import filter_products, identify_marketplace, normalize_results  # noqa: E402

IMAGES = {
    "boat-earbuds-flipkart": (
        "https://rukmini1.flixcart.com/image/1500/1500/xif0q/headphone/m/e/a/"
        "-original-imahpsh48gghzm7h.jpeg?q=70"
    ),
}


async def call(image_url: str, gl: str) -> dict:
    headers = {"X-API-KEY": os.environ["SERPER_API_KEY"], "Content-Type": "application/json"}
    async with httpx.AsyncClient(timeout=60) as client:
        response = await client.post(
            "https://google.serper.dev/lens",
            headers=headers,
            json={"url": image_url, "gl": gl, "hl": "en"},
        )
    print("http", response.status_code)
    response.raise_for_status()
    return response.json()


async def main() -> int:
    for label, url in IMAGES.items():
        data = await call(url, "in")
        organic = data.get("organic", [])
        raw_indian = [i for i in organic if identify_marketplace(i.get("link"))]
        print(f"\n=== {label} gl=in === organic={len(organic)} indian_in_raw={len(raw_indian)}")
        print("top keys:", sorted(data.keys()))

        for mode in ("prioritize_india", "indian_only"):
            products = filter_products(normalize_results(data, "serper"), mode)
            print(f"mode={mode}: total={len(products)}")
            for product in products[:12]:
                print(
                    f"   [{'IN' if product['is_indian_marketplace'] else '--'}] "
                    f"{product['source']!r:22} {str(product['title'])[:50]!r} "
                    f"price={product['price']} {product['currency']}"
                )
                print(f"        {product['product_url']}")
        if not raw_indian:
            print("RAW SAMPLE:")
            for item in organic[:15]:
                print(f"   {item.get('source')!r:24} {str(item.get('link'))[:90]}")
    return 0


if __name__ == "__main__":
    sys.exit(asyncio.run(main()))
