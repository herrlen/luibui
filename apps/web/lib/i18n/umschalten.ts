import { NextResponse, type NextRequest } from "next/server";

import { alsSprache, cookieDomain, sichererPfad, SPRACH_COOKIE } from "./sprache";

/**
 * POST /sprache from the toggle: set the cookie and go back to the page the form came from.
 * Works without JavaScript. Only same-host paths are accepted as the target.
 */
export async function spracheSetzen(req: NextRequest): Promise<NextResponse> {
  const form = await req.formData().catch(() => null);
  const sprache = alsSprache(form?.get("sprache"));
  let ziel = sichererPfad(form?.get("zurueck"));
  if (!ziel) {
    const referer = req.headers.get("referer");
    try {
      const url = referer ? new URL(referer) : null;
      if (url && url.host === req.headers.get("host")) ziel = sichererPfad(url.pathname + url.search);
    } catch {
      ziel = null;
    }
  }
  // Relative Location: the browser resolves it against the host it asked, so the internal
  // /oeffentlich and /entwickler prefixes never leak.
  const res = new NextResponse(null, { status: 303, headers: { location: ziel ?? "/" } });
  const host = req.headers.get("host") ?? "";
  const https = (req.headers.get("x-forwarded-proto") ?? req.nextUrl.protocol.replace(":", "")) === "https";
  res.cookies.set(SPRACH_COOKIE, sprache, {
    path: "/",
    maxAge: 60 * 60 * 24 * 365,
    sameSite: "lax",
    httpOnly: true,
    secure: https,
    domain: cookieDomain(host),
  });
  return res;
}
