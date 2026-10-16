"use client";

import Link from "next/link";
import { useState } from "react";

import { Feld, Knopf, Meldung } from "@/components/app/Formular";
import { senden } from "@/lib/client-api";
import { useSprache } from "@/lib/i18n/Kontext";
import { zweisprachig } from "@/lib/i18n/sprache";

const TEXT = zweisprachig({
  de: {
    gesendet: "Falls es ein Konto mit dieser Adresse gibt, ist eine Mail unterwegs.",
    gilt: "Der Link gilt eine Stunde. Schau auch im Spam-Ordner nach.",
    zurueck: "Zurück zur Anmeldung",
    email: "E-Mail",
    schicken: "Link schicken",
  },
  en: {
    gesendet: "If there is an account with this address, an email is on its way.",
    gilt: "The link is valid for one hour. Please also check your spam folder.",
    zurueck: "Back to login",
    email: "Email",
    schicken: "Send link",
  },
});

export function PasswortVergessen() {
  const sprache = useSprache();
  const t = TEXT[sprache];
  const [hinweis, setHinweis] = useState<string | null>(null);
  const [fehler, setFehler] = useState<string | null>(null);
  const [laeuft, setLaeuft] = useState(false);
  if (hinweis)
    return (
      <div role="status" className="flex flex-col gap-3">
        <p>{hinweis}</p>
        <p className="text-sm text-muted">{t.gilt}</p>
        <Link href="/anmelden" className="text-sm text-petrol underline">
          {t.zurueck}
        </Link>
      </div>
    );
  return (
    <form
      method="post"
      className="flex flex-col gap-4"
      onSubmit={async (e) => {
        e.preventDefault();
        setLaeuft(true);
        const f = new FormData(e.currentTarget);
        const r = await senden<{ hinweis: string }>("/auth/passwort-vergessen", "POST", { email: f.get("email") });
        setLaeuft(false);
        if (r.ok) setHinweis(sprache === "de" ? r.data.hinweis : t.gesendet);
        else setFehler(r.fehler.text);
      }}
    >
      <Feld label={t.email} name="email" type="email" autoComplete="email" required />
      <Meldung text={fehler} />
      <Knopf disabled={laeuft}>{t.schicken}</Knopf>
    </form>
  );
}
