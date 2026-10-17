"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

import { Feld, Meldung } from "@/components/app/Formular";
import { senden } from "@/lib/client-api";
import { useSprache } from "@/lib/i18n/Kontext";
import { zweisprachig } from "@/lib/i18n/sprache";

const TEXT = zweisprachig({
  de: {
    qr: "QR-Code für die Authenticator-App",
    aktivText: "Die Anmeldung braucht neben dem Passwort einen Code aus deiner Authenticator-App.",
    passwort: "Passwort",
    code: "Code aus der Authenticator-App",
    ausschalten: "Zwei-Faktor-Anmeldung ausschalten",
    schuetzt:
      "Schützt dein Konto, auch wenn jemand dein Passwort kennt. Du brauchst eine Authenticator-App, etwa die deines Passwortmanagers.",
    einrichten: "Zwei-Faktor-Anmeldung einrichten",
    scannen: "QR-Code mit der Authenticator-App scannen.",
    vonHand: "Oder den Schlüssel von Hand eingeben:",
    sechs: "Den sechsstelligen Code aus der App eintragen.",
    einschalten: "Bestätigen und einschalten",
    abbrechen: "Abbrechen",
    ungleich: "Die beiden neuen Passwörter stimmen nicht überein.",
    nichtGeaendert: "Das Passwort wurde nicht geändert.",
    aktuell: "Aktuelles Passwort",
    neu: "Neues Passwort (mindestens 12 Zeichen)",
    wiederholen: "Neues Passwort wiederholen",
    geaendert: "Passwort geändert. Alle anderen Sitzungen sind abgemeldet.",
    tokensWiderrufen: "Auch alle API-Tokens widerrufen",
    tokensHinweis:
      "Empfohlen, wenn jemand anderes das alte Passwort kennen könnte: Tokens für CLI und CI hören dann sofort auf zu funktionieren und müssen neu angelegt werden. Nach „Passwort vergessen“ geschieht das immer.",
    passwortAendern: "Passwort ändern",
    linkGeschickt: (adresse: string) => adresse,
    ungueltig: "Keine gültige E-Mail-Adresse.",
    neueEmail: "Neue E-Mail-Adresse",
    linkSchicken: "Link an die neue Adresse schicken",
    zuruecksetzenText:
      "Aktuelles Passwort nicht mehr zur Hand? Wir schicken dir einen Link an deine E-Mail-Adresse, mit dem du ein neues festlegst. Danach bist du auf allen Geräten abgemeldet.",
    zuruecksetzen: "Passwort zurücksetzen",
    zuruecksetzenGesendet: (adresse: string) =>
      `Ein Link ist an ${adresse} unterwegs. Er gilt eine Stunde. Schau auch im Spam-Ordner nach.`,
  },
  en: {
    qr: "QR code for the authenticator app",
    aktivText: "Logging in requires a code from your authenticator app in addition to the password.",
    passwort: "Password",
    code: "Code from the authenticator app",
    ausschalten: "Switch off two-factor login",
    schuetzt:
      "Protects your account even if someone knows your password. You need an authenticator app, for example the one in your password manager.",
    einrichten: "Set up two-factor login",
    scannen: "Scan the QR code with the authenticator app.",
    vonHand: "Or enter the key by hand:",
    sechs: "Enter the six-digit code from the app.",
    einschalten: "Confirm and switch on",
    abbrechen: "Cancel",
    ungleich: "The two new passwords do not match.",
    nichtGeaendert: "The password was not changed.",
    aktuell: "Current password",
    neu: "New password (at least 12 characters)",
    wiederholen: "Repeat new password",
    geaendert: "Password changed. All other sessions have been logged out.",
    tokensWiderrufen: "Also revoke all API tokens",
    tokensHinweis:
      "Recommended if someone else might know the old password: tokens for the CLI and CI stop working at once and have to be created again. After “Forgot password” this always happens.",
    passwortAendern: "Change password",
    linkGeschickt: (adresse: string) =>
      `We have sent a link to ${adresse}. Your address changes only once you click it.`,
    ungueltig: "Not a valid email address.",
    neueEmail: "New email address",
    linkSchicken: "Send link to the new address",
    zuruecksetzenText:
      "Current password no longer at hand? We send a link to your email address to set a new one. Afterwards you are logged out on all devices.",
    zuruecksetzen: "Reset password",
    zuruecksetzenGesendet: (adresse: string) =>
      `A link is on its way to ${adresse}. It is valid for one hour. Please also check your spam folder.`,
  },
});

const KNOPF = "inline-flex h-12 w-fit items-center rounded-[10px] px-[22px] text-[15px] font-semibold disabled:opacity-60";
const PRIMAER = `${KNOPF} bg-petrol text-white hover:bg-petrol-dunkel`;
const CODE = { inputMode: "numeric", autoComplete: "one-time-code", pattern: "[0-9 ]{6,8}" } as const;

/** QR code from the API as rows of "1" and "0", drawn as rectangles (no image, no library). */
export function QrCode({ zeilen }: { zeilen: string[] }) {
  const t = TEXT[useSprache()];
  const n = zeilen.length;
  const rand = 4;
  return (
    <svg
      viewBox={`0 0 ${n + 2 * rand} ${n + 2 * rand}`}
      width={200}
      height={200}
      role="img"
      aria-label={t.qr}
      shapeRendering="crispEdges"
      className="rounded-lg"
    >
      <rect width="100%" height="100%" fill="#fff" />
      {zeilen.flatMap((zeile, y) =>
        [...zeile].map((m, x) =>
          m === "1" ? <rect key={`${x}-${y}`} x={x + rand} y={y + rand} width={1} height={1} fill="#000" /> : null,
        ),
      )}
    </svg>
  );
}

type Einrichtung = { secret: string; uri: string; qr: string[] };

/** Two-factor login: set up with QR code or key, confirm with a first code; switch off with password and code. */
export function ZweiFaktor({ aktiv }: { aktiv: boolean }) {
  const router = useRouter();
  const t = TEXT[useSprache()];
  const [einrichtung, setEinrichtung] = useState<Einrichtung | null>(null);
  const [fehler, setFehler] = useState<string | null>(null);
  const [laeuft, setLaeuft] = useState(false);

  if (aktiv) {
    return (
      <form
        method="post"
        className="flex flex-col gap-3"
        onSubmit={async (e) => {
          e.preventDefault();
          const f = new FormData(e.currentTarget);
          setLaeuft(true);
          const r = await senden("/auth/totp/deaktivieren", "POST", {
            passwort: f.get("passwort"),
            code: String(f.get("code") ?? "").replace(/\s/g, ""),
          });
          setLaeuft(false);
          if (r.ok) router.refresh();
          else setFehler(r.fehler.text);
        }}
      >
        <p className="text-sm text-muted">
          {t.aktivText}
        </p>
        <Feld label={t.passwort} name="passwort" type="password" autoComplete="current-password" required />
        <Feld label={t.code} name="code" {...CODE} required />
        <Meldung text={fehler} />
        <button type="submit" disabled={laeuft} className={`${KNOPF} border border-rot text-rot`}>
          {t.ausschalten}
        </button>
      </form>
    );
  }

  if (!einrichtung) {
    return (
      <div className="flex flex-col gap-3">
        <p className="text-sm text-muted">
          {t.schuetzt}
        </p>
        <Meldung text={fehler} />
        <button
          type="button"
          disabled={laeuft}
          className={PRIMAER}
          onClick={async () => {
            setLaeuft(true);
            setFehler(null);
            const r = await senden<Einrichtung>("/auth/totp/einrichten", "POST");
            setLaeuft(false);
            if (r.ok) setEinrichtung(r.data);
            else setFehler(r.fehler.text);
          }}
        >
          {t.einrichten}
        </button>
      </div>
    );
  }

  return (
    <form
      method="post"
      className="flex flex-col gap-4"
      onSubmit={async (e) => {
        e.preventDefault();
        const f = new FormData(e.currentTarget);
        setLaeuft(true);
        const r = await senden("/auth/totp/bestaetigen", "POST", {
          code: String(f.get("code") ?? "").replace(/\s/g, ""),
        });
        setLaeuft(false);
        if (r.ok) {
          setEinrichtung(null);
          router.refresh();
        } else setFehler(r.fehler.text);
      }}
    >
      <ol className="flex list-decimal flex-col gap-3 pl-5 text-sm">
        <li>
          {t.scannen}
          <div className="mt-2">
            <QrCode zeilen={einrichtung.qr} />
          </div>
          <p className="mt-2 text-muted">{t.vonHand}</p>
          <code className="mt-1 block break-all font-mono text-sm">{einrichtung.secret.replace(/(.{4})/g, "$1 ").trim()}</code>
        </li>
        <li>{t.sechs}</li>
      </ol>
      <Feld label={t.code} name="code" {...CODE} required />
      <Meldung text={fehler} />
      <div className="flex flex-wrap gap-3">
        <button type="submit" disabled={laeuft} className={PRIMAER}>
          {t.einschalten}
        </button>
        <button
          type="button"
          className={`${KNOPF} border border-linie-stark`}
          onClick={() => {
            setEinrichtung(null);
            setFehler(null);
          }}
        >
          {t.abbrechen}
        </button>
      </div>
    </form>
  );
}

/** New password with the current one (and code). Other sessions end, this one stays. */
export function PasswortAendern({ totp }: { totp: boolean }) {
  const t = TEXT[useSprache()];
  const [fehler, setFehler] = useState<string | null>(null);
  const [erledigt, setErledigt] = useState(false);
  const [laeuft, setLaeuft] = useState(false);
  return (
    <form
      method="post"
      className="flex flex-col gap-3"
      onSubmit={async (e) => {
        e.preventDefault();
        const form = e.currentTarget;
        const f = new FormData(form);
        setFehler(null);
        setErledigt(false);
        if (f.get("neu") !== f.get("wiederholung")) {
          setFehler(t.ungleich);
          return;
        }
        setLaeuft(true);
        const r = await senden("/konto/passwort", "POST", {
          passwort: f.get("passwort"),
          neu: f.get("neu"),
          code: String(f.get("code") ?? "").replace(/\s/g, "") || undefined,
          tokens_widerrufen: f.get("tokens_widerrufen") === "ja",
        });
        setLaeuft(false);
        if (r.ok) {
          setErledigt(true);
          form.reset();
        } else setFehler(r.fehler.text ?? t.nichtGeaendert);
      }}
    >
      <Feld label={t.aktuell} name="passwort" type="password" autoComplete="current-password" required />
      <Feld
        label={t.neu}
        name="neu"
        type="password"
        autoComplete="new-password"
        minLength={12}
        maxLength={256}
        required
      />
      <Feld
        label={t.wiederholen}
        name="wiederholung"
        type="password"
        autoComplete="new-password"
        minLength={12}
        maxLength={256}
        required
      />
      {totp ? <Feld label={t.code} name="code" {...CODE} required /> : null}
      <div className="flex flex-col gap-1">
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" name="tokens_widerrufen" value="ja" aria-describedby="tokens-hinweis" />{" "}
          {t.tokensWiderrufen}
        </label>
        <p id="tokens-hinweis" className="text-sm text-muted">
          {t.tokensHinweis}
        </p>
      </div>
      <Meldung text={fehler} />
      {erledigt ? (
        <p role="status" className="text-sm text-gruen">
          {t.geaendert}
        </p>
      ) : null}
      <button type="submit" disabled={laeuft} className={PRIMAER}>
        {t.passwortAendern}
      </button>
    </form>
  );
}

/** Reset link to the account's own address, for when the current password is gone. */
export function PasswortZuruecksetzen({ email }: { email: string }) {
  const t = TEXT[useSprache()];
  const [fehler, setFehler] = useState<string | null>(null);
  const [gesendet, setGesendet] = useState(false);
  const [laeuft, setLaeuft] = useState(false);
  return (
    <div className="flex flex-col gap-3">
      <p className="text-sm text-muted">{t.zuruecksetzenText}</p>
      <Meldung text={fehler} />
      {gesendet ? (
        <p role="status" className="text-sm text-gruen">
          {t.zuruecksetzenGesendet(email)}
        </p>
      ) : null}
      <button
        type="button"
        disabled={laeuft}
        className={`${KNOPF} border border-linie-stark`}
        onClick={async () => {
          setLaeuft(true);
          setFehler(null);
          setGesendet(false);
          const r = await senden<{ gesendet: boolean }>("/konto/passwort-zuruecksetzen", "POST");
          setLaeuft(false);
          if (r.ok) setGesendet(true);
          else setFehler(r.fehler.text);
        }}
      >
        {t.zuruecksetzen}
      </button>
    </div>
  );
}

/** New address: a link goes to it; the account changes only after the click. */
export function EmailAendern({ totp }: { totp: boolean }) {
  const sprache = useSprache();
  const t = TEXT[sprache];
  const [fehler, setFehler] = useState<string | null>(null);
  const [hinweis, setHinweis] = useState<string | null>(null);
  const [laeuft, setLaeuft] = useState(false);
  return (
    <form
      method="post"
      className="flex flex-col gap-3"
      onSubmit={async (e) => {
        e.preventDefault();
        const form = e.currentTarget;
        const f = new FormData(form);
        setFehler(null);
        setHinweis(null);
        setLaeuft(true);
        const r = await senden<{ hinweis: string }>("/konto/email", "POST", {
          neu: f.get("neu"),
          passwort: f.get("passwort"),
          code: String(f.get("code") ?? "").replace(/\s/g, "") || undefined,
        });
        setLaeuft(false);
        if (r.ok) {
          setHinweis(sprache === "de" ? r.data.hinweis : t.linkGeschickt(String(f.get("neu") ?? "")));
          form.reset();
        } else setFehler(r.status === 422 ? t.ungueltig : r.fehler.text);
      }}
    >
      <Feld label={t.neueEmail} name="neu" type="email" autoComplete="email" maxLength={320} required />
      <Feld label={t.passwort} name="passwort" type="password" autoComplete="current-password" required />
      {totp ? <Feld label={t.code} name="code" {...CODE} required /> : null}
      <Meldung text={fehler} />
      {hinweis ? (
        <p role="status" className="text-sm text-gruen">
          {hinweis}
        </p>
      ) : null}
      <button type="submit" disabled={laeuft} className={PRIMAER}>
        {t.linkSchicken}
      </button>
    </form>
  );
}
