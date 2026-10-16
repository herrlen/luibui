"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

import { senden } from "@/lib/client-api";
import { useSprache } from "@/lib/i18n/Kontext";

export function EinzelLoeschen({ id, name }: { id: string; name: string }) {
  const router = useRouter();
  const en = useSprache() === "en";
  const [laeuft, setLaeuft] = useState(false);
  return (
    <button
      type="button"
      disabled={laeuft}
      aria-label={en ? `Delete check ${name}` : `Prüfung ${name} löschen`}
      onClick={async () => {
        if (!window.confirm(en ? `Permanently delete the report “${name}”?` : `Bericht „${name}“ endgültig löschen?`)) return;
        setLaeuft(true);
        const r = await senden(`/scans/${id}`, "DELETE");
        setLaeuft(false);
        if (r.ok) router.refresh();
        else window.alert(r.fehler.text);
      }}
      className="text-sm text-muted underline hover:text-rot"
    >
      {en ? "Delete" : "Löschen"}
    </button>
  );
}
