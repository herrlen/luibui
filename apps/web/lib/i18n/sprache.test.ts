import { NextRequest } from "next/server";
import { describe, expect, it } from "vitest";

import { alsSprache, cookieDomain, sichererPfad, SPRACH_COOKIE } from "./sprache";
import { spracheSetzen } from "./umschalten";

describe("language helpers (I18N-1)", () => {
  it("knows only de and en, German otherwise", () => {
    expect(alsSprache("en")).toBe("en");
    expect(alsSprache("de")).toBe("de");
    expect(alsSprache("fr")).toBe("de");
    expect(alsSprache(undefined)).toBe("de");
  });

  it("accepts only paths on this host as the way back", () => {
    expect(sichererPfad("/konto#tokens")).toBe("/konto#tokens");
    expect(sichererPfad("//evil.example/x")).toBeNull();
    expect(sichererPfad("/\\evil.example")).toBeNull();
    expect(sichererPfad("https://evil.example")).toBeNull();
    expect(sichererPfad("/x\r\nSet-Cookie: a=b")).toBeNull();
    expect(sichererPfad(null)).toBeNull();
  });

  it("refuses paths that a browser would turn into another site (SEC-8)", () => {
    for (const boese of ["/\t/evil.example", "/\n/evil.example", "/\r/evil.example", "/ /evil.example", "/\u000b/x", "/a\\b", "/\u00a0/x"]) {
      expect(sichererPfad(boese)).toBeNull();
    }
    expect(sichererPfad(decodeURIComponent("/%09/evil.example"))).toBeNull();
    expect(sichererPfad("/guthaben?x=1")).toBe("/guthaben?x=1");
    expect(sichererPfad("/projekte/%2F%2Fevil")).toBe("/projekte/%2F%2Fevil"); // encoded stays a path
  });

  it("shares the cookie between luibui.com and app.luibui.com, nowhere else", () => {
    expect(cookieDomain("luibui.com")).toBe("luibui.com");
    expect(cookieDomain("app.luibui.com")).toBe("luibui.com");
    expect(cookieDomain("localhost:3000")).toBeUndefined();
    expect(cookieDomain("luibui.com.evil.example")).toBeUndefined();
  });
});

function anfrage(form: Record<string, string>, headers: Record<string, string> = {}): NextRequest {
  const body = new URLSearchParams(form);
  return new NextRequest("https://app.luibui.com/sprache", {
    method: "POST",
    body,
    headers: { host: "app.luibui.com", "x-forwarded-proto": "https", "content-type": "application/x-www-form-urlencoded", ...headers },
  });
}

describe("POST /sprache", () => {
  it("sets the language cookie and sends the browser back", async () => {
    const res = await spracheSetzen(anfrage({ sprache: "en", zurueck: "/projekte" }));
    expect(res.status).toBe(303);
    expect(res.headers.get("location")).toBe("/projekte");
    const cookie = res.headers.get("set-cookie") ?? "";
    expect(cookie).toContain(`${SPRACH_COOKIE}=en`);
    expect(cookie.toLowerCase()).toContain("domain=luibui.com");
    expect(cookie.toLowerCase()).toContain("secure");
    expect(cookie.toLowerCase()).toContain("samesite=lax");
  });

  it("never redirects to another site", async () => {
    const res = await spracheSetzen(anfrage({ sprache: "de", zurueck: "//evil.example" }, { referer: "https://evil.example/x" }));
    expect(res.headers.get("location")).toBe("/");
  });

  it("falls back to German for unknown values", async () => {
    const res = await spracheSetzen(anfrage({ sprache: "<script>", zurueck: "/" }));
    expect(res.headers.get("set-cookie")).toContain(`${SPRACH_COOKIE}=de`);
  });
});
