"use client";

import { usePathname } from "next/navigation";

import { useSprache } from "@/lib/i18n/Kontext";
import type { Sprache } from "@/lib/i18n/sprache";

const WAHL: { wert: Sprache; kurz: string; name: string }[] = [
  { wert: "de", kurz: "DE", name: "Deutsch" },
  { wert: "en", kurz: "EN", name: "English" },
];

/**
 * DE | EN in the header (I18N-1). A plain form: works by keyboard and without JavaScript; the
 * server sets the cookie and sends the browser back to this page.
 */
export function Sprachwahl({ dunkel = false }: { dunkel?: boolean }) {
  const sprache = useSprache();
  const pfad = usePathname();
  return (
    <form
      method="post"
      action="/sprache"
      aria-label={sprache === "en" ? "Language" : "Sprache"}
      className="flex items-center gap-0.5 text-sm"
    >
      <input type="hidden" name="zurueck" value={pfad ?? "/"} />
      {WAHL.map((w, i) => {
        const aktiv = w.wert === sprache;
        return (
          <span key={w.wert} className="flex items-center gap-0.5">
            {i > 0 ? (
              <span aria-hidden="true" className={dunkel ? "text-white/40" : "text-muted"}>
                |
              </span>
            ) : null}
            <button
              type="submit"
              name="sprache"
              value={w.wert}
              lang={w.wert}
              aria-label={w.name}
              aria-pressed={aktiv}
              className={`inline-flex min-h-11 min-w-11 items-center justify-center rounded-md px-2 font-mono text-[13px] tracking-[0.06em] ${
                dunkel
                  ? aktiv
                    ? "font-semibold text-white underline underline-offset-4 focus-visible:outline-white"
                    : "text-white/75 hover:text-white focus-visible:outline-white"
                  : aktiv
                    ? "font-semibold text-ink underline underline-offset-4"
                    : "text-muted hover:text-petrol"
              }`}
            >
              {w.kurz}
            </button>
          </span>
        );
      })}
    </form>
  );
}
