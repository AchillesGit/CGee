# Scoreboard für den Spielabend

Ein Punktestand für Minigame-Abende. Die App läuft direkt im Browser und speichert Spieler und Punkte lokal auf dem verwendeten Gerät.

- Beim ersten Aufruf ist eine Beispielrunde zu sehen. Mit **Neue Runde** startest du mit einer leeren Spielerliste.
- **Spieler hinzufügen** legt einen Spieler mit 0 Punkten an. **−** und **+** ändern den Spielstand um einen Punkt. Ein Klick auf den Punktestand öffnet die Eingabe für mehrere Punkte.
- Das Säulendiagramm ist nach Punkten sortiert. In der Spielerliste bleiben die Spieler in der Reihenfolge, in der sie hinzugefügt wurden. Bei Gleichstand teilen sie sich den Rang.
- **Vollbild** zeigt das Diagramm für die Projektion. Mit **Esc** kommst du zurück zu den Bedienelementen.

## Lokal öffnen

Öffne `index.html` im Browser oder starte im Repository-Ordner einen lokalen Server mit `python3 -m http.server 8000`. Verwende beim Testen dieselbe Adresse, damit der Browser denselben lokalen Speicher nutzt.

## GitHub Pages

Sobald die Dateien auf `main` liegen, wähle im GitHub-Repository unter **Settings → Pages** die Quelle **Deploy from a branch**, den Branch **main** und den Ordner **/ (root)**. Ein Build oder eine Paketinstallation ist dafür nicht erforderlich. GitHub zeigt die veröffentlichte Adresse in den Pages-Einstellungen an.

## Online-Schätzspiel mit Supabase

Der Einstieg ist **Online spielen** auf dem Scoreboard. Das Dashboard für die Spielleitung und die mobile Teilnehmeransicht laufen auf derselben statischen Seite. Für den Online-Modus müssen die Dateien über HTTP oder HTTPS bereitgestellt werden.

1. Lege in Supabase ein Projekt an. Aktiviere unter **Authentication → Sign In / Providers** die Option **Anonymous Sign-Ins**.
2. Führe im **SQL Editor** einmal den Inhalt von `supabase/migrations/20261208090000_spielabend.sql` aus. Die Migration legt die Spieltabellen und die Funktionen für die Browser-App an.
3. Trage die **Project URL** und den **Publishable Key** aus dem Supabase-Dashboard in `online-config.js` ein. Die App lädt diese Datei öffentlich. Dort gehören nur die beiden öffentlichen Werte hinein.
4. Öffne `online.html`, erstelle einen Raum und teile den Einladungslink. Zum Testen auf demselben Rechner nutze für die Spielleitung und die Mitspielenden separate Browserprofile oder Geräte. Damit hat jede Rolle eine eigene Supabase-Sitzung.

Alle starten mit 100 Chips. Ein abgegebener Einsatz wird direkt vom Guthaben abgezogen. Sobald alle ihre Schätzung und ihren Einsatz abgegeben haben, werden die Einsätze aufgedeckt. Bei einem Ausfall kann die Spielleitung die fehlenden Personen für diese Runde aussetzen lassen. Nach der Auswertung bekommen die nächstliegenden Schätzungen ×5, bei Gleichstand jeweils ×5. Für alle anderen gilt ×0. Der Beitritt zur Runde ist bis zum Start der ersten Frage möglich.
