import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { Kopieren } from "@/components/Kopieren";
import { ReportView } from "@/components/report/ReportView";
import { datumZeit, zahl } from "@/lib/format";
import { herkunftAnzeige } from "@/lib/herkunft";
import { aktuelleSprache } from "@/lib/i18n/server";
import { zweisprachig } from "@/lib/i18n/sprache";
import { rechte } from "@/lib/rechte";
import { apiGet } from "@/lib/server-api";
import { teile, zeilen } from "@/lib/sichtbar";
import type { PaketDetail } from "@/lib/types";

// Public package page (S4-3). Everything from the package (name, description, README, findings)
// is shown as text; nothing is rendered as HTML or Markdown (CLAUDE.md rule 6).
export const dynamic = "force-dynamic";

const TON = {
  gruen: "border-gruen bg-gruen-bg",
  gelb: "border-gelb bg-gelb-bg",
  rot: "border-rot bg-rot-bg",
  neutral: "border-linie bg-surface",
} as const;

const TEXT = zweisprachig({
  de: {
    paket: "Paket",
    register: "Register",
    version: "Version",
    veroeffentlichtAm: "veröffentlicht am",
    lizenz: "Lizenz",
    zurueckgezogen:
      "Diese Version wurde vom Autor zurückgezogen und wird nicht mehr zur Installation angeboten.",
    neu: (v: string) => `Neu gegenüber ${v}`,
    keineAenderungen: "Keine neuen Rechte, Endpunkte oder Datenkategorien laut luibui.json.",
    herkunft: "Herkunft:",
    weitere: (n: number) => `… und ${n} weitere`,
    rechte: "Rechte laut luibui.json",
    ja: "ja",
    nein: "nein",
    rechteHinweis:
      "Das sind die Angaben des Autors. Ob der Code dazu passt, prüft luibui; Abweichungen stehen unten als Befunde.",
    bericht: "Prüfbericht dieser Version",
    alsText: "Als Text angezeigt, nicht formatiert. Unsichtbare Zeichen erscheinen als <U+…>.",
    herunterladen: "Herunterladen und prüfen",
    archiv: (kb: string) => `Archiv herunterladen (${kb} KB)`,
    signatur: "Signatur (Ed25519)",
    signiertVor:
      "luibui signiert zu jeder Version, was geprüft wurde: Archiv, Bericht, Ampel, Note und Herkunft. Den öffentlichen Schlüssel gibt es unter ",
    badge: "Badge für die README",
    badgeAlt: (p: string) => `luibui-Prüfung von ${p}`,
    markdown: "Markdown kopieren",
    versionen: "Versionen",
    vZurueckgezogen: "zurückgezogen",
    angezeigt: "angezeigt",
    autorenText: "",
  },
  en: {
    paket: "Package",
    register: "Registry",
    version: "Version",
    veroeffentlichtAm: "published on",
    lizenz: "Licence",
    zurueckgezogen: "The author has withdrawn this version; it is no longer offered for installation.",
    neu: (v: string) => `New compared with ${v}`,
    keineAenderungen: "No new permissions, endpoints or data categories according to luibui.json.",
    herkunft: "Origin:",
    weitere: (n: number) => `… and ${n} more`,
    rechte: "Permissions according to luibui.json",
    ja: "yes",
    nein: "no",
    rechteHinweis:
      "These are the author's declarations. luibui checks whether the code matches them; differences are listed below as findings.",
    bericht: "Report for this version",
    alsText: "Shown as text, not formatted. Invisible characters appear as <U+…>.",
    herunterladen: "Download and verify",
    archiv: (kb: string) => `Download archive (${kb} KB)`,
    signatur: "Signature (Ed25519)",
    signiertVor:
      "For every version, luibui signs what was checked: archive, report, traffic light, score and origin. The public key is available at ",
    badge: "Badge for the README",
    badgeAlt: (p: string) => `luibui check of ${p}`,
    markdown: "Copy Markdown",
    versionen: "Versions",
    vZurueckgezogen: "withdrawn",
    angezeigt: "shown",
    autorenText: "Description and README are written by the package's author and shown as provided.",
  },
});

type Params = { params: Promise<{ namespace: string; name: string }>; searchParams: Promise<{ version?: string }> };

async function laden({ params, searchParams }: Params) {
  const { namespace, name } = await params;
  const { version } = await searchParams;
  const pfad = `${encodeURIComponent(namespace)}/${encodeURIComponent(name)}/${encodeURIComponent(version ?? "neueste")}`;
  return apiGet<PaketDetail>(`/api/v1/register/pakete/${pfad}`, false);
}

export async function generateMetadata(p: Params): Promise<Metadata> {
  const r = await laden(p);
  if (!r.ok) return { title: `${TEXT[await aktuelleSprache()].paket} – luibui` };
  const beschreibung = typeof r.data.manifest.beschreibung === "string" ? r.data.manifest.beschreibung : undefined;
  return {
    title: `${r.data.paket} – luibui`,
    description: beschreibung?.slice(0, 200),
    alternates: { canonical: `/pakete/${r.data.paket}` },
  };
}

export default async function PaketSeite(p: Params) {
  const r = await laden(p);
  if (!r.ok) notFound();
  const d = r.data;
  const m = d.manifest;
  const sprache = await aktuelleSprache();
  const t = TEXT[sprache];
  const text = (k: string) => (typeof m[k] === "string" ? (m[k] as string) : null);
  const herkunft = herkunftAnzeige(d.herkunft, sprache);
  const h = d.herkunft;
  const archiv = `/api/v1/register/pakete/${d.paket}/${encodeURIComponent(d.version)}/archiv.zip`;
  return (
    <article className="flex max-w-5xl flex-col gap-6 pt-10">
      <header className="flex flex-col gap-2">
        <p className="text-sm text-muted">
          <Link href="/pakete" className="hover:text-petrol">
            {t.register}
          </Link>{" "}
          / {d.paket.split("/")[0]}
        </p>
        <h1 className="break-all font-mono text-3xl font-bold">{d.paket}</h1>
        {text("beschreibung") ? <p className="max-w-3xl text-lg text-ink-2">{text("beschreibung")}</p> : null}
        <p className="text-sm text-muted">
          {t.version} <span className="font-mono">{d.version}</span> · {t.veroeffentlichtAm}{" "}
          {datumZeit(d.veroeffentlicht_am, sprache)}
          {text("lizenz") ? (
            <>
              {" "}
              · {t.lizenz} {text("lizenz")}
            </>
          ) : null}
          {text("typ") ? <> · {text("typ")}</> : null}
        </p>
        {d.zurueckgezogen ? (
          <p role="alert" className="rounded-lg bg-rot-bg px-4 py-3 text-rot">
            {t.zurueckgezogen}
          </p>
        ) : null}
      </header>

      {t.autorenText ? <p className="text-sm text-muted">{t.autorenText}</p> : null}

      {d.vorversion ? (
        <section
          aria-labelledby="neu"
          className={`flex flex-col gap-2 rounded-[14px] border p-5 ${d.aenderungen.length ? "border-gelb bg-gelb-bg" : "border-linie bg-surface"}`}
        >
          <h2 id="neu" className="font-display text-lg font-bold">
            {t.neu(d.vorversion)}
          </h2>
          {d.aenderungen.length ? (
            <ul className="list-disc pl-5 text-sm">
              {d.aenderungen.map((a, i) => (
                <li key={i}>{a.text}</li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-ink-2">{t.keineAenderungen}</p>
          )}
        </section>
      ) : null}

      <section
        aria-labelledby="herkunft"
        className={`flex flex-col gap-2 rounded-[14px] border p-5 ${TON[herkunft.ton]}`}
      >
        <h2 id="herkunft" className="font-display text-lg font-bold">
          {t.herkunft} {herkunft.titel}
        </h2>
        <p className="text-sm">{herkunft.text}</p>
        {h?.repository ? (
          <dl className="grid gap-1 text-sm sm:grid-cols-[8rem_1fr]">
            <dt className="text-muted">Repository</dt>
            <dd className="break-all font-mono text-xs">{h.repository}</dd>
            {h.tag ? (
              <>
                <dt className="text-muted">Tag</dt>
                <dd className="break-all font-mono text-xs">{h.tag}</dd>
              </>
            ) : null}
            {h.commit ? (
              <>
                <dt className="text-muted">Commit</dt>
                <dd className="break-all font-mono text-xs">{h.commit}</dd>
              </>
            ) : null}
          </dl>
        ) : null}
        {h?.abweichungen?.length ? (
          <ul className="list-disc pl-5 font-mono text-xs">
            {h.abweichungen.map((pfad) => (
              <li key={pfad}>{teile(pfad).map((teil) => teil.text).join("")}</li>
            ))}
            {(h.abweichungen_gesamt ?? 0) > h.abweichungen.length ? (
              <li>{t.weitere((h.abweichungen_gesamt ?? 0) - h.abweichungen.length)}</li>
            ) : null}
          </ul>
        ) : null}
      </section>

      <section aria-labelledby="rechte" className="flex flex-col gap-3">
        <h2 id="rechte" className="font-display text-xl font-bold">
          {t.rechte}
        </h2>
        <ul className="flex flex-wrap gap-2">
          {rechte(m, sprache).map((x) => (
            <li
              key={x.name}
              className={`rounded-full border px-3 py-1.5 text-sm ${x.an ? "border-gelb bg-gelb-bg text-gelb" : "border-linie text-muted"}`}
            >
              <span className="font-semibold">{x.name}</span>: {x.an ? t.ja : t.nein}
              {x.detail ? <span className="text-xs"> ({x.detail})</span> : null}
            </li>
          ))}
        </ul>
        <p className="text-sm text-muted">
          {t.rechteHinweis}
        </p>
      </section>

      {d.bericht ? (
        <section aria-labelledby="pruefung" className="flex flex-col gap-3">
          <h2 id="pruefung" className="font-display text-xl font-bold">
            {t.bericht}
          </h2>
          <ReportView bericht={d.bericht} sprache={sprache} />
        </section>
      ) : null}

      {d.readme !== null ? (
        <section aria-labelledby="readme" className="flex flex-col gap-3">
          <h2 id="readme" className="font-display text-xl font-bold">
            {d.readme_datei}
          </h2>
          <pre className="max-h-[600px] overflow-auto whitespace-pre-wrap break-words rounded-[14px] border border-linie bg-surface p-5 font-mono text-[13px] leading-[1.55]">
            {zeilen(d.readme).map((z, i) => (
              <span key={i}>
                {teile(z).map((teil, j) =>
                  teil.unsichtbar ? (
                    <span key={j} className="rounded bg-gesperrt px-1 text-[11px] text-white">
                      {teil.text}
                    </span>
                  ) : (
                    teil.text
                  ),
                )}
                {"\n"}
              </span>
            ))}
          </pre>
          <p className="text-xs text-muted">{t.alsText}</p>
        </section>
      ) : null}

      <section aria-labelledby="herunterladen" className="flex flex-col gap-3 rounded-[14px] border border-linie bg-surface p-6">
        <h2 id="herunterladen" className="font-display text-xl font-bold">
          {t.herunterladen}
        </h2>
        {d.zurueckgezogen ? null : (
          <a
            href={archiv}
            download
            className="inline-flex h-11 w-fit items-center rounded-[10px] bg-petrol px-5 text-[15px] font-semibold text-white hover:bg-petrol-dunkel"
          >
            {t.archiv(zahl(d.archiv_bytes / 1024, sprache))}
          </a>
        )}
        <dl className="grid gap-2 text-sm sm:grid-cols-[10rem_1fr]">
          <dt className="text-muted">SHA-256</dt>
          <dd className="break-all font-mono text-xs">{d.archiv_sha256}</dd>
          <dt className="text-muted">{t.signatur}</dt>
          <dd className="break-all font-mono text-xs">{d.signatur}</dd>
        </dl>
        <p className="text-sm text-muted">
          {t.signiertVor}
          <a href="/api/v1/register/schluessel" className="text-petrol underline">
            /api/v1/register/schluessel
          </a>
          .
        </p>
      </section>

      <section aria-labelledby="badge" className="flex flex-col gap-3">
        <h2 id="badge" className="font-display text-xl font-bold">
          {t.badge}
        </h2>
        {/* eslint-disable-next-line @next/next/no-img-element -- our own SVG from the same host */}
        <img src={`/badge/${d.paket}.svg`} alt={t.badgeAlt(d.paket)} height={20} className="h-5 w-fit" />
        <pre className="overflow-x-auto rounded-[14px] border border-linie bg-surface p-4 font-mono text-xs">
          {`[![luibui](https://luibui.com/badge/${d.paket}.svg)](https://luibui.com/pakete/${d.paket})`}
        </pre>
        <div>
          <Kopieren
            text={`[![luibui](https://luibui.com/badge/${d.paket}.svg)](https://luibui.com/pakete/${d.paket})`}
            label={t.markdown}
          />
        </div>
      </section>

      {d.versionen.length > 1 ? (
        <section aria-labelledby="versionen" className="flex flex-col gap-3">
          <h2 id="versionen" className="font-display text-xl font-bold">
            {t.versionen}
          </h2>
          <ul className="flex flex-col divide-y divide-linie rounded-[14px] border border-linie bg-surface text-sm">
            {d.versionen.map((v) => (
              <li key={v.version} className="flex flex-wrap items-center gap-x-4 px-5 py-2.5">
                <Link href={`/pakete/${d.paket}?version=${encodeURIComponent(v.version)}`} className="font-mono font-semibold text-petrol underline">
                  {v.version}
                </Link>
                <span className="text-muted">{datumZeit(v.veroeffentlicht_am, sprache)}</span>
                {v.zurueckgezogen ? <span className="text-rot">{t.vZurueckgezogen}</span> : null}
                {v.version === d.version ? <span className="ml-auto text-muted">{t.angezeigt}</span> : null}
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </article>
  );
}
