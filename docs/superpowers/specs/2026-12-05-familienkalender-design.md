# Familienkalender – Design

Stand: 2026-12-05 · Auftraggeber: Benny · freigegeben im Chat (mit Erinnerungen ergänzt)

## Absicht
Ein gemeinsamer Kalender für Bennys Eltern. Beide sehen alle Termine der Gruppe auf ihrem
eigenen Handy, Änderungen erscheinen sofort beim anderen. Bedienung und Installation müssen
für Nicht-Techniker einfach sein. Eigene App, nicht Teil von LifeVault.

## Ziele
- Termine aller Gruppenmitglieder sehen, live synchronisiert zwischen mehreren Handys
- Pro Termin: für wen (eine Person, mehrere, alle), Farbe (automatisch von Person oder frei)
- Wiederholungen (täglich, wöchentlich, alle 2 Wochen, monatlich, jährlich, optional Enddatum),
  Geburtstage mit Altersanzeige, mehrtägige Termine, Ort, Notiz, „eingetragen von“
- Erinnerungen als Push-Nachricht, auch wenn die App zu ist; Hinweis „Neuer Termin von …“
- Monatsansicht + Tagesliste, Liste „Demnächst“, Filter nach Person, Feiertage Sachsen
- Installation per Link → „Zum Startbildschirm“, kein Konto, kein Passwort, kein App Store
- Große Schrift (einstellbar), große Knöpfe, Deutsch, hell/dunkel automatisch, Rot als Akzent
- Offline nutzbar; Änderungen werden nachsynchronisiert

## Nicht-Ziele
- Kein Abgleich mit Google-/Samsung-Kalender, keine Konten/Passwörter, kein Chat
- Keine Wochen-/Tagesraster-Ansicht in Version 1

## Anti-Ziele
- Nichts, was Bennys Eltern einrichten oder verstehen müssen (Tokens, Konten, Code-Eingabe
  außer im iPhone-Sonderfall)
- Keine Kosten (Firebase Spark-Tarif, GitHub-Free)

## Rahmen
- Hosting: GitHub Pages, öffentliches Repo `Benschgo/FamilienVault`
- Daten: Firebase Firestore (Standard, europe-west3), anonyme Anmeldung, Push über FCM
- Erinnerungs-Dienst: GitHub Actions alle 5 Minuten (öffentliches Repo → unbegrenzte Minuten);
  Nachrichten können dadurch bis ca. 15 Minuten später kommen
- Free-Tarif-Grenzen: Abfragen des Dienstes nur auf fällige Termine (`nextReminderAt <= jetzt`)
- Zugriffsschutz: geheimer 16-stelliger Familien-Code (Crockford-Base32, 80 Bit) im Link;
  Firestore-Regeln erlauben nur `get` auf Gruppen (kein Auflisten) und Unterdaten nur mit Code

## Wege (erwogen)
1. **Web-App + Firebase** – gewählt: einfachste Installation, echte Live-Sync, Push über FCM.
2. Web-App + GitHub-Repo als Speicher – verworfen: Token auf Elternhandys, keine Live-Sync,
   Konflikte bei gleichzeitigem Bearbeiten.
3. Server auf Raspberry Pi – verworfen: muss dauerhaft laufen und von außen erreichbar sein.
4. Geteilter Google-Kalender – Benny wollte bewusst eine eigene, einfachere App.

## Von Benny entschieden
- Eigene App außerhalb LifeVault, nur für die Eltern-Gruppe
- Alle Termine der Gruppe sichtbar, Farben pro Termin anpassbar, Zuordnung „für beide / eine Person“
- Erinnerungen gleich in Version 1
- Claude lädt hoch und stellt ein; für Bennys eigene Schritte gibt es eine Schritt-für-Schritt-Anleitung

## Claudes Entscheidungen (korrigierbar)
- Name „Familienkalender“, Repo `FamilienVault`
- Personen frei anlegbar (Name + Farbe); „Alle“ hat eigene Farbe
- Erinnerungs-Auswahl: zeitgebunden 0/10/30/60/120 Min, 1 Tag, 1 Woche vorher;
  ganztägig: am Tag 8 Uhr, Vortag 18 Uhr, 2 Tage vorher 8 Uhr, 1 Woche vorher 8 Uhr
- „Neuer Termin“-Hinweis an die betroffenen Personen außer dem Ersteller
- Bei Serien: „nur diesen“ (Ausnahme + Einzeltermin) oder „alle“ bearbeiten/löschen
- Demo-Modus ohne Firebase-Konfiguration (nur auf dem Gerät)
- Statusanzeige des Erinnerungs-Dienstes in den Einstellungen (zuletzt aktiv)

## Dem Umsetzer überlassen
Aufteilung in Dateien, Gestaltung im Detail, Texte der Oberfläche.
