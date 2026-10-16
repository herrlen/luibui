import Link from "next/link";
import { redirect } from "next/navigation";

import { Brotkrumen } from "@/components/app/Brotkrumen";
import { datumZeit } from "@/lib/format";
import { aktuelleSprache, seitenTitel } from "@/lib/i18n/server";
import { zweisprachig } from "@/lib/i18n/sprache";
import { apiGet } from "@/lib/server-api";
import type { PaketVersion } from "@/lib/types";

import { Zurueckziehen } from "./Zurueckziehen";

export const generateMetadata = () => seitenTitel("Register", "Registry");

const TEXT = zweisprachig({
  de: {
    uebersicht: "Übersicht",
    register: "Register",
    titel: "Meine Pakete im Register",
    a: "Veröffentlicht wird aus einem Prüfbericht heraus: Paket-Prüfung mit ",
    b: ", nicht gesperrt, SPDX-Lizenz. Name und Version stehen in ",
    c: ", der Namespace muss dir gehören (",
    namespaces: "Namespaces",
    d: "). Jede Version ist signiert und lässt sich nicht mehr ändern, nur zurückziehen.",
    leer: "Noch keine Pakete veröffentlicht.",
    bericht: "Prüfbericht",
    sha: "SHA-256 des Archivs",
    zurueckgezogen: (wann: string) => `zurückgezogen am ${wann}`,
  },
  en: {
    uebersicht: "Overview",
    register: "Registry",
    titel: "My packages in the registry",
    a: "You publish from a report: a package check with ",
    b: ", not blocked, SPDX licence. Name and version are taken from ",
    c: "; the namespace must belong to you (",
    namespaces: "Namespaces",
    d: "). Every version is signed and cannot be changed afterwards, only withdrawn.",
    leer: "No packages published yet.",
    bericht: "Report",
    sha: "SHA-256 of the archive",
    zurueckgezogen: (wann: string) => `withdrawn on ${wann}`,
  },
});
export const dynamic = "force-dynamic";

export default async function RegisterSeite() {
  const meine = await apiGet<PaketVersion[]>("/api/v1/register/meine");
  if (!meine.ok) redirect("/anmelden");
  const pakete = new Map<string, PaketVersion[]>();
  const sprache = await aktuelleSprache();
  const t = TEXT[sprache];
  for (const v of meine.data) pakete.set(v.paket, [...(pakete.get(v.paket) ?? []), v]);
  return (
    <div className="flex flex-col gap-4">
      <Brotkrumen pfad={[{ text: t.uebersicht, href: "/" }, { text: t.register }]} sprache={sprache} />
      <h1 className="font-display text-3xl font-bold">{t.titel}</h1>
      <p className="max-w-3xl text-sm text-muted">
        {t.a}
        <span className="font-mono">luibui.json</span>
        {t.b}
        <span className="font-mono">luibui.json</span>
        {t.c}
        <Link href="/konto#namespaces" className="text-petrol underline">
          {t.namespaces}
        </Link>
        {t.d}
      </p>
      {pakete.size === 0 ? (
        <p className="rounded-[14px] border border-linie bg-surface p-6 text-ink-2">{t.leer}</p>
      ) : (
        [...pakete.entries()].map(([paket, versionen]) => (
          <section key={paket} className="flex flex-col gap-3 rounded-[14px] border border-linie bg-surface p-6">
            <h2 className="font-mono text-lg font-bold">{paket}</h2>
            <ul className="flex flex-col divide-y divide-linie text-sm">
              {versionen.map((v) => (
                <li key={v.id} className="flex flex-wrap items-center gap-x-4 gap-y-1 py-2">
                  <span className="font-mono font-semibold">{v.version}</span>
                  <span className="text-muted">{datumZeit(v.veroeffentlicht_am, sprache)}</span>
                  <Link href={`/pruefungen/${encodeURIComponent(v.scan_id)}`} className="text-petrol underline">
                    {t.bericht}
                  </Link>
                  <span className="break-all font-mono text-xs text-muted" title={t.sha}>
                    {v.archiv_sha256.slice(0, 16)}…
                  </span>
                  <span className="ml-auto">
                    {v.zurueckgezogen_am ? (
                      <span className="text-muted">{t.zurueckgezogen(datumZeit(v.zurueckgezogen_am, sprache))}</span>
                    ) : (
                      <Zurueckziehen id={v.id} version={v.version} />
                    )}
                  </span>
                </li>
              ))}
            </ul>
          </section>
        ))
      )}
    </div>
  );
}
