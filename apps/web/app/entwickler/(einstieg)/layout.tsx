import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";

import { LogoMarke } from "@/components/Logo";
import { Sprachwahl } from "@/components/Sprachwahl";
import { aktuelleSprache } from "@/lib/i18n/server";
import { zweisprachig } from "@/lib/i18n/sprache";

// The developer area is never indexed (SEO-1); the X-Robots-Tag header says the same.
export const metadata: Metadata = { robots: { index: false, follow: false } };

const TEXT = zweisprachig({
  de: {
    haupt: "Hauptnavigation",
    uebersicht: "Übersicht",
    konto: "Konto",
    rechtliches: "Rechtliches",
    impressum: "Impressum",
    datenschutz: "Datenschutz",
    nutzungsbedingungen: "Nutzungsbedingungen",
    widerruf: "Widerruf",
    kontakt: "Kontakt",
  },
  en: {
    haupt: "Main navigation",
    uebersicht: "Overview",
    konto: "Account",
    rechtliches: "Legal",
    impressum: "Legal notice (Impressum)",
    datenschutz: "Privacy policy",
    nutzungsbedingungen: "Terms of use",
    widerruf: "Right of withdrawal",
    kontakt: "Contact",
  },
});

export default async function EinstiegLayout({ children }: { children: ReactNode }) {
  const t = TEXT[await aktuelleSprache()];
  return (
    <>
      <header className="border-b border-linie bg-surface">
        <nav className="mx-auto flex min-h-[72px] max-w-5xl items-center gap-6 px-4 py-3" aria-label={t.haupt}>
          <Link href="/" className="flex items-center gap-2.5 text-ink">
            <LogoMarke />
            <span className="font-display text-2xl font-bold tracking-[-0.01em]">luibui</span>
          </Link>
          <Link href="/" className="text-sm hover:text-petrol">
            {t.uebersicht}
          </Link>
          <span className="ml-auto flex items-center gap-4">
            <Sprachwahl />
            <Link href="/konto" className="text-sm hover:text-petrol">
              {t.konto}
            </Link>
          </span>
        </nav>
      </header>
      <main id="inhalt" className="mx-auto max-w-5xl px-4 py-8">
        {children}
      </main>
      <footer className="border-t border-linie">
        <nav aria-label={t.rechtliches} className="mx-auto flex max-w-5xl flex-wrap gap-x-6 gap-y-2 px-4 py-6 text-sm text-muted">
          <Link href="/impressum" className="hover:text-petrol">
            {t.impressum}
          </Link>
          <Link href="/datenschutz" className="hover:text-petrol">
            {t.datenschutz}
          </Link>
          <Link href="/nutzungsbedingungen" className="hover:text-petrol">
            {t.nutzungsbedingungen}
          </Link>
          <Link href="/widerruf" className="hover:text-petrol">
            {t.widerruf}
          </Link>
          <Link href="/kontakt" className="hover:text-petrol">
            {t.kontakt}
          </Link>
        </nav>
      </footer>
    </>
  );
}
