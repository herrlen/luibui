import { aktuelleSprache } from "@/lib/i18n/server";
import { zweisprachig } from "@/lib/i18n/sprache";

import { Anmelden } from "./Anmelden";

const TEXT = zweisprachig({
  de: { titel: "Anmelden", text: "Zu deinen Projekten und Prüfberichten." },
  en: { titel: "Log in", text: "To your projects and reports." },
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
        <Anmelden />
      </div>
    </div>
  );
}
