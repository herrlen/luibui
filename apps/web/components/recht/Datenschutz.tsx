import { KONTAKT, Rechtstext, Zeilen } from "./Rechtstext";
import { WiderspruchSchalter } from "./WiderspruchSchalter";

// Every statement here must match the code (apps/api, apps/worker, apps/web). When the processing
// changes, this text changes in the same commit.
//
// ENTWURF – anwaltlich prüfen (Abschnitte 3, 3a, 7, 8 und 9 seit 19.10.2026, Reichweitenmessung,
// ADR-004). Offen für die Prüfung: ob § 25 Abs. 1 TDDDG greift, weil das Matomo-Skript im Browser
// läuft und Adresse, Referrer und lokale Uhrzeit liest, obwohl es nichts speichert und keine
// Gerätemerkmale ausliest. Sieht die Prüfung das so, braucht die Messung eine Einwilligung (dann
// Banner oder Messung aus: MATOMO_* leer lassen).
export function Datenschutz() {
  const mail = <a href={`mailto:${KONTAKT}`}>{KONTAKT}</a>;
  return (
    <Rechtstext titel="Datenschutzerklärung" stand="19. Oktober 2026">
      <section>
        <h2>1. Verantwortlicher</h2>
        <p>
          Len Messerschmidt e.K.
          <br />
          Norderreihe 21
          <br />
          22767 Hamburg
          <br />
          E-Mail: {mail}
        </p>
      </section>

      <section>
        <h2>2. Für welche Angebote diese Erklärung gilt</h2>
        <ul>
          <li>
            <strong>luibui.com</strong> – die öffentliche Seite mit dem Schnellscan. Dafür brauchst du kein Konto.
          </li>
          <li>
            <strong>app.luibui.com</strong> – der Entwicklerbereich mit Konto, Projekten, Dateien und Berichten.
          </li>
          <li>
            <strong>api.luibui.com</strong> – die Schnittstelle für Kommandozeile und CI, nur mit API-Token.
          </li>
        </ul>
        <p>Wer nur den Schnellscan nutzt, den betreffen die Abschnitte 5 und 6 nicht.</p>
      </section>

      <section>
        <h2>3. Aufruf der Seiten</h2>
        <p>
          Beim Ausliefern der Seiten verarbeitet unser Hoster technisch notwendige Verbindungsdaten wie IP-Adresse,
          Zeitpunkt und aufgerufene Adresse. Grundlage ist unser berechtigtes Interesse am sicheren Betrieb (Art. 6
          Abs. 1 lit. f DSGVO). luibui selbst schreibt keine Zugriffsprotokolle.
        </p>
        <p>
          Es gibt keine Werbung, keine Profile, keine Werbe-Tracker und keine eingebetteten fremden Dienste. Schriften und
          alle anderen Bestandteile liefern wir selbst aus; dein Browser lädt nichts von fremden Servern. Wie oft welche
          Seiten aufgerufen werden, messen wir ohne Cookies mit unserem eigenen Matomo (Abschnitt 3a).
        </p>
      </section>

      {/* ENTWURF – anwaltlich prüfen (siehe Kommentar oben) */}
      <section id="reichweitenmessung" aria-labelledby="reichweitenmessung-titel">
        <h2 id="reichweitenmessung-titel">3a. Reichweitenmessung mit Matomo, ohne Cookies</h2>
        <p>
          Um zu verstehen, wie luibui genutzt wird – welche Seiten aufgerufen werden, wie viele Besucher einen
          Schnellscan starten oder sich registrieren –, messen wir die Reichweite mit Matomo. Matomo betreiben wir selbst
          unter analytics.klatxt.de auf einem Server der Mittwald CM Service GmbH &amp; Co. KG in Deutschland (Abschnitt
          9). Kein anderer Dienst ist beteiligt, nichts davon geht an Dritte.
        </p>
        <Zeilen
          zeilen={[
            [
              "Wie gemessen wird",
              "Dein Browser lädt das Matomo-Skript von luibui.com beziehungsweise app.luibui.com (/stat.js) und schickt die Messung an unseren eigenen Server (/stat). Erst dieser reicht sie an Matomo weiter; dein Browser hat keine Verbindung zum Matomo-Server.",
            ],
            [
              "Ohne Cookies und Gerätemerkmale",
              "Die Messung setzt keine Cookies und legt nichts im Speicher deines Browsers ab. Sie liest keine Gerätemerkmale aus (keine Bildschirmauflösung, keine Plugins, keine Client Hints) und misst keine Ladezeiten. Klicks auf Links werden nicht allgemein verfolgt, nur die Ereignisse unten; die Verweildauer wird nicht laufend gemessen.",
            ],
            [
              "Welche Daten",
              "Die Adresse der Seite in vereinfachter Form ohne Kennungen: Nummern von Prüfungen, Berichten, Projekten und Belegen, Links zum Teilen, Dateinamen sowie Namespace und Name von Paketen ersetzen wir durch Platzhalter (zum Beispiel /schnellscan/:id), und Parameter in der Adresse entfallen; nur auf den öffentlichen Seiten von luibui.com bleiben Kampagnenangaben (utm_…). Dazu ein allgemeiner Seitentitel (zum Beispiel „Prüfbericht“), die vorige Seite in derselben Form oder von fremden Seiten nur deren Domain, die Uhrzeit in deinem Browser, die Kennung deines Browsers (User-Agent) und deine bevorzugte Sprache. Was du prüfen lässt – Adressen von Repositorys, Dateinamen, Paketnamen, Inhalte und Befunde – erreicht Matomo nie.",
            ],
            [
              "Ereignisse",
              "Einzelne Aktionen ohne Angaben zu dir: Klick auf „Kostenlos registrieren“ (mit der Stelle auf der Seite), Start einer Prüfung (nur die Art: Repository, Datei, Projekt-Upload oder Einzeldatei), Ende einer Prüfung (nur die Gesamtampel) oder ihr Fehlschlag, Teilen und Herunterladen eines Berichts (nur das Format), abgeschlossene Registrierung und Anmeldung mit Passwort. Unser Server lässt nur diese festgelegten Ereignisse durch.",
            ],
            [
              "IP-Adresse",
              "Wir kürzen sie auf unserem Server, bevor sie an Matomo geht: bei IPv4 auf die ersten beiden Blöcke (aus 203.0.113.42 wird 203.0.0.0), bei IPv6 auf die ersten 48 Bit. Damit lässt sich höchstens noch das Land bestimmen, nicht die Person. Gegen massenhafte Aufrufe zählen wir die volle Adresse nur im Arbeitsspeicher (höchstens 120 Aufrufe je Minute) und verwerfen sie nach spätestens zwei Minuten.",
            ],
            [
              "Besuche",
              "Ohne Cookies fasst Matomo die Seitenaufrufe eines Besuchs über einen Prüfwert aus gekürzter IP-Adresse, Browser-Kennung und Sprache zusammen, der jeden Tag neu gebildet wird. Über Tage oder Geräte hinweg erkennt Matomo dich nicht wieder. luibui.com und app.luibui.com zählen als eine Website, damit der Weg von der Startseite zur Registrierung ein Besuch bleibt.",
            ],
            [
              "Grundlage",
              "Unser berechtigtes Interesse, zu verstehen, wie luibui genutzt wird, und das Angebot danach zu verbessern (Art. 6 Abs. 1 lit. f DSGVO). Weil die Messung nichts auf deinem Gerät speichert, keine Gerätemerkmale ausliest und keine Angaben zu dir enthält, fragen wir keine Einwilligung ab; du kannst jederzeit widersprechen.",
            ],
            [
              "Speicherdauer",
              "Die einzelnen Aufrufe löscht Matomo nach 12 Monaten automatisch. Danach bleiben nur zusammengefasste Zahlen ohne Bezug zu einzelnen Besuchen (zum Beispiel Aufrufe je Seite und Monat).",
            ],
            [
              "Widerspruch",
              "Mit dem Schalter unten (Art. 21 DSGVO). Er setzt das Cookie luibui_widerspruch (Abschnitt 8); solange es besteht, lädt dein Browser das Matomo-Skript nicht, und unser Server verwirft jede Messung, die trotzdem ankommt. Sendet dein Browser „Do Not Track“ oder „Global Privacy Control“, messen wir ebenfalls nicht. Der Widerspruch gilt für diesen Browser auf luibui.com und app.luibui.com; löschst du deine Cookies, ist er aufgehoben.",
            ],
          ]}
        />
        <WiderspruchSchalter />
      </section>

      <section>
        <h2>4. Schnellscan ohne Konto</h2>
        <Zeilen
          zeilen={[
            [
              "Adresse des Repositorys",
              "Um das öffentliche Repository zu prüfen, das du angibst. Unser Server lädt es dafür bei GitHub, Codeberg oder GitLab herunter. Grundlage: Nutzungsverhältnis auf deine Anfrage (Art. 6 Abs. 1 lit. b DSGVO).",
            ],
            [
              "Inhalt des Repositorys",
              "Wird nur für die Dauer der Prüfung in einem eigenen Arbeitsordner abgelegt und danach gelöscht. Nichts daraus wird ausgeführt.",
            ],
            [
              "Bericht",
              "Wird 7 Tage gespeichert, damit du ihn über den Link abrufen kannst, und danach automatisch gelöscht. Er enthält Dateinamen und kurze Ausschnitte aus dem Repository, keine Angaben zu dir.",
            ],
            [
              "IP-Adresse",
              "Um Missbrauch zu begrenzen (höchstens drei Schnellscans pro Tag). Grundlage: berechtigtes Interesse (Art. 6 Abs. 1 lit. f DSGVO). Die Adresse liegt nur im Arbeitsspeicher, wird nicht in eine Datei oder Datenbank geschrieben und nach 24 Stunden verworfen.",
            ],
          ]}
        />
      </section>

      <section>
        <h2>4a. Kontaktformular</h2>
        <p>
          Was du ins Kontaktformular schreibst (Name, freiwillig; E-Mail-Adresse für die Antwort; Nachricht), schicken
          wir per E-Mail an unser Postfach {mail}. luibui selbst speichert die Nachricht nicht. Im Postfach bleibt sie,
          bis die Anfrage erledigt ist. Grundlage: die Bearbeitung deiner Anfrage (Art. 6 Abs. 1 lit. b DSGVO) und
          unser berechtigtes Interesse, Anfragen zu beantworten (Art. 6 Abs. 1 lit. f DSGVO). Gegen massenhafte
          Nachrichten zählen wir pro IP-Adresse höchstens fünf Nachrichten pro Stunde, nur im Arbeitsspeicher.
        </p>
      </section>

      <section>
        <h2>5. Konto im Entwicklerbereich</h2>
        <p>
          Mit der Registrierung entsteht ein Konto. Grundlage ist die Erfüllung des Nutzungsverhältnisses (Art. 6 Abs.
          1 lit. b DSGVO), soweit unten nichts anderes steht. Wir verschicken keine Werbung und keine Newsletter, nur
          diese Mails:
        </p>
        <ul>
          <li>den Bestätigungslink nach der Registrierung;</li>
          <li>
            den Link für ein neues Passwort, wenn du ihn anforderst (über „Passwort vergessen“ oder angemeldet unter
            „Konto“ mit „Passwort zurücksetzen“);
          </li>
          <li>
            beim Ändern der E-Mail-Adresse einen Bestätigungslink an die neue und danach einen Hinweis an die bisherige
            Adresse;
          </li>
          <li>
            Sicherheitshinweise: „Du hast schon ein Konto“, wenn jemand mit deiner Adresse ein neues Konto anlegen will,
            und eine Warnung, wenn nach dem richtigen Passwort wiederholt falsche Codes der Zwei-Faktor-Anmeldung
            eingegeben werden (siehe unten). Grundlage: berechtigtes Interesse am Schutz deines Kontos (Art. 6 Abs. 1
            lit. f DSGVO);
          </li>
          <li>
            Benachrichtigungen zu deinen Projekten und veröffentlichten Paketen (neue Befunde bei der Nachprüfung oder
            nach einem Push, Entscheidungen über Einsprüche). Jede Art kannst du unter „Konto“ → „Benachrichtigungen“
            abschalten.
          </li>
        </ul>
        <Zeilen
          zeilen={[
            ["E-Mail-Adresse", "Dein Kennzeichen für die Anmeldung."],
            [
              "Bestätigungslink",
              "Nach der Registrierung schicken wir einen Link an deine E-Mail-Adresse. Gibt es zu der Adresse schon ein Konto, entsteht kein zweites; wir schicken stattdessen höchstens dreimal pro Stunde den Hinweis „Du hast schon ein Konto“ mit Links zum Anmelden und zum Zurücksetzen des Passworts. Die Antwort auf der Seite ist in beiden Fällen gleich. Gespeichert wird nur ein Prüfwert (SHA-256) des Links; er gilt 24 Stunden und nur einmal. Erneut anfordern kannst du ihn höchstens dreimal pro Stunde.",
            ],
            [
              "Link für ein neues Passwort",
              "Nur auf deine Anforderung. Gespeichert wird nur ein Prüfwert (SHA-256) des Links; er gilt eine Stunde und nur einmal, höchstens drei Anforderungen pro Stunde, beide Wege zusammengezählt. Ob es zu einer Adresse ein Konto gibt, verrät die Antwort nicht. Setzt du dein Passwort über den Link neu, enden alle Sitzungen, alle API-Tokens werden widerrufen und alle anderen offenen Links für ein neues Passwort verfallen.",
            ],
            [
              "Guthaben",
              "Jede Gutschrift und Abbuchung (Startguthaben, Kauf, Prüfung, Erstattung) mit Zeitpunkt, damit du und wir den Stand nachvollziehen können. Bis du dein Konto löschen lässt.",
            ],
            [
              "Passwort",
              "Wir speichern nicht dein Passwort, sondern nur einen Prüfwert daraus (Argon2id mit Zufallssalz). Daraus lässt sich das Passwort nicht zurückrechnen, auch wir können es nicht einsehen.",
            ],
            [
              "Zwei-Faktor-Anmeldung",
              "Freiwillig. Das Geheimnis für die Einmalcodes liegt verschlüsselt in der Datenbank; der Schlüssel liegt getrennt davon in der Serverumgebung. Damit jeder Code nur einmal gilt, speichern wir den Zeitabschnitt des zuletzt benutzten Codes. Schaltest du die Zwei-Faktor-Anmeldung ein, enden alle anderen Sitzungen.",
            ],
            [
              "Falsche Codes der Zwei-Faktor-Anmeldung",
              "Wir zählen falsche Codes in Folge und speichern die Zahl und das Ende der Wartezeit beim Konto. Ab dem fünften falschen Code wartest du vor dem nächsten Versuch, jedes Mal doppelt so lange (30 Sekunden bis höchstens eine Stunde). Beim fünften und beim zwanzigsten falschen Code schicken wir eine Warnung an deine E-Mail-Adresse, denn das Passwort war richtig. Jeder falsche Code steht mit seiner laufenden Nummer im Aktionsprotokoll. Der richtige Code setzt Zahl und Wartezeit zurück. Grundlage: berechtigtes Interesse am Schutz deines Kontos (Art. 6 Abs. 1 lit. f DSGVO).",
            ],
            [
              "Sitzungen und API-Tokens",
              "Damit du angemeldet bleibst und Kommandozeile oder CI nutzen kannst. Gespeichert wird nur ein Prüfwert (SHA-256) des Tokens, nicht das Token selbst. Änderst du dein Passwort im Konto, enden deine anderen Sitzungen; die API-Tokens widerrufen wir dabei nur, wenn du es auswählst.",
            ],
            ["Zeitpunkte", "Registrierung und letzte Anmeldung, zur Nachvollziehbarkeit des Kontos."],
            [
              "Fehlgeschlagene Anmeldungen",
              "Nach zehn Fehlversuchen innerhalb von 15 Minuten wird die Anmeldung von diesem Anschluss (IP-Adresse) und für diese E-Mail-Adresse vorübergehend gesperrt. Ein Browser mit dem Gerätecookie (Abschnitt 8) hat statt der Sperre für die Adresse einen eigenen Zähler, die Sperre für den Anschluss gilt immer. Grundlage: berechtigtes Interesse am Schutz deines Kontos (Art. 6 Abs. 1 lit. f DSGVO). Die Zähler liegen nur im Arbeitsspeicher.",
            ],
          ]}
        />
      </section>

      <section>
        <h2>5a. Kauf von Guthaben über PayPal</h2>
        <p>Kaufst du Guthaben, wickelt PayPal die Zahlung ab. Deine Zahlungsdaten gibst du nur bei PayPal ein; Konto- oder Kartendaten erreichen uns nie.</p>
        <Zeilen
          zeilen={[
            ["An PayPal übermittelt", "Betrag, Währung und die Beschreibung des Pakets (z. B. „luibui: 10 Prüfungen“) sowie eine interne Kennung deines Kontos als Referenz."],
            [
              "Bei uns gespeichert",
              "Bestellnummer und Transaktionsnummer von PayPal, Paket, Betrag, Zahlungsstatus, Zeitpunkt, Belegnummer und die E-Mail-Adresse deines Kontos zum Zeitpunkt des Kaufs, für den Beleg.",
            ],
            ["Grundlage", "Erfüllung des Kaufvertrags (Art. 6 Abs. 1 lit. b DSGVO) und handels- sowie steuerrechtliche Aufbewahrungspflichten (Art. 6 Abs. 1 lit. c DSGVO)."],
            ["Speicherdauer", "Zahlungsbelege 10 Jahre nach § 147 AO und § 257 HGB. Diese Frist geht der Löschung auf Verlangen vor; wird dein Konto gelöscht, bleibt der Beleg ohne Verknüpfung zum Konto erhalten."],
            [
              "Drittland",
              "PayPal (Europe) S.à r.l. et Cie, S.C.A., Luxemburg, hat Konzernverbindungen in die USA. Die Übermittlung stützt sich auf Art. 49 Abs. 1 lit. b DSGVO: Sie ist für die Erfüllung des Vertrags erforderlich, den du mit uns schließt. Es gelten zusätzlich die Datenschutzhinweise von PayPal.",
            ],
          ]}
        />
        <p>Wer nichts kauft, für den entsteht keiner dieser Datensätze, und es wird nichts an PayPal übermittelt.</p>
      </section>

      <section>
        <h2>6. Projekte, Dateien und Berichte</h2>
        <Zeilen
          zeilen={[
            [
              "Hochgeladene Dateien",
              "Die Dateien, Ordner, Archive, Texte oder Repositorys, die du prüfen lässt. Sie liegen verschlüsselt (AES-256-GCM, ein eigener Schlüssel pro Projekt) auf dem Server, bis du das Projekt löschst. Gespeichert werden höchstens die letzten 10 Versionen und 500 MB pro Konto. Mit der Option „nach Prüfung löschen“ werden die Dateien direkt nach der Prüfung entfernt.",
            ],
            [
              "Einzelprüfungen",
              "Ziehst du Dateien direkt auf die Übersicht, werden sie geprüft, aber nicht gespeichert. Nur der Bericht bleibt, bis du ihn löschst.",
            ],
            [
              "Berichte",
              "Ampeln, Note, Befunde mit Datei, Zeile und kurzem Ausschnitt sowie der Status, den du Befunden gibst. Sie bleiben erhalten, bis du das Projekt löschst.",
            ],
            [
              "Webhooks",
              "Nur wenn du für ein Git-Projekt einen Webhook einrichtest. Das Geheimnis zur Prüfung der Signatur liegt verschlüsselt in der Datenbank. Von einer Lieferung, die eine Prüfung startet, speichern wir nur einen Prüfwert (SHA-256) ihres Inhalts und ihre Liefer-ID, damit dieselbe Lieferung keine zweite Prüfung auslöst. Den Inhalt selbst, der zum Beispiel Namen und E-Mail-Adressen der Commit-Autoren enthalten kann, lesen wir nur, um Repository und Branch zu erkennen, und speichern ihn nicht.",
            ],
            [
              "Bekannte Schadsoftware",
              "Stimmt der Prüfwert einer Datei mit einer bekannten Schadsoftware überein, wird die Datei nicht gespeichert.",
            ],
          ]}
        />
        <p>
          Bitte lade keine personenbezogenen Daten anderer Menschen hoch. Findet die Prüfung solche Daten, etwa
          E-Mail-Adressen in einer Tabelle oder Standortdaten in einem Foto, weist der Bericht darauf hin, ohne die
          Werte anzuzeigen.
        </p>
        <p>
          Die Prüfung liest und analysiert die Dateien nur. Nichts daraus wird ausgeführt. Sie läuft in einem Prozess
          ohne Internetzugang; der Arbeitsordner wird nach jeder Prüfung gelöscht.
        </p>
      </section>

      <section>
        <h2>7. Wie lange wir speichern</h2>
        <Zeilen
          zeilen={[
            ["Konto", "Bis du es löschst (Konto → Konto löschen)."],
            ["Zahlungsbelege", "10 Jahre (§ 147 AO, § 257 HGB), auch nach Löschung des Kontos."],
            ["Bestätigungslink", "24 Stunden gültig, der Prüfwert wird mit dem Konto gelöscht."],
            ["Link für ein neues Passwort", "Eine Stunde gültig, der Prüfwert wird mit dem Konto gelöscht."],
            ["Link zum Teilen eines Berichts", "Nur wenn du ihn erzeugst; gespeichert werden nur ein Prüfwert (SHA-256) und das Ablaufdatum. Gilt 90 Tage, wenn du nichts anderes wählst (7, 30, 90 oder 365 Tage oder ohne Ende), und endet vorher, wenn du das Teilen beendest, einen neuen Link erzeugst oder den Bericht löschst. Links, die vor Einführung des Ablaufs erzeugt wurden, haben kein Ablaufdatum und gelten, bis du das Teilen beendest. Wer den Link hat, sieht den Bericht, aber keine Kontodaten."],
            ["Projekte, Dateien, Berichte", "Bis du das Projekt löschst; höchstens die letzten 10 Versionen."],
            ["Bericht einer Einzelprüfung", "Bis du ihn löschst. Die geprüften Dateien werden nicht gespeichert."],
            ["Bericht eines Schnellscans", "7 Tage."],
            ["Sitzung", "14 Tage oder bis du dich abmeldest. Ein neues Passwort beendet die Sitzungen früher (Abschnitt 5)."],
            ["API-Token", "Bis du es widerrufst oder dein Passwort über den Link neu setzt."],
            ["Gerätecookie", "180 Tage ab der letzten erfolgreichen Anmeldung in diesem Browser (Abschnitt 8)."],
            ["Zähler falscher Zwei-Faktor-Codes", "Bis zum nächsten richtigen Code oder bis das Konto gelöscht wird."],
            ["Prüfwerte von Webhook-Lieferungen", "90 Tage; ältere Einträge werden beim nächsten Eingang für das Projekt gelöscht, alle spätestens mit dem Projekt."],
            ["IP-Adresse für die Missbrauchsgrenze", "Höchstens 24 Stunden, nur im Arbeitsspeicher."],
            [
              "Reichweitenmessung (Matomo)",
              "Einzelne Aufrufe 12 Monate, danach nur zusammengefasste Zahlen (Abschnitt 3a). Die volle IP-Adresse für die Begrenzung der Aufrufe höchstens zwei Minuten, nur im Arbeitsspeicher.",
            ],
            ["Widerspruch gegen die Reichweitenmessung", "Das Cookie luibui_widerspruch gilt 400 Tage, bis du die Messung wieder aktivierst oder deine Cookies löschst."],
            ["Nachricht über das Kontaktformular", "Bei luibui gar nicht; im Postfach, bis die Anfrage erledigt ist."],
            [
              "Aktionsprotokoll",
              "Metadaten zu Aktionen wie Registrierung, Anmeldung, Anlegen oder Löschen eines Projekts, Start einer Prüfung und Erstellen eines Tokens, ohne Inhalte. Es dient der Sicherheit (Art. 6 Abs. 1 lit. f DSGVO). Wird das Konto gelöscht, verlieren die Einträge den Bezug zu dir.",
            ],
          ]}
        />
      </section>

      <section>
        <h2>8. Cookies</h2>
        {/* ENTWURF – anwaltlich prüfen: luibui_widerspruch und die Begründung ohne Banner (19.10.2026) */}
        <Zeilen
          zeilen={[
            ["__Host-luibui_session", "Anmeldung im Entwicklerbereich. 14 Tage oder bis zum Abmelden. Nur app.luibui.com."],
            ["luibui_geraet", "Schutz der Anmeldung vor Aussperrung. 180 Tage ab der letzten Anmeldung. Nur app.luibui.com, nur /api/v1/auth."],
            ["luibui_sprache", "Gewählte Sprache, nur nach Klick auf „DE | EN“. Ein Jahr. luibui.com und app.luibui.com."],
            ["luibui_widerspruch", "Widerspruch gegen die Reichweitenmessung, nur nach Klick auf den Schalter in Abschnitt 3a. 400 Tage. luibui.com und app.luibui.com."],
          ]}
        />
        <p>
          <strong>luibui.com</strong> setzt von sich aus keine Cookies. Nur wenn du über „DE | EN“ eine Sprache wählst oder der
          Reichweitenmessung widersprichst, setzen wir das Cookie <code>luibui_sprache</code> beziehungsweise{" "}
          <code>luibui_widerspruch</code> (siehe unten).
        </p>
        <p>
          <strong>app.luibui.com</strong> setzt für die Anmeldung zwei Cookies, sobald du dich anmeldest:{" "}
          <code>__Host-luibui_session</code> enthält dein Sitzungstoken, gilt 14 Tage, ist für Skripte im Browser nicht
          lesbar (HttpOnly), wird nur über HTTPS übertragen (Secure), gilt nur für app.luibui.com und wird nicht an fremde
          Seiten mitgeschickt (SameSite=Lax). Beim Abmelden wird es gelöscht.
        </p>
        <p>
          <code>luibui_geraet</code> merkt sich, dass sich dieser Browser schon einmal erfolgreich bei deinem Konto angemeldet
          hat. Wir setzen es nach jeder erfolgreichen Anmeldung neu. Es enthält die Kennung deines Kontos, eine Zufallszahl
          und eine Signatur, mit der wir erkennen, dass wir es ausgestellt haben. Es gilt 180 Tage ab der letzten Anmeldung,
          wird nur an die Anmeldeschnittstelle von app.luibui.com geschickt (<code>/api/v1/auth</code>), ist für Skripte nicht
          lesbar (HttpOnly), wird nur über HTTPS übertragen (Secure) und nie an fremde Seiten mitgeschickt (SameSite=Strict).
          Beim Abmelden bleibt es bestehen; du kannst es in deinem Browser löschen. Wozu: Nach vielen falschen Passwörtern
          sperren wir die Anmeldung für eine Adresse eine Weile. Mit diesem Cookie gilt die Sperre nicht für deinen Browser,
          er hat einen eigenen Zähler, so dass Fremde dich nicht absichtlich aussperren können. Grundlage für die
          Verarbeitung ist unser berechtigtes Interesse am Schutz deines Kontos (Art. 6 Abs. 1 lit. f DSGVO).
        </p>
        <p>
          <code>luibui_sprache</code> merkt sich, ob du die Seiten auf Deutsch oder Englisch sehen willst. Es enthält nur „de“
          oder „en“, keine Kennung, und wird nur gesetzt, wenn du die Sprache umschaltest. Es gilt ein Jahr, für luibui.com und
          seine Subdomains gemeinsam, ist für Skripte nicht lesbar (HttpOnly), wird nur über HTTPS übertragen (Secure) und nicht
          an fremde Seiten mitgeschickt (SameSite=Lax).
        </p>
        <p>
          <code>luibui_widerspruch</code> merkt sich, dass du der Reichweitenmessung widersprochen hast (Abschnitt 3a). Es
          enthält nur „1“, keine Kennung, und wird nur gesetzt, wenn du den Schalter betätigst; schaltest du die Messung wieder
          ein, wird es gelöscht. Es gilt 400 Tage (länger lassen Browser kein Cookie bestehen), für luibui.com und seine
          Subdomains gemeinsam, wird nur über HTTPS übertragen (Secure) und nicht an fremde Seiten mitgeschickt
          (SameSite=Lax). Anders als die übrigen Cookies ist es für Skripte lesbar, weil das Matomo-Skript vor jeder Messung
          prüft, ob du widersprochen hast.
        </p>
        <p>
          Alle vier Cookies sind nach § 25 Abs. 2 Nr. 2 TDDDG einwilligungsfrei: ohne das Sitzungscookie ist keine Anmeldung
          möglich, das Gerätecookie schützt die Anmeldung zu deinem Konto vor Aussperrung, das Sprachcookie setzen wir nur
          auf deine ausdrückliche Wahl, um die Seiten in der gewünschten Sprache auszuliefern, und das Widerspruchscookie ist
          nötig, damit dein Widerspruch beachtet wird. Die Reichweitenmessung selbst setzt kein Cookie und speichert nichts
          in deinem Browser (Abschnitt 3a). Weitere Cookies, Einträge im Speicher deines Browsers oder Inhalte fremder
          Server gibt es nicht. Deshalb gibt es kein Einwilligungsbanner.
        </p>
      </section>

      <section>
        <h2>9. Empfänger</h2>
        <p>
          Website, Entwicklerbereich, Datenbank, Dateiablage und Postfach werden bei der Mittwald CM Service GmbH &amp; Co. KG,
          Königsberger Straße 4–6, 32339 Espelkamp, betrieben. Das Unternehmen ist als Auftragsverarbeiter nach Art. 28
          DSGVO tätig; ein entsprechender Vertrag besteht. Die Server stehen in Deutschland. Dort läuft auch unser eigenes
          Matomo für die Reichweitenmessung (analytics.klatxt.de, Abschnitt 3a).
        </p>
        <p>
          Kaufst du Guthaben, erhält PayPal die in Abschnitt 5a genannten Angaben. Eine Weitergabe deiner Daten an weitere
          Dritte findet nicht statt. Wir verkaufen keine Daten.
        </p>
      </section>

      <section>
        <h2>10. Drittlandübermittlung</h2>
        <p>
          Außer beim Kauf von Guthaben (PayPal, siehe Abschnitt 5a) werden personenbezogene Daten über dich nicht in ein
          Land außerhalb der EU beziehungsweise des EWR übermittelt. Drei weitere Berührungspunkte nennen wir der
          Vollständigkeit halber:
        </p>
        <ul>
          <li>
            Gibst du ein Repository an, lädt unser Server es beim jeweiligen Anbieter herunter. GitHub hat seinen Sitz
            in den USA. Übertragen werden dabei nur die Adresse des Repositorys und die Adresse unseres Servers, keine
            Daten über dich.
          </li>
          <li>
            Die Datenbank bekannter Sicherheitslücken (OSV) und die Liste bekannter Schadsoftware (MalwareBazaar von
            abuse.ch) lädt unser Server täglich über Google Cloud Storage herunter. Dabei wird nur heruntergeladen,
            nichts von dir oder deinen Dateien verschickt.
          </li>
          <li>Die Prüfung selbst läuft ohne Internetzugang auf unserem Server in Deutschland.</li>
        </ul>
      </section>

      <section>
        <h2>11. Keine automatisierte Entscheidung über Personen</h2>
        <p>
          Ampel und Note bewerten Dateien, nicht Menschen. Es findet keine automatisierte Entscheidung im Sinne von
          Art. 22 DSGVO und kein Profiling statt.
        </p>
      </section>

      <section>
        <h2>12. Datenschutzbeauftragter</h2>
        <p>
          Ein Datenschutzbeauftragter ist nicht bestellt, weil die Voraussetzungen des Art. 37 DSGVO und des § 38 BDSG
          nicht vorliegen. Für alle Fragen zum Datenschutz erreichst du den Verantwortlichen direkt unter {mail}.
        </p>
      </section>

      <section>
        <h2>13. Deine Rechte</h2>
        <ul>
          <li>Auskunft über die zu dir verarbeiteten Daten (Art. 15 DSGVO)</li>
          <li>Berichtigung (Art. 16) und Löschung (Art. 17)</li>
          <li>Einschränkung der Verarbeitung (Art. 18)</li>
          <li>Datenübertragbarkeit (Art. 20)</li>
          <li>
            Widerspruch gegen Verarbeitungen auf Grundlage berechtigter Interessen (Art. 21), für die Reichweitenmessung
            direkt mit dem Schalter in Abschnitt 3a
          </li>
        </ul>
        <p>
          Unter Konto im Entwicklerbereich lädst du alle zu deinem Konto gespeicherten Daten als ZIP herunter
          (Auskunft und Datenübertragbarkeit, gespeicherte Dateien entschlüsselt) und löschst dein Konto mit allen
          Projekten, Dateien, Berichten und Tokens sofort. Für alles andere genügt eine formlose E-Mail an {mail}.
        </p>
        <p>
          Du hast das Recht, dich bei einer Aufsichtsbehörde zu beschweren. Für uns zuständig ist der Hamburgische
          Beauftragte für Datenschutz und Informationsfreiheit, Ludwig-Erhard-Straße 22, 20459 Hamburg.
        </p>
      </section>
    </Rechtstext>
  );
}
