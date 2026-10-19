import { BlockList, isIP } from "node:net";

import { erlaubtesEreignis, istAppHost, istEigenerHost, normaliseReferrer, normaliseUrl, pageTitle } from "./analytics-url";

// Pure helpers for the Matomo proxy (app/stat/route.ts, ADR-004): no env and no server-only, so
// they are testable. The proxy is the second line after lib/analytics.ts: whatever a browser (or
// anyone else) sends, Matomo only gets parameters from the allowlist, an address rebuilt from the
// fixed route list, a generic title and events from the fixed vocabulary.

/**
 * Tracking API parameters a browser may send. Everything else goes, above all what only an
 * authenticated request may set (token_auth, cip, cdt, country/region/city/lat/long, ua, uid, cid,
 * idsite, rec, new_visit, lang) and the tracker's visitor and cookie values (_id, _idn …): without
 * them Matomo forms the visit from a server-side hash that changes every day. Device features
 * (res, cookie, uadata, plugin flags) and load times (pf_*, gt_ms) are switched off in the tracker;
 * if they came anyway, they would be dropped here.
 */
const ERLAUBT = new Set(["action_name", "url", "urlref", "rand", "apiv", "h", "m", "s", "pv_id", "ca", "send_image", "ping", "e_c", "e_a", "e_n"]);
const MAX_PARAMS = 40;
const MAX_WERT = 2048;
const ZAHL = /^\d{1,2}$/;
const PV_ID = /^[A-Za-z0-9]{1,16}$/;

/**
 * The parameters that go to Matomo, or null if the hit is dropped: no valid own address, or an
 * event outside the vocabulary. `host`: the Host header of the request (luibui.com or
 * app.luibui.com), so a hit can only be about our own pages.
 */
export function bereinigen(eingabe: URLSearchParams, host: string): URLSearchParams | null {
  const roh = new Map<string, string>();
  let anzahl = 0;
  for (const [k, v] of eingabe) {
    if (++anzahl > MAX_PARAMS) break;
    if (!ERLAUBT.has(k) || v.length > MAX_WERT || roh.has(k)) continue;
    roh.set(k, v);
  }
  const url = roh.get("url");
  let ziel: URL;
  try {
    ziel = new URL(url ?? "");
  } catch {
    return null;
  }
  if (!istEigenerHost(ziel.host, host)) return null;
  const out = new URLSearchParams();
  out.set("url", normaliseUrl(ziel.href));
  const ref = roh.get("urlref");
  if (ref) {
    const r = normaliseReferrer(ref, host);
    if (r) out.set("urlref", r);
  }
  for (const k of ["rand", "apiv", "send_image", "ping", "ca"]) {
    const v = roh.get(k);
    if (v !== undefined && /^[A-Za-z0-9]{0,32}$/.test(v)) out.set(k, v);
  }
  for (const k of ["h", "m", "s"]) {
    const v = roh.get(k);
    if (v !== undefined && ZAHL.test(v)) out.set(k, v);
  }
  const pv = roh.get("pv_id");
  if (pv !== undefined && PV_ID.test(pv)) out.set("pv_id", pv);
  const c = roh.get("e_c");
  const a = roh.get("e_a");
  const n = roh.get("e_n");
  if (c !== undefined || a !== undefined || n !== undefined) {
    if (c === undefined || a === undefined || !erlaubtesEreignis(c, a, n)) return null;
    out.set("e_c", c);
    out.set("e_a", a);
    if (n) out.set("e_n", n);
  } else if (roh.has("action_name")) {
    // The title is rebuilt from the address; whatever the browser sent is ignored
    out.set("action_name", pageTitle(ziel.hostname, ziel.pathname, istAppHost(ziel.host)));
  } else if (!roh.has("ping")) {
    return null;
  }
  return out;
}

/**
 * Shortens the client address before it leaves our server: IPv4 to two bytes, IPv6 to the first
 * 48 bits. The country can still be told, the person no longer.
 */
export function anonymizeIp(raw: string): string {
  let ip = raw.trim();
  if (ip.startsWith("::ffff:") && isIP(ip.slice(7)) === 4) ip = ip.slice(7);
  const version = isIP(ip);
  if (version === 4) {
    const [a, b] = ip.split(".");
    return `${a}.${b}.0.0`;
  }
  if (version === 6) {
    const [kopf = "", rest] = ip.split("::");
    const links = kopf ? kopf.split(":") : [];
    const rechts = rest ? rest.split(":") : [];
    const gruppen =
      rest === undefined ? links : [...links, ...Array<string>(8 - links.length - rechts.length).fill("0"), ...rechts];
    return `${gruppen
      .slice(0, 3)
      .map((g) => g || "0")
      .join(":")}::`;
  }
  return "";
}

/** Hops that are never the client: loopback, private networks, the mittwald ingress (100.64.0.0/10). */
const INTERN = (() => {
  const l = new BlockList();
  l.addSubnet("127.0.0.0", 8, "ipv4");
  l.addSubnet("10.0.0.0", 8, "ipv4");
  l.addSubnet("172.16.0.0", 12, "ipv4");
  l.addSubnet("192.168.0.0", 16, "ipv4");
  l.addSubnet("100.64.0.0", 10, "ipv4");
  l.addSubnet("169.254.0.0", 16, "ipv4");
  l.addAddress("::1", "ipv6");
  l.addSubnet("fc00::", 7, "ipv6");
  l.addSubnet("fe80::", 10, "ipv6");
  return l;
})();

/**
 * Client address from X-Forwarded-For: read from the right and skip internal hops (ingress,
 * proxies). What a client itself puts further left does not count. Empty if nothing usable is there.
 */
export function clientIp(forwardedFor: string | null): string {
  if (!forwardedFor) return "";
  const hops = forwardedFor
    .split(",")
    .map((h) => h.trim())
    .filter(Boolean);
  for (let i = hops.length - 1; i >= 0; i--) {
    let hop = hops[i];
    if (hop.startsWith("::ffff:") && isIP(hop.slice(7)) === 4) hop = hop.slice(7);
    const version = isIP(hop);
    if (!version) return "";
    if (!INTERN.check(hop, version === 6 ? "ipv6" : "ipv4")) return hop;
  }
  return "";
}

/**
 * Sliding window per key in memory (one web process per container, like the API's limiter). Keys
 * are client addresses: once per window every expired key is removed, so an address is gone at
 * most two windows after its last hit (privacy policy 3a: two minutes).
 */
export class Begrenzer {
  private readonly treffer = new Map<string, number[]>();
  private letzteBereinigung = 0;

  constructor(
    private readonly max: number,
    private readonly fensterMs: number,
  ) {}

  erlaubt(schluessel: string, jetzt = Date.now()): boolean {
    const grenze = jetzt - this.fensterMs;
    if (jetzt - this.letzteBereinigung >= this.fensterMs) {
      this.letzteBereinigung = jetzt;
      for (const [k, v] of this.treffer) if (!v.some((t) => t > grenze)) this.treffer.delete(k);
    }
    const liste = (this.treffer.get(schluessel) ?? []).filter((t) => t > grenze);
    const frei = liste.length < this.max;
    if (frei) liste.push(jetzt);
    this.treffer.set(schluessel, liste);
    return frei;
  }

  /** Only for tests. */
  get groesse(): number {
    return this.treffer.size;
  }
}

/** Reads at most `max` bytes of a body; null if it is larger (also when chunked, never all in memory). */
export async function koerperLesen(req: Request, max: number): Promise<Uint8Array | null> {
  const angegeben = Number(req.headers.get("content-length") ?? "0");
  if (angegeben > max) return null;
  if (!req.body) return new Uint8Array();
  const reader = req.body.getReader();
  const teile: Uint8Array[] = [];
  let laenge = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    laenge += value.byteLength;
    if (laenge > max) {
      await reader.cancel();
      return null;
    }
    teile.push(value);
  }
  const out = new Uint8Array(laenge);
  let pos = 0;
  for (const t of teile) {
    out.set(t, pos);
    pos += t.byteLength;
  }
  return out;
}
