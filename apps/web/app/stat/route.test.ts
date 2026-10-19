import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
// after() needs a request scope; here the forwarding runs at once
vi.mock("next/server", async (orig) => ({ ...(await orig<typeof import("next/server")>()), after: (f: () => unknown) => f() }));

const gesendet: { url: string; body: URLSearchParams; headers: Headers }[] = [];

async function laden() {
  vi.resetModules();
  return import("./route");
}

function anfrage(q: Record<string, string>, headers: Record<string, string> = {}, body?: string) {
  return new Request(`https://luibui.com/stat?${new URLSearchParams(q)}`, {
    method: "POST",
    headers: { host: "luibui.com", "x-forwarded-for": "203.0.113.42, 100.121.0.9", "user-agent": "UA", ...headers },
    body,
  });
}

const HIT = { action_name: "x", url: "https://luibui.com/doku" };

describe("/stat (ADR-004)", () => {
  beforeEach(() => {
    gesendet.length = 0;
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string, init: RequestInit) => {
        gesendet.push({ url, body: new URLSearchParams(String(init.body)), headers: new Headers(init.headers) });
        return new Response(null, { status: 204 });
      }),
    );
    vi.stubEnv("MATOMO_URL", "https://analytics.example/");
    vi.stubEnv("MATOMO_SITE_ID", "7");
    vi.stubEnv("MATOMO_TOKEN", "geheim");
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });

  it("is off (404) unless all three variables are set", async () => {
    vi.stubEnv("MATOMO_TOKEN", "");
    const { POST } = await laden();
    expect((await POST(anfrage(HIT))).status).toBe(404);
    vi.stubEnv("MATOMO_TOKEN", "geheim");
    vi.stubEnv("MATOMO_URL", "http://analytics.example");
    expect((await (await laden()).POST(anfrage(HIT))).status).toBe(404);
    expect(gesendet).toEqual([]);
  });

  it("forwards a cleaned hit with site, token and the shortened IP", async () => {
    const { POST } = await laden();
    const res = await POST(anfrage({ ...HIT, token_auth: "fremd", cip: "9.9.9.9", idsite: "1" }));
    expect(res.status).toBe(204);
    expect(res.headers.get("x-robots-tag")).toBe("noindex, nofollow");
    expect(gesendet).toHaveLength(1);
    const { url, body, headers } = gesendet[0];
    expect(url).toBe("https://analytics.example/matomo.php");
    expect(body.get("idsite")).toBe("7");
    expect(body.get("token_auth")).toBe("geheim");
    expect(body.get("cip")).toBe("203.0.0.0");
    expect(body.get("rec")).toBe("1");
    expect(body.get("action_name")).toBe("luibui.com/Doku");
    expect(headers.get("user-agent")).toBe("UA");
  });

  it("drops hits with an objection, Do Not Track or GPC", async () => {
    const { POST } = await laden();
    const signale: Record<string, string>[] = [{ cookie: "luibui_widerspruch=1" }, { dnt: "1" }, { "sec-gpc": "1" }];
    for (const h of signale) {
      expect((await POST(anfrage(HIT, h))).status).toBe(204);
    }
    expect(gesendet).toEqual([]);
  });

  it("refuses large bodies and limits hits per address", async () => {
    const { POST } = await laden();
    expect((await POST(anfrage({}, {}, "e_c=" + "x".repeat(20_000)))).status).toBe(413);
    let status = 0;
    for (let i = 0; i < 121; i++) status = (await POST(anfrage(HIT, { "x-forwarded-for": "198.51.100.7" }))).status;
    expect(status).toBe(429);
  });

  it("forwards nothing for foreign addresses or unknown events", async () => {
    const { POST } = await laden();
    await POST(anfrage({ action_name: "x", url: "https://evil.example/" }));
    await POST(anfrage({ url: "https://luibui.com/", e_c: "Scan", e_a: "Started", e_n: "https://github.com/a/b" }));
    expect(gesendet).toEqual([]);
  });
});
