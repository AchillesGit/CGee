# GeeLympiade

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
2. Bei einer neuen Installation oder nach der alten Schätzspiel-Version zuerst [die Show-Migration](supabase/migrations/20261216090000_show.sql) ausführen. Wenn die Gameshow bereits eingerichtet ist, entfällt dieser Schritt.
3. Im SQL Editor einmal [die Erweiterung für Teams, Buzzer und Fragenserien](supabase/migrations/20261220090000_rounds.sql) ausführen. Danach die aktualisierten Dateien veröffentlichen und alle Geräte neu laden. Am besten zwischen zwei Shows aktualisieren. Beim lokalen Start mit `npm start` erfolgt die Migration automatisch.
4. Einmal [die GeeLympiade-Migration](supabase/migrations/20261222090000_geelympiade.sql) ausführen. Sie ergänzt die Musik-Konfiguration und benennt die alten Standardtitel um. Eigene Titel bleiben erhalten. Lokal wird sie beim Start automatisch angewendet.
5. In `online-config.js` die Projekt-URL und den öffentlichen Publishable Key prüfen. Nur öffentliche Werte verwenden. Für direkte Aktualisierungen öffentliche Realtime-Kanäle zulassen. Der Kanal meldet allein eine Änderung. Die jeweilige Ansicht lädt den sichtbaren Spielstand über eine Datenbankfunktion. Zusätzlich wird alle 3,5 Sekunden synchronisiert.
6. Über GitHub Pages den Projektstamm veröffentlichen. Die Seite läuft ohne Build. Ein normaler statischer Webserver nutzt ebenfalls Supabase. Nur `npm start` verwendet die lokale Datenbank.

Beide Betriebsarten führen die gleichen Spielregeln aus. Räume werden getrennt gespeichert. Den Raumcode nur mit der Runde teilen, denn wer ihn kennt, kann die TV-Ansicht öffnen.

## Spielplan vorbereiten

- In **Show anpassen** bearbeitet die Spielleitung Titel, Titelbild, Startguthaben und die Preise für Platz 1 bis 3. Pro Platz sind ein freier Text und ein Bild möglich. Leere Felder lassen den jeweiligen Preis weg.
- **Spiel hinzufügen** und das Stiftsymbol öffnen die Spieldaten. Die Pfeile ändern die Reihenfolge. **Mischen** würfelt den Plan einmal neu. Der zuletzt bearbeitete Plan kann beim Erstellen des nächsten Raums im selben Browser wiederverwendet werden.
- Für **Vor Ort**, **Quiz**, **Schätzen** und **Buzzer** stehen alle drei Aufstellungen zur Wahl. Die Gewinnstaffelung lässt sich pro Spiel einschalten.
- Bei digitalen Spielen fügt **Frage hinzufügen** eine weitere Frage an. Jede Frage hat ein eigenes optionales Bild. Das separate Spielbild gehört zur Ankündigung. Beim Quiz werden vier Antwortmöglichkeiten und die richtige Lösung hinterlegt, beim Schätzen eine Zahl. Die Musterlösung für die Spielleitung beim Buzzern ist optional.
- **Datei wählen** verkleinert JPG, PNG, WebP oder AVIF im Browser und speichert das Bild mit dem Spielplan. Alternativ sind HTTPS-Links oder Pfade wie `assets/abend.webp` möglich. Der gesamte Plan einschließlich Bildern darf bis zu 4 MB umfassen, mit 1 bis 80 Spielen und bis zu 100 Fragen pro Spiel.
- Personen ohne Handy können in der Lobby hinzugefügt werden. Die Spielleitung übernimmt ihre Eingaben. Für Zeitmessung und Buzzer empfehlen sich eigene Geräte.

## GeeLympiade und Musik

Das helle Olympia-Theme zeigt fünf farbige Krokodilkränze in der Anordnung der Referenz. Dafür wird der bereits mitgelieferte transparente Kranz verwendet und im Browser eingefärbt. Die neuen Chat-Bilder sind nicht als Dateien im Repository vorhanden; als exaktes Motiv lässt sich das zusammengesetzte Bild unter **Show anpassen → Titelbild → Datei wählen** hochladen.

Unter **Show anpassen → Soundtracks** sind die beiden gewünschten YouTube-Links voreingestellt. Der Intro-Track begleitet die erste Spielankündigung. Nach jeder Spielvorstellung startet beim Wechsel zur Einsatzphase bzw. direkt zum Spiel der zweite Track. Er startet bei Geboten und Aufstellungsänderungen nicht erneut und endet beim Auflösen der ersten Frage bzw. des Vor-Ort-Spiels. Weitere Fragen starten ihn nicht erneut. Leere Musikfelder deaktivieren den jeweiligen Track.

Am TV bzw. Vorführgerät einmal **Ton einschalten** drücken. Andere Geräte stumm lassen, um doppelte Wiedergabe zu vermeiden. Die Freigabe gilt nur für den aktuellen Tab und muss nach einem Neuladen erneut erfolgen. Der sichtbare YouTube-Player mit Pause, Lautstärke und einem Link zu YouTube steht unter dem Spielbereich. Sollte der Browser Autoplay verhindern, dort Play drücken. Das Ausschalten des Tons entfernt den Player und beendet die Musik. Ohne Tonfreigabe wird kein YouTube-Player geladen.

Die Musik braucht eine Internetverbindung. Einbettung, Werbung und Verfügbarkeit hängen von YouTube und den Einstellungen des Rechteinhabers ab. Für die Verwendung beim Event müssen die nötigen Musikrechte vorliegen. Es werden keine Audiodateien von YouTube heruntergeladen oder in Supabase gespeichert.

PNG- und JPEG-Fragebilder funktionieren auch mit Supabase Free. Die App speichert die im Browser verkleinerten Bilder im Spielplan in der Datenbank; ein Storage-Bucket ist dafür nicht nötig. Das Limit von 4 MB gilt für den gesamten Plan, nicht pro Bild. Datenbank- und Übertragungskontingente des Projekts gelten weiterhin; bei vielen Bildern oder vielen Teilnehmern bevorzugt Bildlinks verwenden.

## Aufstellung und Einsatz

Mit **Show starten** schließen sich Beitritt und Spielplan. Alle beginnen standardmäßig mit 100 Chips und 0 Punkten. Die Spielleitung kann ein angekündigtes Spiel überspringen oder ein noch nicht abgerechnetes Spiel mit allen Fragen neu starten.

| Modus | Wer spielt mit? | Gewinn für Platz 1 |
| --- | --- | --- |
| Alle gegen alle | Alle starten direkt, ohne Setzphase. | Fester Punktwert aus der Konfiguration, voreingestellt auf 20. |
| Zwei Teams | Die höchsten Gebote werden abwechselnd auf A und B verteilt. | Grundpunkte + eigener Einsatz × Multiplikator |
| Einer gegen alle | Das höchste Gebot spielt gegen die übrigen Bieter. | Grundpunkte + eigener Einsatz × Multiplikator |

In den beiden Modi mit Einsatz öffnen sich die Gebote einmal zu Beginn des Spiels. Die Empfehlung liegt bei 5 bis 20 Chips. Jeder ganze Betrag ab 0 bis zum Guthaben ist zulässig. Wer keine Chips mehr hat, kann einen Freichip setzen. Er zählt für Auswahl und Gewinn und erzeugt keine Schulden. Die Gebote bleiben bis zur Aufdeckung verdeckt. Bei Gleichstand entscheidet das Los. Wer kein Gebot abgibt, setzt aus. Die Spielleitung kann die Aufstellung vor dem Start anpassen.

Nur wer tatsächlich antritt, verbraucht beim abschließenden Auswerten einmal den eigenen Einsatz. Die Aufstellung bleibt über die ganze Fragenserie bestehen. Grundpunkte und Faktor sind je Spiel einstellbar. Bei einem Grundpunkt und Faktor 2 bringen 5 eingesetzte Chips auf Platz 1 insgesamt 11 Punkte. Vor der Abrechnung kann die Spielleitung den Faktor nochmals ändern.

## Fragen und Wertung

Jede digitale Frage beginnt mit fünf Sekunden Countdown. Nach dem Auflösen startet die Spielleitung mit **Nächste Frage** den nächsten Countdown. Erst die letzte Frage löst die gemeinsame Abrechnung aus. Die Zeitmessung erfolgt auf dem Server. Die Verbindung kann bei knappen Ergebnissen mitentscheiden.

- **Quiz** erlaubt eine Antwort pro Person und Frage. Pro Team zählt die schnellste richtige Antwort. Es gewinnt, wer die meisten Fragen richtig hat. Bei gleicher Trefferzahl entscheidet die kürzere Gesamtzeit der richtigen Antworten.
- **Schätzen** wertet je Frage den kleinsten absoluten Abstand pro Team oder Person. Wer mehr Fragen beantwortet hat, liegt vorn. Danach entscheidet die niedrigere Summe der Platzierungen. So zählen Fragen in unterschiedlichen Einheiten gleich viel.
- **Buzzer** zeigt Frage und Buzzer gleichzeitig. Wer zuerst buzzert, antwortet mündlich. Bei **Richtig** ist die Frage entschieden. Bei **Falsch** bleibt die Person bzw. ihr Team für diese Frage gesperrt. Alle anderen dürfen erneut buzzern. Nach dem letzten Fehlversuch endet die Frage automatisch. **Ohne Treffer auflösen** beendet eine offene Frage. Für die Gesamtwertung zählen Treffer und anschließend die kürzere Summe der erfolgreichen Buzzer-Zeiten.
- **Vor Ort** wählt die Spielleitung das Siegerteam oder einzelne Gewinner. Mit Staffelung lassen sich bei „Alle gegen alle“ Platz 1 bis 3 zuweisen. Das zweite Team erhält bei eingeschalteter Staffelung automatisch Platz 2. Direkt nach der Abrechnung kann die Spielleitung das Ergebnis ändern.
- **Gewinn abstufen** vergibt 100 %, 50 % und 25 % des jeweiligen Gewinns für Platz 1 bis 3, auf ganze Punkte gerundet. Bei zwei Teams gibt es zwei Plätze. Ohne Staffelung erhält nur Platz 1 Punkte. Beim Quiz und Buzzer braucht es mindestens einen Treffer, beim Schätzen mindestens einen Tipp. Gleichstände teilen sich den Rang, nachfolgende Plätze werden entsprechend übersprungen.
- **Zwischenstand** zeigt Gesamtpunkte, Rangänderung und Chips. Die Spielleitung kann Punkte und Chips über den Stift korrigieren.
- **Siegerehrung** wertet die Gesamtpunkte aus und zeigt die eingetragenen Preise. Bei einem einzigen Sachpreis für einen geteilten Rang kann die Spielleitung vor dem Finale ein Stechen durchführen und die Punkte im Zwischenstand anpassen.

## Tests

`npm test` startet die Datenbanktests mit einer temporären Datenbank. Die Tests prüfen unter anderem Rollen, verdeckte Gebote, Freichips, feste und gestaffelte Gewinne, Teamantworten, Buzzer-Sperren, Fragenfolgen, Zeitmessung und Gleichstände.
