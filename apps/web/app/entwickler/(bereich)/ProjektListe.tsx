import Link from "next/link";

import { Ampel } from "@/components/Ampel";
import { datumZeit, LABELS } from "@/lib/format";
import { type Sprache, zweisprachig } from "@/lib/i18n/sprache";
import type { Projekt } from "@/lib/types";

const TEXT = zweisprachig({
  de: {
    kritisch: (n: number) => `${n} kritisch`,
    hoch: (n: number) => `${n} hoch`,
    offen: "offen",
    leer: "Noch keine Projekte. Lege eines an und lade dein Paket hoch.",
    note: "Note",
    pruefung: "Prüfung",
    nie: "noch nicht geprüft",
  },
  en: {
    kritisch: (n: number) => `${n} critical`,
    hoch: (n: number) => `${n} high`,
    offen: "open",
    leer: "No projects yet. Create one and upload your package.",
    note: "Score",
    pruefung: "Check",
    nie: "not checked yet",
  },
});

function OffeneZahl({ k = 0, h = 0, sprache }: { k?: number; h?: number; sprache: Sprache }) {
  if (!k && !h) return null;
  const t = TEXT[sprache];
  const teile = [k ? t.kritisch(k) : "", h ? t.hoch(h) : ""].filter(Boolean);
  return (
    <span className={k ? "font-semibold text-rot" : "font-semibold text-gelb"}>
      {teile.join(" · ")} {t.offen}
    </span>
  );
}

/** Projects as the API sorts them: open critical findings first, then open high ones. */
export function ProjektListe({ projekte, sprache = "de" }: { projekte: Projekt[]; sprache?: Sprache }) {
  const t = TEXT[sprache];
  if (projekte.length === 0) {
    return (
      <p className="rounded-[14px] border border-dashed border-linie p-8 text-center text-ink-2">
        {t.leer}
      </p>
    );
  }
  return (
    <ul className="flex flex-col gap-2">
      {projekte.map((p) => (
        <li key={p.id}>
          <Link
            href={`/projekte/${p.id}`}
            className="flex flex-wrap items-center gap-4 rounded-[14px] border border-linie bg-surface px-5 py-4 hover:border-petrol"
          >
            <span className="font-semibold">{p.name}</span>
            <span className="text-sm text-muted">{p.typ}</span>
            <span className="ml-auto flex flex-wrap items-center gap-3 text-sm">
              <OffeneZahl k={p.offen_k} h={p.offen_h} sprache={sprache} />
              {p.letzte_pruefung?.ampel_gesamt ? (
                <>
                  <Ampel wert={p.letzte_pruefung.ampel_gesamt} sprache={sprache} />
                  <span>
                    {t.note} {p.letzte_pruefung.note}
                  </span>
                </>
              ) : p.letzte_pruefung ? (
                <span>
                  {t.pruefung} {LABELS[sprache].status[p.letzte_pruefung.status]}
                </span>
              ) : (
                <span className="text-muted">{t.nie}</span>
              )}
              {p.letzte_pruefung ? <span className="text-muted">{datumZeit(p.letzte_pruefung.created_at, sprache)}</span> : null}
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
