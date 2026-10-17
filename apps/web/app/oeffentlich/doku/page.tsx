import type { Metadata } from "next";
import Link from "next/link";

import { appUrl } from "@/lib/hosts";
import { aktuelleSprache } from "@/lib/i18n/server";
import { zweisprachig } from "@/lib/i18n/sprache";

const TEXT = zweisprachig({
  de: {
    metaTitel: "Doku – luibui",
    beschreibung:
      "Erste Schritte mit luibui: Schnellscan, Registrierung, Hochladen, den Prüfbericht lesen, Befunde bearbeiten und das Manifest luibui.json.",
    titel: "Doku",
    einleitungVor: "Alles, was du für deine erste Prüfung brauchst. Wie wir prüfen und bewerten, steht unter ",
    soPruefenWir: "So prüfen wir",
    inhalt: "Inhalt dieser Seite",
    abschnitte: [
      "Schnellscan",
      "Registrieren und erstes Projekt",
      "Den Bericht lesen",
      "Befunde bearbeiten und vergleichen",
      "Das Manifest luibui.json",
    ],
    schnellVor: "Auf der ",
    startseite: "Startseite",
    schnellNach:
      " eine Datei oder ein ZIP bis 2 MB hochladen oder die Adresse eines öffentlichen Repositorys eingeben. Nach wenigen Sekunden steht der Bericht da, 7 Tage lang unter seinem Link. Der Schnellscan prüft Dateien, Inhalte, Secrets und Abhängigkeiten, nicht den Code und nicht die DSGVO, und gilt ausdrücklich ohne Gewähr. Gespeichert wird nichts außer dem Bericht.",
    startVor: "Nach der ",
    registrierung: "Registrierung",
    startNach:
      " und der Bestätigung deiner E-Mail-Adresse hast du ein Projekt und drei Prüfungen frei. Weitere Prüfungen gibt es als Guthaben: 10 für 4,90 € oder 25 für 9,90 €, kein Abo.",
    projekt: "Ein Projekt ist ein Skill, Plugin, Tool oder MCP-Server. Lege es an und lade eine Version hoch:",
    eingaben: [
      ["Einzelne Datei", "bis 10 MB"],
      ["Mehrere Dateien oder ein Ordner", "bis 1.000 Dateien und 50 MB zusammen"],
      ["ZIP- oder tar-Archiv", "bis 50 MB gepackt, 200 MB entpackt, 10.000 Dateien"],
      ["Eingefügter Text", "bis 200 KB, etwa eine SKILL.md"],
      ["Git-Repository", "öffentlich, von GitHub, GitLab oder Codeberg"],
    ] as [string, string][],
    archive:
      "Archive werden nur gelesen, nie ausgeführt. Symbolische Links, absolute Pfade und Pfade mit „..“ werden abgelehnt. Für eine einzelne Datei ohne Projekt gibt es auf der Übersicht „Schnell prüfen, ohne Projekt“.",
    bericht:
      "Oben stehen die Ampeln für Sicherheit und DSGVO, die Gesamtbewertung und die Note von 0 bis 100. Darunter die Befunde, die schwersten zuerst. Jeder Befund nennt die Datei, die Zeile, einen kurzen Beleg (Zugangsdaten gekürzt), eine Erklärung, einen Vorschlag zum Beheben und einen fertigen Prompt für deinen Coding-Agent. Ganz unten steht, was geprüft wurde und was nicht.",
    herunterladen: "Herunterladen kannst du den Bericht als:",
    downloads: [
      ["PDF", "als Standard oder mit allen Details, zum Weitergeben oder Ablegen."],
      ["CSV", "eine Zeile je Befund, für Excel und LibreOffice."],
      ["JSON", "der vollständige Bericht zum Weiterverarbeiten."],
      ["SARIF", "für GitHub Code Scanning und andere Werkzeuge; akzeptierte Befunde sind als unterdrückt markiert."],
    ] as [string, string][],
    teilen: "Über „Teilen“ erzeugst du einen Link, den du jederzeit wieder zurückziehen kannst. Er gilt 90 Tage, wenn du keine andere Dauer wählst.",
    sprachhinweis: "",
    befunde1:
      "Einen Befund kannst du mit Begründung akzeptieren, etwa weil das Verhalten gewollt ist, oder bestreiten, wenn du ihn für einen Fehlalarm hältst. Bestrittene Befunde sieht sich die Moderation an. Ist ein Befund in einer neuen Version mit gleichem Prüfumfang verschwunden, steht er automatisch auf „behoben“. Ampel und Note bleiben davon unberührt.",
    befunde2:
      "Ab der zweiten Prüfung zeigt die Projektseite den Verlauf von Note und Befunden. Zwei Prüfungen lassen sich vergleichen: neue, behobene und unveränderte Befunde.",
    manifestVor: "Mit einer Datei ",
    manifestNach:
      " im Hauptordner sagst du, was dein Paket darf und mit wem es spricht. Nur dann wird die DSGVO-Ampel vergeben, und wir prüfen, ob Code und Angaben zusammenpassen: Spricht der Code einen Dienst an, der nicht im Manifest steht, ist das ein Befund.",
    typ: ": skill, mcp-server, plugin oder tool.",
    lizenz: ": ein SPDX-Ausdruck wie MIT oder Apache-2.0.",
    endpunkteVor: ": alle Hosts, mit denen das Paket spricht, mit Zweck, Land und den übermittelten Daten. Leer, wenn ",
    endpunkteNach: " false ist.",
    repoVor:
      " (optional): das öffentliche Git-Repository auf GitHub, Codeberg oder GitLab. Beim Veröffentlichen im Register gleicht luibui das Paket mit dem Tag der Version ab (",
    oder: " oder ",
    repoNach: ") und zeigt das Ergebnis auf der Paketseite. Abweichungen werden markiert, nicht gesperrt.",
    manifestSprache: "",
  },
  en: {
    metaTitel: "Docs – luibui",
    beschreibung:
      "Getting started with luibui: quick scan, signing up, uploading, reading the report, working with findings and the luibui.json manifest.",
    titel: "Docs",
    einleitungVor: "Everything you need for your first check. How we check and rate is described under ",
    soPruefenWir: "How we check",
    inhalt: "Contents of this page",
    abschnitte: [
      "Quick scan",
      "Sign up and first project",
      "Reading the report",
      "Working with and comparing findings",
      "The luibui.json manifest",
    ],
    schnellVor: "On the ",
    startseite: "home page",
    schnellNach:
      ", upload a file or a ZIP up to 2 MB, or enter the address of a public repository. After a few seconds the report is ready and stays available at its link for 7 days. The quick scan checks files, content, secrets and dependencies, not the code and not GDPR, and is expressly without warranty. Nothing is stored except the report.",
    startVor: "After ",
    registrierung: "signing up",
    startNach:
      " and confirming your email address, you have one project and three checks for free. Further checks are available as credit: 10 for €4.90 or 25 for €9.90, no subscription.",
    projekt: "A project is a skill, plugin, tool or MCP server. Create it and upload a version:",
    eingaben: [
      ["Single file", "up to 10 MB"],
      ["Several files or a folder", "up to 1,000 files and 50 MB in total"],
      ["ZIP or tar archive", "up to 50 MB packed, 200 MB unpacked, 10,000 files"],
      ["Pasted text", "up to 200 KB, such as a SKILL.md"],
      ["Git repository", "public, from GitHub, GitLab or Codeberg"],
    ],
    archive:
      "Archives are only read, never executed. Symbolic links, absolute paths and paths containing “..” are rejected. For a single file without a project, the overview offers “Quick check without a project”.",
    bericht:
      "At the top are the traffic lights for security and GDPR, the overall rating and the score from 0 to 100. Below them are the findings, most severe first. Every finding names the file, the line, a short piece of evidence (credentials shortened), an explanation, a suggested fix and a ready-made prompt for your coding agent. At the very bottom you see what was checked and what was not.",
    herunterladen: "You can download the report as:",
    downloads: [
      ["PDF", "standard or with all details, for passing on or filing."],
      ["CSV", "one row per finding, for Excel and LibreOffice."],
      ["JSON", "the complete report for further processing."],
      ["SARIF", "for GitHub code scanning and other tools; accepted findings are marked as suppressed."],
    ],
    teilen: "With “Share” you create a link that you can revoke at any time. It works for 90 days unless you choose another span.",
    sprachhinweis:
      "Finding texts and the downloads are generated by the scan engine and are in German, also when the interface is in English.",
    befunde1:
      "You can accept a finding with a reason, for example because the behaviour is intended, or dispute it if you consider it a false alarm. Disputed findings are reviewed by moderation. If a finding no longer appears in a new version with the same check scope, it is automatically set to “fixed”. The traffic light and score are not affected.",
    befunde2:
      "From the second check onwards, the project page shows the history of score and findings. Two checks can be compared: new, fixed and unchanged findings.",
    manifestVor: "With a file ",
    manifestNach:
      " in the root folder you state what your package may do and whom it talks to. Only then is the GDPR light given, and we check whether code and declarations match: if the code contacts a service that is not in the manifest, that is a finding.",
    typ: ": skill, mcp-server, plugin or tool.",
    lizenz: ": an SPDX expression such as MIT or Apache-2.0.",
    endpunkteVor: ": every host the package talks to, with purpose, country and the data transferred. Empty if ",
    endpunkteNach: " is false.",
    repoVor:
      " (optional): the public Git repository on GitHub, Codeberg or GitLab. When publishing in the registry, luibui compares the package with the version's tag (",
    oder: " or ",
    repoNach: ") and shows the result on the package page. Differences are marked, not blocked.",
    manifestSprache: "The manifest's field names are German and stay as they are.",
  },
});

export async function generateMetadata(): Promise<Metadata> {
  const t = TEXT[await aktuelleSprache()];
  return { title: t.metaTitel, description: t.beschreibung, alternates: { canonical: "/doku" } };
}

const MANIFEST = `{
  "schema_version": "1",
  "name": "beispiel/wetter-skill",
  "version": "1.0.0",
  "typ": "skill",
  "beschreibung": "Zeigt die Wettervorhersage für einen Ort.",
  "lizenz": "MIT",
  "einstieg": "SKILL.md",
  "rechte": {
    "netzwerk": true,
    "dateien": { "lesen": [], "schreiben": [] },
    "shell": false,
    "zugangsdaten": false,
    "umgebungsvariablen": []
  },
  "endpunkte": [
    {
      "host": "api.wetter.example",
      "zweck": "Vorhersage abrufen",
      "land": "DE",
      "datenkategorien": ["nutzereingaben", "standortdaten"],
      "rechtsgrundlage": "keine_uebermittlung"
    }
  ],
  "datenkategorien": ["nutzereingaben", "standortdaten"],
  "speicherung": { "lokal": false, "dauer": "keine" }
}`;

const H2 = "font-display text-2xl font-bold";
const LINK = "font-medium text-petrol underline underline-offset-2 hover:text-petrol-dunkel";

const ANKER = ["schnellscan", "start", "bericht", "befunde", "manifest"];

export default async function Doku() {
  const registrieren = await appUrl("/registrieren");
  const t = TEXT[await aktuelleSprache()];
  const ueberschrift = (i: number) => `${i + 1}. ${t.abschnitte[i]}`;
  return (
    <article className="flex max-w-3xl flex-col gap-6 pt-6">
      <h1 className="font-display text-4xl font-bold">{t.titel}</h1>
      <p className="text-lg text-ink-2">
        {t.einleitungVor}
        <Link href="/so-pruefen-wir" className={LINK}>
          {t.soPruefenWir}
        </Link>
        .
      </p>
      <nav aria-label={t.inhalt}>
        <ol className="list-decimal pl-6 text-ink-2">
          {ANKER.map((anker, i) => (
            <li key={anker}>
              <a href={`#${anker}`} className={LINK}>
                {t.abschnitte[i]}
              </a>
            </li>
          ))}
        </ol>
      </nav>

      <section aria-labelledby="schnellscan" className="flex flex-col gap-3">
        <h2 id="schnellscan" className={H2}>
          {ueberschrift(0)}
        </h2>
        <p className="text-ink-2">
          {t.schnellVor}
          <Link href="/" className={LINK}>
            {t.startseite}
          </Link>
          {t.schnellNach}
        </p>
      </section>

      <section aria-labelledby="start" className="flex flex-col gap-3">
        <h2 id="start" className={H2}>
          {ueberschrift(1)}
        </h2>
        <p className="text-ink-2">
          {t.startVor}
          <a href={registrieren} className={LINK}>
            {t.registrierung}
          </a>
          {t.startNach}
        </p>
        <p className="text-ink-2">{t.projekt}</p>
        <ul className="flex flex-col divide-y divide-linie rounded-[14px] border border-linie bg-surface">
          {t.eingaben.map(([art, grenze]) => (
            <li key={art} className="flex flex-wrap justify-between gap-x-4 gap-y-1 px-5 py-3 text-sm">
              <span className="font-medium">{art}</span>
              <span className="text-ink-2">{grenze}</span>
            </li>
          ))}
        </ul>
        <p className="text-ink-2">{t.archive}</p>
      </section>

      <section aria-labelledby="bericht" className="flex flex-col gap-3">
        <h2 id="bericht" className={H2}>
          {ueberschrift(2)}
        </h2>
        <p className="text-ink-2">{t.bericht}</p>
        <p className="text-ink-2">{t.herunterladen}</p>
        <ul className="list-disc pl-6 text-ink-2">
          {t.downloads.map(([format, text]) => (
            <li key={format}>
              <span className="font-medium text-ink">{format}</span> {text}
            </li>
          ))}
        </ul>
        <p className="text-ink-2">{t.teilen}</p>
        {t.sprachhinweis ? <p className="text-sm text-muted">{t.sprachhinweis}</p> : null}
      </section>

      <section aria-labelledby="befunde" className="flex flex-col gap-3">
        <h2 id="befunde" className={H2}>
          {ueberschrift(3)}
        </h2>
        <p className="text-ink-2">{t.befunde1}</p>
        <p className="text-ink-2">{t.befunde2}</p>
      </section>

      <section aria-labelledby="manifest" className="flex flex-col gap-3">
        <h2 id="manifest" className={H2}>
          {ueberschrift(4)}
        </h2>
        <p className="text-ink-2">
          {t.manifestVor}
          <code className="font-mono text-sm">luibui.json</code>
          {t.manifestNach}
        </p>
        {t.manifestSprache ? <p className="text-sm text-muted">{t.manifestSprache}</p> : null}
        <pre
          lang="de"
          className="overflow-x-auto rounded-[14px] border border-linie bg-flaeche-2 p-5 font-mono text-[13px] leading-[1.55]"
        >
          {MANIFEST}
        </pre>
        <ul className="list-disc pl-6 text-ink-2">
          <li>
            <span className="font-medium text-ink">typ</span>
            {t.typ}
          </li>
          <li>
            <span className="font-medium text-ink">lizenz</span>
            {t.lizenz}
          </li>
          <li>
            <span className="font-medium text-ink">endpunkte</span>
            {t.endpunkteVor}
            <span className="font-mono text-sm">netzwerk</span>
            {t.endpunkteNach}
          </li>
          <li>
            <span className="font-medium text-ink">repository</span>
            {t.repoVor}
            <span className="font-mono text-sm">v1.2.0</span>
            {t.oder}
            <span className="font-mono text-sm">1.2.0</span>
            {t.repoNach}
          </li>
        </ul>
      </section>
    </article>
  );
}
