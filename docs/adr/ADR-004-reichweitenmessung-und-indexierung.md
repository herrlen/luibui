# ADR-004: Reichweitenmessung mit eigenem Matomo, Indexierungsregeln

Status: **entschieden** (2026-10-19, Plan freigegeben von Len: Matomo wie bei inhouseticket,
wanalyse und wytboard, ohne Cookies, ohne Banner, mit Widerspruch; Indexierung). **Noch nicht
ausgerollt.**

## Kontext

Wir wollen wissen, wie luibui genutzt wird: wie viele Besucher von luibui.com einen Schnellscan
starten, sich registrieren und im Entwicklerbereich prüfen. Ohne Werbe-Tracking, ohne
Cookie-Banner, ohne fremde Dienste. Für die anderen Projekte des Betreibers läuft dafür schon ein
eigenes Matomo (`analytics.klatxt.de`, bei mittwald in Deutschland) hinter einem Proxy auf der
eigenen Domain. luibui prüft selbst Datenschutz; die Messung muss deshalb strenger sein als üblich:
Was jemand prüfen lässt (Repository-Adressen, Dateinamen, Paketnamen), darf Matomo nie erreichen.

CLAUDE.md und ENTWICKLERREGELN (A4, A11) sagten „kein Analytics“, „kein Tracking“. Len hat diese
Messung ausdrücklich freigegeben; beide Dateien sind angepasst (siehe Folgen).

Gleichzeitig: Die Suchmaschinen sollen luibui.com und das Register finden, app.luibui.com nie.
Bisher sperrte `robots.txt` den App-Host ganz und auf luibui.com `/schnellscan/` und `/bericht/`;
gesperrte Adressen sieht ein Crawler nie, also auch nicht ihr noindex.

## Entscheidungen

### Messung

- **Eigenes Matomo, Site-ID 7, eine Site für beide Hosts.** Cookieloses Matomo fasst einen Besuch
  über einen täglich wechselnden Prüfwert aus IP, Browser und Sprache zusammen; auf luibui.com und
  app.luibui.com gleich, damit der Weg Startseite → Registrierung ein Besuch ist.
- **First-Party-Proxy:** Der Browser lädt `/stat.js` und schickt an `/stat`, auf beiden Hosts
  (die Middleware lässt beide Pfade durch, `app/stat/route.ts`). `/stat` antwortet sofort mit 204
  und reicht danach (`after()`) an `MATOMO_URL/matomo.php` weiter. `idsite`, `rec`, `token_auth`
  und die gekürzte IP (`cip`: IPv4 /16, IPv6 /48) setzt nur der Server. Die Client-IP kommt aus
  `X-Forwarded-For`, von rechts gelesen, interne Hops (Ingress 100.64.0.0/10, private Netze,
  Loopback) übersprungen. Höchstens 16 KB Körper, 120 Aufrufe je IP und Minute (nur im
  Arbeitsspeicher, nach spätestens zwei Minuten vergessen).
- **Zwei Linien für die Daten.** (1) Der Browser (`lib/analytics.ts`) normalisiert Adresse,
  Referrer und Titel und schickt nur Ereignisse aus der festen Liste. (2) Der Proxy
  (`lib/matomo-params.ts`) nimmt nur Parameter einer Allowlist, baut `url` und `urlref` mit
  denselben Regeln neu, setzt `action_name` selbst aus der Adresse und verwirft jeden Aufruf mit
  fremdem Host oder einem Ereignis außerhalb der Liste. Auch ein manipulierter Browser kann Matomo
  so keine Freitexte schicken.
- **Härtung:** `disableCookies`, `disableBrowserFeatureDetection` (keine Auflösung, Plugins,
  Client Hints), `disablePerformanceTracking`, `setDoNotTrack`. Kein `enableLinkTracking`, kein
  `enableHeartBeatTimer`. Was trotzdem käme (`res`, `uadata`, `pf_*`, `_id` …), fällt am Proxy weg.
- **Tracker eingecheckt:** `apps/web/public/stat.js` ist `matomo.js` aus dem offiziellen Release
  5.14.1, byte-gleich mit inhouseticket und wytboard (SHA-256
  `cf75a64173bf9134e5013b1d6c5e00a63c5d5239cc952e3a0a99529facd0b344`, E2E prüft ihn). Zur
  Laufzeit kommt kein Code vom Matomo-Server. Die CSP bleibt unverändert: Das Skript fügt eigener
  Code mit Nonce ein (`'strict-dynamic'`), `/stat` ist `connect-src 'self'`.
- **Aus, solange nicht alles gesetzt ist:** ohne `MATOMO_URL` (https), `MATOMO_SITE_ID` (Zahl)
  und `MATOMO_TOKEN` kein Tracker, `/stat` antwortet 404. Das Token gehört einem Matomo-Benutzer
  mit Schreibrecht nur auf Site 7, nie einem Superuser.
- **Ein Client-Modul** (`initMatomo`, `trackPage`, `trackEvent`, `scanGestartet`, `scanStand`),
  einmal im Root-Layout (`components/Analytics.tsx`, `usePathname`/`useSearchParams` in
  Suspense), mit dem Nonce aus `x-nonce`. Je Routenwechsel `setReferrerUrl` (vorige Seite) →
  `setCustomUrl` → `setDocumentTitle(host/Titel)` → `trackPageView`; dieselbe Adresse nie
  zweimal, auch nicht beim ersten Laden. Die Adresse kommt aus `window.location`: im Browser
  steht `/pruefungen/…`, intern `/entwickler/pruefungen/…`.
- **Normalisierung über eine feste Routenliste** (`lib/analytics-url.ts`, Unit-Tests) statt
  Heuristik: Jede bekannte Route hat einen festen Pfad mit Platzhaltern (`/schnellscan/:id`,
  `/bericht/:id`, `/pruefungen/:id`, `/pruefungen/:id/dateien/:id`, `/projekte/:id`,
  `/konto/beleg/:id`, `/moderation/:id`, `/pakete/:ns/:name`) und einen allgemeinen Titel; was
  keiner Route entspricht, wird `/:unbekannt` („Seite“). Fragmente und Query-Parameter fallen weg
  (Tokens in `/bestaetigen?token=`, `/passwort-neu`, `/email-aendern`, PayPal-Rücksprung). Nur auf
  den indexierbaren öffentlichen Seiten bleiben `utm_*`, und nur mit einfachen Werten
  (`[A-Za-z0-9._+-]`, höchstens 64 Zeichen). Fremde Referrer nur mit ihrer Herkunft.
- **Scan-Ziele erreichen Matomo nie:** Git-Adresse und Datei gehen im Körper an die API, nie in
  die Adresse; Titel sind allgemein (auch der Prüfbericht mit Paketnamen in der Überschrift heißt
  nur „Prüfbericht“); Ereignisse tragen nur feste Wörter. E2E tippt eine Git-Adresse in den
  Schnellscan und prüft, dass sie weder in dem steht, was der Browser an `/stat` schickt, noch in
  dem, was Matomo erreicht.
- **Ereignisse** (nur diese, `EREIGNISSE` in `lib/analytics-url.ts`):

  | Kategorie | Aktion | Name | Auslöser |
  | --- | --- | --- | --- |
  | Marketing | CTA Click | `hero`, `unten`, `header`, `footer`, `beispielbericht`, `intensivscan` | Klick auf „Kostenlos registrieren“ bzw. „Intensivscan starten“ (`data-cta`) |
  | Scan | Started | `git`, `datei`, `projekt-upload`, `einzeldatei` | API hat die Prüfung angenommen (Schnellscan: `git`/`datei`; Projekt: `git`/`projekt-upload`; Einzelprüfung: `einzeldatei`) |
  | Scan | Completed | Gesamtampel `gruen`, `gelb`, `rot`, `gesperrt` | Berichtsseite sieht das Ende |
  | Scan | Failed | – | Berichtsseite sieht den Fehlschlag |
  | Report | Shared | – | Link zum Teilen erzeugt |
  | Report | Exported | `pdf`, `csv`, `json`, `sarif` | Klick auf einen Download (`data-export`) |
  | Account | Signup completed | – | Bestätigung der E-Mail-Adresse erfolgreich |
  | Account | Login | `password` | Anmeldung mit Passwort erfolgreich |

- **Einmal je Prüfung:** Ende und Fehlschlag zählen nur, wenn dieser Tab die Prüfung gestartet
  oder laufen gesehen hat, und nur einmal (Merkliste im Arbeitsspeicher des Moduls, kein
  Browser-Speicher). Das Nachladen alle zwei Sekunden, ein Neuladen oder ein alter Bericht zählen
  nicht. Webhook-Prüfungen und `luibui scan` starten nicht im Browser und zählen nicht.
- **Nicht gezählt:** der Pakettyp (skill, mcp-server …). Er steht nicht im Bericht
  (`spec/report.schema.json` hat kein Feld dafür, nur das Inventar der Engine kennt ihn). Ihn
  aufzunehmen hieße, das Berichtsformat und damit auch signierte Register-Aussagen zu ändern;
  dafür braucht es einen eigenen Task.
- **Register-Seiten `/pakete/<namespace>/<name>`:** Im Code erscheinen dort nur veröffentlichte
  Pakete (`GET /api/v1/register/pakete/{ns}/{name}/{version}` antwortet sonst 404). Trotzdem wird
  der Pfad immer zu `/pakete/:ns/:name` (Titel „Paket“): Die Adresse ist, was der Besucher tippt
  (ein Tippfehler oder ein geratener, nicht veröffentlichter Namespace landet mit derselben
  Adresse auf der 404-Seite), der Browser kann beides nicht unterscheiden, und ein Namespace kann
  der Name einer Person sein. Die Beliebtheit einzelner Pakete steht damit nicht in Matomo; wenn
  das gebraucht wird, kann die Paketseite (nur bei 200) eine Kennzeichnung für den Pfad setzen.

### Widerspruch

- **Schalter in der Datenschutzerklärung (Abschnitt 3a):** ein Formular an `POST /widerspruch`
  (beide Hosts, `lib/widerspruch-setzen.ts`), funktioniert ohne JavaScript und per Tastatur.
  `luibui_widerspruch=1`, `Domain=luibui.com` (wie das Sprachcookie), 400 Tage, `SameSite=Lax`,
  `Secure` auf https, **nicht** HttpOnly, damit das Skript es lesen kann. Nur von eigenen Seiten
  (`Sec-Fetch-Site`, `Origin`): Eine fremde Seite darf die Messung nicht heimlich wieder
  einschalten.
- **Dreifach geprüft:** (1) Das Root-Layout bindet den Tracker bei Cookie, `DNT: 1` oder
  `Sec-GPC: 1` gar nicht ein. (2) `lib/analytics.ts` prüft Cookie und
  `navigator.doNotTrack`/`globalPrivacyControl` vor dem Start und vor jedem Aufruf. (3) `/stat`
  antwortet bei Widerspruch 204 und reicht nichts weiter. Lokal (localhost, app.localhost) gilt
  das Cookie nur für den Host, auf dem es gesetzt wurde.
- **Kein Banner:** Im Browser landet nur Notwendiges (§ 25 Abs. 2 Nr. 2 TDDDG):
  `__Host-luibui_session`, `luibui_geraet` (beide von der API, nur app.luibui.com),
  `luibui_sprache` und `luibui_widerspruch` (beide nur nach Klick). Kein lokaler Speicher, kein
  sessionStorage, kein IndexedDB, kein Service Worker, keine fremden Hosts
  (`e2e/speicher.spec.ts`). Die Messung selbst speichert nichts im Browser und stützt sich auf
  berechtigtes Interesse (Art. 6 Abs. 1 lit. f DSGVO) mit Widerspruch.
- **Datenschutzerklärung:** Abschnitte 3, 3a, 7, 8, 9, 13, Stand 19. Oktober 2026, im Code als
  „ENTWURF – anwaltlich prüfen“ markiert. Offen für die Prüfung: ob § 25 Abs. 1 TDDDG trotzdem
  greift, weil das Skript im Browser läuft und Adresse, Referrer und lokale Uhrzeit liest. Sieht
  die Prüfung das so, braucht die Messung eine Einwilligung (dann Banner oder `MATOMO_*` leer).

### Indexierung (SEO-1)

- **app.luibui.com:** `X-Robots-Tag: noindex, nofollow` auf jeder Antwort (Middleware für Seiten,
  `next.config.ts` für alles, was die Middleware nicht sieht: statische Dateien, `/healthz`,
  `robots.txt`, `/stat`), dazu `<meta name="robots" content="noindex, nofollow">` aus den Layouts
  `(einstieg)` und `(bereich)`. `robots.txt` des App-Hosts sperrt nicht mehr (`Allow: /`).
- **API:** Die API setzt `X-Robots-Tag` selbst (`sicherheitsheader.py`), auf api.luibui.com und
  hinter dem Proxy der Web-App; Next.js fügt Antworten von Rewrites zu externen Zielen keine
  Header aus `next.config.ts` hinzu (lokal gemessen).
- **luibui.com:** noindex per Header auf `/schnellscan/*`, `/bericht/*`, `/badge/*`, `/healthz`,
  `/stat`, `/stat.js`; die Berichtsseiten zusätzlich per Meta. `robots.txt`: `Allow: /`,
  `Disallow: /api/` (bleibt: die API hat keine Seiten, und Archiv-Downloads sollen nicht gecrawlt
  werden; noindex tragen sie trotzdem), `Sitemap: https://luibui.com/sitemap.xml`. Das Register
  `/pakete` und alle veröffentlichten Pakete bleiben indexierbar und in der Sitemap.
- **Feste Herkunft:** Sitemap, `Sitemap:`-Zeile und kanonische Adressen nutzen
  `https://luibui.com` (`BASIS_URL` in `lib/seo.ts`, `metadataBase` im Root-Layout), nie den
  Host-Header. Kanonische Adressen jetzt auf allen öffentlichen Seiten, auch Impressum,
  Datenschutz, Nutzungsbedingungen, Widerruf und Kontakt.
- **www:** `www.luibui.com` → `https://luibui.com/…` macht der Virtual Host bei mittwald (301,
  `docs/infra-kapazitaet.md`). Erreicht eine solche Anfrage doch die App, antwortet die
  Middleware ebenfalls mit 301 auf die feste Herkunft.

## Alternativen

- **Keine Messung:** bisheriger Stand; ohne Zahlen bleibt offen, ob Schnellscan und Registrierung
  funktionieren.
- **Matomo mit Cookies und Einwilligung:** Banner auf einer Seite, die Datenschutz prüft, und
  weniger aussagekräftige Zahlen (viele lehnen ab).
- **Server-Logs auswerten:** luibui schreibt bewusst keine Zugriffsprotokolle (Datenschutz §3).
- **Heuristische Normalisierung wie bei wytboard** (Segmente mit Ziffern → `:id`): ein Paketname
  ohne Ziffern käme durch. Die feste Routenliste ist strenger; eine neue Seite braucht einen
  Eintrag, sonst erscheint sie als `/:unbekannt`.

## Folgen

- Neue Seite → Eintrag in `OEFFENTLICH` oder `APP` in `lib/analytics-url.ts`. Neues Ereignis →
  `EREIGNISSE`, Tabelle oben, Abschnitt 3a der Datenschutzerklärung und ein Test.
- Neuer Eintrag im Browser (Cookie, Speicher) → Tabelle in Abschnitt 8 und Allowlist in
  `e2e/speicher.spec.ts`.
- `CLAUDE.md` (Datenschutz und Hosting), `ENTWICKLERREGELN.md` A4/A11 und `docs/drittdienste.md`
  nennen die Ausnahme.
- Neue Entwicklungsabhängigkeit `@playwright/test` 1.64.0 (Apache-2.0) für `pnpm test:e2e`; der
  Lauf braucht keine API und keine Datenbank (Stand-ins in `e2e/fake-api.mjs` und im Test).
- Matomo selbst (Len): Site 7 mit `https://luibui.com` und `https://app.luibui.com`, Rohdaten nach
  12 Monaten löschen (Zusage der Datenschutzerklärung), Token-Benutzer nur mit Schreibrecht auf
  Site 7; siehe `docs/infra-kapazitaet.md`.
