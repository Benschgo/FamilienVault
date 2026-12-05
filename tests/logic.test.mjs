import { test } from 'node:test';
import assert from 'node:assert/strict';
import { addDays, diffDays, weekdayMon0, zonedToUtcMs, utcToZoned, todayKey } from '../src/shared/dates.js';
import { occurrenceStarts, expandEvents, firesBetween, nextFireAfter, reminderFields, untilKey, INFINITE_KEY } from '../src/shared/recurrence.js';
import { saxonyHolidays } from '../src/shared/holidays.js';
import { normalizeCode, formatCode, generateCode } from '../src/shared/constants.js';
import { eventTitle, formatWhen, formatDateShort } from '../src/shared/format.js';

const TZ = 'Europe/Berlin';
const iso = (ms) => new Date(ms).toISOString();

test('date arithmetic', () => {
  assert.equal(addDays('2026-12-31', 1), '2027-01-01');
  assert.equal(addDays('2028-03-01', -1), '2028-02-29');
  assert.equal(diffDays('2026-12-05', '2026-12-25'), 20);
  assert.equal(weekdayMon0('2026-12-05'), 5); // Samstag
  assert.equal(weekdayMon0('2026-12-07'), 0); // Montag
});

test('Berlin time zone incl. DST changes', () => {
  assert.equal(iso(zonedToUtcMs('2026-12-05', '14:00', TZ)), '2026-12-05T13:00:00.000Z');
  assert.equal(iso(zonedToUtcMs('2026-07-01', '14:00', TZ)), '2026-07-01T12:00:00.000Z');
  assert.equal(iso(zonedToUtcMs('2026-03-29', '03:00', TZ)), '2026-03-29T01:00:00.000Z');
  assert.equal(iso(zonedToUtcMs('2026-10-25', '02:30', TZ)), '2026-10-25T01:30:00.000Z');
  // nicht existierende Zeit wird nach vorne geschoben (03:30 Sommerzeit)
  assert.equal(iso(zonedToUtcMs('2026-03-29', '02:30', TZ)), '2026-03-29T01:30:00.000Z');
  assert.deepEqual(utcToZoned(Date.parse('2026-12-31T23:30:00Z'), TZ).key, '2027-01-01');
  assert.equal(todayKey(TZ, Date.parse('2026-12-05T23:30:00Z')), '2026-12-06');
});

const base = { title: 'X', date: '2026-01-31', endDate: '2026-01-31', allDay: false, start: '10:00', end: null, reminders: [] };

test('monthly on the 31st skips short months', () => {
  const ev = { ...base, repeat: { freq: 'monthly', until: null } };
  assert.deepEqual(occurrenceStarts(ev, '2026-01-01', '2026-06-30'), ['2026-01-31', '2026-03-31', '2026-05-31']);
});

test('yearly on Feb 29 falls back to Feb 28', () => {
  const ev = { ...base, date: '2028-02-29', endDate: '2028-02-29', repeat: { freq: 'yearly', until: null } };
  assert.deepEqual(occurrenceStarts(ev, '2028-01-01', '2030-12-31'), ['2028-02-29', '2029-02-28', '2030-02-28']);
});

test('weekly, biweekly, until and exdates', () => {
  const ev = { ...base, date: '2026-12-01', endDate: '2026-12-01', repeat: { freq: 'weekly', until: '2026-12-22' }, exdates: ['2026-12-15'] };
  assert.deepEqual(occurrenceStarts(ev, '2026-12-01', '2026-12-31'), ['2026-12-01', '2026-12-08', '2026-12-22']);
  assert.equal(untilKey(ev), '2026-12-22');
  const bi = { ...base, date: '2026-12-01', endDate: '2026-12-01', repeat: { freq: 'biweekly', until: null } };
  assert.deepEqual(occurrenceStarts(bi, '2026-12-10', '2027-01-10'), ['2026-12-15', '2026-12-29']);
  assert.equal(untilKey(bi), INFINITE_KEY);
});

test('multi-day events overlap range and expand to every day', () => {
  const ev = { ...base, id: 'u', date: '2026-12-28', endDate: '2027-01-03', allDay: true, start: null, repeat: { freq: 'none' } };
  const inst = expandEvents([ev], '2027-01-01', '2027-01-31');
  assert.equal(inst.length, 1);
  assert.equal(inst[0].start, '2026-12-28');
  assert.equal(inst[0].end, '2027-01-03');
  assert.equal(untilKey(ev), '2027-01-03');
});

test('fires: timed and all-day reminders', () => {
  const ev = { ...base, date: '2026-12-10', endDate: '2026-12-10', start: '14:00', repeat: { freq: 'none' }, reminders: [30, 1440] };
  const all = firesBetween(ev, Date.parse('2026-12-01T00:00:00Z'), Date.parse('2026-12-31T00:00:00Z'), TZ);
  assert.deepEqual(all.map((f) => iso(f.at)), ['2026-12-09T13:00:00.000Z', '2026-12-10T12:30:00.000Z']);
  const day = { ...base, date: '2026-12-24', endDate: '2026-12-24', allDay: true, start: null, repeat: { freq: 'none' }, reminders: [-480, 360] };
  const f2 = firesBetween(day, Date.parse('2026-12-01T00:00:00Z'), Date.parse('2026-12-31T00:00:00Z'), TZ);
  assert.deepEqual(f2.map((f) => iso(f.at)), ['2026-12-23T17:00:00.000Z', '2026-12-24T07:00:00.000Z']);
});

test('nextFireAfter skips past fires and handles series', () => {
  const ev = { ...base, date: '2026-01-05', endDate: '2026-01-05', start: '08:00', repeat: { freq: 'weekly', until: null }, reminders: [60] };
  const now = Date.parse('2026-12-07T07:30:00Z'); // Mo 08:30 Berlin -> heutige Erinnerung (07:00 Berlin) vorbei
  assert.equal(iso(nextFireAfter(ev, now, TZ)), '2026-12-14T06:00:00.000Z');
  assert.equal(nextFireAfter({ ...ev, reminders: [] }, now, TZ), null);
  const bday = { ...base, date: '1966-03-02', endDate: '1966-03-02', allDay: true, start: null, birthday: true, repeat: { freq: 'yearly', until: null }, reminders: [-480] };
  assert.equal(iso(nextFireAfter(bday, now, TZ)), '2027-03-02T07:00:00.000Z');
  const r = reminderFields(ev, now, TZ, { notice: true });
  assert.equal(r.nextReminderAt, now);
  assert.equal(r.reminderCursor, now);
});

test('Saxony holidays', () => {
  const h = saxonyHolidays(2026);
  assert.equal(h.get('2026-11-18'), 'Buß- und Bettag');
  assert.equal(h.get('2026-04-06'), 'Ostermontag');
  assert.equal(h.get('2026-04-03'), 'Karfreitag');
  assert.equal(h.get('2026-10-31'), 'Reformationstag');
  assert.equal(h.size, 11);
  assert.equal(saxonyHolidays(2027).get('2027-11-17'), 'Buß- und Bettag');
});

test('family code', () => {
  const c = generateCode();
  assert.match(c, /^[0-9A-HJKMNP-TV-Z]{16}$/);
  assert.equal(normalizeCode(formatCode(c).toLowerCase()), c);
  assert.equal(normalizeCode('https://benschgo.github.io/FamilienVault/#g=' + c), c);
  assert.equal(normalizeCode('zu kurz'), null);
});

test('German formatting', () => {
  const bday = { ...base, title: 'Oma', date: '1946-12-07', endDate: '1946-12-07', allDay: true, start: null, birthday: true, repeat: { freq: 'yearly' } };
  assert.equal(eventTitle(bday, '2026-12-07'), 'Oma (wird 80)');
  assert.equal(formatDateShort('2026-12-12'), 'Sa, 12.12.');
  const ev = { ...base, date: '2026-12-06', start: '14:00', location: 'Praxis' };
  assert.equal(formatWhen(ev, '2026-12-06', Date.parse('2026-12-05T20:00:00Z'), TZ), 'Morgen um 14:00 Uhr · Praxis');
  assert.equal(formatWhen(bday, '2026-12-07', Date.parse('2026-12-07T07:00:00Z'), TZ), 'Heute (ganztägig)');
});
