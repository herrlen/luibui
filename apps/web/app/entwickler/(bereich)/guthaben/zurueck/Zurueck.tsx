"use client";

import { useEffect, useState } from "react";

import { senden } from "@/lib/client-api";
import { useSprache } from "@/lib/i18n/Kontext";
import { zweisprachig } from "@/lib/i18n/sprache";

const TEXT = zweisprachig({
  de: {
    abgebrochen: "Die Zahlung wurde abgebrochen. Es wurde nichts abgebucht.",
    bestaetigt: "Zahlung wird bestätigt …",
    danke: (n: number) => `Danke! Dein Guthaben: ${n} Prüfungen. Es geht gleich weiter …`,
    nichtBestaetigt: "PayPal hat die Zahlung nicht bestätigt. Es wurde nichts gutgeschrieben und nichts abgebucht.",
    zurueck: "Zurück",
  },
  en: {
    abgebrochen: "The payment was cancelled. Nothing was charged.",
    bestaetigt: "Confirming payment …",
    danke: (n: number) => `Thank you. Your credit: ${n} checks. Continuing in a moment …`,
    nichtBestaetigt: "PayPal did not confirm the payment. Nothing was credited and nothing was charged.",
    zurueck: "Back",
  },
});

// Back from PayPal: confirm the payment on the server, then reload where the purchase started.
export function Zurueck({ orderId, weiter, abgebrochen }: { orderId?: string; weiter: string; abgebrochen: boolean }) {
  const t = TEXT[useSprache()];
  const [meldung, setMeldung] = useState(abgebrochen ? t.abgebrochen : t.bestaetigt);
  const [fertig, setFertig] = useState(abgebrochen);
  useEffect(() => {
    if (abgebrochen || !orderId) return;
    void (async () => {
      const r = await senden<{ bezahlt: boolean; stand: number }>("/guthaben/bestaetigen", "POST", { order_id: orderId });
      if (r.ok && r.data.bezahlt) {
        setMeldung(t.danke(r.data.stand));
        setTimeout(() => window.location.assign(weiter), 1500);
        return;
      }
      setFertig(true);
      setMeldung(
        r.ok
          ? t.nichtBestaetigt
          : r.fehler.text,
      );
    })();
  }, [orderId, weiter, abgebrochen, t]);
  return (
    <div className="flex flex-col gap-4">
      <p className="text-lg" role="status" aria-live="polite">
        {meldung}
      </p>
      {fertig ? (
        <a href={weiter} className="inline-flex h-12 w-fit items-center rounded-[10px] bg-petrol px-[22px] font-semibold text-white">
          {t.zurueck}
        </a>
      ) : null}
    </div>
  );
}
