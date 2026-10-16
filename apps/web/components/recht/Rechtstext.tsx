import type { ReactNode } from "react";

import { aktuelleSprache } from "@/lib/i18n/server";

export { KONTAKT } from "./adresse";

/**
 * Frame of the legal pages. They exist in German only (I18N-1): in the English UI a short note
 * says so, and the text itself is marked `lang="de"`. No translated legal text is invented.
 */
export async function Rechtstext({
  titel,
  stand,
  children,
  titelEn,
  rechtlich = true,
}: {
  titel: string;
  stand: string;
  children: ReactNode;
  /** Only for pages that are translated (contact): the English title. */
  titelEn?: string;
  /** false: an ordinary page, translated, no "only German is binding" note. */
  rechtlich?: boolean;
}) {
  const en = (await aktuelleSprache()) === "en";
  const deutsch = en && rechtlich;
  return (
    <article className="flex max-w-3xl flex-col gap-8 pb-8 pt-10 text-[15px] leading-[1.65] text-ink-2 [&_a]:text-petrol [&_a]:underline [&_h2]:font-display [&_h2]:text-2xl [&_h2]:font-bold [&_h2]:tracking-[-0.01em] [&_h2]:text-ink [&_h3]:font-semibold [&_h3]:text-ink [&_section]:flex [&_section]:flex-col [&_section]:gap-3 [&_ul]:list-disc [&_ul]:pl-6">
      <h1
        lang={deutsch ? "de" : undefined}
        className="font-display text-4xl font-bold tracking-[-0.01em] text-ink sm:text-5xl"
      >
        {en && titelEn ? titelEn : titel}
      </h1>
      {deutsch ? (
        <p lang="en" className="rounded-lg border border-linie bg-surface px-4 py-3 text-sm text-ink">
          This page is available in German only. The German version is the only legally binding one.
        </p>
      ) : null}
      <div lang={deutsch ? "de" : undefined} className="contents">
        {children}
      </div>
      <p className="text-sm text-muted">
        {en ? "Last updated" : "Stand"}: <span lang={en ? "de" : undefined}>{stand}</span>
      </p>
    </article>
  );
}

export function Zeilen({ zeilen }: { zeilen: [string, ReactNode][] }) {
  return (
    <dl className="flex flex-col divide-y divide-linie rounded-[14px] border border-linie bg-surface">
      {zeilen.map(([was, text]) => (
        <div key={was} className="grid gap-1 p-4 sm:grid-cols-[200px_1fr] sm:gap-4">
          <dt className="font-semibold text-ink">{was}</dt>
          <dd>{text}</dd>
        </div>
      ))}
    </dl>
  );
}
