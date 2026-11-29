"""Protections for running at a public web address: origins, response headers and body size."""

from collections.abc import Callable, Mapping
from urllib.parse import urlsplit

from fastapi import FastAPI, HTTPException, Request, Response
from fastapi.middleware.cors import CORSMiddleware

LOCAL_HOSTS = {"localhost", "127.0.0.1"}

SECURITY_HEADERS = {
    "Content-Security-Policy": (
        "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; "
        "media-src 'self' blob:; connect-src 'self'; base-uri 'none'; frame-ancestors 'none'"
    ),
    "X-Content-Type-Options": "nosniff",
    "Referrer-Policy": "no-referrer",
    "Permissions-Policy": "microphone=(self)",
}


def allowed_origins(env: Mapping[str, str]) -> list[str]:
    """Other addresses that may call the API, from ALLOWED_ORIGINS. Exact matches, no wildcard.

    HTTPS only, except pages served by the device itself (local development and the mobile app).
    """
    found = []
    for item in env.get("ALLOWED_ORIGINS", "").split(","):
        origin = item.strip().rstrip("/")
        parts = urlsplit(origin)
        local = parts.scheme in ("http", "capacitor") and parts.hostname in LOCAL_HOSTS
        extra = parts.path or parts.query or parts.fragment
        if (
            parts.hostname
            and (parts.scheme == "https" or local)
            and not extra
            and "*" not in origin
        ):
            found.append(origin)
    return found


class BodyLimit:
    """Rejects a body over the limit, whether or not the sender declared its length."""

    def __init__(self, app, limit: Callable[[str], int]) -> None:
        self.app, self.limit = app, limit

    async def __call__(self, scope, receive, send) -> None:
        if scope["type"] != "http":
            await self.app(scope, receive, send)
            return
        limit = self.limit(scope["path"])
        declared = dict(scope["headers"]).get(b"content-length", b"0")
        if not declared.isdigit() or int(declared) > limit:
            await Response(status_code=413)(scope, receive, send)
            return
        received = 0

        async def counted():
            nonlocal received
            message = await receive()
            received += len(message.get("body", b""))
            if received > limit:
                raise HTTPException(status_code=413, detail="Request too large")
            return message

        await self.app(scope, counted, send)


async def _headers(request: Request, call_next) -> Response:
    response = await call_next(request)
    response.headers.update(SECURITY_HEADERS)
    proto = request.headers.get("x-forwarded-proto", request.url.scheme)
    if proto == "https":
        response.headers["Strict-Transport-Security"] = "max-age=31536000"
    path = request.url.path
    if path.startswith("/api/"):
        response.headers["Cache-Control"] = "no-store"
    elif path.startswith("/audio/") and response.status_code == 200:
        # Clip names are hashes of their text, so a name never gets new content.
        response.headers["Cache-Control"] = "public, max-age=31536000, immutable"
    return response


def harden(app: FastAPI, origins: list[str], body_limit: Callable[[str], int]) -> None:
    """Adds the protections. The middleware added last runs first."""
    app.add_middleware(BodyLimit, limit=body_limit)
    app.middleware("http")(_headers)
    if origins:
        app.add_middleware(
            CORSMiddleware,
            allow_origins=origins,
            allow_methods=["GET", "POST"],
            allow_headers=["content-type"],
            max_age=600,
        )
