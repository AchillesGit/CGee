# GeeLympiade

Eine Gameshow für einen gemeinsamen Bildschirm, die Spielleitung und die Handys der Mitspieler. Alle öffnen dieselbe Seite. Die Spielleitung erstellt den Raum im Browser des Vorführ-Laptops und teilt diesen Bildschirm per HDMI. Die Mitspieler scannen den QR-Code oder geben auf der Startseite ihren Spielcode und Namen ein.

## Standard-Spielplan des Auftraggebers

Neue Räume verwenden die elf gelieferten Spiele in dieser Reihenfolge: Schätzen, Die einsame Ratte, Wer würde eher?, Chop-Duell, Eierlauf, Wavelength, Blamieren oder Kassieren, Erkenne den Song, Erkenne das Objekt, Nicht lachen und Beer Pong als Finale. Ein bereits gespeicherter Browser-Spielplan bleibt auf Nachfrage wiederverwendbar. **Abbrechen** bei dieser Nachfrage lädt den neuen Standardplan. Bestehende Räume werden nicht nachträglich umgestellt.

Alle starten mit 100 Chips. Bei den ersten zwei Spielen gibt es keine Gebote, danach sind 1 bis 30 Chips bis zur Höhe des Guthabens möglich. Bei 0 Chips gibt es im Standardplan keinen Freichip. Nur die tatsächlich ausgewählten Spieler zahlen ihren Einsatz. Das Gebot entscheidet über den Startplatz; die Siegpunkte sind feste Gewinne. Die Doppelwertung für die letzten zwei Spiele ist in 20 bzw. 24 Punkten pro Gewinner bereits enthalten.

- **Schätzen:** zehn Fragen, pro Frage 7 bis 1 Punkte nach Abstand, bei gleichem Abstand gleicher Rang. Sobald alle abgegeben haben, erfolgt die Auflösung automatisch; die Spielleitung kann fehlende Antworten übergehen. Nach der Summe erhalten Platz 1/2/3 genau 10/6/3 Siegpunkte. Gleichstände auf dem Podium führen zu einer Stechfrage nur für die Punktgleichen (Fernsehturm, dann West-Berlin-Grenze). Bleibt danach ein Gleichstand, legt die Spielleitung die endgültigen Plätze fest. Bei der Zeitfrage sind Eingaben wie `3:45` oder `3,75` Minuten möglich; intern wird in Sekunden verglichen. Die fünf Preisfragen enthalten die Kleinanzeigen-Screenshots bereits: das Fragebild mit geschwärztem Preis, das Antwortbild mit Preis erst bei der Auflösung. Ein Klick öffnet sie groß. Beim Wiederverwenden eines gespeicherten Spielplans werden sie ergänzt, wenn Frage und Lösung unverändert sind und noch keine eigenen Bilder haben.
- **Die einsame Ratte:** analog spielen und keinen, einen oder zwei Gewinner eintragen. Ein Gewinner erhält 12 Punkte; zwei Gewinner je 6. Ein Ergebnis lässt sich vor dem Zwischenstand zurücknehmen.
- **Wer würde eher?:** vier Einzelspieler nach Höchstgebot; ausschließlich die drei übrigen Spieler bilden die Jury. Die Spielleitung stimmt nicht ab. Spieler und Jury verwenden denselben Raum. Die Auswahl ist laut letzter Fassung fest: Gert, David, Robert, Rouven, Leon, Jonas, Luis, Mari, Luca; sie lässt sich im Spieleditor ändern. Pro Frage zählen die passenden Jury-Stimmen (0 bis 3). Nach allen sieben Stimmen wird automatisch aufgedeckt; die Spielleitung kann das Aufdecken erzwingen. Acht Fragen, 12 Siegpunkte. Ersatzfragen werden analog nur mit den Punktgleichen gespielt, deren Treffer können eingetragen werden; anschließend wird der Sieger manuell bestätigt.
- **Buzzer-Spiele:** zuerst 7 Treffer beim Quiz bzw. 8 bei den Songs. Nach einer falschen Antwort ist der Gegner direkt zum einmaligen Klauen dran, beide Buzzer sind dabei gesperrt. Die Spielleitung zählt laut, bewertet, überspringt und startet mit **Weiter** die nächste Frage. Keine Antwort-Timer. Nach 15 Songs entscheidet bei Gleichstand der nächste Backup-Song; verbleibende Gleichstände werden manuell entschieden. Fragen, Antworten und Songtitel sieht während des Spiels ausschließlich die Spielleitung. Musik wird extern abgespielt.
- **Erkenne das Objekt:** erst fünf Gegenstände für A, dann dieselben fünf für B. Die Spielleitung bewertet jeden Gegenstand mit Richtig/Falsch; nach zehn Wertungen wird automatisch verglichen. Bei Gleichstand wird der Sieger des analogen Stechens gewählt. Kein Timer.
- **Wavelength:** fünf Runden, zehn Durchgänge, Team A und B im Wechsel. Der Hinweisgeber wechselt reihum im Team; nur sein Handy zeigt das Ziel. Er nennt laut einen Begriff, die Teamkollegen stellen am Handy den Zeiger und drücken **Zeiger festlegen**. Der geteilte Bildschirm zeigt die Skala, nach dem Festlegen auch Zielzonen und Punkte (4/3/2/0). **Weiter** startet den nächsten Durchgang. Spielt der Hinweisgeber ohne Handy oder besteht ein Team aus einer Person, deckt die Spielleitung das Ziel mit **Ziel hier zeigen** auf; das ratende Team schaut weg. Den Zeiger kann die Spielleitung jederzeit selbst stellen. Bei Gleichstand folgen Ersatzskalen paarweise, danach eine manuelle Entscheidung. Skalen lassen sich im Spieleditor ändern.
- **Nicht lachen:** mehrere Videos in einem Spiel, getrennte Lacherzähler und Rückgängig je Team. **Spiel auswerten** bestätigt das Ende der Clipfolge und ermittelt das Team mit weniger Lachern. Bei Gleichstand wird das analoge Stechen manuell entschieden.
- **Vor-Ort-Spiele:** die Startplätze werden nach Geboten vergeben, beim Eierlauf vier einzelne Spieler. Reguläre Teams werden abwechselnd auf A und B verteilt. Im Beer-Pong-Finale stellt die Spielleitung die Teams manuell zusammen; die Aufstellung zeigt dazu die Gesamtpunkte aller Spieler.

Spieler treten mit frei gewählten Namen über ihr Handy bei. Luca und Mariusz sind im Standardplan als Spielleitung reserviert und werden nicht als Spieler aufgenommen. Ein optionaler Zugang als zweite Spielleitung ist ein Zuschauerzugang und wird nicht in die sieben Spieler aufgenommen; bei Spiel 3 hat auch dieser Zugang keine Stimme.

Der **Punktestand** ist jederzeit abrufbar. Nach jedem Spiel erscheint zusätzlich zum Spielergebnis automatisch die Gesamtwertung mit Punkten, Chips und dem letzten Gewinn. Über **Punktestand → Korrigieren** kann die Spielleitung während der Show Punkte und Chips ändern. Namen können außerhalb einer laufenden Jury-Abstimmung korrigiert werden. **Spielplan bearbeiten** erlaubt vor dem nächsten Spiel und im Zwischenstand Änderungen an kommenden Spielen, Reihenfolge, Gewinnen, Fragen und Gebotsgrenzen. Bereits gespielte Spiele bleiben für die Abrechnung erhalten; Änderungen der Startchips gelten nach Showbeginn nicht rückwirkend.

## Im eigenen WLAN starten

Auf einem Laptop mit Node.js ab Version 22 im Projektordner ausführen.

```sh
npm ci
npm start
```

Öffne die vom Terminal ausgegebene WLAN-Adresse, zum Beispiel `http://192.168.1.30:3000/`. Bei mehreren Netzwerkkarten die Adresse des gemeinsamen WLANs wählen. Das Gastnetz muss Verbindungen zwischen den Geräten erlauben. Den Laptop während der Show eingeschaltet lassen. Der Port lässt sich über die Umgebungsvariable `PORT` ändern.

Der Server läuft über HTTP im vertrauten lokalen Netz. Er benötigt nach der Installation keine Internetverbindung. Die eingebettete PostgreSQL-Datenbank (PGlite) speichert die Räume in `.spielabend/`. Ein Neuladen oder ein Serverneustart erhält den Spielstand. Dieselbe Adresse und dasselbe Browserprofil verwenden, damit die Rolle über das Sitzungscookie wiederhergestellt wird. Die Spielleitung und jeder Mitspieler brauchen jeweils ein eigenes Browserprofil oder Gerät. Audio und Video werden nur im Browser der Spielleitung abgespielt. Für den lokalen Medienspeicher einen aktuellen Browser auf demselben Admin-Laptop verwenden.

## Online mit Supabase und GitHub Pages

1. Im Supabase-Projekt unter **Authentication → Sign In / Providers** die anonymen Anmeldungen aktivieren.
2. Bei einer neuen Installation oder nach der alten Schätzspiel-Version zuerst [die Show-Migration](supabase/migrations/20261216090000_show.sql) ausführen. Wenn die Gameshow bereits eingerichtet ist, entfällt dieser Schritt.
3. Im SQL Editor einmal [die Erweiterung für Teams, Buzzer und Fragenserien](supabase/migrations/20261220090000_rounds.sql) ausführen. Danach die aktualisierten Dateien veröffentlichen und alle Geräte neu laden. Am besten zwischen zwei Shows aktualisieren. Beim lokalen Start mit `npm start` erfolgt die Migration automatisch.
4. Einmal [die GeeLympiade-Migration](supabase/migrations/20261222090000_geelympiade.sql) ausführen. Sie ergänzt die Musik-Konfiguration und benennt die alten Standardtitel um. Eigene Titel bleiben erhalten. Lokal wird sie beim Start automatisch angewendet.
5. Danach [die Migration für lokale Admin-Medien](supabase/migrations/20261224211231_local_admin_media.sql) ausführen. Sie entfernt alte YouTube-Tracks und trennt Bilder und Spielplan von häufigen Statusantworten. Anschließend alle Geräte neu laden.
6. Danach [die Migration für Antwortbilder](supabase/migrations/20261224213708_answer_images.sql) ausführen. Sie gibt Antwortbilder erst bei der Auflösung frei.
7. Danach [die Migration für Musik pro Spiel](supabase/migrations/20261225140120_per_game_music_only.sql) ausführen. Globale Intro-/Standardmusik entfällt; eigene Dateien pro Spiel bleiben erhalten.
8. Danach [die Migration für Admin-Fallbacks](supabase/migrations/20261226090000_admin_fallbacks.sql) ausführen. Sie ermöglicht Gewinnerkorrekturen für alle Spieltypen und Wiederholungen bereits abgerechneter Spiele. Lokal wird sie beim Start automatisch angewendet.
9. [Die Erweiterung für den Auftraggeber-Spielplan](supabase/migrations/20261227090000_event.sql) ausführen. Lokal erfolgt dies beim Start automatisch.
10. Danach [die Migration für Wavelength und Videoserien](supabase/migrations/20261228090000_wavelength_videos.sql) ausführen. Lokal erfolgt dies beim Start automatisch.
11. In `online-config.js` die Projekt-URL und den öffentlichen Publishable Key prüfen. Nur öffentliche Werte verwenden. Für direkte Aktualisierungen öffentliche Realtime-Kanäle zulassen. Der Kanal meldet allein eine Änderung. Die jeweilige Ansicht lädt den sichtbaren Spielstand über eine Datenbankfunktion. Zusätzlich wird alle 3,5 Sekunden synchronisiert.
12. Über GitHub Pages den Projektstamm veröffentlichen. Die Seite läuft ohne Build. Ein normaler statischer Webserver nutzt ebenfalls Supabase. Nur `npm start` verwendet die lokale Datenbank.

Beide Betriebsarten führen die gleichen Spielregeln aus. Räume werden getrennt gespeichert. Den Raumcode nur mit der Runde teilen. Der frühere TV-Modus ist aus der Bedienung entfernt; die Spielleitung teilt ihren Admin-Bildschirm direkt.

## Spielplan vorbereiten

- In **Show anpassen** bearbeitet die Spielleitung Titel, Titelbild, Startguthaben und die Preise für Platz 1 bis 3. Pro Platz sind ein freier Text und ein Bild möglich. Leere Felder lassen den jeweiligen Preis weg.
- **Spiel hinzufügen** und das Stiftsymbol öffnen die Spieldaten. Die Pfeile ändern die Reihenfolge. **Mischen** würfelt den Plan einmal neu. Der zuletzt bearbeitete Plan kann beim Erstellen des nächsten Raums im selben Browser wiederverwendet werden.
- Für **Vor Ort**, **Quiz**, **Schätzen** und **Buzzer** stehen alle drei Aufstellungen zur Wahl. Die Gewinnstaffelung lässt sich pro Spiel einschalten.
- Bei digitalen Spielen fügt **Frage hinzufügen** eine weitere Frage an. Jede Frage hat ein optionales **Fragebild** und ein separates optionales **Antwortbild**. Beide unterstützen Datei-Auswahl (PNG/JPEG) oder Bildlinks. Das Antwortbild wird erst beim Auflösen der jeweiligen Frage angezeigt, auch in Fragenserien; während der Frage wird es nicht an Teilnehmergeräte übertragen. Die numerische bzw. richtige Text-/Quizlösung bleibt für die automatische Wertung erforderlich. Das separate Spielbild gehört zur Ankündigung. Beim Quiz werden vier Antwortmöglichkeiten und die richtige Lösung hinterlegt, beim Schätzen eine Zahl. Die Musterlösung für die Spielleitung beim Buzzern ist optional.
- **Datei wählen** verkleinert JPG, PNG, WebP oder AVIF im Browser und speichert das Bild mit dem Spielplan. Alternativ sind HTTPS-Links oder Pfade wie `assets/abend.webp` möglich. Der gesamte Plan einschließlich Bildern darf bis zu 4 MB umfassen, mit 1 bis 80 Spielen und bis zu 100 Fragen pro Spiel.
- Personen ohne Handy können in der Lobby hinzugefügt werden. Die Spielleitung übernimmt ihre Eingaben. Für Zeitmessung und Buzzer empfehlen sich eigene Geräte.

## GeeLympiade und Musik

Das dunkelgrüne Olympia-Theme mit goldener Serifenschrift zeigt fünf farbige Krokodilkränze in der Anordnung der Referenz. Dafür wird der bereits mitgelieferte transparente Kranz verwendet und im Browser eingefärbt. Die neuen Chat-Bilder sind nicht als Dateien im Repository vorhanden; als exaktes Motiv lässt sich das zusammengesetzte Bild unter **Show anpassen → Titelbild → Datei wählen** hochladen.

`assets/intro.mp3` spielt einmal in der Lobby, `assets/game-intro.mp3` einmal bei jeder Spielvorstellung. Ab der Setzphase bzw. dem Spielstart läuft `assets/concentration.mp3` (die bereitgestellte Konzentrationsmusik) als Schleife durch Aufstellung, Countdown, Fragen und Auflösungen. Antworten, Statusaktualisierungen und Fragenwechsel starten die Musik nicht neu. Beim Spielergebnis stoppt sie; Zwischenstand und Siegerehrung bleiben still. Während ein Video mit Ton spielt, sinkt die Musiklautstärke von 35 % auf 5 %; bei Pause, Videoende oder stummem Video kehrt sie zurück.

Am Admin-Gerät oben einmal **Ton einschalten** drücken. Stummschalten pausiert die Musik; erneutes Einschalten startet den aktuellen Track immer von vorn. Die Freigabe gilt für diesen Tab und wird nach Neuladen zurückgesetzt. Falls der Browser automatischen Ton blockiert, oben erneut **Ton einschalten** drücken. Die Musik hat keinen sichtbaren Statuskasten. Teilnehmende laden keine Musik. Die Auswahl und der Import eigener Audiodateien sind entfernt. Alte Musikzuweisungen werden ignoriert und beim Speichern oder Wiederverwenden eines Plans entfernt; Bilder, Videos und Wertung bleiben erhalten. Für die Musikumschaltung ist keine zusätzliche Supabase-Migration nötig; die Admin-Fallbacks benötigen die oben verlinkte Migration.

## Eigene Videos und lokale Dateien

In den Spieltypen **Nicht lachen** und **Vor Ort** lassen sich bis zu 50 Videos für ein einzelnes Spiel auswählen. Weitere Dateien können jederzeit ergänzt, einzelne entfernt und die Reihenfolge mit den Pfeilen geändert werden. Alle Videos gehören zu einer gemeinsamen Wertung und einem Einsatz. Pläne aus älteren Versionen mit einem Video pro Spiel bleiben spielbar.

Videos am besten als MP4 mit H.264-Bild und AAC-Ton exportieren; WebM wird ebenfalls angenommen. MOV/HEVC wird wegen wechselnder Browserunterstützung nicht importiert. Empfehlung: 720p und unter 50 MB, maximal 200 MB pro Video. Maximal 1 GB lokale Medien insgesamt, abhängig vom tatsächlich verfügbaren Browserspeicher auch weniger. Der Import zeigt Größe und Fehler direkt an. Es erfolgt keine automatische Videokompression.

Nach **Spiel starten** erscheint das Video oberhalb des Spielbereichs. Die Spielleitung startet und pausiert es mit den Videosteuerungen; dort ist auch Spulen möglich. **Vollbild** vergrößert den ganzen Videobereich, **Vorheriges Video** und **Nächstes Video** bleiben dabei erreichbar. Es gibt keinen automatischen Clipwechsel. Bei „Nicht lachen“ laufen die Lacherzähler über alle Videos weiter. Am Ende unten auswerten. Über **Zum Zwischenstand → Nächstes Spiel** entscheidet die Spielleitung, wann die nächste Runde beginnt. Der Lautsprecher oben schaltet auch den Videoton stumm, ohne das Video anzuhalten.

**Eigene Videodateien werden ausschließlich in IndexedDB dieses Browsers gespeichert. Sie werden weder zu Supabase noch zu GitHub hochgeladen.** Im gemeinsamen Spielplan stehen nur Kennung, Dateiname, Medientyp und Größe. Vorbereitung und Show müssen im selben Browserprofil, auf demselben Gerät und unter derselben Seitenadresse stattfinden. Andere Admin-Geräte haben die Dateien nicht automatisch. Originaldateien aufbewahren und vor der Show alle Clips testen. Browser können Speicher löschen; Privatmodus und das Löschen von Website-Daten vermeiden. Fehlt eine Datei, bietet die Wiedergabe eine erneute lokale Auswahl derselben Originaldatei an. Unter **Show anpassen → Lokale Medien verwalten** können nicht mehr benötigte Dateien gelöscht werden; betroffene Pläne benötigen sie danach erneut.

Alle Bilder (Titel, Spiel, Frage, Antwort, Preise) öffnen sich per Klick oder über das Vollbild-Symbol groß. Beim Wechsel der Frage oder Phase schließt sich das Bild automatisch.

## Supabase-Verbrauch

Die festen Musik-Tracks werden als statische Dateien über GitHub Pages ausgeliefert. Für eigene Videos entsteht **kein Supabase-Dateispeicher und kein Supabase-Medientransfer**. Spielstände enthalten ausschließlich kleine Metadaten. Bilder und der Host-Spielplan werden über `show_media` getrennt geladen: der Plan einmal pro Konfigurationsstand, ein Fragebild einmal pro aktiver Frage und Browser; das Antwortbild erst separat bei der Auflösung. Antworten anderer Spieler lösen keinen erneuten Bildtransfer aus. Revisionsabfragen bei unverändertem Zustand liefern nur die Revisionsnummer. PNG/JPEG werden weiterhin im Browser verkleinert und als Bestandteil des Spielplans gespeichert; dessen Grenze beträgt 4 MB.

Das reduziert den Verbrauch für 10–20 Personen erheblich, garantiert aber kein unbegrenztes Free-Kontingent. Sonstiger Monatsverbrauch, erneute Browserstarts und weitere Shows zählen weiterhin. Vor dem Abend den Supabase-Verbrauch prüfen und einen Probelauf mit der erwarteten Teilnehmerzahl machen. Bei Nutzung des lokalen Servers findet auch der Spielablauf ohne Supabase statt.

## Eigene Spiele: optionale Einsatzberechnung

Diese Regeln beschreiben eigene Spiele mit ausgeschalteter Option **Feste Siegpunkte**. Im Standardplan bleiben die Gewinne unabhängig vom Gebot. Mit **Show starten** schließt sich der Spielerbeitritt. Alle beginnen standardmäßig mit 100 Chips und 0 Punkten. Die Spielleitung kann ein angekündigtes Spiel überspringen oder ein Spiel auch nach der Abrechnung mit allen Fragen neu starten. **Spiel neu starten** ist als Admin-Fallback nach dem Ergebnis und im Zwischenstand verfügbar und verlangt eine ausdrückliche Bestätigung. Dabei werden nur die Punkte und tatsächlich verbrauchten Chips dieses Spiels zurückgebucht; frühere Spiele bleiben erhalten. Anschließend beginnt dasselbe Spiel wieder bei der Vorstellung, mit neuer Setzphase bzw. neuem Spielstart.

| Modus | Wer spielt mit? | Gewinn für Platz 1 |
| --- | --- | --- |
| Alle gegen alle | Alle starten direkt, ohne Setzphase. | Fester Punktwert aus der Konfiguration, voreingestellt auf 20. |
| Zwei Teams | Die höchsten Gebote werden abwechselnd auf A und B verteilt. | Grundpunkte + eigener Einsatz × Multiplikator |
| Einer gegen alle | Das höchste Gebot spielt gegen die übrigen Bieter. | Grundpunkte + eigener Einsatz × Multiplikator |

In den beiden Modi mit Einsatz öffnen sich die Gebote einmal zu Beginn des Spiels. Die Empfehlung liegt bei 5 bis 20 Chips. Jeder ganze Betrag ab 0 bis zum Guthaben ist zulässig. Wer keine Chips mehr hat, kann einen Freichip setzen. Er zählt für Auswahl und Gewinn und erzeugt keine Schulden. Die Gebote bleiben bis zur Aufdeckung verdeckt. Bei Gleichstand entscheidet das Los. Wer kein Gebot abgibt, setzt aus. Die Spielleitung kann die Aufstellung vor dem Start anpassen.

Nur wer tatsächlich antritt, verbraucht beim abschließenden Auswerten einmal den eigenen Einsatz. Die Aufstellung bleibt über die ganze Fragenserie bestehen. Grundpunkte und Faktor sind je Spiel einstellbar. Bei einem Grundpunkt und Faktor 2 bringen 5 eingesetzte Chips auf Platz 1 insgesamt 11 Punkte. Vor der Abrechnung kann die Spielleitung den Faktor nochmals ändern.

## Fragen und Wertung

Quiz- und Schätzfragen beginnen mit fünf Sekunden Countdown. Jury-Abstimmungen und die beiden Standard-Buzzer-Spiele starten ohne Countdown. Nach dem Auflösen startet die Spielleitung mit **Nächste Frage** den nächsten Countdown. Erst die letzte Frage löst die gemeinsame Abrechnung aus. Die Zeitmessung erfolgt auf dem Server. Die Verbindung kann bei knappen Ergebnissen mitentscheiden.

- **Quiz** erlaubt eine Antwort pro Person und Frage. Pro Team zählt die schnellste richtige Antwort. Es gewinnt, wer die meisten Fragen richtig hat. Bei gleicher Trefferzahl entscheidet die kürzere Gesamtzeit der richtigen Antworten.
- **Schätzen** wertet je Frage den kleinsten absoluten Abstand pro Team oder Person. Wer mehr Fragen beantwortet hat, liegt vorn. Danach entscheidet die niedrigere Summe der Platzierungen. So zählen Fragen in unterschiedlichen Einheiten gleich viel.
- **Buzzer** zeigt Frage und Buzzer gleichzeitig. Wer zuerst buzzert, antwortet mündlich. Bei **Richtig** ist die Frage entschieden. Bei **Falsch** bleibt die Person bzw. ihr Team für diese Frage gesperrt. Alle anderen dürfen erneut buzzern. Nach dem letzten Fehlversuch endet die Frage automatisch. **Ohne Treffer auflösen** beendet eine offene Frage. Für die Gesamtwertung zählen Treffer und anschließend die kürzere Summe der erfolgreichen Buzzer-Zeiten.
- **Vor Ort** wählt die Spielleitung das Siegerteam oder einzelne Gewinner. Mit Staffelung lassen sich bei „Alle gegen alle“ Platz 1 bis 3 zuweisen. Das zweite Team erhält bei eingeschalteter Staffelung automatisch Platz 2. Direkt nach der Abrechnung kann die Spielleitung das Ergebnis ändern.
- **Gewinn abstufen** vergibt 100 %, 50 % und 25 % des jeweiligen Gewinns für Platz 1 bis 3, auf ganze Punkte gerundet. Bei zwei Teams gibt es zwei Plätze. Ohne Staffelung erhält nur Platz 1 Punkte. Beim Quiz und Buzzer braucht es mindestens einen Treffer, beim Schätzen mindestens einen Tipp. Gleichstände teilen sich den Rang, nachfolgende Plätze werden entsprechend übersprungen.
- **Gewinner ändern** öffnet nach dem Spielergebnis oder im Zwischenstand für jeden Spieltyp einen separaten Admin-Dialog. Das bisherige Ergebnis ist vorausgewählt, inklusive Teamgewinnern, Gleichständen und gestaffelten Plätzen. Erst **Speichern** ersetzt die Wertung dieses Spiels und berechnet Punkte und Chips neu. Schließen verwirft die Änderung. Automatische Auswertung und normaler Ablauf bleiben bestehen. Die Korrektur betrifft das Gesamtergebnis des Spiels; einzelne Antworten und Fragenstatistiken bleiben erhalten.
- **Zwischenstand** zeigt Gesamtpunkte, Rangänderung und Chips. Die Spielleitung kann Punkte und Chips über den Stift korrigieren.
- **Siegerehrung** wertet die Gesamtpunkte aus und zeigt die eingetragenen Preise. Bei einem einzigen Sachpreis für einen geteilten Rang kann die Spielleitung vor dem Finale ein Stechen durchführen und die Punkte im Zwischenstand anpassen.

## Tests

`npm test` startet die Datenbanktests für die Standardshow und die bisherigen frei konfigurierbaren Spiele mit einer temporären Datenbank. Die Tests prüfen unter anderem Rollen, verdeckte Gebote, Freichips, feste und gestaffelte Gewinne, Teamantworten, Buzzer-Sperren, Fragenfolgen, Zeitmessung, Gleichstände, lokale Medienreferenzen, Dateigrenzen, Medienzugriff und kleine Statusantworten ohne wiederholte Bilder.
