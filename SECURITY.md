# Sicherheitslücken in luibui melden

Dieses Dokument betrifft Lücken **in luibui selbst**, also in der Prüfstelle, der API, der
Weboberfläche, der Engine oder der CLI. Befunde in fremden Paketen, die luibui geprüft hat,
gehören nicht hierher.

## Bitte nicht öffentlich melden

Keine öffentlichen Issues, Pull Requests oder Posts zu Sicherheitslücken. Melde sie vertraulich:

- über die Funktion **„Report a vulnerability“** (GitHub Private Vulnerability Reporting) in diesem Repository, oder
- per E-Mail an **hallo@luibui.com**

Hilfreich sind: betroffene Komponente und Version, Schritte zum Nachvollziehen, erwartetes und
tatsächliches Verhalten sowie deine Einschätzung der Auswirkung.

## Was dann passiert

| Schritt | Frist |
|---|---|
| Eingangsbestätigung | innerhalb von 3 Werktagen |
| Erste Einschätzung | innerhalb von 10 Werktagen |
| Behebung kritischer Lücken | angestrebt innerhalb von 30 Tagen |
| Veröffentlichung | abgestimmt mit dir, spätestens 90 Tage nach Meldung |

luibui ist ein nicht-kommerzielles Projekt und zahlt keine Prämien. Wer möchte, wird in den
Versionshinweisen genannt.

## Besonders interessant

- Ausführung von Code aus Uploads (die Prüfstelle darf Paketinhalte nie ausführen)
- Ausbruch aus dem Entpacken oder Git-Clone (Pfade, Symlinks, Größenlimits)
- XSS oder HTML-Injection über Belege im Bericht, im PDF oder in der CSV
- Zugriff auf Projekte, Dateien oder Berichte anderer Nutzer
- Prompt-Injection, die den LLM-Prüfer zu einem besseren Urteil bringt

## Bitte nicht

Keine Tests gegen Konten oder Daten anderer, keine Last- oder DoS-Tests gegen luibui.com und
keine Uploads echter Schadsoftware. Nutze für Tests ein eigenes Konto oder eine lokale Installation.

## Krypto-Policy von luibui

Kurzfassung der Regeln, nach denen luibui selbst verschlüsselt. Ausführlich mit Befunden:
[SECURITY_AUDIT.md](SECURITY_AUDIT.md).

| Zweck | Verfahren | Ort im Code |
|---|---|---|
| Projekt- und Paketdateien | AES-256-GCM, ein Datenschlüssel pro Projekt bzw. Paket, 1-MiB-Blöcke mit eigener Nonce (Präfix + Zähler + Endmarke), AAD = Speicherschlüssel | `apps/api/luibui_api/storage/` |
| Kleine Geheimnisse (Datenschlüssel, TOTP-Secrets, Webhook-Secrets) | AES-256-GCM mit einem per HKDF-SHA256 abgeleiteten Schlüssel, zufällige 96-Bit-Nonce, AAD = Format + Schlüssel-ID + Datensatz-Kontext | `storage/crypto.py` (`wrap_key`/`unwrap_key`) |
| Passwörter | Argon2id (argon2-cffi-Standard: t=3, m=64 MiB, p=4), Rehash bei der Anmeldung, wenn die Parameter veraltet sind | `security.py` |
| Session-, API-, Bestätigungs-, Reset- und Teilen-Tokens | 256 Bit aus `secrets`, gespeichert nur als SHA-256 | `security.py`, `auth.py` |
| Gerätecookie (bekanntes Gerät) | HMAC-SHA256 mit abgeleitetem Schlüssel `geraet`, Vergleich mit `hmac.compare_digest` | `routes/auth.py` |
| Eingehende Webhooks | HMAC-SHA256 über den Rohinhalt (GitHub, Forgejo/Gitea), GitLab-Token, timing-sicherer Vergleich, Zustell-ID gegen Wiederholung | `routes/webhooks.py` |
| Signatur veröffentlichter Versionen | Ed25519 (`REGISTER_SIGNING_KEY`), Prüfung in `luibui install` | `signatur.py`, `packages/install` |
| Datenbank-Backups | `age` an Lens öffentlichen Schlüssel, privater Schlüssel nie auf dem Server | `apps/ops` |
| Transport | HTTPS mit HSTS (1 Jahr, Subdomains), SMTP nur mit STARTTLS und Zertifikatsprüfung, ausgehend nur HTTPS (PayPal, Register, Git-Allowlist) | `next.config.ts`, `sicherheitsheader.py`, `mail.py` |

Nur etablierte Bibliotheken (`cryptography`, `argon2-cffi`, `pyotp`, `age`), keine eigene Krypto.

### Format gespeicherter Geheimnisse

`v1:<keyId>:<base64url(nonce || ciphertext || tag)>` – das gleiche Format wie in allen Projekten
von Len Messerschmidt e.K. Werte im Altformat (`LBK1 || nonce || ciphertext`, direkt mit dem
Master-Key) werden weiter gelesen und bei der Migration umgeschrieben.

### Schlüssel

| Schlüssel | Ort | Zweitsicherung |
|---|---|---|
| `MASTER_KEY` (32 Byte, Base64) mit `MASTER_KEY_ID` (Standard `k1`) | nur als Umgebungsvariable im mittwald-Stack (Container `api`) | Passwortmanager von Len |
| `MASTER_KEYS_ALT` (ältere Master-Keys, nur zum Entschlüsseln) | wie oben, nur nach einer Rotation | wie oben |
| `REGISTER_SIGNING_KEY` (Ed25519-Seed) | wie oben | wie oben |
| age-Schlüssel der Backups | öffentlicher Teil im Stack, privater nur bei Len | Passwortmanager von Len |

Aus `MASTER_KEY` wird nie direkt verschlüsselt: HKDF-SHA256 leitet je Zweck einen eigenen Schlüssel
ab (`felder`, `geraet`). Lokale Entwicklung, Tests und Produktion haben verschiedene Schlüssel;
kein Schlüssel wird mit einem anderen Projekt geteilt. Worker und Prüfprozesse sehen keinen davon.

### Rotation des Master-Keys

1. Frisches, geprüftes Datenbank-Backup (`docs/restore.md`).
2. Neuen Schlüssel erzeugen (`openssl rand -base64 32`) und im Passwortmanager ablegen.
3. Im Stack: `MASTER_KEYS_ALT` um `<alteId>:<alter Schlüssel>` ergänzen, `MASTER_KEY` auf den neuen
   Schlüssel und `MASTER_KEY_ID` auf eine neue ID (z. B. `k2`) setzen, ausrollen. Ab jetzt wird mit
   dem neuen Schlüssel geschrieben, alles Alte bleibt lesbar.
4. Im Container `api`: `python -m luibui_api.schluessel_migration --dry-run`, dann
   `python -m luibui_api.schluessel_migration --backup-vorhanden`. Eine Transaktion; ist ein Wert
   nicht entschlüsselbar, wird nichts geschrieben.
5. Den alten Schlüssel erst aus `MASTER_KEYS_ALT` nehmen, wenn keine Backups mit ihm mehr gebraucht
   werden (mittwald hält 30 Tage). Projektdateien müssen nicht neu verschlüsselt werden.

Gerätecookies verlieren bei einer Rotation ihre Gültigkeit; das wirkt nur auf die Sperre nach
Fehlversuchen (SEC-7), nicht auf Anmeldungen.

Verdacht auf einen kompromittierten Schlüssel ist eine Sicherheitslücke: Meldung wie oben.
