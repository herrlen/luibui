"use client";

import { senden } from "@/lib/client-api";
import { useSprache } from "@/lib/i18n/Kontext";

export function Abmelden() {
  const en = useSprache() === "en";
  return (
    <button
      type="button"
      className="rounded-[10px] border border-linie bg-surface px-4 py-2 font-semibold hover:border-petrol"
      onClick={async () => {
        await senden("/auth/abmelden", "POST");
        window.location.assign("/anmelden");
      }}
    >
      {en ? "Log out" : "Abmelden"}
    </button>
  );
}
