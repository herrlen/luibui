import { aktuelleSprache } from "@/lib/i18n/server";

import { Kontaktformular } from "./Kontaktformular";
import { KONTAKT, Rechtstext } from "./Rechtstext";

export async function Kontakt() {
  const en = (await aktuelleSprache()) === "en";
  return (
    <Rechtstext titel="Kontakt" titelEn="Contact" stand="27. September 2026" rechtlich={false}>
      {en ? (
        <p>
          Questions, reports of false alarms or missed findings, security reports: write to us using the form or
          directly at <a href={`mailto:${KONTAKT}`}>{KONTAKT}</a>.
        </p>
      ) : (
        <p>
          Fragen, Hinweise auf Fehlalarme oder übersehene Befunde, Sicherheitsmeldungen: Schreib uns über das Formular
          oder direkt an <a href={`mailto:${KONTAKT}`}>{KONTAKT}</a>.
        </p>
      )}
      <Kontaktformular />
    </Rechtstext>
  );
}
