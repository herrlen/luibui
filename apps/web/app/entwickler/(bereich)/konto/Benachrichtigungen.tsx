"use client";

import { useState } from "react";

import { Meldung } from "@/components/app/Formular";
import { senden } from "@/lib/client-api";
import { useSprache } from "@/lib/i18n/Kontext";
import { zweisprachig } from "@/lib/i18n/sprache";

const TEXT = zweisprachig({
  de: {
    titel: "Benachrichtigungen",
    text: "Mails an deine Adresse. Mails zum Konto selbst (Bestätigung, Passwort) kommen immer.",
    legende: "Benachrichtigungen per Mail",
    gespeichert: "Gespeichert.",
  },
  en: {
    titel: "Notifications",
    text: "Emails to your address. Emails about the account itself (confirmation, password) are always sent.",
    legende: "Notifications by email",
    gespeichert: "Saved.",
  },
});

// The API describes the kinds in German (apps/api/luibui_api/benachrichtigung.py ARTEN).
const ARTEN_EN: Record<string, string> = {
  nachpruefung: "New findings in my published packages (nightly re-check)",
  einspruch: "Moderation decisions on my disputes",
  push: "New critical or high findings in checks triggered by a push",
};

export type BenachrichtigungenInfo = { einstellungen: Record<string, boolean>; beschreibungen: Record<string, string> };

/** Which mails the account wants (S5-9). Saved as soon as a box changes. */
export function Benachrichtigungen({ info }: { info: BenachrichtigungenInfo }) {
  const sprache = useSprache();
  const t = TEXT[sprache];
  const [werte, setWerte] = useState(info.einstellungen);
  const [fehler, setFehler] = useState<string | null>(null);
  const [gespeichert, setGespeichert] = useState(false);
  return (
    <section
      id="benachrichtigungen"
      aria-labelledby="benachrichtigungen-titel"
      className="flex scroll-mt-6 flex-col gap-3 rounded-[14px] border border-linie bg-surface p-6"
    >
      <h2 id="benachrichtigungen-titel" className="font-display text-xl font-bold">
        {t.titel}
      </h2>
      <p className="text-sm text-muted">{t.text}</p>
      <fieldset className="flex flex-col gap-2 text-sm">
        <legend className="sr-only">{t.legende}</legend>
        {Object.entries(info.beschreibungen).map(([art, text]) => (
          <label key={art} className="flex items-start gap-2">
            <input
              type="checkbox"
              className="mt-0.5"
              checked={werte[art] ?? true}
              onChange={async (e) => {
                const neu = { ...werte, [art]: e.currentTarget.checked };
                setWerte(neu);
                setFehler(null);
                setGespeichert(false);
                const r = await senden<{ einstellungen: Record<string, boolean> }>("/konto/benachrichtigungen", "POST", neu);
                if (r.ok) {
                  setWerte(r.data.einstellungen);
                  setGespeichert(true);
                } else setFehler(r.fehler.text);
              }}
            />
            {sprache === "de" ? text : (ARTEN_EN[art] ?? text)}
          </label>
        ))}
      </fieldset>
      <Meldung text={fehler} />
      {gespeichert ? (
        <p role="status" className="text-sm text-gruen">
          {t.gespeichert}
        </p>
      ) : null}
    </section>
  );
}
