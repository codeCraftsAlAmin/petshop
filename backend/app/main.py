import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.middleware.gzip import GZipMiddleware
from fastapi.responses import JSONResponse
from sqlalchemy import text

from app import db
from app.cache import make_store
from app.config import get_settings
from app.middleware import SecurityMiddleware
from app.routers import admin, auth, catalog, orders

log = logging.getLogger("petshop")


@asynccontextmanager
async def lifespan(app: FastAPI):
    settings = get_settings()
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s %(message)s")
    if settings.sentry_dsn:
        try:
            import sentry_sdk

            sentry_sdk.init(dsn=settings.sentry_dsn, environment=settings.environment, traces_sample_rate=0.05)
        except ImportError:
            log.warning("SENTRY_DSN is set but sentry-sdk isn't installed")
    db.init_engine()
    app.state.store = make_store(settings.redis_url)
    if app.state.store.kind == "memory":
        log.warning("Using the in-memory store: sessions and rate limits reset on restart (development only)")
    yield
    await app.state.store.close()
    await db.dispose_engine()


def create_app() -> FastAPI:
    settings = get_settings()
    docs = not settings.is_production
    app = FastAPI(
        title="Petshop API",
        lifespan=lifespan,
        docs_url="/api/docs" if docs else None,
        redoc_url=None,
        openapi_url="/api/openapi.json" if docs else None,
    )

    # Added last runs first: security checks wrap everything else.
    app.add_middleware(GZipMiddleware, minimum_size=600)
    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.origins,
        allow_credentials=True,
        allow_methods=["GET", "POST", "PATCH", "DELETE"],
        allow_headers=["Content-Type", "X-CSRF-Token", "Idempotency-Key"],
        max_age=600,
    )
    app.add_middleware(SecurityMiddleware, settings=settings)

    @app.exception_handler(RequestValidationError)
    async def validation_error(request: Request, exc: RequestValidationError):
        # Short, readable messages; never echo the submitted values (they may be passwords).
        first = exc.errors()[0] if exc.errors() else {}
        field = ".".join(str(p) for p in first.get("loc", [])[1:]) or "request"
        return JSONResponse({"detail": f"{field}: {first.get('msg', 'invalid value')}"}, status_code=422)

    @app.exception_handler(Exception)
    async def unhandled(request: Request, exc: Exception):
        log.exception("Unhandled error on %s %s", request.method, request.url.path)
        return JSONResponse({"detail": "Something went wrong on our side."}, status_code=500)

    for module in (auth, catalog, orders, admin):
        app.include_router(module.router, prefix="/api")

    @app.get("/api/health", include_in_schema=False)
    async def health():
        return {"status": "ok"}

    @app.get("/api/ready", include_in_schema=False)
    async def ready(request: Request):
        async with db.SessionLocal() as session:
            await session.execute(text("SELECT 1"))
        await request.app.state.store.ping()
        return {"status": "ready"}

    return app


app = create_app()
