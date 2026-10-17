import { aktuelleSprache, seitenTitel } from "@/lib/i18n/server";
import { sichererPfad } from "@/lib/i18n/sprache";

import { Zurueck } from "./Zurueck";

export const generateMetadata = () => seitenTitel("Zahlung", "Payment");

function lokal(pfad: string | undefined): string {
  return sichererPfad(pfad) ?? "/"; // never another site after the payment (SEC-8)
}

export default async function Seite({
  searchParams,
}: {
  searchParams: Promise<{ token?: string; weiter?: string; abgebrochen?: string }>;
}) {
  const p = await searchParams;
  const en = (await aktuelleSprache()) === "en";
  return (
    <div className="flex max-w-2xl flex-col gap-4">
      <h1 className="font-display text-3xl font-bold">{en ? "Top up credit" : "Guthaben aufladen"}</h1>
      <Zurueck orderId={p.token} weiter={lokal(p.weiter)} abgebrochen={p.abgebrochen === "1"} />
    </div>
  );
}
