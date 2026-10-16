import { redirect } from "next/navigation";

import { Brotkrumen } from "@/components/app/Brotkrumen";
import { aktuelleSprache } from "@/lib/i18n/server";
import { apiGet } from "@/lib/server-api";
import type { Projekt } from "@/lib/types";

import { NeuesProjekt } from "../NeuesProjekt";
import { ProjektListe } from "../ProjektListe";

export async function generateMetadata() {
  return { title: (await aktuelleSprache()) === "en" ? "Projects – luibui" : "Projekte – luibui" };
}
export const dynamic = "force-dynamic";

export default async function Projekte() {
  const projekte = await apiGet<Projekt[]>("/api/v1/projects");
  if (!projekte.ok && projekte.status === 401) redirect("/anmelden");
  const sprache = await aktuelleSprache();
  const en = sprache === "en";
  return (
    <div className="flex flex-col gap-6">
      <Brotkrumen
        pfad={[{ text: en ? "Overview" : "Übersicht", href: "/" }, { text: en ? "Projects" : "Projekte" }]}
        sprache={sprache}
      />
      <h1 className="font-display text-3xl font-bold">{en ? "Projects" : "Projekte"}</h1>
      <NeuesProjekt />
      <ProjektListe projekte={projekte.ok ? projekte.data : []} sprache={sprache} />
    </div>
  );
}
