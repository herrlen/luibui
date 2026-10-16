import Link from "next/link";
import { notFound, redirect } from "next/navigation";

import { Ampel } from "@/components/Ampel";
import { Brotkrumen } from "@/components/app/Brotkrumen";
import { Verlauf } from "@/components/app/Verlauf";
import { datumZeit, groesse, LABELS } from "@/lib/format";
import { aktuelleSprache } from "@/lib/i18n/server";
import { zweisprachig } from "@/lib/i18n/sprache";
import { apiGet } from "@/lib/server-api";
import type { Projekt, Pruefungskurz, VerlaufPunkt, Version } from "@/lib/types";

import { CiAnbindung } from "./CiAnbindung";
import { ProjektLoeschen } from "./ProjektLoeschen";
import { Upload } from "./Upload";
import { VersionLoeschen } from "./VersionLoeschen";
import { Webhook, type WebhookInfo } from "./Webhook";

export const dynamic = "force-dynamic";

const TEXT = zweisprachig({
  de: {
    uebersicht: "Übersicht",
    projekte: "Projekte",
    loeschenNach: " · Dateien werden nach der Prüfung gelöscht",
    verschluesselt: " · Dateien verschlüsselt gespeichert",
    versionen: "Versionen",
    versionenText:
      "Die letzten 10 Versionen bleiben verschlüsselt gespeichert. Löschen entfernt die Dateien, der Bericht bleibt.",
    version: "Version",
    dateien: (n: number): string => (n === 1 ? "Datei" : "Dateien"),
    commit: "Commit",
    geloescht: " · Dateien gelöscht",
    note: "Note",
    pruefung: "Prüfung",
    verlauf: "Verlauf",
    vergleichen: "Letzte Prüfung mit der vorigen vergleichen",
    eine: (note: string) => `Eine fertige Prüfung (Note ${note}). Der Verlauf erscheint ab der zweiten.`,
    pruefungen: "Prüfungen",
    keine: "Noch keine Prüfung.",
    vergleichTitel: "Mit der Prüfung davor vergleichen",
    vergleich: "Vergleichen",
    loeschen: "Projekt löschen",
    loeschenText:
      "Löscht das Projekt mit allen Versionen, gespeicherten Dateien, Prüfungen und Berichten sofort und endgültig. Geteilte Berichtslinks funktionieren danach nicht mehr.",
  },
  en: {
    uebersicht: "Overview",
    projekte: "Projects",
    loeschenNach: " · files are deleted after the check",
    verschluesselt: " · files stored encrypted",
    versionen: "Versions",
    versionenText:
      "The last 10 versions stay stored encrypted. Deleting removes the files; the report stays.",
    version: "Version",
    dateien: (n: number) => (n === 1 ? "file" : "files"),
    commit: "Commit",
    geloescht: " · files deleted",
    note: "Score",
    pruefung: "Check",
    verlauf: "History",
    vergleichen: "Compare the latest check with the previous one",
    eine: (note: string) => `One finished check (score ${note}). The history appears from the second one.`,
    pruefungen: "Checks",
    keine: "No checks yet.",
    vergleichTitel: "Compare with the previous check",
    vergleich: "Compare",
    loeschen: "Delete project",
    loeschenText:
      "Deletes the project with all versions, stored files, checks and reports immediately and permanently. Shared report links stop working.",
  },
});

export default async function ProjektSeite({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const projekt = await apiGet<Projekt>(`/api/v1/projects/${encodeURIComponent(id)}`);
  if (!projekt.ok) {
    if (projekt.status === 401) redirect("/anmelden");
    notFound();
  }
  const scans = await apiGet<Pruefungskurz[]>(`/api/v1/projects/${encodeURIComponent(id)}/scans`);
  const liste = scans.ok ? scans.data : [];
  const versionen = await apiGet<Version[]>(`/api/v1/projects/${encodeURIComponent(id)}/versions`);
  const versionListe = versionen.ok ? versionen.data : [];
  const verlauf = await apiGet<VerlaufPunkt[]>(`/api/v1/projects/${encodeURIComponent(id)}/verlauf`);
  const punkte = verlauf.ok ? verlauf.data : [];
  const webhook =
    projekt.data.quelle === "git"
      ? await apiGet<WebhookInfo>(`/api/v1/projects/${encodeURIComponent(id)}/webhook`)
      : null;
  // A check can be compared with the finished one before it (list is newest first).
  const fertig = liste.filter((s) => s.status === "fertig");
  const sprache = await aktuelleSprache();
  const t = TEXT[sprache];
  const l = LABELS[sprache];
  const vorgaenger = new Map(fertig.slice(0, -1).map((s, i) => [s.id, fertig[i + 1].id]));
  return (
    <div className="flex flex-col gap-6">
      <Brotkrumen
        pfad={[{ text: t.uebersicht, href: "/" }, { text: t.projekte, href: "/projekte" }, { text: projekt.data.name }]}
        sprache={sprache}
      />
      <div>
        <h1 className="font-display text-3xl font-bold">{projekt.data.name}</h1>
        <p className="text-sm text-muted">
          {projekt.data.typ}
          {projekt.data.nach_pruefung_loeschen ? t.loeschenNach : t.verschluesselt}
        </p>
      </div>
      <Upload projektId={projekt.data.id} quelle={projekt.data.quelle} gitUrl={projekt.data.git_url} />
      {webhook?.ok ? <Webhook projektId={projekt.data.id} info={webhook.data} /> : null}
      <CiAnbindung projektId={projekt.data.id} projektName={projekt.data.name} />
      {versionListe.length ? (
        <section aria-labelledby="versionen">
          <h2 id="versionen" className="font-display text-xl font-bold">
            {t.versionen}
          </h2>
          <p className="mt-1 text-sm text-muted">
            {t.versionenText}
          </p>
          <ul className="mt-3 flex flex-col gap-2">
            {versionListe.map((v) => (
              <li
                key={v.id}
                className="flex flex-wrap items-center gap-4 rounded-[14px] border border-linie bg-surface px-5 py-3"
              >
                <span className="font-semibold">
                  {t.version} {v.nummer}
                </span>
                <span className="text-sm text-muted">
                  {datumZeit(v.angelegt, sprache)} · {v.dateien} {t.dateien(v.dateien)} · {groesse(v.bytes, sprache)}
                  {v.commit_sha ? ` · ${t.commit} ${v.commit_sha.slice(0, 7)}` : ""}
                  {v.dateien_geloescht ? t.geloescht : ""}
                </span>
                <span className="ml-auto flex items-center gap-3 text-sm">
                  {v.pruefung ? (
                    <Link href={`/pruefungen/${v.pruefung.id}`} className="flex items-center gap-2 hover:text-petrol">
                      {v.pruefung.ampel_gesamt ? (
                        <>
                          <Ampel wert={v.pruefung.ampel_gesamt} sprache={sprache} />
                          {v.pruefung.note !== null ? (
                            <span>
                              {t.note} {v.pruefung.note}
                            </span>
                          ) : null}
                        </>
                      ) : (
                        <span>
                          {t.pruefung} {l.status[v.pruefung.status]}
                        </span>
                      )}
                    </Link>
                  ) : null}
                  <VersionLoeschen projektId={projekt.data.id} versionId={v.id} nummer={v.nummer} />
                </span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
      {punkte.length ? (
        <section aria-labelledby="verlauf" className="flex flex-col gap-3 rounded-[14px] border border-linie bg-surface p-5">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 id="verlauf" className="font-display text-xl font-bold">
              {t.verlauf}
            </h2>
            {fertig.length > 1 ? (
              <Link href={`/projekte/${projekt.data.id}/vergleich`} className="text-sm font-medium text-petrol hover:underline">
                {t.vergleichen}
              </Link>
            ) : null}
          </div>
          {punkte.length > 1 ? (
            <Verlauf punkte={punkte} />
          ) : (
            <p className="text-sm text-muted">
              {t.eine(String(punkte[0].note ?? "–"))}
            </p>
          )}
        </section>
      ) : null}
      <section>
        <h2 className="font-display text-xl font-bold">{t.pruefungen}</h2>
        {liste.length === 0 ? (
          <p className="mt-2 text-sm text-muted">{t.keine}</p>
        ) : (
          <ul className="mt-3 flex flex-col gap-2">
            {liste.map((s) => (
              <li key={s.id} className="flex items-stretch gap-2">
                <Link
                  href={`/pruefungen/${s.id}`}
                  className="flex min-w-0 flex-1 flex-wrap items-center gap-4 rounded-[14px] border border-linie bg-surface px-5 py-3 hover:border-petrol"
                >
                  <span className="text-sm">{datumZeit(s.created_at, sprache)}</span>
                  <span className="text-sm text-muted">{l.umfang[s.pruefumfang] ?? s.pruefumfang}</span>
                  <span className="ml-auto flex items-center gap-3 text-sm">
                    {s.ampel_gesamt ? <Ampel wert={s.ampel_gesamt} sprache={sprache} /> : <span>{l.status[s.status]}</span>}
                    {s.note !== null ? (
                      <span>
                        {t.note} {s.note}
                      </span>
                    ) : null}
                  </span>
                </Link>
                {vorgaenger.has(s.id) ? (
                  <Link
                    href={`/projekte/${projekt.data.id}/vergleich?von=${vorgaenger.get(s.id)}&bis=${s.id}`}
                    className="flex items-center rounded-[14px] border border-linie bg-surface px-4 text-sm hover:border-petrol"
                    title={t.vergleichTitel}
                  >
                    {t.vergleich}
                  </Link>
                ) : null}
              </li>
            ))}
          </ul>
        )}
      </section>
      <section aria-labelledby="gefahr" className="flex flex-col gap-3 rounded-[14px] border border-rot bg-surface p-6">
        <h2 id="gefahr" className="font-display text-xl font-bold">
          {t.loeschen}
        </h2>
        <p className="text-sm text-muted">
          {t.loeschenText}
        </p>
        <ProjektLoeschen id={projekt.data.id} name={projekt.data.name} />
      </section>
    </div>
  );
}
