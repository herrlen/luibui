import { describe, expect, it } from "vitest";

import { anonymizeIp, Begrenzer, bereinigen, clientIp, koerperLesen } from "./matomo-params";

const p = (q: Record<string, string>) => new URLSearchParams(q);

describe("bereinigen (Matomo proxy, ADR-004)", () => {
  it("keeps only allowlisted parameters and rebuilds address and title", () => {
    const out = bereinigen(
      p({
        action_name: "luibui.com/https://github.com/geheim/repo",
        url: "https://luibui.com/schnellscan/3f2b8c1e-9a4d-4e6f-8b2a-1c3d5e7f9a0b?git_url=x#y",
        urlref: "https://github.com/geheim/repo",
        token_auth: "fremd",
        cip: "1.2.3.4",
        idsite: "99",
        uid: "a@b.de",
        _id: "abcdef1234567890",
        res: "1920x1080",
        uadata: '{"model":"x"}',
        e_v: "5",
        h: "12",
        m: "5",
        s: "9",
        pv_id: "Ab12Cd",
        rand: "123",
      }),
      "luibui.com",
    );
    expect(out).not.toBeNull();
    expect(Object.fromEntries(out!)).toEqual({
      url: "https://luibui.com/schnellscan/:id",
      urlref: "https://github.com/",
      action_name: "luibui.com/Schnellscan",
      h: "12",
      m: "5",
      s: "9",
      pv_id: "Ab12Cd",
      rand: "123",
    });
  });

  it("drops hits about foreign hosts or without an address", () => {
    expect(bereinigen(p({ action_name: "x", url: "https://evil.example/" }), "luibui.com")).toBeNull();
    expect(bereinigen(p({ action_name: "x" }), "luibui.com")).toBeNull();
    expect(bereinigen(p({ url: "https://luibui.com/" }), "luibui.com")).toBeNull();
    // app.luibui.com and luibui.com are one site
    expect(bereinigen(p({ action_name: "x", url: "https://luibui.com/" }), "app.luibui.com")).not.toBeNull();
  });

  it("lets only events from the vocabulary through", () => {
    const ok = bereinigen(p({ url: "https://app.luibui.com/", e_c: "Scan", e_a: "Started", e_n: "git" }), "app.luibui.com");
    expect(ok?.get("e_n")).toBe("git");
    expect(ok?.has("action_name")).toBe(false);
    expect(
      bereinigen(p({ url: "https://app.luibui.com/", e_c: "Scan", e_a: "Started", e_n: "github.com/a/b" }), "app.luibui.com"),
    ).toBeNull();
    expect(bereinigen(p({ url: "https://app.luibui.com/", e_c: "Freitext", e_a: "a@b.de" }), "app.luibui.com")).toBeNull();
    expect(bereinigen(p({ url: "https://app.luibui.com/", e_n: "hero" }), "app.luibui.com")).toBeNull();
  });

  it("ignores repeated parameters and overlong values", () => {
    const q = new URLSearchParams();
    q.append("url", "https://luibui.com/");
    q.append("url", "https://evil.example/");
    q.append("action_name", "x");
    q.append("pv_id", "x".repeat(3000));
    const out = bereinigen(q, "luibui.com");
    expect(out?.get("url")).toBe("https://luibui.com/");
    expect(out?.has("pv_id")).toBe(false);
  });
});

describe("anonymizeIp", () => {
  it("shortens IPv4 to two bytes and IPv6 to 48 bits", () => {
    expect(anonymizeIp("203.0.113.42")).toBe("203.0.0.0");
    expect(anonymizeIp("::ffff:203.0.113.42")).toBe("203.0.0.0");
    expect(anonymizeIp("2001:db8:85a3:8d3:1319:8a2e:370:7348")).toBe("2001:db8:85a3::");
    expect(anonymizeIp("2001:db8::1")).toBe("2001:db8:0::");
    expect(anonymizeIp("kaputt")).toBe("");
  });
});

describe("clientIp", () => {
  it("reads from the right and skips internal hops", () => {
    expect(clientIp("203.0.113.42")).toBe("203.0.113.42");
    expect(clientIp("1.1.1.1, 203.0.113.42, 100.121.4.5")).toBe("203.0.113.42");
    expect(clientIp("203.0.113.42, 10.0.0.1, 127.0.0.1")).toBe("203.0.113.42");
    expect(clientIp("2001:db8::1, ::1")).toBe("2001:db8::1");
    expect(clientIp("kein-ip, 10.0.0.1")).toBe("");
    expect(clientIp(null)).toBe("");
  });
});

describe("Begrenzer", () => {
  it("counts per key in a sliding window and forgets addresses", () => {
    const b = new Begrenzer(2, 60_000);
    expect(b.erlaubt("a", 0)).toBe(true);
    expect(b.erlaubt("a", 1)).toBe(true);
    expect(b.erlaubt("a", 2)).toBe(false);
    expect(b.erlaubt("b", 3)).toBe(true);
    expect(b.erlaubt("a", 60_001)).toBe(true);
    // two windows after the last hit nothing of "a" or "b" is left
    b.erlaubt("c", 180_100);
    expect(b.groesse).toBe(1);
  });
});

describe("koerperLesen", () => {
  it("reads small bodies and refuses large ones without reading them whole", async () => {
    const klein = await koerperLesen(new Request("http://x/", { method: "POST", body: "a=1" }), 16);
    expect(new TextDecoder().decode(klein!)).toBe("a=1");
    expect(await koerperLesen(new Request("http://x/", { method: "POST", body: "x".repeat(17) }), 16)).toBeNull();
    const strom = new ReadableStream<Uint8Array>({
      start(c) {
        for (let i = 0; i < 10; i++) c.enqueue(new Uint8Array(10));
        c.close();
      },
    });
    const gechunkt = new Request("http://x/", { method: "POST", body: strom, duplex: "half" } as RequestInit);
    expect(await koerperLesen(gechunkt, 50)).toBeNull();
  });
});
