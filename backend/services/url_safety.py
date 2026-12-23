"""SSRF protection: reject URLs that point at local or private network targets."""

from __future__ import annotations

import ipaddress
import socket
from urllib.parse import urlparse

from services.errors import SearchError

BLOCKED_HOSTNAMES = {"localhost", "localhost.localdomain", "0.0.0.0", "::1", "ip6-localhost"}

NAT64_PREFIX = ipaddress.IPv6Network("64:ff9b::/96")


def _embedded_ipv4(ip: ipaddress.IPv6Address) -> ipaddress.IPv4Address | None:
    """Extract the IPv4 carried inside NAT64 / mapped / 6to4 IPv6 addresses."""
    if ip.ipv4_mapped is not None:
        return ip.ipv4_mapped
    if ip.sixtofour is not None:
        return ip.sixtofour
    if ip in NAT64_PREFIX:
        return ipaddress.IPv4Address(int(ip) & 0xFFFFFFFF)
    return None


def _is_blocked(ip: ipaddress.IPv4Address | ipaddress.IPv6Address) -> bool:
    if isinstance(ip, ipaddress.IPv6Address):
        embedded = _embedded_ipv4(ip)
        if embedded is not None:
            return _is_blocked(embedded)
        if ip.is_reserved and not ip.ipv4_mapped:
            # ::/8 catch-all would flag NAT64-style public addresses; only the
            # truly reserved ranges below matter for local network access.
            return True

    return bool(
        ip.is_private
        or ip.is_loopback
        or ip.is_link_local
        or ip.is_multicast
        or ip.is_unspecified
    )


def validate_public_url(url: str) -> str:
    """Ensure a user supplied URL resolves to a public address. Returns the URL."""
    if not url or not url.strip():
        raise SearchError("Please provide an image URL.", 400)

    url = url.strip()
    parsed = urlparse(url)

    if parsed.scheme not in ("http", "https"):
        raise SearchError("Only http:// and https:// image URLs are supported.", 400)

    hostname = (parsed.hostname or "").lower()
    if not hostname:
        raise SearchError("The image URL has no valid hostname.", 400)

    if hostname in BLOCKED_HOSTNAMES or hostname.endswith(".local") or hostname.endswith(".internal"):
        raise SearchError("Local and internal URLs are not allowed.", 400)

    try:
        infos = socket.getaddrinfo(hostname, None)
    except socket.gaierror as exc:
        raise SearchError("The image URL host could not be resolved.", 400) from exc

    if not infos:
        raise SearchError("The image URL host could not be resolved.", 400)

    for info in infos:
        address = info[4][0]
        try:
            ip = ipaddress.ip_address(address)
        except ValueError:
            continue
        if _is_blocked(ip):
            raise SearchError("Local and internal URLs are not allowed.", 400)

    return url
