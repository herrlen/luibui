import { notFound } from "next/navigation";

import { ReportView } from "@/components/report/ReportView";
import { datumZeit } from "@/lib/format";
import { aktuelleSprache } from "@/lib/i18n/server";
import { zweisprachig } from "@/lib/i18n/sprache";
import { apiGet } from "@/lib/server-api";
import type { Bericht } from "@/lib/types";

// A report someone shared by link (S2-12). The link is the permission; no account data is shown.
const TEXT = zweisprachig({
  de: {
    titel: "Geteilter Prüfbericht",
    vor: "Jemand hat diesen Bericht mit dir geteilt. Er zeigt den Stand der Prüfung",
    vom: (wann: string) => ` vom ${wann}`,
    nach: "; spätere Änderungen am Paket sind darin nicht enthalten.",
  },
  en: {
    titel: "Shared report",
    vor: "Someone shared this report with you. It shows the state of the check",
    vom: (wann: string) => ` of ${wann}`,
    nach: "; later changes to the package are not included.",
  },
});

export async function generateMetadata() {
  return { title: `${TEXT[await aktuelleSprache()].titel} – luibui`, robots: { index: false, follow: false } };
}
export const dynamic = "force-dynamic";

export default async function GeteilterBericht({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const r = await apiGet<{ bericht: Bericht; geprueft_am: string | null }>(
    `/api/v1/geteilt/${encodeURIComponent(token)}`,
    false,
  );
  if (!r.ok) notFound();
  const b = r.data.bericht;
  const sprache = await aktuelleSprache();
  const t = TEXT[sprache];
  return (
    <div className="flex max-w-5xl flex-col gap-4 pt-10">
      <h1 className="font-display text-3xl font-bold">{t.titel}</h1>
      <p className="text-sm text-muted">
        {t.vor}
        {r.data.geprueft_am ? t.vom(datumZeit(r.data.geprueft_am, sprache)) : ""}
        {t.nach}
      </p>
      <ReportView bericht={b} sprache={sprache} />
    </div>
  );
}
