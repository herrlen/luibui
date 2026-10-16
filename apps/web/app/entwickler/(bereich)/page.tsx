import Link from "next/link";
import { redirect } from "next/navigation";

import { Brotkrumen } from "@/components/app/Brotkrumen";
import { LABELS } from "@/lib/format";
import { aktuelleSprache } from "@/lib/i18n/server";
import { type Sprache, zweisprachig } from "@/lib/i18n/sprache";
import { apiGet } from "@/lib/server-api";
import { AufladenKnopf, BestaetigungSenden } from "@/components/app/KontoKnoepfe";
import type { Einzel, Guthaben, Ich, OffenerBefund, Projekt } from "@/lib/types";

import { EinzelListe } from "./EinzelListe";
import { Einzelpruefung } from "./Einzelpruefung";
import { ProjektListe } from "./ProjektListe";

const TEXT = zweisprachig({
  de: {
    titel: "Übersicht",
    bestaetigen: "Bitte bestätige deine E-Mail-Adresse.",
    bestaetigenText: (email: string) =>
      `Erst danach kannst du Dateien prüfen; der Schnellscan auf luibui.com geht auch ohne. Keine Mail bekommen? Lass dir den Link an ${email} schicken.`,
    guthaben: "Guthaben:",
    pruefungen: (n: number) => `${n} Prüfungen`,
    projekte: "Projekte",
    neu: "+ Neues Projekt",
    offen: "Offene kritische und hohe Befunde",
    offenText: "Aus der jeweils letzten fertigen Prüfung deiner Projekte.",
    weitere: (n: number, mehr: boolean) => `Und ${n} weitere${mehr ? " oder mehr" : ""}, siehe die Projekte unten.`,
    letzte: "Letzte Einzelprüfungen",
    alle: (n: number) => `Alle ${n} ansehen`,
  },
  en: {
    titel: "Overview",
    bestaetigen: "Please confirm your email address.",
    bestaetigenText: (email: string) =>
      `Only then can you check files; the quick scan on luibui.com works without it. No email received? Have the link sent to ${email}.`,
    guthaben: "Credit:",
    pruefungen: (n: number) => `${n} ${n === 1 ? "check" : "checks"}`,
    projekte: "Projects",
    neu: "+ New project",
    offen: "Open critical and high findings",
    offenText: "From the latest finished check of each of your projects.",
    weitere: (n: number, mehr: boolean) => `And ${n} more${mehr ? " or more" : ""}, see the projects below.`,
    letzte: "Latest single checks",
    alle: (n: number) => `View all ${n}`,
  },
});

export async function generateMetadata() {
  return { title: `${TEXT[await aktuelleSprache()].titel} – luibui` };
}
export const dynamic = "force-dynamic";

const SICHTBAR = 10;
const LETZTE_EINZEL = 5;

/** Colour plus shape and word, never colour alone (ENTWICKLERREGELN A5/F6). */
function SchwereMarke({ schwere, sprache }: { schwere: "K" | "H"; sprache: Sprache }) {
  const stil = schwere === "K" ? "bg-rot-bg text-rot" : "bg-gelb-bg text-gelb";
  return (
    <span className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-2.5 py-0.5 text-sm font-semibold ${stil}`}>
      <span aria-hidden="true">{schwere === "K" ? "■" : "▲"}</span>
      {LABELS[sprache].schwere[schwere]}
    </span>
  );
}

export default async function Uebersicht() {
  const ich = await apiGet<Ich>("/api/v1/auth/ich");
  if (!ich.ok) redirect("/anmelden");
  const projekte = await apiGet<Projekt[]>("/api/v1/projects");
  const liste = projekte.ok ? projekte.data : [];
  const einzel = await apiGet<Einzel[]>("/api/v1/scans");
  const einzelListe = einzel.ok ? einzel.data : [];
  const guthaben = await apiGet<Guthaben>("/api/v1/guthaben");
  const offen = await apiGet<OffenerBefund[]>("/api/v1/projects/offene-befunde");
  const offenListe = offen.ok ? offen.data : [];
  const sprache = await aktuelleSprache();
  const t = TEXT[sprache];
  return (
    <div className="flex flex-col gap-6">
      <Brotkrumen pfad={[{ text: t.titel }]} sprache={sprache} />
      <h1 className="font-display text-3xl font-bold">{t.titel}</h1>
      {!ich.data.email_bestaetigt ? (
        <div role="status" className="flex flex-col gap-2 rounded-[14px] border border-gelb bg-gelb-bg p-5 text-gelb">
          <p className="font-semibold">{t.bestaetigen}</p>
          <p className="text-sm">
            {t.bestaetigenText(ich.data.email)}
          </p>
          <BestaetigungSenden />
        </div>
      ) : null}
      {guthaben.ok && guthaben.data.aktiv && ich.data.email_bestaetigt ? (
        <div className="flex flex-wrap items-center gap-4 rounded-[14px] border border-linie bg-surface p-4">
          <p className="text-[15px]">
            {t.guthaben} <strong>{t.pruefungen(guthaben.data.stand)}</strong>
          </p>
          <span className="ml-auto">
            <AufladenKnopf />
          </span>
        </div>
      ) : null}
      <div className="grid items-start gap-6 xl:grid-cols-2">
        <section aria-labelledby="projekte" className="flex flex-col gap-3">
          <div className="flex flex-wrap items-baseline gap-3">
            <h2 id="projekte" className="font-display text-xl font-bold">
              {t.projekte}
            </h2>
            <Link href="/projekte#neu" className="ml-auto text-sm font-semibold text-petrol hover:underline">
              {t.neu}
            </Link>
          </div>
          <ProjektListe projekte={liste} sprache={sprache} />
        </section>
        <Einzelpruefung />
      </div>
      {offenListe.length ? (
        <section aria-labelledby="offen" className="flex flex-col gap-3">
          <h2 id="offen" className="font-display text-xl font-bold">
            {t.offen}
          </h2>
          <p className="text-sm text-muted">{t.offenText}</p>
          <ul className="flex flex-col gap-2">
            {offenListe.slice(0, SICHTBAR).map((b, i) => (
              <li key={`${b.scan_id}-${i}`}>
                <Link
                  href={`/pruefungen/${b.scan_id}`}
                  className="flex flex-wrap items-center gap-3 rounded-[14px] border border-linie bg-surface p-4 hover:border-petrol"
                >
                  <SchwereMarke schwere={b.schwere} sprache={sprache} />
                  <span lang={sprache === "de" ? undefined : "de"} className="min-w-0 font-semibold">
                    {b.titel}
                  </span>
                  <span className="ml-auto min-w-0 break-all text-sm text-muted">
                    {b.projekt}
                    {b.datei ? ` · ${b.datei}${b.zeile ? `:${b.zeile}` : ""}` : ""}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
          {offenListe.length > SICHTBAR ? (
            <p className="text-sm text-muted">
              {t.weitere(offenListe.length - SICHTBAR, offenListe.length >= 50)}
            </p>
          ) : null}
        </section>
      ) : null}
      {einzelListe.length ? (
        <section aria-labelledby="einzelliste" className="flex flex-col gap-3">
          <div className="flex flex-wrap items-baseline gap-3">
            <h2 id="einzelliste" className="font-display text-xl font-bold">
              {t.letzte}
            </h2>
            {einzelListe.length > LETZTE_EINZEL ? (
              <Link href="/pruefungen" className="ml-auto text-sm font-semibold text-petrol hover:underline">
                {t.alle(einzelListe.length)}
              </Link>
            ) : null}
          </div>
          <EinzelListe pruefungen={einzelListe.slice(0, LETZTE_EINZEL)} sprache={sprache} />
        </section>
      ) : null}
    </div>
  );
}
