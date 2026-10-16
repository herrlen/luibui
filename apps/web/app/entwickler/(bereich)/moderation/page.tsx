import Link from "next/link";
import { notFound, redirect } from "next/navigation";

import { Brotkrumen } from "@/components/app/Brotkrumen";
import { SCHWERE_STIL } from "@/lib/schwere";
import { datumZeit, LABELS } from "@/lib/format";
import { aktuelleSprache, seitenTitel } from "@/lib/i18n/server";
import { type Sprache, zweisprachig } from "@/lib/i18n/sprache";
import { apiGet } from "@/lib/server-api";
import type { Einspruch } from "@/lib/types";

export const generateMetadata = () => seitenTitel("Moderation", "Moderation");

const TEXT = zweisprachig({
  de: {
    uebersicht: "Übersicht",
    moderation: "Moderation",
    titel: "Einsprüche",
    text: "Befunde, die Autoren als Fehlalarm bestreiten. Beleg und Erklärung stehen erst in der Einzelansicht; jedes Öffnen und jede Entscheidung wird im Audit-Log festgehalten.",
    offen: "Offen",
    keineOffenen: "Keine offenen Einsprüche.",
    entschieden: "Entschieden",
    nichts: "Noch nichts entschieden.",
    eingereicht: (wann: string) => `eingereicht ${wann}`,
  },
  en: {
    uebersicht: "Overview",
    moderation: "Moderation",
    titel: "Disputes",
    text: "Findings that authors dispute as false alarms. Evidence and explanation appear only in the detail view; every opening and every decision is recorded in the audit log.",
    offen: "Open",
    keineOffenen: "No open disputes.",
    entschieden: "Decided",
    nichts: "Nothing decided yet.",
    eingereicht: (wann: string) => `submitted ${wann}`,
  },
});

export const dynamic = "force-dynamic";

function Liste({ einsprueche, leer, sprache }: { einsprueche: Einspruch[]; leer: string; sprache: Sprache }) {
  const l = LABELS[sprache];
  if (!einsprueche.length) return <p className="text-sm text-muted">{leer}</p>;
  return (
    <ul className="flex flex-col gap-2">
      {einsprueche.map((e) => (
        <li key={e.id}>
          <Link
            href={`/moderation/${e.id}`}
            className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-[14px] border border-linie bg-surface p-4 hover:border-petrol"
          >
            {e.schwere ? (
              <span className={`rounded-md px-2 py-0.5 text-xs font-semibold ${SCHWERE_STIL[e.schwere]}`}>
                {l.schwere[e.schwere]}
              </span>
            ) : null}
            <span lang={sprache === "de" ? undefined : "de"} className="min-w-0 flex-1 font-semibold">
              {e.titel}
            </span>
            <span className="font-mono text-xs text-muted">{e.rule_id}</span>
            <span className="w-full text-sm text-muted">
              {e.projekt} · {TEXT[sprache].eingereicht(datumZeit(e.eingereicht_am, sprache))}
              {e.moderation ? ` · ${l.moderation[e.moderation]}` : ""}
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}

/** Disputed findings of all accounts (S3-7). The API answers 404 to everyone but admins. */
export default async function Moderation() {
  const offen = await apiGet<Einspruch[]>("/api/v1/moderation/einsprueche");
  if (!offen.ok && offen.status === 401) redirect("/anmelden");
  if (!offen.ok) notFound();
  const sprache = await aktuelleSprache();
  const t = TEXT[sprache];
  const entschieden = await apiGet<Einspruch[]>("/api/v1/moderation/einsprueche?entschieden=true");
  return (
    <div className="flex flex-col gap-6">
      <Brotkrumen pfad={[{ text: t.uebersicht, href: "/" }, { text: t.moderation }]} sprache={sprache} />
      <h1 className="font-display text-3xl font-bold">{t.titel}</h1>
      <p className="text-sm text-muted">
        {t.text}
      </p>
      <section className="flex flex-col gap-3">
        <h2 className="font-display text-xl font-bold">{t.offen}</h2>
        <Liste einsprueche={offen.data} leer={t.keineOffenen} sprache={sprache} />
      </section>
      <section className="flex flex-col gap-3">
        <h2 className="font-display text-xl font-bold">{t.entschieden}</h2>
        <Liste einsprueche={entschieden.ok ? entschieden.data : []} leer={t.nichts} sprache={sprache} />
      </section>
    </div>
  );
}
