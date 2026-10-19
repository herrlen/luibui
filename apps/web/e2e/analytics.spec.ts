import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { createServer, type Server } from "node:http";
import path from "node:path";

import { expect, test, type Browser, type Page } from "@playwright/test";

import { APP_URL, MARKETING_URL, MATOMO_PORT, MATOMO_SITE_ID, MATOMO_TOKEN } from "../playwright.config";

/*
 * Reach measurement (ADR-004): the browser only talks to /stat, the web app forwards to Matomo.
 * A stand-in Matomo (MATOMO_URL of the test server) collects what arrives. Every test has its own
 * User-Agent, which /stat passes on, so hits can be told apart.
 */

type Hit = { ua: string; params: URLSearchParams };
const hits: Hit[] = [];
/** What the visitor types in the quick scan (the stand-in API echoes it into the report). */
const GEHEIM = "https://github.com/geheim-besitzer/geheimes-repo";
let server: Server;

test.describe.configure({ mode: "serial" });

test.beforeAll(async () => {
  server = createServer((req, res) => {
    let body = "";
    req.on("data", (c: Buffer) => (body += c.toString("utf8")));
    req.on("end", () => {
      if (req.url?.startsWith("/matomo.php")) hits.push({ ua: req.headers["user-agent"] ?? "", params: new URLSearchParams(body) });
      res.writeHead(204).end();
    });
  });
  await new Promise<void>((r) => server.listen(MATOMO_PORT, "127.0.0.1", r));
});

test.afterAll(async () => {
  await new Promise((r) => server.close(r));
});

const marke = () => `e2e-${Date.now().toString(36)}${Math.random().toString(36).slice(2)}`;

async function seite(browser: Browser, extra: { userAgent?: string } = {}): Promise<{ page: Page; ua: string; gesendet: string[] }> {
  const ua = extra.userAgent ?? `Mozilla/5.0 (X11; Linux x86_64) Chrome/140.0 ${marke()}`;
  const page = await (await browser.newContext({ userAgent: ua })).newPage();
  // Everything the browser itself sends to /stat (before the proxy's allowlist)
  const gesendet: string[] = [];
  page.on("request", (r) => {
    if (new URL(r.url()).pathname === "/stat") gesendet.push(decodeURIComponent(`${r.url()} ${r.postData() ?? ""}`));
  });
  return { page, ua, gesendet };
}

const von = (ua: string) => hits.filter((h) => h.ua === ua);
const aufrufe = (ua: string) =>
  von(ua)
    .filter((h) => h.params.has("action_name"))
    .map((h) => h.params.get("url"));
const ereignisse = (ua: string) =>
  von(ua)
    .filter((h) => h.params.has("e_c"))
    .map((h) => [h.params.get("e_c"), h.params.get("e_a"), h.params.get("e_n") ?? undefined]);

/** No identifier, scan target or mail in any hit, neither sent by the browser nor forwarded. */
function sauber(ua: string, gesendet: string[], geheim: string[]) {
  const alles = [...von(ua).map((h) => decodeURIComponent(h.params.toString())), ...gesendet];
  expect(alles.length).toBeGreaterThan(0);
  for (const text of alles) {
    expect(text).not.toMatch(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i);
    expect(text).not.toContain("@");
    expect(text).not.toContain("token=");
    for (const g of geheim) expect(text).not.toContain(g);
  }
}

test("public site: page views without duplicates, utm only, generic titles, CTA into the app", async ({ browser }) => {
  const { page, ua, gesendet } = await seite(browser);
  await page.goto(`${MARKETING_URL}/?utm_source=e2e&gclid=weg#schnellscan`);
  await expect.poll(() => aufrufe(ua)).toEqual([`${MARKETING_URL}/?utm_source=e2e`]);
  const erster = von(ua)[0].params;
  expect(erster.get("action_name")).toBe("localhost/Startseite");
  // Only the server sets site, token and the shortened address; the browser sends none of it
  expect(erster.get("idsite")).toBe(MATOMO_SITE_ID);
  expect(erster.get("token_auth")).toBe(MATOMO_TOKEN);
  expect(erster.get("_id")).toBeNull();

  await page.getByRole("navigation", { name: "Hauptnavigation" }).getByRole("link", { name: "So prüfen wir" }).click();
  await page.waitForURL(`${MARKETING_URL}/so-pruefen-wir`);
  await expect.poll(() => aufrufe(ua)).toEqual([`${MARKETING_URL}/?utm_source=e2e`, `${MARKETING_URL}/so-pruefen-wir`]);
  expect(von(ua).at(-1)!.params.get("urlref")).toBe(`${MARKETING_URL}/?utm_source=e2e`);
  expect(von(ua).at(-1)!.params.get("action_name")).toBe("localhost/So prüfen wir");

  // Header CTA "Kostenlos registrieren" leads to the developer area
  await page.locator('[data-cta="header"]').click();
  await page.waitForURL(`${APP_URL}/registrieren`);
  await expect.poll(() => ereignisse(ua)).toContainEqual(["Marketing", "CTA Click", "header"]);
  await expect.poll(() => aufrufe(ua).at(-1)).toBe(`${APP_URL}/registrieren`);
  const registrieren = von(ua).findLast((h) => h.params.has("action_name"))!.params;
  expect(registrieren.get("action_name")).toBe("app.localhost/Registrieren");
  // Referrer-Policy strict-origin-when-cross-origin: only the origin comes along
  expect(registrieren.get("urlref")).toBe(`${MARKETING_URL}/`);
  await page.waitForTimeout(1500);
  expect(aufrufe(ua)).toHaveLength(3);
  sauber(ua, gesendet, ["gclid", "schnellscan"]);
  // Hardening: no device features, no load times, no visitor ID from the browser
  for (const text of gesendet) {
    for (const k of ["&res=", "&cookie=", "&pdf=", "&fla=", "pf_net", "pf_srv", "gt_ms", "_id=1", "uadata={\""]) {
      expect(text, k).not.toContain(k);
    }
  }
  await page.context().close();
});

test("quick scan: the Git address never reaches Matomo, start and end are counted once", async ({ browser }) => {
  const { page, ua, gesendet } = await seite(browser);
  await page.goto(`${MARKETING_URL}/`);
  await page.getByRole("radio", { name: "Öffentliches Repository" }).click();
  await page.getByLabel("Adresse des öffentlichen Repositorys").fill(GEHEIM);
  await page.getByRole("button", { name: "Prüfen", exact: true }).click();
  await page.waitForURL(/\/schnellscan\/[0-9a-f-]{36}$/);
  const id = new URL(page.url()).pathname.split("/")[2];
  await expect.poll(() => ereignisse(ua)).toContainEqual(["Scan", "Started", "git"]);
  // The page polls every two seconds; the stand-in API finishes on the second call
  await expect(page.getByRole("link", { name: "CSV" })).toBeVisible({ timeout: 15_000 });
  await expect.poll(() => ereignisse(ua)).toContainEqual(["Scan", "Completed", "gesperrt"]);
  expect(aufrufe(ua)).toEqual([`${MARKETING_URL}/`, `${MARKETING_URL}/schnellscan/:id`]);
  expect(von(ua).find((h) => h.params.get("url")?.endsWith("/schnellscan/:id"))!.params.get("action_name")).toBe(
    "localhost/Schnellscan",
  );

  // Export click; then more polling must not count anything twice
  const download = page.waitForEvent("download").catch(() => null);
  await page.getByRole("link", { name: "CSV" }).click();
  await download;
  await expect.poll(() => ereignisse(ua)).toContainEqual(["Report", "Exported", "csv"]);
  await page.waitForTimeout(4500);
  expect(ereignisse(ua).filter((e) => e[1] === "Completed")).toHaveLength(1);
  expect(ereignisse(ua).filter((e) => e[1] === "Started")).toHaveLength(1);

  // Reloading the finished report counts a page view, not another end of the scan
  await page.reload();
  await expect.poll(() => aufrufe(ua)).toHaveLength(3);
  await page.waitForTimeout(1500);
  expect(ereignisse(ua).filter((e) => e[1] === "Completed")).toHaveLength(1);

  sauber(ua, gesendet, [GEHEIM, "geheim-besitzer", "geheimes-repo", "github.com", id]);
  await page.context().close();
});

test("developer area: login and confirmed sign-up, tokens never in the address", async ({ browser }) => {
  const { page, ua, gesendet } = await seite(browser);
  await page.goto(`${APP_URL}/bestaetigen?token=geheimer-bestaetigungstoken`);
  await expect(page.getByRole("status")).toContainText("bestätigt");
  await expect.poll(() => ereignisse(ua)).toContainEqual(["Account", "Signup completed", undefined]);
  expect(aufrufe(ua)).toEqual([`${APP_URL}/bestaetigen`]);

  await page.goto(`${APP_URL}/anmelden`);
  await page.getByLabel("E-Mail").fill("anna@example.org");
  await page.getByLabel("Passwort").fill("ein-langes-passwort");
  await page.getByRole("button", { name: "Anmelden", exact: true }).click();
  // The stand-in API knows no session: the overview sends the browser back to /anmelden
  await expect.poll(() => ereignisse(ua)).toContainEqual(["Account", "Login", "password"]);
  sauber(ua, gesendet, ["geheimer-bestaetigungstoken", "anna", "ein-langes-passwort"]);
  await page.context().close();
});

test("proxy: tracker on both hosts, allowlist, body limit, not indexed", async ({ page }) => {
  const sha = createHash("sha256").update(readFileSync(path.join(__dirname, "../public/stat.js"))).digest("hex");
  expect(sha).toBe("cf75a64173bf9134e5013b1d6c5e00a63c5d5239cc952e3a0a99529facd0b344");
  for (const basis of [MARKETING_URL, APP_URL]) {
    const js = await page.goto(`${basis}/stat.js`);
    expect(js!.status(), basis).toBe(200);
    expect(createHash("sha256").update(await js!.body()).digest("hex")).toBe(sha);
  }
  await page.goto(`${MARKETING_URL}/impressum`);
  const name = marke();
  const status = await page.evaluate(async (pvId) => {
    const q = new URLSearchParams({
      action_name: "egal",
      url: `${location.origin}/doku`,
      pv_id: pvId,
      token_auth: "fremd",
      cip: "1.2.3.4",
      idsite: "99",
      uid: "a",
    });
    const r = await fetch(`/stat?${q}`, { method: "POST" });
    return [r.status, r.headers.get("x-robots-tag")];
  }, name.slice(-12));
  expect(status).toEqual([204, "noindex, nofollow"]);
  await expect.poll(() => hits.some((h) => h.params.get("pv_id") === name.slice(-12))).toBe(true);
  const weiter = hits.find((h) => h.params.get("pv_id") === name.slice(-12))!.params;
  expect(weiter.get("token_auth")).toBe(MATOMO_TOKEN);
  expect(weiter.get("idsite")).toBe(MATOMO_SITE_ID);
  expect(weiter.get("cip")).not.toBe("1.2.3.4");
  expect(weiter.get("uid")).toBeNull();
  expect(weiter.get("action_name")).toBe("localhost/Doku");

  const zuGross = await page.evaluate(async () => (await fetch("/stat", { method: "POST", body: "e_c=" + "x".repeat(20_000) })).status);
  expect(zuGross).toBe(413);
});

/** Requests of a page to /stat.js or /stat. */
function statAnfragen(page: Page): string[] {
  const gesehen: string[] = [];
  page.on("request", (r) => {
    const p = new URL(r.url()).pathname;
    if (p === "/stat" || p === "/stat.js") gesehen.push(p);
  });
  return gesehen;
}

test("objection: toggle on the privacy page stops the measurement, by keyboard, and can be undone", async ({ browser }) => {
  const { page, ua } = await seite(browser);
  await page.goto(`${MARKETING_URL}/datenschutz`);
  await expect.poll(() => aufrufe(ua)).toEqual([`${MARKETING_URL}/datenschutz`]);
  await expect(page.locator("#messung-stand")).toContainText("aktiv");
  const aus = page.getByRole("button", { name: "Messung in diesem Browser deaktivieren" });
  await aus.focus();
  await page.keyboard.press("Enter");
  await expect(page.locator("#messung-stand")).toContainText("deaktiviert");
  expect(new URL(page.url()).hash).toBe("#reichweitenmessung");
  const cookie = (await page.context().cookies()).find((c) => c.name === "luibui_widerspruch");
  expect(cookie?.value).toBe("1");
  expect(cookie?.httpOnly).toBe(false);
  expect(cookie!.expires - Date.now() / 1000).toBeGreaterThan(399 * 86_400);

  // From now on nothing: route change, reload, other pages (not even /stat.js loads)
  const gesehen = statAnfragen(page);
  await page.getByRole("link", { name: "Impressum" }).first().click();
  await page.waitForURL(`${MARKETING_URL}/impressum`);
  await page.goto(`${MARKETING_URL}/`);
  await page.waitForTimeout(1500);
  expect(gesehen).toEqual([]);
  expect(aufrufe(ua)).toEqual([`${MARKETING_URL}/datenschutz`]);

  // Undo: measured again from the next page view
  await page.goto(`${MARKETING_URL}/datenschutz`);
  await page.getByRole("button", { name: "Messung in diesem Browser wieder aktivieren" }).click();
  await expect(page.locator("#messung-stand")).toContainText("aktiv");
  expect((await page.context().cookies()).some((c) => c.name === "luibui_widerspruch")).toBe(false);
  await page.goto(`${MARKETING_URL}/doku`);
  await expect.poll(() => aufrufe(ua)).toContain(`${MARKETING_URL}/doku`);
  await page.context().close();
});

test("objection holds in the developer area, so do Do Not Track and Global Privacy Control", async ({ browser }) => {
  // Live the cookie covers luibui.com and app.luibui.com; locally the hosts are separate, so both
  const widerspruch = await seite(browser);
  await widerspruch.page
    .context()
    .addCookies([APP_URL, MARKETING_URL].map((url) => ({ name: "luibui_widerspruch", value: "1", url, sameSite: "Lax" as const })));
  const gpcHeader = await seite(browser);
  await gpcHeader.page.context().setExtraHTTPHeaders({ "Sec-GPC": "1" });
  const dnt = await seite(browser);
  await dnt.page.addInitScript(() => Object.defineProperty(Navigator.prototype, "doNotTrack", { get: () => "1" }));
  const gpc = await seite(browser);
  await gpc.page.addInitScript(() => Object.defineProperty(Navigator.prototype, "globalPrivacyControl", { get: () => true }));

  for (const { page, ua } of [widerspruch, gpcHeader, dnt, gpc]) {
    const gesehen = statAnfragen(page);
    await page.goto(`${APP_URL}/anmelden`);
    await page.goto(`${APP_URL}/registrieren`);
    await page.goto(`${MARKETING_URL}/`);
    await page.waitForTimeout(1500);
    expect(gesehen.filter((p) => p === "/stat"), ua).toEqual([]);
    expect(von(ua), ua).toEqual([]);
    await page.context().close();
  }
});

test("proxy drops hits with an objection, Do Not Track or GPC", async () => {
  const marken: string[] = [];
  for (const headers of [{ Cookie: "luibui_widerspruch=1" }, { DNT: "1" }, { "Sec-GPC": "1" }] as Record<string, string>[]) {
    const pv = marke().slice(-12);
    marken.push(pv);
    const r = await fetch(`${MARKETING_URL}/stat?${new URLSearchParams({ action_name: "x", url: `${MARKETING_URL}/`, pv_id: pv })}`, {
      method: "POST",
      headers,
    });
    expect(r.status).toBe(204);
  }
  const kontrolle = marke().slice(-12);
  await fetch(`${MARKETING_URL}/stat?${new URLSearchParams({ action_name: "x", url: `${MARKETING_URL}/`, pv_id: kontrolle })}`, {
    method: "POST",
  });
  await expect.poll(() => hits.some((h) => h.params.get("pv_id") === kontrolle)).toBe(true);
  expect(hits.filter((h) => marken.includes(h.params.get("pv_id") ?? ""))).toEqual([]);
});
