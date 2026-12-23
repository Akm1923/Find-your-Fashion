/** 10-minute response cache on the Workers Cache API (port of main.py caching). */

const TTL_SECONDS = 600;

function cacheKeyRequest(key) {
  // Synthetic URL: the Cache API keys on a full request URL.
  return new Request(`https://cache.find-your-fashion.invalid/${encodeURIComponent(key)}`);
}

export async function cacheGet(key) {
  try {
    const hit = await caches.default.match(cacheKeyRequest(key));
    if (!hit) return null;
    return await hit.json();
  } catch {
    return null;
  }
}

export async function cacheSet(key, payload) {
  try {
    const response = new Response(JSON.stringify(payload), {
      headers: { 'Cache-Control': `public, max-age=${TTL_SECONDS}` },
    });
    await caches.default.put(cacheKeyRequest(key), response);
  } catch {
    // A cache failure must never break a search.
  }
}
