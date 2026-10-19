import { expect, test, type BrowserContext, type Page, type TestInfo } from "@playwright/test";

import { APP_URL, MARKETING_URL } from "../playwright.config";

/*
 * Inventory of cookies, browser storage and foreign hosts (privacy policy section 8, ADR-004):
 * every public page from the sitemap, a quick scan with its report, the sign-in pages of the
 * developer area, the language toggle and the objection toggle. Whatever lands in the browser
 * must be on the list below; it matches the table in the privacy policy. Something new belongs
 * there first (and if it is not technically necessary, it needs consent, and then a banner).
 *
 * Signed-in pages need the real API (session cookie from the API); their cookies
 * (__Host-luibui_session, luibui_geraet) are set by apps/api and covered by its tests.
 *
 * The table of the run is attached as "speicher.md".
 */

/** Technically necessary (§ 25 (2) no. 2 TDDDG), see the privacy policy, section 8. */
const ERLAUBTE_COOKIES = new Set([
  "luibui_sprache", // language, only after a click on DE | EN
  "luibui_widerspruch", // objection to the measurement, only after a click on the toggle
]);

type CookieZeile = { name: string; domain: string; httpOnly: boolean; secure: boolean; sameSite: string; laufzeit: string; wo: Set<string> };
type SpeicherZeile = { art: string; herkunft: string; schluessel: string; wo: Set<string> };

const cookies = new Map<string, CookieZeile>();
const speicher = new Map<string, SpeicherZeile>();
const fremd = new Map<string, Set<string>>();
const LOKAL = new Set(["localhost", "app.localhost", "127.0.0.1"]);

test.describe.configure({ mode: "serial" });

function laufzeit(expires: number): string {
  if (expires < 0) return "Sitzung";
  const s = expires - Date.now() / 1000;
  return s > 2 * 86_400 ? `${Math.round(s / 86_400)} Tage` : `${Math.round(s / 3_600)} Stunden`;
}

/** Record foreign hosts and abort them: no test run talks to the network. */
async function beobachten(context: BrowserContext, wo: string): Promise<void> {
  await context.route(
    (url) => url.protocol.startsWith("http") && !LOKAL.has(url.hostname),
    async (route) => {
      const host = new URL(route.request().url()).hostname;
      (fremd.get(host) ?? fremd.set(host, new Set()).get(host)!).add(wo);
      await route.abort();
    },
  );
}

async function aufnehmen(page: Page, wo: string): Promise<void> {
  await page.waitForLoadState("load");
  // The tracker and lazily loaded parts get a moment
  await page.waitForTimeout(400);
  for (const c of await page.context().cookies()) {
    const k = `${c.name}@${c.domain}`;
    const z = cookies.get(k) ?? { name: c.name, domain: c.domain, httpOnly: c.httpOnly, secure: c.secure, sameSite: c.sameSite, laufzeit: laufzeit(c.expires), wo: new Set<string>() };
    z.wo.add(wo);
    cookies.set(k, z);
  }
  const gefunden = await page.evaluate(async () => {
    const out: { art: string; schluessel: string }[] = [];
    try {
      for (const k of Object.keys(localStorage)) out.push({ art: "localStorage", schluessel: k });
      for (const k of Object.keys(sessionStorage)) out.push({ art: "sessionStorage", schluessel: k });
      for (const db of await indexedDB.databases()) out.push({ art: "IndexedDB", schluessel: db.name ?? "" });
      for (const k of await caches.keys()) out.push({ art: "Cache Storage", schluessel: k });
      for (const r of await navigator.serviceWorker.getRegistrations()) out.push({ art: "Service Worker", schluessel: r.scope });
    } catch {
      // error page without storage
    }
    return { herkunft: location.origin, out };
  });
  for (const { art, schluessel } of gefunden.out) {
    const id = `${art}:${gefunden.herkunft}:${schluessel}`;
    const z = speicher.get(id) ?? { art, herkunft: gefunden.herkunft, schluessel, wo: new Set<string>() };
    z.wo.add(wo);
    speicher.set(id, z);
  }
}

async function besuchen(page: Page, url: string, ok = true): Promise<void> {
  const res = await page.goto(url);
  if (ok) expect(res?.status(), url).toBeLessThan(400);
  await aufnehmen(page, `${new URL(url).host}${new URL(url).pathname}`);
}

function tabelle(): string {
  return [
    "| Cookie | Domain | HttpOnly | Secure | SameSite | Laufzeit | gesehen auf |",
    "| --- | --- | --- | --- | --- | --- | --- |",
    ...[...cookies.values()].map(
      (c) => `| ${c.name} | ${c.domain} | ${c.httpOnly ? "ja" : "nein"} | ${c.secure ? "ja" : "nein"} | ${c.sameSite} | ${c.laufzeit} | ${[...c.wo].slice(0, 3).join(", ")} |`,
    ),
    "",
    "| Speicher | Herkunft | Schlüssel | gesehen auf |",
    "| --- | --- | --- | --- |",
    ...[...speicher.values()].map((s) => `| ${s.art} | ${s.herkunft} | ${s.schluessel} | ${[...s.wo].slice(0, 3).join(", ")} |`),
    "",
    "| Fremder Host | bei |",
    "| --- | --- |",
    ...[...fremd].map(([h, wo]) => `| ${h} | ${[...wo].join(", ")} |`),
  ].join("\n");
}

test.afterAll(() => {
  console.log(`\nBestandsaufnahme Cookies und Speicher\n\n${tabelle()}\n`);
});

async function bericht(testInfo: TestInfo) {
  await testInfo.attach("speicher.md", { body: tabelle(), contentType: "text/markdown" });
}

test("public site and quick scan, anonymous: no cookies, no storage, no foreign hosts", async ({ browser }, testInfo) => {
  test.setTimeout(120_000);
  const context = await browser.newContext();
  await beobachten(context, "Website anonym");
  const page = await context.newPage();
  const sitemap = await (await fetch(`${MARKETING_URL}/sitemap.xml`)).text();
  const urls = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => `${MARKETING_URL}${new URL(m[1]).pathname}`);
  expect(urls.length).toBeGreaterThanOrEqual(9);
  for (const url of urls) await besuchen(page, url);

  // Quick scan with a public repository, report page while it runs and when it is done
  await besuchen(page, `${MARKETING_URL}/`);
  await page.getByRole("radio", { name: "Öffentliches Repository" }).click();
  await page.getByLabel("Adresse des öffentlichen Repositorys").fill("https://github.com/besitzer/skill");
  await page.getByRole("button", { name: "Prüfen", exact: true }).click();
  await page.waitForURL(/\/schnellscan\//);
  await aufnehmen(page, "/schnellscan/:id (läuft)");
  await expect(page.getByRole("link", { name: "CSV" })).toBeVisible({ timeout: 15_000 });
  await aufnehmen(page, "/schnellscan/:id (fertig)");
  await besuchen(page, `${MARKETING_URL}/bericht/unbekannt`, false);

  expect(await context.cookies()).toEqual([]);
  expect([...speicher.values()]).toEqual([]);
  expect([...fremd.keys()]).toEqual([]);
  await bericht(testInfo);
  await context.close();
});

test("developer area sign-in pages, language and objection toggles: only the listed cookies", async ({ browser }, testInfo) => {
  const context = await browser.newContext();
  await beobachten(context, "App");
  const page = await context.newPage();
  for (const pfad of ["/anmelden", "/registrieren", "/passwort-vergessen", "/datenschutz", "/impressum", "/kontakt"]) {
    await besuchen(page, `${APP_URL}${pfad}`);
  }
  await besuchen(page, `${APP_URL}/bestaetigen?token=x`);
  expect(await context.cookies()).toEqual([]);

  // Language (only after a click), on the public site
  await besuchen(page, `${MARKETING_URL}/`);
  await page.getByRole("button", { name: "English" }).first().click();
  await expect(page.locator("html")).toHaveAttribute("lang", "en");
  await aufnehmen(page, "/ (nach Klick EN)");

  // Objection (only after a click)
  await besuchen(page, `${MARKETING_URL}/datenschutz`);
  await page.getByRole("button", { name: "Messung in diesem Browser deaktivieren" }).click();
  await expect(page.locator("#messung-stand")).toContainText("deaktiviert");
  await aufnehmen(page, "/datenschutz (nach Widerspruch)");

  await bericht(testInfo);
  expect([...cookies.values()].map((c) => c.name).sort()).toEqual(["luibui_sprache", "luibui_widerspruch"]);
  for (const c of cookies.values()) expect([...ERLAUBTE_COOKIES], c.name).toContain(c.name);
  expect([...speicher.values()]).toEqual([]);
  expect([...fremd.keys()]).toEqual([]);
  await context.close();
});
