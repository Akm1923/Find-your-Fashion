/**
 * Temporary hosting for local images so visual-search providers can fetch them
 * (port of services/image_upload.py). The image is deleted right after the
 * search completes — same signed SHA-1 scheme as the Python backend.
 */

import { ConfigurationError, ProviderError, mapProviderTransportError } from './errors.js';

const UPLOAD_URL = (cloud) => `https://api.cloudinary.com/v1_1/${cloud}/image/upload`;
const DESTROY_URL = (cloud) => `https://api.cloudinary.com/v1_1/${cloud}/image/destroy`;

async function sha1Hex(text) {
  const digest = await crypto.subtle.digest('SHA-1', new TextEncoder().encode(text));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

function toSign(payload) {
  return Object.keys(payload)
    .sort()
    .map((key) => `${key}=${payload[key]}`)
    .join('&');
}

async function sign(payload, apiSecret) {
  return sha1Hex(`${toSign(payload)}${apiSecret}`);
}

function requireHosting(settings) {
  if (!settings.cloudName || !settings.cloudinaryApiKey || !settings.cloudinaryApiSecret) {
    throw new ConfigurationError(
      'Image hosting is not configured. Set CLOUDINARY_CLOUD_NAME, ' +
        'CLOUDINARY_API_KEY and CLOUDINARY_API_SECRET in your .env file, ' +
        'or search using a public image URL instead.'
    );
  }
}

/** Upload stripped image bytes. Returns { secureUrl, publicId }. */
export async function uploadImage(bytes, contentType, settings, timeoutMs) {
  requireHosting(settings);

  const timestamp = String(Math.floor(Date.now() / 1000));
  const signed = { folder: 'visualfind', timestamp };
  const signature = await sign(signed, settings.cloudinaryApiSecret);

  const form = new FormData();
  form.append('file', new Blob([bytes], { type: contentType }), 'image');
  form.append('api_key', settings.cloudinaryApiKey);
  form.append('folder', signed.folder);
  form.append('timestamp', timestamp);
  form.append('signature', signature);

  let response;
  try {
    response = await fetch(UPLOAD_URL(settings.cloudName), {
      method: 'POST',
      body: form,
      signal: AbortSignal.timeout(timeoutMs),
    });
  } catch (error) {
    throw mapProviderTransportError(error, 'the image hosting service');
  }

  if (response.status >= 400) {
    let reason = '';
    try {
      const body = await response.json();
      reason = (body.error && body.error.message) || '';
    } catch {
      reason = '';
    }
    throw new ProviderError(
      'The image hosting service rejected the upload. ' +
        'Check your Cloudinary credentials in the .env file.' +
        (reason ? ` (${reason})` : ''),
      502
    );
  }

  const body = await response.json();
  if (!body.secure_url) {
    throw new ProviderError('The image hosting service returned no image URL.', 502);
  }
  return { secureUrl: body.secure_url, publicId: body.public_id || '' };
}

/** Best-effort removal of the temporary hosted image. */
export async function deleteImage(publicId, settings) {
  if (!publicId) return;
  if (!settings.cloudName || !settings.cloudinaryApiKey || !settings.cloudinaryApiSecret) return;

  try {
    const timestamp = String(Math.floor(Date.now() / 1000));
    const payload = { public_id: publicId, timestamp };
    const signature = await sign(payload, settings.cloudinaryApiSecret);

    const form = new FormData();
    form.append('public_id', publicId);
    form.append('timestamp', timestamp);
    form.append('api_key', settings.cloudinaryApiKey);
    form.append('signature', signature);

    const response = await fetch(DESTROY_URL(settings.cloudName), {
      method: 'POST',
      body: form,
      signal: AbortSignal.timeout(15_000),
    });
    console.log(
      response.status < 400
        ? `temporary hosted image removed: ${publicId}`
        : `temporary image cleanup returned HTTP ${response.status} for ${publicId}`
    );
  } catch {
    console.log('Temporary image cleanup skipped');
  }
}
