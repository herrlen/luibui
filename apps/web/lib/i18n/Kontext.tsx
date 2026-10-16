"use client";

import { createContext, useContext, type ReactNode } from "react";

import type { Sprache } from "./sprache";

// The root layout reads the cookie and hands the language down; client components take it from
// here. Without a provider (unit tests) it is German, like the site.
const SpracheKontext = createContext<Sprache>("de");

export function SpracheAnbieter({ sprache, children }: { sprache: Sprache; children: ReactNode }) {
  return <SpracheKontext.Provider value={sprache}>{children}</SpracheKontext.Provider>;
}

export function useSprache(): Sprache {
  return useContext(SpracheKontext);
}
