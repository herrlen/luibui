"use client";

import { useEffect, useState } from "react";

import { trackEvent } from "@/lib/analytics";
import { senden } from "@/lib/client-api";
import { useSprache } from "@/lib/i18n/Kontext";
import { zweisprachig } from "@/lib/i18n/sprache";

const TEXT = zweisprachig({
  de: {
    laeuft: "Wird bestätigt …",
    ok: "Danke, deine E-Mail-Adresse ist bestätigt. Du hast ein Projekt und drei Prüfungen gratis.",
    weiter: "Zur Übersicht",
  },
  en: {
    laeuft: "Confirming …",
    ok: "Thank you, your email address is confirmed. You have one project and three checks for free.",
    weiter: "Go to overview",
  },
});

export function Bestaetigen({ token }: { token: string }) {
  const t = TEXT[useSprache()];
  const [stand, setStand] = useState<"laeuft" | "ok" | "fehler">("laeuft");
  const [text, setText] = useState("");
  useEffect(() => {
    void (async () => {
      const r = await senden<{ bestaetigt: boolean }>("/auth/bestaetigen", "POST", { token });
      if (r.ok) {
        trackEvent("Account", "Signup completed");
        setStand("ok");
      } else {
        setStand("fehler");
        setText(r.fehler.text);
      }
    })();
  }, [token]);
  if (stand === "laeuft") return <p aria-live="polite">{t.laeuft}</p>;
  if (stand === "fehler")
    return (
      <p role="alert" className="rounded-lg bg-rot-bg px-4 py-3 text-rot">
        {text}
      </p>
    );
  return (
    <div className="flex flex-col gap-4" role="status">
      <p className="text-lg">{t.ok}</p>
      <a href="/" className="inline-flex h-12 w-fit items-center rounded-[10px] bg-petrol px-[22px] font-semibold text-white">
        {t.weiter}
      </a>
    </div>
  );
}
