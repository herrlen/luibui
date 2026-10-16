import "server-only";

import { cookies } from "next/headers";

import { alsSprache, SPRACH_COOKIE, type Sprache } from "./sprache";

/** The UI language of this request, from the cookie set by the toggle; German otherwise. */
export async function aktuelleSprache(): Promise<Sprache> {
  return alsSprache((await cookies()).get(SPRACH_COOKIE)?.value);
}

/** Page title in the UI language, for `generateMetadata`. */
export async function seitenTitel(de: string, en: string): Promise<{ title: string }> {
  return { title: `${(await aktuelleSprache()) === "en" ? en : de} – luibui` };
}
