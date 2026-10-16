"use client";

import { useEffect, useState } from "react";

import { senden } from "@/lib/client-api";
import { useSprache } from "@/lib/i18n/Kontext";
import { zweisprachig } from "@/lib/i18n/sprache";

const TEXT = zweisprachig({
  de: { laeuft: "Wird bestätigt …", vor: "Erledigt. Du meldest dich ab jetzt mit ", nach: " an.", weiter: "Zum Konto" },
  en: { laeuft: "Confirming …", vor: "Done. From now on you log in with ", nach: ".", weiter: "Go to account" },
});

export function EmailBestaetigen({ token }: { token: string }) {
  const t = TEXT[useSprache()];
  const [stand, setStand] = useState<"laeuft" | "ok" | "fehler">("laeuft");
  const [text, setText] = useState("");
  useEffect(() => {
    void (async () => {
      const r = await senden<{ email: string }>("/auth/email-bestaetigen", "POST", { token });
      if (r.ok) {
        setStand("ok");
        setText(r.data.email);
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
      <p className="text-lg">
        {t.vor}
        <span className="font-semibold">{text}</span>
        {t.nach}
      </p>
      <a href="/konto" className="inline-flex h-12 w-fit items-center rounded-[10px] bg-petrol px-[22px] font-semibold text-white">
        {t.weiter}
      </a>
    </div>
  );
}
