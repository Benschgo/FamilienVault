# Familienkalender

Gemeinsamer Kalender für die Familie: alle sehen dieselben Termine auf dem eigenen Handy,
live synchronisiert, mit Erinnerungen per Push-Nachricht.

- App: https://benschgo.github.io/FamilienVault/
- Daten: Firebase Firestore, Anmeldung anonym, Zugang über den geheimen Familien-Code im Einladungs-Link
- Erinnerungen: GitHub Action `Erinnerungen`, alle 5 Minuten von cron-job.org per `workflow_dispatch` gestartet; braucht das Secret `FIREBASE_SERVICE_ACCOUNT`
- Datenbank-Regeln: `firestore.rules` (in der Firebase-Konsole einfügen)
- Konfiguration: `config.js` (Firebase-Web-Werte, nicht geheim)

## Entwickeln

```bash
npm install
npm test          # Termin-Logik und Erinnerungs-Dienst
npm run build     # baut app.js und sw.js aus src/
```

`app.js` und `sw.js` sind gebaut und liegen mit im Repo, damit GitHub Pages sie direkt ausliefert.

## Aufbau

| Ordner | Inhalt |
| --- | --- |
| `src/shared/` | Termin-Logik (Wiederholungen, Erinnerungszeitpunkte, Feiertage Sachsen), von App und Dienst genutzt |
| `src/app/` | Oberfläche und Speicher (Firebase oder Demo-Modus) |
| `src/sw/` | Service Worker: offline, Push-Nachrichten |
| `scheduler/` | Erinnerungs-Dienst für GitHub Actions |
| `docs/superpowers/` | Design und Umsetzungsplan |
