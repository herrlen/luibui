"use client";

import { useState } from "react";

import { useSprache } from "@/lib/i18n/Kontext";

const TEXT = { de: { kopieren: "Kopieren", kopiert: "Kopiert" }, en: { kopieren: "Copy", kopiert: "Copied" } };

export function Kopieren({ text, label }: { text: string; label?: string }) {
  const t = TEXT[useSprache()];
  const [kopiert, setKopiert] = useState(false);
  return (
    <button
      type="button"
      className="rounded-lg border border-linie bg-surface px-3 py-1 text-sm hover:border-petrol"
      onClick={async () => {
        await navigator.clipboard.writeText(text);
        setKopiert(true);
        setTimeout(() => setKopiert(false), 2000);
      }}
    >
      <span aria-live="polite">{kopiert ? t.kopiert : (label ?? t.kopieren)}</span>
    </button>
  );
}
