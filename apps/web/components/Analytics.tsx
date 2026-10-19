"use client";

import { usePathname, useSearchParams } from "next/navigation";
import { useEffect } from "react";

import { initMatomo, scanStand, trackPage } from "@/lib/analytics";

/**
 * Reach measurement (ADR-004): once in the root layout, only when Matomo is on and the request
 * carries no objection. Counts every route change; useSearchParams needs a Suspense boundary
 * (in the layout). The address itself is read from window.location in lib/analytics.ts.
 */
export function Analytics({ siteId, nonce }: { siteId: string; nonce?: string }) {
  const pfad = usePathname();
  const suche = useSearchParams();
  useEffect(() => {
    initMatomo(nonce ? { siteId, nonce } : { siteId });
  }, [siteId, nonce]);
  useEffect(() => {
    trackPage();
  }, [pfad, suche]);
  return null;
}

/** Status of the scan on a report page; reports its end once (lib/analytics.ts scanStand). */
export function ScanVerfolgung({ id, status, ampel }: { id: string; status: string; ampel: string | null }) {
  useEffect(() => {
    scanStand(id, status, ampel);
  }, [id, status, ampel]);
  return null;
}
