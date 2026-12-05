// Wiederholungen und Erinnerungszeitpunkte – genutzt von der App und vom Erinnerungs-Dienst.
import { addDays, diffDays, parseKey, toKey, daysInMonth, zonedToUtcMs, utcToZoned } from './dates.js';

export const INFINITE_KEY = '9999-12-31';

export function freqOf(ev) {
  return (ev.repeat && ev.repeat.freq) || 'none';
}

/** Wie viele Tage ein Termin über seinen Starttag hinaus dauert (0 = eintägig). */
export function spanDays(ev) {
  return ev.endDate && ev.endDate > ev.date ? diffDays(ev.date, ev.endDate) : 0;
}

/** Letzter Tag, an dem der Termin (oder seine Serie) noch vorkommt. */
export function untilKey(ev) {
  const span = spanDays(ev);
  if (freqOf(ev) === 'none') return addDays(ev.date, span);
  if (ev.repeat.until) return addDays(ev.repeat.until, span);
  return INFINITE_KEY;
}

/** Starttage aller Vorkommen, die den Zeitraum [rangeStart, rangeEnd] berühren. */
export function occurrenceStarts(ev, rangeStart, rangeEnd) {
  const span = spanDays(ev);
  const freq = freqOf(ev);
  const lo = addDays(rangeStart, -span);
  let hi = rangeEnd;
  const until = freq !== 'none' && ev.repeat.until ? ev.repeat.until : null;
  if (until && until < hi) hi = until;
  if (hi < ev.date) return [];
  const ex = new Set(ev.exdates || []);
  const out = [];
  const push = (k) => {
    if (k >= lo && k <= hi && k >= ev.date && !ex.has(k)) out.push(k);
  };

  if (freq === 'none') {
    push(ev.date);
    return out;
  }
  if (freq === 'daily' || freq === 'weekly' || freq === 'biweekly') {
    const step = freq === 'daily' ? 1 : freq === 'weekly' ? 7 : 14;
    let k = ev.date;
    if (lo > k) k = addDays(k, Math.ceil(diffDays(k, lo) / step) * step);
    for (; k <= hi; k = addDays(k, step)) push(k);
    return out;
  }
  const s = parseKey(ev.date);
  const from = parseKey(lo > ev.date ? lo : ev.date);
  const to = parseKey(hi);
  if (freq === 'monthly') {
    let y = from.y;
    let m = from.m;
    while (y < to.y || (y === to.y && m <= to.m)) {
      if (s.d <= daysInMonth(y, m)) push(toKey(y, m, s.d));
      m += 1;
      if (m > 12) { m = 1; y += 1; }
    }
    return out;
  }
  if (freq === 'yearly') {
    for (let y = from.y; y <= to.y; y++) {
      const d = s.m === 2 && s.d === 29 && daysInMonth(y, 2) === 28 ? 28 : s.d;
      push(toKey(y, s.m, d));
    }
  }
  return out;
}

function compareInstances(a, b) {
  if (a.start !== b.start) return a.start < b.start ? -1 : 1;
  const aa = a.ev.allDay ? '' : a.ev.start || '';
  const bb = b.ev.allDay ? '' : b.ev.start || '';
  if (aa !== bb) return aa < bb ? -1 : 1;
  return (a.ev.title || '').localeCompare(b.ev.title || '', 'de');
}

/** Alle Vorkommen der Termine im Zeitraum, sortiert. */
export function expandEvents(events, fromKey, toKey) {
  const out = [];
  for (const ev of events) {
    const span = spanDays(ev);
    for (const start of occurrenceStarts(ev, fromKey, toKey)) {
      out.push({ ev, start, end: addDays(start, span) });
    }
  }
  return out.sort(compareInstances);
}

/** Vorkommen, die an einem bestimmten Tag stattfinden, in Tagesreihenfolge. */
export function instancesOnDay(instances, key) {
  return instances
    .filter((i) => i.start <= key && i.end >= key)
    .sort((a, b) => {
      const aa = a.ev.allDay || a.start !== key ? '' : a.ev.start || '';
      const bb = b.ev.allDay || b.start !== key ? '' : b.ev.start || '';
      if (aa !== bb) return aa < bb ? -1 : 1;
      return (a.ev.title || '').localeCompare(b.ev.title || '', 'de');
    });
}

export function anchorMs(ev, occKey, tz) {
  return zonedToUtcMs(occKey, ev.allDay ? '00:00' : ev.start || '00:00', tz);
}

function reminderList(ev) {
  return Array.isArray(ev.reminders) ? ev.reminders.filter((r) => Number.isFinite(r)) : [];
}

function searchWindow(rs) {
  const maxBefore = Math.max(0, ...rs);
  const maxAfter = Math.max(0, ...rs.map((r) => -r));
  return { maxBefore, beforeDays: Math.ceil(maxBefore / 1440) + 1, afterDays: Math.ceil(maxAfter / 1440) + 1 };
}

/** Erinnerungszeitpunkte mit afterMs < at <= untilMs. */
export function firesBetween(ev, afterMs, untilMs, tz) {
  const rs = reminderList(ev);
  if (!rs.length) return [];
  const w = searchWindow(rs);
  const fromKey = addDays(utcToZoned(afterMs, tz).key, -w.afterDays);
  const toKey = addDays(utcToZoned(untilMs, tz).key, w.beforeDays);
  const out = [];
  for (const occ of occurrenceStarts(ev, fromKey, toKey)) {
    const a = anchorMs(ev, occ, tz);
    for (const r of rs) {
      const at = a - r * 60000;
      if (at > afterMs && at <= untilMs) out.push({ at, occ, offset: r });
    }
  }
  return out.sort((x, y) => x.at - y.at);
}

/** Nächster Erinnerungszeitpunkt nach afterMs (oder null). */
export function nextFireAfter(ev, afterMs, tz, horizonDays = 400) {
  const rs = reminderList(ev);
  if (!rs.length) return null;
  const w = searchWindow(rs);
  const startKey = addDays(utcToZoned(afterMs, tz).key, -w.afterDays);
  const endKey = addDays(startKey, horizonDays + w.beforeDays + w.afterDays);
  let best = null;
  for (const occ of occurrenceStarts(ev, startKey, endKey)) {
    const a = anchorMs(ev, occ, tz);
    if (best !== null && a - w.maxBefore * 60000 > best) break;
    for (const r of rs) {
      const at = a - r * 60000;
      if (at > afterMs && (best === null || at < best)) best = at;
    }
  }
  return best;
}

/** Felder, die beim Speichern eines Termins für den Erinnerungs-Dienst gesetzt werden. */
export function reminderFields(ev, nowMs, tz, { notice = false } = {}) {
  const next = nextFireAfter(ev, nowMs, tz);
  return {
    nextReminderAt: notice ? nowMs : next,
    reminderCursor: nowMs,
  };
}
