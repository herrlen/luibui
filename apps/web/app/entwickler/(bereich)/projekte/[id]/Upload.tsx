"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

import { Ablage, type Eintrag, istArchiv } from "@/components/app/Ablage";
import { zahlungNoetig } from "@/components/app/Aufladen";
import { Knopf, Meldung } from "@/components/app/Formular";
import { BestaetigungSenden } from "@/components/app/KontoKnoepfe";
import { scanGestartet } from "@/lib/analytics";
import { senden } from "@/lib/client-api";
import { useSprache } from "@/lib/i18n/Kontext";
import { zweisprachig } from "@/lib/i18n/sprache";

type Art = "dateien" | "ordner" | "zip" | "text" | "git";
const TEXT = zweisprachig({
  de: {
    arten: [
      ["dateien", "Datei(en)"],
      ["ordner", "Ordner"],
      ["zip", "Archiv (ZIP, tar)"],
      ["text", "Text einfügen"],
      ["git", "Git-Repository"],
    ] as [Art, string][],
    nichtsGewaehlt: "Bitte zuerst Dateien, einen Ordner oder ein Archiv auswählen.",
    einArchiv: "Bitte genau ein ZIP- oder tar-Archiv auswählen.",
    titel: "Neue Version prüfen",
    artLabel: "Art der Eingabe",
    textPlatzhalter: "Inhalt der SKILL.md oder einer Tool-Beschreibung",
    textLabel: "Eingefügter Text",
    gitLabel: "Adresse des Repositorys",
    gitPlatzhalter: "https://github.com/besitzer/repository",
    grenzen:
      "Grenzen: Einzeldatei 10 MB, Auswahl 1.000 Dateien und 50 MB, Archiv 50 MB, Text 200 KB. Nichts aus dem Paket wird ausgeführt. Git: öffentliche Repositories auf GitHub, Codeberg oder GitLab.",
    laeuft: "Wird hochgeladen …",
    pruefen: "Prüfen",
  },
  en: {
    arten: [
      ["dateien", "File(s)"],
      ["ordner", "Folder"],
      ["zip", "Archive (ZIP, tar)"],
      ["text", "Paste text"],
      ["git", "Git repository"],
    ],
    nichtsGewaehlt: "Please choose files, a folder or an archive first.",
    einArchiv: "Please choose exactly one ZIP or tar archive.",
    titel: "Check a new version",
    artLabel: "Kind of input",
    textPlatzhalter: "Content of the SKILL.md or of a tool description",
    textLabel: "Pasted text",
    gitLabel: "Address of the repository",
    gitPlatzhalter: "https://github.com/owner/repository",
    grenzen:
      "Limits: single file 10 MB, selection 1,000 files and 50 MB, archive 50 MB, text 200 KB. Nothing from the package is executed. Git: public repositories on GitHub, Codeberg or GitLab.",
    laeuft: "Uploading …",
    pruefen: "Check",
  },
});

/** The source chosen when the project was created preselects the kind of input (S2-8). */
const ART_ZUR_QUELLE: Record<string, Art> = {
  datei: "dateien",
  auswahl: "ordner",
  zip: "zip",
  text: "text",
  git: "git",
};

export function Upload({ projektId, quelle, gitUrl }: { projektId: string; quelle: string; gitUrl: string | null }) {
  const router = useRouter();
  const t = TEXT[useSprache()];
  const [art, setArt] = useState<Art>(ART_ZUR_QUELLE[quelle] ?? "dateien");
  const [fehler, setFehler] = useState<string | null>(null);
  const [unbestaetigt, setUnbestaetigt] = useState(false);
  const [laeuft, setLaeuft] = useState(false);
  const [auswahl, setAuswahl] = useState<Eintrag[]>([]);

  async function absenden(form: HTMLFormElement) {
    const eingabe = new FormData(form);
    const daten = new FormData();
    const einzeln = auswahl.length === 1 && !auswahl[0].pfad.includes("/");
    if (art === "text") {
      daten.set("art", "text");
      daten.set("text", String(eingabe.get("text") ?? ""));
    } else if (art === "git") {
      daten.set("art", "git");
      daten.set("git_url", String(eingabe.get("git_url") ?? ""));
    } else {
      if (!auswahl.length) return setFehler(t.nichtsGewaehlt);
      if (einzeln && istArchiv(auswahl[0].pfad)) {
        // An archive is unpacked and checked as a package, also when chosen as "Datei(en)".
        daten.set("art", "zip");
        daten.append("dateien", auswahl[0].datei);
      } else if (art === "zip") {
        return setFehler(t.einArchiv);
      } else if (einzeln) {
        daten.set("art", "datei");
        daten.append("dateien", auswahl[0].datei);
      } else {
        daten.set("art", "auswahl");
        for (const e of auswahl) {
          daten.append("dateien", e.datei);
          daten.append("pfade", e.pfad);
        }
      }
    }
    setLaeuft(true);
    setFehler(null);
    setUnbestaetigt(false);
    const r = await senden<{ id: string }>(`/projects/${projektId}/scans`, "POST", daten);
    setLaeuft(false);
    if (zahlungNoetig(r)) return;
    if (!r.ok) setUnbestaetigt(r.fehler.code === "email_unbestaetigt");
    if (!r.ok) return setFehler(r.fehler.pfad ? `${r.fehler.text} (${r.fehler.pfad})` : r.fehler.text);
    scanGestartet(r.data.id, art === "git" ? "git" : "projekt-upload");
    router.push(`/pruefungen/${r.data.id}`);
  }

  return (
    <form method="post"
      className="flex flex-col gap-4 rounded-[14px] border border-linie bg-surface p-6"
      onSubmit={(e) => {
        e.preventDefault();
        void absenden(e.currentTarget);
      }}
    >
      <h2 className="font-display text-xl font-bold">{t.titel}</h2>
      <div role="radiogroup" aria-label={t.artLabel} className="flex flex-wrap gap-2">
        {t.arten.map(([wert, text]) => (
          <button
            key={wert}
            type="button"
            role="radio"
            aria-checked={art === wert}
            onClick={() => {
              setArt(wert);
              setAuswahl([]);
              setFehler(null);
            }}
            className={`rounded-full border px-3 py-1 text-sm ${
              art === wert ? "border-petrol bg-petrol text-white" : "border-linie bg-surface"
            }`}
          >
            {text}
          </button>
        ))}
      </div>
      {art === "text" ? (
        <textarea
          name="text"
          rows={10}
          maxLength={200_000}
          required
          placeholder={t.textPlatzhalter}
          aria-label={t.textLabel}
          className="rounded-xl border border-linie-stark bg-surface p-3 font-mono text-sm focus:border-petrol"
        />
      ) : art === "git" ? (
        <input
          name="git_url"
          type="url"
          required
          defaultValue={gitUrl ?? ""}
          placeholder={t.gitPlatzhalter}
          aria-label={t.gitLabel}
          className="h-12 rounded-xl border border-linie-stark bg-surface px-4 focus:border-petrol"
        />
      ) : (
        <Ablage modus={art} auswahl={auswahl} setAuswahl={setAuswahl} />
      )}
      <p className="text-xs text-muted">
        {t.grenzen}
      </p>
      <Meldung text={fehler} />
      {unbestaetigt ? <BestaetigungSenden /> : null}
      <div>
        <Knopf disabled={laeuft}>{laeuft ? t.laeuft : t.pruefen}</Knopf>
      </div>
    </form>
  );
}
