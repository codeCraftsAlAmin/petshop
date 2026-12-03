"""Password hashing, one-time codes, tokens and request helpers."""

import asyncio
import hashlib
import hmac
import re
import secrets

from argon2 import PasswordHasher
from argon2.exceptions import InvalidHashError, VerificationError
from starlette.requests import Request

from app.config import get_settings

_hasher = PasswordHasher()  # Argon2id, RFC 9106 low-memory profile (64 MiB, t=3)
# Verified against when the account doesn't exist, so response time doesn't reveal it.
_DUMMY_HASH = _hasher.hash("not-a-real-password")

COMMON_PASSWORDS = {
    "password",
    "password1",
    "password123",
    "12345678",
    "123456789",
    "1234567890",
    "qwerty123",
    "iloveyou",
    "admin123",
    "welcome1",
    "letmein123",
    "abc12345",
    "passw0rd",
    "11111111",
    "00000000",
    "bangladesh",
    "bangladesh1",
    "sylhet123",
    "petshop123",
}


def password_problem(password: str, email: str = "") -> str | None:
    if len(password) < 8:
        return "Use at least 8 characters."
    if len(password) > 128:
        return "Use at most 128 characters."
    if not re.search(r"[A-Za-z]", password) or not re.search(r"\d", password):
        return "Include at least one letter and one number."
    if password.lower() in COMMON_PASSWORDS:
        return "That password is too common."
    local = email.split("@")[0].lower()
    if len(local) >= 4 and local in password.lower():
        return "Don't use your email name in the password."
    return None


async def hash_password(password: str) -> str:
    return await asyncio.to_thread(_hasher.hash, password)  # CPU heavy: keep it off the event loop


async def verify_password(stored_hash: str | None, password: str) -> tuple[bool, bool]:
    """Returns (is_correct, needs_rehash)."""

    def work() -> tuple[bool, bool]:
        try:
            _hasher.verify(stored_hash or _DUMMY_HASH, password)
        except (VerificationError, InvalidHashError):
            return False, False
        if stored_hash is None:
            return False, False
        return True, _hasher.check_needs_rehash(stored_hash)

    return await asyncio.to_thread(work)


def keyed_hash(*parts: str) -> str:
    """HMAC with the server secret, used for OTP codes and anything low-entropy."""
    key = get_settings().secret_key.encode()
    return hmac.new(key, "\x1f".join(parts).encode(), hashlib.sha256).hexdigest()


def sha256(value: str) -> str:
    return hashlib.sha256(value.encode()).hexdigest()


def new_otp() -> str:
    return f"{secrets.randbelow(1_000_000):06d}"


def new_token() -> str:
    return secrets.token_urlsafe(32)


def client_ip(request: Request) -> str:
    count = get_settings().trusted_proxy_count
    if count > 0:
        parts = [p.strip() for p in request.headers.get("x-forwarded-for", "").split(",") if p.strip()]
        if len(parts) >= count:
            return parts[-count]
    return request.client.host if request.client else "unknown"
