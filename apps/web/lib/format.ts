// Formatting in one place (ENTWICKLERREGELN B): Europe/Berlin, German by default. The UI language
// (I18N-1) is an optional last argument; exports (CSV, SARIF) keep using the German defaults.

import { LOCALE, type Sprache, zweisprachig } from "./i18n/sprache";

const DATUM: Record<Sprache, Intl.DateTimeFormat> = {
  de: new Intl.DateTimeFormat(LOCALE.de, { dateStyle: "medium", timeStyle: "short", timeZone: "Europe/Berlin" }),
  en: new Intl.DateTimeFormat(LOCALE.en, { dateStyle: "medium", timeStyle: "short", timeZone: "Europe/Berlin" }),
};
const TAG: Record<Sprache, Intl.DateTimeFormat> = {
  de: new Intl.DateTimeFormat(LOCALE.de, { dateStyle: "long", timeZone: "Europe/Berlin" }),
  en: new Intl.DateTimeFormat(LOCALE.en, { dateStyle: "long", timeZone: "Europe/Berlin" }),
};

export function datumZeit(iso: string, sprache: Sprache = "de"): string {
  return DATUM[sprache].format(new Date(iso));
}

export function datum(iso: string, sprache: Sprache = "de"): string {
  return TAG[sprache].format(new Date(iso));
}

export function zahl(n: number, sprache: Sprache = "de", stellen = 1): string {
  return n.toLocaleString(LOCALE[sprache], { maximumFractionDigits: stellen });
}

export function groesse(bytes: number, sprache: Sprache = "de"): string {
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${zahl(kb, sprache)} KB`;
  return `${zahl(kb / 1024, sprache)} MB`;
}

/** Labels for values that come from the API. Green is never "safe", in either language. */
export const LABELS = zweisprachig({
  de: {
    ampel: {
      gruen: "Grün",
      gelb: "Gelb",
      rot: "Rot",
      gesperrt: "Gesperrt",
      nicht_bewertet: "nicht bewertet",
    } as Record<string, string>,
    freigabe: {
      freigegeben: "freigegeben",
      pruefung_noetig: "Prüfung nötig",
      blockiert: "blockiert",
    } as Record<string, string>,
    schwere: { K: "Kritisch", H: "Hoch", M: "Mittel", N: "Niedrig", I: "Info" } as Record<string, string>,
    umfang: {
      paket: "Paket",
      auswahl: "Dateiauswahl ohne Manifest",
      einzeldatei: "Einzeldatei",
    } as Record<string, string>,
    status: { wartend: "wartet", laeuft: "läuft", fertig: "fertig", fehlgeschlagen: "fehlgeschlagen" } as Record<
      string,
      string
    >,
    befundStatus: {
      offen: "Offen",
      behoben: "Behoben",
      akzeptiert: "Akzeptiert",
      bestritten: "Bestritten",
    } as Record<string, string>,
    moderation: {
      bestritten: "Vom Autor bestritten",
      fehlalarm: "Fehlalarm, Regel angepasst",
    } as Record<string, string>,
  },
  en: {
    ampel: {
      gruen: "Green",
      gelb: "Yellow",
      rot: "Red",
      gesperrt: "Blocked",
      nicht_bewertet: "not rated",
    },
    freigabe: {
      freigegeben: "approved",
      pruefung_noetig: "review needed",
      blockiert: "blocked",
    },
    schwere: { K: "Critical", H: "High", M: "Medium", N: "Low", I: "Info" },
    umfang: {
      paket: "Package",
      auswahl: "File selection without manifest",
      einzeldatei: "Single file",
    },
    status: { wartend: "waiting", laeuft: "running", fertig: "done", fehlgeschlagen: "failed" },
    befundStatus: {
      offen: "Open",
      behoben: "Fixed",
      akzeptiert: "Accepted",
      bestritten: "Disputed",
    },
    moderation: {
      bestritten: "Disputed by the author",
      fehlalarm: "False alarm, rule adjusted",
    },
  },
});

// German labels under their old names, for the exports and existing callers.
export const AMPEL_TEXT = LABELS.de.ampel;
export const FREIGABE_TEXT = LABELS.de.freigabe;
export const SCHWERE_TEXT = LABELS.de.schwere;
export const UMFANG_TEXT = LABELS.de.umfang;
export const STATUS_TEXT = LABELS.de.status;
/** S3-7: the status of a finding as the owner set it, or as the next check found it. */
export const BEFUND_STATUS_TEXT = LABELS.de.befundStatus;
/** luibui's decision on a dispute (Konzept §6). */
export const MODERATION_TEXT = LABELS.de.moderation;

/** One label for a finding's status, as the developer area shows it; "" for an open finding. */
export function statusLabel(
  st: { status: string; moderation: string | null } | null | undefined,
  sprache: Sprache = "de",
): string {
  if (!st || st.status === "offen") return "";
  const l = LABELS[sprache];
  return st.moderation ? (l.moderation[st.moderation] ?? st.moderation) : (l.befundStatus[st.status] ?? st.status);
}
