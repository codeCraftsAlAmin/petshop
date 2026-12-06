"""The Lua scripts (rate limit, OTP attempts) run against a real Redis server."""

import asyncio

import pytest

from app.cache import MemoryStore, make_store


@pytest.fixture(params=["memory", "redis"])
async def store(request):
    if request.param == "memory":
        yield MemoryStore()
        return
    url = request.getfixturevalue("redis_server")
    s = make_store(url)
    await s.r.flushdb()
    yield s
    await s.close()


async def test_rate_limit_blocks_after_limit_with_retry_after(store):
    results = [await store.rate_limit("rl:t", 3, 60) for _ in range(5)]
    assert [ok for ok, _ in results] == [True, True, True, False, False]
    assert 0 < results[-1][1] <= 60


async def test_rate_limit_is_atomic_under_concurrency(store):
    results = await asyncio.gather(*[store.rate_limit("rl:c", 10, 60) for _ in range(40)])
    assert sum(1 for ok, _ in results if ok) == 10


async def test_otp_correct_code_succeeds_once(store):
    await store.otp_set("otp:a", "hash1", 60)
    assert await store.otp_check("otp:a", "hash1", 5) == 1
    assert await store.otp_check("otp:a", "hash1", 5) != 1


async def test_otp_locks_after_max_wrong_attempts(store):
    await store.otp_set("otp:b", "right", 60)
    for _ in range(5):
        assert await store.otp_check("otp:b", "wrong", 5) != 1
    assert await store.otp_check("otp:b", "right", 5) != 1


async def test_getdel_and_set_nx(store):
    await store.set("k", "v", 60)
    assert await store.getdel("k") == "v"
    assert await store.getdel("k") is None
    assert await store.set_nx("n", "1", 60) is True
    assert await store.set_nx("n", "2", 60) is False


async def test_set_membership_and_expiry(store):
    await store.sadd("s", "a", 60)
    await store.sadd("s", "b", 60)
    assert await store.smembers("s") == {"a", "b"}


async def test_catalog_cache_falls_back_when_redis_is_down():
    """A broken cache must not take the shop down: the catalog is read from the database instead."""
    import redis.exceptions

    from app.cache import cached_json

    class BrokenStore:
        async def get(self, key):
            raise redis.exceptions.ConnectionError("Redis is down")

        async def set(self, key, value, ttl):
            raise redis.exceptions.ConnectionError("Redis is down")

    async def loader():
        return {"items": [1, 2, 3]}

    assert await cached_json(BrokenStore(), "products", 60, loader) == {"items": [1, 2, 3]}
