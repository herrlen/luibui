# Backup und Wiederherstellung (S3-10)

## Was wann gesichert wird

| Was | Wie | Wann | Aufbewahrung |
|---|---|---|---|
| Datenbank (Konten, Projekte, Berichte, Guthaben) | `pg_dump` im Container `ops`, verschlüsselt mit age an Lens öffentlichen Schlüssel, Volume `luibui-backup` | täglich 01:05 (Berlin) | 14 Dateien im Volume |
| Alle Volumes (auch `luibui-backup`, `luibui-projects`) | Projekt-Backup von mittwald | täglich 01:39 | 30 Tage bei mittwald |
| `MASTER_KEY`, `POSTGRES_PASSWORD`, `REGISTER_SIGNING_KEY` | nur in der Stack-Konfiguration bei mittwald | – | **zusätzlich bei Len sichern** |

Vor jeder Verschlüsselung prüft `ops`, ob sich das Backup wiederherstellen lässt: Der Dump wird in
die Datenbank `luibui_restore_test` auf demselben Server eingespielt, die Zeilenzahl jeder Tabelle
muss mit dem gesicherten Stand übereinstimmen (gleicher Snapshot), danach wird die Testdatenbank
gelöscht. Weicht etwas ab, gibt es kein Backup und eine Alarm-Mail. Der Server kennt nur den
öffentlichen Schlüssel: Wer an den Server oder an das mittwald-Backup kommt, kann die Backups nicht
lesen. Der unverschlüsselte Dump liegt nur kurz in `/tmp` des Containers und wird immer gelöscht.

Projekt-Dateien (`luibui-projects`) sind schon mit AES-256-GCM verschlüsselt (CLAUDE.md Regel 10).
Ihre Datenschlüssel liegen, mit `MASTER_KEY` verschlüsselt, in der Datenbank. **Ohne `MASTER_KEY`
sind Projekt-Dateien auch mit einem Backup verloren.**

Veröffentlichte Register-Versionen (S4-2) sind mit `REGISTER_SIGNING_KEY` (Ed25519) signiert; ihre
Archive liegen verschlüsselt wie Projekt-Dateien. **Ohne `REGISTER_SIGNING_KEY` lässt sich keine
neue Version mehr mit dem Schlüssel signieren, dem installierte Pakete vertrauen.**

## Einrichten (einmalig, Len)

```bash
brew install age                       # macOS; Debian/Ubuntu: apt install age
age-keygen -o luibui-backup.key        # gibt "Public key: age1…" aus
```

1. `luibui-backup.key` (privater Schlüssel) in den Passwortmanager und auf einen Datenträger
   offline. Nie auf den Server, nie ins Repo, nie in einen Chat.
2. Den öffentlichen Schlüssel und die Alarm-Adresse in `~/.config/luibui/ops.env`:
   ```
   BACKUP_AGE_RECIPIENT=age1…
   ALARM_AN=…
   ```
3. `scripts/release.sh` übernimmt beides in den Stack (danach aus dem laufenden Stack).

Ohne `BACKUP_AGE_RECIPIENT` läuft `ops` trotzdem (Health-Alarm), schreibt aber kein Backup und
meldet nach 26 Stunden „Kein aktuelles Backup“.

## Alarme (Mail von noreply@luibui.com an `ALARM_AN`)

- **Nicht erreichbar / Wieder erreichbar:** `http://api:8000/health`, `http://web:3000/healthz` und
  `https://luibui.com/healthz` alle 5 Minuten; Alarm nach zwei Fehlschlägen hintereinander (ein
  Ausrollen löst keinen aus), Entwarnung, sobald es wieder geht.
- **Backup fehlgeschlagen:** mit dem fehlgeschlagenen Schritt (`pg_dump`, Restore-Test, `age`).
- **Kein aktuelles Backup:** das letzte erfolgreiche ist älter als 26 Stunden; höchstens einmal am Tag.

Grenze: `ops` läuft auf demselben Server. Fällt der ganze Server aus, kommt keine Mail.

## Wiederherstellen

1. **Backup holen.** Aus dem Volume (neuestes Backup):
   ```bash
   mw container list -p p-yw5cv5          # ID des ops-Containers
   mw container exec <ops-id> "ls -l /backup"
   mw container cp <ops-id>:/backup/luibui-<zeit>.dump.age .
   ```
   Ist das Volume weg: das mittwald-Projekt-Backup des passenden Tages im mStudio wiederherstellen
   oder herunterladen (`mw project backup download`) und die Datei aus `luibui-backup` nehmen.
2. **Prüfen und entschlüsseln** (auf dem Mac, mit dem privaten Schlüssel):
   ```bash
   age --decrypt -i luibui-backup.key luibui-<zeit>.dump.age > luibui.dump
   pg_restore --list luibui.dump | head        # Inhaltsverzeichnis, nichts wird verändert
   ```
3. **Einspielen.** In eine leere Datenbank (nie über die laufende): api, worker und ops stoppen, im
   postgres-Container eine neue Datenbank anlegen, Dump einspielen, Namen tauschen.
   ```bash
   mw container stop <api-id> && mw container stop <worker-id> && mw container stop <ops-id>
   mw container cp luibui.dump <postgres-id>:/tmp/luibui.dump
   mw container exec <postgres-id> "createdb -U luibui luibui_neu"
   mw container exec <postgres-id> "pg_restore -U luibui --no-owner --exit-on-error -d luibui_neu /tmp/luibui.dump"
   mw container exec <postgres-id> "psql -U luibui -d postgres -c 'ALTER DATABASE luibui RENAME TO luibui_alt'"
   mw container exec <postgres-id> "psql -U luibui -d postgres -c 'ALTER DATABASE luibui_neu RENAME TO luibui'"
   mw container exec <postgres-id> "rm /tmp/luibui.dump"
   mw container start <api-id> && mw container start <worker-id> && mw container start <ops-id>
   ```
   Die API führt beim Start fehlende Migrationen aus. `luibui_alt` erst löschen, wenn alles läuft.
4. `luibui.dump` und die heruntergeladene Datei lokal löschen (`rm -P` auf dem Mac).

## Restore-Tests

| Datum | Was | Ergebnis |
|---|---|---|
| 2026-10-01 | Ops-Image (`pg_dump` 17.11, age 1.2.1) gegen PostgreSQL 17 mit Testdaten (2 Tabellen, 1.700 Zeilen): Backup mit eingebautem Restore-Test, dann mit dem privaten Testschlüssel entschlüsselt und in eine frische PostgreSQL 17 eingespielt | 500/1.200 Zeilen wieder da; falscher Schlüssel scheitert; kein Klartext in der Datei; Testdatenbank danach entfernt |
| jede Nacht ab dem Ausrollen | eingebauter Restore-Test in `ops` (Zeilenzahl je Tabelle) | Log des ops-Containers, Status in `/backup/status.json` |
| offen (Len, nach dem ersten Ausrollen) | ein echtes Produktions-Backup holen, mit dem privaten Schlüssel entschlüsseln, lokal einspielen | – |

Empfehlung: den manuellen Test (Schritte 1, 2 und 3 lokal) einmal im Quartal wiederholen und hier
eintragen.

## Schlüsselwechsel nach einem Vorfall (SEC-14, SEC-15)

Anlass: mittwald-Vorfall, MCP-Tokens vom 27.10. bis 04.11.2026 abgeflossen. Wer sie hatte, konnte
die Umgebung des Stacks und die Volumes lesen. Damit gelten **alle** Werte aus der Stack-Umgebung
als bekannt: `MASTER_KEY`, `REGISTER_SIGNING_KEY`, `POSTGRES_PASSWORD`, `WORKER_DB_PASSWORD`,
`OPS_DB_PASSWORD`, `SMTP_PASSWORD`, `PAYPAL_SECRET`, `MATOMO_TOKEN`. Mit `POSTGRES_PASSWORD` und den
Volumes zusammen sind auch die Datenschlüssel in der Datenbank und damit die Projekt-Dateien zu
lesen gewesen. Die Backups (age) waren es nicht: der private Schlüssel liegt nur bei Len.

Reihenfolge: (0) Zugänge sperren, (1) prüfen, ob etwas signiert wurde, (2) `MASTER_KEY` wechseln,
(3) die übrigen Secrets wechseln, (4) Signaturschlüssel wechseln, (5) Neuverschlüsselung mit
frischen Datenschlüsseln (Folgeaufgabe).

### 0. Zugänge sperren (Len)

1. Alle mittwald-API-Tokens im mStudio widerrufen und neue anlegen; `mw login` mit dem neuen.
2. Datenschutz: Der Abfluss betrifft Konten (E-Mail, Passwort-Hash Argon2, TOTP-Geheimnisse) und
   Projekt-Dateien. Meldung an die Aufsichtsbehörde binnen 72 Stunden nach Kenntnis (Art. 33
   DSGVO) und Benachrichtigung der Betroffenen (Art. 34) prüfen – Entscheidung Len.

### 1. Was wurde im Zeitraum signiert? (SEC-15)

Listet alle Register-Versionen vom 27.10. bis 04.11.2026 (Berlin, beide Tage einschließlich) und
dazu jede Version, die nicht stimmig ist, egal mit welchem Datum (wer an die Datenbank kam, kann
`published_at` beliebig setzen). Geprüft werden Signatur, Aussage gegen Datenbankzeile, Prüfung
(Konto, fertig, Bericht-Hash, Ampel, Note) und der Audit-Eintrag `paket.veroeffentlicht`.

```bash
mw container list -p p-yw5cv5                       # ID des api-Containers
mw container exec <api-id> "python -m luibui_api.register_kontrolle"
```

Ausgabe: je Version Zeit, `namespace/name@version`, `stimmig` oder `AUFFÄLLIG` mit Grund. Exit-Code
0 = alles stimmig, 1 = mindestens eine auffällige Version, 2 = kein Schlüssel. Andere Zeiträume:
`--von 2026-10-20 --bis 2026-11-05`. Jede gelistete Version mit dem Autor abgleichen. Das Skript
ist eine Plausibilitätsprüfung: Wer schreiben konnte, konnte auch passende Zeilen schreiben. Fester
ist der Vergleich mit dem Backup vom 26.10.2026 (Abschnitt „Wiederherstellen“, Schritte 1–2, dann
lokal einspielen):

```bash
psql -d luibui_26_10 -Atc "SELECT id, version, archive_sha256, encode(signature,'hex') FROM versions ORDER BY id" > vorher.txt
mw container exec <postgres-id> "psql -U luibui -d luibui -Atc \"SELECT id, version, archive_sha256, encode(signature,'hex') FROM versions WHERE published_at < '2026-10-27' ORDER BY id\"" > jetzt.txt
diff vorher.txt jetzt.txt                            # leer: keine alte Version verändert oder untergeschoben
```

Eine unbekannte Version: im Admin zurückziehen (`yanked_at`), nie löschen, und in `docs/log.md`
festhalten.

### 2. `MASTER_KEY` wechseln (SEC-14)

`MASTER_KEY` verschlüsselt nicht die Dateien, sondern kleine Werte in der Datenbank:
Datenschlüssel je Projekt (`projects.data_key_enc`) und je Register-Paket (`packages.data_key_enc`),
Webhook-Geheimnisse (`projects.webhook_secret_enc`) und TOTP-Geheimnisse (`users.totp_secret_enc`).
`python -m luibui_api.schluesselwechsel` öffnet jeden dieser Werte mit `MASTER_KEY_OLD` und
verschlüsselt ihn neu mit `MASTER_KEY`, alles in **einer** Transaktion. Ein Wert, der schon mit dem
neuen Schlüssel aufgeht, bleibt unverändert (wiederholbar). Geht ein Wert mit keinem der beiden auf,
bricht der Lauf ab und ändert nichts. Im Log stehen nur Zahlen je Spalte.

Solange `MASTER_KEY_OLD` gesetzt ist, läuft der Wechsel bei jedem Start der API vor dem ersten
Request (`apps/api/docker-entrypoint.sh`); schlägt er fehl, startet die API nicht. mittwald stoppt
beim Ausrollen den alten Container, bevor der neue startet: Kein Prozess schreibt mehr mit dem alten
Schlüssel, während umgeschlüsselt wird.

1. **Backup prüfen:** `mw container exec <ops-id> "cat /backup/status.json"` – das letzte
   Backup ist von heute Nacht und ohne Fehler. Den aktuellen `MASTER_KEY` aus mStudio (api,
   Umgebung) im Passwortmanager als „MASTER_KEY bis <Datum>“ ablegen, falls noch nicht geschehen.
2. **Probelauf lokal** (optional, mit einem lokal eingespielten Backup; zeigt, dass jeder Wert
   mit dem alten Schlüssel aufgeht): `MASTER_KEY_OLD=<alt> MASTER_KEY="$(openssl rand -base64 32)"
   DATABASE_URL=… uv run python -m luibui_api.schluesselwechsel --probelauf` – erwartet überall
   „0 unlesbar“.
3. **Wechseln:**
   ```bash
   MASTER_KEY_WECHSEL=1 scripts/release.sh
   ```
   Das Skript erzeugt einen neuen Schlüssel (`openssl rand -base64 32`), setzt ihn als
   `MASTER_KEY` und den bisherigen als `MASTER_KEY_OLD`, druckt keinen davon. Es bricht ab, wenn
   `MASTER_KEY_OLD` schon gesetzt ist (ein Wechsel läuft noch).
4. **Log ansehen:** `mw container logs <api-id> | grep -i schlüsselwechsel` – je Spalte
   „N umzuschlüsseln, M schon neu, 0 unlesbar“ und „Schlüsselwechsel fertig: N Werte umgeschlüsselt“.
5. **Neuen Schlüssel sichern:** `MASTER_KEY` aus mStudio (api, Umgebung) in den Passwortmanager
   und offline, als „MASTER_KEY ab <Datum>“.
6. **Gegenprobe:**
   ```bash
   mw container exec <api-id> "python -m luibui_api.schluesselwechsel --probelauf"
   ```
   Erwartet: „0 Werte wären umzuschlüsseln“, überall „0 unlesbar“. Dann in der App eine
   Projekt-Datei öffnen, mit Zwei-Faktor anmelden, `luibui install <ein-paket>` ausführen.
7. **Abschließen**, wenn ein nächtliches Backup danach erfolgreich war:
   ```bash
   MASTER_KEY_OLD_ENTFERNEN=1 scripts/release.sh
   ```

**Wenn die API nach Schritt 3 nicht startet** („Schlüsselwechsel abgebrochen: N Werte passen weder
…“): In der Datenbank ist nichts geändert. Im mStudio (api, Umgebung) `MASTER_KEY` auf den alten
Wert und `MASTER_KEY_OLD` leer setzen, Container neu starten, dann die unlesbaren Werte suchen
(Spalte steht im Log) und Len fragen. Nie `MASTER_KEY_OLD` leeren, solange die API nicht mit
dem neuen Schlüssel läuft.

**Folgen, die gewollt sind:** „Bekannte Geräte“ (Cookie `luibui_geraet`, HMAC mit `MASTER_KEY`)
gelten danach als unbekannt; Nutzer melden sich normal an, nur die Ausnahme von der Adresssperre
entfällt bis zur nächsten Anmeldung.

**Alte Backups:** Dumps von vor dem Wechsel enthalten die mit dem alten Schlüssel verschlüsselten
Werte. Den alten Schlüssel deshalb so lange aufheben, wie es solche Backups gibt (14 Tage im
Volume, 30 Tage bei mittwald). Wird ein solches Backup eingespielt: mit `MASTER_KEY_OLD=<alt>`
starten, der Wechsel läuft dann für die eingespielten Werte erneut.

### 3. Übrige Secrets

Mit dem Wechsel sind die Werte in der Datenbank sicher vor dem alten Schlüssel, aber wer die
Datenbank hatte, kennt die Geheimnisse **selbst**. Deshalb zusätzlich:

| Was | Wie |
|---|---|
| TOTP-Geheimnisse | allen Konten mit Zwei-Faktor neu einrichten lassen (`totp_secret_enc`, `totp_confirmed_at` leeren, Mail an die Betroffenen) – Folgeaufgabe |
| Webhook-Geheimnisse | je Projekt neu erzeugen (`POST /api/v1/projects/<id>/webhook`), Nutzer tragen es bei GitHub/GitLab neu ein – Mail an die Betroffenen |
| Sessions, API-Tokens | alle Sessions beenden (`TRUNCATE sessions`); API-Tokens sind nur als SHA-256 gespeichert, aber im Zeitraum benutzbar gewesen: Nutzer bitten, sie neu zu erzeugen |
| `POSTGRES_PASSWORD`, `WORKER_DB_PASSWORD`, `OPS_DB_PASSWORD` | `ALTER ROLE … PASSWORD` im postgres-Container, neue Werte in die Stack-Umgebung, Ausrollen |
| `SMTP_PASSWORD`, `PAYPAL_SECRET`, `MATOMO_TOKEN` | beim jeweiligen Dienst neu erzeugen, in `~/.config/luibui/*.env`, Ausrollen |
| Passwörter der Nutzer | Argon2-Hashes waren lesbar: Nutzer zum Ändern auffordern (Teil der Benachrichtigung nach Art. 34) |

### 4. `REGISTER_SIGNING_KEY` wechseln (Plan, SEC-15)

Ausgangslage: `luibui install` und `luibui audit` vertrauen genau einem öffentlichen Schlüssel, der
**fest im Paket** steht (`packages/install/luibui_install/register.py`,
`OEFFENTLICHER_SCHLUESSEL`), nie dem Server. Die Aussage einer Version trägt keine Schlüssel-ID,
und Versionen sind in der Datenbank unveränderlich (Trigger `versions_unveraenderlich`). Ein neuer
Schlüssel wirkt deshalb erst mit einer neuen Version des Installers; wer den alten Installer hat,
kann neu signierte Versionen nicht mehr prüfen.

1. **Sofort (ohne Code):** Veröffentlichen anhalten (`REGISTER_SIGNING_KEY` leer setzen: das
   Register antwortet beim Veröffentlichen 503, Installieren geht weiter). Unbekannte Versionen
   aus Abschnitt 1 zurückziehen.
2. **Neuen Schlüssel erzeugen**, offline bei Len: `openssl rand -base64 32`, Passwortmanager und
   offline. Öffentlichen Schlüssel ableiten:
   ```bash
   uv run python -c "import base64,sys;from cryptography.hazmat.primitives.asymmetric.ed25519 import Ed25519PrivateKey as K;from cryptography.hazmat.primitives.serialization import Encoding as E,PublicFormat as F;print(base64.b64encode(K.from_private_bytes(base64.b64decode(sys.stdin.read())).public_key().public_bytes(E.Raw,F.Raw)).decode())"
   ```
3. **Neu signieren:** Jede nicht zurückgezogene Version, die Abschnitt 1 als stimmig zeigt, bekommt
   eine zweite Signatur mit dem neuen Schlüssel über die **unveränderte** Aussage. Sie kommt in eine
   eigene Tabelle `version_signaturen (version_id, schluessel_id, signatur, erstellt_am)`, damit
   `versions` unveränderlich bleibt. Auffällige Versionen werden nicht neu signiert, sondern
   zurückgezogen. (Folgeaufgabe, Code: Migration, Befehl `python -m luibui_api.neu_signieren`.)
4. **Beide Signaturen ausliefern (Übergangszeit):** Die API liefert je Version weiter `signatur`
   (alter Schlüssel, für installierte alte Installer) und neu `signaturen` mit Schlüssel-ID.
   `GET /api/v1/register/schluessel` nennt beide öffentlichen Schlüssel mit ID und Datum;
   luibui.com veröffentlicht den neuen mit Fingerabdruck (SHA-256), `SECURITY.md` und „So prüfen
   wir“ nennen Wechsel und Grund. Neue Versionen werden nur noch mit dem neuen Schlüssel signiert.
5. **Neuer Installer:** `OEFFENTLICHER_SCHLUESSEL` wird der neue Schlüssel; der Installer prüft nur
   noch `signaturen` mit diesem Schlüssel und vertraut dem alten **nicht** mehr – ein Datum würde
   nicht schützen, weil der Angreifer mit dem alten Schlüssel beliebig rückdatieren kann.
   `luibui audit` prüft installierte Pakete gegen die neue Signatur und rät alten Installern zum
   Update. Neue Version von `luibui-install` und `luibui` veröffentlichen.
6. **Ende der Übergangszeit** (90 Tage nach Schritt 5): `signatur` mit dem alten Schlüssel nicht
   mehr ausliefern; alte Installer melden dann „Signatur stimmt nicht“ und installieren nichts
   (sicherer Fehlschlag). Den gestohlenen Schlüssel nie wieder verwenden.
7. `REGISTER_SIGNING_KEY` im Stack auf den neuen Wert; `scripts/release.sh` übernimmt ihn danach
   aus dem Stack.

Restrisiko in der Übergangszeit: Alte Installer vertrauen weiter dem gestohlenen Schlüssel. Sie
laden aber nur von luibui.com (HTTPS) und prüfen dort Signatur, Archiv-Hash und Größe; eine
Fälschung müsste also über unsere Datenbank laufen, und die prüft Abschnitt 1.

Prüfskript mit beiden Schlüsseln (Übergang): `python -m luibui_api.register_kontrolle
--oeffentlicher-schluessel <alt> --oeffentlicher-schluessel <neu>`.

### 5. Neuverschlüsselung mit frischen Datenschlüsseln (Folgeaufgabe)

Der Wechsel in Schritt 2 schützt nur vor dem alten `MASTER_KEY`. Die Datenschlüssel selbst bleiben
gleich und könnten bekannt sein (Datenbank und Volume waren lesbar). Wer später erneut an das Volume
kommt, könnte damit alte und neue Dateien desselben Projekts lesen. Deshalb danach, als eigener
Task (Vorschlag `python -m luibui_api.neuverschluesselung`):

1. Je Projekt bzw. Paket einen neuen Datenschlüssel erzeugen (`new_data_key`), mit `MASTER_KEY`
   verpacken.
2. Je Datei (`stored_files`) bzw. Archiv (`versions.storage_key`): mit dem alten Datenschlüssel
   lesen (`BlobStore.open`, prüft jedes Stück), mit dem neuen in eine temporäre Datei daneben
   schreiben, nach erfolgreichem Lesen der neuen Datei per `os.replace` an denselben Pfad. Der
   Speicherschlüssel bleibt gleich (Kontext der AAD, und `versions` ist unveränderlich), die Hashes
   der Archive auch – Signaturen bleiben gültig.
3. Erst wenn alle Dateien eines Projekts neu geschrieben sind, in einer Transaktion
   `data_key_enc` ersetzen. Bis dahin liest die API mit dem alten Schlüssel; während des Laufs
   Uploads für dieses Projekt sperren (Zeilensperre `FOR UPDATE` auf dem Projekt).
   Abbruch mittendrin: Dateien, die schon neu sind, öffnen nicht mit dem alten Schlüssel – deshalb
   je Datei vorher eine Kopie behalten, bis das Projekt fertig ist, und den Lauf wiederholbar
   machen (eine Datei, die mit dem neuen Schlüssel aufgeht, überspringen).
4. Im Log nur Zahlen (Projekte, Dateien, Bytes), nie Namen, Pfade oder IDs. Backups von vor dem
   Lauf brauchen weiter die alten Datenschlüssel; sie stehen verpackt in diesen Backups.
