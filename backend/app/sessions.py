"""Server-side sessions. The cookie holds a random token; Redis holds only its SHA-256."""

import json
import uuid
from dataclasses import dataclass

from app.cache import Store
from app.config import get_settings
from app.security import new_token, sha256


@dataclass
class SessionData:
    key: str  # sha256 of the cookie token
    user_id: uuid.UUID
    role: str
    csrf: str


def _key(token_hash: str) -> str:
    return f"sess:{token_hash}"


async def create_session(store: Store, user_id: uuid.UUID, role: str) -> tuple[str, str]:
    """Returns (cookie token, csrf token). A fresh session id on every login prevents fixation."""
    settings = get_settings()
    ttl = settings.admin_session_ttl_seconds if role == "ADMIN" else settings.session_ttl_seconds
    token, csrf = new_token(), new_token()
    token_hash = sha256(token)
    await store.set(_key(token_hash), json.dumps({"uid": str(user_id), "role": role, "csrf": csrf}), ttl)
    await store.sadd(f"usess:{user_id}", token_hash, ttl)
    return token, csrf


async def load_session(store: Store, token: str | None) -> SessionData | None:
    if not token or len(token) > 100:
        return None
    token_hash = sha256(token)
    raw = await store.get(_key(token_hash))
    if raw is None:
        return None
    data = json.loads(raw)
    return SessionData(token_hash, uuid.UUID(data["uid"]), data["role"], data["csrf"])


async def revoke_session(store: Store, token_hash: str) -> None:
    await store.delete(_key(token_hash))


async def revoke_all(store: Store, user_id: uuid.UUID) -> None:
    hashes = await store.smembers(f"usess:{user_id}")
    await store.delete(*[_key(h) for h in hashes], f"usess:{user_id}")
