import { aktuelleSprache } from "@/lib/i18n/server";
import { zweisprachig } from "@/lib/i18n/sprache";

import { PasswortNeu } from "./PasswortNeu";

const TEXT = zweisprachig({
  de: { titel: "Neues Passwort", unvollstaendig: "Der Link ist unvollständig. Bitte öffne ihn direkt aus der Mail." },
  en: { titel: "New password", unvollstaendig: "The link is incomplete. Please open it directly from the email." },
});

export async function generateMetadata() {
  return { title: `${TEXT[await aktuelleSprache()].titel} – luibui` };
}

export default async function Page({ searchParams }: { searchParams: Promise<{ token?: string }> }) {
  const { token } = await searchParams;
  const t = TEXT[await aktuelleSprache()];
  return (
    <div className="mx-auto max-w-md rounded-[14px] border border-linie bg-surface p-8">
      <h1 className="font-display text-3xl font-bold">{t.titel}</h1>
      <div className="mt-6">
        {token ? <PasswortNeu token={token} /> : <p>{t.unvollstaendig}</p>}
      </div>
    </div>
  );
}
