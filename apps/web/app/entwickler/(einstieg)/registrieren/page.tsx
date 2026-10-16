import { aktuelleSprache } from "@/lib/i18n/server";
import { zweisprachig } from "@/lib/i18n/sprache";

import { Registrieren } from "./Registrieren";

const TEXT = zweisprachig({
  de: {
    meta: "Registrieren",
    titel: "Kostenlos registrieren",
    text: "Eigener, privater Bereich für deine Pakete. Dateien liegen verschlüsselt in Deutschland.",
  },
  en: {
    meta: "Sign up",
    titel: "Sign up for free",
    text: "Your own private area for your packages. Files are stored encrypted in Germany.",
  },
});

export async function generateMetadata() {
  return { title: `${TEXT[await aktuelleSprache()].meta} – luibui` };
}

export default async function Page() {
  const t = TEXT[await aktuelleSprache()];
  return (
    <div className="mx-auto max-w-md rounded-[14px] border border-linie bg-surface p-8">
      <h1 className="font-display text-3xl font-bold">{t.titel}</h1>
      <p className="mt-1 text-sm text-muted">
        {t.text}
      </p>
      <div className="mt-6">
        <Registrieren />
      </div>
    </div>
  );
}
