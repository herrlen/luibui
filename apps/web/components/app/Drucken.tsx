"use client";

import { useSprache } from "@/lib/i18n/Kontext";

export function Drucken() {
  const en = useSprache() === "en";
  return (
    <button
      type="button"
      onClick={() => window.print()}
      className="inline-flex h-10 items-center rounded-[10px] border border-linie-stark px-4 text-sm font-semibold"
    >
      {en ? "Print or save as PDF" : "Drucken oder als PDF speichern"}
    </button>
  );
}
