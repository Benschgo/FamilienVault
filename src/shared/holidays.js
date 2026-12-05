// Gesetzliche Feiertage in Sachsen.
import { addDays, toKey, weekdayMon0 } from './dates.js';

export function easterSunday(y) {
  const a = y % 19;
  const b = Math.floor(y / 100);
  const c = y % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31);
  const day = ((h + l - 7 * m + 114) % 31) + 1;
  return toKey(y, month, day);
}

const cache = new Map();

export function saxonyHolidays(y) {
  if (cache.has(y)) return cache.get(y);
  const e = easterSunday(y);
  const nov22 = toKey(y, 11, 22);
  const bussUndBettag = addDays(nov22, -((weekdayMon0(nov22) - 2 + 7) % 7));
  const map = new Map([
    [toKey(y, 1, 1), 'Neujahr'],
    [addDays(e, -2), 'Karfreitag'],
    [addDays(e, 1), 'Ostermontag'],
    [toKey(y, 5, 1), 'Tag der Arbeit'],
    [addDays(e, 39), 'Christi Himmelfahrt'],
    [addDays(e, 50), 'Pfingstmontag'],
    [toKey(y, 10, 3), 'Tag der Deutschen Einheit'],
    [toKey(y, 10, 31), 'Reformationstag'],
    [bussUndBettag, 'Buß- und Bettag'],
    [toKey(y, 12, 25), '1. Weihnachtstag'],
    [toKey(y, 12, 26), '2. Weihnachtstag'],
  ]);
  cache.set(y, map);
  return map;
}

export function holidayName(key) {
  return saxonyHolidays(Number(key.slice(0, 4))).get(key) || null;
}
