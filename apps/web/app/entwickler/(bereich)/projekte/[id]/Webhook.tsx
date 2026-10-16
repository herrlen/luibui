"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

import { Kopieren } from "@/components/Kopieren";
import { Meldung } from "@/components/app/Formular";
import { senden } from "@/lib/client-api";
import { datumZeit } from "@/lib/format";
import { useSprache } from "@/lib/i18n/Kontext";
import { zweisprachig } from "@/lib/i18n/sprache";

const TEXT = zweisprachig({
  de: {
    neuFrage: "Neues Geheimnis erzeugen? Das bisherige gilt dann sofort nicht mehr.",
    titel: "Bei jedem Push prüfen",
    text: "Ein Webhook startet eine Prüfung, sobald du auf den Standard-Branch pushst oder einen Tag setzt, höchstens eine pro Minute. Jede Prüfung kostet wie eine manuelle.",
    eingerichtet: (wann: string | null) => ` Eingerichtet${wann ? `, zuletzt ausgelöst am ${wann}` : ""}.`,
    einmal: "Jetzt eintragen, das Geheimnis wird nur einmal angezeigt.",
    geheimnis: "Geheimnis",
    urlKopieren: "URL kopieren",
    geheimnisKopieren: "Geheimnis kopieren",
    github:
      "Settings → Webhooks → Add webhook, Content type application/json, Secret eintragen, Ereignis „Just the push event“.",
    forgejo: "Einstellungen → Webhooks → Forgejo, Methode POST, Geheimnis eintragen, Push-Ereignisse.",
    gitlab: "Settings → Webhooks, Secret token eintragen, „Push events“ und „Tag push events“.",
    neu: "Neues Geheimnis erzeugen",
    einrichten: "Webhook einrichten",
    abschaltenFrage: "Webhook abschalten? Pushes lösen dann keine Prüfung mehr aus.",
    abschalten: "Abschalten",
  },
  en: {
    neuFrage: "Create a new secret? The current one stops working immediately.",
    titel: "Check on every push",
    text: "A webhook starts a check as soon as you push to the default branch or set a tag, at most one per minute. Each check costs the same as a manual one.",
    eingerichtet: (wann: string | null) => ` Set up${wann ? `, last triggered on ${wann}` : ""}.`,
    einmal: "Enter it now; the secret is shown only once.",
    geheimnis: "Secret",
    urlKopieren: "Copy URL",
    geheimnisKopieren: "Copy secret",
    github: "Settings → Webhooks → Add webhook, content type application/json, enter the secret, event “Just the push event”.",
    forgejo: "Settings → Webhooks → Forgejo, method POST, enter the secret, push events.",
    gitlab: "Settings → Webhooks, enter the secret token, “Push events” and “Tag push events”.",
    neu: "Create new secret",
    einrichten: "Set up webhook",
    abschaltenFrage: "Switch off the webhook? Pushes will no longer trigger a check.",
    abschalten: "Switch off",
  },
});

export type WebhookInfo = { aktiv: boolean; url: string; letzter_lauf: string | null; geheimnis?: string | null };

const KNOPF = "inline-flex h-10 w-fit items-center rounded-[10px] px-4 text-sm font-semibold disabled:opacity-60";

/** Check on push (S5-8): set up, rotate or switch off the webhook of a Git project. */
export function Webhook({ projektId, info }: { projektId: string; info: WebhookInfo }) {
  const router = useRouter();
  const sprache = useSprache();
  const t = TEXT[sprache];
  const [neu, setNeu] = useState<WebhookInfo | null>(null);
  const [fehler, setFehler] = useState<string | null>(null);
  const pfad = `/projects/${encodeURIComponent(projektId)}/webhook`;
  const einrichten = async () => {
    if (info.aktiv && !window.confirm(t.neuFrage)) return;
    setFehler(null);
    const r = await senden<WebhookInfo>(pfad, "POST");
    if (r.ok) {
      setNeu(r.data);
      router.refresh();
    } else setFehler(r.fehler.text);
  };
  return (
    <section aria-labelledby="webhook" className="flex flex-col gap-3 rounded-[14px] border border-linie bg-surface p-6">
      <h2 id="webhook" className="font-display text-xl font-bold">
        {t.titel}
      </h2>
      <p className="text-sm text-muted">
        {t.text}
        {info.aktiv ? t.eingerichtet(info.letzter_lauf ? datumZeit(info.letzter_lauf, sprache) : null) : ""}
      </p>
      {neu?.geheimnis ? (
        <div className="flex flex-col gap-3 rounded-lg bg-gelb-bg p-4 text-sm" role="status">
          <p className="font-semibold text-gelb">{t.einmal}</p>
          <dl className="grid gap-x-4 gap-y-1 sm:grid-cols-[9rem_1fr]">
            <dt className="text-muted">Payload-URL</dt>
            <dd className="break-all font-mono">{neu.url}</dd>
            <dt className="text-muted">{t.geheimnis}</dt>
            <dd className="break-all font-mono">{neu.geheimnis}</dd>
          </dl>
          <div className="flex flex-wrap gap-2">
            <Kopieren text={neu.url} label={t.urlKopieren} />
            <Kopieren text={neu.geheimnis} label={t.geheimnisKopieren} />
          </div>
          <ul className="list-disc pl-5 text-ink-2">
            <li>
              <span className="font-semibold">GitHub:</span> {t.github}
            </li>
            <li>
              <span className="font-semibold">Codeberg/Forgejo:</span> {t.forgejo}
            </li>
            <li>
              <span className="font-semibold">GitLab:</span> {t.gitlab}
            </li>
          </ul>
        </div>
      ) : null}
      <Meldung text={fehler} />
      <div className="flex flex-wrap gap-3">
        <button type="button" className={`${KNOPF} bg-petrol text-white hover:bg-petrol-dunkel`} onClick={einrichten}>
          {info.aktiv ? t.neu : t.einrichten}
        </button>
        {info.aktiv ? (
          <button
            type="button"
            className={`${KNOPF} border border-rot text-rot`}
            onClick={async () => {
              if (!window.confirm(t.abschaltenFrage)) return;
              const r = await senden(pfad, "DELETE");
              if (r.ok) {
                setNeu(null);
                router.refresh();
              } else setFehler(r.fehler.text);
            }}
          >
            {t.abschalten}
          </button>
        ) : null}
      </div>
    </section>
  );
}
