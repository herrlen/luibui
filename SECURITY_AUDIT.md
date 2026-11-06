# Krypto- & Sicherheits-Audit – luibui

Stand: 06.11.2026 · Basis `origin/main` @ `5351796` · Modus: `fix` (freigegeben von Len)
Grundlage: OWASP ASVS 4/5, OWASP Cryptographic/Password Storage Cheat Sheets, BSI TR-02102, DSGVO Art. 32.
Branch `security/krypto-audit`, Umsetzung siehe Abschnitt „Umsetzung“ am Ende.

## Kurzfazit

luibui ist kryptografisch sauber gebaut: nur `cryptography`, `argon2-cffi`, `pyotp` und `age`, Zufall nur aus
`secrets`/`os.urandom`, alle Tokens 256 Bit und nur als SHA-256 gespeichert, Passwörter mit Argon2id,
Projektdateien mit AES-256-GCM pro Projekt (Datenschlüssel mit AAD an Projekt bzw. Datensatz gebunden),
TOTP- und Webhook-Secrets verschlüsselt, Webhooks per HMAC über den Rohinhalt mit `compare_digest` und
Zustell-ID gegen Wiederholung, Ed25519-Signaturen für das Register, Datenbank-Backups mit `age`. Die
Git-Historie ist frei von Secrets (gitleaks, 228 Commits), die Python-Abhängigkeiten ohne bekannte Lücken.

Die Lücken lagen an drei Stellen:
1. **Schlüsselverwaltung:** `MASTER_KEY` war nicht rotierbar („Never rotate by replacing it“), gespeicherte
   Geheimnisse hatten kein `keyId`/einheitliches Format, und der Master-Key wurde direkt als AES-Schlüssel und
   als HMAC-Schlüssel (Gerätecookie) benutzt, ohne HKDF-Trennung.
2. **HSTS fehlte** auf luibui.com, app.luibui.com und api.luibui.com.
3. Kleinigkeiten: kein Rehash-on-Login für Argon2-Hashes mit alten Parametern, eine moderate Lücke in einer
   Dev-Abhängigkeit (`minimatch`).

Kein Finding ist „Kritisch“ oder „Hoch“. Alle im Code lösbaren Findings sind auf dem Branch behoben.

| Phase | Ampel vorher → nachher | Kurz |
|---|---|---|
| 1 Transport | 🟡 → 🟢 | `__Host-`-Cookie, SMTP mit STARTTLS-Pflicht, nur HTTPS ausgehend; HSTS fehlte (F-01, behoben). Offen nur stack-intern (F-06, Prüfen) |
| 2 Data at Rest | 🟡 → 🟢 | AES-256-GCM mit AAD, Dateien pro Projekt; Format ohne `keyId` (F-02, behoben); K2 bewusst Klartext (F-07) |
| 3 Passwörter | 🟢 | Argon2id (t=3, m=64 MiB, p=4), timing-gleich bei unbekannter Adresse, Rate-Limits; Rehash fehlte (F-03, behoben) |
| 4 Tokens/Sessions | 🟢 | CSPRNG 256 Bit, SHA-256, einmalige Links, Session neu bei Login, Logout serverseitig, Webhook-HMAC + Replay-Schutz |
| 5 Schlüssel/Secrets | 🟡 → 🟢 | Historie sauber, Secrets nur im Stack; Rotation/HKDF fehlten (F-02, behoben). Zweitsicherung Prüfen (F-09) |
| 6 Verbotene Muster | 🟢 | keine Fundstelle im eigenen Code (`Math.random` nur in E2E-Test und im mitgelieferten Matomo-`stat.js`) |
| 8 Basis-Checks | 🟢 | CSP mit Nonce, nosniff, Frame-, Referrer-, Permissions-Policy; `/docs` nur außerhalb Produktion; `minimatch` (F-04, behoben) |
| 9 DSGVO | – | Textbaustein unten |

---

## Phase 0 – Inventar

**Stack:** Python 3.12 (uv-Workspace): FastAPI + SQLAlchemy 2 + Alembic (`apps/api`), Job-Worker (`apps/worker`),
Betrieb/Backup (`apps/ops`), Engine `luibui-scan`, CLI `luibui`, `luibui-install`. Web: Next.js 15.5, React 19,
Tailwind 4 (`apps/web`, luibui.com und app.luibui.com per Host-Middleware). Krypto: `cryptography` (AES-GCM,
HKDF, Ed25519), `argon2-cffi`, `pyotp`, `age` (Backups).

**Datenspeicher:**
- PostgreSQL 17 als Container im mittwald-Stack (Volume `pgdata`), nächtlicher `pg_dump` mit Restore-Test,
  `age`-verschlüsselt im Volume `luibui-backup`; mittwald-Projektbackup aller Volumes (30 Tage)
- Volume `luibui-projects`: Projekt- und Paketdateien, nur AES-256-GCM-verschlüsselt (`storage/`)
- Volume `luibui-scratch`: entpackte Uploads pro Job, im `finally` gelöscht
- Kein Redis; Rate-Limits im Prozessspeicher (`ratelimit.py`)

**Externe Verbindungen:** SMTP `mail.agenturserver.de:587` (STARTTLS), PayPal REST (`api-m.paypal.com`, HTTPS,
Webhook-Prüfung über PayPals `verify-webhook-signature`), Git-Clones nur HTTPS-Allowlist (github.com,
codeberg.org, gitlab.com), LLM über `LLM_BASE_URL` (mittwald AI Hosting), eigenes Matomo über den Proxy
`/stat`, eingehende Push-Webhooks (GitHub, Forgejo/Gitea, GitLab).

### Datenklassifizierung

| Klasse | Objekt (Tabelle.Spalte bzw. Ort) | Schutz |
|---|---|---|
| K3 | `users.password_hash` | Argon2id ✓ |
| K3 | `users.totp_secret_enc` | AES-256-GCM, AAD `totp:<userId>` ✓ (Format: F-02) |
| K3 | `projects.data_key_enc`, `packages.data_key_enc` | AES-256-GCM mit Master-Key, AAD = ID ✓ (Format: F-02) |
| K3 | `projects.webhook_secret_enc` | AES-256-GCM, AAD `webhook:<projectId>` ✓ (Format: F-02) |
| K3 | `sessions.secret_hash`, `tokens.token_hash` (+ `prefix`), `email_tokens.secret_hash`, `scans.share_token_hash` | SHA-256 von 256-Bit-Zufall ✓ |
| K3 | Env: `MASTER_KEY`, `REGISTER_SIGNING_KEY`, `POSTGRES_PASSWORD`, `*_DB_PASSWORD`, `SMTP_PASSWORD`, `PAYPAL_SECRET`, `MATOMO_TOKEN` | nur im mittwald-Stack, `SecretStr`, nie an Worker/Prüfprozesse ✓ |
| K2 | `users.email`, `payments.kaeufer_email`, `email_tokens.neue_email` | Klartext (Login-Suche), siehe F-07 |
| K2/K1 | `stored_files` (Pfade), Dateien im Volume | Inhalte AES-256-GCM ✓, Pfade Klartext |
| K2/K1 | `scans.report`, `findings.*` (Belege mit maskierten Secrets), `finding_status.begruendung` | Klartext, siehe F-07 |
| K1 | `audit_log` (nur Metadaten), `jobs`, `webhook_lieferungen`, Logs (Access-Log aus, Fehler ohne Inhalte) | – |
| K1 | Client-IPs | nur im Speicher des Rate-Limiters, kein Access-Log ✓ |
| K0 | Register (veröffentlichte Pakete, Signaturen, öffentlicher Schlüssel), Marketingseiten | – |

**Wo liegen Secrets:** Produktion nur als Umgebungsvariablen im mittwald-Stack (`infra/mittwald-stack.yml` mit
`${…}`). `scripts/release.sh` liest sie aus dem laufenden Stack in eine `mktemp`-Datei mit Rechten 600, die per
`trap` gelöscht wird; nichts wird ausgegeben. PayPal/Matomo/ops lokal in `~/.config/luibui/*.env` (außerhalb
des Repos). `.env*` und `mittwald.md` sind gitignored und per `.dockerignore` aus den Images gehalten;
`infra/.env.example` enthält nur Platzhalter. Images entstehen aus `git archive HEAD`.

---

## Findings

| ID | Schwere | Phase | Datei:Zeile | Problem | Fix | Aufwand |
|---|---|---|---|---|---|---|
| F-01 | Mittel | 1 | `apps/web/next.config.ts:9-14`, `apps/api/luibui_api/sicherheitsheader.py:26-31` | Kein `Strict-Transport-Security`. Der erste Aufruf per `http://` (Link, Tippfehler) ist für SSL-Stripping offen, Cookies sind zwar `Secure`, aber Login-Formulare könnten umgeleitet werden. | HSTS `max-age=31536000; includeSubDomains` in Web und API. ⚡ Quick Win | S |
| F-02 | Mittel | 2/5 | `apps/api/luibui_api/storage/crypto.py:36-49`, `settings.py:26-38`, `routes/auth.py:429-434` | Gespeicherte Geheimnisse im Binärformat `LBK1‖nonce‖ct` ohne `keyId`; `MASTER_KEY` ist laut Code nicht rotierbar – nach einem Leak gäbe es keinen Weg außer Datenverlust. Der Master-Key verschlüsselt direkt (AES) und signiert direkt (HMAC des Gerätecookies), ohne HKDF-Ableitung pro Zweck. | Format `v1:<keyId>:<base64url(nonce‖ct‖tag)>`, AAD = Format + `keyId` + Kontext; Schlüssel pro Zweck per HKDF-SHA256 (`felder`, `geraet`); Schlüsselbund aus `MASTER_KEY`/`MASTER_KEY_ID` + `MASTER_KEYS_ALT`; Altformat weiter lesbar; idempotentes Migrationsskript mit `--dry-run`. Dateien selbst müssen nicht neu verschlüsselt werden (nur ihre Datenschlüssel). | M |
| F-03 | Niedrig | 3 | `apps/api/luibui_api/security.py:24-37`, `routes/auth.py:anmelden` | Kein Rehash-on-Login: Hashes mit älteren/schwächeren Argon2-Parametern (z. B. nach einem Bibliotheks-Update) blieben für immer so. | `check_needs_rehash` nach erfolgreicher Anmeldung, dann neu hashen. | S |
| F-04 | Niedrig | 8 | `apps/web/pnpm-lock.yaml` (`minimatch@10.2.6` über `eslint-config-next` → `@typescript-eslint/typescript-estree`) | GHSA-g3hv-75wg-m249 (ReDoS, moderat). Nur Dev-Abhängigkeit (Lint), kein Laufzeitpfad. | pnpm-Override `@typescript-eslint/typescript-estree>minimatch` → `^11.0.1`, Lockfile aktualisiert. ⚡ Quick Win | S |
| F-05 | Niedrig | 4 | `apps/api/luibui_api/ratelimit.py` | Rate-Limits (Login, Reset, Schnellscan, Kontakt) liegen im Prozessspeicher: ein Neustart setzt sie zurück, mehrere API-Prozesse würden sie teilen. Dokumentiert und bewusst so (ein Prozess pro Container). Die 2FA-Sperre liegt in der DB und ist davon nicht betroffen. | Akzeptiert. Bei mehr als einem API-Prozess nach PostgreSQL verlegen (wie im Code vermerkt). | M |
| F-06 | Prüfen | 1 | `infra/mittwald-stack.yml:33-35` | `postgres` veröffentlicht `5432:5432/tcp`; die Verbindungen API/Worker/Ops → Postgres laufen ohne TLS. Ob der Port nur im Projektnetz erreichbar ist, geht aus dem Repo nicht hervor. | Von außen prüfen (`nc -vz <öffentliche Adresse> 5432`). Wenn nur projektintern: so dokumentieren. Wenn nicht gebraucht: `ports` entfernen. | S |
| F-07 | Prüfen | 2 | `users.email`, `payments.kaeufer_email`, `scans.report`, `findings.beleg` | K2-Daten im Klartext in der DB und damit im (unverschlüsselten) mittwald-Volume-Backup von `pgdata`. Begründung: E-Mail ist Login-Schlüssel (Suche per `lower(email)`), Berichte werden gefiltert/sortiert; Belege enthalten Secrets nur maskiert; der eigene `pg_dump` ist `age`-verschlüsselt; Projektdateien sind verschlüsselt. | Bewusst so lassen und im TOM-Text nennen. Optional später: E-Mail feldverschlüsselt + Blind Index (HMAC, Schlüssel `blind_index`); bei mittwald Verschlüsselung der Volumes/Backups erfragen. | L |
| F-08 | Prüfen | 1 | mStudio | HTTP→HTTPS-Umleitung macht die mittwald-Ingress; im Repo nicht sichtbar. Mit HSTS (F-01) gilt `includeSubDomains`: jede Subdomain von luibui.com muss HTTPS können. | Im mStudio für luibui.com, www, app, api „HTTPS erzwingen“ prüfen; keine Subdomain nur per HTTP betreiben. | S |
| F-09 | Prüfen | 5/8 | mStudio, Passwortmanager | Nicht aus dem Repo prüfbar: Zweitsicherung von `MASTER_KEY`/`REGISTER_SIGNING_KEY`/age-Schlüssel bei Len (laut `docs/restore.md` vorgesehen), 2FA für mStudio und GitHub, SSH nur per Key, eigene DB-Rollen für Worker/Ops aktiv (`DB_ROLLEN=1`, ADR-003). | Im mStudio und Passwortmanager prüfen. | S |

### Bestätigte Positiva (keine Aktion)

- Session-Cookie `__Host-luibui_session` (Secure, HttpOnly, SameSite=Lax, host-only); `api.luibui.com` ignoriert
  Cookies (nur Bearer). CSRF: Origin bzw. `Sec-Fetch-Site` für cookiebasierte, ändernde Anfragen.
- Neue Session bei jeder Anmeldung, Logout löscht serverseitig; Passwort-Reset und 2FA-Aktivierung beenden andere
  Sessions, Reset widerruft auch alle API-Tokens.
- Reset-Links 256 Bit, SHA-256, einmalig, 60 Min.; Bestätigungslinks 24 Std.; gleiche Antwort für bekannte und
  unbekannte Adressen, Dummy-Hash für gleiche Laufzeit.
- TOTP (RFC 6238) mit `compare_digest`, Code nur einmal und nie älter als der letzte, wachsende Wartezeiten,
  Warnmail; Prüfung unter Zeilensperre.
- API-Tokens `lb_…` einmal angezeigt, in der DB nur Hash + 11-Zeichen-Präfix; Projekt-Tokens nur für
  vier CI-Routen; Kontoaktionen nur mit Browser-Sitzung.
- Webhooks: HMAC-SHA256 über den Rohinhalt bzw. GitLab-Token, `compare_digest`, Zustell-ID dedupliziert,
  falsche Signatur = 404. PayPal-Webhooks über PayPals Prüf-Endpunkt, Zahlung per Zeilensperre idempotent.
- Dateispeicher: `O_EXCL | O_NOFOLLOW`, Rechte 600/700, Blöcke mit Zähler-Nonce und Endmarke (Umordnen,
  Abschneiden erkannt), Speicherschlüssel als AAD.
- Register: Ed25519-Signatur über kanonisches JSON, `luibui install` prüft Signatur, SHA-256 und Größe, nur HTTPS.
- Prüfprozesse (Intake, Scanner) mit Allowlist-Umgebung, ohne Secrets, `PR_SET_DUMPABLE=0` im Elternprozess.
- Security-Header: CSP mit Nonce und `strict-dynamic`, `frame-ancestors 'none'`, nosniff, `X-Frame-Options`,
  Referrer- und Permissions-Policy; API mit `default-src 'none'` und `no-store` für angemeldete Antworten.
- Backups: `age` an Lens öffentlichen Schlüssel, Restore-Test vor dem Verschlüsseln, Klartext-Dump im `finally`
  gelöscht.
- CI: gitleaks über die ganze Historie, osv-scanner für `uv.lock` und `pnpm-lock.yaml`, Actions per SHA gepinnt.

### Werkzeuge

- `gitleaks git --redact` (8.x): 228 Commits, **keine Funde**. Die vier Einträge in `.gitleaksignore` sind
  Testwerte (`apps/api/tests/conftest.py`), ein Platzhalter (`infra/.env.example`) und die zur Laufzeit
  zufällig erzeugten Köder der Sandbox (`sandbox/koeder.py`). Ein Verzeichnis-Scan findet zusätzlich nur
  Treffer in `.venv` (Drittbibliotheken).
- `pip-audit` über `uv export --all-packages`: keine bekannten Lücken.
- `pnpm audit` (`apps/web`): vorher 1 moderat (F-04, nur dev), nachher keine.

---

## Priorisierte Fix-Reihenfolge

1. **F-01** HSTS ⚡ Quick Win
2. **F-04** `minimatch` ⚡ Quick Win
3. **F-03** Rehash-on-Login ⚡ Quick Win
4. **F-02** Schlüsselbund, HKDF, `v1:`-Format, Migrationsskript
5. **F-06, F-08, F-09** Prüfungen im mStudio (Len)
6. **F-05, F-07** bewusst akzeptiert, bei Architekturänderungen neu bewerten

---

## TOM-Textbaustein „Technische Maßnahmen Verschlüsselung“ (Art. 32 DSGVO)

**Transport.** Alle Verbindungen zu luibui.com, app.luibui.com und api.luibui.com laufen ausschließlich über
HTTPS mit TLS; HTTP Strict Transport Security (ein Jahr, inklusive Subdomains) ist aktiv. Das Sitzungs-Cookie
ist nur über HTTPS übertragbar, für Skripte nicht lesbar, an die Anwendungsdomain gebunden und gegen
seitenübergreifende Anfragen geschützt. E-Mails werden nur über SMTP mit STARTTLS und Zertifikatsprüfung
versendet. Verbindungen zu externen Diensten (Zahlungsanbieter, Git-Hosting, KI-Hosting in Deutschland)
erfolgen über HTTPS mit Zertifikatsprüfung.

**Speicherung.** Die Daten liegen in Rechenzentren in Deutschland (mittwald). Hochgeladene Dateien und
Paketarchive werden vor dem Speichern mit AES-256-GCM verschlüsselt, mit einem eigenen Schlüssel pro Projekt
bzw. Paket; Manipulationen werden beim Lesen erkannt. Zugangsgeheimnisse (Schlüssel für die
Zwei-Faktor-Anmeldung, Webhook-Geheimnisse, die Projektschlüssel selbst) werden ebenfalls mit AES-256-GCM
verschlüsselt und an ihren Datensatz gebunden gespeichert. Sitzungs-, API-, Bestätigungs- und
Rücksetz-Tokens werden nur als kryptografischer Hash (SHA-256) gespeichert. Die nächtliche
Datenbanksicherung wird nach einem erfolgreichen Wiederherstellungstest asymmetrisch verschlüsselt
(age); der private Schlüssel liegt nicht auf dem Server. Kontaktdaten (E-Mail-Adresse) und Prüfberichte
liegen unverschlüsselt in der Datenbank, da sie für Anmeldung und Darstellung durchsucht werden; der Zugriff
ist auf die Anwendung und den Eigentümer der Daten beschränkt.

**Passwörter.** Passwörter werden nie im Klartext gespeichert, sondern mit Argon2id (64 MiB Speicher,
3 Durchläufe) gehasht und bei veralteten Parametern bei der nächsten Anmeldung neu gehasht. Anmeldung,
Passwort-Rücksetzung und Zwei-Faktor-Codes sind gegen wiederholtes Raten begrenzt; Rücksetz-Links sind
einmalig und höchstens 60 Minuten gültig. Optional steht eine Zwei-Faktor-Anmeldung (TOTP) zur Verfügung.

**Schlüsselverwaltung.** Der Hauptschlüssel liegt ausschließlich als Umgebungsvariable der
Anwendungsumgebung beim Hoster, nie im Quellcode, im Container-Image, in Protokollen oder in der Datenbank,
und ist zusätzlich offline beim Verantwortlichen gesichert. Aus ihm werden per HKDF getrennte Schlüssel je
Verwendungszweck abgeleitet. Jeder gespeicherte Geheimwert trägt die Kennung des verwendeten Schlüssels,
sodass Schlüssel gewechselt werden können, ohne Daten zu verlieren. Entwicklungs-, Test- und
Produktionsumgebung verwenden getrennte Schlüssel. Prozesse, die hochgeladene Inhalte verarbeiten, haben
keinen Zugriff auf Schlüssel oder Datenbank-Zugangsdaten.

---

## Umsetzung

Branch `security/krypto-audit`, je Finding ein Commit:

| Finding | Status | Commit |
|---|---|---|
| F-01 HSTS | ✅ gefixt (Web `next.config.ts`, API `sicherheitsheader.py`, Test) | `39ee048` |
| F-02 Schlüsselbund, HKDF, `v1:`-Format, Rotation | ✅ gefixt; Altformat lesbar; Migrationsskript `luibui_api.schluessel_migration` (nicht ausgeführt) | `937ff15` |
| F-03 Rehash-on-Login | ✅ gefixt (mit Test) | `eec038b` |
| F-04 `minimatch` | ✅ gefixt (pnpm-Override, Lockfile) | `b656d00` |
| F-05 Rate-Limits im Speicher | ⏸ akzeptiert (ein API-Prozess), unverändert | – |
| F-06 Port 5432 / Postgres ohne TLS | 🔍 offen, nur im mStudio prüfbar (Len) | – |
| F-07 K2 im Klartext | ⏸ bewusst so, im TOM-Text genannt | – |
| F-08 HTTPS erzwingen für alle Subdomains | 🔍 offen, vor dem Ausrollen von HSTS im mStudio prüfen (Len) | – |
| F-09 Zweitsicherung Schlüssel, mStudio-2FA, DB-Rollen | 🔍 offen, außerhalb des Repos (Len) | – |

**Geprüft (lokal, ohne Produktionszugang):** `ruff check`, `ruff format --check`, `mypy --platform linux`
(157 Dateien) grün. `pytest` in einem Linux-Container (Python 3.12, PostgreSQL 17) für `origin/main` und den
Branch: `origin/main` 1665 bestanden, Branch 1682 bestanden (17 neue Tests, alle grün); 5 Fehler in `action/tests/test_pruefen.py`
in beiden Läufen, weil die Shell-Skripte aus dem Windows-Arbeitsbaum mit CRLF kopiert wurden (in der CI mit
LF grün); übersprungen nur Tests externer Scanner (gitleaks, opengrep, yr, Presidio), die die CI installiert.
Web: `pnpm lint` (eslint + tsc) grün, `pnpm test` 125/126 (der eine Fehler, `security-txt.test.ts`, kommt von
CRLF im Windows-Checkout und ist in der CI grün), `next build` kompiliert (der Standalone-Schritt braucht unter
Windows Symlink-Rechte). `pnpm audit` und `pip-audit` ohne Befunde.

**Nach dem Ausrollen (Len):**
1. Vorher: im mStudio „HTTPS erzwingen“ für luibui.com, www, app und api prüfen (F-08) – HSTS gilt dann ein Jahr.
2. Im Container `api`: `python -m luibui_api.schluessel_migration --dry-run`; zeigt die Zahl der Altwerte
   (`LBK1`). Danach mit frischem Backup `python -m luibui_api.schluessel_migration --backup-vorhanden`.
   Ohne Lauf funktioniert alles weiter (Altformat lesbar); neue Werte entstehen schon im `v1:`-Format.
3. Gerätecookies („bekanntes Gerät“, SEC-7) werden durch den neuen HMAC-Schlüssel einmal ungültig. Wirkung: die
   Sperre nach fremden Fehlversuchen greift bis zur nächsten Anmeldung wieder pro Adresse.
4. `MASTER_KEY_ID` und `MASTER_KEYS_ALT` bleiben leer, bis rotiert wird (SECURITY.md). Keine Rotation nötig:
   die Git-Historie enthält keine Secrets.
