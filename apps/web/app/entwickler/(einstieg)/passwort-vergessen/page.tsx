import { aktuelleSprache } from "@/lib/i18n/server";
import { zweisprachig } from "@/lib/i18n/sprache";

import { PasswortVergessen } from "./PasswortVergessen";

const TEXT = zweisprachig({
  de: { titel: "Passwort vergessen", text: "Wir schicken dir einen Link, mit dem du ein neues Passwort festlegst." },
  en: { titel: "Forgot password", text: "We will send you a link to set a new password." },
});

export async function generateMetadata() {
  return { title: `${TEXT[await aktuelleSprache()].titel} – luibui` };
}

export default async function Page() {
  const t = TEXT[await aktuelleSprache()];
  return (
    <div className="mx-auto max-w-md rounded-[14px] border border-linie bg-surface p-8">
      <h1 className="font-display text-3xl font-bold">{t.titel}</h1>
      <p className="mt-1 text-sm text-muted">{t.text}</p>
      <div className="mt-6">
        <PasswortVergessen />
      </div>
    </div>
  );
}
