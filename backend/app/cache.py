"""Redis-backed store for sessions, OTPs, rate limits and the catalog cache.

RedisStore runs the atomic parts as Lua scripts. MemoryStore mirrors the same behaviour for
development and tests; production refuses to start without Redis (see config.py).
"""

from __future__ import annotations

import json
import logging
import time
import uuid
from collections.abc import Awaitable, Callable
from typing import Any

import redis.asyncio as aioredis

log = logging.getLogger("petshop.cache")

# Sliding-window rate limit. Uses Redis TIME so every app instance agrees on "now".
RATE_LIMIT_LUA = """
local t = redis.call('TIME')
local now = tonumber(t[1]) * 1000 + math.floor(tonumber(t[2]) / 1000)
local window = tonumber(ARGV[1])
local limit = tonumber(ARGV[2])
redis.call('ZREMRANGEBYSCORE', KEYS[1], 0, now - window)
local count = redis.call('ZCARD', KEYS[1])
if count < limit then
  redis.call('ZADD', KEYS[1], now, ARGV[3])
  redis.call('PEXPIRE', KEYS[1], window)
  return {1, 0}
end
local oldest = redis.call('ZRANGE', KEYS[1], 0, 0, 'WITHSCORES')
return {0, window - (now - tonumber(oldest[2]))}
"""

# Check an OTP hash and count wrong guesses in one atomic step.
# Returns 1 = correct (code is consumed), 0 = wrong, -1 = missing or locked out.
OTP_CHECK_LUA = """
local stored = redis.call('HGET', KEYS[1], 'h')
if not stored then return -1 end
local attempts = tonumber(redis.call('HGET', KEYS[1], 'a') or '0')
if attempts >= tonumber(ARGV[2]) then
  redis.call('DEL', KEYS[1])
  return -1
end
if stored == ARGV[1] then
  redis.call('DEL', KEYS[1])
  return 1
end
redis.call('HINCRBY', KEYS[1], 'a', 1)
return 0
"""


class RedisStore:
    kind = "redis"

    def __init__(self, url: str):
        self.r = aioredis.from_url(url, decode_responses=True, health_check_interval=30)
        self._rate = self.r.register_script(RATE_LIMIT_LUA)
        self._otp = self.r.register_script(OTP_CHECK_LUA)

    async def get(self, key: str) -> str | None:
        return await self.r.get(key)

    async def set(self, key: str, value: str, ttl: int) -> None:
        await self.r.set(key, value, ex=ttl)

    async def set_nx(self, key: str, value: str, ttl: int) -> bool:
        return bool(await self.r.set(key, value, ex=ttl, nx=True))

    async def delete(self, *keys: str) -> None:
        if keys:
            await self.r.delete(*keys)

    async def getdel(self, key: str) -> str | None:
        return await self.r.getdel(key)

    async def incr(self, key: str) -> int:
        return int(await self.r.incr(key))

    async def sadd(self, key: str, member: str, ttl: int) -> None:
        async with self.r.pipeline(transaction=True) as pipe:
            pipe.sadd(key, member)
            pipe.expire(key, ttl)
            await pipe.execute()

    async def smembers(self, key: str) -> set[str]:
        return set(await self.r.smembers(key))

    async def rate_limit(self, key: str, limit: int, window: int) -> tuple[bool, int]:
        allowed, retry_ms = await self._rate(keys=[key], args=[window * 1000, limit, uuid.uuid4().hex])
        return bool(allowed), (int(retry_ms) + 999) // 1000

    async def otp_set(self, key: str, code_hash: str, ttl: int) -> None:
        async with self.r.pipeline(transaction=True) as pipe:
            pipe.delete(key)
            pipe.hset(key, mapping={"h": code_hash, "a": 0})
            pipe.expire(key, ttl)
            await pipe.execute()

    async def otp_check(self, key: str, code_hash: str, max_attempts: int) -> int:
        return int(await self._otp(keys=[key], args=[code_hash, max_attempts]))

    async def ping(self) -> bool:
        return bool(await self.r.ping())

    async def close(self) -> None:
        await self.r.aclose()


class MemoryStore:
    kind = "memory"

    def __init__(self) -> None:
        self._data: dict[str, tuple[Any, float | None]] = {}

    def _live(self, key: str) -> Any:
        item = self._data.get(key)
        if item is None:
            return None
        value, expires = item
        if expires is not None and expires <= time.monotonic():
            del self._data[key]
            return None
        return value

    def _put(self, key: str, value: Any, ttl: int | None) -> None:
        self._data[key] = (value, time.monotonic() + ttl if ttl else None)

    async def get(self, key: str) -> str | None:
        return self._live(key)

    async def set(self, key: str, value: str, ttl: int) -> None:
        self._put(key, value, ttl)

    async def set_nx(self, key: str, value: str, ttl: int) -> bool:
        if self._live(key) is not None:
            return False
        self._put(key, value, ttl)
        return True

    async def delete(self, *keys: str) -> None:
        for key in keys:
            self._data.pop(key, None)

    async def getdel(self, key: str) -> str | None:
        value = self._live(key)
        self._data.pop(key, None)
        return value

    async def incr(self, key: str) -> int:
        value = int(self._live(key) or 0) + 1
        self._put(key, value, None)
        return value

    async def sadd(self, key: str, member: str, ttl: int) -> None:
        members = self._live(key) or set()
        members.add(member)
        self._put(key, members, ttl)

    async def smembers(self, key: str) -> set[str]:
        return set(self._live(key) or set())

    async def rate_limit(self, key: str, limit: int, window: int) -> tuple[bool, int]:
        now = time.monotonic()
        stamps = [s for s in (self._live(key) or []) if s > now - window]
        if len(stamps) < limit:
            stamps.append(now)
            self._put(key, stamps, window)
            return True, 0
        self._put(key, stamps, window)
        return False, max(1, int(stamps[0] + window - now) + 1)

    async def otp_set(self, key: str, code_hash: str, ttl: int) -> None:
        self._put(key, {"h": code_hash, "a": 0}, ttl)

    async def otp_check(self, key: str, code_hash: str, max_attempts: int) -> int:
        item = self._live(key)
        if item is None:
            return -1
        if item["a"] >= max_attempts:
            self._data.pop(key, None)
            return -1
        if item["h"] == code_hash:
            self._data.pop(key, None)
            return 1
        item["a"] += 1
        return 0

    async def ping(self) -> bool:
        return True

    async def close(self) -> None:
        self._data.clear()


Store = RedisStore | MemoryStore


def make_store(redis_url: str) -> Store:
    return RedisStore(redis_url) if redis_url else MemoryStore()


# Catalog cache -----------------------------------------------------------------------------

CATALOG_VERSION_KEY = "catalog:version"


async def cached_json(store: Store, key: str, ttl: int, loader: Callable[[], Awaitable[Any]]) -> Any:
    """Cache a JSON-serialisable result. Bumping the catalog version invalidates every entry.

    The cache is only an optimisation: if Redis is slow or down, the shop falls back to the database.
    """
    full_key = key
    try:
        version = await store.get(CATALOG_VERSION_KEY) or "0"
        full_key = f"catalog:{version}:{key}"
        hit = await store.get(full_key)
        if hit is not None:
            return json.loads(hit)
    except (aioredis.RedisError, OSError):
        log.warning("Catalog cache unavailable, reading from the database", exc_info=True)
        return await loader()
    value = await loader()
    try:
        await store.set(full_key, json.dumps(value, default=str), ttl)
    except (aioredis.RedisError, OSError):
        log.warning("Could not write to the catalog cache", exc_info=True)
    return value


async def invalidate_catalog(store: Store) -> None:
    await store.incr(CATALOG_VERSION_KEY)
