"""Signed browser uploads to Cloudinary. The API secret never leaves the server."""

import hashlib
import logging
import re
import time

import httpx

from app.config import get_settings

log = logging.getLogger("petshop.cloudinary")
FOLDER = "petshop/products"
ALLOWED_FORMATS = "jpg,jpeg,png,webp"
MAX_BYTES = 5 * 1024 * 1024


def _sign(params: dict[str, str | int], secret: str) -> str:
    payload = "&".join(f"{k}={params[k]}" for k in sorted(params))
    return hashlib.sha1(f"{payload}{secret}".encode()).hexdigest()  # noqa: S324 (Cloudinary requires SHA-1)


def upload_signature() -> dict:
    s = get_settings()
    params = {"allowed_formats": ALLOWED_FORMATS, "folder": FOLDER, "timestamp": int(time.time())}
    return {
        "cloud_name": s.cloudinary_cloud_name,
        "api_key": s.cloudinary_api_key,
        "timestamp": params["timestamp"],
        "signature": _sign(params, s.cloudinary_api_secret),
        "folder": FOLDER,
        "allowed_formats": ALLOWED_FORMATS,
        "max_bytes": MAX_BYTES,
    }


def image_problem(image_url: str | None, public_id: str | None) -> str | None:
    """Only accept images that were uploaded to our own Cloudinary folder."""
    if image_url is None and public_id is None:
        return None
    s = get_settings()
    if not image_url or not public_id:
        return "Send both image_url and image_public_id, or neither."
    if not s.cloudinary_cloud_name:
        return "Image uploads are not configured."
    prefix = f"https://res.cloudinary.com/{s.cloudinary_cloud_name}/image/upload/"
    if not image_url.startswith(prefix) or not re.fullmatch(r"[\w\-./:%~+]+", image_url):
        return "Image must come from this shop's Cloudinary account."
    if not public_id.startswith(f"{FOLDER}/") or not re.fullmatch(r"[\w\-/]+", public_id):
        return "Invalid image id."
    return None


async def destroy(public_id: str) -> None:
    """Best effort clean-up of an image that is no longer used."""
    s = get_settings()
    if not s.cloudinary_enabled:
        return
    params = {"public_id": public_id, "timestamp": int(time.time())}
    data = {**params, "api_key": s.cloudinary_api_key, "signature": _sign(params, s.cloudinary_api_secret)}
    try:
        async with httpx.AsyncClient(timeout=10) as client:
            await client.post(f"https://api.cloudinary.com/v1_1/{s.cloudinary_cloud_name}/image/destroy", data=data)
    except httpx.HTTPError:
        log.warning("Could not delete Cloudinary image %s", public_id)
