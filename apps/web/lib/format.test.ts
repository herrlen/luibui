import { describe, expect, it } from "vitest";

import { AMPEL_TEXT, datum, groesse } from "./format";

describe("format", () => {
  it("formats sizes in German", () => {
    expect(groesse(512)).toBe("512 B");
    expect(groesse(1536)).toBe("1,5 KB");
    expect(groesse(5 * 1024 * 1024)).toBe("5 MB");
  });
  it("formats dates in Europe/Berlin", () => {
    expect(datum("2026-09-27T22:30:00Z")).toBe("28. September 2026");
  });
  it("never calls green safe", () => {
    expect(Object.values(AMPEL_TEXT).join(" ").toLowerCase()).not.toContain("sicher");
  });
});

describe("format in English (I18N-1)", () => {
  it("formats sizes and dates for the English UI", async () => {
    const { datum: d, groesse: g, LABELS } = await import("./format");
    expect(g(1536, "en")).toBe("1.5 KB");
    expect(d("2026-09-27T22:30:00Z", "en")).toBe("28 September 2026");
    expect(Object.values(LABELS.en.ampel).join(" ").toLowerCase()).not.toContain("safe");
  });
  it("has an English label for every German one", async () => {
    const { LABELS } = await import("./format");
    for (const gruppe of Object.keys(LABELS.de) as (keyof typeof LABELS.de)[]) {
      expect(Object.keys(LABELS.en[gruppe]).sort()).toEqual(Object.keys(LABELS.de[gruppe]).sort());
    }
  });
});
