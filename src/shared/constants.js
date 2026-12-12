// Feste Werte, die App und Erinnerungs-Dienst teilen.

export const TZ = 'Europe/Berlin';

export const COLORS = [
  '#E53935', '#D81B60', '#8E24AA', '#5E35B1', '#3949AB', '#1E88E5',
  '#039BE5', '#00897B', '#43A047', '#7CB342', '#F9A825', '#FB8C00',
  '#F4511E', '#6D4C41', '#546E7A',
];

export const DEFAULT_ALL_COLOR = '#E53935';
/** Frühere Standardfarbe für „Termine für alle“ (Lila) – wird einmalig auf Rot umgestellt. */
export const OLD_DEFAULT_ALL_COLOR = '#8E24AA';
export const DEFAULT_PERSON_COLORS = ['#1E88E5', '#43A047', '#FB8C00', '#00897B', '#D81B60', '#6D4C41'];

/** Minuten vor dem Termin-Anker (bei ganztägigen Terminen ist der Anker 00:00 Uhr). */
export const REMINDERS_TIMED = [
  { value: 0, label: 'Zur Startzeit' },
  { value: 10, label: '10 Min vorher' },
  { value: 30, label: '30 Min vorher' },
  { value: 60, label: '1 Stunde vorher' },
  { value: 120, label: '2 Stunden vorher' },
  { value: 1440, label: '1 Tag vorher' },
  { value: 10080, label: '1 Woche vorher' },
];

export const REMINDERS_ALLDAY = [
  { value: -480, label: 'Am Tag um 8 Uhr' },
  { value: 360, label: 'Am Vortag um 18 Uhr' },
  { value: 2400, label: '2 Tage vorher (8 Uhr)' },
  { value: 9600, label: '1 Woche vorher (8 Uhr)' },
];

export const REPEAT_OPTIONS = [
  { value: 'none', label: 'Nie' },
  { value: 'daily', label: 'Täglich' },
  { value: 'weekly', label: 'Wöchentlich' },
  { value: 'biweekly', label: 'Alle 2 Wochen' },
  { value: 'monthly', label: 'Monatlich' },
  { value: 'yearly', label: 'Jährlich' },
];

// Familien-Code: 16 Zeichen Crockford-Base32 (ohne I, L, O, U) = 80 Bit Zufall.
export const CODE_ALPHABET = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
export const CODE_LENGTH = 16;

export function generateCode() {
  const bytes = new Uint8Array(CODE_LENGTH);
  globalThis.crypto.getRandomValues(bytes);
  let out = '';
  for (const b of bytes) out += CODE_ALPHABET[b & 31];
  return out;
}

export function formatCode(code) {
  return code.match(/.{1,4}/g).join('-');
}

/** Akzeptiert einen Code (mit/ohne Striche, beliebige Schreibweise) oder einen ganzen Link. */
export function normalizeCode(input) {
  if (!input) return null;
  let s = String(input).trim();
  const m = s.match(/[#?&]g=([0-9A-Za-z-]+)/);
  if (m) s = m[1];
  s = s.toUpperCase().replace(/[\s-]/g, '').replace(/O/g, '0').replace(/[IL]/g, '1');
  if (s.length !== CODE_LENGTH) return null;
  for (const ch of s) if (!CODE_ALPHABET.includes(ch)) return null;
  return s;
}
