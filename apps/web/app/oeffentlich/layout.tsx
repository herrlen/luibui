import Link from "next/link";
import type { ReactNode } from "react";

import { LogoMarke } from "@/components/Logo";
import { Sprachwahl } from "@/components/Sprachwahl";
import { appUrl } from "@/lib/hosts";
import { aktuelleSprache } from "@/lib/i18n/server";
import { zweisprachig } from "@/lib/i18n/sprache";

const TEXT = zweisprachig({
  de: {
    hauptnavigation: "Hauptnavigation",
    soPruefenWir: "So prüfen wir",
    register: "Register",
    doku: "Doku",
    anmelden: "Anmelden",
    registrieren: "Kostenlos registrieren",
    claim: "{t.claim}",
    pruefen: "Prüfen",
    rechtliches: "Rechtliches",
    impressum: "Impressum",
    datenschutz: "Datenschutz",
    nutzungsbedingungen: "Nutzungsbedingungen",
    widerruf: "Widerruf",
    kontakt: "Kontakt",
    gehostet: "Gehostet in Deutschland",
  },
  en: {
    hauptnavigation: "Main navigation",
    soPruefenWir: "How we check",
    register: "Registry",
    doku: "Docs",
    anmelden: "Log in",
    registrieren: "Sign up for free",
    claim: "Checks for AI skills, plugins, tools and MCP servers.",
    pruefen: "Checking",
    rechtliches: "Legal",
    impressum: "Legal notice (Impressum)",
    datenschutz: "Privacy policy",
    nutzungsbedingungen: "Terms of use",
    widerruf: "Right of withdrawal",
    kontakt: "Contact",
    gehostet: "Hosted in Germany",
  },
});

const BREITE = "mx-auto w-full max-w-[1440px] px-4 sm:px-8 lg:px-16";

export default async function OeffentlichLayout({ children }: { children: ReactNode }) {
  const anmelden = await appUrl("/anmelden");
  const registrieren = await appUrl("/registrieren");
  const t = TEXT[await aktuelleSprache()];
  return (
    <>
      <header className="border-b border-linie">
        <nav
          className={`${BREITE} flex min-h-[72px] flex-wrap items-center gap-x-6 gap-y-3 py-3 lg:gap-x-10`}
          aria-label={t.hauptnavigation}
        >
          <Link href="/" className="flex items-center gap-2.5 text-ink">
            <LogoMarke />
            <span className="font-display text-2xl font-bold tracking-[-0.01em]">luibui</span>
          </Link>
          <Link href="/so-pruefen-wir" className="text-[15px] font-medium text-ink hover:text-petrol">
            {t.soPruefenWir}
          </Link>
          <Link href="/pakete" className="text-[15px] font-medium text-ink hover:text-petrol">
            {t.register}
          </Link>
          <Link href="/doku" className="text-[15px] font-medium text-ink hover:text-petrol">
            {t.doku}
          </Link>
          <span className="ml-auto flex flex-wrap items-center gap-x-5 gap-y-2">
            <Sprachwahl />
            <a href={anmelden} className="text-[15px] font-medium text-ink hover:text-petrol">
              {t.anmelden}
            </a>
            <a
              href={registrieren}
              data-cta="header"
              className="inline-flex h-11 items-center rounded-[10px] bg-ink px-[18px] text-[15px] font-semibold text-grund hover:bg-petrol-dunkel"
            >
              {t.registrieren}
            </a>
          </span>
        </nav>
      </header>
      <main id="inhalt" className={`${BREITE} pb-24`}>
        {children}
      </main>
      <footer className="border-t border-linie">
        <div className={`${BREITE} flex flex-col gap-10 pb-10 pt-14`}>
          <div className="grid gap-8 text-sm sm:grid-cols-2 lg:grid-cols-4">
            <div className="flex flex-col gap-2.5">
              <span className="font-display text-[22px] font-bold tracking-[-0.01em]">luibui</span>
              <span className="leading-[1.55] text-muted">
                {t.claim}
              </span>
            </div>
            <div className="flex flex-col gap-2.5">
              <span className="font-semibold">{t.pruefen}</span>
              <Link href="/so-pruefen-wir" className="text-ink-2 hover:text-petrol">
                {t.soPruefenWir}
              </Link>
              <Link href="/doku" className="text-ink-2 hover:text-petrol">
                {t.doku}
              </Link>
              <Link href="/pakete" className="text-ink-2 hover:text-petrol">
                {t.register}
              </Link>
              <a href={anmelden} className="text-ink-2 hover:text-petrol">
                {t.anmelden}
              </a>
              <a href={registrieren} data-cta="footer" className="text-ink-2 hover:text-petrol">
                {t.registrieren}
              </a>
            </div>
            <div className="flex flex-col gap-2.5">
              <span className="font-semibold">{t.rechtliches}</span>
              <Link href="/impressum" className="text-ink-2 hover:text-petrol">
                {t.impressum}
              </Link>
              <Link href="/datenschutz" className="text-ink-2 hover:text-petrol">
                {t.datenschutz}
              </Link>
              <Link href="/nutzungsbedingungen" className="text-ink-2 hover:text-petrol">
                {t.nutzungsbedingungen}
              </Link>
              <Link href="/widerruf" className="text-ink-2 hover:text-petrol">
                {t.widerruf}
              </Link>
              <Link href="/kontakt" className="text-ink-2 hover:text-petrol">
                {t.kontakt}
              </Link>
            </div>
          </div>
          <p className="text-[13px] text-muted">{t.gehostet}</p>
        </div>
      </footer>
    </>
  );
}
