import { erlaubtesEreignis, istAppHost, normaliseReferrer, normaliseUrl, pageTitle } from "./analytics-url";
import { messungGesperrt } from "./widerspruch";

// Reach measurement in the browser (ADR-004): our own Matomo through /stat, without cookies,
// without reading device features (resolution, plugins, client hints) and without load times.
// One module for luibui.com and app.luibui.com, so both form one funnel.
//
// Objection (lib/widerspruch.ts): cookie `luibui_widerspruch=1` from the toggle on the privacy
// page, Do Not Track or Global Privacy Control. Checked before the start and before every call;
// then no tracker loads and nothing goes out. No link tracking, no heartbeat.
//
// - initMatomo(): once from the root layout (components/Analytics.tsx)
// - trackPage(): on every route change; never twice for the same address
// - trackEvent(): single actions only, and only those listed in EREIGNISSE (lib/analytics-url.ts)
// - scanGestartet()/scanStand(): "Scan Started/Completed/Failed", once per scan
//
// Nothing is stored in the browser (no cookies, no local or session storage): what must be
// remembered (the last address, scans already reported) lives in this module's memory and is gone
// with the next full page load. Without initMatomo (Matomo off) every call does nothing.

type Befehl = (string | number | boolean)[];
type MatomoWindow = Window & { _paq?: Befehl[] };
type Ereignis = { kategorie: string; aktion: string; name?: string };

let optionen: { siteId: string; nonce?: string } | null = null;
let gestartet = false;
let letzterSchluessel: string | null = null;
let letzteUrl: string | null = null;
/** Events that came before the page view of their page (child effects run before the tracker's). */
let vorgemerkt: Ereignis[] = [];
const MAX_VORGEMERKT = 20;

/** Scans this tab saw starting or running, and scans already reported (by ID, memory only). */
const beobachtet = new Set<string>();
const gemeldet = new Set<string>();

function push(...befehl: Befehl): void {
  // An objection can arrive at any time (toggle in another tab): check before every call
  if (messungGesperrt()) return;
  const w = window as MatomoWindow;
  (w._paq ??= []).push(befehl);
}

const ortSchluessel = () => `${window.location.host}${window.location.pathname}${window.location.search}`;

function senden(e: Ereignis): void {
  push("trackEvent", e.kategorie, e.aktion, ...(e.name ? [e.name] : []));
}

/** Clicks on [data-cta] (registration buttons) and [data-export] (report downloads). */
function klick(ev: MouseEvent): void {
  const ziel = ev.target instanceof Element ? ev.target : null;
  const cta = ziel?.closest("[data-cta]")?.getAttribute("data-cta");
  if (cta) trackEvent("Marketing", "CTA Click", cta);
  const format = ziel?.closest("[data-export]")?.getAttribute("data-export");
  if (format) trackEvent("Report", "Exported", format);
}

/** Switch Matomo on (once, from the root layout). Starts unless there is an objection. */
export function initMatomo(init: { siteId: string; nonce?: string }): void {
  if (optionen !== null) return;
  optionen = init;
  starten();
}

/** Create the queue and load /stat.js (CSP: nonce and 'strict-dynamic'). */
function starten(): boolean {
  if (gestartet) return true;
  if (optionen === null || messungGesperrt()) return false;
  gestartet = true;
  push("disableCookies");
  push("disableBrowserFeatureDetection");
  push("disablePerformanceTracking");
  push("setDoNotTrack", true);
  push("setTrackerUrl", "/stat");
  push("setSiteId", optionen.siteId);
  const skript = document.createElement("script");
  skript.async = true;
  skript.src = "/stat.js";
  if (optionen.nonce) skript.nonce = optionen.nonce;
  document.head.appendChild(skript);
  document.addEventListener("click", klick, { capture: true });
  return true;
}

/** Page view for the current address (from window.location: the browser shows /x, never /oeffentlich/x). */
export function trackPage(): void {
  if (!starten()) return;
  const schluessel = ortSchluessel();
  if (schluessel === letzterSchluessel) return;
  letzterSchluessel = schluessel;
  const { host, hostname, pathname, href } = window.location;
  const url = normaliseUrl(href);
  const referrer = letzteUrl ?? normaliseReferrer(document.referrer, host);
  // Always set: otherwise Matomo would take document.referrer unfiltered
  push("setReferrerUrl", referrer);
  push("setCustomUrl", url);
  push("setDocumentTitle", pageTitle(hostname, pathname, istAppHost(host)));
  push("trackPageView");
  letzteUrl = url;
  for (const e of vorgemerkt) senden(e);
  vorgemerkt = [];
}

/** A single action from the fixed list (EREIGNISSE). Anything else is dropped here already. */
export function trackEvent(kategorie: string, aktion: string, name?: string): void {
  if (typeof window === "undefined" || messungGesperrt()) return;
  if (!erlaubtesEreignis(kategorie, aktion, name)) return;
  const e: Ereignis = name ? { kategorie, aktion, name } : { kategorie, aktion };
  // Page not counted yet (or tracker not started, hydration in another order): send after its
  // page view. If Matomo is off it never starts; the list stays small.
  if (!gestartet || ortSchluessel() !== letzterSchluessel) {
    if (vorgemerkt.length < MAX_VORGEMERKT) vorgemerkt.push(e);
  } else senden(e);
}

export type ScanArt = "git" | "datei" | "projekt-upload" | "einzeldatei";

/** A check was accepted by the API (only from the form that started it). */
export function scanGestartet(id: string, art: ScanArt): void {
  beobachtet.add(id);
  trackEvent("Scan", "Started", art);
}

/**
 * Status of a scan as a report page shows it, on every refresh while it runs. Reports the end
 * once, and only for scans this tab started or saw running: opening an old report, reloading
 * it or polling again counts nothing.
 */
export function scanStand(id: string, status: string, ampel: string | null | undefined): void {
  if (status === "wartend" || status === "laeuft") {
    beobachtet.add(id);
    return;
  }
  if (!beobachtet.has(id) || gemeldet.has(id)) return;
  if (status === "fertig" && ampel) {
    gemeldet.add(id);
    trackEvent("Scan", "Completed", ampel);
  } else if (status === "fehlgeschlagen") {
    gemeldet.add(id);
    trackEvent("Scan", "Failed");
  }
}

/** Only for tests: forget everything. */
export function _zuruecksetzen(): void {
  optionen = null;
  gestartet = false;
  letzterSchluessel = null;
  letzteUrl = null;
  vorgemerkt = [];
  beobachtet.clear();
  gemeldet.clear();
  if (typeof document !== "undefined") document.removeEventListener("click", klick, { capture: true });
}
