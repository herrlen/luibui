"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

import { Kopieren } from "@/components/Kopieren";
import { Feld, Knopf, Meldung } from "@/components/app/Formular";
import { senden } from "@/lib/client-api";
import { datumZeit } from "@/lib/format";
import { useSprache } from "@/lib/i18n/Kontext";
import { zweisprachig } from "@/lib/i18n/sprache";

const TEXT = zweisprachig({
  de: {
    titel: "API-Tokens",
    text: "Für die CLI und CI. Ein Token wird nur einmal angezeigt.",
    neu: "Neues Token, jetzt kopieren:",
    name: "Name",
    platzhalter: "z. B. github-actions",
    erstellen: "Token erstellen (90 Tage)",
    laeuftAb: (wann: string) => `läuft ab ${wann}`,
    widerrufen: "Widerrufen",
  },
  en: {
    titel: "API tokens",
    text: "For the CLI and CI. A token is shown only once.",
    neu: "New token, copy it now:",
    name: "Name",
    platzhalter: "e.g. github-actions",
    erstellen: "Create token (90 days)",
    laeuftAb: (wann: string) => `expires ${wann}`,
    widerrufen: "Revoke",
  },
});

export type TokenInfo = { id: string; name: string; prefix: string; expires_at: string; last_used_at: string | null };

export function Tokens({ tokens }: { tokens: TokenInfo[] }) {
  const router = useRouter();
  const sprache = useSprache();
  const t = TEXT[sprache];
  const [neu, setNeu] = useState<string | null>(null);
  const [fehler, setFehler] = useState<string | null>(null);
  return (
    <section aria-labelledby="tokens" className="flex flex-col gap-4 rounded-[14px] border border-linie bg-surface p-6">
      <h2 id="tokens" className="font-display text-xl font-bold">{t.titel}</h2>
      <p className="text-sm text-muted">{t.text}</p>
      {neu ? (
        <div className="rounded-lg bg-gelb-bg p-3 text-sm text-gelb" role="status">
          <p className="font-semibold">{t.neu}</p>
          <p className="mt-1 break-all font-mono">{neu}</p>
          <div className="mt-2">
            <Kopieren text={neu} />
          </div>
        </div>
      ) : null}
      <form method="post"
        className="flex flex-wrap items-end gap-3"
        onSubmit={async (e) => {
          e.preventDefault();
          const f = new FormData(e.currentTarget);
          const r = await senden<{ token: string }>("/tokens", "POST", { name: f.get("name"), gueltig_tage: 90 });
          if (!r.ok) return setFehler(r.fehler.text);
          setNeu(r.data.token);
          router.refresh();
        }}
      >
        <Feld label={t.name} name="name" placeholder={t.platzhalter} maxLength={100} required />
        <Knopf>{t.erstellen}</Knopf>
      </form>
      <Meldung text={fehler} />
      <ul className="flex flex-col gap-2">
        {tokens.map((tok) => (
          <li key={tok.id} className="flex flex-wrap items-center gap-3 rounded-lg border border-linie px-3 py-2 text-sm">
            <span className="font-semibold">{tok.name}</span>
            <span className="font-mono text-muted">{tok.prefix}…</span>
            <span className="text-muted">{t.laeuftAb(datumZeit(tok.expires_at, sprache))}</span>
            <button
              type="button"
              className="ml-auto text-rot underline"
              onClick={async () => {
                await senden(`/tokens/${tok.id}`, "DELETE");
                router.refresh();
              }}
            >
              {t.widerrufen}
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
