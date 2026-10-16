"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

import { LogoMarke } from "@/components/Logo";
import { Sprachwahl } from "@/components/Sprachwahl";
import { senden } from "@/lib/client-api";
import { useSprache } from "@/lib/i18n/Kontext";
import { zweisprachig } from "@/lib/i18n/sprache";

// The developer area is laid out like an explorer: the main areas on the left, the items of the
// current area next to them, the work on the right (Len, 29.09.2026).

export type ProjektEintrag = { id: string; name: string; ampel: string | null; offenK: number; offenH: number };

const TEXT = zweisprachig({
  de: {
    bereiche: "Bereiche",
    uebersicht: "Übersicht",
    projekte: "Projekte",
    einzel: "Einzelprüfungen",
    register: "Register",
    konto: "Konto",
    moderation: "Moderation",
    abmelden: "Abmelden",
    rechtliches: "Rechtliches",
    recht: [
      ["/impressum", "Impressum"],
      ["/datenschutz", "Datenschutz"],
      ["/nutzungsbedingungen", "Nutzungsbedingungen"],
      ["/kontakt", "Kontakt"],
    ] as [string, string][],
    kontoAnker: [
      ["#profil", "Profil"],
      ["#passwort", "Passwort"],
      ["#zwei-faktor", "Zwei-Faktor-Anmeldung"],
      ["#email", "E-Mail-Adresse"],
      ["#guthaben", "Guthaben"],
      ["#benachrichtigungen", "Benachrichtigungen"],
      ["#namespaces", "Namespaces"],
      ["#tokens", "API-Tokens"],
      ["#export", "Deine Daten"],
      ["#loeschen", "Konto löschen"],
    ] as [string, string][],
    offen: " offene kritische oder hohe Befunde",
    keine: "Noch keine Projekte.",
    neu: "+ Neues Projekt",
    ohne: "Ohne Projekt",
  },
  en: {
    bereiche: "Areas",
    uebersicht: "Overview",
    projekte: "Projects",
    einzel: "Single checks",
    register: "Registry",
    konto: "Account",
    moderation: "Moderation",
    abmelden: "Log out",
    rechtliches: "Legal",
    recht: [
      ["/impressum", "Legal notice"],
      ["/datenschutz", "Privacy"],
      ["/nutzungsbedingungen", "Terms of use"],
      ["/kontakt", "Contact"],
    ],
    kontoAnker: [
      ["#profil", "Profile"],
      ["#passwort", "Password"],
      ["#zwei-faktor", "Two-factor login"],
      ["#email", "Email address"],
      ["#guthaben", "Credit"],
      ["#benachrichtigungen", "Notifications"],
      ["#namespaces", "Namespaces"],
      ["#tokens", "API tokens"],
      ["#export", "Your data"],
      ["#loeschen", "Delete account"],
    ],
    offen: " open critical or high findings",
    keine: "No projects yet.",
    neu: "+ New project",
    ohne: "Without a project",
  },
});

type Texte = (typeof TEXT)["de"];

const BEREICHE = [
  { href: "/", text: (t: Texte) => t.uebersicht, aktiv: (p: string) => p === "/" },
  { href: "/projekte", text: (t: Texte) => t.projekte, aktiv: (p: string) => p.startsWith("/projekte") },
  { href: "/pruefungen", text: (t: Texte) => t.einzel, aktiv: (p: string) => p === "/pruefungen" },
  { href: "/register", text: (t: Texte) => t.register, aktiv: (p: string) => p.startsWith("/register") },
  {
    href: "/konto",
    text: (t: Texte) => t.konto,
    aktiv: (p: string) => p.startsWith("/konto") || p.startsWith("/guthaben"),
  },
];

async function abmelden() {
  await senden("/auth/abmelden", "POST");
  window.location.assign("/anmelden");
}

const MODERATION = {
  href: "/moderation",
  text: (t: Texte) => t.moderation,
  aktiv: (p: string) => p.startsWith("/moderation"),
};

export function Hauptleiste({ email, moderation = false }: { email: string; moderation?: boolean }) {
  const pfad = usePathname();
  const t = TEXT[useSprache()];
  const bereiche = moderation ? [...BEREICHE, MODERATION] : BEREICHE;
  return (
    <aside className="flex flex-col bg-ink text-white print:hidden lg:sticky lg:top-0 lg:h-screen">
      <div className="flex items-center justify-between gap-2 pb-2 pl-5 pr-3 pt-4 lg:pb-5 lg:pt-5">
        <Link href="/" className="flex items-center gap-2.5 focus-visible:outline-white">
          <LogoMarke />
          <span className="font-display text-2xl font-bold tracking-[-0.01em]">luibui</span>
        </Link>
        <Sprachwahl dunkel />
      </div>
      <nav aria-label={t.bereiche} className="overflow-x-auto px-3 pb-3 lg:pb-0">
        <ul className="flex gap-1 lg:flex-col">
          {bereiche.map((b) => {
            const aktiv = b.aktiv(pfad);
            return (
              <li key={b.href}>
                <Link
                  href={b.href}
                  aria-current={aktiv ? "page" : undefined}
                  className={`block whitespace-nowrap rounded-lg px-3 py-2.5 text-[15px] focus-visible:outline-white ${
                    aktiv ? "bg-white/12 font-semibold text-white" : "text-white/75 hover:bg-white/6 hover:text-white"
                  }`}
                >
                  {b.text(t)}
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
      <div className="mt-auto hidden flex-col gap-3 border-t border-white/10 px-5 py-5 text-sm lg:flex">
        <p className="break-all text-white/75">{email}</p>
        <button
          type="button"
          onClick={() => void abmelden()}
          className="self-start text-white/90 hover:text-white focus-visible:outline-white"
        >
          {t.abmelden}
        </button>
        <nav aria-label={t.rechtliches} className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-white/55">
          {t.recht.map(([href, text]) => (
            <Link key={href} href={href} className="hover:text-white focus-visible:outline-white">
              {text}
            </Link>
          ))}
        </nav>
      </div>
    </aside>
  );
}

const PUNKT: Record<string, string> = { gruen: "bg-gruen", gelb: "bg-[#c48a00]", rot: "bg-rot", gesperrt: "bg-gesperrt" };

function Ueberschrift({ children }: { children: string }) {
  return <p className="px-3 pb-2 pt-5 font-mono text-[11px] uppercase tracking-[0.12em] text-muted">{children}</p>;
}

function Eintrag({ href, aktiv, children }: { href: string; aktiv: boolean; children: React.ReactNode }) {
  return (
    <Link
      href={href}
      aria-current={aktiv ? "page" : undefined}
      className={`flex items-center gap-2 rounded-lg px-3 py-2 text-[15px] ${
        aktiv ? "bg-tag font-semibold text-ink" : "text-ink-2 hover:bg-tag/60"
      }`}
    >
      {children}
    </Link>
  );
}

export function Explorer({ projekte }: { projekte: ProjektEintrag[] }) {
  const pfad = usePathname();
  const t = TEXT[useSprache()];
  if (pfad.startsWith("/konto") || pfad.startsWith("/guthaben")) {
    return (
      <nav aria-label={t.konto} className="hidden border-r border-linie bg-flaeche-2 px-3 print:hidden lg:block">
        <Ueberschrift>{t.konto}</Ueberschrift>
        <ul className="flex flex-col gap-0.5">
          {t.kontoAnker.map(([href, text]) => (
            <li key={href}>
              <Eintrag href={`/konto${href}`} aktiv={false}>
                {text}
              </Eintrag>
            </li>
          ))}
        </ul>
      </nav>
    );
  }
  return (
    <nav
      aria-label={t.projekte}
      className="hidden border-r border-linie bg-flaeche-2 px-3 print:hidden lg:sticky lg:top-0 lg:block lg:h-screen lg:overflow-y-auto"
    >
      <Ueberschrift>{t.projekte}</Ueberschrift>
      <ul className="flex flex-col gap-0.5">
        {projekte.map((p) => (
          <li key={p.id}>
            <Eintrag href={`/projekte/${p.id}`} aktiv={pfad === `/projekte/${p.id}`}>
              <span
                aria-hidden="true"
                className={`h-2 w-2 shrink-0 rounded-full ${p.ampel ? (PUNKT[p.ampel] ?? "bg-linie-stark") : "bg-linie-stark"}`}
              />
              <span className="min-w-0 flex-1 truncate">{p.name}</span>
              {p.offenK || p.offenH ? (
                <span className={`text-xs font-semibold ${p.offenK ? "text-rot" : "text-gelb"}`}>
                  {p.offenK + p.offenH}
                  <span className="sr-only">{t.offen}</span>
                </span>
              ) : null}
            </Eintrag>
          </li>
        ))}
      </ul>
      {projekte.length === 0 ? <p className="px-3 text-sm text-muted">{t.keine}</p> : null}
      <Link href="/projekte#neu" className="mt-2 block px-3 py-2 text-sm font-semibold text-petrol hover:underline">
        {t.neu}
      </Link>
      <Ueberschrift>{t.ohne}</Ueberschrift>
      <Eintrag href="/pruefungen" aktiv={pfad === "/pruefungen"}>
        {t.einzel}
      </Eintrag>
    </nav>
  );
}
