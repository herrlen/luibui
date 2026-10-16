import { redirect } from "next/navigation";

import { Brotkrumen } from "@/components/app/Brotkrumen";
import { aktuelleSprache, seitenTitel } from "@/lib/i18n/server";
import { apiGet } from "@/lib/server-api";
import type { Einzel } from "@/lib/types";

import { EinzelListe } from "../EinzelListe";
import { Einzelpruefung } from "../Einzelpruefung";

export const generateMetadata = () => seitenTitel("Einzelprüfungen", "Single checks");
export const dynamic = "force-dynamic";

export default async function Einzelpruefungen() {
  const einzel = await apiGet<Einzel[]>("/api/v1/scans");
  if (!einzel.ok && einzel.status === 401) redirect("/anmelden");
  const liste = einzel.ok ? einzel.data : [];
  const sprache = await aktuelleSprache();
  const en = sprache === "en";
  return (
    <div className="flex flex-col gap-6">
      <Brotkrumen
        pfad={[{ text: en ? "Overview" : "Übersicht", href: "/" }, { text: en ? "Single checks" : "Einzelprüfungen" }]}
        sprache={sprache}
      />
      <h1 className="font-display text-3xl font-bold">{en ? "Single checks" : "Einzelprüfungen"}</h1>
      <Einzelpruefung />
      {liste.length ? (
        <EinzelListe pruefungen={liste} sprache={sprache} />
      ) : (
        <p className="text-sm text-muted">{en ? "No single checks yet." : "Noch keine Einzelprüfung."}</p>
      )}
    </div>
  );
}
