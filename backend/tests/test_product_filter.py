"""Unit tests for marketplace detection, deduplication and search modes."""

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from services.product_filter import (  # noqa: E402
    build_stats,
    canonical_url,
    filter_products,
    identify_marketplace,
    is_non_product_url,
    normalize_results,
)


def _product(url: str, title: str = "Item") -> dict:
    return {
        "title": title,
        "source": "raw",
        "product_url": url,
        "image_url": "https://cdn.example.com/img.jpg",
        "thumbnail_url": "https://cdn.example.com/t.jpg",
        "price": None,
        "currency": None,
        "in_stock": None,
        "is_indian_marketplace": False,
    }


def test_identify_marketplace_matches_subdomains():
    assert identify_marketplace("https://www.amazon.in/dp/B08XYZ") == "Amazon India"
    assert identify_marketplace("https://www.flipkart.com/p/abc") == "Flipkart"
    assert identify_marketplace("https://m.meesho.com/abc") == "Meesho"
    assert identify_marketplace("https://www.amazon.com/dp/B08") is None
    assert identify_marketplace("https://example-amazon.in/dp") is None


def test_non_product_urls_are_rejected():
    assert is_non_product_url("https://www.pinterest.com/pin/123")
    assert is_non_product_url("https://www.instagram.com/p/abc")
    assert is_non_product_url("https://www.shutterstock.com/image-photo/x")
    assert is_non_product_url("https://www.flipkart.com/")
    assert is_non_product_url("https://www.flipkart.com/search?q=shoes")
    assert is_non_product_url("https://www.nykaa.com/blog/makeup")
    assert is_non_product_url("https://www.nordstrom.com/s/ray-ban-sunglasses/4877812")
    assert is_non_product_url("https://www.amazon.in/gp/clp/B08")
    assert is_non_product_url("https://www.croma.com/deals")
    assert is_non_product_url("not-a-url")
    # Real listing pages must survive, including /shop/<slug> style paths.
    assert not is_non_product_url("https://www.flipkart.com/redmi-note-13/p/itmabc123")
    assert not is_non_product_url("https://btgod.co/shop/saint-runner-sneaker")
    assert not is_non_product_url("https://www.macys.com/shop/product/ray-ban-2489096")
    assert not is_non_product_url("https://www.amazon.in/dp/B08XYZ")


def test_canonical_url_drops_tracking_keeps_variants():
    a = "https://www.amazon.in/Product/dp/B08?utm_source=google&pid=ABC123"
    b = "https://AMAZON.in/Product/dp/B08?pid=ABC123&fbclid=xyz"
    assert canonical_url(a) == canonical_url(b)
    assert "pid=ABC123" in canonical_url(a)
    assert "utm_source" not in canonical_url(a)


def test_filter_products_dedupes_labels_and_orders():
    products = [
        _product("https://www.amazon.in/dp/B01?utm_source=x", "A"),
        _product("https://www.amazon.in/dp/B01", "A duplicate"),
        _product("https://www.flipkart.com/item/p/itm1", "B"),
        _product("https://www.etsy.com/listing/123", "C"),
        _product("https://www.instagram.com/p/xyz", "junk"),
    ]

    india_first = filter_products(products, "prioritize_india")
    assert [p["title"] for p in india_first] == ["A", "B", "C"]
    assert india_first[0]["source"] == "Amazon India"
    assert india_first[0]["is_indian_marketplace"] is True
    assert india_first[2]["is_indian_marketplace"] is False

    indian_only = filter_products(products, "indian_only")
    assert len(indian_only) == 2
    assert all(p["is_indian_marketplace"] for p in indian_only)

    everything = filter_products(products, "all")
    assert len(everything) == 3


def test_build_stats_counts_marketplaces():
    products = filter_products(
        [
            _product("https://www.amazon.in/dp/B01"),
            _product("https://www.amazon.in/dp/B02"),
            _product("https://www.myntra.com/x/123"),
            _product("https://www.etsy.com/listing/9"),
        ],
        "all",
    )
    indian, counts = build_stats(products)
    assert indian == 3
    assert counts == {"Amazon India": 2, "Myntra": 1}


def test_normalize_serper_and_serpapi_shapes():
    serper = normalize_results(
        {
            "organic": [
                {
                    "title": "Running shoes",
                    "source": "Amazon India",
                    "link": "https://www.amazon.in/dp/B09",
                    "imageUrl": "https://img/1.jpg",
                    "thumbnailUrl": "https://img/1t.jpg",
                    "price": {"value": 2999, "currency": "INR"},
                    "in_stock": True,
                }
            ]
        },
        "serper",
    )
    assert serper[0]["price"] == 2999
    assert serper[0]["currency"] == "INR"
    assert serper[0]["in_stock"] is True

    serpapi = normalize_results(
        {
            "visual_matches": [
                {
                    "title": "Shirt",
                    "link": "https://www.myntra.com/shirt/1",
                    "image": "https://img/2.jpg",
                    "thumbnail": "https://img/2t.jpg",
                    "price": {"value": "1,299", "currency": "INR"},
                }
            ]
        },
        "serpapi",
    )
    assert serpapi[0]["image_url"] == "https://img/2.jpg"
    assert serpapi[0]["price"] == 1299


def test_missing_price_stays_none():
    products = normalize_results(
        {"organic": [{"title": "No price", "link": "https://www.flipkart.com/item/p/x"}]},
        "serper",
    )
    assert products[0]["price"] is None
    assert products[0]["currency"] is None
    assert products[0]["in_stock"] is None


def test_language_mirrors_and_asin_duplicates_are_removed():
    products = [
        _product("https://www.flipkart.com/boat-airdopes/p/itm441116d221f76", "A"),
        _product(
            "https://www.flipkart.com/hi/boat-airdopes/p/itm441116d221f76"
            "?pid=ACCHGG7NWSM4KFQA&lid=LST123&otracker=abc",
            "A mirror",
        ),
        _product("https://www.amazon.in/boAt-Airdopes/dp/B0F8BVH36Y", "Amazon"),
        _product("https://www.amazon.in/boAt-Airdopes/dp/B0F8BVH36Y?tag=aff-20", "Amazon dup"),
        _product("https://www.amazon.in/boAt-Airdopes/dp/B0F8BVH99Z", "Different ASIN"),
    ]
    results = filter_products(products, "all")
    titles = [p["title"] for p in results]
    assert titles == ["A", "Amazon", "Different ASIN"]
    assert all("/hi/" not in p["product_url"] for p in results)


def test_support_articles_and_editorial_subdomains_are_not_listings():
    assert is_non_product_url(
        "https://support.boat-lifestyle.com/articles/airdopes-true-wireless/68dcdb4aff0bf"
    )
    assert identify_marketplace(
        "https://support.boat-lifestyle.com/articles/airdopes-true-wireless/68dcdb4aff0bf"
    ) is None
    assert identify_marketplace("https://blog.flipkart.com/some-post") is None
    assert identify_marketplace("https://www.flipkart.com/boat/p/itm441116d221f76") == "Flipkart"


def test_real_indian_product_urls_are_kept():
    urls = [
        "https://www.flipkart.com/boat-airdopes/p/itm441116d221f76",
        "https://www.amazon.in/boAt-Airdopes-141-Streaming-Bluetooth/dp/B0F8BVH36Y",
        "https://www.tatacliq.com/boat-airdopes-148/p-mp000000028487662",
        "https://www.indiamart.com/proddetail/boat-airdopes-141-2858764758130.html",
        "https://www.myntra.com/kurtas/fabindia/comfort-fit/28169154/buy",
        "https://www.boat-lifestyle.com/products/airdopes-141-gen2-wireless-earbuds",
    ]
    for url in urls:
        assert not is_non_product_url(url), url
        assert identify_marketplace(url) is not None, url
