# ADR-002: Isolation des prüfenden Kindprozesses im Worker

Status: **entschieden** (2026-10-17, Freigabe Len für alle Befunde der Sicherheitsprüfung vom 17.10.)

## Kontext

Der Worker startet je Auftrag einen Kindprozess (`luibui_worker.child`), der das hochgeladene
Paket mit Parsern und externen Scannern (gitleaks, osv-scanner, opengrep, YARA-X, Presidio,
bandit) liest. Bis hierhin hatte er eine leere Umgebung und seit 27.09. einen eigenen
Netz-Namensraum. Die Sicherheitsprüfung vom 17.10. fand (Befunde 1 und 3):

- Der Kindprozess lief mit **derselben UID** wie der Worker. Er konnte `/proc/<worker>/environ`
  mit `DATABASE_URL` lesen und die Scratch-Ordner anderer Aufträge lesen und ändern (die API
  legt Uploads wartender Aufträge im selben Volume ab), außerdem `/rules` (Liste bekannter
  Schadsoftware, OSV-Datenbank) überschreiben.
- Kein PID- und kein Mount-Namensraum: ein Prozess mit `setsid` überlebte den Auftrag.
- Im User-Namensraum hatte der Prozess alle Capabilities, kein `no_new_privs`, kein seccomp.

Geprüft wurde nur Tiefenverteidigung: luibui führt keinen Paketcode aus. Sie zählt aber, sobald
ein Parser eine Lücke hat.

## Optionen

1. **Eigene UID je Auftrag (UID-Pool).** Braucht root oder `CAP_SETUID` im Worker, oder ein
   setuid-`newuidmap` mit `/etc/subuid`. Der Worker läuft als UID 10001 ohne Capabilities, und
   mittwald übernimmt weder `cap_add` noch `security_opt`. Nicht umsetzbar ohne root-Worker.
2. **nsjail / bubblewrap.** Beide brauchen dieselben unprivilegierten Namensräume wie unten und
   bringen eine weitere Binärdatei samt Updates ins Image. Kein Gewinn an Schutz gegenüber 3.
3. **Namensräume, Mounts, Landlock, Capabilities und seccomp direkt im Kindprozess** (ctypes,
   ohne neue Abhängigkeit). Gewählt.

## Entscheidung

`apps/worker/luibui_worker/sandbox.py`, verlangt mit `LUIBUI_NETZ_ISOLIEREN=1` (Standard im
Worker-Image; der Name bleibt aus Kompatibilität, gemeint ist jetzt die ganze Isolation):

1. **Worker nicht „dumpable“** (`PR_SET_DUMPABLE=0`, in `main()` und vor jedem isolierten Auftrag
   im Runner). Ein Prozess mit derselben UID, aber ohne `CAP_SYS_PTRACE` im Namensraum des
   Workers, kann `environ`, `mem` und `fd` des Workers nicht mehr lesen.
2. **Namensräume:** `unshare(USER | NET | NS | PID | IPC | UTS)`, nur die eigene UID/GID
   abgebildet. Nur Loopback, und die ist aus. Andere Schnittstellen (Docker Desktop legt
   tunl0, sit0 … an) zählen nur, wenn sie aktiv sind.
3. **Mounts im eigenen Mount-Namensraum:** ein 64-KB-tmpfs über dem Scratch-Wurzelordner, darin
   nur der eigene Prüfordner und der eigene Werkzeugordner (`<job-id>.werkzeug`, Bind-Mounts),
   `/rules` (und weitere Pfade aus `LUIBUI_NUR_LESEN`) nur lesend, `/tmp` und `/dev/shm`
   privat.
4. **Landlock**, wenn der Kernel es kann: lesend überall außer im Scratch-Wurzelordner,
   schreibend nur die beiden eigenen Ordner und `/dev`. Symlinks, die in den Scratch-Wurzelordner
   oder darüber zeigen, bekommen keine Regel.
   **Mounts oder Landlock** müssen gelingen. Docker-AppArmor-Profile verbieten `mount` auch im
   User-Namensraum; dann trägt Landlock allein. Gelingt keins von beiden: kein Auftrag.
5. **PID-Namensraum:** Der Auftrag läuft als PID 1 mit `PR_SET_PDEATHSIG=SIGKILL`. Endet er, tötet
   der Kernel alle übrigen Prozesse des Auftrags, auch nach `setsid`. Wird der äußere Prozess
   getötet (Zeitlimit), stirbt PID 1 mit. Ein frisches `/proc` wird versucht; Dockers maskierte
   `/proc`-Pfade verbieten es meist, dann schützt Punkt 1.
6. **Härtung:** Bounding-Set und Ambient-Capabilities geleert, `capset` auf null,
   `PR_SET_NO_NEW_PRIVS`, seccomp-Filter (x86_64, BPF über ctypes, `TSYNC`). Verweigert mit
   `EPERM`: Namensräume (`unshare`, `setns`, `clone` mit Namensraum-Flags), Mounts (alle alten
   und neuen Mount-Aufrufe, `pivot_root`, `chroot`), `ptrace`, `process_vm_*`, `pidfd_getfd`,
   `perf_event_open`, `bpf`, Schlüsselbund (`keyctl`, `add_key`, `request_key`), Module, `kexec`,
   `io_uring`, `userfaultfd`, `open_by_handle_at`, Uhr, `reboot`, `swap*`, `syslog`, `acct`,
   `socket(AF_NETLINK)`, `prctl(PR_SET_PDEATHSIG)`, `ioctl(TIOCSTI/TIOCLINUX)`; andere
   Architekturen (i386 über `int 0x80`) und x32 ganz. `clone3` liefert `ENOSYS`, weil seine Flags
   im Speicher liegen; glibc fällt dann auf `clone` zurück.
7. **Selbstprüfung vor jedem Auftrag** (`sandbox.verify`): Capabilities null, `NoNewPrivs`,
   `Seccomp: 2`, im Scratch-Wurzelordner nichts Fremdes sichtbar, `/rules` nicht beschreibbar.
   Sonst „Isolation nicht möglich“.

Die Scanner bekommen `HOME`, `TMPDIR` und ihre Arbeitsordner im Werkzeugordner
(`LUIBUI_WERKZEUG_ORDNER`, `luibui_scan.tools.werkzeug_ordner`), weil neben dem Prüfordner
nichts mehr beschreibbar ist. Ohne die Variable (CLI, Tests) bleibt es der Ordner neben dem
Prüfordner.

## Prüfung

- `selftest.ok` berichtet unter `isolation`, was ein Auftrag erreicht; `selftest.pruefen` nennt
  die Probleme. Tests: `apps/worker/tests/test_runner.py` (echter Kindprozess: Umgebung des
  Elternprozesses, fremder Prüfordner und Datei, `/rules`, Netz, Capabilities, alle
  seccomp-Proben; Prozess mit `setsid` überlebt nicht), `test_sandbox.py` (BPF-Filter in einem
  kleinen Interpreter, ohne Linux).
- Im Worker-Image mit `--security-opt seccomp=unconfined` (so verhält sich mittwald): alle Tests
  grün mit Mounts und Landlock, nur Landlock (Mounts per seccomp-Profil verboten), nur Mounts
  (Landlock verboten); beides verboten: Auftrag abgelehnt. Berichte von vier Korpus-Paketen
  (Intensivscan) isoliert und nicht isoliert identisch.
- `luibui-worker-selbsttest` im Container: prüft wie ein echter Auftrag neben einem Köder-Ordner,
  Exit-Code 0 nur bei voller Isolation. `scripts/release.sh` ruft ihn im neu gebauten Image auf.

## Folgen

- Auf mittwald ist nur belegt, dass `unshare(USER | NET)` geht (27.09.). Ob dort `mount` im
  User-Namensraum oder Landlock erlaubt ist, zeigt erst `luibui-worker-selbsttest` im laufenden
  Worker. Scheitert beides, lehnt der Worker jeden Auftrag ab (fail closed), Prüfungen bleiben
  „fehlgeschlagen“, bis es gelöst ist (Rückweg: vorheriges Image ausrollen).
- Der seccomp-Filter kennt nur x86_64. Auf anderen Architekturen scheitert die Isolation.
- Weiter offen: Der Worker-Elternprozess hat Netz (Datenbank, OSV-Download) und eine eigene
  Datenbankrolle erst nach SEC-2. Der Sandbox-Server für Sprint 6 bleibt ADR-001.
