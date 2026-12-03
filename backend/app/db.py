"""Async engine and session factory. Works with Neon (pooled or direct) and local SQLite."""

import os
import ssl as ssl_lib
from collections.abc import AsyncIterator

from sqlalchemy.engine import make_url
from sqlalchemy.ext.asyncio import AsyncEngine, AsyncSession, async_sessionmaker, create_async_engine

from app.config import get_settings

engine: AsyncEngine | None = None
SessionLocal: async_sessionmaker[AsyncSession] | None = None


def prepare_url(raw: str) -> tuple[str, dict]:
    """Turn a provider connection string into an async SQLAlchemy URL plus connect args."""
    url = make_url(raw)
    connect_args: dict = {}
    driver = url.drivername
    if driver.startswith("sqlite"):
        database = url.database
        if database and database != ":memory:":
            parent = os.path.dirname(os.path.abspath(database))
            os.makedirs(parent, exist_ok=True)
        return url.set(drivername="sqlite+aiosqlite").render_as_string(hide_password=False), connect_args

    if driver in ("postgres", "postgresql", "postgresql+psycopg2", "postgresql+psycopg"):
        url = url.set(drivername="postgresql+asyncpg")
    query = dict(url.query)
    sslmode = query.pop("sslmode", None)
    query.pop("channel_binding", None)
    host = url.host or ""
    if sslmode in ("require", "verify-ca", "verify-full") or host.endswith(".neon.tech"):
        connect_args["ssl"] = ssl_lib.create_default_context()
    if "-pooler" in host:
        # PgBouncer in transaction mode cannot reuse prepared statements.
        connect_args["statement_cache_size"] = 0
        query["prepared_statement_cache_size"] = "0"
    url = url.set(query=query)
    return url.render_as_string(hide_password=False), connect_args


def init_engine(raw_url: str | None = None) -> AsyncEngine:
    global engine, SessionLocal
    settings = get_settings()
    url, connect_args = prepare_url(raw_url or settings.database_url)
    options: dict = {"connect_args": connect_args, "pool_pre_ping": True}
    if not url.startswith("sqlite"):
        # On Vercel many instances can run at once, so each keeps a small pool (Neon's pooler does the rest).
        size, overflow = (2, 2) if os.environ.get("VERCEL") else (5, 5)
        options.update(pool_size=size, max_overflow=overflow, pool_recycle=1800, pool_timeout=10)
    engine = create_async_engine(url, **options)
    SessionLocal = async_sessionmaker(engine, expire_on_commit=False)
    return engine


async def dispose_engine() -> None:
    global engine, SessionLocal
    if engine is not None:
        await engine.dispose()
    engine = None
    SessionLocal = None


async def get_db() -> AsyncIterator[AsyncSession]:
    assert SessionLocal is not None, "database not initialised"
    async with SessionLocal() as session:
        yield session
