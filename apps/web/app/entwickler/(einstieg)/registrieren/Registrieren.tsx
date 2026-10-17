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
    unterwegs:
      "Fast geschafft: Wir haben dir eine Mail geschickt. Bestätige darin deine Adresse und melde dich dann an. Gibt es zu der Adresse schon ein Konto, steht in der Mail, wie du hineinkommst.",
    zurAnmeldung: "Zur Anmeldung",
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
    unterwegs:
      "Almost done: we have sent you an email. Confirm your address there, then log in. If the address already has an account, the email tells you how to get in.",
    zurAnmeldung: "Go to login",
  },
});

export function Registrieren() {
  const t = TEXT[useSprache()];
  const [fehler, setFehler] = useState<string | null>(null);
  const [laeuft, setLaeuft] = useState(false);
  const [gesendet, setGesendet] = useState(false);
  // The API answers the same for new and known addresses (SEC-11) and starts no session.
  if (gesendet)
    return (
      <div className="flex flex-col gap-4" role="status">
        <p className="text-lg">{t.unterwegs}</p>
        <Link
          href="/anmelden"
          className="inline-flex h-12 w-fit items-center rounded-[10px] bg-petrol px-[22px] font-semibold text-white"
        >
          {t.zurAnmeldung}
        </Link>
      </div>
    );
  return (
    <form method="post"
      className="flex flex-col gap-4"
      onSubmit={async (e) => {
        e.preventDefault();
        setLaeuft(true);
        const f = new FormData(e.currentTarget);
        const r = await senden("/auth/registrieren", "POST", { email: f.get("email"), passwort: f.get("passwort") });
        setLaeuft(false);
        if (r.ok) setGesendet(true);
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
