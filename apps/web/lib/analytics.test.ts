import { afterEach, describe, expect, it, vi } from "vitest";

type Befehl = (string | number | boolean)[];

/** A minimal browser: address, referrer, script insertion and the Matomo queue. */
function browser(href: string, referrer = "", privat: { cookie?: string; doNotTrack?: string; gpc?: boolean } = {}) {
  const skripte: { src?: string; nonce?: string }[] = [];
  const klicks: ((e: unknown) => void)[] = [];
  const win = { location: new URL(href), _paq: [] as Befehl[] };
  vi.stubGlobal("window", win);
  const doc = {
    cookie: privat.cookie ?? "",
    referrer,
    head: { appendChild: (s: { src?: string }) => skripte.push(s) },
    createElement: () => ({}),
    addEventListener: (_t: string, f: (e: unknown) => void) => klicks.push(f),
    removeEventListener: () => {},
  };
  vi.stubGlobal("document", doc);
  vi.stubGlobal("navigator", { doNotTrack: privat.doNotTrack ?? null, globalPrivacyControl: privat.gpc ?? false });
  // No browser storage: any access would fail here
  const verboten = () => {
    throw new Error("Browser-Speicher benutzt");
  };
  vi.stubGlobal("sessionStorage", { getItem: verboten, setItem: verboten });
  vi.stubGlobal("localStorage", { getItem: verboten, setItem: verboten });
  vi.stubGlobal("Element", class {});
  const gehe = (ziel: string) => {
    win.location = new URL(ziel);
  };
  return { win, doc, skripte, klicks, gehe };
}

const laden = async () => {
  vi.resetModules();
  return import("./analytics");
};

const urls = (paq: Befehl[]) => paq.filter((c) => c[0] === "setCustomUrl").map((c) => c[1]);
const ereignisse = (paq: Befehl[]) => paq.filter((c) => c[0] === "trackEvent").map((c) => c.slice(1));

describe("analytics (ADR-004)", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("does nothing without initMatomo", async () => {
    const b = browser("https://luibui.com/");
    const a = await laden();
    a.trackPage();
    a.trackEvent("Scan", "Failed");
    expect(b.win._paq).toEqual([]);
    expect(b.skripte).toEqual([]);
  });

  it("starts hardened, loads /stat.js with the nonce, counts each address once", async () => {
    const b = browser("https://luibui.com/?utm_source=news&gclid=x#schnellscan", "https://www.google.com/search?q=luibui");
    const a = await laden();
    a.initMatomo({ siteId: "7", nonce: "n0nce" });
    a.trackPage();
    a.trackPage();
    expect(b.skripte).toEqual([{ async: true, src: "/stat.js", nonce: "n0nce" }]);
    expect(b.win._paq.slice(0, 6)).toEqual([
      ["disableCookies"],
      ["disableBrowserFeatureDetection"],
      ["disablePerformanceTracking"],
      ["setDoNotTrack", true],
      ["setTrackerUrl", "/stat"],
      ["setSiteId", "7"],
    ]);
    expect(b.win._paq.slice(6)).toEqual([
      ["setReferrerUrl", "https://www.google.com/"],
      ["setCustomUrl", "https://luibui.com/?utm_source=news"],
      ["setDocumentTitle", "luibui.com/Startseite"],
      ["trackPageView"],
    ]);
    expect(b.win._paq.some((c) => c[0] === "enableLinkTracking" || c[0] === "enableHeartBeatTimer")).toBe(false);
  });

  it("normalises route changes and passes the previous page as referrer", async () => {
    const b = browser("https://luibui.com/");
    const a = await laden();
    a.initMatomo({ siteId: "7" });
    a.trackPage();
    b.gehe("https://luibui.com/schnellscan/3f2b8c1e-9a4d-4e6f-8b2a-1c3d5e7f9a0b");
    a.trackPage();
    expect(urls(b.win._paq)).toEqual(["https://luibui.com/", "https://luibui.com/schnellscan/:id"]);
    const i = b.win._paq.findLastIndex((c) => c[0] === "setReferrerUrl");
    expect(b.win._paq[i]).toEqual(["setReferrerUrl", "https://luibui.com/"]);
    expect(b.win._paq).toContainEqual(["setDocumentTitle", "luibui.com/Schnellscan"]);
  });

  it("sends nothing with an objection, Do Not Track or GPC", async () => {
    for (const privat of [{ cookie: "a=1; luibui_widerspruch=1" }, { doNotTrack: "1" }, { gpc: true }]) {
      const b = browser("https://app.luibui.com/anmelden", "", privat);
      const a = await laden();
      a.initMatomo({ siteId: "7" });
      a.trackPage();
      a.trackEvent("Account", "Login", "password");
      expect(b.win._paq).toEqual([]);
      expect(b.skripte).toEqual([]);
    }
  });

  it("stops at once when the objection comes later", async () => {
    const b = browser("https://luibui.com/");
    const a = await laden();
    a.initMatomo({ siteId: "7" });
    a.trackPage();
    const vorher = b.win._paq.length;
    b.doc.cookie = "luibui_widerspruch=1";
    b.gehe("https://luibui.com/doku");
    a.trackPage();
    a.trackEvent("Marketing", "CTA Click", "hero");
    expect(b.win._paq.length).toBe(vorher);
  });

  it("sends only events from the vocabulary, after the page view of their page", async () => {
    const b = browser("https://app.luibui.com/anmelden");
    const a = await laden();
    a.initMatomo({ siteId: "7" });
    a.trackEvent("Account", "Login", "password"); // before the page view: held back
    a.trackEvent("Scan", "Started", "https://github.com/a/b");
    a.trackEvent("Erfunden", "x");
    expect(ereignisse(b.win._paq)).toEqual([]);
    a.trackPage();
    expect(ereignisse(b.win._paq)).toEqual([["Account", "Login", "password"]]);
  });

  it("reports the end of a scan once, only if this tab started it or saw it running", async () => {
    const b = browser("https://luibui.com/");
    const a = await laden();
    a.initMatomo({ siteId: "7" });
    a.trackPage();
    a.scanGestartet("s1", "git");
    b.gehe("https://luibui.com/schnellscan/s1");
    a.trackPage();
    a.scanStand("s1", "laeuft", null);
    a.scanStand("s1", "fertig", "gelb");
    a.scanStand("s1", "fertig", "gelb"); // polling, re-render
    // a report seen running in this tab
    a.scanStand("s2", "wartend", null);
    a.scanStand("s2", "fehlgeschlagen", null);
    // an old report opened directly: nothing
    a.scanStand("s3", "fertig", "gruen");
    expect(ereignisse(b.win._paq)).toEqual([
      ["Scan", "Started", "git"],
      ["Scan", "Completed", "gelb"],
      ["Scan", "Failed"],
    ]);
  });

  it("counts CTA and export clicks from data attributes only", async () => {
    const b = browser("https://luibui.com/");
    const a = await laden();
    a.initMatomo({ siteId: "7" });
    a.trackPage();
    const el = (attr: Record<string, string>) =>
      Object.assign(new (globalThis.Element as unknown as new () => object)(), {
        closest: (sel: string) => {
          const name = sel.slice(1, -1);
          return name in attr ? { getAttribute: () => attr[name] } : null;
        },
      });
    for (const f of b.klicks) {
      f({ target: el({ "data-cta": "hero" }) });
      f({ target: el({ "data-export": "sarif" }) });
      f({ target: el({ "data-cta": "https://github.com/a/b" }) });
      f({ target: el({}) });
    }
    expect(ereignisse(b.win._paq)).toEqual([
      ["Marketing", "CTA Click", "hero"],
      ["Report", "Exported", "sarif"],
    ]);
  });
});
