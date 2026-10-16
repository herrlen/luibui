import { type Sprache, zweisprachig } from "@/lib/i18n/sprache";
import type { Bericht } from "@/lib/types";

const TEXT = zweisprachig({
  de: {
    titel: "Was geprüft wurde",
    text: "Nicht jede Prüfung passt zu jeder Datei. Keine Befunde heißt: keine bekannten Befunde in dem, was hier als geprüft steht.",
    dateien: (n: number): string => (n === 1 ? "Datei" : "Dateien"),
    geprueft: "Geprüft: ",
    offen: "Nicht geprüft: ",
  },
  en: {
    titel: "What was checked",
    text: "Not every check fits every file. No findings means: no known findings in what is listed here as checked.",
    dateien: (n: number) => (n === 1 ? "file" : "files"),
    geprueft: "Checked: ",
    offen: "Not checked: ",
  },
});

/** What ran for which kind of file. Everything is plain text from the engine; React escapes it. */
export function Abdeckung({
  abdeckung,
  sprache = "de",
}: {
  abdeckung: NonNullable<Bericht["abdeckung"]>;
  sprache?: Sprache;
}) {
  if (!abdeckung.length) return null;
  const t = TEXT[sprache];
  const engineLang = sprache === "de" ? undefined : "de";
  return (
    <section aria-labelledby="abdeckung" className="flex flex-col gap-3">
      <div>
        <h2 id="abdeckung" className="font-display text-xl font-bold">
          {t.titel}
        </h2>
        <p className="mt-1 text-sm text-muted">
          {t.text}
        </p>
      </div>
      <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {abdeckung.map((a) => (
          <li key={a.dateiart} className="rounded-[14px] border border-linie bg-surface p-4">
            <p className="font-semibold">
              <span lang={engineLang}>{a.dateiart}</span>{" "}
              <span className="font-normal text-muted">
                · {a.dateien} {t.dateien(a.dateien)}
              </span>
            </p>
            <ul className="mt-2 flex flex-col gap-1 text-sm">
              {a.geprueft.map((g) => (
                <li key={g} className="flex gap-2">
                  <span aria-hidden="true" className="text-gruen">
                    ✓
                  </span>
                  <span>
                    <span className="sr-only">{t.geprueft}</span>
                    <span lang={engineLang}>{g}</span>
                  </span>
                </li>
              ))}
              {a.offen.map((o) => (
                <li key={o} className="flex gap-2 text-muted">
                  <span aria-hidden="true">–</span>
                  <span>
                    <span className="sr-only">{t.offen}</span>
                    <span lang={engineLang}>{o}</span>
                  </span>
                </li>
              ))}
            </ul>
          </li>
        ))}
      </ul>
    </section>
  );
}
