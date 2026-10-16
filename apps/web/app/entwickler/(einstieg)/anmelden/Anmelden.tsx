"use client";

import Link from "next/link";
import { useState } from "react";

import { Feld, Knopf, Meldung } from "@/components/app/Formular";
import { senden } from "@/lib/client-api";
import { useSprache } from "@/lib/i18n/Kontext";
import { zweisprachig } from "@/lib/i18n/sprache";

const TEXT = zweisprachig({
  de: {
    email: "E-Mail",
    passwort: "Passwort",
    code: "Code aus der Authenticator-App",
    anmelden: "Anmelden",
    vergessen: "Passwort vergessen?",
    keinKonto: "Noch kein Konto?",
    registrieren: "Kostenlos registrieren",
  },
  en: {
    email: "Email",
    passwort: "Password",
    code: "Code from the authenticator app",
    anmelden: "Log in",
    vergessen: "Forgot your password?",
    keinKonto: "No account yet?",
    registrieren: "Sign up for free",
  },
});

export function Anmelden() {
  const t = TEXT[useSprache()];
  const [fehler, setFehler] = useState<string | null>(null);
  const [totp, setTotp] = useState(false);
  const [laeuft, setLaeuft] = useState(false);
  return (
    <form method="post"
      className="flex flex-col gap-4"
      onSubmit={async (e) => {
        e.preventDefault();
        setLaeuft(true);
        const f = new FormData(e.currentTarget);
        const r = await senden("/auth/anmelden", "POST", {
          email: f.get("email"),
          passwort: f.get("passwort"),
          totp: f.get("totp") || undefined,
        });
        setLaeuft(false);
        if (r.ok) {
          window.location.assign("/");
          return;
        }
        if (r.fehler.code === "totp_erforderlich") setTotp(true);
        setFehler(r.fehler.text);
      }}
    >
      <Feld label={t.email} name="email" type="email" autoComplete="email" required />
      <Feld label={t.passwort} name="passwort" type="password" autoComplete="current-password" required />
      {totp ? <Feld label={t.code} name="totp" inputMode="numeric" autoComplete="one-time-code" /> : null}
      <Meldung text={fehler} />
      <Knopf disabled={laeuft}>{t.anmelden}</Knopf>
      <p className="text-sm">
        <Link href="/passwort-vergessen" className="text-petrol underline">
          {t.vergessen}
        </Link>
      </p>
      <p className="text-sm">
        {t.keinKonto}{" "}
        <Link href="/registrieren" className="text-petrol underline">
          {t.registrieren}
        </Link>
      </p>
    </form>
  );
}
