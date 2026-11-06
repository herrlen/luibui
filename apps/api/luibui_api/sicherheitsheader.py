"""Security headers on every API response (SEC-12).

The API answers JSON, PDF, CSV, ZIP and file downloads, never pages to render. So:
- ``Content-Security-Policy: default-src 'none'; frame-ancestors 'none'``: even if a browser
  rendered a response as HTML, nothing in it could load or run;
- ``X-Content-Type-Options: nosniff``, ``X-Frame-Options: DENY``, ``Referrer-Policy: no-referrer``;
- ``Strict-Transport-Security`` for one year with subdomains: api.luibui.com is only reached over
  HTTPS, so browsers never fall back to plain HTTP (they ignore the header on local http);
- ``X-Robots-Tag: noindex, nofollow`` (SEO-1): no API answer belongs in a search index, on
  api.luibui.com nor through the web app's proxy (Next.js does not add headers to proxied answers);
- ``Cache-Control: no-store`` on every response to a request with a session cookie or an
  ``Authorization`` header, so no proxy or browser cache keeps account data. Unauthenticated
  answers keep what the route set.
The interactive docs (``/docs``, only outside production) load their own scripts and keep no CSP.

A plain ASGI middleware, so streamed downloads stay streamed.
"""

from collections.abc import Awaitable, Callable, MutableMapping
from typing import Any

Scope = MutableMapping[str, Any]
Message = MutableMapping[str, Any]
Receive = Callable[[], Awaitable[Message]]
Send = Callable[[Message], Awaitable[None]]
ASGIApp = Callable[[Scope, Receive, Send], Awaitable[None]]

CSP = b"default-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'"
IMMER: tuple[tuple[bytes, bytes], ...] = (
    (b"x-content-type-options", b"nosniff"),
    (b"x-frame-options", b"DENY"),
    (b"referrer-policy", b"no-referrer"),
    (b"strict-transport-security", b"max-age=31536000; includeSubDomains"),
    (b"x-robots-tag", b"noindex, nofollow"),
)
OHNE_CSP = ("/docs", "/openapi.json")


def _angemeldet(scope: Scope) -> bool:
    for name, wert in scope.get("headers", []):
        if name == b"authorization":
            return True
        if name == b"cookie" and b"luibui_session=" in wert:  # __Host-luibui_session too
            return True
    return False


class SicherheitsHeader:
    def __init__(self, app: ASGIApp) -> None:
        self.app = app

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        if scope["type"] != "http":
            await self.app(scope, receive, send)
            return
        mit_csp = not str(scope.get("path", "")).startswith(OHNE_CSP)
        angemeldet = _angemeldet(scope)

        async def senden(message: Message) -> None:
            if message["type"] == "http.response.start":
                # A route's own "no-store" (e.g. "private, no-store") stays; anything else that
                # would let an authenticated answer be cached is replaced.
                headers = [
                    (k, v)
                    for k, v in message.get("headers", [])
                    if not (angemeldet and k.lower() == b"cache-control" and b"no-store" not in v)
                ]
                vorhanden = {k.lower() for k, _ in headers}
                headers += [(k, v) for k, v in IMMER if k not in vorhanden]
                if mit_csp and b"content-security-policy" not in vorhanden:
                    headers.append((b"content-security-policy", CSP))
                if angemeldet and b"cache-control" not in vorhanden:
                    headers.append((b"cache-control", b"no-store"))
                message["headers"] = headers
            await send(message)

        await self.app(scope, receive, senden)
