import type { Metadata } from "next";

import { aktuelleSprache } from "@/lib/i18n/server";
import { zweisprachig } from "@/lib/i18n/sprache";

const TEXT = zweisprachig({
  de: {
    metaTitel: "So prüfen wir – luibui",
    beschreibung:
      "Wie luibui KI-Skills, Plugins und MCP-Server prüft: acht Prüfebenen, nichts wird ausgeführt, Ampeln und Note nach festen Regeln.",
    titel: "So prüfen wir",
    einleitung:
      "Jede Eingabe gilt als feindlich. Wir lesen und analysieren, führen aber nie etwas aus dem Paket aus: kein Installieren, kein Starten, kein Importieren. Die Prüfung läuft in einem Prozess ohne Internetzugang.",
    wasGeprueft: "Was geprüft wird",
    ebenen: [
      [
        "Dateien",
        "Automatisch startende Befehle (Hooks, Installationsskripte, Python-Startdateien, Dev Container), Programmdateien ohne Quellcode, getarnte Dateitypen, Modelldateien, die beim Laden Code ausführen, aktive Inhalte in PDF- und Office-Dateien, fremde Paketquellen und bekannte Schadsoftware.",
      ],
      [
        "Inhalte",
        "Unsichtbare Unicode-Zeichen, versteckter und kodierter Text, Anweisungen an das Sprachmodell wie Datenabfluss oder Geheimhaltung vor dem Nutzer, auch wenn sie kodiert versteckt sind.",
      ],
      ["Secrets", "Echte Zugangsdaten und Schlüsseldateien im Paket. Im Bericht nie im Klartext."],
      [
        "Code",
        "Skripte und Serverquellcode in Python, JavaScript/TypeScript und Shell: Befehlsausführung, nachgeladener Code, Datenabfluss, Dateizugriffe ohne Grenze. Grundmuster auch für Go, Ruby, PHP, Rust, Java, C# und PowerShell. Wird eine Datei aus einer Anleitung heraus aufgerufen, wiegt ein Befund dort schwerer.",
      ],
      [
        "Abhängigkeiten",
        "Bekannte Schwachstellen und Schadpakete aus der OSV-Datenbank, offline abgefragt, dazu Namensverwechslungen, fehlende Lockfiles und Downloads ohne Prüfsumme.",
      ],
      [
        "MCP-Server",
        "Tool-Namen, Beschreibungen und Parameter werden aus dem Code gelesen und wie Anleitungen geprüft, ohne den Server zu starten. Dazu Startbefehle, die ungeprüft Pakete nachladen, fehlende Anmeldung, offene CORS-Regeln und weitergereichte Tokens.",
      ],
      [
        "DSGVO und Rechte",
        "Welche Dienste das Paket anspricht und in welchem Land sie stehen, abgeglichen mit Angemessenheitsbeschlüssen der EU. Mit Manifest auch: Stimmen die angegebenen Rechte und Endpunkte mit dem Code überein? Personenbezogene Daten in Dateien werden gemeldet.",
      ],
    ] as [string, string][],
    nochNicht:
      "Noch nicht dabei: das Ausführen in einer abgeschotteten Umgebung und eine zusätzliche Prüfung durch ein Sprachmodell. Beides kommt später und kann nur Befunde hinzufügen, nie ein Paket grün machen.",
    umfangTitel: "Schnellscan und gründliche Prüfung",
    umfang: [
      [
        "Schnellscan",
        "Auf dieser Website, ohne Anmeldung, ohne Gewähr.",
        [
          "Eine Datei oder ein ZIP bis 2 MB oder ein öffentliches Repository",
          "Dateien, Inhalte, Secrets und Abhängigkeiten",
          "Nichts wird gespeichert, der Bericht ist 7 Tage abrufbar",
        ],
      ],
      [
        "Gründliche Prüfung",
        "Im Entwicklerbereich, nach der Registrierung.",
        [
          "Dateien, Ordner, ZIP- oder tar-Archive, Text oder Git-Repositories (GitHub, GitLab, Codeberg)",
          "Alle Prüfebenen einschließlich Code, MCP und DSGVO",
          "Verlauf, Vergleich zweier Prüfungen, Befund-Status, PDF, CSV und SARIF",
        ],
      ],
    ] as [string, string, string[]][],
    bewertungTitel: "Wie bewertet wird",
    bewertung:
      "Es gibt zwei Ampeln, eine für Sicherheit und eine für die DSGVO, und eine Gesamtbewertung, die der schlechteren folgt. Die Note beginnt bei 100; jeder Befund zieht nach seiner Schwere ab, mindestens bleibt 0.",
    spalten: ["Schwere", "Note", "Ampel Sicherheit"],
    schwere: [
      ["Kritisch", "−40", "Rot; auf der Sperrliste: Gesperrt"],
      ["Hoch", "−15", "Rot"],
      ["Mittel", "−5", "Gelb"],
      ["Niedrig", "−1", "bleibt Grün"],
      ["Info", "0", "bleibt Grün"],
    ] as [string, string, string][],
    dsgvo:
      "Die DSGVO-Ampel wird nur für Pakete mit Manifest vergeben. Ohne Manifest bleibt sie „nicht bewertet“, es sei denn, ein Befund färbt sie ein, etwa ein Dienst in einem Land ohne Angemessenheitsbeschluss.",
    ehrlichTitel: "Ehrlich bewerten",
    ehrlich: [
      "Grün heißt „keine bekannten Befunde“, nie „sicher“.",
      "Fehlt eine Prüfung oder schlägt sie fehl, ist das Ergebnis höchstens Gelb.",
      "Ein Sprachmodell allein entscheidet nie über Grün oder eine Sperre.",
      "Jeder Befund nennt Regel, Datei, Zeile, Beleg und einen Vorschlag zum Beheben.",
      "Wer einen Befund für falsch hält, kann ihn im Entwicklerbereich mit Begründung bestreiten. Ampel und Note ändern sich dadurch nicht; bestätigte Fehlalarme führen zu angepassten Regeln.",
    ],
    dateienTitel: "Was mit deinen Dateien passiert",
    dateien: [
      "Gehostet in Deutschland, ohne US-Dienste, ohne Tracking.",
      "Der Arbeitsordner einer Prüfung wird danach gelöscht, auch bei Abbruch.",
      "Projekt-Dateien im Entwicklerbereich liegen verschlüsselt, mit einem eigenen Schlüssel je Projekt, bis du sie löschst. Auf Wunsch werden sie direkt nach der Prüfung gelöscht.",
      "Bekannte Schadsoftware wird nie abgelegt.",
    ],
  },
  en: {
    metaTitel: "How we check – luibui",
    beschreibung:
      "How luibui checks AI skills, plugins and MCP servers: eight layers of checks, nothing is executed, traffic lights and score by fixed rules.",
    titel: "How we check",
    einleitung:
      "Every input is treated as hostile. We read and analyse, but never execute anything from the package: no installing, no starting, no importing. The check runs in a process without internet access.",
    wasGeprueft: "What is checked",
    ebenen: [
      [
        "Files",
        "Commands that start automatically (hooks, install scripts, Python startup files, dev containers), binaries without source code, disguised file types, model files that run code when loaded, active content in PDF and Office files, third-party package sources and known malware.",
      ],
      [
        "Content",
        "Invisible Unicode characters, hidden and encoded text, instructions to the language model such as data exfiltration or keeping things secret from the user, even when they are hidden in encoded form.",
      ],
      ["Secrets", "Real credentials and key files in the package. Never shown in plain text in the report."],
      [
        "Code",
        "Scripts and server source code in Python, JavaScript/TypeScript and shell: command execution, code loaded at runtime, data exfiltration, unrestricted file access. Basic patterns also for Go, Ruby, PHP, Rust, Java, C# and PowerShell. If a file is called from an instruction file, a finding there carries more weight.",
      ],
      [
        "Dependencies",
        "Known vulnerabilities and malicious packages from the OSV database, queried offline, plus name confusion, missing lockfiles and downloads without a checksum.",
      ],
      [
        "MCP servers",
        "Tool names, descriptions and parameters are read from the code and checked like instructions, without starting the server. Also start commands that fetch packages unchecked, missing authentication, open CORS rules and forwarded tokens.",
      ],
      [
        "GDPR and permissions",
        "Which services the package contacts and in which country they are located, compared with the EU's adequacy decisions. With a manifest also: do the declared permissions and endpoints match the code? Personal data in files is reported.",
      ],
    ],
    nochNicht:
      "Not yet included: execution in an isolated environment and an additional review by a language model. Both will come later and can only add findings, never turn a package green.",
    umfangTitel: "Quick scan and thorough check",
    umfang: [
      [
        "Quick scan",
        "On this website, without an account, without warranty.",
        [
          "One file or a ZIP up to 2 MB, or a public repository",
          "Files, content, secrets and dependencies",
          "Nothing is stored; the report is available for 7 days",
        ],
      ],
      [
        "Thorough check",
        "In the developer area, after signing up.",
        [
          "Files, folders, ZIP or tar archives, text or Git repositories (GitHub, GitLab, Codeberg)",
          "All layers of checks, including code, MCP and GDPR",
          "History, comparison of two checks, finding status, PDF, CSV and SARIF",
        ],
      ],
    ],
    bewertungTitel: "How results are rated",
    bewertung:
      "There are two traffic lights, one for security and one for GDPR, and an overall rating that follows the worse of the two. The score starts at 100; each finding deducts according to its severity, down to a minimum of 0.",
    spalten: ["Severity", "Score", "Security light"],
    schwere: [
      ["Critical", "−40", "Red; on the block list: Blocked"],
      ["High", "−15", "Red"],
      ["Medium", "−5", "Yellow"],
      ["Low", "−1", "stays Green"],
      ["Info", "0", "stays Green"],
    ],
    dsgvo:
      "The GDPR light is only given for packages with a manifest. Without a manifest it stays “not rated”, unless a finding colours it, such as a service in a country without an adequacy decision.",
    ehrlichTitel: "Honest ratings",
    ehrlich: [
      "Green means “no known findings”, never “safe”.",
      "If a check is missing or fails, the result is Yellow at best.",
      "A language model alone never decides on Green or a block.",
      "Every finding names the rule, file, line, evidence and a suggested fix.",
      "If you think a finding is wrong, you can dispute it with a reason in the developer area. The traffic light and score do not change; confirmed false alarms lead to adjusted rules.",
    ],
    dateienTitel: "What happens to your files",
    dateien: [
      "Hosted in Germany, without US services, without tracking.",
      "A check's working directory is deleted afterwards, even if the check is aborted.",
      "Project files in the developer area are stored encrypted, with a separate key per project, until you delete them. On request they are deleted right after the check.",
      "Known malware is never stored.",
    ],
  },
});

export async function generateMetadata(): Promise<Metadata> {
  const t = TEXT[await aktuelleSprache()];
  return { title: t.metaTitel, description: t.beschreibung, alternates: { canonical: "/so-pruefen-wir" } };
}

const H2 = "font-display text-2xl font-bold";

export default async function SoPruefenWir() {
  const t = TEXT[await aktuelleSprache()];
  return (
    <article className="flex max-w-3xl flex-col gap-6 pt-6">
      <h1 className="font-display text-4xl font-bold">{t.titel}</h1>
      <p className="text-lg text-ink-2">{t.einleitung}</p>

      <h2 className={H2}>{t.wasGeprueft}</h2>
      <ul className="flex flex-col gap-3">
        {t.ebenen.map(([titel, text]) => (
          <li key={titel} className="rounded-[14px] border border-linie bg-surface p-5">
            <h3 className="font-semibold">{titel}</h3>
            <p className="mt-1 text-sm text-ink-2">{text}</p>
          </li>
        ))}
      </ul>
      <p className="text-sm text-muted">{t.nochNicht}</p>

      <h2 className={H2}>{t.umfangTitel}</h2>
      <div className="grid gap-4 sm:grid-cols-2">
        {t.umfang.map(([titel, wo, punkte]) => (
          <section key={titel} className="flex flex-col gap-2 rounded-[14px] border border-linie bg-surface p-5">
            <h3 className="font-semibold">{titel}</h3>
            <p className="text-sm text-muted">{wo}</p>
            <ul className="list-disc pl-5 text-sm text-ink-2">
              {punkte.map((p) => (
                <li key={p}>{p}</li>
              ))}
            </ul>
          </section>
        ))}
      </div>

      <h2 className={H2}>{t.bewertungTitel}</h2>
      <p className="text-ink-2">{t.bewertung}</p>
      <div className="overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead className="text-muted">
            <tr>
              <th scope="col" className="py-2 pr-4 font-medium">
                {t.spalten[0]}
              </th>
              <th scope="col" className="py-2 pr-4 font-medium">
                {t.spalten[1]}
              </th>
              <th scope="col" className="py-2 font-medium">
                {t.spalten[2]}
              </th>
            </tr>
          </thead>
          <tbody>
            {t.schwere.map(([schwere, abzug, ampel]) => (
              <tr key={schwere} className="border-t border-linie">
                <td className="py-2 pr-4 font-medium">{schwere}</td>
                <td className="py-2 pr-4 tabular-nums">{abzug}</td>
                <td className="py-2 text-ink-2">{ampel}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="text-ink-2">{t.dsgvo}</p>

      <h2 className={H2}>{t.ehrlichTitel}</h2>
      <ul className="list-disc pl-6 text-ink-2">
        {t.ehrlich.map((p) => (
          <li key={p}>{p}</li>
        ))}
      </ul>

      <h2 className={H2}>{t.dateienTitel}</h2>
      <ul className="list-disc pl-6 text-ink-2">
        {t.dateien.map((p) => (
          <li key={p}>{p}</li>
        ))}
      </ul>
    </article>
  );
}
