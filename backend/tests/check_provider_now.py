"""Check whether Serper currently returns results for the smoke image."""

import sys

import httpx

BACKEND = "http://127.0.0.1:8000"

IMAGES = {
    "sneaker (smoke image)": "https://images.unsplash.com/photo-1542291026-7eec264c27ff",
    "flipkart boAt": (
        "https://rukmini1.flixcart.com/image/1500/1500/xif0q/headphone/m/e/a/"
        "-original-imahpsh48gghzm7h.jpeg?q=70"
    ),
}

for label, url in IMAGES.items():
    response = httpx.post(
        f"{BACKEND}/api/search/url",
        json={"url": url, "mode": "prioritize_india", "country": "in"},
        timeout=120,
    )
    data = response.json()
    print(
        f"{label}: http={response.status_code} success={data.get('success')} "
        f"total={data.get('total_results')} indian={data.get('indian_results')} "
        f"cached={data.get('cached')} ms={data.get('search_time_ms')} "
        f"error={data.get('error')}"
    )
