"use client";

import Link from "next/link";
import { useState } from "react";

import { Feld, Knopf, Meldung } from "@/components/app/Formular";
import { senden } from "@/lib/client-api";
import { useSprache } from "@/lib/i18n/Kontext";
import { zweisprachig } from "@/lib/i18n/sprache";

const TEXT = zweisprachig({
  de: {
    kurz: "Das Passwort braucht mindestens 12 Zeichen.",
    email: "E-Mail",
    passwort: "Passwort (mindestens 12 Zeichen)",
    vor: "Mit dem Anlegen des Kontos gelten die ",
    nutzung: "Nutzungsbedingungen",
    und: " und die ",
    datenschutz: "Datenschutzerklärung",
    nach: ". Ein Projekt und drei Prüfungen sind gratis.",
    anlegen: "Konto anlegen",
    schon: "Schon registriert?",
    anmelden: "Anmelden",
  },
  en: {
    kurz: "The password needs at least 12 characters.",
    email: "Email",
    passwort: "Password (at least 12 characters)",
    vor: "By creating the account you agree to the ",
    nutzung: "terms of use",
    und: " and the ",
    datenschutz: "privacy policy",
    nach: " (both in German, legally binding). One project and three checks are free.",
    anlegen: "Create account",
    schon: "Already registered?",
    anmelden: "Log in",
  },
});

export function Registrieren() {
  const t = TEXT[useSprache()];
  const [fehler, setFehler] = useState<string | null>(null);
  const [laeuft, setLaeuft] = useState(false);
  return (
    <form method="post"
      className="flex flex-col gap-4"
      onSubmit={async (e) => {
        e.preventDefault();
        setLaeuft(true);
        const f = new FormData(e.currentTarget);
        const r = await senden("/auth/registrieren", "POST", { email: f.get("email"), passwort: f.get("passwort") });
        setLaeuft(false);
        if (r.ok) window.location.assign("/");
        else setFehler(r.fehler.felder?.includes("passwort") ? t.kurz : r.fehler.text);
      }}
    >
      <Feld label={t.email} name="email" type="email" autoComplete="email" required />
      <Feld label={t.passwort} name="passwort" type="password" autoComplete="new-password" minLength={12} required />
      <Meldung text={fehler} />
      <p className="text-sm text-muted">
        {t.vor}
        <Link href="/nutzungsbedingungen" className="text-petrol underline">
          {t.nutzung}
        </Link>
        {t.und}
        <Link href="/datenschutz" className="text-petrol underline">
          {t.datenschutz}
        </Link>
        {t.nach}
      </p>
      <Knopf disabled={laeuft}>{t.anlegen}</Knopf>
      <p className="text-sm">
        {t.schon}{" "}
        <Link href="/anmelden" className="text-petrol underline">
          {t.anmelden}
        </Link>
      </p>
    </form>
  );
}
