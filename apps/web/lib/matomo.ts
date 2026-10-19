import "server-only";

import { anonymizeIp } from "./matomo-params";

// Our own Matomo (analytics.klatxt.de, same operator, hosted by mittwald in Germany) behind our
// own domain (ADR-004): the browser only talks to /stat and /stat.js, the web app forwards on the
// server. /stat.js is the tracker, checked in as public/stat.js (official release, SHA-256 in
// docs/infra-kapazitaet.md): no code comes from the Matomo server at runtime. No cookies; the IP is
// shortened here before it reaches Matomo, so the promise in the privacy policy does not depend
// on a Matomo setting. Without MATOMO_URL, MATOMO_SITE_ID and MATOMO_TOKEN everything is off
// (no tracker, /stat answers 404).

const TIMEOUT_MS = 4_000;
let letzterFehler = 0;

type Konfiguration = { url: string; siteId: string; token: string };

function konfiguration(): Konfiguration | null {
  const url = (process.env.MATOMO_URL ?? "").trim().replace(/\/+$/, "");
  const siteId = (process.env.MATOMO_SITE_ID ?? "").trim();
  const token = (process.env.MATOMO_TOKEN ?? "").trim();
  if (!url || !siteId || !token) return null;
  if (!/^\d{1,6}$/.test(siteId)) return null;
  try {
    const u = new URL(url);
    // https only; plain http is accepted for a local test double (e2e)
    const lokal = u.hostname === "127.0.0.1" || u.hostname === "localhost";
    if (u.protocol !== "https:" && !(u.protocol === "http:" && lokal)) return null;
  } catch {
    return null;
  }
  return { url, siteId, token };
}

export function matomoAn(): boolean {
  return konfiguration() !== null;
}

/** Site ID for the browser, only when Matomo is on. */
export function matomoSiteId(): string | null {
  return konfiguration()?.siteId ?? null;
}

/** Forwards one cleaned hit (lib/matomo-params.ts bereinigen). Never throws: a lost hit must not disturb anything. */
export async function weiterreichen(daten: URLSearchParams, ip: string, userAgent: string, sprache: string): Promise<void> {
  const k = konfiguration();
  if (!k) return;
  const body = new URLSearchParams(daten);
  body.set("idsite", k.siteId);
  body.set("rec", "1");
  const cip = anonymizeIp(ip);
  if (cip) body.set("cip", cip);
  body.set("token_auth", k.token);
  try {
    await fetch(`${k.url}/matomo.php`, {
      method: "POST",
      body,
      headers: {
        "User-Agent": userAgent.slice(0, 512) || "luibui-proxy",
        "Accept-Language": sprache.slice(0, 256),
      },
      signal: AbortSignal.timeout(TIMEOUT_MS),
      cache: "no-store",
    });
  } catch (e) {
    // Only the kind of error, never parameters or addresses; at most once a minute, so an
    // unreachable Matomo does not flood the log
    const jetzt = Date.now();
    if (jetzt - letzterFehler >= 60_000) {
      letzterFehler = jetzt;
      console.error("matomo: Aufruf nicht zugestellt", e instanceof Error ? e.name : "unbekannt");
    }
  }
}
