/**
 * SSRF protection (port of services/url_safety.py).
 *
 * Workers cannot call getaddrinfo, so literal IPs are checked here and
 * hostnames are resolved through Cloudflare's public DNS-over-HTTPS API
 * before the URL is ever handed to a provider.
 */

import { SearchError } from './errors.js';

const BLOCKED_HOSTNAMES = new Set([
  'localhost',
  'localhost.localdomain',
  '0.0.0.0',
  '::1',
  'ip6-localhost',
]);

const DOH_ENDPOINT = 'https://cloudflare-dns.com/dns-query';

function fail(message) {
  throw new SearchError(message, 400);
}

/** True when a dotted-quad IPv4 address is local/private/reserved. */
function ipv4Blocked(ip) {
  const parts = ip.split('.').map((part) => Number(part));
  if (parts.length !== 4 || parts.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) {
    return true; // unparseable => do not trust it
  }
  const [a, b] = parts;
  if (a === 0) return true; // 0.0.0.0/8
  if (a === 10) return true; // 10.0.0.0/8
  if (a === 100 && b >= 64 && b <= 127) return true; // CGNAT 100.64.0.0/10
  if (a === 127) return true; // loopback
  if (a === 169 && b === 254) return true; // link-local / cloud metadata
  if (a === 172 && b >= 16 && b <= 31) return true; // 172.16.0.0/12
  if (a === 192 && b === 168) return true; // 192.168.0.0/16
  if (a >= 224) return true; // multicast + reserved + broadcast
  return false;
}

/** Parse a canonical IPv6 literal (no brackets) into 8 16-bit groups. */
function parseIpv6(address) {
  const [head, tail] = address.split('::');
  if (tail === undefined && address.split('::').length > 2) return null;
  const headGroups = head ? head.split(':').filter((g) => g !== '') : [];
  const tailGroups = tail !== undefined && tail !== '' ? tail.split(':').filter((g) => g !== '') : [];
  const missing = 8 - headGroups.length - tailGroups.length;
  if (address.includes('::')) {
    if (missing < 0) return null;
    const groups = [...headGroups, ...Array(missing).fill('0'), ...tailGroups];
    return groups.map((g) => parseInt(g, 16));
  }
  if (headGroups.length !== 8) return null;
  return headGroups.map((g) => parseInt(g, 16));
}

/** True when an IPv6 address is local/private/embedded-private. */
function ipv6Blocked(address) {
  const groups = parseIpv6(address);
  if (!groups || groups.some((g) => !Number.isInteger(g) || g < 0 || g > 0xffff)) return true;

  const allZeroExceptTail =
    groups.slice(0, 6).every((g) => g === 0);

  // ::1 loopback, :: unspecified
  if (allZeroExceptTail && groups[6] === 0 && groups[7] === 1) return true;
  if (groups.every((g) => g === 0)) return true;

  // ::ffff:a.b.c.d IPv4-mapped
  if (allZeroExceptTail && groups[4] === 0xffff && groups[5] === 0xffff) {
    const hi = groups[6];
    const lo = groups[7];
    return ipv4Blocked(`${hi >> 8}.${hi & 0xff}.${lo >> 8}.${lo & 0xff}`);
  }
  // The WHATWG URL parser canonicalises ::ffff:192.168.1.1 to hex form, so
  // also catch groups [0..3]=0, [4]=0xffff pattern above; handle both layouts.
  if (groups.slice(0, 5).every((g) => g === 0) && groups[5] === 0xffff) {
    const hi = groups[6];
    const lo = groups[7];
    return ipv4Blocked(`${hi >> 8}.${hi & 0xff}.${lo >> 8}.${lo & 0xff}`);
  }

  // NAT64 64:ff9b::/96 embedded IPv4
  if (groups[0] === 0x64 && groups[1] === 0xff9b && groups[2] === 0 && groups[3] === 0 &&
      groups[4] === 0 && groups[5] === 0) {
    const hi = groups[6];
    const lo = groups[7];
    return ipv4Blocked(`${hi >> 8}.${hi & 0xff}.${lo >> 8}.${lo & 0xff}`);
  }

  // 6to4 2002::/16 embedded IPv4
  if (groups[0] === 0x2002) {
    const hi = groups[1];
    const lo = groups[2];
    return ipv4Blocked(`${hi >> 8}.${hi & 0xff}.${lo >> 8}.${lo & 0xff}`);
  }

  // Unique local fc00::/7, link-local fe80::/10, multicast ff00::/8
  if ((groups[0] & 0xfe00) === 0xfc00) return true;
  if ((groups[0] & 0xffc0) === 0xfe80) return true;
  if ((groups[0] & 0xff00) === 0xff00) return true;
  // Reserved ::/8 (excluding the handled cases above)
  if (groups[0] <= 0x000f) return true;

  return false;
}

/** Check a literal IP (already normalised by the URL parser) for private ranges. */
function ipLiteralBlocked(hostname) {
  let host = hostname;
  if (host.startsWith('[') && host.endsWith(']')) host = host.slice(1, -1);
  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(host)) return ipv4Blocked(host);
  if (host.includes(':')) return ipv6Blocked(host.toLowerCase());
  return false;
}

function isIpLiteral(hostname) {
  let host = hostname;
  if (host.startsWith('[') && host.endsWith(']')) host = host.slice(1, -1);
  return /^\d{1,3}(\.\d{1,3}){3}$/.test(host) || host.includes(':');
}

/**
 * Syntactic validation (scheme, hostname, blocked names, literal IPs).
 * Returns the trimmed URL. Throws SearchError(400) on rejection.
 */
export function validatePublicUrl(url) {
  if (!url || !String(url).trim()) {
    fail('Please provide an image URL.');
  }
  const trimmed = String(url).trim();

  let parsed;
  try {
    parsed = new URL(trimmed);
  } catch {
    fail('Only http:// and https:// image URLs are supported.');
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    fail('Only http:// and https:// image URLs are supported.');
  }

  const hostname = parsed.hostname.toLowerCase();
  if (!hostname) fail('The image URL has no valid hostname.');

  if (
    BLOCKED_HOSTNAMES.has(hostname) ||
    hostname.endsWith('.local') ||
    hostname.endsWith('.internal')
  ) {
    fail('Local and internal URLs are not allowed.');
  }

  if (isIpLiteral(hostname) && ipLiteralBlocked(hostname)) {
    fail('Local and internal URLs are not allowed.');
  }

  return trimmed;
}

async function queryDoh(hostname, type) {
  const response = await fetch(
    `${DOH_ENDPOINT}?name=${encodeURIComponent(hostname)}&type=${type}`,
    { headers: { accept: 'application/dns-json' } }
  );
  if (!response.ok) throw new Error(`DoH HTTP ${response.status}`);
  return response.json();
}

/**
 * Resolve a hostname through DNS-over-HTTPS and reject private answers.
 * Fails closed: an unresolvable or unreachable lookup rejects the URL.
 */
export async function assertPublicHostname(hostname) {
  if (isIpLiteral(hostname)) return; // already checked syntactically

  let records = 0;
  let resolved = 0;

  for (const [type, answerType] of [['A', 1], ['AAAA', 28]]) {
    let data;
    try {
      data = await queryDoh(hostname, type);
    } catch {
      fail('The image URL host could not be resolved.');
    }
    if (data.Status === 3) continue; // NXDOMAIN for this record type
    if (data.Status !== 0) fail('The image URL host could not be resolved.');

    for (const answer of data.Answer || []) {
      if (answer.type !== answerType) continue;
      records += 1;
      const value = String(answer.data || '').trim();
      if (!value) continue;
      resolved += 1;
      if (ipLiteralBlocked(value)) {
        fail('Local and internal URLs are not allowed.');
      }
    }
  }

  if (records === 0) fail('The image URL host could not be resolved.');
  if (resolved === 0) fail('The image URL host could not be resolved.');
}
