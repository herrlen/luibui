import { readdirSync, statSync } from "node:fs";
import path from "node:path";

import { describe, expect, it } from "vitest";

import { OEFFENTLICHE_SEITEN, robotsTxt, sitemapXml } from "./seo";

describe("robots.txt (SEO-1)", () => {
  it("lets crawlers into the developer area, so they see its noindex", () => {
    expect(robotsTxt("app.luibui.com")).toBe("User-agent: *\nAllow: /\n");
    expect(robotsTxt("APP.localhost:3000")).not.toContain("Disallow");
  });

  it("allows the public site, results carry noindex instead of a block, sitemap on the fixed origin", () => {
    const text = robotsTxt("luibui.com");
    expect(text).toContain("Allow: /\n");
    expect(text).not.toContain("/schnellscan/");
    expect(text).not.toContain("/bericht/");
    expect(text).toContain("Disallow: /api/");
    expect(text).toContain("Sitemap: https://luibui.com/sitemap.xml");
    // never from the Host header
    expect(robotsTxt("localhost:3000")).toContain("Sitemap: https://luibui.com/sitemap.xml");
    expect(robotsTxt("evil.example")).toContain("Sitemap: https://luibui.com/sitemap.xml");
  });
});

describe("sitemap", () => {
  it("lists every public page once", () => {
    const xml = sitemapXml("https://luibui.com");
    expect(xml).toContain("<loc>https://luibui.com/</loc>");
    expect(xml).toContain("<loc>https://luibui.com/doku</loc>");
    expect(xml.match(/<loc>/g)).toHaveLength(OEFFENTLICHE_SEITEN.length);
  });

  it("contains exactly the static public pages that exist", () => {
    const wurzel = path.resolve(__dirname, "../app/oeffentlich");
    const vorhanden = readdirSync(wurzel)
      .filter((n) => statSync(path.join(wurzel, n)).isDirectory() && !n.includes("["))
      .filter((n) => {
        try {
          return statSync(path.join(wurzel, n, "page.tsx")).isFile();
        } catch {
          return false;
        }
      })
      .map((n) => `/${n}`);
    expect([...OEFFENTLICHE_SEITEN].sort()).toEqual(["/", ...vorhanden].sort());
  });
});

describe("sitemap with packages", () => {
  it("adds package pages after the static ones", () => {
    const xml = sitemapXml("https://luibui.com", ["/pakete/acme/wetter"]);
    expect(xml).toContain("<loc>https://luibui.com/pakete/acme/wetter</loc>");
    expect(xml.match(/<loc>/g)).toHaveLength(OEFFENTLICHE_SEITEN.length + 1);
  });
});
