"use client";

import { useState } from "react";

import { Feld, Knopf, Meldung } from "@/components/app/Formular";
import { senden } from "@/lib/client-api";
import { useSprache } from "@/lib/i18n/Kontext";
import { zweisprachig } from "@/lib/i18n/sprache";

import { KONTAKT } from "./adresse";

const TEXT = zweisprachig({
  de: {
    danke:
      "Danke, deine Nachricht ist angekommen. Die Antwort kommt per E-Mail, in der Regel innerhalb von zwei Werktagen.",
    laenge: "Die Nachricht braucht 10 bis 5.000 Zeichen.",
    email: "Bitte gib eine gültige E-Mail-Adresse an.",
    name: "Name (freiwillig)",
    emailLabel: "E-Mail für die Antwort",
    nachricht: "Nachricht",
    hinweisVor: (k: string) => `Die Nachricht geht per E-Mail an ${k}. luibui speichert sie nicht. Mehr dazu in der `,
    datenschutz: "Datenschutzerklärung",
    sendet: "Wird gesendet …",
    senden: "Nachricht senden",
  },
  en: {
    danke: "Thank you, your message has arrived. You will get an answer by email, usually within two working days.",
    laenge: "The message needs 10 to 5,000 characters.",
    email: "Please enter a valid email address.",
    name: "Name (optional)",
    emailLabel: "Email for the reply",
    nachricht: "Message",
    hinweisVor: (k: string) => `The message is sent by email to ${k}. luibui does not store it. More in the `,
    datenschutz: "privacy policy (German)",
    sendet: "Sending …",
    senden: "Send message",
  },
});

export function Kontaktformular() {
  const t = TEXT[useSprache()];
  const [fehler, setFehler] = useState<string | null>(null);
  const [gesendet, setGesendet] = useState(false);
  const [laeuft, setLaeuft] = useState(false);
  if (gesendet) {
    return (
      <p role="status" className="rounded-[14px] border border-linie bg-surface p-6">
        {t.danke}
      </p>
    );
  }
  return (
    <form method="post"
      className="flex flex-col gap-4 rounded-[18px] border border-linie bg-surface p-6 sm:p-8"
      onSubmit={async (e) => {
        e.preventDefault();
        setLaeuft(true);
        setFehler(null);
        const f = new FormData(e.currentTarget);
        const r = await senden("/kontakt", "POST", {
          name: f.get("name"),
          email: f.get("email"),
          nachricht: f.get("nachricht"),
          website: f.get("website"),
        });
        setLaeuft(false);
        if (r.ok) setGesendet(true);
        else if (r.fehler.felder?.includes("nachricht")) setFehler(t.laenge);
        else if (r.fehler.felder?.includes("email")) setFehler(t.email);
        else setFehler(r.fehler.text);
      }}
    >
      <Feld label={t.name} name="name" autoComplete="name" maxLength={100} />
      <Feld label={t.emailLabel} name="email" type="email" autoComplete="email" required maxLength={320} />
      <label className="flex flex-col gap-1 text-sm">
        <span className="font-semibold">{t.nachricht}</span>
        <textarea
          name="nachricht"
          required
          minLength={10}
          maxLength={5000}
          rows={7}
          className="rounded-xl border border-linie-stark bg-surface px-4 py-3 text-base focus:border-petrol"
        />
      </label>
      {/* Honeypot: invisible for people and screen readers, bots fill it in. */}
      <div aria-hidden="true" className="absolute -left-[9999px] h-px w-px overflow-hidden">
        <label>
          Website
          <input name="website" tabIndex={-1} autoComplete="off" />
        </label>
      </div>
      <Meldung text={fehler} />
      <p className="text-sm text-muted">
        {t.hinweisVor(KONTAKT)}
        <a href="/datenschutz" className="text-petrol underline">
          {t.datenschutz}
        </a>
        .
      </p>
      <div>
        <Knopf disabled={laeuft}>{laeuft ? t.sendet : t.senden}</Knopf>
      </div>
    </form>
  );
}
