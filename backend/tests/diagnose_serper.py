"""Diagnose raw Serper Lens output: Indian domains, price fields, filtering losses."""

import asyncio
import os
import sys
from pathlib import Path

import httpx

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from dotenv import load_dotenv  # noqa: E402

load_dotenv(Path(__file__).resolve().parents[2] / ".env")

from services.product_filter import (  # noqa: E402
    filter_products,
    identify_marketplace,
    is_non_product_url,
    normalize_results,
)

IMAGES = {
    "sneaker": "https://images.unsplash.com/photo-1542291026-7eec264c27ff",
    "sunglasses": "https://images.unsplash.com/photo-1572635196237-14b3f281503f",
}


async def call(image_url: str, gl: str, hl: str) -> dict:
    headers = {"X-API-KEY": os.environ["SERPER_API_KEY"], "Content-Type": "application/json"}
    async with httpx.AsyncClient(timeout=60) as client:
        response = await client.post(
            "https://google.serper.dev/lens",
            headers=headers,
            json={"url": image_url, "gl": gl, "hl": hl},
        )
    response.raise_for_status()
    return response.json()


def walk_prices(value, path="root", found=None):
    if found is None:
        found = []
    if isinstance(value, dict):
        for key, item in value.items():
            if key in ("price", "extracted_price", "currency", "in_stock", "availability"):
                found.append((f"{path}.{key}", str(item)[:60]))
            walk_prices(item, f"{path}.{key}", found)
    elif isinstance(value, list):
        for index, item in enumerate(value[:5]):
            walk_prices(item, f"{path}[{index}]", found)
    return found


async def main() -> int:
    for label, url in IMAGES.items():
        for gl, hl in (("in", "en"), ("us", "en")):
            data = await call(url, gl, hl)
            organic = data.get("organic", [])
            indian = [
                item for item in organic
                if identify_marketplace(item.get("link"))
            ]
            dropped = [
                item.get("link") for item in organic
                if not identify_marketplace(item.get("link")) and is_non_product_url(item.get("link"))
            ]
            print(f"\n=== {label} gl={gl} === organic={len(organic)} "
                  f"indian_in_raw={len(indian)} dropped_as_junk={len(dropped)}")
            print("top keys:", sorted(data.keys()))
            for item in organic[:8]:
                print(f"   {item.get('source')!r:28} {str(item.get('link'))[:80]}")
            if indian:
                print("  INDIAN HITS:")
                for item in indian[:8]:
                    print(f"   {item.get('source')!r} {item.get('title')!r} {item.get('link')}")
            if dropped:
                print("  DROPPED:", *dropped[:5], sep="\n     ")
            prices = walk_prices(data)[:10]
            print("  price-ish fields:", prices if prices else "none")

    return 0


if __name__ == "__main__":
    sys.exit(asyncio.run(main()))
