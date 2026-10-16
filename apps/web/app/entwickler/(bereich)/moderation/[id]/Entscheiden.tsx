"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

import { Meldung } from "@/components/app/Formular";
import { senden } from "@/lib/client-api";
import { useSprache } from "@/lib/i18n/Kontext";
import { zweisprachig } from "@/lib/i18n/sprache";

const TEXT = zweisprachig({
  de: {
    titel: "Entscheidung",
    notiz: "Notiz an den Autor (optional)",
    fehlalarm: "Fehlalarm, Regel wird angepasst",
    bleibt: "Befund bleibt: vom Autor bestritten",
    hinweis:
      "„Fehlalarm“ heißt: die Regel wird angepasst, danach fällt der Befund bei der nächsten Prüfung weg. Bericht, Ampel und Note ändern sich durch die Entscheidung nicht.",
  },
  en: {
    titel: "Decision",
    notiz: "Note to the author (optional)",
    fehlalarm: "False alarm, rule will be adjusted",
    bleibt: "Finding stays: disputed by the author",
    hinweis:
      "“False alarm” means: the rule is adjusted, and the finding disappears at the next check. The report, traffic light and score do not change because of the decision.",
  },
});

const KNOPF =
  "inline-flex h-10 items-center rounded-[10px] border border-linie-stark bg-surface px-4 text-[15px] font-medium text-ink hover:border-petrol disabled:opacity-60";

/** The decision on a dispute. The owner sees it with the note at the finding. */
export function Entscheiden({ id }: { id: string }) {
  const router = useRouter();
  const t = TEXT[useSprache()];
  const [notiz, setNotiz] = useState("");
  const [fehler, setFehler] = useState<string | null>(null);
  const [laeuft, setLaeuft] = useState(false);

  async function entscheiden(ergebnis: "bestritten" | "fehlalarm") {
    setLaeuft(true);
    const r = await senden(`/moderation/einsprueche/${encodeURIComponent(id)}/entscheidung`, "POST", {
      ergebnis,
      notiz: notiz || null,
    });
    setLaeuft(false);
    if (!r.ok) return setFehler(r.fehler.text);
    router.push("/moderation");
    router.refresh();
  }

  return (
    <section className="flex flex-col gap-3 rounded-[14px] border border-linie bg-surface p-5">
      <h2 className="font-display text-lg font-bold">{t.titel}</h2>
      <label className="flex flex-col gap-1 text-sm">
        <span className="font-semibold">{t.notiz}</span>
        <textarea
          maxLength={2000}
          rows={3}
          value={notiz}
          onChange={(e) => setNotiz(e.target.value)}
          className="rounded-xl border border-linie-stark bg-surface px-3 py-2 text-base focus:border-petrol"
        />
      </label>
      <div className="flex flex-wrap gap-2">
        <button type="button" disabled={laeuft} onClick={() => void entscheiden("fehlalarm")} className={KNOPF}>
          {t.fehlalarm}
        </button>
        <button type="button" disabled={laeuft} onClick={() => void entscheiden("bestritten")} className={KNOPF}>
          {t.bleibt}
        </button>
      </div>
      <p className="text-xs text-muted">
        {t.hinweis}
      </p>
      <Meldung text={fehler} />
    </section>
  );
}
