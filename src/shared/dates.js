// Datums-Helfer. Ein Tag wird als Schlüssel 'YYYY-MM-DD' gespeichert, Uhrzeiten als 'HH:MM'.
// Alle Rechnungen mit Tagen laufen über UTC, damit die Zeitzone des Geräts keine Rolle spielt.

const DAY = 86400000;

export function parseKey(key) {
  const [y, m, d] = key.split('-').map(Number);
  return { y, m, d };
}

export function toKey(y, m, d) {
  return `${String(y).padStart(4, '0')}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}

function keyToDayNumber(key) {
  const { y, m, d } = parseKey(key);
  return Math.round(Date.UTC(y, m - 1, d) / DAY);
}

function dayNumberToKey(n) {
  const dt = new Date(n * DAY);
  return toKey(dt.getUTCFullYear(), dt.getUTCMonth() + 1, dt.getUTCDate());
}

export function addDays(key, n) {
  return dayNumberToKey(keyToDayNumber(key) + n);
}

/** Anzahl Tage von a bis b (b - a). */
export function diffDays(a, b) {
  return keyToDayNumber(b) - keyToDayNumber(a);
}

/** Wochentag mit Montag = 0 … Sonntag = 6. */
export function weekdayMon0(key) {
  return (new Date(keyToDayNumber(key) * DAY).getUTCDay() + 6) % 7;
}

export function daysInMonth(y, m) {
  return new Date(Date.UTC(y, m, 0)).getUTCDate();
}

const formatters = new Map();
function formatterFor(tz) {
  let f = formatters.get(tz);
  if (!f) {
    f = new Intl.DateTimeFormat('en-US', {
      timeZone: tz,
      hourCycle: 'h23',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
    formatters.set(tz, f);
  }
  return f;
}

function zonedParts(ms, tz) {
  const out = {};
  for (const p of formatterFor(tz).formatToParts(new Date(ms))) {
    if (p.type !== 'literal') out[p.type] = Number(p.value);
  }
  if (out.hour === 24) out.hour = 0;
  return out;
}

function tzOffsetMs(ms, tz) {
  const p = zonedParts(ms, tz);
  const asUtc = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
  return asUtc - Math.floor(ms / 1000) * 1000;
}

/** Lokale Zeit in der Zeitzone tz → Zeitpunkt in Millisekunden (UTC). */
export function zonedToUtcMs(key, hm, tz) {
  const { y, m, d } = parseKey(key);
  const [h, mi] = (hm || '00:00').split(':').map(Number);
  const guess = Date.UTC(y, m - 1, d, h, mi);
  const off = tzOffsetMs(guess, tz);
  let result = guess - off;
  const off2 = tzOffsetMs(result, tz);
  if (off2 !== off) result = guess - off2;
  return result;
}

/** Zeitpunkt (UTC) → lokaler Tag und Uhrzeit in tz. */
export function utcToZoned(ms, tz) {
  const p = zonedParts(ms, tz);
  return {
    key: toKey(p.year, p.month, p.day),
    hm: `${String(p.hour).padStart(2, '0')}:${String(p.minute).padStart(2, '0')}`,
  };
}

export function todayKey(tz, ms = Date.now()) {
  return utcToZoned(ms, tz).key;
}
