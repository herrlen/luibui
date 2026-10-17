import { NextRequest } from "next/server";
import { afterEach, describe, expect, it, vi } from "vitest";

import { csp, middleware } from "../middleware";

describe("Content-Security-Policy (SEC-12)", () => {
  afterEach(() => vi.unstubAllEnvs());

  it("allows scripts only with the nonce, never inline without it", () => {
    const p = csp("abc");
    const script = p.split("; ").find((d) => d.startsWith("script-src")) ?? "";
    expect(script).toBe("script-src 'self' 'nonce-abc' 'strict-dynamic'");
    expect(script).not.toContain("unsafe");
    expect(p).toContain("frame-ancestors 'none'");
    expect(p).toContain("object-src 'none'");
  });

  it("sends a fresh nonce with every page in production and hands it to Next.js", () => {
    vi.stubEnv("NODE_ENV", "production");
    const antwort = () => middleware(new NextRequest("https://luibui.com/doku", { headers: { host: "luibui.com" } }));
    const a = antwort().headers.get("content-security-policy") ?? "";
    const b = antwort().headers.get("content-security-policy") ?? "";
    expect(a).toMatch(/'nonce-[A-Za-z0-9+/=]{20,}'/);
    expect(a).not.toBe(b);
    // the rewrite passes the policy on as a request header, where Next.js reads the nonce
    expect(antwort().headers.get("x-middleware-request-content-security-policy")).toMatch(/nonce-/);
  });
});
