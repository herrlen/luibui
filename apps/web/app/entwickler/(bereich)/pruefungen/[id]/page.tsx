import { notFound, redirect } from "next/navigation";

import { Bericht } from "@/components/Bericht";
import { Brotkrumen, type Krume } from "@/components/app/Brotkrumen";
import { datumZeit } from "@/lib/format";
import { aktuelleSprache, seitenTitel } from "@/lib/i18n/server";
import { zweisprachig } from "@/lib/i18n/sprache";
import { apiGet } from "@/lib/server-api";
import type { Projekt, ScanStatus } from "@/lib/types";

export const generateMetadata = () => seitenTitel("Prüfbericht", "Report");

const TEXT = zweisprachig({
  de: {
    uebersicht: "Übersicht",
    projekte: "Projekte",
    projekt: "Projekt",
    einzel: "Einzelprüfungen",
    vom: (wann: string) => `Prüfung vom ${wann}`,
    titel: "Prüfbericht",
  },
  en: {
    uebersicht: "Overview",
    projekte: "Projects",
    projekt: "Project",
    einzel: "Single checks",
    vom: (wann: string) => `Check of ${wann}`,
    titel: "Report",
  },
});
export const dynamic = "force-dynamic";

export default async function PruefungSeite({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const scan = await apiGet<ScanStatus>(`/api/v1/scans/${encodeURIComponent(id)}`);
  if (!scan.ok) {
    if (scan.status === 401) redirect("/anmelden");
    notFound();
  }
  const s = scan.data;
  const sprache = await aktuelleSprache();
  const t = TEXT[sprache];
  const pfad: Krume[] = [{ text: t.uebersicht, href: "/" }];
  if (s.project_id) {
    const projekt = await apiGet<Projekt>(`/api/v1/projects/${encodeURIComponent(s.project_id)}`);
    pfad.push({ text: t.projekte, href: "/projekte" });
    pfad.push({ text: projekt.ok ? projekt.data.name : t.projekt, href: `/projekte/${s.project_id}` });
  } else {
    pfad.push({ text: t.einzel, href: "/pruefungen" });
  }
  pfad.push({ text: t.vom(datumZeit(s.created_at, sprache)) });
  return (
    <div className="flex flex-col gap-4">
      <Brotkrumen pfad={pfad} sprache={sprache} />
      <h1 className="font-display text-3xl font-bold">
        {t.titel}
        {s.bericht?.paket.name ? <span className="text-ink-2">: {s.bericht.paket.name}</span> : null}
      </h1>
      <Bericht scan={s} downloads="bereich" sprache={sprache} />
    </div>
  );
}
