import { readFileSync } from "node:fs";
import path from "node:path";

import { describe, expect, it } from "vitest";

import { config } from "../middleware";

// RFC 9116. Expires must lie in the future: renew it once a year (next: before the date below).
describe("/.well-known/security.txt (SEC-13)", () => {
  const text = readFileSync(path.resolve(__dirname, "../public/.well-known/security.txt"), "utf8");
  const felder = text.split("\n").filter((z) => z && !z.startsWith("#"));

  it("names a contact and has not expired", () => {
    expect(felder).toContain("Contact: mailto:security@luibui.com");
    const ablauf = felder.find((z) => z.startsWith("Expires: "))?.slice(9) ?? "";
    expect(new Date(ablauf).getTime()).toBeGreaterThan(Date.now());
    expect(new Date(ablauf).getTime() - Date.now()).toBeLessThan(400 * 86400 * 1000);
  });

  it("is served as a file, not rewritten into a page", () => {
    const muster = new RegExp(`^${config.matcher[0]}$`);
    expect(muster.test("/.well-known/security.txt")).toBe(false);
    expect(muster.test("/doku")).toBe(true);
  });
});
