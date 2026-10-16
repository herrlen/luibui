import { redirect } from "next/navigation";

import { apiGet } from "@/lib/server-api";
import Link from "next/link";

import { Brotkrumen } from "@/components/app/Brotkrumen";
import { AufladenKnopf } from "@/components/app/KontoKnoepfe";
import { datumZeit, zahl } from "@/lib/format";
import { aktuelleSprache, seitenTitel } from "@/lib/i18n/server";
import { type Sprache, zweisprachig } from "@/lib/i18n/sprache";
import type { Guthaben, Ich } from "@/lib/types";

import { Abmelden } from "./Abmelden";
import { DatenExport, KontoLoeschen } from "./DatenUndLoeschen";
import { Benachrichtigungen, type BenachrichtigungenInfo } from "./Benachrichtigungen";
import { type NamespaceInfo, Namespaces } from "./Namespaces";
import { EmailAendern, PasswortAendern, PasswortZuruecksetzen, ZweiFaktor } from "./Sicherheit";
import { type TokenInfo, Tokens } from "./Tokens";

export const generateMetadata = () => seitenTitel("Konto", "Account");

const TEXT = zweisprachig({
  de: {
    uebersicht: "Übersicht",
    konto: "Konto",
    email: "E-Mail:",
    zweiFaktor: "Zwei-Faktor-Anmeldung:",
    aktiv: "aktiv",
    nichtAktiv: "nicht aktiv",
    passwort: "Passwort ändern",
    zuruecksetzen: "Passwort zurücksetzen",
    zweiFaktorTitel: "Zwei-Faktor-Anmeldung",
    emailTitel: "E-Mail-Adresse ändern",
    emailText:
      "Die bisherige Adresse gilt, bis du den Link in der Mail an die neue Adresse anklickst. Danach bekommt die bisherige Adresse eine Nachricht.",
    guthaben: (n: number) => `Guthaben: ${n} Prüfungen`,
    pruefungen: (n: number) => `${n} Prüfungen`,
    beleg: "Beleg",
    keineKaeufe: "Noch keine Käufe.",
    daten: "Deine Daten",
    datenText:
      "Ein ZIP mit allem, was luibui zu deinem Konto speichert: Kontodaten, Tokens (ohne Schlüssel), Guthaben, Käufe, Protokoll, Projekte mit allen Berichten und die gespeicherten Dateien.",
    loeschen: "Konto löschen",
    loeschenText:
      "Löscht dein Konto mit allen Projekten, Dateien, Berichten und Tokens sofort und endgültig. Kaufbelege bewahren wir zehn Jahre auf, wie das Steuerrecht es verlangt (§ 147 AO), dann ohne Verbindung zu einem Konto.",
    speicher: "Speicher:",
    belegt: (a: string, b: string) => `${a} von ${b} belegt`,
    belegterSpeicher: "Belegter Speicher",
    prozent: (n: number) => `${n} Prozent`,
    gezaehlt: "Gezählt werden die gespeicherten Projekt-Dateien aller Versionen.",
  },
  en: {
    uebersicht: "Overview",
    konto: "Account",
    email: "Email:",
    zweiFaktor: "Two-factor login:",
    aktiv: "active",
    nichtAktiv: "not active",
    passwort: "Change password",
    zuruecksetzen: "Reset password",
    zweiFaktorTitel: "Two-factor login",
    emailTitel: "Change email address",
    emailText:
      "The current address stays valid until you click the link in the email sent to the new address. The current address is then notified.",
    guthaben: (n: number) => `Credit: ${n} ${n === 1 ? "check" : "checks"}`,
    pruefungen: (n: number) => `${n} ${n === 1 ? "check" : "checks"}`,
    beleg: "Receipt",
    keineKaeufe: "No purchases yet.",
    daten: "Your data",
    datenText:
      "A ZIP with everything luibui stores for your account: account data, tokens (without keys), credit, purchases, log, projects with all reports and the stored files.",
    loeschen: "Delete account",
    loeschenText:
      "Deletes your account with all projects, files, reports and tokens immediately and permanently. We keep purchase receipts for ten years, as German tax law requires (§ 147 AO), then without any link to an account.",
    speicher: "Storage:",
    belegt: (a: string, b: string) => `${a} of ${b} used`,
    belegterSpeicher: "Storage used",
    prozent: (n: number) => `${n} percent`,
    gezaehlt: "Counted are the stored project files of all versions.",
  },
});
export const dynamic = "force-dynamic";

export default async function Konto() {
  const ich = await apiGet<Ich>("/api/v1/auth/ich");
  if (!ich.ok) redirect("/anmelden");
  const tokens = await apiGet<TokenInfo[]>("/api/v1/tokens");
  const guthaben = await apiGet<Guthaben>("/api/v1/guthaben");
  const speicher = await apiGet<{ belegt: number; grenze: number }>("/api/v1/konto/speicher");
  const namespaces = await apiGet<NamespaceInfo[]>("/api/v1/namespaces");
  const benachrichtigungen = await apiGet<BenachrichtigungenInfo>("/api/v1/konto/benachrichtigungen");
  const sprache = await aktuelleSprache();
  const t = TEXT[sprache];
  return (
    <div className="flex flex-col gap-6">
      <Brotkrumen pfad={[{ text: t.uebersicht, href: "/" }, { text: t.konto }]} sprache={sprache} />
      <h1 className="font-display text-3xl font-bold">{t.konto}</h1>
      <section id="profil" className="scroll-mt-6 rounded-[14px] border border-linie bg-surface p-6 text-sm">
        <p>
          <span className="font-semibold">{t.email}</span> {ich.data.email}
        </p>
        <p className="mt-1">
          <span className="font-semibold">{t.zweiFaktor}</span> {ich.data.totp_aktiv ? t.aktiv : t.nichtAktiv}
        </p>
        {speicher.ok ? <SpeicherAnzeige belegt={speicher.data.belegt} grenze={speicher.data.grenze} sprache={sprache} /> : null}
      </section>
      <div className="grid gap-6 lg:grid-cols-2">
        <section aria-labelledby="passwort" className="flex flex-col gap-3 rounded-[14px] border border-linie bg-surface p-6">
          <h2 id="passwort" className="scroll-mt-6 font-display text-xl font-bold">
            {t.passwort}
          </h2>
          <PasswortAendern totp={ich.data.totp_aktiv} />
          <h3 className="mt-3 border-t border-linie pt-4 font-display text-base font-bold">{t.zuruecksetzen}</h3>
          <PasswortZuruecksetzen email={ich.data.email} />
        </section>
        <section
          id="zwei-faktor"
          aria-labelledby="zwei-faktor-titel"
          className="flex scroll-mt-6 flex-col gap-3 rounded-[14px] border border-linie bg-surface p-6"
        >
          <h2 id="zwei-faktor-titel" className="font-display text-xl font-bold">
            {t.zweiFaktorTitel}
          </h2>
          <ZweiFaktor aktiv={ich.data.totp_aktiv} />
        </section>
        <section
          id="email"
          aria-labelledby="email-titel"
          className="flex scroll-mt-6 flex-col gap-3 rounded-[14px] border border-linie bg-surface p-6"
        >
          <h2 id="email-titel" className="font-display text-xl font-bold">
            {t.emailTitel}
          </h2>
          <p className="text-sm text-muted">
            {t.emailText}
          </p>
          <EmailAendern totp={ich.data.totp_aktiv} />
        </section>
      </div>
      {guthaben.ok && guthaben.data.aktiv ? (
        <section aria-labelledby="guthaben" className="flex flex-col gap-3 rounded-[14px] border border-linie bg-surface p-6">
          <div className="flex flex-wrap items-center gap-4">
            <h2 id="guthaben" className="font-display text-xl font-bold">
              {t.guthaben(guthaben.data.stand)}
            </h2>
            <span className="ml-auto">
              <AufladenKnopf />
            </span>
          </div>
          {guthaben.data.kaeufe.length ? (
            <ul className="flex flex-col divide-y divide-linie text-sm">
              {guthaben.data.kaeufe.map((k) => (
                <li key={k.id} className="flex flex-wrap items-center gap-4 py-2">
                  <span>{k.bezahlt_am ? datumZeit(k.bezahlt_am, sprache) : ""}</span>
                  <span>{t.pruefungen(k.pruefungen)}</span>
                  <span>
                    {sprache === "en"
                      ? `€${Math.floor(k.betrag_cent / 100)}.${String(k.betrag_cent % 100).padStart(2, "0")}`
                      : `${Math.floor(k.betrag_cent / 100)},${String(k.betrag_cent % 100).padStart(2, "0")} €`}
                  </span>
                  <Link href={`/konto/beleg/${k.id}`} className="ml-auto text-petrol underline">
                    {t.beleg}
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-muted">{t.keineKaeufe}</p>
          )}
        </section>
      ) : null}
      {benachrichtigungen.ok ? <Benachrichtigungen info={benachrichtigungen.data} /> : null}
      <Namespaces namespaces={namespaces.ok ? namespaces.data : []} />
      <Tokens tokens={tokens.ok ? tokens.data : []} />
      <section aria-labelledby="export" className="flex flex-col gap-3 rounded-[14px] border border-linie bg-surface p-6">
        <h2 id="export" className="font-display text-xl font-bold">
          {t.daten}
        </h2>
        <p className="text-sm text-muted">
          {t.datenText}
        </p>
        <DatenExport totp={ich.data.totp_aktiv} />
      </section>
      <section aria-labelledby="loeschen" className="flex flex-col gap-3 rounded-[14px] border border-rot bg-surface p-6">
        <h2 id="loeschen" className="font-display text-xl font-bold">
          {t.loeschen}
        </h2>
        <p className="text-sm text-muted">
          {t.loeschenText}
        </p>
        <KontoLoeschen totp={ich.data.totp_aktiv} />
      </section>
      <div>
        <Abmelden />
      </div>
    </div>
  );
}

function SpeicherAnzeige({ belegt, grenze, sprache }: { belegt: number; grenze: number; sprache: Sprache }) {
  const t = TEXT[sprache];
  const anteil = grenze > 0 ? Math.min(1, belegt / grenze) : 0;
  return (
    <div className="mt-4 flex max-w-md flex-col gap-1.5">
      <p>
        <span className="font-semibold">{t.speicher}</span> {t.belegt(megabyte(belegt, sprache), megabyte(grenze, sprache))}
      </p>
      <div
        role="meter"
        aria-label={t.belegterSpeicher}
        aria-valuemin={0}
        aria-valuemax={grenze}
        aria-valuenow={belegt}
        aria-valuetext={t.prozent(Math.round(anteil * 100))}
        className="h-2 overflow-hidden rounded-full bg-flaeche-2"
      >
        <div className={`h-full ${anteil >= 0.9 ? "bg-rot" : "bg-petrol"}`} style={{ width: `${anteil * 100}%` }} />
      </div>
      <p className="text-muted">{t.gezaehlt}</p>
    </div>
  );
}

function megabyte(bytes: number, sprache: Sprache): string {
  const mb = bytes / (1024 * 1024);
  return `${mb < 10 && mb > 0 ? zahl(mb, sprache) : Math.round(mb)} MB`;
}
