import { request as httpRequest } from "node:http";

import { expect, test } from "@playwright/test";

import { APP_URL, MARKETING_URL, PORT } from "../playwright.config";

/*
 * Indexing (SEO-1, ADR-004): luibui.com is indexed, app.luibui.com never; quick-scan results,
 * shared reports and badges carry noindex instead of a robots.txt block, so crawlers can see it.
 * API answers carry the header from the API itself (apps/api sicherheitsheader.py, pytest).
 */

/** GET without following redirects; Node does not resolve app.localhost, so the Host header says it. */
function kopf(url: string, host = new URL(url).host): Promise<{ status?: number; robots: string | null; location?: string; text: string }> {
  const u = new URL(url);
  return new Promise((resolve, reject) => {
    const req = httpRequest({ host: "127.0.0.1", port: PORT, path: u.pathname + u.search, headers: { host } }, (res) => {
      let text = "";
      res.on("data", (c: Buffer) => (text += c.toString("utf8")));
      res.on("end", () =>
        resolve({ status: res.statusCode, robots: (res.headers["x-robots-tag"] as string | undefined) ?? null, location: res.headers.location, text }),
      );
    });
    req.on("error", reject);
    req.end();
  });
}

test("robots.txt per host: nothing blocked that carries noindex, sitemap on the fixed origin", async () => {
  const oeffentlich = await kopf(`${MARKETING_URL}/robots.txt`);
  expect(oeffentlich.text).toBe("User-agent: *\nAllow: /\nDisallow: /api/\n\nSitemap: https://luibui.com/sitemap.xml\n");
  const app = await kopf(`${APP_URL}/robots.txt`);
  expect(app.text).toBe("User-agent: *\nAllow: /\n");
  expect(app.robots).toBe("noindex, nofollow");
});

test("sitemap only on luibui.com, with fixed addresses", async () => {
  const s = await kopf(`${MARKETING_URL}/sitemap.xml`);
  expect(s.status).toBe(200);
  expect(s.text).toContain("<loc>https://luibui.com/datenschutz</loc>");
  expect(s.text).not.toContain("localhost");
  expect((await kopf(`${APP_URL}/sitemap.xml`)).status).toBe(404);
});

test("X-Robots-Tag on the developer area, results, shared reports and badges; never on public pages", async () => {
  for (const url of [
    `${APP_URL}/anmelden`,
    `${APP_URL}/registrieren`,
    `${APP_URL}/datenschutz`,
    `${APP_URL}/gibt-es-nicht`,
    `${APP_URL}/healthz`,
    `${MARKETING_URL}/schnellscan/x`,
    `${MARKETING_URL}/bericht/x`,
    `${MARKETING_URL}/badge/acme/wetter.svg`,
    `${MARKETING_URL}/stat`,
  ]) {
    expect((await kopf(url)).robots, url).toBe("noindex, nofollow");
  }
  for (const pfad of ["/", "/doku", "/so-pruefen-wir", "/pakete", "/datenschutz", "/impressum", "/kontakt"]) {
    expect((await kopf(`${MARKETING_URL}${pfad}`)).robots, pfad).toBeNull();
  }
});

test("meta robots and canonical", async ({ page }) => {
  await page.goto(`${APP_URL}/anmelden`);
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", "noindex, nofollow");
  for (const pfad of ["/doku", "/datenschutz", "/impressum", "/nutzungsbedingungen", "/widerruf", "/kontakt", "/pakete", "/so-pruefen-wir"]) {
    await page.goto(`${MARKETING_URL}${pfad}`);
    await expect(page.locator('link[rel="canonical"]'), pfad).toHaveAttribute("href", `https://luibui.com${pfad}`);
    await expect(page.locator('meta[name="robots"]'), pfad).toHaveCount(0);
  }
});

test("www.luibui.com answers 301 to luibui.com if it ever reaches the app", async () => {
  const antwort = await kopf(`${MARKETING_URL}/doku?a=1`, "www.luibui.com");
  expect([antwort.status, antwort.location]).toEqual([301, "https://luibui.com/doku?a=1"]);
});
