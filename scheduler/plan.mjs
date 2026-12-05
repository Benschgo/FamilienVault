// Logik des Erinnerungs-Dienstes – ohne direkte Abhängigkeit von Firebase, damit sie testbar ist.
import { firesBetween, nextFireAfter, occurrenceStarts } from '../src/shared/recurrence.js';
import { eventTitle, formatWhen, formatDateShort, formatTimeRange } from '../src/shared/format.js';
import { addDays, todayKey } from '../src/shared/dates.js';

/** Erinnerungen, die mehr als 3 Stunden zu spät wären (z. B. nach einem Ausfall), werden verworfen. */
export const MAX_LATE_MS = 3 * 60 * 60 * 1000;

/** Was für einen fälligen Termin verschickt werden soll und wie er danach aktualisiert wird. */
export function planEvent(ev, nowMs, tz) {
  let from;
  if (Number.isFinite(ev.reminderCursor)) from = ev.reminderCursor;
  else if (Number.isFinite(ev.nextReminderAt)) from = ev.nextReminderAt - 1;
  else from = nowMs - 10 * 60000;

  const sends = [];
  if (ev.pendingNotice) {
    const today = todayKey(tz, nowMs);
    const occ = occurrenceStarts(ev, today, addDays(today, 400))[0] || ev.date;
    sends.push({ kind: 'new', at: nowMs, occ, by: ev.pendingNotice });
  }
  for (const f of firesBetween(ev, from, nowMs, tz)) {
    if (nowMs - f.at <= MAX_LATE_MS) sends.push({ kind: 'reminder', ...f });
  }
  return {
    sends,
    update: {
      reminderCursor: nowMs,
      nextReminderAt: nextFireAfter(ev, nowMs, tz),
      pendingNotice: null,
    },
  };
}

/** Geräte, die eine Nachricht bekommen sollen. */
export function targetDevices(devices, ev, send) {
  const targets = Array.isArray(ev.persons) && ev.persons.length ? new Set(ev.persons) : null;
  return devices.filter((d) => {
    if (!d.token) return false;
    if (targets && !targets.has(d.personId)) return false;
    if (send.kind === 'new' && send.by) {
      if (send.by.deviceId && d.id === send.by.deviceId) return false;
      if (send.by.personId && d.personId === send.by.personId) return false;
    }
    return true;
  });
}

function personNames(ev, persons) {
  if (!Array.isArray(ev.persons) || !ev.persons.length) return '';
  const names = ev.persons.map((id) => persons.get(id)?.name).filter(Boolean);
  return names.length ? ` · für ${names.join(' und ')}` : '';
}

export function buildMessage(send, ev, persons, tz, nowMs) {
  if (send.kind === 'reminder') {
    return {
      title: eventTitle(ev, send.occ),
      body: formatWhen(ev, send.occ, nowMs, tz) + personNames(ev, persons),
      tag: `r-${ev.id}-${send.occ}-${send.offset}`,
    };
  }
  const by = send.by?.personId ? persons.get(send.by.personId)?.name : null;
  const time = ev.allDay ? '' : `, ${formatTimeRange(ev)} Uhr`;
  return {
    title: by ? `Neuer Termin von ${by}` : 'Neuer Termin',
    body: `${formatDateShort(send.occ)}${time} – ${eventTitle(ev, send.occ)}${personNames(ev, persons)}`,
    tag: `n-${ev.id}`,
  };
}

const DEAD_TOKEN_CODES = new Set([
  'messaging/registration-token-not-registered',
  'messaging/invalid-registration-token',
  'messaging/invalid-argument',
]);

/**
 * Bearbeitet eine Familie: fällige Termine laden, Nachrichten schicken, Termine aktualisieren.
 * groupRef/messaging entsprechen den Objekten aus firebase-admin (in Tests: Attrappen).
 */
export async function processGroup({ groupRef, groupData, messaging, nowMs, appUrl, log = console.log }) {
  const tz = groupData?.tz || 'Europe/Berlin';
  const due = await groupRef.collection('events').where('nextReminderAt', '<=', nowMs).get();
  const result = { due: due.docs.length, sent: 0, failed: 0, removedDevices: 0 };
  if (due.empty) return result;

  const [devSnap, personSnap] = await Promise.all([
    groupRef.collection('devices').get(),
    groupRef.collection('persons').get(),
  ]);
  let devices = devSnap.docs.map((d) => ({ id: d.id, ref: d.ref, ...d.data() }));
  const persons = new Map(personSnap.docs.map((d) => [d.id, d.data()]));

  for (const doc of due.docs) {
    const ev = { id: doc.id, ...doc.data() };
    const { sends, update } = planEvent(ev, nowMs, tz);
    for (const send of sends) {
      const targets = targetDevices(devices, ev, send);
      if (!targets.length) continue;
      const msg = buildMessage(send, ev, persons, tz, nowMs);
      const res = await messaging.sendEachForMulticast({
        tokens: targets.map((d) => d.token),
        data: { title: msg.title, body: msg.body, tag: msg.tag, url: appUrl },
        webpush: { headers: { Urgency: 'high', TTL: '86400' } },
      });
      res.responses.forEach((r, i) => {
        if (r.success) { result.sent += 1; return; }
        result.failed += 1;
        const code = r.error?.code;
        if (DEAD_TOKEN_CODES.has(code)) {
          const dead = targets[i];
          devices = devices.filter((d) => d.id !== dead.id);
          result.removedDevices += 1;
          dead.ref.delete().catch(() => {});
        } else {
          log(`Senden fehlgeschlagen (${code || 'unbekannt'})`);
        }
      });
    }
    try {
      await doc.ref.update(update, { lastUpdateTime: doc.updateTime });
    } catch (e) {
      // Termin wurde gerade in der App geändert – die App hat die Erinnerungsfelder schon neu berechnet.
      log(`Termin ${doc.id} übersprungen: ${e.code || e.message}`);
    }
  }
  return result;
}
