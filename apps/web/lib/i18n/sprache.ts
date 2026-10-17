// UI language (I18N-1). German is the default; English is opt-in via the toggle in the header.
// The choice lives in a cookie and is read on the server: no Accept-Language guessing, no
// redirect, no language in the URL. Plain module: server and client components may import it.

export type Sprache = "de" | "en";

export const SPRACHEN: readonly Sprache[] = ["de", "en"];

/** Cookie name. Not the session cookie: it only holds "de" or "en". */
export const SPRACH_COOKIE = "luibui_sprache";

export function alsSprache(wert: unknown): Sprache {
  return wert === "en" ? "en" : "de";
}

/**
 * A typed pair of texts. The English side must have exactly the shape of the German one, so a
 * missing or misspelt key is a type error, not a blank in the page.
 */
export function zweisprachig<T>(texte: { de: T; en: NoInfer<T> }): Record<Sprache, T> {
  return texte;
}

/** Intl locale per UI language; English uses day-month-year like the rest of Europe. */
export const LOCALE: Record<Sprache, string> = { de: "de-DE", en: "en-GB" };

/**
 * Only paths on this host: "/x" yes, "//evil.example" and "https://…" no (SEC-8).
 * Browsers drop tabs and line breaks from URLs and read a backslash as "/", so "/%09/evil.example" would
 * become "//evil.example": whitespace, control characters and backslashes are refused outright,
 * and the result must resolve to the same origin.
 */
export function sichererPfad(pfad: unknown): string | null {
  if (typeof pfad !== "string" || !pfad.startsWith("/") || pfad.startsWith("//") || pfad.length > 2000) {
    return null;
  }
  if (/[\s\\\u0000-\u001f\u007f]/.test(pfad)) return null;
  try {
    if (new URL(pfad, "https://luibui.invalid").origin !== "https://luibui.invalid") return null;
  } catch {
    return null;
  }
  return pfad;
}

/** Share the cookie between luibui.com and app.luibui.com; elsewhere (localhost) host-only. */
export function cookieDomain(host: string): string | undefined {
  const h = host.toLowerCase().replace(/:\d+$/, "");
  return h === "luibui.com" || h.endsWith(".luibui.com") ? "luibui.com" : undefined;
}
