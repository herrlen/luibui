import { NextRequest } from "next/server";
import { afterEach, describe, expect, it, vi } from "vitest";

import { browserSignal, hatWiderspruch, headerSignal, WIDERSPRUCH_COOKIE } from "./widerspruch";
import { widerspruchSetzen } from "./widerspruch-setzen";

describe("objection signals (ADR-004)", () => {
  it("reads the cookie exactly", () => {
    expect(hatWiderspruch("a=1; luibui_widerspruch=1")).toBe(true);
    expect(hatWiderspruch("luibui_widerspruch=0")).toBe(false);
    expect(hatWiderspruch("xluibui_widerspruch=1")).toBe(false);
    expect(hatWiderspruch(null)).toBe(false);
  });

  it("counts Do Not Track and Global Privacy Control", () => {
    expect(headerSignal(new Headers({ dnt: "1" }))).toBe(true);
    expect(headerSignal(new Headers({ "sec-gpc": "1" }))).toBe(true);
    expect(headerSignal(new Headers({ dnt: "0" }))).toBe(false);
    expect(browserSignal({ doNotTrack: "1" })).toBe(true);
    expect(browserSignal({ globalPrivacyControl: true })).toBe(true);
    expect(browserSignal({}, { doNotTrack: "yes" })).toBe(true);
    expect(browserSignal({ doNotTrack: "unspecified" })).toBe(false);
  });
});

function post(messung: string, headers: Record<string, string> = {}) {
  return new NextRequest("https://luibui.com/widerspruch", {
    method: "POST",
    headers: {
      host: "luibui.com",
      "x-forwarded-proto": "https",
      "content-type": "application/x-www-form-urlencoded",
      ...headers,
    },
    body: new URLSearchParams({ messung }).toString(),
  });
}

describe("POST /widerspruch", () => {
  afterEach(() => vi.unstubAllEnvs());

  it("sets the cookie for both hosts, readable by the tracker, 400 days, and goes back", async () => {
    const res = await widerspruchSetzen(post("aus", { origin: "https://luibui.com", "sec-fetch-site": "same-origin" }));
    expect(res.status).toBe(303);
    expect(res.headers.get("location")).toBe("/datenschutz#reichweitenmessung");
    const c = res.headers.get("set-cookie") ?? "";
    expect(c).toContain(`${WIDERSPRUCH_COOKIE}=1`);
    expect(c).toContain("Domain=luibui.com");
    expect(c).toContain("Max-Age=34560000");
    expect(c).toContain("Secure");
    expect(c.toLowerCase()).toContain("samesite=lax");
    expect(c).not.toContain("HttpOnly");
  });

  it("deletes it again", async () => {
    const res = await widerspruchSetzen(post("an", { origin: "https://app.luibui.com", "sec-fetch-site": "same-site" }));
    expect(res.headers.get("set-cookie")).toMatch(/luibui_widerspruch=;.*Max-Age=0/);
  });

  it("refuses foreign sites, so nobody switches the measurement back on", async () => {
    const fremd: Record<string, string>[] = [
      { origin: "https://evil.example", "sec-fetch-site": "cross-site" },
      { origin: "https://evil.example" },
      { "sec-fetch-site": "cross-site" },
      { origin: "null" },
    ];
    for (const h of fremd) {
      const res = await widerspruchSetzen(post("an", h));
      expect(res.status).toBe(403);
      expect(res.headers.get("set-cookie")).toBeNull();
    }
  });
});
