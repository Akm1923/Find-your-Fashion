import hashlib
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from services.image_upload import _signature, _to_sign


def test_to_sign_joins_params_with_ampersand():
    # Cloudinary requires "a=1&b=2" — a missing "&" silently breaks every
    # multi-parameter signature (single-param signing still works, which is
    # why the bug only showed up once "folder" was added to the signature).
    assert _to_sign({"folder": "visualfind", "timestamp": "1797696075"}) == (
        "folder=visualfind&timestamp=1797696075"
    )


def test_signature_matches_cloudinary_algorithm():
    payload = {"folder": "visualfind", "timestamp": "1797696075"}
    secret = "iPXyaZ2X2-hdj7vslYlE0n2MNZE"
    expected = hashlib.sha1(
        b"folder=visualfind&timestamp=1797696075" + secret.encode()
    ).hexdigest()
    assert _signature(payload, secret) == expected


def test_single_param_signature_unchanged():
    assert _signature({"timestamp": "42"}, "SECRET") == hashlib.sha1(
        b"timestamp=42SECRET"
    ).hexdigest()
