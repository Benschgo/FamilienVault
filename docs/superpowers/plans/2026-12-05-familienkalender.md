# Familienkalender Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** PWA-Familienkalender mit Live-Sync über Firestore und Push-Erinnerungen über einen GitHub-Actions-Dienst.

**Architecture:** Statische PWA (GitHub Pages) aus mit esbuild gebündelten ES-Modulen. Gemeinsame Termin-Logik (`src/shared/`) wird von App und Erinnerungs-Dienst (`scheduler/run.mjs`, firebase-admin) genutzt. Speicher-Schicht mit gleicher Schnittstelle für Firebase und Demo (localStorage).

**Tech Stack:** Vanilla JS (ESM), esbuild, firebase (Web SDK v12), firebase-admin, qrcode-generator, node:test, Playwright (Smoke-Test).

**Spec:** `docs/superpowers/specs/2026-12-05-familienkalender-design.md`

**Execution:** Native (Benny hat ausdrücklich gesagt: bauen, hochladen, einstellen).

## Global Constraints
- Zeitzone aller Termine: `Europe/Berlin`; Termine speichern Datum als `YYYY-MM-DD`, Zeit als `HH:MM`
- Familien-Code: 16 Zeichen aus `0123456789ABCDEFGHJKMNPQRSTVWXYZ`, Anzeige `XXXX-XXXX-XXXX-XXXX`
- Firestore-Pfade: `groups/{code}`, Unterkollektionen `events`, `persons`, `devices` (Regeln im Anleitungs-Dokument)
- Secret-Name: `FIREBASE_SERVICE_ACCOUNT`; Konfigurationsdatei `config.js` setzt `self.FK_CONFIG = { firebase, vapidKey }`
- Oberfläche komplett Deutsch, Mindest-Tippfläche 48 px, Schriftgröße einstellbar
- Erinnerungs-Offsets (Minuten vor Termin-Anker; Anker ganztägig = 00:00): zeitgebunden `0,10,30,60,120,1440,10080`; ganztägig `-480,360,2400,9600`

## Review Focus
- Sommer-/Winterzeitwechsel: Erinnerung für 02:30 am Umstellungstag und Termine über die Umstellung → richtige UTC-Zeit (Test in Task 1)
- Monatliche Serie am 31. / jährliche am 29.02. → Monate ohne den Tag übersprungen; 29.02. → 28.02. in Nicht-Schaltjahren (Task 1)
- Erinnerungs-Dienst lief länger nicht (Ausfall) → keine Flut alter Nachrichten (älter als 3 h werden verworfen) (Task 2)
- Gleichzeitige Änderung durch App während der Dienst läuft → kein Überschreiben (Update mit `lastUpdateTime`-Vorbedingung) (Task 2)
- iPhone-Startbildschirm-App ohne gespeicherten Code → Beitritts-Bildschirm mit Link/Code-Eingabe statt leerer App (Task 3)

---

### Task 1: Gemeinsame Termin-Logik
**Files:** Create `src/shared/dates.js`, `src/shared/recurrence.js`, `src/shared/holidays.js`, `src/shared/constants.js`, `src/shared/format.js`; Test `tests/*.test.mjs`
**Produces:**
- `dates.js`: `addDays(key,n)`, `diffDays(a,b)`, `weekdayMon0(key)`, `daysInMonth(y,m)`, `todayKey(tz, ms?)`, `zonedToUtcMs(key, hm, tz)`, `utcToZoned(ms, tz) -> {key, hm}`
- `recurrence.js`: `occurrenceStarts(ev, fromKey, toKey) -> string[]`, `expandEvents(events, fromKey, toKey) -> {ev, start, end}[]`, `firesBetween(ev, afterMs, untilMs, tz) -> {at, occ, offset}[]`, `nextFireAfter(ev, afterMs, tz) -> number|null`, `reminderFields(ev, nowMs, tz, {notice}) -> {nextReminderAt, reminderCursor}`, `untilKey(ev) -> string`
- `holidays.js`: `saxonyHolidays(year) -> Map<key,name>`
- `format.js`: `formatWhen(ev, occKey, nowMs, tz) -> string`, `eventTitle(ev, occKey) -> string`
- [ ] Tests: DST (2026-03-29 03:00 → 01:00Z; 2026-10-25 02:30 → 01:30Z), monthly 31st skips Feb/Apr, yearly 29.02 → 28.02 (2027), exdates, until, biweekly, multi-day span overlap, fires for all-day `-480` → 08:00 local, `nextFireAfter` skips past, Buß- und Bettag 2026 = 2026-11-18, Ostermontag 2026 = 2026-04-06
- [ ] Implement, run `npm test`, commit

### Task 2: Erinnerungs-Dienst
**Files:** Create `scheduler/plan.mjs` (pure), `scheduler/run.mjs`, `scheduler/package.json`, `.github/workflows/erinnerungen.yml`; Test `tests/scheduler.test.mjs`
**Consumes:** Task 1. **Produces:** `planEvent(ev, nowMs, tz) -> {sends: {kind:'reminder'|'new', at, occ, offset}[], update}`, `targetDevices(devices, ev, kind) -> device[]`, `processGroup({groupRef-like, messaging-like, now, appUrl})`
- [ ] Tests: fire inside window sent once; >3 h old dropped; notice excludes creator person and device; update sets new `nextReminderAt` > now and clears `pendingNotice`; invalid tokens deleted (fake messaging)
- [ ] Workflow: cron `*/5 * * * *`, `workflow_dispatch`, concurrency, missing secret → exit 0 with log; keepalive commit after 40 days without commit; status written to `groups/{g}.scheduler = {lastRun, ok, error}`
- [ ] Commit

### Task 3: App
**Files:** `index.html`, `style.css`, `config.js`, `manifest.webmanifest`, `icons/*`, `src/app/*.js`, `src/sw/sw.js`, `build.mjs`, `package.json`; Test `tests/smoke.py` (Playwright, Demo-Modus)
**Consumes:** Task 1. Store-Schnittstelle (Firebase + Demo identisch): `init()`, `createGroup({name, allColor, persons})->code`, `groupExists(code)`, `subscribe(code, {onGroup,onPersons,onEvents}) -> unsubscribe`, `ensureEventsFrom(key)`, `saveEvent(code, ev)`, `deleteEvent(code,id)`, `addExdate(code,id,key)`, `savePerson(code,p)`, `deletePerson(code,id)`, `updateGroup(code,patch)`, `registerDevice(code, deviceId, data)`, `enablePush(code, deviceId, personId) -> {ok, reason}`
- [ ] Onboarding (Neu/Beitreten per Link oder Code/Wer bist du), Monatsansicht + Tagesliste, Demnächst, Detail, Editor (inkl. Serien-Dialog), Einstellungen (Ich bin, Erinnerungen, Teilen mit Link/QR, Personen, Farbe Alle, Darstellung, Schriftgröße, Feiertage, Installieren, Dienst-Status, Gruppe verlassen)
- [ ] SW: Netz zuerst mit Cache-Fallback, FCM-Hintergrundnachrichten, Klick öffnet App
- [ ] Smoke-Test: Gruppe anlegen, Termin anlegen (wöchentlich, für Person), erscheint im Monat und in Demnächst, Bearbeiten „nur diesen“, Löschen; Screenshots hell/dunkel; keine Konsolenfehler
- [ ] Commit

### Task 4: Veröffentlichen
- [ ] Repo `Benschgo/FamilienVault` (öffentlich) anlegen, pushen, Pages aus `main` / Root einschalten
- [ ] Anleitungs-Dokument fertigstellen und gegen Code abgleichen
