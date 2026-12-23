/**
 * Image validation, metadata stripping and hashing (port of image_processing.py,
 * minus the JPEG re-encode: Workers have no image codec, so metadata segments
 * are removed from the original bytes instead — GPS/EXIF never leave the edge,
 * and Cloudinary stores the stripped copy only for the length of one search).
 */

import { ImageValidationError } from './errors.js';

const MAX_UPLOAD_BYTES = 10 * 1024 * 1024; // 10 MB hard limit
const FORMAT_NAMES = {
  jpeg: 'JPEG',
  png: 'PNG',
  webp: 'WEBP',
  gif: 'GIF',
  bmp: 'BMP',
};
const KNOWN_UNSUPPORTED = [
  ['tiff', 'TIFF'],
  ['tif', 'TIFF'],
  ['ico', 'ICO'],
  ['heic', 'HEIC'],
  ['heif', 'HEIF'],
  ['avif', 'AVIF'],
  ['pdf', 'PDF'],
];

function startsWith(bytes, signature, offset = 0) {
  if (bytes.length < offset + signature.length) return false;
  for (let i = 0; i < signature.length; i += 1) {
    if (bytes[offset + i] !== signature[i]) return false;
  }
  return true;
}

const SIG_JPEG = [0xff, 0xd8, 0xff];
const SIG_PNG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
const SIG_GIF87 = [0x47, 0x49, 0x46, 0x38, 0x37, 0x61];
const SIG_GIF89 = [0x47, 0x49, 0x46, 0x38, 0x39, 0x61];
const SIG_BMP = [0x42, 0x4d];

/** Sniff the image format from magic bytes; returns null when unknown. */
function sniffFormat(bytes) {
  if (startsWith(bytes, SIG_JPEG)) return 'jpeg';
  if (startsWith(bytes, SIG_PNG)) return 'png';
  if (
    bytes.length >= 12 &&
    startsWith(bytes, [0x52, 0x49, 0x46, 0x46]) && // "RIFF"
    startsWith(bytes, [0x57, 0x45, 0x42, 0x50], 8) // "WEBP"
  ) {
    return 'webp';
  }
  if (startsWith(bytes, SIG_GIF87) || startsWith(bytes, SIG_GIF89)) return 'gif';
  if (startsWith(bytes, SIG_BMP)) return 'bmp';
  return null;
}

function unsupportedFormatName(bytes) {
  const head = String.fromCharCode(...bytes.slice(0, 12)).toLowerCase();
  for (const [needle, name] of KNOWN_UNSUPPORTED) {
    if (head.includes(needle)) return name;
  }
  return 'unknown';
}

/**
 * Remove EXIF/XMP/comment metadata from JPEG bytes (APP1/COM/APP13),
 * keeping the compressed image data untouched.
 */
function stripJpeg(bytes) {
  if (bytes.length < 4) return bytes;
  const output = [0xff, 0xd8]; // SOI
  let index = 2;

  while (index + 4 <= bytes.length) {
    if (bytes[index] !== 0xff) break; // corrupt stream: keep what we have
    const marker = bytes[index + 1];

    if (marker === 0xff) { index += 1; continue; } // fill byte
    if (marker === 0xd8 || (marker >= 0xd0 && marker <= 0xd7) || marker === 0x01) {
      output.push(0xff, marker);
      index += 2;
      continue;
    }
    if (marker === 0xda) {
      // Start of scan: everything from here is image data (and any trailing
      // metadata after a scan is negligible; EXIF always precedes it).
      for (let i = index; i < bytes.length; i += 1) output.push(bytes[i]);
      return Uint8Array.from(output);
    }

    const length = (bytes[index + 2] << 8) | bytes[index + 3];
    if (length < 2 || index + 2 + length > bytes.length) break;

    const segmentEnd = index + 2 + length;
    const drop = marker === 0xe1 || marker === 0xfe || marker === 0xed; // APP1/COM/APP13
    if (!drop) {
      for (let i = index; i < segmentEnd; i += 1) output.push(bytes[i]);
    }
    index = segmentEnd;
  }

  // Copy any bytes we stopped before (corrupt tail) verbatim.
  for (let i = index; i < bytes.length; i += 1) output.push(bytes[i]);
  return Uint8Array.from(output);
}

/** Remove EXIF/text chunks from PNG bytes. */
function stripPng(bytes) {
  if (bytes.length < 8) return bytes;
  const output = Array.from(bytes.slice(0, 8)); // signature
  let index = 8;

  while (index + 8 <= bytes.length) {
    const length =
      ((bytes[index] << 24) | (bytes[index + 1] << 16) | (bytes[index + 2] << 8) | bytes[index + 3]) >>> 0;
    const type = String.fromCharCode(bytes[index + 4], bytes[index + 5], bytes[index + 6], bytes[index + 7]);
    const chunkEnd = index + 12 + length;
    if (chunkEnd > bytes.length) break;

    const drop = type === 'eXIf' || type === 'tEXt' || type === 'zTXt' || type === 'iTXt';
    if (!drop) {
      for (let i = index; i < chunkEnd; i += 1) output.push(bytes[i]);
    }
    index = chunkEnd;
    if (type === 'IEND') break;
  }

  for (let i = index; i < bytes.length; i += 1) output.push(bytes[i]);
  return Uint8Array.from(output);
}

/** Remove EXIF/XMP chunks from WebP (RIFF) bytes. */
function stripWebp(bytes) {
  if (bytes.length < 12) return bytes;
  const output = Array.from(bytes.slice(0, 12)); // RIFF header
  let index = 12;

  while (index + 8 <= bytes.length) {
    const fourcc = String.fromCharCode(
      bytes[index], bytes[index + 1], bytes[index + 2], bytes[index + 3]
    );
    const length = bytes[index + 4] | (bytes[index + 5] << 8) | (bytes[index + 6] << 16) | (bytes[index + 7] << 24);
    if (length < 0) break;
    const padded = length + (length % 2);
    const chunkEnd = index + 8 + padded;
    if (chunkEnd > bytes.length) break;

    const drop = fourcc === 'EXIF' || fourcc === 'XMP ';
    if (!drop) {
      for (let i = index; i < chunkEnd && i < bytes.length; i += 1) output.push(bytes[i]);
    }
    index = chunkEnd;
  }

  for (let i = index; i < bytes.length; i += 1) output.push(bytes[i]);

  // Fix the RIFF size field (bytes 4..7, little endian).
  const riffSize = output.length - 8;
  output[4] = riffSize & 0xff;
  output[5] = (riffSize >> 8) & 0xff;
  output[6] = (riffSize >> 16) & 0xff;
  output[7] = (riffSize >> 24) & 0xff;
  return Uint8Array.from(output);
}

function stripMetadata(bytes, format) {
  if (format === 'jpeg') return stripJpeg(bytes);
  if (format === 'png') return stripPng(bytes);
  if (format === 'webp') return stripWebp(bytes);
  return bytes; // GIF/BMP carry no EXIF block
}

/**
 * Cache digest over length + head + tail of the stripped bytes.
 * Cheap on purpose: the Workers free plan allows 10 ms of CPU per request,
 * and two distinct photos sharing length and both ends is not a real case.
 */
async function digestOf(bytes) {
  const head = bytes.subarray(0, Math.min(bytes.length, 128 * 1024));
  const tail =
    bytes.length > 192 * 1024 ? bytes.subarray(bytes.length - 64 * 1024) : new Uint8Array(0);
  const material = new Uint8Array(8 + head.length + tail.length);
  const view = new DataView(material.buffer);
  view.setUint32(0, bytes.length >>> 0, false);
  view.setUint32(4, Math.floor(bytes.length / 0x100000000), false);
  material.set(head, 8);
  material.set(tail, 8 + head.length);
  const hash = await crypto.subtle.digest('SHA-256', material);
  return [...new Uint8Array(hash)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

/**
 * Validate an upload, strip metadata and build the cache digest.
 * Returns { bytes, format, contentType, digest }.
 */
export async function prepareImage(raw) {
  if (!raw || raw.length === 0) {
    throw new ImageValidationError('The uploaded file is empty.');
  }
  if (raw.length > MAX_UPLOAD_BYTES) {
    throw new ImageValidationError(
      `Image is too large (${Math.floor(raw.length / (1024 * 1024))} MB). ` +
        `Maximum allowed size is ${MAX_UPLOAD_BYTES / (1024 * 1024)} MB.`
    );
  }

  const format = sniffFormat(raw);
  if (!format) {
    throw new ImageValidationError(
      `Unsupported image format '${unsupportedFormatName(raw)}'. ` +
        'Use JPEG, PNG, WEBP, GIF or BMP.'
    );
  }

  const stripped = stripMetadata(raw, format);
  const digest = await digestOf(stripped);

  return {
    bytes: stripped,
    format,
    contentType: `image/${format}`,
    digest,
  };
}
