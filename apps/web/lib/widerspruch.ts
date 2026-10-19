// Objection to the reach measurement (ADR-004, privacy policy section 3a). A necessary cookie
// `luibui_widerspruch=1` (§ 25 (2) no. 2 TDDDG: it only stores the objection), set by the toggle on
// the privacy page through POST /widerspruch. It applies to luibui.com and app.luibui.com (same
// domain as the language cookie) and is deliberately readable by scripts: the tracker checks it
// before it starts and before every call, and /stat drops hits that carry it. Do Not Track and
// Global Privacy Control count the same.
//
// Plain module without env or server code: used in the browser and on the server.

export const WIDERSPRUCH_COOKIE = "luibui_widerspruch";
/** 400 days: Chrome caps every cookie at that (since 2022). */
export const WIDERSPRUCH_MAX_AGE = 400 * 24 * 60 * 60;

/** Is `luibui_widerspruch=1` in the Cookie header or in `document.cookie`? */
export function hatWiderspruch(cookieHeader: string | null | undefined): boolean {
  if (!cookieHeader) return false;
  return cookieHeader.split(";").some((teil) => teil.trim() === `${WIDERSPRUCH_COOKIE}=1`);
}

/** Do Not Track or Global Privacy Control in the request headers. */
export function headerSignal(headers: { get(name: string): string | null }): boolean {
  return headers.get("dnt") === "1" || headers.get("sec-gpc") === "1";
}

type PrivacyNavigator = { doNotTrack?: string | null; globalPrivacyControl?: boolean };

/** Do Not Track or Global Privacy Control in the browser. */
export function browserSignal(nav: PrivacyNavigator | undefined, win?: { doNotTrack?: string | null }): boolean {
  if (!nav) return false;
  const dnt = nav.doNotTrack ?? win?.doNotTrack;
  return dnt === "1" || dnt === "yes" || nav.globalPrivacyControl === true;
}

/** In the browser: objection set or a browser signal active, so nothing is measured. */
export function messungGesperrt(): boolean {
  if (typeof document === "undefined" || typeof window === "undefined") return true;
  try {
    const nav = typeof navigator === "undefined" ? undefined : (navigator as PrivacyNavigator);
    return hatWiderspruch(document.cookie) || browserSignal(nav, window as { doNotTrack?: string });
  } catch {
    // No access to cookies (sandboxed frame or similar): measure nothing
    return true;
  }
}
