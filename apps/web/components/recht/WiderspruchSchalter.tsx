import { headers } from "next/headers";

import { hatWiderspruch, headerSignal } from "@/lib/widerspruch";

/**
 * Toggle "Messung auf diesem Gerät deaktivieren/aktivieren" (privacy policy 3a, ADR-004). A plain
 * form to POST /widerspruch (lib/widerspruch-setzen.ts): works by keyboard and without JavaScript;
 * the server sets or deletes `luibui_widerspruch` and sends the browser back here. The state comes
 * from this request, so server and browser always show the same.
 */
export async function WiderspruchSchalter() {
  const h = await headers();
  const widersprochen = hatWiderspruch(h.get("cookie"));
  const signal = headerSignal(h);
  const stand = widersprochen
    ? "Die Reichweitenmessung ist in diesem Browser deaktiviert."
    : signal
      ? "Dein Browser sendet „Do Not Track“ oder „Global Privacy Control“. Wir messen deshalb nicht, auch ohne Widerspruch."
      : "Die Reichweitenmessung ist in diesem Browser aktiv.";
  return (
    <form
      method="post"
      action="/widerspruch"
      className="flex flex-col items-start gap-3 rounded-[14px] border border-linie bg-surface p-4"
    >
      <p id="messung-stand" className="text-ink">
        {stand}
      </p>
      <input type="hidden" name="messung" value={widersprochen ? "an" : "aus"} />
      <button
        type="submit"
        aria-describedby="messung-stand"
        className="inline-flex min-h-11 items-center rounded-[10px] border border-linie-stark bg-surface px-4 font-semibold text-ink hover:border-petrol"
      >
        {widersprochen ? "Messung in diesem Browser wieder aktivieren" : "Messung in diesem Browser deaktivieren"}
      </button>
    </form>
  );
}
