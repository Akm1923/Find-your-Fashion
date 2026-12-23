"""Normalization, marketplace detection, deduplication and search-mode handling."""

from __future__ import annotations

import re
from urllib.parse import parse_qs, parse_qsl, urlencode, urlparse, urlunparse

INDIAN_MARKETPLACES = {
    "amazon.in": "Amazon India",
    "flipkart.com": "Flipkart",
    "meesho.com": "Meesho",
    "myntra.com": "Myntra",
    "ajio.com": "AJIO",
    "tatacliq.com": "Tata CLiQ",
    "snapdeal.com": "Snapdeal",
    "nykaa.com": "Nykaa",
    "croma.com": "Croma",
    "reliancedigital.in": "Reliance Digital",
    "firstcry.com": "FirstCry",
    "indiamart.com": "IndiaMART",
    "shopclues.com": "ShopClues",
    "jiomart.com": "JioMart",
    "bigbasket.com": "BigBasket",
    "dmart.in": "DMart",
    "westside.com": "Westside",
    "bata.in": "Bata",
    "decathlon.in": "Decathlon India",
    "lenskart.com": "Lenskart",
    "boat-lifestyle.com": "boAt Lifestyle",
    "culturecart.com": "Culture Cart",
    "instamart.in": "Instamart",
    "zeptonow.com": "Zepto",
    "blinkit.com": "Blinkit",
    "jiomart.com": "JioMart",
}

# Subdomains that host editorial/help content rather than product listings.
NON_LISTING_SUBDOMAINS = {
    "support", "blog", "blogs", "help", "careers", "investors", "media",
    "community", "news", "press", "editorial", "partners", "affiliate",
}

# Flipkart/Amazon style language mirrors: /hi/..., /en/...
LANGUAGE_PREFIXES = {
    "hi", "en", "ta", "te", "bn", "mr", "kn", "ml", "gu", "pa", "ur", "or", "as",
}

# Domains that never host an individual product listing.
NON_PRODUCT_DOMAINS = {
    # Stock photography / free media
    "shutterstock.com", "gettyimages.com", "istockphoto.com", "alamy.com",
    "dreamstime.com", "stock.adobe.com", "adobe.com", "unsplash.com",
    "pexels.com", "pixabay.com", "freepik.com", "123rf.com", "depositphotos.com",
    # Social / UGC / video
    "facebook.com", "instagram.com", "twitter.com", "x.com", "tiktok.com",
    "pinterest.com", "reddit.com", "linkedin.com", "quora.com", "youtube.com",
    "snapchat.com", "threads.net", "tumblr.com",
    # News / blogs / editorial
    "wikipedia.org", "medium.com", "blogspot.com", "wordpress.com",
    "timesofindia.com", "ndtv.com", "indianexpress.com", "hindustantimes.com",
    "news18.com", "abplive.com", "aajtak.in", "indiatoday.in", "zeenews.india.com",
    "jagran.com", "navbharattimes.indiatimes.com", "bbc.com", "bbc.co.uk",
    "cnn.com", "reuters.com", "theguardian.com", "forbes.com", "business-standard.com",
    "livemint.com", "economictimes.indiatimes.com", "cnbc.com", "techcrunch.com",
    "theverge.com", "wired.com", "gizmodo.com", "91mobiles.com", "gadgets360.com",
    # Ads / link shorteners / search pages
    "doubleclick.net", "googleadservices.com", "adservice.google.com",
    "bit.ly", "tinyurl.com", "goo.gl", "t.co", "cutt.ly", "googletagmanager.com",
    # Reviews / aggregators that are not listings
    "pricejugaad.com", "pricebefore.com", "smartprix.com", "pricee.com",
    "trustpilot.com", "sitejabber.com", "redditstatic.com",
}

# Path segments that indicate a non-listing page (category, search, account, ...).
HARD_NON_PRODUCT_PATHS = {
    "search", "cart", "checkout", "account", "login", "signin",
    "signup", "register", "wishlist", "blog", "blogs", "news", "press",
    "category", "categories", "categorylist", "collection", "collections",
    "storelocator", "menu", "help", "support", "contact", "about",
    "careers", "policy", "policies", "terms", "privacy", "faq", "index",
    "home", "landing", "sitemap", "feed", "tag", "tags", "author", "authors",
    "video", "videos", "playlist", "apps", "app", "download", "watch",
    "article", "articles", "kb", "knowledgebase", "knowledge-base",
    "how-to", "guides", "guide", "tutorial", "clp",
}

# Only rejected when they are the final segment (a bare category/section page).
SOFT_NON_PRODUCT_PATHS = {
    "shop", "stores", "store", "storefront", "deals", "offers", "deal",
    "offer", "sale", "sales", "s", "q", "c", "list", "listing", "listings",
}

# Rejected only when they open the path (site search / category hubs).
FIRST_SEGMENT_NON_PRODUCT = {"s", "search", "q", "clp", "c", "category", "categories", "collections"}

TRACKING_PARAMS = {
    "fbclid", "gclid", "dclid", "msclkid", "yclid", "twclid", "igshid",
    "mc_cid", "mc_eid", "_ga", "_gl", "ref", "ref_", "refsrc", "spm",
    "ved", "ei", "source", "sourceid", "cmpid", "cm_mmc", "mkt_tok",
    "trk", "trkCampaign", "share", "sharedid", "sharedLink", "socialToken",
}

# Marketplace-specific listing identifiers: identical id => same listing page.
IDENTITY_PATTERNS = (
    ("flipkart.com", re.compile(r"/p/(itm[0-9a-z]+)", re.I)),
    ("amazon.in", re.compile(r"/(?:dp|gp/product|gp/aw-d)/([a-z0-9]{10})(?:/|$)", re.I)),
    ("amazon.com", re.compile(r"/(?:dp|gp/product|gp/aw-d)/([a-z0-9]{10})(?:/|$)", re.I)),
    ("myntra.com", re.compile(r"/(\d{7,9})(?:/|$)")),
    ("tatacliq.com", re.compile(r"/p-(mp\d+)")),
    ("ajio.com", re.compile(r"/p/(\d{6,12})")),
    ("nykaa.com", re.compile(r"/p/(\d+)")),
)

PRICE_SYMBOL_CURRENCIES = {
    "₹": "INR",
    "$": "USD",
    "€": "EUR",
    "£": "GBP",
    "¥": "JPY",
    "AED": "AED",
    "د.إ": "AED",
}

TRUE_VALUES = {"in stock", "yes", "true", "available", "instock", "true"}
FALSE_VALUES = {"out of stock", "no", "false", "unavailable", "sold out", "outofstock"}


def identify_marketplace(url: str | None) -> str | None:
    """Return the marketplace label for a product URL using hostname matching."""
    hostname = (urlparse(url or "").hostname or "").lower()
    if not hostname:
        return None

    labels = hostname.split(".")
    if any(label in NON_LISTING_SUBDOMAINS for label in labels[:-2]):
        return None

    for domain, name in INDIAN_MARKETPLACES.items():
        if hostname == domain or hostname.endswith("." + domain):
            return name
    return None


def is_non_product_url(url: str | None) -> bool:
    """True when the URL clearly cannot be an individual product listing."""
    if not url:
        return True

    parsed = urlparse(url)
    if parsed.scheme not in ("http", "https"):
        return True

    hostname = (parsed.hostname or "").lower()
    if not hostname:
        return True

    for domain in NON_PRODUCT_DOMAINS:
        if hostname == domain or hostname.endswith("." + domain):
            return True

    segments = [segment for segment in parsed.path.split("/") if segment]
    if not segments:
        return True  # homepage

    lowered = [segment.strip().lower() for segment in segments]

    if lowered[0] in FIRST_SEGMENT_NON_PRODUCT:
        return True
    if lowered[-1] in SOFT_NON_PRODUCT_PATHS:
        return True

    for clean in lowered:
        if clean in HARD_NON_PRODUCT_PATHS:
            return True
        if clean.startswith("search") or clean.startswith("category"):
            return True

    lowered_path = parsed.path.lower()
    if lowered_path.endswith((".pdf", ".mp4", ".mp3", ".zip", ".exe", ".doc", ".docx")):
        return True

    return False


def canonical_url(url: str) -> str:
    """Normalize a URL for deduplication while keeping meaningful variant params."""
    parsed = urlparse(url)
    host = (parsed.hostname or "").lower()
    if host.startswith("www."):
        host = host[4:]

    segments = [segment for segment in parsed.path.split("/") if segment]
    if len(segments) > 1 and segments[0].lower() in LANGUAGE_PREFIXES:
        segments = segments[1:]
    path = "/" + "/".join(segments) if segments else "/"
    path = path.rstrip("/") or "/"

    params = [
        (key, value)
        for key, value in parse_qsl(parsed.query, keep_blank_values=True)
        if key.lower() not in TRACKING_PARAMS and not key.lower().startswith("utm_")
    ]
    params.sort()

    query = urlencode(params, doseq=True)
    return urlunparse(("https", host, path, "", query, ""))


def product_identity(url: str | None) -> str | None:
    """Marketplace-specific listing id: same id means the same listing page."""
    if not url:
        return None
    parsed = urlparse(url)
    hostname = (parsed.hostname or "").lower()
    if not hostname:
        return None

    for domain, pattern in IDENTITY_PATTERNS:
        if hostname == domain or hostname.endswith("." + domain):
            match = pattern.search(parsed.path)
            if match:
                return f"{domain}:{match.group(1).lower()}"
    return None


def _variant_token(url: str) -> str:
    """Variant discriminator (colour/size) when the URL carries one."""
    query = parse_qs(urlparse(url or "").query)
    for name in ("pid", "skuId", "sku", "variant"):
        values = query.get(name)
        if values and values[0]:
            return f"{name}={values[0]}"
    return ""


def _parse_price(item: dict) -> tuple[float | None, str | None]:
    raw_price = item.get("price")
    currency = item.get("currency")

    if isinstance(raw_price, dict):
        currency = raw_price.get("currency") or currency
        raw_price = raw_price.get("value")

    if raw_price is None:
        raw_price = item.get("extracted_price")

    price: float | None = None
    if isinstance(raw_price, (int, float)) and not isinstance(raw_price, bool):
        price = float(raw_price)
    elif isinstance(raw_price, str):
        match = re.search(r"(\d[\d,\s]*(?:\.\d+)?)", raw_price)
        if match:
            try:
                price = float(match.group(1).replace(",", "").replace(" ", ""))
            except ValueError:
                price = None
        if currency is None:
            for symbol, code in PRICE_SYMBOL_CURRENCIES.items():
                if symbol in raw_price:
                    currency = code
                    break

    if isinstance(currency, str) and not currency.strip():
        currency = None

    return price, currency


def _parse_stock(value) -> bool | None:
    if isinstance(value, bool):
        return value
    if isinstance(value, str):
        cleaned = value.strip().lower()
        if cleaned in TRUE_VALUES:
            return True
        if cleaned in FALSE_VALUES:
            return False
    return None


def normalize_results(data: dict, provider: str) -> list[dict]:
    """Convert a provider response into the internal product schema."""
    key = "visual_matches" if provider == "serpapi" else "organic"
    items = data.get(key) or []

    products: list[dict] = []
    for item in items:
        if not isinstance(item, dict):
            continue

        product_url = item.get("link") or item.get("product_url") or item.get("url")
        if not product_url:
            continue

        price, currency = _parse_price(item)

        products.append(
            {
                "title": item.get("title") or item.get("name") or "Untitled product",
                "source": item.get("source") or item.get("website") or "",
                "product_url": product_url,
                "image_url": item.get("imageUrl") or item.get("image") or None,
                "thumbnail_url": item.get("thumbnailUrl") or item.get("thumbnail") or None,
                "price": price,
                "currency": currency,
                "in_stock": _parse_stock(
                    item.get("in_stock", item.get("availability", item.get("stock")))
                ),
                "is_indian_marketplace": False,
            }
        )

    return products


def filter_products(products: list[dict], mode: str, max_results: int = 60) -> list[dict]:
    """Drop junk/duplicate listings, label Indian marketplaces and apply the mode."""
    filtered: list[dict] = []
    seen_keys: set[str] = set()
    seen_variants: dict[str, set[str]] = {}

    for product in products:
        url = product.get("product_url")
        if is_non_product_url(url):
            continue

        key = canonical_url(url)
        if key in seen_keys:
            continue

        identity = product_identity(url)
        if identity:
            bucket = seen_variants.setdefault(identity, set())
            variant = _variant_token(url)
            # Same listing already shown (canonical page or this exact variant).
            if "" in bucket or variant in bucket or (not variant and bucket):
                continue
            bucket.add(variant)

        seen_keys.add(key)

        marketplace = identify_marketplace(url)
        if marketplace:
            product["source"] = marketplace
            product["is_indian_marketplace"] = True
        else:
            product["is_indian_marketplace"] = False

        product["product_url"] = url
        filtered.append(product)

    if mode == "indian_only":
        results = [p for p in filtered if p["is_indian_marketplace"]]
    elif mode == "prioritize_india":
        indian = [p for p in filtered if p["is_indian_marketplace"]]
        others = [p for p in filtered if not p["is_indian_marketplace"]]
        results = indian + others
    else:
        results = filtered

    return results[:max_results]


def build_stats(products: list[dict]) -> tuple[int, dict[str, int]]:
    indian_results = sum(1 for p in products if p["is_indian_marketplace"])
    counts: dict[str, int] = {}
    for product in products:
        if product["is_indian_marketplace"]:
            name = product["source"] or "Other Stores"
            counts[name] = counts.get(name, 0) + 1
    return indian_results, dict(sorted(counts.items(), key=lambda kv: (-kv[1], kv[0])))
