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
