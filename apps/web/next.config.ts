import type { NextConfig } from "next";

// The API is reached through this app so the session cookie stays host-only on app.luibui.com
// (CLAUDE.md rule 11). On the public site only the quick scan routes are passed through.
// Evaluated at build time; the service name "api" resolves in Compose and on mittwald.
const API = process.env.API_INTERNAL_URL ?? "http://api:8000";

// The Content-Security-Policy with a per-request nonce comes from middleware.ts (SEC-12).
// HSTS: luibui.com and all its subdomains are served only over HTTPS (mittwald, Let's Encrypt);
// browsers ignore the header on local http.
const securityHeaders = [
  { key: "Strict-Transport-Security", value: "max-age=31536000; includeSubDomains" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
];

const config: NextConfig = {
  output: "standalone",
  poweredByHeader: false,
  reactStrictMode: true,
  experimental: {
    // Uploads are proxied to the API; without this Next.js cuts request bodies at 10 MB. The API
    // itself refuses more than 60 MB (UPLOAD_MAX_BYTES) before reading the body.
    middlewareClientMaxBodySize: "61mb",
  },
  async headers() {
    // SEO-1: nothing on app.luibui.com is indexed, nor quick-scan results, shared reports and
    // badges on luibui.com (robots.txt lets crawlers in, so they see this). Answers proxied to the
    // API (rewrites below) get no headers from here; the API sets X-Robots-Tag itself.
    const noindex = [{ key: "X-Robots-Tag", value: "noindex, nofollow" }];
    return [
      { source: "/:path*", headers: securityHeaders },
      { source: "/:path*", has: [{ type: "host", value: "app\\..*" }], headers: noindex },
      ...["/api/:path*", "/schnellscan/:path*", "/bericht/:path*", "/badge/:path*", "/healthz", "/stat", "/stat.js"].map(
        (source) => ({ source, headers: noindex }),
      ),
    ];
  },
  async rewrites() {
    return {
      beforeFiles: [
        {
          source: "/api/v1/:path*",
          has: [{ type: "host", value: "app\\..*" }],
          destination: `${API}/api/v1/:path*`,
        },
        { source: "/api/v1/quickscans", destination: `${API}/api/v1/quickscans` },
        { source: "/api/v1/quickscans/:id", destination: `${API}/api/v1/quickscans/:id` },
        {
          source: "/api/v1/quickscans/:id/bericht.pdf",
          destination: `${API}/api/v1/quickscans/:id/bericht.pdf`,
        },
        { source: "/api/v1/kontakt", destination: `${API}/api/v1/kontakt` },
        // Public register reads (S4-2, S4-3): package info, archives, the signing key.
        { source: "/api/v1/register/pakete/:path*", destination: `${API}/api/v1/register/pakete/:path*` },
        { source: "/api/v1/register/schluessel", destination: `${API}/api/v1/register/schluessel` },
      ],
      afterFiles: [],
      fallback: [],
    };
  },
};

export default config;
