"use client";

import { useState } from "react";

import { Kopieren } from "@/components/Kopieren";
import { Meldung } from "@/components/app/Formular";
import { ciWorkflow } from "@/lib/ci";
import { senden } from "@/lib/client-api";
import { useSprache } from "@/lib/i18n/Kontext";
import { zweisprachig } from "@/lib/i18n/sprache";

const TEXT = zweisprachig({
  de: {
    titel: "In der CI prüfen",
    text: "Die GitHub Action lädt das Paket bei jedem Push hoch, wartet auf den Bericht, legt die Befunde als SARIF in GitHub Code Scanning ab und lässt den Lauf ab der gewählten Ampel fehlschlagen. Sie braucht einen Projekt-Token: Er darf nur Prüfungen dieses Projekts starten und lesen. Jede Prüfung kostet wie eine manuelle.",
    secretVor: "Jetzt als Repository-Secret ",
    secretNach:
      " eintragen (Settings → Secrets and variables → Actions). Der Token wird nur einmal angezeigt und gilt ein Jahr.",
    tokenKopieren: "Token kopieren",
    erzeugen: "Projekt-Token erzeugen",
    workflowVor: "Workflow als ",
    workflowMitte: " anlegen; ",
    workflowNach: " ist der Ordner des Pakets. Geprüft werden nur eingecheckte Dateien.",
    workflowKopieren: "Workflow kopieren",
    widerrufen: "Projekt-Tokens widerrufst du im Konto unter API-Tokens.",
  },
  en: {
    titel: "Check in CI",
    text: "The GitHub Action uploads the package on every push, waits for the report, stores the findings as SARIF in GitHub code scanning and fails the run from the traffic light you choose. It needs a project token: it may only start and read checks of this project. Each check costs the same as a manual one.",
    secretVor: "Now add it as the repository secret ",
    secretNach:
      " (Settings → Secrets and variables → Actions). The token is shown only once and is valid for one year.",
    tokenKopieren: "Copy token",
    erzeugen: "Create project token",
    workflowVor: "Create the workflow as ",
    workflowMitte: "; ",
    workflowNach: " is the package's folder. Only committed files are checked.",
    workflowKopieren: "Copy workflow",
    widerrufen: "You revoke project tokens in your account under API tokens.",
  },
});

/** CI (S5-5): a project token and the GitHub Actions workflow that uses it. */
export function CiAnbindung({ projektId, projektName }: { projektId: string; projektName: string }) {
  const t = TEXT[useSprache()];
  const [token, setToken] = useState<string | null>(null);
  const [fehler, setFehler] = useState<string | null>(null);
  const yml = ciWorkflow(projektId);
  return (
    <section aria-labelledby="ci" className="flex flex-col gap-3 rounded-[14px] border border-linie bg-surface p-6">
      <h2 id="ci" className="font-display text-xl font-bold">
        {t.titel}
      </h2>
      <p className="text-sm text-muted">
        {t.text}
      </p>
      {token ? (
        <div className="flex flex-col gap-2 rounded-lg bg-gelb-bg p-4 text-sm" role="status">
          <p className="font-semibold text-gelb">
            {t.secretVor}
            <span className="font-mono">LUIBUI_TOKEN</span>
            {t.secretNach}
          </p>
          <p className="break-all font-mono">{token}</p>
          <div>
            <Kopieren text={token} label={t.tokenKopieren} />
          </div>
        </div>
      ) : null}
      <Meldung text={fehler} />
      <button
        type="button"
        className="inline-flex h-10 w-fit items-center rounded-[10px] bg-petrol px-4 text-sm font-semibold text-white hover:bg-petrol-dunkel"
        onClick={async () => {
          setFehler(null);
          const r = await senden<{ token: string }>("/tokens", "POST", {
            name: `CI ${projektName}`.slice(0, 100),
            project_id: projektId,
            gueltig_tage: 365,
          });
          if (r.ok) setToken(r.data.token);
          else setFehler(r.fehler.text);
        }}
      >
        {t.erzeugen}
      </button>
      <p className="text-sm text-ink-2">
        {t.workflowVor}
        <span className="font-mono">.github/workflows/luibui.yml</span>
        {t.workflowMitte}
        <span className="font-mono">pfad</span>
        {t.workflowNach}
      </p>
      <pre className="overflow-x-auto rounded-[14px] border border-linie bg-flaeche-2 p-4 font-mono text-xs">{yml}</pre>
      <div>
        <Kopieren text={yml} label={t.workflowKopieren} />
      </div>
      <p className="text-xs text-muted">{t.widerrufen}</p>
    </section>
  );
}
