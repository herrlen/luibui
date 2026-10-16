"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

import { Feld, Knopf, Meldung } from "@/components/app/Formular";
import { senden } from "@/lib/client-api";
import { useSprache } from "@/lib/i18n/Kontext";
import { zweisprachig } from "@/lib/i18n/sprache";

const TEXT = zweisprachig({
  de: {
    textVor: "Unter einem Namespace veröffentlichst du Pakete im Register, zum Beispiel ",
    beispiel: "dein-name/paket",
    textNach: ". Namen, die sich mit einem bestehenden oder geschützten Namen verwechseln lassen, sind nicht möglich.",
    frage: (name: string) => `Namespace „${name}“ löschen?`,
    loeschen: "Löschen",
    ungueltig: "Ungültiger Name.",
    neu: "Neuer Namespace",
    platzhalter: "z. B. acme-tools",
    anlegen: "Anlegen",
  },
  en: {
    textVor: "You publish packages in the registry under a namespace, for example ",
    beispiel: "your-name/package",
    textNach: ". Names that can be confused with an existing or protected name are not possible.",
    frage: (name: string) => `Delete namespace “${name}”?`,
    loeschen: "Delete",
    ungueltig: "Invalid name.",
    neu: "New namespace",
    platzhalter: "e.g. acme-tools",
    anlegen: "Create",
  },
});

export type NamespaceInfo = { id: string; name: string; created_at: string };

/** Namespaces for the register (S4-1): the "org" in org/paket, several per account. */
export function Namespaces({ namespaces }: { namespaces: NamespaceInfo[] }) {
  const router = useRouter();
  const t = TEXT[useSprache()];
  const [fehler, setFehler] = useState<string | null>(null);
  const [laeuft, setLaeuft] = useState(false);
  return (
    <section
      id="namespaces"
      aria-labelledby="namespaces-titel"
      className="flex scroll-mt-6 flex-col gap-4 rounded-[14px] border border-linie bg-surface p-6"
    >
      <h2 id="namespaces-titel" className="font-display text-xl font-bold">
        Namespaces
      </h2>
      <p className="text-sm text-muted">
        {t.textVor}
        <span className="font-mono">{t.beispiel}</span>
        {t.textNach}
      </p>
      {namespaces.length ? (
        <ul className="flex flex-col divide-y divide-linie text-sm">
          {namespaces.map((n) => (
            <li key={n.id} className="flex items-center gap-4 py-2">
              <span className="font-mono font-semibold">{n.name}</span>
              <button
                type="button"
                className="ml-auto text-sm text-rot underline"
                onClick={async () => {
                  if (!window.confirm(t.frage(n.name))) return;
                  const r = await senden(`/namespaces/${encodeURIComponent(n.id)}`, "DELETE");
                  if (r.ok) router.refresh();
                  else setFehler(r.fehler.text);
                }}
              >
                {t.loeschen}
              </button>
            </li>
          ))}
        </ul>
      ) : null}
      <form
        method="post"
        className="flex flex-wrap items-end gap-3"
        onSubmit={async (e) => {
          e.preventDefault();
          const form = e.currentTarget;
          setFehler(null);
          setLaeuft(true);
          const r = await senden("/namespaces", "POST", { name: new FormData(form).get("name") });
          setLaeuft(false);
          if (r.ok) {
            form.reset();
            router.refresh();
          } else setFehler(typeof r.fehler.text === "string" ? r.fehler.text : t.ungueltig);
        }}
      >
        <Feld label={t.neu} name="name" placeholder={t.platzhalter} maxLength={39} autoComplete="off" required />
        <Knopf disabled={laeuft}>{t.anlegen}</Knopf>
      </form>
      <Meldung text={fehler} />
    </section>
  );
}
