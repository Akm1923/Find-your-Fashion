"""Remove leftover test uploads from the visualfind folder."""

import hashlib
import os
import sys
import time
from pathlib import Path

import httpx
from dotenv import load_dotenv

load_dotenv(Path(__file__).resolve().parents[2] / ".env")

CLOUD = os.environ["CLOUDINARY_CLOUD_NAME"]
KEY = os.environ["CLOUDINARY_API_KEY"]
SECRET = os.environ["CLOUDINARY_API_SECRET"]

# public ids created by debug/manual test uploads (app deletes its own)
PUBLIC_IDS = [
    "visualfind/u7umdclt7dulbkpietew",  # check_sig3 test upload
]

for public_id in PUBLIC_IDS:
    ts = str(int(time.time()))
    sig = hashlib.sha1((f"public_id={public_id}&timestamp={ts}" + SECRET).encode()).hexdigest()
    response = httpx.post(
        f"https://api.cloudinary.com/v1_1/{CLOUD}/image/destroy",
        data={"public_id": public_id, "timestamp": ts, "api_key": KEY, "signature": sig},
        timeout=30,
    )
    print(public_id, "->", response.status_code, response.text[:80])
