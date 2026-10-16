"use client";

import { useId, useState } from "react";

import { LABELS } from "@/lib/format";
import { useSprache } from "@/lib/i18n/Kontext";
import { type Sprache, zweisprachig } from "@/lib/i18n/sprache";
import { SCHWERE_STIL } from "@/lib/schwere";
import type { Befund, BefundStatus } from "@/lib/types";

import { BefundStatusSteuerung, StatusMarke } from "../app/BefundStatus";
import { Kopieren } from "../Kopieren";

// Everything from the package (title, path, evidence) is rendered as plain text; React escapes it.
// Never dangerouslySetInnerHTML, never Markdown (CLAUDE.md rule 6).
export { SCHWERE_STIL } from "@/lib/schwere";

const TEXT = zweisprachig({
  de: {
    ganzesPaket: "ganzes Paket",
    sicherheit: "Sicherheit",
    dsgvo: "DSGVO",
    hochgestuft: "hochgestuft von",
    inDatei: "In der Datei zeigen",
    belegAus: "Beleg aus",
    beheben: "So behebst du es: ",
    fixKopieren: "Fix kopieren",
    prompt: "Prompt für Claude Code oder andere Coding-Agents:",
    promptKopieren: "Fix-Prompt kopieren",
  },
  en: {
    ganzesPaket: "whole package",
    sicherheit: "Security",
    dsgvo: "GDPR",
    hochgestuft: "raised from",
    inDatei: "Show in file",
    belegAus: "Evidence from",
    beheben: "How to fix it: ",
    fixKopieren: "Copy fix",
    prompt: "Prompt for Claude Code or other coding agents:",
    promptKopieren: "Copy fix prompt",
  },
});

export function ort(b: Befund, sprache: Sprache = "de"): string {
  return b.datei ? `${b.datei}${b.zeile ? `:${b.zeile}` : ""}` : TEXT[sprache].ganzesPaket;
}

/** Engine texts mark names with backticks. Shown in code type, still as plain text. */
export function MitCode({ text }: { text: string }) {
  return (
    <>
      {text.split(/`([^`\n]+)`/).map((teil, i) =>
        i % 2 ? (
          <code key={i} className="rounded bg-grund px-1 font-mono text-[0.9em]">
            {teil}
          </code>
        ) : (
          teil
        ),
      )}
    </>
  );
}

/** ``scanId``: the owner's check in a project, where the status can be changed (S3-7). */
export function BefundKarte({
  b,
  offen = false,
  status,
  scanId,
}: {
  b: Befund;
  offen?: boolean;
  status?: BefundStatus;
  scanId?: string;
}) {
  const [auf, setAuf] = useState(offen);
  const id = useId();
  const sprache = useSprache();
  const t = TEXT[sprache];
  const l = LABELS[sprache];
  // Finding texts come from the engine and stay German (I18N-1).
  const engineLang = sprache === "de" ? undefined : "de";
  return (
    <article className="rounded-[14px] border border-linie bg-surface">
      <h3 className="m-0">
        <button
          type="button"
          aria-expanded={auf}
          aria-controls={id}
          onClick={() => setAuf(!auf)}
          className="flex w-full flex-wrap items-center gap-x-3 gap-y-1.5 rounded-[14px] p-5 text-left"
        >
          <span className={`rounded-md px-2 py-0.5 text-xs font-semibold ${SCHWERE_STIL[b.schwere]}`}>
            {l.schwere[b.schwere]}
          </span>
          <StatusMarke status={status} />
          <span lang={engineLang} className="min-w-0 flex-1 text-base font-semibold">
            {b.titel}
          </span>
          <span aria-hidden="true" className="text-lg leading-none text-muted sm:order-last">
            {auf ? "−" : "+"}
          </span>
          <span className="w-full break-all font-mono text-xs text-muted sm:w-auto">{ort(b, sprache)}</span>
        </button>
      </h3>
      <div id={id} hidden={!auf} className="border-t border-linie px-5 pb-5 pt-4">
        <p className="font-mono text-xs text-muted">
          {b.rule_id} · {b.achse === "dsgvo" ? t.dsgvo : t.sicherheit}
          {b.hochgestuft_von ? ` · ${t.hochgestuft} ${l.schwere[b.hochgestuft_von]}` : ""}
        </p>
        <p lang={engineLang} className="mt-3 text-[15px] leading-[1.6] text-ink-2">
          <MitCode text={b.erklaerung} />
        </p>
        {scanId && b.datei ? (
          <a
            href={`/pruefungen/${encodeURIComponent(scanId)}/dateien?pfad=${encodeURIComponent(b.datei)}${b.zeile ? `&zeile=${b.zeile}` : ""}`}
            className="mt-2 inline-block text-sm text-petrol underline"
          >
            {t.inDatei}
          </a>
        ) : null}
        {b.beleg ? (
          <figure className="mt-3">
            <figcaption className="text-xs text-muted">
              {t.belegAus} {ort(b, sprache)}
            </figcaption>
            <pre className="mt-1 overflow-x-auto whitespace-pre rounded-lg bg-grund p-3 font-mono text-xs">
              {b.beleg}
            </pre>
          </figure>
        ) : null}
        <p className="mt-3 text-sm">
          <span className="font-semibold">{t.beheben}</span>
          <span lang={engineLang}>
            <MitCode text={b.fix} />
          </span>
        </p>
        {b.fix ? (
          <div className="mt-2">
            <Kopieren text={b.fix} label={t.fixKopieren} />
          </div>
        ) : null}
        {b.fix_prompt ? (
          <div className="mt-3 flex flex-col gap-2">
            <span className="text-xs text-muted">{t.prompt}</span>
            <pre className="overflow-x-auto whitespace-pre-wrap rounded-lg bg-grund p-3 font-mono text-xs">
              {b.fix_prompt}
            </pre>
            <div>
              <Kopieren text={b.fix_prompt} label={t.promptKopieren} />
            </div>
          </div>
        ) : null}
        {scanId && b.fingerprint ? (
          <BefundStatusSteuerung scanId={scanId} fingerprint={b.fingerprint} status={status} />
        ) : null}
      </div>
    </article>
  );
}
