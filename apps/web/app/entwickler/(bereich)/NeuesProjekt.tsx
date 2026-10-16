"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

import { Feld, Knopf, Meldung } from "@/components/app/Formular";
import { zahlungNoetig } from "@/components/app/Aufladen";
import { senden } from "@/lib/client-api";
import { useSprache } from "@/lib/i18n/Kontext";
import { zweisprachig } from "@/lib/i18n/sprache";

const TEXT = zweisprachig({
  de: {
    neu: "Neues Projekt",
    platzhalter: "z. B. wetter-skill",
    typ: "Typ",
    typen: [
      ["skill", "Skill"],
      ["mcp-server", "MCP-Server"],
      ["plugin", "Plugin"],
      ["tool", "Tool"],
      ["einzeldatei", "Einzeldatei"],
    ] as [string, string][],
    quelle: "Quelle",
    quellen: [
      ["datei", "Datei(en)"],
      ["auswahl", "Ordner"],
      ["zip", "Archiv (ZIP, tar)"],
      ["text", "Eingefügter Text"],
      ["git", "Git-Repository"],
    ] as [string, string][],
    anlegen: "Anlegen",
    repo: "Adresse des Repositorys",
    repoPlatzhalter: "https://github.com/besitzer/repository",
    loeschen: "Dateien nach der Prüfung löschen (nur der Bericht bleibt)",
  },
  en: {
    neu: "New project",
    platzhalter: "e.g. weather-skill",
    typ: "Type",
    typen: [
      ["skill", "Skill"],
      ["mcp-server", "MCP server"],
      ["plugin", "Plugin"],
      ["tool", "Tool"],
      ["einzeldatei", "Single file"],
    ],
    quelle: "Source",
    quellen: [
      ["datei", "File(s)"],
      ["auswahl", "Folder"],
      ["zip", "Archive (ZIP, tar)"],
      ["text", "Pasted text"],
      ["git", "Git repository"],
    ],
    anlegen: "Create",
    repo: "Address of the repository",
    repoPlatzhalter: "https://github.com/owner/repository",
    loeschen: "Delete files after the check (only the report is kept)",
  },
});


const AUSWAHL = "rounded-lg border border-linie bg-surface px-3 py-2 text-base";

export function NeuesProjekt() {
  const router = useRouter();
  const t = TEXT[useSprache()];
  const [fehler, setFehler] = useState<string | null>(null);
  const [quelle, setQuelle] = useState<string>("datei");
  return (
    <form method="post"
      id="neu"
      className="grid gap-4 rounded-[14px] border border-linie bg-surface p-6 sm:grid-cols-[1fr_auto_auto_auto] sm:items-end"
      onSubmit={async (e) => {
        e.preventDefault();
        const form = e.currentTarget;
        const f = new FormData(form);
        const r = await senden<{ id: string }>("/projects", "POST", {
          name: f.get("name"),
          typ: f.get("typ"),
          quelle,
          git_url: quelle === "git" ? f.get("git_url") : null,
          nach_pruefung_loeschen: f.get("loeschen") === "on",
        });
        if (zahlungNoetig(r)) return;
        if (!r.ok) return setFehler(r.fehler.text);
        router.push(`/projekte/${r.data.id}`);
        router.refresh(); // the project list in the explorer column
      }}
    >
      <Feld label={t.neu} name="name" placeholder={t.platzhalter} maxLength={200} required />
      <label className="flex flex-col gap-1 text-sm">
        <span className="font-semibold">{t.typ}</span>
        <select name="typ" className={AUSWAHL}>
          {t.typen.map(([wert, text]) => (
            <option key={wert} value={wert}>
              {text}
            </option>
          ))}
        </select>
      </label>
      <label className="flex flex-col gap-1 text-sm">
        <span className="font-semibold">{t.quelle}</span>
        <select name="quelle" value={quelle} onChange={(e) => setQuelle(e.target.value)} className={AUSWAHL}>
          {t.quellen.map(([wert, text]) => (
            <option key={wert} value={wert}>
              {text}
            </option>
          ))}
        </select>
      </label>
      <Knopf>{t.anlegen}</Knopf>
      {quelle === "git" ? (
        <div className="sm:col-span-4">
          <Feld
            label={t.repo}
            name="git_url"
            type="url"
            placeholder={t.repoPlatzhalter}
            maxLength={500}
            required
          />
        </div>
      ) : null}
      <label className="flex items-center gap-2 text-sm sm:col-span-4">
        <input type="checkbox" name="loeschen" /> {t.loeschen}
      </label>
      <div className="sm:col-span-4">
        <Meldung text={fehler} />
      </div>
    </form>
  );
}
