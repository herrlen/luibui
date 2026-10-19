import { NextResponse, type NextRequest } from "next/server";

// One Next.js app, two hosts (CLAUDE.md, Konzept §3): app.luibui.com is the developer area, every
// other host (luibui.com) the public site. Internally the pages live under /entwickler and
// /oeffentlich; those prefixes are never reachable directly.
const BEREICHE = ["/entwickler", "/oeffentlich"];

/**
 * Content-Security-Policy with a fresh nonce per request (SEC-12). Next.js reads the nonce from
 * the request's CSP header and puts it on its own scripts; every page renders per request
 * anyway (the root layout reads the language cookie). Inline styles stay allowed: React style
 * attributes cannot carry a nonce. Development keeps no CSP (React Refresh needs eval).
 */
export function csp(nonce: string): string {
  return [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'`,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data:",
    "font-src 'self'",
    "connect-src 'self'",
    "frame-ancestors 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "object-src 'none'",
  ].join("; ");
}

/** The developer area is never indexed (SEO-1); next.config.ts sets the same on paths the middleware skips. */
const NOINDEX = "noindex, nofollow";

export function middleware(req: NextRequest) {
  const { pathname, search } = req.nextUrl;
  const host = (req.headers.get("host") ?? "").toLowerCase();
  // www.luibui.com → luibui.com (SEO-1). mittwald already redirects www at the virtual host; this
  // only answers if such a request ever reaches the app. Fixed origin, never the Host header.
  if (host === "www.luibui.com" || host.startsWith("www.luibui.com:")) {
    return NextResponse.redirect(`https://luibui.com${pathname}${search}`, 301);
  }
  const app = host.startsWith("app.");
  if (BEREICHE.some((b) => pathname === b || pathname.startsWith(`${b}/`))) {
    const res = new NextResponse("Nicht gefunden", { status: 404 });
    if (app) res.headers.set("X-Robots-Tag", NOINDEX);
    return res;
  }
  const bereich = app ? "/entwickler" : "/oeffentlich";
  const url = req.nextUrl.clone();
  url.pathname = bereich + (pathname === "/" ? "" : pathname);
  let res: NextResponse;
  if (process.env.NODE_ENV !== "production") {
    res = NextResponse.rewrite(url);
  } else {
    const nonce = btoa(crypto.randomUUID());
    const richtlinie = csp(nonce);
    const headers = new Headers(req.headers);
    headers.set("x-nonce", nonce);
    headers.set("content-security-policy", richtlinie);
    res = NextResponse.rewrite(url, { request: { headers } });
    res.headers.set("Content-Security-Policy", richtlinie);
  }
  if (app) res.headers.set("X-Robots-Tag", NOINDEX);
  return res;
}

export const config = {
  // Files from public/ are served as they are, on both hosts; so are the Matomo proxy (/stat,
  // app/stat/route.ts) and its tracker (/stat.js, ADR-004).
  matcher: [
    "/((?!_next/|api/|healthz|\\.well-known/security\\.txt|favicon\\.(?:ico|svg)|apple-touch-icon\\.png|beispielbericht\\.pdf|robots\\.txt|stat$|stat\\.js$).*)",
  ],
};
