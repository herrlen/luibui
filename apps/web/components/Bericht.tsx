import { datumZeit, LABELS } from "@/lib/format";
import { type Sprache, zweisprachig } from "@/lib/i18n/sprache";
import type { ScanStatus } from "@/lib/types";

import { Aktualisieren } from "./Aktualisieren";
import { ScanVerfolgung } from "./Analytics";
import { Teilen } from "./app/Teilen";
import { Veroeffentlichen } from "./app/Veroeffentlichen";
import { ReportView } from "./report/ReportView";

/** PDFs come straight from the API (same host, the session cookie goes along); the rest is built here. */
const DOWNLOADS = [
  { pfad: "pdf", text: "PDF" },
  { pfad: "pdf-detail", text: "PDF mit Details" },
  { format: "csv", text: "CSV" },
  { format: "json", text: "JSON" },
  { format: "sarif", text: "SARIF" },
] as const;

const TEXT = zweisprachig({
  de: {
    download: {
      PDF: ["PDF", "Ergebnis und Liste der Befunde"],
      "PDF mit Details": ["PDF mit Details", "Jeder Befund aufgeklappt: Erklärung, Beleg, Fix und Fix-Prompt"],
      CSV: ["CSV", "Eine Zeile pro Befund, für Excel und LibreOffice"],
      JSON: ["JSON", "Der vollständige Bericht, maschinenlesbar"],
      SARIF: ["SARIF", "Für GitHub Code Scanning und andere SARIF-Werkzeuge"],
    } as Record<string, [string, string]>,
    pruefung: "Prüfung",
    dauer: "Das dauert je nach Größe wenige Sekunden bis etwa eine Minute. Die Seite aktualisiert sich selbst.",
    fehlgeschlagen: "Die Prüfung ist fehlgeschlagen.",
    unbekannt: "Unbekannter Fehler.",
    dateien: "Dateien",
    gepruefAm: "geprüft am",
    dateienAnsehen: "Dateien ansehen",
    herunterladen: "Herunterladen:",
    schritt: (schritt: number, von: number) => `Schritt ${schritt} von ${von}`,
    fortschritt: "Fortschritt der Prüfung",
    downloadsHinweis: "",
  },
  en: {
    download: {
      PDF: ["PDF", "Result and list of findings"],
      "PDF mit Details": ["PDF with details", "Every finding expanded: explanation, evidence, fix and fix prompt"],
      CSV: ["CSV", "One row per finding, for Excel and LibreOffice"],
      JSON: ["JSON", "The complete report, machine-readable"],
      SARIF: ["SARIF", "For GitHub code scanning and other SARIF tools"],
    },
    pruefung: "Check",
    dauer: "Depending on size this takes a few seconds to about a minute. The page updates by itself.",
    fehlgeschlagen: "The check failed.",
    unbekannt: "Unknown error.",
    dateien: "files",
    gepruefAm: "checked on",
    dateienAnsehen: "View files",
    herunterladen: "Download:",
    schritt: (schritt: number, von: number) => `Step ${schritt} of ${von}`,
    fortschritt: "Progress of the check",
    downloadsHinweis: "Downloads (PDF, CSV, JSON, SARIF) are in German.",
  },
});

/** Where the downloads live: the developer area, or the public quick scan page (PDF and CSV only). */
export type Downloads = "bereich" | "schnellscan";

const IM_SCHNELLSCAN = new Set(["PDF", "PDF mit Details", "CSV"]);

export function downloadUrl(scanId: string, d: (typeof DOWNLOADS)[number], wo: Downloads): string {
  const id = encodeURIComponent(scanId);
  const seite = wo === "bereich" ? "/pruefungen" : "/schnellscan";
  const api = wo === "bereich" ? "/api/v1/scans" : "/api/v1/quickscans";
  if ("format" in d) return `${seite}/${id}/bericht.${d.format}`;
  return `${api}/${id}/bericht.pdf${d.pfad === "pdf-detail" ? "?umfang=detail" : ""}`;
}

/** `downloads`: only where /pruefungen/<id>/bericht.* or /schnellscan/<id>/bericht.csv exists. */
export function Bericht({
  scan,
  downloads,
  sprache = "de",
}: {
  scan: ScanStatus;
  downloads?: Downloads;
  sprache?: Sprache;
}) {
  const t = TEXT[sprache];
  const laeuft = scan.status === "wartend" || scan.status === "laeuft";
  const b = scan.bericht;
  return (
    <div className="flex flex-col gap-6">
      <Aktualisieren aktiv={laeuft} />
      <ScanVerfolgung id={scan.id} status={scan.status} ampel={scan.ampeln?.gesamt ?? null} />
      {laeuft ? (
        <div className="rounded-[14px] border border-linie bg-surface p-6" aria-live="polite">
          <p className="font-semibold">
            {t.pruefung} {LABELS[sprache].status[scan.status]} …
          </p>
          {scan.status === "laeuft" && scan.fortschritt ? <Fortschritt {...scan.fortschritt} sprache={sprache} /> : null}
          <p className="mt-1 text-sm text-muted">
            {t.dauer}
          </p>
        </div>
      ) : null}
      {scan.status === "fehlgeschlagen" ? (
        <div className="rounded-[14px] border border-rot bg-rot-bg p-6 text-rot" role="alert">
          <p className="font-semibold">{t.fehlgeschlagen}</p>
          <p className="mt-1 text-sm">{scan.fehler ?? t.unbekannt}</p>
        </div>
      ) : null}
      {b ? (
        <>
          <ReportView
            bericht={b}
            befundStatus={downloads === "bereich" ? scan.befund_status : undefined}
            scanId={scan.id}
            sprache={sprache}
          />
          <p className="text-sm text-muted">
            {b.paket.dateien ?? "?"} {t.dateien} · {t.gepruefAm} {datumZeit(b.geprueft_am, sprache)} · Engine{" "}
            {b.engine_version}
            {downloads === "bereich" && scan.project_id ? (
              <>
                {" · "}
                <a href={`/pruefungen/${encodeURIComponent(scan.id)}/dateien`} className="text-petrol underline">
                  {t.dateienAnsehen}
                </a>
              </>
            ) : null}
          </p>
          {downloads ? (
            <div className="flex flex-wrap items-center gap-3">
              <span className="text-sm text-muted">{t.herunterladen}</span>
              {DOWNLOADS.filter((d) => downloads === "bereich" || IM_SCHNELLSCAN.has(d.text)).map((d) => (
                <a
                  key={d.text}
                  href={downloadUrl(scan.id, d, downloads)}
                  download
                  data-export={"format" in d ? d.format : "pdf"}
                  title={t.download[d.text][1]}
                  className="inline-flex h-10 items-center rounded-[10px] border border-linie-stark bg-surface px-4 text-[15px] font-medium text-ink hover:border-petrol"
                >
                  {t.download[d.text][0]}
                </a>
              ))}
            </div>
          ) : null}
          {downloads && t.downloadsHinweis ? <p className="text-xs text-muted">{t.downloadsHinweis}</p> : null}
          {downloads === "bereich" ? <Teilen scanId={scan.id} geteilt={scan.geteilt ?? false} bis={scan.geteilt_bis ?? null} /> : null}
          {downloads === "bereich" && scan.project_id && scan.pruefumfang === "paket" && scan.ampeln?.gesamt !== "gesperrt" ? (
            <Veroeffentlichen scanId={scan.id} />
          ) : null}
        </>
      ) : null}
    </div>
  );
}

/** Step n of m with the title of the current check. Titles come from the engine, shown as text. */
export function Fortschritt({
  schritt,
  von,
  titel,
  sprache = "de",
}: {
  schritt: number;
  von: number;
  titel: string;
  sprache?: Sprache;
}) {
  const t = TEXT[sprache];
  const anteil = von > 0 ? Math.min(1, Math.max(0, (schritt - 1) / von)) : 0;
  return (
    <div className="mt-3 flex max-w-md flex-col gap-1.5">
      <p className="text-sm">
        {t.schritt(schritt, von)}: {sprache === "de" ? titel : <span lang="de">{titel}</span>}
      </p>
      <div
        role="progressbar"
        aria-label={t.fortschritt}
        aria-valuemin={0}
        aria-valuemax={von}
        aria-valuenow={schritt - 1}
        aria-valuetext={t.schritt(schritt, von)}
        className="h-2 overflow-hidden rounded-full bg-flaeche-2"
      >
        <div className="h-full bg-petrol transition-[width]" style={{ width: `${anteil * 100}%` }} />
      </div>
    </div>
  );
}
