"""Request dependencies: store, session, CSRF check, admin guard and rate limits."""

import hmac
from collections.abc import Awaitable, Callable

from fastapi import Depends, HTTPException, Request, Response, status

from app.cache import Store
from app.config import get_settings
from app.security import client_ip
from app.sessions import SessionData, load_session

SESSION_COOKIE = "ps_session"
CSRF_COOKIE = "ps_csrf"  # readable by the page so it can echo the value in X-CSRF-Token
HINT_COOKIE = "ps_auth"  # "1" while signed in: lets the page skip the /me request when signed out
SAFE_METHODS = {"GET", "HEAD", "OPTIONS"}


def get_store(request: Request) -> Store:
    return request.app.state.store


async def optional_session(request: Request, store: Store = Depends(get_store)) -> SessionData | None:
    return await load_session(store, request.cookies.get(SESSION_COOKIE))


async def authed(request: Request, session: SessionData | None = Depends(optional_session)) -> SessionData:
    if session is None:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Please sign in")
    if request.method not in SAFE_METHODS:
        sent = request.headers.get("x-csrf-token", "")
        if not sent or not hmac.compare_digest(sent, session.csrf):
            raise HTTPException(status.HTTP_403_FORBIDDEN, "Invalid CSRF token")
    return session


async def admin(session: SessionData = Depends(authed)) -> SessionData:
    if session.role != "ADMIN":
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Admin access required")
    return session


def set_auth_cookies(response: Response, token: str, csrf: str, role: str) -> None:
    settings = get_settings()
    ttl = settings.admin_session_ttl_seconds if role == "ADMIN" else settings.session_ttl_seconds
    common = {"max_age": ttl, "path": "/", "samesite": "lax", "secure": settings.is_production}
    response.set_cookie(SESSION_COOKIE, token, httponly=True, **common)
    response.set_cookie(CSRF_COOKIE, csrf, httponly=False, **common)
    response.set_cookie(HINT_COOKIE, "1", httponly=False, **common)


def clear_auth_cookies(response: Response) -> None:
    for name in (SESSION_COOKIE, CSRF_COOKIE, HINT_COOKIE):
        response.delete_cookie(name, path="/")


async def check_limit(request: Request, store: Store, name: str, ident: str, limit: int, window: int) -> None:
    allowed, retry_after = await store.rate_limit(f"rl:{name}:{ident}", limit, window)
    if not allowed:
        raise HTTPException(
            status.HTTP_429_TOO_MANY_REQUESTS,
            "Too many attempts. Please wait a little and try again.",
            headers={"Retry-After": str(retry_after)},
        )


def ip_limit(name: str, limit: int, window: int) -> Callable[..., Awaitable[None]]:
    async def dependency(request: Request, store: Store = Depends(get_store)) -> None:
        await check_limit(request, store, name, client_ip(request), limit, window)

    return dependency
