# Spielabend

Eine Gameshow für einen gemeinsamen Bildschirm, die Spielleitung und die Handys der Mitspieler. Alle öffnen dieselbe Seite. Die Spielleitung erstellt den Raum und öffnet **TV-Ansicht** auf dem großen Bildschirm. Auf einem zweiten Gerät funktioniert auch der **TV-Link**. Die Mitspieler scannen den QR-Code oder geben auf der Startseite ihren Spielcode und Namen ein.

## Im eigenen WLAN starten

Auf einem Laptop mit Node.js ab Version 22 im Projektordner ausführen.

```sh
npm ci
npm start
```

Öffne die vom Terminal ausgegebene WLAN-Adresse, zum Beispiel `http://192.168.1.30:3000/`. Bei mehreren Netzwerkkarten die Adresse des gemeinsamen WLANs wählen. Das Gastnetz muss Verbindungen zwischen den Geräten erlauben. Den Laptop während der Show eingeschaltet lassen. Der Port lässt sich über die Umgebungsvariable `PORT` ändern.

Der Server läuft über HTTP im vertrauten lokalen Netz. Er benötigt nach der Installation keine Internetverbindung. Die eingebettete PostgreSQL-Datenbank (PGlite) speichert die Räume in `.spielabend/`. Ein Neuladen oder ein Serverneustart erhält den Spielstand. Dieselbe Adresse und dasselbe Browserprofil verwenden, damit die Rolle über das Sitzungscookie wiederhergestellt wird. Die Spielleitung und jeder Mitspieler brauchen jeweils ein eigenes Browserprofil oder Gerät. Die TV-Ansicht kann im zweiten Tab der Spielleitung geöffnet werden.

## Online mit Supabase und GitHub Pages

1. Im Supabase-Projekt unter **Authentication → Sign In / Providers** die anonymen Anmeldungen aktivieren.
2. Im SQL Editor einmal [die neue Migration](supabase/migrations/20261216090000_show.sql) ausführen. Sie funktioniert in einem neuen Projekt und nach der früheren Schätzspiel-Migration. Alte Räume bleiben in ihren bisherigen Tabellen. Für die Gameshow einen neuen Raum erstellen.
3. In `online-config.js` die Projekt-URL und den öffentlichen Publishable Key prüfen. Nur öffentliche Werte verwenden. Für direkte Aktualisierungen öffentliche Realtime-Kanäle zulassen. Der Kanal meldet allein eine Änderung. Die jeweilige Ansicht lädt den sichtbaren Spielstand über eine Datenbankfunktion. Zusätzlich wird alle 3,5 Sekunden synchronisiert.
4. Über GitHub Pages den Projektstamm veröffentlichen. Die Seite läuft ohne Build. Ein normaler statischer Webserver nutzt ebenfalls Supabase. Nur `npm start` verwendet die lokale Datenbank.

Beide Betriebsarten führen die gleichen Spielregeln aus. Räume werden getrennt gespeichert. Den Raumcode nur mit der Runde teilen, denn wer ihn kennt, kann die TV-Ansicht öffnen.

## Spielplan vorbereiten

- **Show anpassen** ändert Titel, Titelbild und Startguthaben. Bilder können per HTTPS oder aus `assets/` eingebunden werden, etwa `assets/abend.webp`.
- **Spiel hinzufügen** und das Stiftsymbol öffnen die Spieldaten. Die Pfeile ändern die Reihenfolge. **Mischen** würfelt den Plan einmal neu. Der zuletzt bearbeitete Plan kann beim Erstellen des nächsten Raums im selben Browser wiederverwendet werden.
- Bierpong, ein Quiz und eine Schätzfrage dienen als Beispiele. Jede digitale Frage ist ein eigener Spielplaneintrag mit eigener Setzphase. Weitere Fragen lassen sich über **Spiel hinzufügen** anlegen.
- Personen ohne Handy können in der Lobby hinzugefügt werden. Die Spielleitung gibt ihre Gebote und gegebenenfalls Antworten ein. Beim Geschwindigkeitsquiz sind eigene Geräte sinnvoll.
- Mit **Show starten** schließen sich Beitritt und Spielplan. Die Spielleitung kündigt das Spiel an, öffnet die Setzphase und deckt die Gebote auf. Wer bis dahin kein Gebot abgegeben hat, setzt aus. Eine noch nicht gewertete Runde kann neu gestartet oder bei der Ankündigung übersprungen werden.

## Wertung

Alle beginnen standardmäßig mit 100 Chips und 0 Punkten. Pro Spiel ist ein ganzzahliges Gebot von 0 bis zum verbleibenden Guthaben möglich. Das Gebot bleibt bis zur Aufdeckung verdeckt. Für zwei Teams werden die höchsten Gebote abwechselnd auf A und B verteilt. Bei gleich hohen Geboten entscheidet das Los. Bei „Einer gegen alle“ spielt das höchste Gebot gegen die übrigen Bieter. Die Spielleitung kann die Aufstellung vor dem Start ändern. Bei „Alle gegen alle“ spielt jeder mit Gebot.

Nur wer antritt, verbraucht beim Auswerten den eigenen Einsatz. Jeder Gewinner erhält **Grundpunkte + eigener Einsatz × Multiplikator**. Die Vorgabe ist ein Grundpunkt und Faktor 2. Wer mit 5 von 100 Chips gewinnt, hat anschließend 95 Chips und 11 zusätzliche Punkte. Bei einer Niederlage bleiben 95 Chips und die bisherige Punktzahl. Wer aussetzt, behält alle 100 Chips. Grundpunkte und Faktor sind je Spiel einstellbar. Vor der Abrechnung kann die Spielleitung den Faktor nochmals ändern.

- **Vor Ort** gewinnt das ausgewählte Team oder bei freier Einzelwertung eine oder mehrere ausgewählte Personen. Direkt nach der Abrechnung lässt sich das Ergebnis zurücknehmen.
- **Quiz** und **Schätzfrage** beginnen nach fünf Sekunden Countdown. Pro Person zählt eine Antwort. Im Quiz gewinnt die zuerst beim Server eingegangene richtige Antwort. Netzwerklaufzeiten können knappe Ergebnisse beeinflussen. Bei Schätzfragen gewinnen alle mit dem kleinsten absoluten Abstand.
- **Zwischenstand** zeigt Gesamtpunkte, Rangänderung und Chips. Die Spielleitung kann Punkte und Chips über den Stift korrigieren.
- **Siegerehrung** wertet die Gesamtpunkte aus. Punktgleiche teilen sich den Rang, der nächste Rang wird entsprechend übersprungen. Falls es nur einen Sachpreis pro Rang gibt, vor dem Finale ein Stechen durchführen und die Punkte im Zwischenstand anpassen. Die angezeigten Richtwerte für Rang 1 bis 3 sind 30, 15 und 5 Euro.

## Tests

`npm test` startet die Datenbanktests mit einer temporären Datenbank. Die Tests prüfen unter anderem Rollen, verdeckte Gebote, Abrechnung, Korrekturen, Zeitmessung und Gleichstände.
