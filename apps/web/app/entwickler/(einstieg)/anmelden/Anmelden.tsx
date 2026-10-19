"use client";

import Link from "next/link";
import { useRef, useState } from "react";

import { Feld, Knopf, Meldung } from "@/components/app/Formular";
import { trackEvent } from "@/lib/analytics";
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
    versuch: (n: number) => `${n}. Fehlversuch`,
    linkFrage: "Passwort vergessen?",
    linkSenden: "Link zum Neusetzen senden",
    linkGesendet: "Falls es ein Konto mit dieser Adresse gibt, ist ein Link unterwegs. Er gilt eine Stunde.",
  },
  en: {
    email: "Email",
    passwort: "Password",
    code: "Code from the authenticator app",
    anmelden: "Log in",
    vergessen: "Forgot your password?",
    keinKonto: "No account yet?",
    registrieren: "Sign up for free",
    versuch: (n: number) => `Failed attempt ${n}`,
    linkFrage: "Forgot your password?",
    linkSenden: "Send a reset link",
    linkGesendet: "If there is an account with this address, a link is on its way. It is valid for one hour.",
  },
});

// Failures under which a reset link helps; the API answers both the same for every address.
const LINK_HILFT = new Set(["anmeldung_falsch", "zu_viele_versuche"]);

const NEBENKNOPF =
  "inline-flex h-10 w-fit items-center rounded-[10px] border border-linie-stark bg-surface px-4 text-sm font-semibold disabled:opacity-60";

export function Anmelden() {
  const t = TEXT[useSprache()];
  const [fehler, setFehler] = useState<{ code: string; text: string } | null>(null);
  const [versuche, setVersuche] = useState(0);
  const [totp, setTotp] = useState(false);
  const [laeuft, setLaeuft] = useState(false);
  const [linkLaeuft, setLinkLaeuft] = useState(false);
  const [linkGesendet, setLinkGesendet] = useState(false);
  const [linkFehler, setLinkFehler] = useState<string | null>(null);
  const formular = useRef<HTMLFormElement>(null);
  return (
    <form
      ref={formular}
      method="post"
      className="flex flex-col gap-4"
      onSubmit={async (e) => {
        e.preventDefault();
        // Clear first: a repeated, identical failure then disappears and comes back, so every
        // attempt is visible and the alert is announced again.
        setFehler(null);
        setLinkGesendet(false);
        setLinkFehler(null);
        setLaeuft(true);
        const f = new FormData(e.currentTarget);
        const r = await senden("/auth/anmelden", "POST", {
          email: f.get("email"),
          passwort: f.get("passwort"),
          totp: f.get("totp") || undefined,
        });
        setLaeuft(false);
        if (r.ok) {
          trackEvent("Account", "Login", "password");
          window.location.assign("/");
          return;
        }
        if (r.fehler.code === "totp_erforderlich") setTotp(true);
        if (r.fehler.code === "anmeldung_falsch") setVersuche((n) => n + 1);
        setFehler(r.fehler);
      }}
    >
      <Feld label={t.email} name="email" type="email" autoComplete="email" required />
      <Feld label={t.passwort} name="passwort" type="password" autoComplete="current-password" required />
      {totp ? <Feld label={t.code} name="totp" inputMode="numeric" autoComplete="one-time-code" /> : null}
      {fehler ? (
        <div className="flex flex-col gap-2">
          <div role="alert" className="rounded-lg border border-rot bg-rot-bg px-3 py-2 text-sm text-rot">
            <p>{fehler.text}</p>
            {fehler.code === "anmeldung_falsch" && versuche > 1 ? (
              <p className="mt-1 font-semibold">{t.versuch(versuche)}</p>
            ) : null}
          </div>
          {LINK_HILFT.has(fehler.code) ? (
            <div className="flex flex-col gap-2">
              <p className="text-sm">{t.linkFrage}</p>
              <button
                type="button"
                disabled={linkLaeuft}
                className={NEBENKNOPF}
                onClick={async () => {
                  const email = formular.current ? new FormData(formular.current).get("email") : null;
                  setLinkLaeuft(true);
                  setLinkFehler(null);
                  setLinkGesendet(false);
                  const r = await senden("/auth/passwort-vergessen", "POST", { email });
                  setLinkLaeuft(false);
                  if (r.ok) setLinkGesendet(true);
                  else setLinkFehler(r.fehler.text);
                }}
              >
                {t.linkSenden}
              </button>
              {linkGesendet ? (
                <p role="status" className="text-sm text-gruen">
                  {t.linkGesendet}
                </p>
              ) : null}
              <Meldung text={linkFehler} />
            </div>
          ) : null}
        </div>
      ) : null}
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
