import { Kontakt } from "@/components/recht/Kontakt";
import { aktuelleSprache } from "@/lib/i18n/server";

export async function generateMetadata() {
  return {
    title: (await aktuelleSprache()) === "en" ? "Contact – luibui" : "Kontakt – luibui",
    alternates: { canonical: "/kontakt" },
  };
}

export default function Seite() {
  return <Kontakt />;
}
