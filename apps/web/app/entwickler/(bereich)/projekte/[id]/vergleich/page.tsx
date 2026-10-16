import Link from "next/link";
import { notFound, redirect } from "next/navigation";

import { Ampel } from "@/components/Ampel";
import { Brotkrumen } from "@/components/app/Brotkrumen";
import { datumZeit, LABELS } from "@/lib/format";
import { aktuelleSprache } from "@/lib/i18n/server";
import { type Sprache, zweisprachig } from "@/lib/i18n/sprache";
import { SCHWERE_STIL } from "@/lib/schwere";
import { apiGet } from "@/lib/server-api";
import type { Projekt, Vergleich, VergleichEintrag, VergleichSeite } from "@/lib/types";

const TEXT = zweisprachig({
  de: {
    titel: "Prüfungen vergleichen",
    uebersicht: "Übersicht",
    projekte: "Projekte",
    vergleich: "Vergleich",
    gegenueber: "Gegenüberstellung",
    aenderung: "Änderung der Note",
    unveraendert: "Note unverändert",
    note: "Note",
    vorher: "Vorher",
    nachher: "Nachher",
    umfang: (a: string, b: string) =>
      `Die Prüfungen haben unterschiedlichen Umfang (${a} und ${b}). Was fehlt, kann auch außerhalb der Auswahl liegen.`,
    neu: "Neu",
    keineNeuen: "Keine neuen Befunde.",
    behoben: "Behoben",
    nichtsBehoben: "Nichts behoben.",
    gleich: "Unverändert",
    keine: "Keine.",
    ganzesPaket: "ganzes Paket",
  },
  en: {
    titel: "Compare checks",
    uebersicht: "Overview",
    projekte: "Projects",
    vergleich: "Comparison",
    gegenueber: "Side by side",
    aenderung: "Change in score",
    unveraendert: "Score unchanged",
    note: "Score",
    vorher: "Before",
    nachher: "After",
    umfang: (a: string, b: string) =>
      `The checks have a different scope (${a} and ${b}). Missing findings may also lie outside the selection.`,
    neu: "New",
    keineNeuen: "No new findings.",
    behoben: "Fixed",
    nichtsBehoben: "Nothing fixed.",
    gleich: "Unchanged",
    keine: "None.",
    ganzesPaket: "whole package",
  },
});

export async function generateMetadata() {
  return { title: `${TEXT[await aktuelleSprache()].titel} – luibui` };
}
export const dynamic = "force-dynamic";

const UUID = /^[0-9a-f-]{36}$/i;

// Two checks of a project side by side (S3-5): new, fixed and unchanged findings, matched by
// fingerprint. Titles and paths come from packages: plain text, React escapes them.
export default async function VergleichSeiteRoute({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ von?: string; bis?: string }>;
}) {
  const { id } = await params;
  const { von, bis } = await searchParams;
  const projekt = await apiGet<Projekt>(`/api/v1/projects/${encodeURIComponent(id)}`);
  if (!projekt.ok) {
    if (projekt.status === 401) redirect("/anmelden");
    notFound();
  }
  const sprache = await aktuelleSprache();
  const t = TEXT[sprache];
  const l = LABELS[sprache];
  const auswahl = von && bis && UUID.test(von) && UUID.test(bis) ? `?von=${von}&bis=${bis}` : "";
  const r = await apiGet<Vergleich>(`/api/v1/projects/${encodeURIComponent(id)}/vergleich${auswahl}`);
  const pfad = [
    { text: t.uebersicht, href: "/" },
    { text: t.projekte, href: "/projekte" },
    { text: projekt.data.name, href: `/projekte/${projekt.data.id}` },
    { text: t.vergleich },
  ];
  if (!r.ok) {
    if (r.status === 409) {
      return (
        <div className="flex flex-col gap-4">
          <Brotkrumen pfad={pfad} sprache={sprache} />
          <h1 className="font-display text-3xl font-bold">{t.titel}</h1>
          <p className="rounded-[14px] border border-linie bg-surface p-5 text-sm">{r.fehler.text}</p>
        </div>
      );
    }
    notFound();
  }
  const v = r.data;
  const diff = v.von.note !== null && v.bis.note !== null ? v.bis.note - v.von.note : null;
  return (
    <div className="flex flex-col gap-6">
      <Brotkrumen pfad={pfad} sprache={sprache} />
      <h1 className="font-display text-3xl font-bold">{t.titel}</h1>
      <section aria-label={t.gegenueber} className="grid gap-3 sm:grid-cols-[1fr_auto_1fr] sm:items-center">
        <Seite titel={t.vorher} s={v.von} sprache={sprache} />
        <p className="text-center text-sm text-muted" aria-label={t.aenderung}>
          {diff === null ? "→" : diff === 0 ? t.unveraendert : `${t.note} ${diff > 0 ? "+" : "−"}${Math.abs(diff)}`}
        </p>
        <Seite titel={t.nachher} s={v.bis} sprache={sprache} />
      </section>
      {!v.gleicher_umfang ? (
        <p className="rounded-lg border border-gelb bg-gelb-bg p-3 text-sm text-gelb">
          {t.umfang(l.umfang[v.von.pruefumfang] ?? v.von.pruefumfang, l.umfang[v.bis.pruefumfang] ?? v.bis.pruefumfang)}
        </p>
      ) : null}
      <Liste titel={t.neu} leer={t.keineNeuen} eintraege={v.neu} sprache={sprache} />
      <Liste titel={t.behoben} leer={t.nichtsBehoben} eintraege={v.behoben} sprache={sprache} />
      <details>
        <summary className="cursor-pointer font-display text-xl font-bold">
          {t.gleich} ({v.unveraendert.length})
        </summary>
        <div className="mt-3">
          <Eintraege eintraege={v.unveraendert} leer={t.keine} sprache={sprache} />
        </div>
      </details>
    </div>
  );
}

function Seite({ titel, s, sprache }: { titel: string; s: VergleichSeite; sprache: Sprache }) {
  return (
    <Link
      href={`/pruefungen/${s.scan_id}`}
      className="flex flex-col gap-2 rounded-[14px] border border-linie bg-surface p-5 hover:border-petrol"
    >
      <span className="text-xs text-muted">
        {titel} · {datumZeit(s.created_at, sprache)}
      </span>
      <span className="flex items-center gap-3">
        {s.ampel_gesamt ? <Ampel wert={s.ampel_gesamt} sprache={sprache} /> : null}
        <span className="font-display text-2xl font-bold">{s.note ?? "–"}</span>
        <span className="text-sm text-muted">/100</span>
      </span>
    </Link>
  );
}

function Liste({
  titel,
  leer,
  eintraege,
  sprache,
}: {
  titel: string;
  leer: string;
  eintraege: VergleichEintrag[];
  sprache: Sprache;
}) {
  return (
    <section className="flex flex-col gap-3">
      <h2 className="font-display text-xl font-bold">
        {titel} ({eintraege.length})
      </h2>
      <Eintraege eintraege={eintraege} leer={leer} sprache={sprache} />
    </section>
  );
}

function Eintraege({
  eintraege,
  leer,
  sprache,
}: {
  eintraege: VergleichEintrag[];
  leer: string;
  sprache: Sprache;
}) {
  if (!eintraege.length) return <p className="text-sm text-muted">{leer}</p>;
  return (
    <ul className="flex flex-col gap-2">
      {eintraege.map((e) => (
        <li
          key={e.fingerprint}
          className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-[14px] border border-linie bg-surface px-5 py-3"
        >
          <span className={`rounded-md px-2 py-0.5 text-xs font-semibold ${SCHWERE_STIL[e.schwere] ?? ""}`}>
            {LABELS[sprache].schwere[e.schwere] ?? e.schwere}
          </span>
          <span lang={sprache === "de" ? undefined : "de"} className="min-w-0 flex-1 font-medium">
            {e.titel}
          </span>
          <span className="break-all font-mono text-xs text-muted">
            {e.datei ? `${e.datei}${e.zeile ? `:${e.zeile}` : ""}` : TEXT[sprache].ganzesPaket}
          </span>
        </li>
      ))}
    </ul>
  );
}
