import type { Metadata } from "next";

import { Ampel } from "@/components/Ampel";
import { appUrl } from "@/lib/hosts";
import { aktuelleSprache } from "@/lib/i18n/server";
import { zweisprachig } from "@/lib/i18n/sprache";

import { Beispielbericht } from "./Beispielbericht";
import { Schnellscan } from "./Schnellscan";

const TEXT = zweisprachig({
  de: {
    beschreibung:
      "luibui prüft KI-Skills, Plugins, Tools und MCP-Server auf Sicherheit und Datenschutz: Schnellscan kostenlos, Bericht mit zwei Ampeln, Note und Hinweisen zum Beheben. Gehostet in Deutschland.",
    schritte: [
      ["Hochladen", "Datei, Ordner, ZIP- oder tar-Archiv, Text oder ein Git-Repository. Jede Eingabe gilt als feindlich und wird nur gelesen."],
      ["Prüfen", "Versteckte Anweisungen, automatisch startende Befehle, Secrets, Abhängigkeiten mit bekannten Lücken und mehr."],
      ["Beheben", "Jeder Befund mit Datei, Zeile, Beleg und einem fertigen Prompt für deinen Coding-Agent."],
    ] as [string, string][],
    zahlen: [
      ["36,8 %", "der untersuchten Skills mit mindestens einer Sicherheitslücke"],
      ["13,4 %", "mit einer kritischen Lücke – mehr als jeder achte"],
      ["82 %", "der untersuchten MCP-Server mit Dateizugriffen, die für Zugriff außerhalb des erlaubten Bereichs anfällig sind"],
    ] as [string, string][],
    kis: ["Claude", "ChatGPT", "Gemini", "Mistral", "Open WebUI", "MCP-Clients"],
    arten: [
      ["Skills", ["Versteckte Anweisungen, auch kodiert", "Unsichtbare Unicode-Zeichen", "Links, über die Daten abfließen"]],
      ["Plugins", ["Hooks, die Befehle automatisch starten", "Zu weit gefasste Werkzeugrechte", "Programmdateien ohne Quellcode"]],
      ["Tools", ["Zugangsdaten und Schlüsseldateien", "Abhängigkeiten mit bekannten Lücken", "Modelldateien, die beim Laden Code ausführen"]],
      ["MCP-Server", ["Startbefehle, die ungeprüft Pakete nachladen", "Unsichtbare Zeichen in Tool-Beschreibungen", "Namensverwechslungen bei Paketen"]],
    ] as [string, string[]][],
    ampeln: [
      ["gruen", "Keine bekannten Befunde. Heißt nicht „sicher“, sondern: Wir haben nichts gefunden."],
      ["gelb", "Etwas sollte geprüft werden, oder nicht alle Prüfungen konnten laufen."],
      ["rot", "Mindestens ein ernster Befund."],
      ["gesperrt", "Ein kritischer Befund aus der Sperrliste, etwa versteckte Anweisungen oder echte Zugangsdaten."],
    ] as [string, string][],
    chips: ["Schnellscan kostenlos", "Gratis starten", "Gehostet in Deutschland"],
    kurz: "Kurz gesagt",
    titelVor: "Prüfen, bevor man ",
    titelAkzent: "installiert.",
    einleitung:
      "luibui prüft KI-Skills, Plugins, Tools und MCP-Server auf Sicherheit und Datenschutz. Du bekommst einen Bericht mit zwei Ampeln, einer Note und konkreten Hinweisen zum Beheben.",
    cta: "Kostenlos registrieren und gründlich prüfen",
    lage: "Mehr als jeder dritte KI-Skill hat eine Sicherheitslücke.",
    lageText:
      "Skills und Plugins sehen harmlos aus und laufen mit Zugriff auf deine Chats, Dateien und Zugangsdaten. luibui prüft sie, bevor du sie installierst.",
    umfang: "Was luibui prüft",
    fuer: "Erweiterungen für diese KI-Anwendungen:",
    beispiele: "Einige Beispiele:",
    ablauf: "In drei Schritten",
    ampel: "Was die Ampel bedeutet",
    ampelHinweis: "Die Ampel ist ein automatischer Hinweis, keine Zertifizierung.",
    gruendlich: "Gründlich prüfen im Entwicklerbereich",
    gruendlichText:
      "Im Entwicklerbereich prüfst du Dateien, Ordner, ZIP- oder tar-Archive, eingefügten Text oder Git-Repositories. Projekte, Berichte und Verlauf liegen in deinem privaten Bereich und sind nur für dich sichtbar.",
    preise: "Gratis: ein Projekt und drei Prüfungen. Danach Guthaben ab 4,90 € für 10 Prüfungen, kein Abo.",
    registrieren: "Kostenlos registrieren",
    anmelden: "Anmelden",
  },
  en: {
    beschreibung:
      "luibui checks AI skills, plugins, tools and MCP servers for security and data protection: free quick scan, a report with two traffic lights, a score and guidance on fixing. Hosted in Germany.",
    schritte: [
      ["Upload", "A file, a folder, a ZIP or tar archive, text or a Git repository. Every input is treated as hostile and is only read."],
      ["Check", "Hidden instructions, commands that start automatically, secrets, dependencies with known vulnerabilities and more."],
      ["Fix", "Every finding with file, line, evidence and a ready-made prompt for your coding agent."],
    ],
    zahlen: [
      ["36.8 %", "of the skills studied have at least one security vulnerability"],
      ["13.4 %", "have a critical vulnerability – more than one in eight"],
      ["82 %", "of the MCP servers studied have file operations prone to access outside the permitted area"],
    ],
    kis: ["Claude", "ChatGPT", "Gemini", "Mistral", "Open WebUI", "MCP clients"],
    arten: [
      ["Skills", ["Hidden instructions, including encoded ones", "Invisible Unicode characters", "Links through which data leaks out"]],
      ["Plugins", ["Hooks that start commands automatically", "Overly broad tool permissions", "Binaries without source code"]],
      ["Tools", ["Credentials and key files", "Dependencies with known vulnerabilities", "Model files that run code when loaded"]],
      ["MCP servers", ["Start commands that fetch packages unchecked", "Invisible characters in tool descriptions", "Package name confusion"]],
    ],
    ampeln: [
      ["gruen", "No known findings. This does not mean “safe”, it means: we found nothing."],
      ["gelb", "Something should be reviewed, or not all checks could run."],
      ["rot", "At least one serious finding."],
      ["gesperrt", "A critical finding from the block list, such as hidden instructions or real credentials."],
    ],
    chips: ["Free quick scan", "Start for free", "Hosted in Germany"],
    kurz: "In short",
    titelVor: "Check before you ",
    titelAkzent: "install.",
    einleitung:
      "luibui checks AI skills, plugins, tools and MCP servers for security and data protection. You get a report with two traffic lights, a score and concrete guidance on fixing what it finds.",
    cta: "Sign up for free and run a thorough check",
    lage: "More than one in three AI skills has a security vulnerability.",
    lageText:
      "Skills and plugins look harmless and run with access to your chats, files and credentials. luibui checks them before you install them.",
    umfang: "What luibui checks",
    fuer: "Extensions for these AI applications:",
    beispiele: "Some examples:",
    ablauf: "In three steps",
    ampel: "What the traffic light means",
    ampelHinweis: "The traffic light is an automated indication, not a certification.",
    gruendlich: "Thorough checks in the developer area",
    gruendlichText:
      "In the developer area you check files, folders, ZIP or tar archives, pasted text or Git repositories. Projects, reports and history live in your private area and are visible only to you.",
    preise: "Free: one project and three checks. After that, credit from €4.90 for 10 checks, no subscription.",
    registrieren: "Sign up for free",
    anmelden: "Log in",
  },
});

export async function generateMetadata(): Promise<Metadata> {
  return { description: TEXT[await aktuelleSprache()].beschreibung, alternates: { canonical: "/" } };
}

const H2 = "font-display text-[32px] font-bold leading-[1.1] tracking-[-0.01em] sm:text-[40px]";

export default async function Startseite() {
  const anmelden = await appUrl("/anmelden");
  const registrieren = await appUrl("/registrieren");
  const sprache = await aktuelleSprache();
  const t = TEXT[sprache];
  return (
    <div className="flex flex-col gap-20 lg:gap-24">
      <section className="grid items-center gap-12 pt-12 lg:grid-cols-2 lg:gap-[72px] lg:pb-20 lg:pt-[88px]">
        <div className="flex flex-col gap-7">
          <ul className="flex flex-wrap gap-2" aria-label={t.kurz}>
            {t.chips.map((c) => (
              <li
                key={c}
                className="rounded-full border border-linie-stark px-3 py-1.5 text-[13px] font-medium text-chip-text"
              >
                {c}
              </li>
            ))}
          </ul>
          <h1 className="font-display text-[44px] font-bold leading-[1.02] tracking-[-0.01em] sm:text-6xl lg:text-[72px]">
            {t.titelVor}
            <span className="text-petrol">{t.titelAkzent}</span>
          </h1>
          <p className="max-w-[580px] text-[17px] leading-[1.6] text-ink-2 sm:text-[19px]">
            {t.einleitung}
          </p>
          <a
            href={registrieren}
            data-cta="hero"
            className="inline-flex min-h-15 items-center self-start rounded-xl bg-petrol px-[26px] py-3 text-base font-semibold text-white hover:bg-petrol-dunkel"
          >
            {t.cta}
          </a>
        </div>
        <Schnellscan />
      </section>

      <section aria-labelledby="lage" className="rounded-[18px] bg-band p-6 sm:p-10 lg:p-14">
        <h2 id="lage" className={`max-w-3xl ${H2}`}>
          {t.lage}
        </h2>
        <dl className="mt-9 grid gap-5 md:grid-cols-3">
          {t.zahlen.map(([zahl, text]) => (
            <div key={zahl} className="flex flex-col gap-3 rounded-[14px] bg-surface p-7">
              <dt className="font-display text-[56px] font-bold leading-none tracking-[-0.01em] text-petrol lg:text-[64px]">
                {zahl}
              </dt>
              <dd className="text-[15px] leading-[1.55] text-ink-2">{text}</dd>
            </div>
          ))}
        </dl>
        <p className="mt-9 max-w-3xl text-[17px] leading-[1.6] text-ink-2">
          {t.lageText}
        </p>
      </section>

      <Beispielbericht registrieren={registrieren} sprache={sprache} />

      <section aria-labelledby="umfang" className="flex flex-col gap-7">
        <h2 id="umfang" className={H2}>
          {t.umfang}
        </h2>
        <div className="flex flex-col gap-4">
          <p className="max-w-3xl text-[17px] text-ink-2">{t.fuer}</p>
          <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
            {t.kis.map((ki) => (
              <li key={ki} className="rounded-xl border border-linie bg-flaeche-2 px-[18px] py-4 text-base font-semibold">
                {ki}
              </li>
            ))}
          </ul>
        </div>
        <p className="max-w-3xl text-[17px] text-ink-2">{t.beispiele}</p>
        <ul className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {t.arten.map(([art, beispiele]) => (
            <li key={art} className="flex flex-col gap-3.5 rounded-[14px] border border-linie bg-surface p-6">
              <h3 className="self-start rounded-md bg-tag px-[9px] py-[3px] text-[13px] font-medium">{art}</h3>
              <ul className="flex flex-col gap-2 text-[15px] leading-[1.55] text-ink-2">
                {beispiele.map((b) => (
                  <li key={b}>{b}</li>
                ))}
              </ul>
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="ablauf" className="flex flex-col gap-7">
        <h2 id="ablauf" className={H2}>
          {t.ablauf}
        </h2>
        <ol className="grid gap-5 md:grid-cols-3">
          {t.schritte.map(([titel, text], i) => (
            <li key={titel} className="flex flex-col gap-3.5 rounded-[14px] border border-linie bg-surface p-7">
              <div className="flex items-center gap-3">
                <span
                  aria-hidden="true"
                  className="flex size-[34px] shrink-0 items-center justify-center rounded-full bg-petrol font-semibold text-white"
                >
                  {i + 1}
                </span>
                <h3 className="text-xl font-semibold">{titel}</h3>
              </div>
              <p className="text-[15px] leading-[1.6] text-ink-2">{text}</p>
            </li>
          ))}
        </ol>
      </section>

      <div className="grid gap-6 lg:grid-cols-2">
        <section
          aria-labelledby="ampel"
          className="flex flex-col gap-5 rounded-[18px] border border-linie bg-surface p-7 sm:p-9"
        >
          <h2 id="ampel" className="font-display text-[28px] font-bold tracking-[-0.01em] sm:text-[32px]">
            {t.ampel}
          </h2>
          <ul className="flex flex-col gap-3.5">
            {t.ampeln.map(([wert, text]) => (
              <li key={wert} className="flex items-start gap-3.5">
                <span className="w-[104px] shrink-0">
                  <Ampel wert={wert} sprache={sprache} />
                </span>
                <p className="text-[15px] leading-[1.55] text-ink-2">{text}</p>
              </li>
            ))}
          </ul>
          <p className="text-[13px] text-muted">{t.ampelHinweis}</p>
        </section>

        <section
          aria-labelledby="gruendlich"
          className="flex flex-col gap-5 rounded-[18px] bg-petrol p-7 text-grund sm:p-9"
        >
          <h2 id="gruendlich" className="font-display text-[28px] font-bold tracking-[-0.01em] sm:text-[32px]">
            {t.gruendlich}
          </h2>
          <p className="text-base leading-[1.6] text-petrol-hell">
            {t.gruendlichText}
          </p>
          <p className="text-base leading-[1.6] text-petrol-hell">
            {t.preise}
          </p>
          <div className="mt-auto flex flex-wrap gap-3">
            <a
              href={registrieren}
              data-cta="unten"
              className="inline-flex h-12 items-center rounded-[10px] bg-grund px-[22px] text-[15px] font-semibold text-petrol hover:bg-surface focus-visible:outline-grund"
            >
              {t.registrieren}
            </a>
            <a
              href={anmelden}
              className="inline-flex h-12 items-center rounded-[10px] border border-grund/50 px-[22px] text-[15px] font-semibold text-grund hover:border-grund focus-visible:outline-grund"
            >
              {t.anmelden}
            </a>
          </div>
        </section>
      </div>
    </div>
  );
}
