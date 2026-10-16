import { datum, datumZeit, LABELS } from "@/lib/format";
import { type Sprache, zweisprachig } from "@/lib/i18n/sprache";
import type { Bericht, BefundStatus } from "@/lib/types";

import { Ampel } from "../Ampel";
import { Abdeckung } from "./Abdeckung";
import { BefundKarte } from "./BefundKarte";

const REIHENFOLGE = ["K", "H", "M", "N", "I"] as const;
const TEXT = zweisprachig({
  de: {
    scanArt: { schnell: "Schnellscan", intensiv: "Intensivscan", lokal: "Lokale Prüfung" } as Record<string, string>,
    schnellVor: "Schnellscan mit eingeschränktem Umfang, ",
    ohneGewaehr: "ohne Gewähr",
    ergebnis: "Ergebnis",
    gepruefAm: "geprüft am",
    keineBekannten: (wann: string) => `Keine bekannten Befunde, geprüft am ${wann}`,
    freigabe: "Freigabe",
    sicherheit: "Sicherheit",
    dsgvo: "DSGVO",
    note: "Note",
    befunde: "Befunde",
    anzahl: (n: number) => `${n} Befunde:`,
    erledigt: (n: number) => ` · ${n} davon akzeptiert, bestritten oder behoben`,
    keine: "Keine Befunde.",
    nichtGeprueft: "Nicht geprüft",
    engineHinweis: "",
  },
  en: {
    scanArt: { schnell: "Quick scan", intensiv: "In-depth scan", lokal: "Local check" },
    schnellVor: "Quick scan with limited scope, ",
    ohneGewaehr: "without warranty",
    ergebnis: "Result",
    gepruefAm: "checked on",
    keineBekannten: (wann: string) => `No known findings, checked on ${wann}`,
    freigabe: "Approval",
    sicherheit: "Security",
    dsgvo: "GDPR",
    note: "Score",
    befunde: "Findings",
    anzahl: (n: number) => `${n} findings:`,
    erledigt: (n: number) => ` · ${n} of them accepted, disputed or fixed`,
    keine: "No findings.",
    nichtGeprueft: "Not checked",
    engineHinweis: "Finding texts, notes and coverage come from the scan engine and are in German.",
  },
});

/**
 * One report, as the developer area and the landing page show it. ``showDsgvo={false}`` hides the
 * DSGVO light and every DSGVO finding; the overall light then follows the security axis only.
 */
export function ReportView({
  bericht: b,
  showDsgvo = true,
  befundStatus,
  scanId,
  sprache = "de",
}: {
  bericht: Bericht;
  sprache?: Sprache;
  showDsgvo?: boolean;
  /** S3-7: with ``scanId`` the owner can change it; lights and grade stay as the check found them. */
  befundStatus?: Record<string, BefundStatus> | null;
  scanId?: string;
}) {
  const t = TEXT[sprache];
  const l = LABELS[sprache];
  // Engine texts stay German (I18N-1); marked as such for screen readers in the English UI.
  const engineLang = sprache === "de" ? undefined : "de";
  const befunde = showDsgvo ? b.befunde : b.befunde.filter((x) => x.achse !== "dsgvo");
  const gesamt = showDsgvo ? b.ampeln.gesamt : b.ampeln.sicherheit;
  const sortiert = REIHENFOLGE.flatMap((s) => befunde.filter((x) => x.schwere === s));
  const erledigt = sortiert.filter(
    (x) => x.fingerprint && (befundStatus?.[x.fingerprint]?.status ?? "offen") !== "offen",
  ).length;
  const ohneDsgvo = (liste: string[]) => (showDsgvo ? liste : liste.filter((t) => !t.startsWith("DSGVO")));
  const abdeckung = b.abdeckung?.map((a) => ({ ...a, geprueft: ohneDsgvo(a.geprueft), offen: ohneDsgvo(a.offen) }));
  return (
    <div className="flex flex-col gap-6">
      {b.scan_art === "schnell" ? (
        <p className="rounded-lg border border-gelb bg-gelb-bg p-3 text-sm text-gelb">
          {t.schnellVor}
          <strong>{t.ohneGewaehr}</strong>.
        </p>
      ) : null}
      <section
        className="flex flex-col gap-6 rounded-[18px] border border-linie bg-surface p-6 sm:p-8 lg:flex-row lg:items-center lg:justify-between"
        aria-label={t.ergebnis}
      >
        <div className="min-w-0">
          <p className="break-words font-mono text-sm text-muted">
            {b.paket.name}
            {b.paket.version ? ` · v${b.paket.version}` : ""}
          </p>
          <p className="mt-1 text-sm text-muted">
            {t.scanArt[b.scan_art] ?? b.scan_art} · {l.umfang[b.pruefumfang]} · {t.gepruefAm}{" "}
            {datum(b.geprueft_am, sprache)}
          </p>
          <div className="mt-4">
            <Ampel wert={gesamt} gross sprache={sprache} />
          </div>
          <p className="mt-2 text-sm">
            {gesamt === "gruen"
              ? t.keineBekannten(datumZeit(b.geprueft_am, sprache))
              : `${t.freigabe}: ${l.freigabe[b.freigabe]}`}
          </p>
        </div>
        <dl className="grid grid-cols-2 gap-x-8 gap-y-4 sm:flex sm:flex-wrap">
          <div>
            <dt className="text-xs text-muted">{t.sicherheit}</dt>
            <dd className="mt-1">
              <Ampel wert={b.ampeln.sicherheit} sprache={sprache} />
            </dd>
          </div>
          {showDsgvo ? (
            <div>
              <dt className="text-xs text-muted">{t.dsgvo}</dt>
              <dd className="mt-1">
                <Ampel wert={b.ampeln.dsgvo} sprache={sprache} />
              </dd>
            </div>
          ) : null}
          <div>
            <dt className="text-xs text-muted">{t.note}</dt>
            <dd className="mt-1 font-display text-3xl font-bold leading-none">
              {b.note}
              <span className="text-base font-normal text-muted">/100</span>
            </dd>
          </div>
          <div>
            <dt className="text-xs text-muted">{t.freigabe}</dt>
            <dd className="mt-1 text-base font-semibold">{l.freigabe[b.freigabe]}</dd>
          </div>
        </dl>
      </section>
      {b.hinweise.length ? (
        <ul className="flex flex-col gap-1 text-sm" lang={engineLang}>
          {b.hinweise.map((h) => (
            <li key={h} className="rounded-lg bg-surface px-3 py-2">
              {h}
            </li>
          ))}
        </ul>
      ) : null}
      {sortiert.length ? (
        <section aria-label={t.befunde} className="flex flex-col gap-3">
          <p className="text-sm text-muted">
            {t.anzahl(sortiert.length)}{" "}
            {REIHENFOLGE.map((s) => [s, sortiert.filter((x) => x.schwere === s).length] as const)
              .filter(([, n]) => n > 0)
              .map(([s, n]) => `${n} ${l.schwere[s]}`)
              .join(", ")}
            {erledigt ? t.erledigt(erledigt) : ""}
          </p>
          {sortiert.map((x, i) => (
            <BefundKarte
              key={`${x.rule_id}-${x.datei}-${i}`}
              b={x}
              offen={i === 0}
              status={x.fingerprint ? befundStatus?.[x.fingerprint] : undefined}
              scanId={befundStatus ? scanId : undefined}
            />
          ))}
        </section>
      ) : (
        <p className="rounded-[14px] border border-linie bg-surface p-6">{t.keine}</p>
      )}
      {b.nicht_geprueft.length ? (
        <section>
          <h2 className="font-display text-xl font-bold">{t.nichtGeprueft}</h2>
          <ul className="mt-2 flex flex-col gap-1 text-sm" lang={engineLang}>
            {b.nicht_geprueft.map((n) => (
              <li key={n.pruefung}>
                {n.pruefung}: <span className="text-muted">{n.grund}</span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
      {abdeckung ? <Abdeckung abdeckung={abdeckung} sprache={sprache} /> : null}
      {t.engineHinweis && (sortiert.length || b.hinweise.length) ? (
        <p className="text-xs text-muted">{t.engineHinweis}</p>
      ) : null}
    </div>
  );
}
