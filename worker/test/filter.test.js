/** Ports of backend/tests/test_product_filter.py — run with `node --test`. */

import test from 'node:test';
import assert from 'node:assert/strict';

import {
  buildStats,
  canonicalUrl,
  filterProducts,
  identifyMarketplace,
  isNonProductUrl,
  normalizeResults,
} from '../src/filter.js';
import { validatePublicUrl } from '../src/ssrf.js';
import { prepareImage } from '../src/image.js';

function product(url, title = 'Item') {
  return {
    title,
    source: 'raw',
    product_url: url,
    image_url: 'https://cdn.example.com/img.jpg',
    thumbnail_url: 'https://cdn.example.com/t.jpg',
    price: null,
    currency: null,
    in_stock: null,
    is_indian_marketplace: false,
  };
}

test('identify_marketplace_matches_subdomains', () => {
  assert.equal(identifyMarketplace('https://www.amazon.in/dp/B08XYZ'), 'Amazon India');
  assert.equal(identifyMarketplace('https://www.flipkart.com/p/abc'), 'Flipkart');
  assert.equal(identifyMarketplace('https://m.meesho.com/abc'), 'Meesho');
  assert.equal(identifyMarketplace('https://www.amazon.com/dp/B08'), null);
  assert.equal(identifyMarketplace('https://example-amazon.in/dp'), null);
});

test('non_product_urls_are_rejected', () => {
  assert.ok(isNonProductUrl('https://www.pinterest.com/pin/123'));
  assert.ok(isNonProductUrl('https://www.instagram.com/p/abc'));
  assert.ok(isNonProductUrl('https://www.shutterstock.com/image-photo/x'));
  assert.ok(isNonProductUrl('https://www.flipkart.com/'));
  assert.ok(isNonProductUrl('https://www.flipkart.com/search?q=shoes'));
  assert.ok(isNonProductUrl('https://www.nykaa.com/blog/makeup'));
  assert.ok(isNonProductUrl('https://www.nordstrom.com/s/ray-ban-sunglasses/4877812'));
  assert.ok(isNonProductUrl('https://www.amazon.in/gp/clp/B08'));
  assert.ok(isNonProductUrl('https://www.croma.com/deals'));
  assert.ok(isNonProductUrl('not-a-url'));
  // Real listing pages must survive, including /shop/<slug> style paths.
  assert.ok(!isNonProductUrl('https://www.flipkart.com/redmi-note-13/p/itmabc123'));
  assert.ok(!isNonProductUrl('https://btgod.co/shop/saint-runner-sneaker'));
  assert.ok(!isNonProductUrl('https://www.macys.com/shop/product/ray-ban-2489096'));
  assert.ok(!isNonProductUrl('https://www.amazon.in/dp/B08XYZ'));
});

test('canonical_url_drops_tracking_keeps_variants', () => {
  const a = 'https://www.amazon.in/Product/dp/B08?utm_source=google&pid=ABC123';
  const b = 'https://AMAZON.in/Product/dp/B08?pid=ABC123&fbclid=xyz';
  assert.equal(canonicalUrl(a), canonicalUrl(b));
  assert.ok(canonicalUrl(a).includes('pid=ABC123'));
  assert.ok(!canonicalUrl(a).includes('utm_source'));
});

test('filter_products_dedupes_labels_and_orders', () => {
  const products = [
    product('https://www.amazon.in/dp/B01?utm_source=x', 'A'),
    product('https://www.amazon.in/dp/B01', 'A duplicate'),
    product('https://www.flipkart.com/item/p/itm1', 'B'),
    product('https://www.etsy.com/listing/123', 'C'),
    product('https://www.instagram.com/p/xyz', 'junk'),
  ];

  const indiaFirst = filterProducts(products, 'prioritize_india');
  assert.deepEqual(
    indiaFirst.map((p) => p.title),
    ['A', 'B', 'C']
  );
  assert.equal(indiaFirst[0].source, 'Amazon India');
  assert.equal(indiaFirst[0].is_indian_marketplace, true);
  assert.equal(indiaFirst[2].is_indian_marketplace, false);

  const indianOnly = filterProducts(products, 'indian_only');
  assert.equal(indianOnly.length, 2);
  assert.ok(indianOnly.every((p) => p.is_indian_marketplace));

  const everything = filterProducts(products, 'all');
  assert.equal(everything.length, 3);
});

test('build_stats_counts_marketplaces', () => {
  const products = filterProducts(
    [
      product('https://www.amazon.in/dp/B01'),
      product('https://www.amazon.in/dp/B02'),
      product('https://www.myntra.com/x/123'),
      product('https://www.etsy.com/listing/9'),
    ],
    'all'
  );
  const [indian, counts] = buildStats(products);
  assert.equal(indian, 3);
  assert.deepEqual(counts, { 'Amazon India': 2, Myntra: 1 });
});

test('normalize_serper_and_serpapi_shapes', () => {
  const serper = normalizeResults(
    {
      organic: [
        {
          title: 'Running shoes',
          source: 'Amazon India',
          link: 'https://www.amazon.in/dp/B09',
          imageUrl: 'https://img/1.jpg',
          thumbnailUrl: 'https://img/1t.jpg',
          price: { value: 2999, currency: 'INR' },
          in_stock: true,
        },
      ],
    },
    'serper'
  );
  assert.equal(serper[0].price, 2999);
  assert.equal(serper[0].currency, 'INR');
  assert.equal(serper[0].in_stock, true);

  const serpapi = normalizeResults(
    {
      visual_matches: [
        {
          title: 'Shirt',
          link: 'https://www.myntra.com/shirt/1',
          image: 'https://img/2.jpg',
          thumbnail: 'https://img/2t.jpg',
          price: { value: '1,299', currency: 'INR' },
        },
      ],
    },
    'serpapi'
  );
  assert.equal(serpapi[0].image_url, 'https://img/2.jpg');
  assert.equal(serpapi[0].price, 1299);
});

test('missing_price_stays_none', () => {
  const products = normalizeResults(
    { organic: [{ title: 'No price', link: 'https://www.flipkart.com/item/p/x' }] },
    'serper'
  );
  assert.equal(products[0].price, null);
  assert.equal(products[0].currency, null);
  assert.equal(products[0].in_stock, null);
});

test('language_mirrors_and_asin_duplicates_are_removed', () => {
  const products = [
    product('https://www.flipkart.com/boat-airdopes/p/itm441116d221f76', 'A'),
    product(
      'https://www.flipkart.com/hi/boat-airdopes/p/itm441116d221f76' +
        '?pid=ACCHGG7NWSM4KFQA&lid=LST123&otracker=abc',
      'A mirror'
    ),
    product('https://www.amazon.in/boAt-Airdopes/dp/B0F8BVH36Y', 'Amazon'),
    product('https://www.amazon.in/boAt-Airdopes/dp/B0F8BVH36Y?tag=aff-20', 'Amazon dup'),
    product('https://www.amazon.in/boAt-Airdopes/dp/B0F8BVH99Z', 'Different ASIN'),
  ];
  const results = filterProducts(products, 'all');
  assert.deepEqual(
    results.map((p) => p.title),
    ['A', 'Amazon', 'Different ASIN']
  );
  assert.ok(results.every((p) => !p.product_url.includes('/hi/')));
});

test('support_articles_and_editorial_subdomains_are_not_listings', () => {
  assert.ok(
    isNonProductUrl(
      'https://support.boat-lifestyle.com/articles/airdopes-true-wireless/68dcdb4aff0bf'
    )
  );
  assert.equal(
    identifyMarketplace(
      'https://support.boat-lifestyle.com/articles/airdopes-true-wireless/68dcdb4aff0bf'
    ),
    null
  );
  assert.equal(identifyMarketplace('https://blog.flipkart.com/some-post'), null);
  assert.equal(
    identifyMarketplace('https://www.flipkart.com/boat/p/itm441116d221f76'),
    'Flipkart'
  );
});

test('real_indian_product_urls_are_kept', () => {
  const urls = [
    'https://www.flipkart.com/boat-airdopes/p/itm441116d221f76',
    'https://www.amazon.in/boAt-Airdopes-141-Streaming-Bluetooth/dp/B0F8BVH36Y',
    'https://www.tatacliq.com/boat-airdopes-148/p-mp000000028487662',
    'https://www.indiamart.com/proddetail/boat-airdopes-141-2858764758130.html',
    'https://www.myntra.com/kurtas/fabindia/comfort-fit/28169154/buy',
    'https://www.boat-lifestyle.com/products/airdopes-141-gen2-wireless-earbuds',
  ];
  for (const url of urls) {
    assert.ok(!isNonProductUrl(url), url);
    assert.notEqual(identifyMarketplace(url), null, url);
  }
});

/* ---------------- SSRF (port of test_url_safety.py essentials) ------------- */

test('ssrf_rejects_local_and_non_http_urls', () => {
  assert.throws(() => validatePublicUrl(''), /image URL/);
  assert.throws(() => validatePublicUrl('ftp://example.com/x.jpg'), /http/);
  assert.throws(() => validatePublicUrl('http://localhost/secret.png'), /Local and internal/);
  assert.throws(() => validatePublicUrl('http://127.0.0.1/a.png'), /Local and internal/);
  assert.throws(() => validatePublicUrl('http://10.0.0.5/a.png'), /Local and internal/);
  assert.throws(() => validatePublicUrl('http://192.168.1.7/a.png'), /Local and internal/);
  assert.throws(() => validatePublicUrl('http://169.254.169.254/latest/meta'), /Local and internal/);
  assert.throws(() => validatePublicUrl('http://[::1]/a.png'), /Local and internal/);
  assert.throws(() => validatePublicUrl('http://printer.local/a.png'), /Local and internal/);
  assert.equal(validatePublicUrl('  https://cdn.example.com/photo.jpg  '), 'https://cdn.example.com/photo.jpg');
});

/* ---------------- image metadata stripping -------------------------------- */

test('jpeg_metadata_is_stripped', async () => {
  const jpeg = Uint8Array.from([
    0xff, 0xd8, // SOI
    0xff, 0xe1, 0x00, 0x08, 0x45, 0x78, 0x69, 0x66, 0x00, 0x00, // APP1 (EXIF)
    0xff, 0xdb, 0x00, 0x04, 0x00, 0x01, // DQT
    0xff, 0xda, 0x00, 0x02, // SOS
    0x12, 0x34, 0x56, 0x78, // scan data
  ]);
  const prepared = await prepareImage(jpeg);
  const out = prepared.bytes;
  assert.equal(out[0], 0xff);
  assert.equal(out[1], 0xd8);
  // APP1 gone, DQT kept, scan data intact.
  assert.ok(!Array.from(out).some((_, i) => out[i] === 0xe1 && out[i - 1] === 0xff));
  assert.equal(out[out.length - 4], 0x12);
  assert.equal(prepared.format, 'jpeg');
  assert.equal(prepared.contentType, 'image/jpeg');
});

test('png_text_chunks_are_stripped', async () => {
  const sig = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
  const textChunk = [
    0, 0, 0, 10, // length = 10
    0x74, 0x45, 0x58, 0x74, // type "tEXt"
    1, 2, 3, 4, 5, 6, 7, 8, 9, 10, // 10 data bytes
    0, 0, 0, 0, // CRC
  ];
  const iend = [0, 0, 0, 0, 0x49, 0x45, 0x4e, 0x44, 0xae, 0x42, 0x60, 0x82];
  const png = Uint8Array.from([...sig, ...textChunk, ...iend]);
  const prepared = await prepareImage(png);
  assert.equal(prepared.format, 'png');
  const asText = String.fromCharCode(...prepared.bytes);
  assert.ok(!asText.includes('tEXt'));
  assert.ok(asText.includes('IEND'));
});

test('oversized_and_unknown_files_are_rejected', async () => {
  await assert.rejects(() => prepareImage(new Uint8Array(0)), /empty/);
  await assert.rejects(
    () => prepareImage(Uint8Array.from([0x49, 0x49, 0x2a, 0x00, 1, 2, 3, 4])),
    /Unsupported image format/
  );
  const big = new Uint8Array(10 * 1024 * 1024 + 1);
  big.set([0xff, 0xd8, 0xff]);
  await assert.rejects(() => prepareImage(big), /too large/);
});
