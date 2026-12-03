"""Pure ASGI middleware: body size cap, cross-origin write guard, security headers, timing."""

import json
import time
import uuid

from starlette.datastructures import Headers, MutableHeaders
from starlette.types import ASGIApp, Message, Receive, Scope, Send

from app.config import Settings

UNSAFE = {"POST", "PUT", "PATCH", "DELETE"}
NO_STORE_PREFIXES = ("/api/auth", "/api/orders", "/api/admin")


class BodyTooLarge(Exception):
    pass


async def _json_response(send: Send, status: int, detail: str) -> None:
    body = json.dumps({"detail": detail}).encode()
    await send(
        {
            "type": "http.response.start",
            "status": status,
            "headers": [(b"content-type", b"application/json"), (b"content-length", str(len(body)).encode())],
        }
    )
    await send({"type": "http.response.body", "body": body})


class SecurityMiddleware:
    def __init__(self, app: ASGIApp, settings: Settings) -> None:
        self.app = app
        self.settings = settings
        self.origins = set(settings.origins)

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        if scope["type"] != "http":
            await self.app(scope, receive, send)
            return

        headers = Headers(scope=scope)
        method, path = scope["method"], scope["path"]
        started = time.perf_counter()
        request_id = headers.get("x-request-id", "")[:64] or uuid.uuid4().hex[:16]

        length = headers.get("content-length", "")
        if length.isdigit() and int(length) > self.settings.max_body_bytes:
            await _json_response(send, 413, "Request body too large")
            return

        if method in UNSAFE:
            origin = headers.get("origin")
            has_session = "ps_session=" in headers.get("cookie", "")
            if origin is not None and origin.rstrip("/") not in self.origins:
                await _json_response(send, 403, "Origin not allowed")
                return
            if origin is None and has_session:
                await _json_response(send, 403, "Missing Origin header")
                return

        received = 0

        async def limited_receive() -> Message:
            nonlocal received
            message = await receive()
            if message["type"] == "http.request":
                received += len(message.get("body", b""))
                if received > self.settings.max_body_bytes:
                    raise BodyTooLarge
            return message

        response_started = False

        async def send_with_headers(message: Message) -> None:
            nonlocal response_started
            if message["type"] == "http.response.start":
                response_started = True
                out = MutableHeaders(scope=message)
                out["X-Content-Type-Options"] = "nosniff"
                out["X-Frame-Options"] = "DENY"
                out["Referrer-Policy"] = "no-referrer"
                out["X-Request-ID"] = request_id
                out["Server-Timing"] = f"app;dur={(time.perf_counter() - started) * 1000:.1f}"
                if not path.startswith(("/api/docs", "/api/openapi")):
                    out["Content-Security-Policy"] = "default-src 'none'; frame-ancestors 'none'"
                if self.settings.is_production:
                    out["Strict-Transport-Security"] = "max-age=63072000; includeSubDomains"
                if path.startswith(NO_STORE_PREFIXES) and "cache-control" not in out:
                    out["Cache-Control"] = "no-store"
            await send(message)

        try:
            await self.app(scope, limited_receive, send_with_headers)
        except BodyTooLarge:
            if not response_started:
                await _json_response(send, 413, "Request body too large")
