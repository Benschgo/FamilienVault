// Deutsche Texte für Datum, Uhrzeit und Benachrichtigungen.
import { diffDays, parseKey, weekdayMon0, todayKey } from './dates.js';

export const WEEKDAYS_SHORT = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'];
export const WEEKDAYS_LONG = ['Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag', 'Sonntag'];
export const MONTHS = ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'];

export function formatDateShort(key) {
  const { m, d } = parseKey(key);
  return `${WEEKDAYS_SHORT[weekdayMon0(key)]}, ${d}.${m}.`;
}

export function formatDateLong(key, withYear = false) {
  const { y, m, d } = parseKey(key);
  return `${WEEKDAYS_LONG[weekdayMon0(key)]}, ${d}. ${MONTHS[m - 1]}${withYear ? ' ' + y : ''}`;
}

export function relativeDayName(key, today) {
  const diff = diffDays(today, key);
  if (diff === 0) return 'Heute';
  if (diff === 1) return 'Morgen';
  if (diff === 2) return 'Übermorgen';
  if (diff === -1) return 'Gestern';
  return null;
}

export function formatTimeRange(ev) {
  if (ev.allDay) return 'ganztägig';
  if (ev.end && ev.end !== ev.start) return `${ev.start}–${ev.end}`;
  return ev.start || '';
}

export function eventTitle(ev, occKey) {
  const title = ev.title || '(ohne Titel)';
  if (ev.birthday && occKey) {
    const age = parseKey(occKey).y - parseKey(ev.date).y;
    if (age > 0) return `${title} (wird ${age})`;
  }
  return title;
}

/** Kurzer Text, wann ein Vorkommen stattfindet – für Benachrichtigungen. */
export function formatWhen(ev, occKey, nowMs, tz) {
  const today = todayKey(tz, nowMs);
  const day = relativeDayName(occKey, today) || formatDateShort(occKey);
  const time = ev.allDay ? ' (ganztägig)' : ` um ${ev.start} Uhr`;
  const place = ev.location ? ` · ${ev.location}` : '';
  return `${day}${time}${place}`;
}
