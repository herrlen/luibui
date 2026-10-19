import { NextResponse, type NextRequest } from "next/server";

import { istEigenerHost } from "./analytics-url";
import { cookieDomain } from "./i18n/sprache";
import { WIDERSPRUCH_COOKIE, WIDERSPRUCH_MAX_AGE } from "./widerspruch";

/**
 * POST /widerspruch from the toggle on the privacy page (ADR-004): `messung=aus` sets the
 * objection cookie, `messung=an` deletes it; then back to the toggle. Works without JavaScript.
 * Only from our own pages: a foreign site must not switch the measurement back on behind the
 * visitor's back (Sec-Fetch-Site and Origin, where the browser sends them).
 */
export async function widerspruchSetzen(req: NextRequest): Promise<NextResponse> {
  const host = req.headers.get("host") ?? "";
  const site = req.headers.get("sec-fetch-site");
  const origin = req.headers.get("origin");
  let fremd = site !== null && site !== "same-origin" && site !== "same-site" && site !== "none";
  if (origin && origin !== "null") {
    try {
      fremd ||= !istEigenerHost(new URL(origin).host, host);
    } catch {
      fremd = true;
    }
  } else if (origin === "null") {
    fremd = true;
  }
  if (fremd) return new NextResponse("Nicht erlaubt", { status: 403 });
  const form = await req.formData().catch(() => null);
  const aus = form?.get("messung") === "aus";
  // Relative Location: the browser resolves it against the host it asked (no internal prefix)
  const res = new NextResponse(null, {
    status: 303,
    headers: { location: "/datenschutz#reichweitenmessung", "Cache-Control": "no-store" },
  });
  const https = (req.headers.get("x-forwarded-proto") ?? req.nextUrl.protocol.replace(":", "")) === "https";
  res.cookies.set(WIDERSPRUCH_COOKIE, aus ? "1" : "", {
    path: "/",
    maxAge: aus ? WIDERSPRUCH_MAX_AGE : 0,
    sameSite: "lax",
    // Readable by the tracker in the browser on purpose: it checks the objection before every call
    httpOnly: false,
    secure: https,
    domain: cookieDomain(host),
  });
  return res;
}
