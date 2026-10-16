import type { Sprache } from "./i18n/sprache";
import type { Herkunft } from "./types";

// How the origin check (S5-7, H03) is shown: never blocking, but a mismatch is marked as visibly
// as new rights are. Texts are fixed; repository, tag and paths are shown as text by the caller.
export type HerkunftAnzeige = { ton: "gruen" | "gelb" | "rot" | "neutral"; titel: string; text: string };

export function herkunftAnzeige(h: Herkunft | null | undefined, sprache: Sprache = "de"): HerkunftAnzeige {
  const en = sprache === "en";
  switch (h?.status) {
    case "uebereinstimmend":
      return {
        ton: "gruen",
        titel: (en ? `Matches Git tag ${h.tag ?? ""}` : `Stimmt mit dem Git-Tag ${h.tag ?? ""} überein`).trim(),
        text: en
          ? "Every file of the package is in the stated repository exactly as it is."
          : "Alle Dateien des Pakets liegen genau so im angegebenen Repository.",
      };
    case "abweichend":
      return {
        ton: "rot",
        titel: en ? "Differs from the Git repository" : "Weicht vom Git-Repository ab",
        text:
          h.hinweis ??
          (en
            ? "The package does not match the stated repository."
            : "Das Paket stimmt nicht mit dem angegebenen Repository überein."),
      };
    case "kein_tag":
      return {
        ton: "gelb",
        titel: en ? "No matching Git tag" : "Kein passender Git-Tag",
        text:
          h.hinweis ??
          (en ? "The repository has no tag for this version." : "Im Repository gibt es keinen Tag zu dieser Version."),
      };
    case "nicht_pruefbar":
      return {
        ton: "gelb",
        titel: en ? "Origin could not be checked" : "Herkunft nicht prüfbar",
        text:
          h.hinweis ??
          (en ? "The repository could not be compared." : "Das Repository ließ sich nicht abgleichen."),
      };
    case "keine_angabe":
      return {
        ton: "neutral",
        titel: en ? "No repository stated" : "Kein Repository angegeben",
        text: en ? "luibui.json names no Git repository." : "luibui.json nennt kein Git-Repository.",
      };
    default:
      return {
        ton: "neutral",
        titel: en ? "Origin not checked" : "Herkunft nicht geprüft",
        text: en
          ? "This version was published before the origin check existed."
          : "Diese Version wurde vor dem Herkunftsabgleich veröffentlicht.",
      };
  }
}
