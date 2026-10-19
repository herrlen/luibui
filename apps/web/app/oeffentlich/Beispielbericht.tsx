import { ReportView } from "@/components/report/ReportView";
import { beispielbericht } from "@/content/beispiel";
import { type Sprache, zweisprachig } from "@/lib/i18n/sprache";

const TEXT = zweisprachig({
  de: {
    titel: "So sieht ein luibui-Prüfbericht aus",
    hinweis: "Beispielbericht – fiktives Paket, entschärfte Befunde.",
    csv: "Beispiel als CSV",
    pdf: "Beispiel als PDF",
    schnellscan: "Eigenes Paket prüfen – Schnellscan",
    intensiv: "Kostenlos registrieren für den Intensivscan",
  },
  en: {
    titel: "What a luibui report looks like",
    hinweis:
      "Example report – fictitious package, defused findings. Finding texts come from the scan engine and are in German.",
    csv: "Example as CSV",
    pdf: "Example as PDF",
    schnellscan: "Check your own package – quick scan",
    intensiv: "Sign up for free for the in-depth scan",
  },
});

const H2 = "font-display text-[32px] font-bold leading-[1.1] tracking-[-0.01em] sm:text-[40px]";

// Landing page (S3-9): a static example report, security axis only. No scan, no fetch.
export function Beispielbericht({ registrieren, sprache = "de" }: { registrieren: string; sprache?: Sprache }) {
  const t = TEXT[sprache];
  return (
    <section aria-labelledby="beispiel" className="flex flex-col gap-7">
      <div className="flex flex-col gap-2.5">
        <h2 id="beispiel" className={H2}>
          {t.titel}
        </h2>
        <p className="w-fit rounded-md bg-tag px-3 py-1.5 text-[15px] font-medium text-ink">
          {t.hinweis}
        </p>
      </div>
      <ReportView bericht={beispielbericht()} showDsgvo={false} sprache={sprache} />
      <div className="flex flex-wrap items-center gap-3">
        <a
          href="/beispielbericht.csv"
          download
          className="inline-flex h-12 items-center rounded-[10px] border border-linie-stark bg-surface px-[22px] text-[15px] font-medium text-ink hover:border-petrol"
        >
          {t.csv}
        </a>
        <a
          href="/beispielbericht.pdf"
          download
          className="inline-flex h-12 items-center rounded-[10px] border border-linie-stark bg-surface px-[22px] text-[15px] font-medium text-ink hover:border-petrol"
        >
          {t.pdf}
        </a>
      </div>
      <div className="flex flex-wrap gap-3">
        <a
          href="#schnellscan"
          className="inline-flex h-12 items-center rounded-[10px] bg-petrol px-[22px] text-[15px] font-semibold text-white hover:bg-petrol-dunkel"
        >
          {t.schnellscan}
        </a>
        <a
          href={registrieren}
          data-cta="beispielbericht"
          className="inline-flex h-12 items-center rounded-[10px] bg-ink px-[22px] text-[15px] font-semibold text-grund hover:bg-petrol-dunkel"
        >
          {t.intensiv}
        </a>
      </div>
    </section>
  );
}
