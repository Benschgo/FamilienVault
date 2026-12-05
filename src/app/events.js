// Hilfen rund um Termine in der App: Farbe, „für wen“, Filter, Speichern vorbereiten.
import { untilKey, reminderFields } from '../shared/recurrence.js';
import { TZ, DEFAULT_ALL_COLOR, REMINDERS_TIMED, REMINDERS_ALLDAY, REPEAT_OPTIONS } from '../shared/constants.js';
import { formatDateShort } from '../shared/format.js';

export function colorOf(ev, personsById, allColor) {
  if (ev.color) return ev.color;
  if (Array.isArray(ev.persons) && ev.persons.length === 1) {
    return personsById.get(ev.persons[0])?.color || allColor || DEFAULT_ALL_COLOR;
  }
  return allColor || DEFAULT_ALL_COLOR;
}

export function joinNames(names) {
  if (names.length <= 1) return names.join('');
  return `${names.slice(0, -1).join(', ')} und ${names[names.length - 1]}`;
}

export function whoLabel(ev, personsById) {
  if (!Array.isArray(ev.persons) || !ev.persons.length) return 'Alle';
  const names = ev.persons.map((id) => personsById.get(id)?.name).filter(Boolean);
  return names.length ? joinNames(names) : 'Alle';
}

/** Filter nach Person: Termine für „Alle“ sind immer dabei. */
export function matchesFilter(ev, personId) {
  if (!personId) return true;
  return !Array.isArray(ev.persons) || !ev.persons.length || ev.persons.includes(personId);
}

export function repeatLabel(ev) {
  const freq = ev.repeat?.freq || 'none';
  if (freq === 'none') return null;
  const base = REPEAT_OPTIONS.find((o) => o.value === freq)?.label || '';
  return ev.repeat.until ? `${base}, bis ${formatDateShort(ev.repeat.until)}` : base;
}

export function reminderLabel(ev) {
  const list = ev.allDay ? REMINDERS_ALLDAY : REMINDERS_TIMED;
  const labels = (ev.reminders || []).map((r) => list.find((o) => o.value === r)?.label).filter(Boolean);
  return labels.length ? labels.join(', ') : null;
}

/** Abgeleitete Felder setzen, bevor ein Termin gespeichert wird. */
export function finalizeEvent(ev, { now, isNew, me, deviceId, notice }) {
  const out = { ...ev };
  out.untilKey = untilKey(out);
  Object.assign(out, reminderFields(out, now, TZ, { notice }));
  out.pendingNotice = notice ? { personId: me || null, deviceId } : null;
  out.updatedAt = now;
  out.updatedBy = me || null;
  if (isNew) {
    out.createdAt = now;
    out.createdBy = me || null;
  }
  return out;
}

/** Felder, die nach einer Ausnahme („nur diesen löschen“) neu berechnet werden müssen. */
export function patchAfterExdate(ev, key, now) {
  const next = { ...ev, exdates: [...new Set([...(ev.exdates || []), key])] };
  return reminderFields(next, now, TZ);
}
