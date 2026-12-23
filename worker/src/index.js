/**
 * Find Your Fashion — search API on Cloudflare Workers (free plan).
 *
 * Same contract as the local FastAPI backend for /api/health,
 * /api/search/image and /api/search/url. Outfit detection is local-only
 * (PyTorch cannot run in the Workers runtime) and answers 501 here.
 */

import {
  getSettings,
  hasSearchCredentials,
  imageHostingConfigured,
} from './config.js';
import { SearchError, ConfigurationError } from './errors.js';
import { cacheGet, cacheSet } from './cache.js';
import { prepareImage } from './image.js';
import { uploadImage, deleteImage } from './cloudinary.js';
import { search as serperSearch } from './serper.js';
import { validatePublicUrl, assertPublicHostname } from './ssrf.js';
import { normalizeResults, filterProducts, buildStats } from './filter.js';

const VALID_MODES = new Set(['indian_only', 'prioritize_india', 'all']);
const MODE_ALIASES = {
  indian: 'indian_only',
  india_only: 'indian_only',
  indian_marketplaces_only: 'indian_only',
  indian_only: 'indian_only',
  prioritize_india: 'prioritize_india',
  priority_india: 'prioritize_india',
  default: 'prioritize_india',
  all: 'all',
  all_marketplaces: 'all',
};

const SENSITIVE_KEYS = new Set([
  'api_key', 'apikey', 'x-api-key', 'signature', 'secret', 'token', 'password',
]);

/** Strip anything credential shaped before exposing a raw response. */
function sanitize(value, depth = 0) {
  if (depth > 8) return null;
  if (Array.isArray(value)) return value.slice(0, 80).map((item) => sanitize(item, depth + 1));
  if (value && typeof value === 'object') {
    const out = {};
    for (const [key, val] of Object.entries(value)) {
      out[key] = SENSITIVE_KEYS.has(String(key).toLowerCase())
        ? '[redacted]'
        : sanitize(val, depth + 1);
    }
    return out;
  }
  return value;
}

function validateMode(mode) {
  const cleaned = String(mode || 'prioritize_india').trim().toLowerCase();
  const resolved = MODE_ALIASES[cleaned] || cleaned;
  if (!VALID_MODES.has(resolved)) {
    throw new SearchError(
      'Unknown search mode. Use indian_only, prioritize_india or all.',
      400
    );
  }
  return resolved;
}

async function sha256Hex(text) {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

function emptyResponse(provider, country, searchTimeMs, mode) {
  return {
    success: true,
    provider,
    country,
    mode,
    search_time_ms: searchTimeMs,
    total_results: 0,
    indian_results: 0,
    marketplace_counts: {},
    products: [],
    cached: false,
    raw: {},
  };
}

async function runSearch({ imageBytes, imageUrl, mode, country, language }, env) {
  const settings = getSettings(env);
  const resolvedMode = validateMode(mode);
  const resolvedCountry = String(country || settings.defaultCountry).trim().toLowerCase().slice(0, 8);
  const resolvedLanguage = String(language || settings.defaultLanguage).trim().toLowerCase().slice(0, 8);

  if (!hasSearchCredentials(settings)) {
    throw new ConfigurationError(
      'Serper.dev is selected but SERPER_API_KEY is not set. ' +
        'Add it to your environment (wrangler secret put SERPER_API_KEY).'
    );
  }

  let processed = null;
  let contentType = 'image/jpeg';
  let cacheKey;

  if (imageBytes) {
    const prepared = await prepareImage(imageBytes);
    processed = prepared.bytes;
    contentType = prepared.contentType;
    cacheKey = `serper:${resolvedMode}:${resolvedCountry}:${resolvedLanguage}:img:${prepared.digest}`;
  } else {
    const normalized = String(imageUrl || '').trim();
    cacheKey = `serper:${resolvedMode}:${resolvedCountry}:url:${await sha256Hex(normalized)}`;
  }

  const cached = await cacheGet(cacheKey);
  if (cached) return { ...cached, cached: true };

  const started = Date.now();
  let targetUrl = imageUrl || null;
  let hostedPublicId = '';

  if (!targetUrl) {
    const hosted = await uploadImage(
      processed,
      contentType,
      settings,
      settings.requestTimeout * 1000
    );
    targetUrl = hosted.secureUrl;
    hostedPublicId = hosted.publicId;
  }

  let rawData;
  try {
    rawData = await serperSearch(targetUrl, resolvedCountry, resolvedLanguage, settings);
  } finally {
    if (hostedPublicId) await deleteImage(hostedPublicId, settings);
  }

  const searchTimeMs = Date.now() - started;

  let products = normalizeResults(rawData, 'serper');
  products = filterProducts(products, resolvedMode, settings.maxResults);
  const [indianResults, marketplaceCounts] = buildStats(products);

  const response = {
    success: true,
    provider: 'serper',
    country: resolvedCountry,
    mode: resolvedMode,
    search_time_ms: searchTimeMs,
    total_results: products.length,
    indian_results: indianResults,
    marketplace_counts: marketplaceCounts,
    products,
    cached: false,
    raw: sanitize(rawData),
  };

  // Cache real results only: an empty response is usually a transient provider
  // hiccup, and replaying it for 10 minutes would hide a working search.
  if (products.length) {
    const { cached: _cached, ...toStore } = response;
    await cacheSet(cacheKey, toStore);
  }

  console.log(
    `search provider=serper mode=${resolvedMode} country=${resolvedCountry} ` +
      `results=${products.length} indian=${indianResults} ms=${searchTimeMs}`
  );
  return response;
}

function healthPayload(env) {
  const settings = getSettings(env);
  return {
    status: 'ok',
    provider: settings.provider,
    country: settings.defaultCountry,
    language: settings.defaultLanguage,
    credentials_configured: hasSearchCredentials(settings),
    image_hosting_configured: imageHostingConfigured(settings),
    // PyTorch cannot run in the Workers runtime: outfit detection is served
    // by the local FastAPI backend only.
    object_detection: 'unavailable',
    max_results: settings.maxResults,
    outfit_max_items: 6,
    request_timeout: settings.requestTimeout,
  };
}

/* ------------------------------------------------------------------ */
/* CORS                                                                */
/* ------------------------------------------------------------------ */

function originAllowed(origin, settings) {
  if (settings.allowedOrigins.includes('*')) return true;
  return Boolean(origin && settings.allowedOrigins.includes(origin));
}

function corsHeaders(origin, settings, allowAll) {
  if (allowAll || settings.allowedOrigins.includes('*')) {
    return { 'Access-Control-Allow-Origin': '*' };
  }
  if (origin && settings.allowedOrigins.includes(origin)) {
    return { 'Access-Control-Allow-Origin': origin, Vary: 'Origin' };
  }
  return {};
}

function json(payload, status, headers = {}) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', ...headers },
  });
}

/* ------------------------------------------------------------------ */
/* Router                                                              */
/* ------------------------------------------------------------------ */

export default {
  async fetch(request, env) {
    const settings = getSettings(env);
    const url = new URL(request.url);
    const path = url.pathname.replace(/\/+$/, '') || '/';
    const origin = request.headers.get('Origin');

    // A cross-origin request from a non-allowed site is refused before any
    // work happens, so no Serper credit can be spent by an embedding page.
    if (origin && !originAllowed(origin, settings)) {
      return json({ success: false, error: 'This origin is not allowed.' }, 403);
    }

    const cors = corsHeaders(origin, settings, false);

    if (request.method === 'OPTIONS') {
      return new Response(null, {
        status: 204,
        headers: {
          ...cors,
          'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
          'Access-Control-Allow-Headers': 'Content-Type',
          'Access-Control-Max-Age': '86400',
        },
      });
    }

    try {
      if ((path === '/api/health' || path === '/health') && request.method === 'GET') {
        return json(healthPayload(env), 200, cors);
      }

      if ((path === '/api/search/image' || path === '/search/image') && request.method === 'POST') {
        const form = await request.formData();
        const file = form.get('image');
        if (!file || typeof file === 'string' || file.size === 0) {
          throw new SearchError('An image is required.', 422);
        }
        if (file.size > 10 * 1024 * 1024) {
          throw new SearchError(
            `Image is too large (${Math.floor(file.size / (1024 * 1024))} MB). ` +
              'Maximum allowed size is 10 MB.',
            422
          );
        }
        const bytes = new Uint8Array(await file.arrayBuffer());
        const payload = await runSearch(
          {
            imageBytes: bytes,
            imageUrl: null,
            mode: form.get('mode'),
            country: form.get('country'),
            language: form.get('language'),
          },
          env
        );
        return json(payload, 200, cors);
      }

      if ((path === '/api/search/url' || path === '/search/url') && request.method === 'POST') {
        let body;
        try {
          body = await request.json();
        } catch {
          throw new SearchError('A JSON body with an image URL is required.', 400);
        }
        const rawUrl = body && typeof body.url === 'string' ? body.url : '';
        if (!rawUrl || rawUrl.trim().length < 8) {
          throw new SearchError('Please provide an image URL.', 400);
        }
        const safeUrl = validatePublicUrl(rawUrl);
        await assertPublicHostname(new URL(safeUrl).hostname.toLowerCase());
        const payload = await runSearch(
          {
            imageBytes: null,
            imageUrl: safeUrl,
            mode: body.mode,
            country: body.country,
            language: body.language,
          },
          env
        );
        return json(payload, 200, cors);
      }

      if ((path === '/api/detect/image' || path === '/detect/image') && request.method === 'POST') {
        return json(
          {
            success: false,
            error:
              'Outfit detection runs on the local backend only (PyTorch + YOLO26). ' +
              'Single-product search works here.',
            provider: 'serper',
          },
          501,
          cors
        );
      }

      return json({ success: false, error: 'Not found.', provider: 'serper' }, 404, cors);
    } catch (error) {
      if (error instanceof SearchError) {
        return json(
          { success: false, error: error.message, provider: 'serper' },
          error.status,
          cors
        );
      }
      console.error('Unhandled error', error && error.stack ? error.stack : error);
      return json(
        {
          success: false,
          error: 'Unexpected server error. Please retry.',
          provider: 'serper',
        },
        500,
        cors
      );
    }
  },
};
