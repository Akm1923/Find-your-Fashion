import ipaddress
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

import pytest  # noqa: E402

from services.errors import SearchError  # noqa: E402
from services.url_safety import _is_blocked, validate_public_url  # noqa: E402


@pytest.mark.parametrize(
    "address",
    [
        "127.0.0.1",
        "10.0.0.5",
        "192.168.1.10",
        "172.16.0.9",
        "169.254.169.254",  # cloud metadata
        "0.0.0.0",
        "::1",
        "fe80::1",
        "::ffff:127.0.0.1",
        "::ffff:10.1.2.3",
    ],
)
def test_private_and_local_addresses_are_blocked(address):
    assert _is_blocked(ipaddress.ip_address(address)) is True


@pytest.mark.parametrize(
    "address",
    [
        "8.8.8.8",
        "104.16.132.229",
        "2606:4700::1111",
        "64:ff9b::312c:79c8",  # NAT64 wrapping public 49.44.121.200
        "::ffff:8.8.8.8",
    ],
)
def test_public_addresses_are_allowed(address):
    assert _is_blocked(ipaddress.ip_address(address)) is False


def test_validate_public_url_rejects_bad_schemes_and_local_hosts():
    with pytest.raises(SearchError):
        validate_public_url("ftp://example.com/a.jpg")
    with pytest.raises(SearchError):
        validate_public_url("http://localhost:8000/api/health")
    with pytest.raises(SearchError):
        validate_public_url("http://192.168.1.1/img.jpg")
    with pytest.raises(SearchError):
        validate_public_url("")
    with pytest.raises(SearchError):
        validate_public_url("http://intranet.internal/img.jpg")


def test_validate_public_url_accepts_public_host():
    assert validate_public_url("https://images.unsplash.com/photo-1542291026-7eec264c27ff")
