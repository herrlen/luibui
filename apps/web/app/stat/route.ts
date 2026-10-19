import { after } from "next/server";

import { matomoAn, weiterreichen } from "@/lib/matomo";
import { Begrenzer, bereinigen, clientIp, koerperLesen } from "@/lib/matomo-params";
import { hatWiderspruch, headerSignal } from "@/lib/widerspruch";

export const dynamic = "force-dynamic";

/** A hit is a few hundred bytes; 16 KB leave room for long addresses. */
const MAX_KOERPER = 16 * 1024;
/** Hits per client address and minute: page views and events of a tab fit easily. */
const begrenzer = new Begrenzer(120, 60_000);

const HEADERS = { "Cache-Control": "no-store", "X-Robots-Tag": "noindex, nofollow" };
const antwort = (status: number) => new Response(null, { status, headers: HEADERS });

/**
 * Matomo endpoint on our own domain (lib/matomo.ts, ADR-004), on luibui.com and app.luibui.com.
 * Not rewritten by the middleware. Answers at once and forwards after the response.
 */
async function handle(req: Request): Promise<Response> {
  if (!matomoAn()) return antwort(404);
  // Objection (cookie from the toggle on the privacy page), Do Not Track or Global Privacy
  // Control: accept and drop, also when an old tab still sends
  if (hatWiderspruch(req.headers.get("cookie")) || headerSignal(req.headers)) return antwort(204);
  // The address only serves this counter in memory and, shortened, Matomo (privacy policy 3a)
  const ip = clientIp(req.headers.get("x-forwarded-for"));
  if (!begrenzer.erlaubt(ip || "unbekannt")) return antwort(429);
  const params = new URL(req.url).searchParams;
  if (req.method === "POST") {
    const body = await koerperLesen(req, MAX_KOERPER);
    if (!body) return antwort(413);
    for (const [k, v] of new URLSearchParams(new TextDecoder().decode(body))) params.append(k, v);
  }
  const daten = bereinigen(params, req.headers.get("host") ?? "");
  if (!daten) return antwort(204);
  const ua = req.headers.get("user-agent") ?? "";
  const sprache = req.headers.get("accept-language") ?? "";
  after(() => weiterreichen(daten, ip, ua, sprache));
  return antwort(204);
}

export { handle as GET, handle as POST };
