from app.config import Settings


async def test_security_headers_on_every_response(anon):
    r = await anon.get("/api/health")
    assert r.headers["x-content-type-options"] == "nosniff"
    assert r.headers["x-frame-options"] == "DENY"
    assert r.headers["referrer-policy"] == "no-referrer"
    assert "frame-ancestors 'none'" in r.headers["content-security-policy"]
    assert "x-request-id" in r.headers and "server-timing" in r.headers


async def test_private_endpoints_are_never_cached(customer):
    for path in ("/api/auth/me", "/api/orders"):
        assert (await customer.get(path)).headers["cache-control"] == "no-store"


async def test_oversized_body_rejected(anon):
    r = await anon.post("/api/auth/login", content=b"x" * (300 * 1024), headers={"Content-Type": "application/json"})
    assert r.status_code == 413


async def test_cors_allows_only_listed_origin(anon):
    ok = await anon.options(
        "/api/products", headers={"Origin": "http://localhost:3000", "Access-Control-Request-Method": "GET"}
    )
    assert ok.headers.get("access-control-allow-origin") == "http://localhost:3000"
    assert ok.headers.get("access-control-allow-credentials") == "true"
    bad = await anon.options(
        "/api/products", headers={"Origin": "https://evil.example", "Access-Control-Request-Method": "GET"}
    )
    assert "access-control-allow-origin" not in bad.headers


async def test_unhandled_errors_do_not_leak_details(monkeypatch):
    import httpx

    from app.main import app
    from app.services import catalog

    async def boom(*a, **k):
        raise RuntimeError("secret database password in message")

    monkeypatch.setattr(catalog, "list_products", boom)
    transport = httpx.ASGITransport(app=app, raise_app_exceptions=False)
    async with httpx.AsyncClient(transport=transport, base_url="http://test") as client:
        r = await client.get("/api/products", params={"q": "uniq-no-cache-1"})
    assert r.status_code == 500
    assert "secret" not in r.text


def test_production_config_refuses_unsafe_settings():
    import pytest

    with pytest.raises(ValueError) as err:
        Settings(environment="production", secret_key="dev-only-short", redis_url="", smtp_host="", _env_file=None)
    text = str(err.value)
    assert "SECRET_KEY" in text and "REDIS_URL" in text and "PostgreSQL" in text


def test_production_config_accepts_safe_settings():
    s = Settings(
        environment="production", secret_key="x" * 40, redis_url="redis://r", smtp_host="smtp.example.com",
        database_url="postgresql+asyncpg://u:p@h/db", _env_file=None,
    )
    assert s.is_production


async def test_docs_hidden_in_production_app(monkeypatch):
    import app.main as main
    from app.config import get_settings

    get_settings.cache_clear()
    monkeypatch.setenv("ENVIRONMENT", "production")
    monkeypatch.setenv("SECRET_KEY", "y" * 40)
    monkeypatch.setenv("REDIS_URL", "redis://x")
    monkeypatch.setenv("SMTP_HOST", "smtp.example.com")
    monkeypatch.setenv("DATABASE_URL", "postgresql+asyncpg://u:p@h/db")
    try:
        prod = main.create_app()
        assert prod.docs_url is None and prod.openapi_url is None
    finally:
        get_settings.cache_clear()
