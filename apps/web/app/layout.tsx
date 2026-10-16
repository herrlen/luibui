import "@fontsource/ibm-plex-sans/400.css";
import "@fontsource/ibm-plex-sans/500.css";
import "@fontsource/ibm-plex-sans/600.css";
import "@fontsource/ibm-plex-sans/700.css";
import "@fontsource/ibm-plex-mono/400.css";
import "@fontsource/ibm-plex-mono/500.css";
import "./globals.css";

import type { Metadata } from "next";
import type { ReactNode } from "react";

import { SpracheAnbieter } from "@/lib/i18n/Kontext";
import { aktuelleSprache } from "@/lib/i18n/server";
import { zweisprachig } from "@/lib/i18n/sprache";

const TEXT = zweisprachig({
  de: {
    titel: "luibui – Prüfstelle für KI-Skills und MCP-Server",
    ogTitel: "luibui – Prüfen, bevor man installiert",
    beschreibung:
      "Prüfstelle für KI-Skills, Plugins, Tools und MCP-Server. Bericht mit Ampeln für Sicherheit und DSGVO.",
    locale: "de_DE",
    zumInhalt: "Zum Inhalt",
  },
  en: {
    titel: "luibui – Checks for AI skills and MCP servers",
    ogTitel: "luibui – Check before you install",
    beschreibung:
      "luibui checks AI skills, plugins, tools and MCP servers. A report with traffic lights for security and GDPR.",
    locale: "en_GB",
    zumInhalt: "Skip to content",
  },
});

export async function generateMetadata(): Promise<Metadata> {
  const t = TEXT[await aktuelleSprache()];
  return {
    metadataBase: new URL("https://luibui.com"),
    title: t.titel,
    description: t.beschreibung,
    openGraph: {
      type: "website",
      locale: t.locale,
      siteName: "luibui",
      title: t.ogTitel,
      description: t.beschreibung,
    },
    icons: {
      icon: [
        { url: "/favicon.svg", type: "image/svg+xml" },
        { url: "/favicon.ico", sizes: "any" },
      ],
      apple: "/apple-touch-icon.png",
    },
  };
}

export default async function RootLayout({ children }: { children: ReactNode }) {
  const sprache = await aktuelleSprache();
  return (
    <html lang={sprache}>
      <body className="min-h-screen antialiased">
        <a
          href="#inhalt"
          className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:bg-surface focus:p-2"
        >
          {TEXT[sprache].zumInhalt}
        </a>
        <SpracheAnbieter sprache={sprache}>{children}</SpracheAnbieter>
      </body>
    </html>
  );
}
