// Pure helpers for the reach measurement (ADR-004): the addresses, titles and events that may go
// to Matomo. No browser, Next.js or env dependency, so the browser module (lib/analytics.ts) and
// the proxy (app/stat/route.ts) share exactly the same rules, and both are unit-tested.
//
// Principle: Matomo gets only the host, a path built from a fixed list of routes and a generic
// title. Every dynamic segment (scan and report IDs, share tokens, project IDs, file names,
// namespaces and package names) becomes `:id`, `:ns` or `:name`; an address that matches no route
// becomes `/:unbekannt`. Fragments always go, query parameters too; only on the indexable public
// pages of luibui.com do plain utm_* values stay. Scan targets (Git addresses, file names, package
// names) are never part of the browser address, and even if they were, no rule lets them through.
//
// Browser paths have no /oeffentlich or /entwickler prefix (the middleware adds it internally), so
// everything here works on window.location.

type Route = { muster: string[]; pfad: string; titel: string };

/** `*` is a dynamic segment; `pfad` is what Matomo sees. */
function route(muster: string, pfad: string, titel: string): Route {
  return { muster: muster.split("/").filter(Boolean), pfad, titel };
}

/** luibui.com. `indexierbar`: the only pages whose utm_* parameters are kept. */
const OEFFENTLICH: (Route & { indexierbar?: true })[] = [
  { ...route("/", "/", "Startseite"), indexierbar: true },
  { ...route("/so-pruefen-wir", "/so-pruefen-wir", "So prüfen wir"), indexierbar: true },
  { ...route("/doku", "/doku", "Doku"), indexierbar: true },
  { ...route("/pakete", "/pakete", "Register"), indexierbar: true },
  // Package pages are public, but the address is whatever the visitor typed (a mistyped or unknown
  // namespace renders the 404 page under the same address), and a namespace can be a person's
  // handle. The browser cannot tell the two apart, so the path is always normalised (ADR-004).
  route("/pakete/*/*", "/pakete/:ns/:name", "Paket"),
  route("/schnellscan/*", "/schnellscan/:id", "Schnellscan"),
  route("/bericht/*", "/bericht/:id", "Geteilter Bericht"),
  { ...route("/impressum", "/impressum", "Impressum"), indexierbar: true },
  { ...route("/datenschutz", "/datenschutz", "Datenschutz"), indexierbar: true },
  { ...route("/nutzungsbedingungen", "/nutzungsbedingungen", "Nutzungsbedingungen"), indexierbar: true },
  { ...route("/widerruf", "/widerruf", "Widerruf"), indexierbar: true },
  { ...route("/kontakt", "/kontakt", "Kontakt"), indexierbar: true },
];

/** app.luibui.com */
const APP: Route[] = [
  route("/", "/", "Übersicht"),
  route("/anmelden", "/anmelden", "Anmelden"),
  route("/registrieren", "/registrieren", "Registrieren"),
  route("/bestaetigen", "/bestaetigen", "E-Mail bestätigen"),
  route("/passwort-vergessen", "/passwort-vergessen", "Passwort vergessen"),
  route("/passwort-neu", "/passwort-neu", "Neues Passwort"),
  route("/email-aendern", "/email-aendern", "E-Mail ändern"),
  route("/konto", "/konto", "Konto"),
  route("/konto/beleg/*", "/konto/beleg/:id", "Beleg"),
  route("/projekte", "/projekte", "Projekte"),
  route("/projekte/*", "/projekte/:id", "Projekt"),
  route("/projekte/*/vergleich", "/projekte/:id/vergleich", "Vergleich"),
  route("/pruefungen", "/pruefungen", "Einzelprüfungen"),
  route("/pruefungen/*", "/pruefungen/:id", "Prüfbericht"),
  route("/pruefungen/*/dateien", "/pruefungen/:id/dateien", "Dateien"),
  route("/pruefungen/*/dateien/*", "/pruefungen/:id/dateien/:id", "Datei"),
  route("/register", "/register", "Eigene Pakete"),
  route("/moderation", "/moderation", "Moderation"),
  route("/moderation/*", "/moderation/:id", "Einspruch"),
  route("/guthaben/zurueck", "/guthaben/zurueck", "Zahlung"),
  route("/impressum", "/impressum", "Impressum"),
  route("/datenschutz", "/datenschutz", "Datenschutz"),
  route("/nutzungsbedingungen", "/nutzungsbedingungen", "Nutzungsbedingungen"),
  route("/widerruf", "/widerruf", "Widerruf"),
  route("/kontakt", "/kontakt", "Kontakt"),
];

export const UNBEKANNT = "/:unbekannt";

/** Is this host the developer area (app.luibui.com, app.localhost:3000 …)? */
export function istAppHost(host: string): boolean {
  return host.toLowerCase().startsWith("app.");
}

function finden(pathname: string, app: boolean): (Route & { indexierbar?: true }) | null {
  const teile = (pathname || "/").split("/").filter(Boolean);
  const liste = app ? APP : OEFFENTLICH;
  return (
    liste.find(
      (r) =>
        r.muster.length === teile.length &&
        r.muster.every((m, i) => m === "*" || m === teile[i].toLowerCase()),
    ) ?? null
  );
}

/** Path without any identifier; `/:unbekannt` for every address that is not a known route. */
export function normalisePath(pathname: string, app: boolean): string {
  return finden(pathname, app)?.pfad ?? UNBEKANNT;
}

/** Generic page title `host/Titel` (like Matomo's `document.domain + "/" + document.title`). */
export function pageTitle(hostname: string, pathname: string, app: boolean): string {
  return `${hostname.toLowerCase()}/${finden(pathname, app)?.titel ?? "Seite"}`;
}

const UTM = /^utm_(source|medium|campaign|term|content)$/;
/** Campaign values we set ourselves are short words; anything else (addresses, mails) goes. */
const UTM_WERT = /^[A-Za-z0-9._+-]{1,64}$/;

function utmQuery(search: string): string {
  const out = new URLSearchParams();
  for (const [k, v] of new URLSearchParams(search)) {
    if (UTM.test(k) && UTM_WERT.test(v)) out.set(k, v);
  }
  const q = out.toString();
  return q ? `?${q}` : "";
}

function parse(href: string): URL | null {
  try {
    const url = new URL(href);
    return url.protocol === "https:" || url.protocol === "http:" ? url : null;
  } catch {
    return null;
  }
}

/** Absolute, normalised address for Matomo (setCustomUrl). Empty if it cannot be parsed. */
export function normaliseUrl(href: string): string {
  const url = parse(href);
  if (!url) return "";
  const host = url.host.toLowerCase();
  const app = istAppHost(host);
  const r = finden(url.pathname, app);
  const query = !app && r?.indexierbar ? utmQuery(url.search) : "";
  return `${url.protocol}//${host}${r?.pfad ?? UNBEKANNT}${query}`;
}

/** luibui.com and app.luibui.com are one site; `eigenerHost` is the host of the current page. */
export function istEigenerHost(host: string, eigenerHost: string): boolean {
  const basis = eigenerHost.toLowerCase().replace(/^app\./, "");
  const h = host.toLowerCase();
  return h === basis || h === `app.${basis}`;
}

/**
 * Referrer: own pages normalised, foreign pages only with their origin (search engine or linking
 * site), never with path or parameters.
 */
export function normaliseReferrer(referrer: string, eigenerHost: string): string {
  const url = parse(referrer);
  if (!url) return "";
  if (istEigenerHost(url.host, eigenerHost)) return normaliseUrl(referrer);
  return `${url.origin}/`;
}

/**
 * Every event that may reach Matomo, with its allowed names (ADR-004). An empty list means "no
 * name". Nothing else gets through: the browser module refuses it, and /stat drops the hit.
 */
export const EREIGNISSE: Record<string, Record<string, readonly string[]>> = {
  Marketing: { "CTA Click": ["hero", "unten", "header", "footer", "beispielbericht", "intensivscan"] },
  Scan: {
    Started: ["git", "datei", "projekt-upload", "einzeldatei"],
    Completed: ["gruen", "gelb", "rot", "gesperrt"],
    Failed: [],
  },
  Report: { Shared: [], Exported: ["pdf", "csv", "json", "sarif"] },
  Account: { "Signup completed": [], Login: ["password"] },
};

export function erlaubtesEreignis(kategorie: string, aktion: string, name?: string | null): boolean {
  // Own properties only: "constructor" or "__proto__" must not resolve to something on Object
  if (!Object.hasOwn(EREIGNISSE, kategorie) || !Object.hasOwn(EREIGNISSE[kategorie], aktion)) return false;
  const namen = EREIGNISSE[kategorie][aktion];
  if (namen.length === 0) return name === undefined || name === null || name === "";
  return typeof name === "string" && namen.includes(name);
}
