"use client";

import Link from "next/link";
import { useState } from "react";

import { Feld, Knopf, Meldung } from "@/components/app/Formular";
import { senden } from "@/lib/client-api";
import { useSprache } from "@/lib/i18n/Kontext";
import { zweisprachig } from "@/lib/i18n/sprache";

const TEXT = zweisprachig({
  de: {
    fertig: "Dein neues Passwort gilt. Du bist auf allen Geräten abgemeldet, deine API-Tokens sind widerrufen.",
    anmelden: "Anmelden",
    ungleich: "Die beiden Passwörter stimmen nicht überein.",
    neu: "Neues Passwort (mindestens 12 Zeichen)",
    wiederholen: "Wiederholen",
    speichern: "Passwort speichern",
  },
  en: {
    fertig: "Your new password is in effect. You have been logged out on all devices and your API tokens are revoked.",
    anmelden: "Log in",
    ungleich: "The two passwords do not match.",
    neu: "New password (at least 12 characters)",
    wiederholen: "Repeat",
    speichern: "Save password",
  },
});

export function PasswortNeu({ token }: { token: string }) {
  const t = TEXT[useSprache()];
  const [fertig, setFertig] = useState(false);
  const [fehler, setFehler] = useState<string | null>(null);
  const [laeuft, setLaeuft] = useState(false);
  if (fertig)
    return (
      <div role="status" className="flex flex-col gap-3">
        <p>{t.fertig}</p>
        <Link href="/anmelden" className="inline-flex h-12 w-fit items-center rounded-[10px] bg-petrol px-[22px] font-semibold text-white">
          {t.anmelden}
        </Link>
      </div>
    );
  return (
    <form
      method="post"
      className="flex flex-col gap-4"
      onSubmit={async (e) => {
        e.preventDefault();
        const f = new FormData(e.currentTarget);
        if (f.get("passwort") !== f.get("wiederholung")) return setFehler(t.ungleich);
        setLaeuft(true);
        const r = await senden("/auth/passwort-neu", "POST", { token, passwort: f.get("passwort") });
        setLaeuft(false);
        if (r.ok) setFertig(true);
        else setFehler(r.fehler.text);
      }}
    >
      <Feld label={t.neu} name="passwort" type="password" autoComplete="new-password" minLength={12} required />
      <Feld label={t.wiederholen} name="wiederholung" type="password" autoComplete="new-password" minLength={12} required />
      <Meldung text={fehler} />
      <Knopf disabled={laeuft}>{t.speichern}</Knopf>
    </form>
  );
}
