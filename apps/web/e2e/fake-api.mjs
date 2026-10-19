// Stand-in for the API during the browser tests (e2e/, ADR-004): just enough answers for the
// pages, the quick scan and the auth calls whose events are measured. No database, no checks.
// Started by playwright.config.ts; never part of the image.
import { readFileSync } from "node:fs";
import { createServer } from "node:http";
import { randomUUID } from "node:crypto";

const PORT = Number(process.env.FAKE_API_PORT ?? 3198);
const beispiel = JSON.parse(readFileSync(new URL("../content/beispielbericht.json", import.meta.url), "utf8"));
/** What a visitor types in the quick scan; e2e/analytics.spec.ts asserts it never reaches Matomo. */
const GEHEIM = "https://github.com/geheim-besitzer/geheimes-repo";

const abrufe = new Map();

function json(res, status, body) {
  res.writeHead(status, { "content-type": "application/json" }).end(JSON.stringify(body));
}

function scan(id, n) {
  const fertig = n > 1;
  const jetzt = new Date().toISOString();
  return {
    id,
    project_id: null,
    status: fertig ? "fertig" : "laeuft",
    scan_art: "schnell",
    pruefumfang: "paket",
    ampeln: fertig ? beispiel.ampeln : null,
    note: fertig ? beispiel.note : null,
    freigabe: fertig ? beispiel.freigabe : null,
    fehler: null,
    created_at: jetzt,
    finished_at: fertig ? jetzt : null,
    fortschritt: fertig ? null : { schritt: 2, von: 9, titel: "Dateien" },
    bericht: fertig
      ? { ...beispiel, scan_art: "schnell", geprueft_am: jetzt, paket: { ...beispiel.paket, name: "geheimes-repo", quelle: "git", git_url: GEHEIM } }
      : null,
  };
}

createServer((req, res) => {
  let body = "";
  req.on("data", (c) => (body += c));
  req.on("end", () => {
    const url = new URL(req.url ?? "/", "http://fake");
    const p = url.pathname;
    if (p === "/health") return json(res, 200, { ok: true });
    if (p === "/api/v1/register/pakete") return json(res, 200, []);
    if (p === "/api/v1/quickscans" && req.method === "POST") return json(res, 201, { id: randomUUID() });
    const q = /^\/api\/v1\/quickscans\/([0-9a-f-]{36})$/.exec(p);
    if (q && req.method === "GET") {
      const n = (abrufe.get(q[1]) ?? 0) + 1;
      abrufe.set(q[1], n);
      return json(res, 200, scan(q[1], n));
    }
    if (p === "/api/v1/auth/anmelden" && req.method === "POST") return json(res, 200, { ok: true });
    if (p === "/api/v1/auth/bestaetigen" && req.method === "POST") return json(res, 200, { bestaetigt: true });
    if (p === "/api/v1/auth/ich") return json(res, 401, { detail: { code: "nicht_angemeldet", text: "Nicht angemeldet" } });
    return json(res, 404, { detail: { code: "nicht_gefunden", text: "Nicht gefunden" } });
  });
}).listen(PORT, "127.0.0.1");
