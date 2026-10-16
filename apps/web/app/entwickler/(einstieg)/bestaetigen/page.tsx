import { aktuelleSprache } from "@/lib/i18n/server";
import { zweisprachig } from "@/lib/i18n/sprache";

import { Bestaetigen } from "./Bestaetigen";

const TEXT = zweisprachig({
  de: { titel: "E-Mail bestätigen", unvollstaendig: "Der Link ist unvollständig. Bitte öffne ihn direkt aus der Mail." },
  en: { titel: "Confirm email", unvollstaendig: "The link is incomplete. Please open it directly from the email." },
});

export async function generateMetadata() {
  return { title: `${TEXT[await aktuelleSprache()].titel} – luibui` };
}

export default async function Seite({ searchParams }: { searchParams: Promise<{ token?: string }> }) {
  const { token } = await searchParams;
  const t = TEXT[await aktuelleSprache()];
  return (
    <div className="flex max-w-2xl flex-col gap-4">
      <h1 className="font-display text-3xl font-bold">{t.titel}</h1>
      {token ? <Bestaetigen token={token} /> : <p>{t.unvollstaendig}</p>}
    </div>
  );
}
