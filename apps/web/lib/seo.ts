// robots.txt and sitemap for the two hosts (SEO-1). luibui.com is indexed; app.luibui.com
// (developer area, sign-in) never is. Neither robots.txt blocks those pages: a crawler that may not
// fetch a page never sees its noindex, and a blocked address can still show up as "indexed, though
// blocked". The noindex comes from the X-Robots-Tag header (next.config.ts, middleware.ts) and the
// robots meta tag: on every app.luibui.com response, on the API, on quick-scan results, shared
// reports and badges. Canonical addresses and the sitemap use the fixed origin, never the Host
// header.

/** The one public origin for canonical links and the sitemap (www and luibui.de redirect here). */
export const BASIS_URL = "https://luibui.com";

export const OEFFENTLICHE_SEITEN = [
  "/",
  "/so-pruefen-wir",
  "/doku",
  "/pakete",
  "/impressum",
  "/datenschutz",
  "/nutzungsbedingungen",
  "/widerruf",
  "/kontakt",
] as const;

export function robotsTxt(host: string): string {
  if (host.toLowerCase().startsWith("app.")) {
    return "User-agent: *\nAllow: /\n";
  }
  return ["User-agent: *", "Allow: /", "Disallow: /api/", "", `Sitemap: ${BASIS_URL}/sitemap.xml`, ""].join("\n");
}

export function sitemapXml(basis: string, weitere: string[] = []): string {
  const eintraege = [...OEFFENTLICHE_SEITEN, ...weitere].map(
    (pfad) => `  <url><loc>${basis}${pfad === "/" ? "/" : pfad}</loc></url>`,
  );
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    ...eintraege,
    "</urlset>",
    "",
  ].join("\n");
}
