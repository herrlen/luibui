import { notFound } from "next/navigation";

import { Bericht } from "@/components/Bericht";
import { appUrl } from "@/lib/hosts";
import { aktuelleSprache } from "@/lib/i18n/server";
import { zweisprachig } from "@/lib/i18n/sprache";
import { apiGet } from "@/lib/server-api";
import type { ScanStatus } from "@/lib/types";

const TEXT = zweisprachig({
  de: {
    titel: "Schnellscan",
    abrufbar: "Dieser Bericht ist 7 Tage unter diesem Link abrufbar. Wer den Link hat, kann ihn sehen.",
    gruendlich: "Gründlich prüfen",
    intensivText:
      "Der Intensivscan prüft zusätzlich, was der Code tut, MCP-Server, DSGVO und Verweise zwischen den Dateien, und kann ein Paket als geprüft freigeben. Mit bestätigter E-Mail sind drei Prüfungen gratis.",
    starten: "Intensivscan starten",
  },
  en: {
    titel: "Quick scan",
    abrufbar: "This report is available at this link for 7 days. Anyone with the link can see it.",
    gruendlich: "Check thoroughly",
    intensivText:
      "The in-depth scan also checks what the code does, MCP servers, GDPR and references between files, and can approve a package as checked. With a confirmed email address, three checks are free.",
    starten: "Start in-depth scan",
  },
});

export async function generateMetadata() {
  return { title: `${TEXT[await aktuelleSprache()].titel} – luibui`, robots: { index: false, follow: false } };
}
export const dynamic = "force-dynamic";

export default async function SchnellscanErgebnis({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const scan = await apiGet<ScanStatus>(`/api/v1/quickscans/${encodeURIComponent(id)}`, false);
  if (!scan.ok) notFound();
  const registrieren = await appUrl("/registrieren");
  const sprache = await aktuelleSprache();
  const t = TEXT[sprache];
  return (
    <div className="flex max-w-5xl flex-col gap-4 pt-10">
      <h1 className="font-display text-3xl font-bold">{t.titel}</h1>
      <p className="text-sm text-muted">
        {t.abrufbar}
      </p>
      <Bericht scan={scan.data} downloads="schnellscan" sprache={sprache} />
      <section
        aria-labelledby="intensivscan"
        className="mt-4 flex flex-col gap-3 rounded-[14px] border border-petrol bg-surface p-6 sm:flex-row sm:items-center sm:justify-between"
      >
        <div>
          <h2 id="intensivscan" className="font-display text-xl font-bold">
            {t.gruendlich}
          </h2>
          <p className="mt-1 text-sm text-muted">
            {t.intensivText}
          </p>
        </div>
        <a
          href={registrieren}
          data-cta="intensivscan"
          className="inline-flex h-12 shrink-0 items-center rounded-[10px] bg-petrol px-[22px] font-semibold text-white hover:bg-petrol-dunkel"
        >
          {t.starten}
        </a>
      </section>
    </div>
  );
}
