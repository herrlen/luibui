"use client";

import { useState } from "react";

import { senden } from "@/lib/client-api";
import { useSprache } from "@/lib/i18n/Kontext";
import { zweisprachig } from "@/lib/i18n/sprache";

const TEXT = zweisprachig({
  de: {
    aufladen: "Guthaben aufladen",
    unterwegs: "Mail ist unterwegs. Bitte schau auch im Spam-Ordner nach.",
    senden: "Bestätigungslink senden",
  },
  en: {
    aufladen: "Top up credit",
    unterwegs: "The email is on its way. Please also check your spam folder.",
    senden: "Send confirmation link",
  },
});

import { aufladen } from "./Aufladen";

export function AufladenKnopf({ label }: { label?: string }) {
  const t = TEXT[useSprache()];
  return (
    <button
      type="button"
      onClick={() => aufladen()}
      className="inline-flex h-10 items-center rounded-[10px] bg-petrol px-4 text-sm font-semibold text-white hover:bg-petrol-dunkel"
    >
      {label ?? t.aufladen}
    </button>
  );
}

export function BestaetigungSenden() {
  const t = TEXT[useSprache()];
  const [text, setText] = useState<string | null>(null);
  const [laeuft, setLaeuft] = useState(false);
  return (
    <span className="flex flex-wrap items-center gap-3">
      <button
        type="button"
        disabled={laeuft}
        onClick={async () => {
          setLaeuft(true);
          const r = await senden("/auth/bestaetigung-senden", "POST");
          setLaeuft(false);
          setText(r.ok ? t.unterwegs : r.fehler.text);
        }}
        className="text-sm font-semibold text-petrol underline"
      >
        {t.senden}
      </button>
      {text ? (
        <span className="text-sm" aria-live="polite">
          {text}
        </span>
      ) : null}
    </span>
  );
}
