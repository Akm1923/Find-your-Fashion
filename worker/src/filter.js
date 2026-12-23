/**
 * Normalization, marketplace detection, deduplication and search-mode handling.
 * Direct port of backend/services/product_filter.py — keep behaviour identical.
 */

export const INDIAN_MARKETPLACES = {
  'amazon.in': 'Amazon India',
  'flipkart.com': 'Flipkart',
  'meesho.com': 'Meesho',
  'myntra.com': 'Myntra',
  'ajio.com': 'AJIO',
  'tatacliq.com': 'Tata CLiQ',
  'snapdeal.com': 'Snapdeal',
  'nykaa.com': 'Nykaa',
  'croma.com': 'Croma',
  'reliancedigital.in': 'Reliance Digital',
  'firstcry.com': 'FirstCry',
  'indiamart.com': 'IndiaMART',
  'shopclues.com': 'ShopClues',
  'jiomart.com': 'JioMart',
  'bigbasket.com': 'BigBasket',
  'dmart.in': 'DMart',
  'westside.com': 'Westside',
  'bata.in': 'Bata',
  'decathlon.in': 'Decathlon India',
  'lenskart.com': 'Lenskart',
  'boat-lifestyle.com': 'boAt Lifestyle',
  'culturecart.com': 'Culture Cart',
  'instamart.in': 'Instamart',
  'zeptonow.com': 'Zepto',
  'blinkit.com': 'Blinkit',
};

// Subdomains that host editorial/help content rather than product listings.
const NON_LISTING_SUBDOMAINS = new Set([
  'support', 'blog', 'blogs', 'help', 'careers', 'investors', 'media',
  'community', 'news', 'press', 'editorial', 'partners', 'affiliate',
]);

// Flipkart/Amazon style language mirrors: /hi/..., /en/...
const LANGUAGE_PREFIXES = new Set([
  'hi', 'en', 'ta', 'te', 'bn', 'mr', 'kn', 'ml', 'gu', 'pa', 'ur', 'or', 'as',
]);

// Domains that never host an individual product listing.
const NON_PRODUCT_DOMAINS = new Set([
  // Stock photography / free media
  'shutterstock.com', 'gettyimages.com', 'istockphoto.com', 'alamy.com',
  'dreamstime.com', 'stock.adobe.com', 'adobe.com', 'unsplash.com',
  'pexels.com', 'pixabay.com', 'freepik.com', '123rf.com', 'depositphotos.com',
  // Social / UGC / video
  'facebook.com', 'instagram.com', 'twitter.com', 'x.com', 'tiktok.com',
  'pinterest.com', 'reddit.com', 'linkedin.com', 'quora.com', 'youtube.com',
  'snapchat.com', 'threads.net', 'tumblr.com',
  // News / blogs / editorial
  'wikipedia.org', 'medium.com', 'blogspot.com', 'wordpress.com',
  'timesofindia.com', 'ndtv.com', 'indianexpress.com', 'hindustantimes.com',
  'news18.com', 'abplive.com', 'aajtak.in', 'indiatoday.in', 'zeenews.india.com',
  'jagran.com', 'navbharattimes.indiatimes.com', 'bbc.com', 'bbc.co.uk',
  'cnn.com', 'reuters.com', 'theguardian.com', 'forbes.com', 'business-standard.com',
  'livemint.com', 'economictimes.indiatimes.com', 'cnbc.com', 'techcrunch.com',
  'theverge.com', 'wired.com', 'gizmodo.com', '91mobiles.com', 'gadgets360.com',
  // Ads / link shorteners / search pages
  'doubleclick.net', 'googleadservices.com', 'adservice.google.com',
  'bit.ly', 'tinyurl.com', 'goo.gl', 't.co', 'cutt.ly', 'googletagmanager.com',
  // Reviews / aggregators that are not listings
  'pricejugaad.com', 'pricebefore.com', 'smartprix.com', 'pricee.com',
  'trustpilot.com', 'sitejabber.com', 'redditstatic.com',
]);

// Path segments that indicate a non-listing page (category, search, account, ...).
const HARD_NON_PRODUCT_PATHS = new Set([
  'search', 'cart', 'checkout', 'account', 'login', 'signin',
  'signup', 'register', 'wishlist', 'blog', 'blogs', 'news', 'press',
  'category', 'categories', 'categorylist', 'collection', 'collections',
  'storelocator', 'menu', 'help', 'support', 'contact', 'about',
  'careers', 'policy', 'policies', 'terms', 'privacy', 'faq', 'index',
  'home', 'landing', 'sitemap', 'feed', 'tag', 'tags', 'author', 'authors',
  'video', 'videos', 'playlist', 'apps', 'app', 'download', 'watch',
  'article', 'articles', 'kb', 'knowledgebase', 'knowledge-base',
  'how-to', 'guides', 'guide', 'tutorial', 'clp',
]);

// Only rejected when they are the final segment (a bare category/section page).
const SOFT_NON_PRODUCT_PATHS = new Set([
  'shop', 'stores', 'store', 'storefront', 'deals', 'offers', 'deal',
  'offer', 'sale', 'sales', 's', 'q', 'c', 'list', 'listing', 'listings',
]);

// Rejected only when they open the path (site search / category hubs).
const FIRST_SEGMENT_NON_PRODUCT = new Set([
  's', 'search', 'q', 'clp', 'c', 'category', 'categories', 'collections',
]);

const TRACKING_PARAMS = new Set([
  'fbclid', 'gclid', 'dclid', 'msclkid', 'yclid', 'twclid', 'igshid',
  'mc_cid', 'mc_eid', '_ga', '_gl', 'ref', 'ref_', 'refsrc', 'spm',
  'ved', 'ei', 'source', 'sourceid', 'cmpid', 'cm_mmc', 'mkt_tok',
  'trk', 'trkCampaign', 'share', 'sharedid', 'sharedLink', 'socialToken',
]);

// Marketplace-specific listing identifiers: identical id => same listing page.
const IDENTITY_PATTERNS = [
  ['flipkart.com', /\/p\/(itm[0-9a-z]+)/i],
  ['amazon.in', /\/(?:dp|gp\/product|gp\/aw-d)\/([a-z0-9]{10})(?:\/|$)/i],
  ['amazon.com', /\/(?:dp|gp\/product|gp\/aw-d)\/([a-z0-9]{10})(?:\/|$)/i],
  ['myntra.com', /\/(\d{7,9})(?:\/|$)/],
  ['tatacliq.com', /\/p-(mp\d+)/],
  ['ajio.com', /\/p\/(\d{6,12})/],
  ['nykaa.com', /\/p\/(\d+)/],
];

const PRICE_SYMBOL_CURRENCIES = [
  ['₹', 'INR'],
  ['$', 'USD'],
  ['€', 'EUR'],
  ['£', 'GBP'],
  ['¥', 'JPY'],
  ['AED', 'AED'],
  ['د.إ', 'AED'],
];

const TRUE_VALUES = new Set(['in stock', 'yes', 'true', 'available', 'instock']);
const FALSE_VALUES = new Set(['out of stock', 'no', 'false', 'unavailable', 'sold out', 'outofstock']);

/** Parse a URL the way Python's urlparse does: never throws. */
function parseUrl(url) {
  try {
    return new URL(url);
  } catch {
    return null;
  }
}

/** Return the marketplace label for a product URL using hostname matching. */
export function identifyMarketplace(url) {
  const parsed = parseUrl(url || '');
  const hostname = parsed ? parsed.hostname.toLowerCase() : '';
  if (!hostname) return null;

  const labels = hostname.split('.');
  for (const label of labels.slice(0, -2)) {
    if (NON_LISTING_SUBDOMAINS.has(label)) return null;
  }

  for (const [domain, name] of Object.entries(INDIAN_MARKETPLACES)) {
    if (hostname === domain || hostname.endsWith('.' + domain)) return name;
  }
  return null;
}

/** True when the URL clearly cannot be an individual product listing. */
export function isNonProductUrl(url) {
  if (!url) return true;

  const parsed = parseUrl(url);
  if (!parsed) return true;
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return true;

  const hostname = parsed.hostname.toLowerCase();
  if (!hostname) return true;

  for (const domain of NON_PRODUCT_DOMAINS) {
    if (hostname === domain || hostname.endsWith('.' + domain)) return true;
  }

  const segments = parsed.pathname.split('/').filter(Boolean);
  if (!segments.length) return true; // homepage

  const lowered = segments.map((segment) => segment.trim().toLowerCase());

  if (FIRST_SEGMENT_NON_PRODUCT.has(lowered[0])) return true;
  if (SOFT_NON_PRODUCT_PATHS.has(lowered[lowered.length - 1])) return true;

  for (const clean of lowered) {
    if (HARD_NON_PRODUCT_PATHS.has(clean)) return true;
    if (clean.startsWith('search') || clean.startsWith('category')) return true;
  }

  const loweredPath = parsed.pathname.toLowerCase();
  if (/\.(pdf|mp4|mp3|zip|exe|doc|docx)$/.test(loweredPath)) return true;

  return false;
}

/** Normalize a URL for deduplication while keeping meaningful variant params. */
export function canonicalUrl(url) {
  const parsed = parseUrl(url);
  if (!parsed) return String(url);

  let host = parsed.hostname.toLowerCase();
  if (host.startsWith('www.')) host = host.slice(4);

  let segments = parsed.pathname.split('/').filter(Boolean);
  if (segments.length > 1 && LANGUAGE_PREFIXES.has(segments[0].toLowerCase())) {
    segments = segments.slice(1);
  }
  let path = segments.length ? '/' + segments.join('/') : '/';
  if (path.length > 1 && path.endsWith('/')) path = path.slice(0, -1) || '/';

  const params = [...parsed.searchParams.entries()].filter(([key]) => {
    const lower = key.toLowerCase();
    return !TRACKING_PARAMS.has(lower) && !lower.startsWith('utm_');
  });
  params.sort((a, b) => {
    if (a[0] !== b[0]) return a[0] < b[0] ? -1 : 1;
    if (a[1] !== b[1]) return a[1] < b[1] ? -1 : 1;
    return 0;
  });

  const query = new URLSearchParams(params).toString();
  return `https://${host}${path}${query ? '?' + query : ''}`;
}

/** Marketplace-specific listing id: same id means the same listing page. */
export function productIdentity(url) {
  if (!url) return null;
  const parsed = parseUrl(url);
  if (!parsed) return null;
  const hostname = parsed.hostname.toLowerCase();
  if (!hostname) return null;

  for (const [domain, pattern] of IDENTITY_PATTERNS) {
    if (hostname === domain || hostname.endsWith('.' + domain)) {
      const match = pattern.exec(parsed.pathname);
      if (match) return `${domain}:${match[1].toLowerCase()}`;
    }
  }
  return null;
}

/** Variant discriminator (colour/size) when the URL carries one. */
function variantToken(url) {
  const parsed = parseUrl(url || '');
  if (!parsed) return '';
  for (const name of ['pid', 'skuId', 'sku', 'variant']) {
    const value = parsed.searchParams.get(name);
    if (value) return `${name}=${value}`;
  }
  return '';
}

function parsePrice(item) {
  let rawPrice = item.price;
  let currency = item.currency;

  if (rawPrice && typeof rawPrice === 'object' && !Array.isArray(rawPrice)) {
    currency = rawPrice.currency || currency;
    rawPrice = rawPrice.value;
  }

  if (rawPrice === null || rawPrice === undefined) {
    rawPrice = item.extracted_price;
  }

  let price = null;
  if (typeof rawPrice === 'number' && Number.isFinite(rawPrice)) {
    price = rawPrice;
  } else if (typeof rawPrice === 'string') {
    const match = rawPrice.match(/(\d[\d,\s]*(?:\.\d+)?)/);
    if (match) {
      const parsedValue = Number.parseFloat(match[1].replace(/,/g, '').replace(/ /g, ''));
      if (!Number.isNaN(parsedValue)) price = parsedValue;
    }
    if (currency === null || currency === undefined) {
      for (const [symbol, code] of PRICE_SYMBOL_CURRENCIES) {
        if (rawPrice.includes(symbol)) {
          currency = code;
          break;
        }
      }
    }
  }

  if (typeof currency === 'string' && !currency.trim()) currency = null;
  return [price, currency ?? null];
}

function parseStock(value) {
  if (typeof value === 'boolean') return value;
  if (typeof value === 'string') {
    const cleaned = value.trim().toLowerCase();
    if (TRUE_VALUES.has(cleaned)) return true;
    if (FALSE_VALUES.has(cleaned)) return false;
  }
  return null;
}

/** Convert a provider response into the internal product schema. */
export function normalizeResults(data, provider) {
  const key = provider === 'serpapi' ? 'visual_matches' : 'organic';
  const items = (data && data[key]) || [];

  const products = [];
  for (const item of items) {
    if (!item || typeof item !== 'object' || Array.isArray(item)) continue;

    const productUrl = item.link || item.product_url || item.url;
    if (!productUrl) continue;

    const [price, currency] = parsePrice(item);

    products.push({
      title: item.title || item.name || 'Untitled product',
      source: item.source || item.website || '',
      product_url: productUrl,
      image_url: item.imageUrl || item.image || null,
      thumbnail_url: item.thumbnailUrl || item.thumbnail || null,
      price,
      currency,
      in_stock: parseStock(
        item.in_stock !== undefined ? item.in_stock : item.availability !== undefined ? item.availability : item.stock
      ),
      is_indian_marketplace: false,
    });
  }

  return products;
}

/** Drop junk/duplicate listings, label Indian marketplaces and apply the mode. */
export function filterProducts(products, mode, maxResults = 60) {
  const filtered = [];
  const seenKeys = new Set();
  const seenVariants = new Map();

  for (const product of products) {
    const url = product.product_url;
    if (isNonProductUrl(url)) continue;

    const key = canonicalUrl(url);
    if (seenKeys.has(key)) continue;

    const identity = productIdentity(url);
    if (identity) {
      let bucket = seenVariants.get(identity);
      if (!bucket) {
        bucket = new Set();
        seenVariants.set(identity, bucket);
      }
      const variant = variantToken(url);
      // Same listing already shown (canonical page or this exact variant).
      if (bucket.has('') || bucket.has(variant) || (!variant && bucket.size > 0)) continue;
      bucket.add(variant);
    }

    seenKeys.add(key);

    const marketplace = identifyMarketplace(url);
    if (marketplace) {
      product.source = marketplace;
      product.is_indian_marketplace = true;
    } else {
      product.is_indian_marketplace = false;
    }

    product.product_url = url;
    filtered.push(product);
  }

  let results;
  if (mode === 'indian_only') {
    results = filtered.filter((p) => p.is_indian_marketplace);
  } else if (mode === 'prioritize_india') {
    const indian = filtered.filter((p) => p.is_indian_marketplace);
    const others = filtered.filter((p) => !p.is_indian_marketplace);
    results = indian.concat(others);
  } else {
    results = filtered;
  }

  return results.slice(0, maxResults);
}

/** Indian listing count plus per-marketplace counts (sorted like the backend). */
export function buildStats(products) {
  const indianResults = products.filter((p) => p.is_indian_marketplace).length;
  const counts = {};
  for (const product of products) {
    if (product.is_indian_marketplace) {
      const name = product.source || 'Other Stores';
      counts[name] = (counts[name] || 0) + 1;
    }
  }
  const sorted = Object.entries(counts).sort((a, b) => {
    if (a[1] !== b[1]) return b[1] - a[1];
    return a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0;
  });
  return [indianResults, Object.fromEntries(sorted)];
}
