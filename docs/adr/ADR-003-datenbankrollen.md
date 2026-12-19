# ADR-003: Eigene Datenbankrollen für Worker und Ops

Status: **entschieden** (2026-10-17, Sicherheitsprüfung Befund 2, Freigabe Len). **Noch nicht
ausgerollt.**

## Kontext

API, Worker und Ops meldeten sich alle als `luibui` an, den `POSTGRES_USER` des Postgres-Images,
also als **Superuser**. Wer den Worker-Elternprozess übernimmt (oder, vor ADR-002, seine Umgebung
aus dem Kindprozess liest), kann jede Tabelle lesen und ändern, Rollen anlegen und mit
`COPY … PROGRAM` Befehle im Datenbank-Container ausführen.

## Entscheidung

Migration `0015_db_rollen` legt zwei Rollen an (NOLOGIN, nur wenn der Migrationsnutzer
`CREATEROLE` hat; sonst passiert nichts):

| Rolle | Rechte |
| --- | --- |
| `luibui_worker` | `jobs` SELECT, UPDATE · `scans` SELECT, UPDATE, DELETE (abgelaufene Schnellscans) · `findings` SELECT, INSERT · `finding_status` SELECT, INSERT, UPDATE · `credit_entries` SELECT, INSERT (Erstattung) |
| `luibui_ops` | Mitglied von `pg_read_all_data` (pg_dump), `CREATEDB` (Restore-Test in eigener Datenbank), sonst nichts |

Die Liste kommt aus dem SQL in `apps/worker/luibui_worker/` (queue, results, maintenance).
Kaskaden beim Löschen von Schnellscans laufen mit den Rechten des Tabelleneigentümers und
brauchen keine weiteren Rechte. Nutzer, Sitzungen, Tokens, Dateien, Projekte, Zahlungen und
Audit-Log erreicht der Worker nicht.

- Der Worker liest `WORKER_DATABASE_URL`; fehlt sie, nimmt er `DATABASE_URL` und warnt im Log.
- Ops braucht keinen neuen Code, nur eine andere `DATABASE_URL`.
- Die API setzt nach den Migrationen LOGIN und Passwort aus `WORKER_DB_PASSWORD` und
  `OPS_DB_PASSWORD` (`python -m luibui_api.db_rollen`, im Entrypoint, nicht fatal). Die API
  bleibt Eigentümer (sie führt die Migrationen aus), sie kannte das Superuser-Passwort ohnehin.
- Tests: Die Worker-Tests laufen mit einem Login, der nur Mitglied von `luibui_worker` ist
  (fehlt ein Recht, schlagen sie fehl); `apps/api/tests/test_db_rollen.py` prüft Erlaubtes und
  Verbotenes für beide Rollen; `apps/ops/tests/test_backup_db.py` macht ein Backup mit
  Restore-Test als Rolle mit den Rechten von `luibui_ops`.
- Braucht der Worker eine neue Tabelle, gehört das `GRANT` in deren Migration.

## Ausrollen (Len)

1. Normal ausrollen bis Migration 0015 läuft (legt die Rollen NOLOGIN an, ändert sonst nichts):
   `scripts/release.sh`.
2. Einmal `DB_ROLLEN=1 scripts/release.sh`. Das Skript erzeugt zwei Passwörter
   (`openssl rand -hex 32`), gibt sie der API (`WORKER_DB_PASSWORD`, `OPS_DB_PASSWORD`) und baut
   daraus `WORKER_DATABASE_URL` für den Worker und `OPS_DATABASE_URL` (als `DATABASE_URL`) für
   Ops. Nichts wird ausgegeben. Danach liest jedes weitere `scripts/release.sh` die Passwörter
   aus dem laufenden Stack. (Schritt 1 und 2 dürfen auch in einem Lauf zusammenfallen: Der
   Worker startet dann ggf. zweimal neu, bis die API die Passwörter gesetzt hat.)
3. Prüfen: Worker-Log ohne „WORKER_DATABASE_URL not set“, ohne Anmeldefehler; eine
   Testprüfung läuft durch; das nächste nächtliche Backup meldet Erfolg (`docs/restore.md`).
4. Rückweg: Die Umgebung des Workers/Ops in mStudio wieder auf den Eigentümer-Zugang setzen
   oder das vorige Image samt alter Konfiguration ausrollen; die Rollen schaden nicht.

## Offen

- Die API selbst ist weiter Superuser. Eine eigene Eigentümerrolle ohne Superuser bräuchte das
  Umhängen aller Tabellen (`ALTER … OWNER`) und einen eigenen Admin-Zugang für Postgres.
- **Frage an Len:** Der Stack veröffentlicht `5432:5432/tcp` am postgres-Container. Ist der Port
  bei mittwald nur im Projekt erreichbar oder von außen? Falls nur im Projekt nötig: Eintrag
  entfernen bzw. auf das Projektnetz beschränken.
  **Erledigt 19.12.2026:** Eintrag entfernt. Gebraucht hat ihn nichts (api, worker, ops verbinden sich
  über `postgres:5432` im Stack, der Backup-Lauf läuft in `ops`). Von außen war der Port bei mittwald
  ohnehin zu (für emuchat am 06.11.2026 geprüft, nur 443 offen).
