import type { Metadata } from "next";
import Link from "next/link";

import { Ampel } from "@/components/Ampel";
import { datumZeit } from "@/lib/format";
import { aktuelleSprache } from "@/lib/i18n/server";
import { type Sprache, zweisprachig } from "@/lib/i18n/sprache";
import { apiGet } from "@/lib/server-api";

const TEXT = zweisprachig({
  de: {
    metaTitel: "Register – luibui",
    beschreibung: "Geprüfte KI-Skills, Plugins, Tools und MCP-Server mit Ampel, Note und Rechte-Label.",
    titel: "Register",
    einleitung:
      "Pakete, die ihre Autoren nach einer Prüfung bei luibui veröffentlicht haben. Jede Version ist signiert und zeigt den Bericht, mit dem sie veröffentlicht wurde. Grün heißt „keine bekannten Befunde“, nie „sicher“.",
    typen: [["skill", "Skill"], ["mcp-server", "MCP-Server"], ["plugin", "Plugin"], ["tool", "Tool"]] as [string, string][],
    ziele: [
      ["claude", "Claude"],
      ["chatgpt", "ChatGPT"],
      ["gemini", "Gemini"],
      ["mistral", "Mistral"],
      ["openwebui", "Open WebUI"],
      ["mcp", "MCP-Clients"],
    ] as [string, string][],
    ampeln: [["gruen", "Grün"], ["gelb", "Gelb"], ["rot", "Rot"]] as [string, string][],
    rechte: [
      ["netzwerk", "Netzwerk"],
      ["dateien", "Dateien"],
      ["shell", "Shell"],
      ["zugangsdaten", "Zugangsdaten"],
      ["drittland", "Drittland"],
    ] as [string, string][],
    alle: "alle",
    suche: "Suche",
    platzhalter: "Name oder Beschreibung",
    typ: "Typ",
    fuer: "Für",
    ampel: "Ampel",
    ohneRechte: "Ohne diese Rechte (laut luibui.json)",
    suchen: "Suchen",
    zuruecksetzen: "Filter zurücksetzen",
    keinDienst: "Das Register antwortet gerade nicht.",
    keineTreffer: "Keine Pakete passen zu diesen Filtern.",
    leer: "Noch keine Pakete veröffentlicht.",
    version: "Version",
    keineRechte: "keine besonderen Rechte",
  },
  en: {
    metaTitel: "Registry – luibui",
    beschreibung: "Checked AI skills, plugins, tools and MCP servers with traffic light, score and permissions label.",
    titel: "Registry",
    einleitung:
      "Packages that their authors published after a check by luibui. Every version is signed and shows the report it was published with. Green means “no known findings”, never “safe”.",
    typen: [["skill", "Skill"], ["mcp-server", "MCP server"], ["plugin", "Plugin"], ["tool", "Tool"]],
    ziele: [
      ["claude", "Claude"],
      ["chatgpt", "ChatGPT"],
      ["gemini", "Gemini"],
      ["mistral", "Mistral"],
      ["openwebui", "Open WebUI"],
      ["mcp", "MCP clients"],
    ],
    ampeln: [["gruen", "Green"], ["gelb", "Yellow"], ["rot", "Red"]],
    rechte: [
      ["netzwerk", "Network"],
      ["dateien", "Files"],
      ["shell", "Shell"],
      ["zugangsdaten", "Credentials"],
      ["drittland", "Third country"],
    ],
    alle: "all",
    suche: "Search",
    platzhalter: "Name or description",
    typ: "Type",
    fuer: "For",
    ampel: "Traffic light",
    ohneRechte: "Without these permissions (according to luibui.json)",
    suchen: "Search",
    zuruecksetzen: "Reset filters",
    keinDienst: "The registry is not responding right now.",
    keineTreffer: "No packages match these filters.",
    leer: "No packages published yet.",
    version: "Version",
    keineRechte: "no special permissions",
  },
});

export async function generateMetadata(): Promise<Metadata> {
  const t = TEXT[await aktuelleSprache()];
  return { title: t.metaTitel, description: t.beschreibung, alternates: { canonical: "/pakete" } };
}
export const dynamic = "force-dynamic";

type Eintrag = {
  paket: string;
  version: string;
  beschreibung: string | null;
  typ: string | null;
  ziele: string[];
  rechte: string[];
  ampel: string | null;
  note: number | null;
  veroeffentlicht_am: string;
};

const FELD = "h-11 rounded-[10px] border border-linie-stark bg-surface px-3 text-[15px]";

type Suche = { q?: string; typ?: string; ziel?: string; ampel?: string; ohne?: string | string[] };

function Auswahl({
  name,
  text,
  optionen,
  wert,
  sprache,
}: {
  name: string;
  text: string;
  optionen: [string, string][];
  wert?: string;
  sprache: Sprache;
}) {
  return (
    <label className="flex flex-col gap-1 text-sm">
      <span className="font-semibold">{text}</span>
      <select name={name} defaultValue={wert ?? ""} className={FELD}>
        <option value="">{TEXT[sprache].alle}</option>
        {optionen.map(([w, beschriftung]) => (
          <option key={w} value={w}>
            {beschriftung}
          </option>
        ))}
      </select>
    </label>
  );
}

export default async function Register({ searchParams }: { searchParams: Promise<Suche> }) {
  const suche = await searchParams;
  const sprache = await aktuelleSprache();
  const t = TEXT[sprache];
  const ohne = Array.isArray(suche.ohne) ? suche.ohne : suche.ohne ? [suche.ohne] : [];
  const params = new URLSearchParams();
  for (const k of ["q", "typ", "ziel", "ampel"] as const) {
    const w = suche[k];
    if (typeof w === "string" && w) params.set(k, w.slice(0, 100));
  }
  for (const o of ohne) params.append("ohne", o);
  const r = await apiGet<Eintrag[]>(`/api/v1/register/pakete?${params.toString()}`, false);
  const pakete = r.ok ? r.data : [];
  const gefiltert = params.toString() !== "";
  return (
    <div className="flex max-w-5xl flex-col gap-6 pt-10">
      <h1 className="font-display text-4xl font-bold">{t.titel}</h1>
      <p className="max-w-3xl text-lg text-ink-2">
        {t.einleitung}
      </p>
      <form method="get" role="search" className="flex flex-col gap-4 rounded-[14px] border border-linie bg-surface p-5">
        <div className="flex flex-wrap items-end gap-3">
          <label className="flex min-w-[220px] flex-1 flex-col gap-1 text-sm">
            <span className="font-semibold">{t.suche}</span>
            <input type="search" name="q" defaultValue={suche.q ?? ""} maxLength={100} placeholder={t.platzhalter} className={FELD} />
          </label>
          <Auswahl name="typ" text={t.typ} optionen={t.typen} wert={suche.typ} sprache={sprache} />
          <Auswahl name="ziel" text={t.fuer} optionen={t.ziele} wert={suche.ziel} sprache={sprache} />
          <Auswahl name="ampel" text={t.ampel} optionen={t.ampeln} wert={suche.ampel} sprache={sprache} />
        </div>
        <fieldset className="flex flex-wrap items-center gap-x-5 gap-y-2 text-sm">
          <legend className="mb-1 font-semibold">{t.ohneRechte}</legend>
          {t.rechte.map(([w, beschriftung]) => (
            <label key={w} className="flex items-center gap-2">
              <input type="checkbox" name="ohne" value={w} defaultChecked={ohne.includes(w)} />
              {beschriftung}
            </label>
          ))}
        </fieldset>
        <div className="flex gap-3">
          <button type="submit" className="inline-flex h-11 items-center rounded-[10px] bg-petrol px-5 text-[15px] font-semibold text-white hover:bg-petrol-dunkel">
            {t.suchen}
          </button>
          {gefiltert ? (
            <Link href="/pakete" className="inline-flex h-11 items-center px-2 text-sm text-petrol underline">
              {t.zuruecksetzen}
            </Link>
          ) : null}
        </div>
      </form>
      {!r.ok ? (
        <p className="rounded-[14px] border border-linie bg-surface p-6 text-ink-2">{t.keinDienst}</p>
      ) : pakete.length === 0 ? (
        <p className="rounded-[14px] border border-linie bg-surface p-6 text-ink-2">
          {gefiltert ? t.keineTreffer : t.leer}
        </p>
      ) : (
        <ul className="flex flex-col gap-3">
          {pakete.map((p) => (
            <li key={p.paket}>
              <Link
                href={`/pakete/${p.paket}`}
                className="flex flex-wrap items-start gap-x-6 gap-y-2 rounded-[14px] border border-linie bg-surface p-5 hover:border-petrol"
              >
                <span className="flex min-w-0 flex-1 flex-col gap-1">
                  <span className="break-all font-mono text-lg font-semibold">{p.paket}</span>
                  {p.beschreibung ? <span className="text-sm text-ink-2">{p.beschreibung}</span> : null}
                  <span className="text-xs text-muted">
                    {p.typ ? `${p.typ} · ` : ""}
                    {t.version} {p.version} · {datumZeit(p.veroeffentlicht_am, sprache)}
                  </span>
                  <span className="flex flex-wrap gap-1.5 pt-1">
                    {p.rechte.length ? (
                      p.rechte.map((x) => (
                        <span key={x} className="rounded-md bg-gelb-bg px-2 py-0.5 text-xs text-gelb">
                          {t.rechte.find(([w]) => w === x)?.[1] ?? x}
                        </span>
                      ))
                    ) : (
                      <span className="rounded-md bg-tag px-2 py-0.5 text-xs text-ink-2">{t.keineRechte}</span>
                    )}
                  </span>
                </span>
                <span className="flex items-center gap-3">
                  {p.ampel ? (
                    <span className="w-[104px]">
                      <Ampel wert={p.ampel} sprache={sprache} />
                    </span>
                  ) : null}
                  {p.note !== null ? <span className="font-display text-2xl font-bold tabular-nums">{p.note}</span> : null}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
