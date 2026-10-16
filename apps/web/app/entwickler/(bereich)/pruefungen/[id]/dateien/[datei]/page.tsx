import { notFound, redirect } from "next/navigation";

import { Brotkrumen } from "@/components/app/Brotkrumen";
import { Dateiansicht } from "@/components/app/Dateiansicht";
import { aktuelleSprache, seitenTitel } from "@/lib/i18n/server";
import { apiGet } from "@/lib/server-api";
import type { DateiAnsicht } from "@/lib/types";

export const generateMetadata = () => seitenTitel("Datei", "File");
export const dynamic = "force-dynamic";

export default async function DateiSeite({ params }: { params: Promise<{ id: string; datei: string }> }) {
  const { id, datei } = await params;
  const sid = encodeURIComponent(id);
  const fid = encodeURIComponent(datei);
  const ansicht = await apiGet<DateiAnsicht>(`/api/v1/scans/${sid}/dateien/${fid}`);
  const sprache = await aktuelleSprache();
  const en = sprache === "en";
  if (!ansicht.ok) {
    if (ansicht.status === 401) redirect("/anmelden");
    if (ansicht.status === 413)
      return (
        <p className="rounded-[14px] border border-linie bg-surface p-6">
          {en ? "Files over 50 MB cannot be opened here." : "Dateien über 50 MB lassen sich hier nicht öffnen."}
        </p>
      );
    notFound();
  }
  return (
    <div className="flex flex-col gap-4">
      <Brotkrumen
        pfad={[
          { text: en ? "Overview" : "Übersicht", href: "/" },
          { text: en ? "Check" : "Prüfung", href: `/pruefungen/${sid}` },
          { text: en ? "Files" : "Dateien", href: `/pruefungen/${sid}/dateien` },
          { text: ansicht.data.path },
        ]}
        sprache={sprache}
      />
      <Dateiansicht
        datei={ansicht.data}
        download={`/api/v1/scans/${sid}/dateien/${fid}/download`}
        sprache={sprache}
      />
    </div>
  );
}
