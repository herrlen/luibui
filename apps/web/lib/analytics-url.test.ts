import { describe, expect, it } from "vitest";

import {
  EREIGNISSE,
  erlaubtesEreignis,
  istEigenerHost,
  normalisePath,
  normaliseReferrer,
  normaliseUrl,
  pageTitle,
  UNBEKANNT,
} from "./analytics-url";

const UUID = "3f2b8c1e-9a4d-4e6f-8b2a-1c3d5e7f9a0b";

describe("normalisePath (ADR-004)", () => {
  it("replaces every identifier on luibui.com", () => {
    expect(normalisePath(`/schnellscan/${UUID}`, false)).toBe("/schnellscan/:id");
    expect(normalisePath("/bericht/AbC_dEf-123456789xyzTOKEN", false)).toBe("/bericht/:id");
    expect(normalisePath("/pakete/acme/wetter", false)).toBe("/pakete/:ns/:name");
    expect(normalisePath("/pakete/max-mustermann/privat", false)).toBe("/pakete/:ns/:name");
    expect(normalisePath("/pakete", false)).toBe("/pakete");
    expect(normalisePath("/", false)).toBe("/");
    expect(normalisePath("", false)).toBe("/");
    expect(normalisePath("/Datenschutz/", false)).toBe("/datenschutz");
  });

  it("replaces every identifier on app.luibui.com", () => {
    expect(normalisePath(`/pruefungen/${UUID}`, true)).toBe("/pruefungen/:id");
    expect(normalisePath(`/pruefungen/${UUID}/dateien/SKILL.md`, true)).toBe("/pruefungen/:id/dateien/:id");
    expect(normalisePath(`/projekte/${UUID}`, true)).toBe("/projekte/:id");
    expect(normalisePath(`/projekte/${UUID}/vergleich`, true)).toBe("/projekte/:id/vergleich");
    expect(normalisePath("/konto/beleg/42", true)).toBe("/konto/beleg/:id");
    expect(normalisePath(`/moderation/${UUID}`, true)).toBe("/moderation/:id");
    expect(normalisePath("/anmelden", true)).toBe("/anmelden");
  });

  it("turns unknown addresses into one placeholder, never their text", () => {
    expect(normalisePath("/https%3A%2F%2Fgithub.com%2Fbesitzer%2Fgeheim", false)).toBe(UNBEKANNT);
    expect(normalisePath("/max.mustermann@example.com", false)).toBe(UNBEKANNT);
    expect(normalisePath("/pakete/a/b/c", false)).toBe(UNBEKANNT);
    expect(normalisePath("/pruefungen", false)).toBe(UNBEKANNT); // app route on the public host
    expect(normalisePath("/so-pruefen-wir", true)).toBe(UNBEKANNT); // public route on the app host
    expect(normalisePath("/oeffentlich/doku", false)).toBe(UNBEKANNT);
  });
});

describe("normaliseUrl", () => {
  it("drops fragments and parameters with scan targets, tokens, keys and mails", () => {
    expect(normaliseUrl("https://app.luibui.com/bestaetigen?token=geheim#x")).toBe("https://app.luibui.com/bestaetigen");
    expect(normaliseUrl("https://app.luibui.com/passwort-neu?token=abc")).toBe("https://app.luibui.com/passwort-neu");
    expect(normaliseUrl("https://app.luibui.com/guthaben/zurueck?token=PAYPAL123&PayerID=X")).toBe(
      "https://app.luibui.com/guthaben/zurueck",
    );
    expect(
      normaliseUrl("https://luibui.com/?git_url=https://github.com/a/b&api_key=lb_123&email=a@b.de&code=1#schnellscan"),
    ).toBe("https://luibui.com/");
    expect(normaliseUrl(`https://luibui.com/pakete/acme/wetter?version=1.2.3`)).toBe("https://luibui.com/pakete/:ns/:name");
  });

  it("keeps plain utm_* only on indexable public pages", () => {
    expect(normaliseUrl("https://luibui.com/?utm_source=newsletter&utm_campaign=okt-2026&gclid=x")).toBe(
      "https://luibui.com/?utm_source=newsletter&utm_campaign=okt-2026",
    );
    expect(normaliseUrl("https://luibui.com/doku?utm_medium=a%40b.de")).toBe("https://luibui.com/doku");
    expect(normaliseUrl("https://luibui.com/doku?utm_source=https%3A%2F%2Fgithub.com%2Fa")).toBe("https://luibui.com/doku");
    expect(normaliseUrl(`https://luibui.com/schnellscan/${UUID}?utm_source=x`)).toBe("https://luibui.com/schnellscan/:id");
    expect(normaliseUrl("https://app.luibui.com/registrieren?utm_source=x")).toBe("https://app.luibui.com/registrieren");
  });

  it("refuses what is no web address", () => {
    expect(normaliseUrl("javascript:alert(1)")).toBe("");
    expect(normaliseUrl("kaputt")).toBe("");
  });
});

describe("normaliseReferrer", () => {
  it("own pages normalised, foreign pages only with their origin", () => {
    expect(normaliseReferrer(`https://luibui.com/schnellscan/${UUID}`, "app.luibui.com")).toBe(
      "https://luibui.com/schnellscan/:id",
    );
    expect(normaliseReferrer("https://github.com/besitzer/geheimes-repo?tab=readme", "luibui.com")).toBe(
      "https://github.com/",
    );
    expect(normaliseReferrer("", "luibui.com")).toBe("");
    expect(normaliseReferrer("android-app://x", "luibui.com")).toBe("");
  });

  it("knows which hosts are ours", () => {
    expect(istEigenerHost("app.luibui.com", "luibui.com")).toBe(true);
    expect(istEigenerHost("luibui.com", "app.luibui.com")).toBe(true);
    expect(istEigenerHost("app.localhost:3100", "localhost:3100")).toBe(true);
    expect(istEigenerHost("luibui.com.evil.example", "luibui.com")).toBe(false);
    expect(istEigenerHost("api.luibui.com", "luibui.com")).toBe(false);
  });
});

describe("pageTitle", () => {
  it("is generic, never a name from the address", () => {
    expect(pageTitle("luibui.com", "/", false)).toBe("luibui.com/Startseite");
    expect(pageTitle("luibui.com", "/pakete/acme/wetter", false)).toBe("luibui.com/Paket");
    expect(pageTitle("app.luibui.com", `/pruefungen/${UUID}`, true)).toBe("app.luibui.com/Prüfbericht");
    expect(pageTitle("app.luibui.com", "/pruefungen/x/dateien/geheim.py", true)).toBe("app.luibui.com/Datei");
    expect(pageTitle("luibui.com", "/irgendwas", false)).toBe("luibui.com/Seite");
  });
});

describe("events", () => {
  it("lets only the fixed vocabulary through", () => {
    expect(erlaubtesEreignis("Marketing", "CTA Click", "hero")).toBe(true);
    expect(erlaubtesEreignis("Scan", "Started", "git")).toBe(true);
    expect(erlaubtesEreignis("Scan", "Completed", "gesperrt")).toBe(true);
    expect(erlaubtesEreignis("Scan", "Failed")).toBe(true);
    expect(erlaubtesEreignis("Report", "Exported", "sarif")).toBe(true);
    expect(erlaubtesEreignis("Account", "Signup completed")).toBe(true);
    expect(erlaubtesEreignis("Account", "Login", "password")).toBe(true);

    expect(erlaubtesEreignis("Scan", "Started", "https://github.com/a/b")).toBe(false);
    expect(erlaubtesEreignis("Scan", "Failed", "Timeout beim Klonen von a/b")).toBe(false);
    expect(erlaubtesEreignis("Scan", "Completed")).toBe(false);
    expect(erlaubtesEreignis("Account", "Login", "a@b.de")).toBe(false);
    expect(erlaubtesEreignis("Erfunden", "X")).toBe(false);
    expect(erlaubtesEreignis("constructor", "name", "O")).toBe(false);
    expect(erlaubtesEreignis("Scan", "constructor")).toBe(false);
    expect(erlaubtesEreignis("__proto__", "toString")).toBe(false);
  });

  it("names are short machine words", () => {
    for (const aktionen of Object.values(EREIGNISSE)) {
      for (const namen of Object.values(aktionen)) for (const n of namen) expect(n).toMatch(/^[a-z_-]{2,20}$/);
    }
  });
});
