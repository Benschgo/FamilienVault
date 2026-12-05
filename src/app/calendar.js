// Monatsansicht mit Tagesliste und die Liste „Demnächst“.
import { addDays, parseKey, toKey, weekdayMon0, daysInMonth, diffDays } from '../shared/dates.js';
import { expandEvents, instancesOnDay } from '../shared/recurrence.js';
import { holidayName } from '../shared/holidays.js';
import { MONTHS, WEEKDAYS_SHORT, WEEKDAYS_LONG, formatDateLong, formatTimeRange, eventTitle, relativeDayName, formatDateShort } from '../shared/format.js';
import { esc, icon } from './ui.js';
import { colorOf, whoLabel, matchesFilter } from './events.js';

export function monthGridRange(month) {
  const [y, m] = month.split('-').map(Number);
  const first = toKey(y, m, 1);
  const start = addDays(first, -weekdayMon0(first));
  const last = toKey(y, m, daysInMonth(y, m));
  const end = addDays(last, 6 - weekdayMon0(last));
  return { start, end, first, last };
}

export function shiftMonth(month, delta) {
  let [y, m] = month.split('-').map(Number);
  m += delta;
  while (m > 12) { m -= 12; y += 1; }
  while (m < 1) { m += 12; y -= 1; }
  return `${y}-${String(m).padStart(2, '0')}`;
}

function filtered(app) {
  return app.events.filter((ev) => matchesFilter(ev, app.filter));
}

function filterChips(app) {
  const persons = app.activePersons;
  if (persons.length < 2) return '';
  const chip = (id, label, color) => {
    const on = (app.filter || null) === id;
    return `<button class="chip${on ? ' on' : ''}" data-act="filter" data-id="${id || ''}" aria-pressed="${on}" ${color ? `style="--c:${color}"` : ''}>
      ${color ? '<i class="dot"></i>' : ''}${esc(label)}</button>`;
  };
  return `<div class="chips filter" role="group" aria-label="Nach Person filtern">
    ${chip(null, 'Alle', null)}${persons.map((p) => chip(p.id, p.name, p.color)).join('')}
  </div>`;
}

function eventRow(app, inst, dayKey) {
  const { ev } = inst;
  const color = colorOf(ev, app.personsById, app.allColor);
  const multi = inst.start !== inst.end;
  let time;
  if (ev.allDay) time = multi ? `bis ${formatDateShort(inst.end).slice(4)}` : 'ganztägig';
  else if (multi && dayKey !== inst.start) time = dayKey === inst.end && ev.end ? `bis ${ev.end}` : 'ganztägig';
  else time = `${ev.start}${ev.end ? `<small>${ev.end}</small>` : ''}`;
  const who = whoLabel(ev, app.personsById);
  return `<li><button class="ev" data-act="open" data-id="${esc(ev.id)}" data-occ="${inst.start}" style="--c:${color}">
    <span class="ev-time">${time}</span>
    <span class="ev-main">
      <span class="ev-title">${ev.birthday ? icon.cake : ''}${esc(eventTitle(ev, inst.start))}</span>
      <span class="ev-meta"><span class="who">${esc(who)}</span>${ev.location ? `<span class="place">${icon.pin}${esc(ev.location)}</span>` : ''}</span>
    </span>
  </button></li>`;
}

function dayPanel(app, instances) {
  const key = app.selected;
  const list = instancesOnDay(instances, key);
  const rel = relativeDayName(key, app.today());
  const holiday = app.prefs.holidays ? holidayName(key) : null;
  return `<section class="daypanel" aria-live="polite">
    <h2>${rel ? `<span class="rel">${rel}</span>` : ''}${formatDateLong(key)}</h2>
    ${holiday ? `<p class="holiday">${esc(holiday)}</p>` : ''}
    ${list.length
      ? `<ul class="evlist">${list.map((i) => eventRow(app, i, key)).join('')}</ul>`
      : `<p class="empty">Noch nichts eingetragen.</p>
         <button class="btn soft" data-act="add" data-date="${key}">Termin für diesen Tag eintragen</button>`}
  </section>`;
}

export function renderMonth(app) {
  const range = monthGridRange(app.month);
  const instances = expandEvents(filtered(app), range.start, range.end);
  const [y, m] = app.month.split('-').map(Number);
  const today = app.today();
  const cells = [];
  for (let k = range.start; k <= range.end; k = addDays(k, 1)) {
    const inMonth = k >= range.first && k <= range.last;
    const dayList = instancesOnDay(instances, k);
    const holiday = app.prefs.holidays && holidayName(k);
    const cls = ['day'];
    if (!inMonth) cls.push('other');
    if (k === today) cls.push('today');
    if (k === app.selected) cls.push('selected');
    if (weekdayMon0(k) === 6 || holiday) cls.push('red');
    const bars = dayList.slice(0, 3).map((i) => `<i style="--c:${colorOf(i.ev, app.personsById, app.allColor)}"></i>`).join('');
    const more = dayList.length > 3 ? `<b>+${dayList.length - 3}</b>` : '';
    const label = `${formatDateLong(k)}${holiday ? `, ${holiday}` : ''}, ${dayList.length ? `${dayList.length} Termin${dayList.length > 1 ? 'e' : ''}` : 'keine Termine'}`;
    cells.push(`<button class="${cls.join(' ')}" data-act="day" data-key="${k}" aria-label="${esc(label)}">
      <span class="num">${parseKey(k).d}</span><span class="bars">${bars}${more}</span></button>`);
  }
  const showToday = app.selected !== today || app.month !== today.slice(0, 7);
  return `<header class="month-head">
      <h1><span class="mname">${MONTHS[m - 1]}</span> <span class="year">${y}</span></h1>
      <div class="month-nav">
        ${showToday ? '<button class="btn small" data-act="today">Heute</button>' : ''}
        <button class="icon-btn" data-act="prev-month" aria-label="Vorheriger Monat">${icon.left}</button>
        <button class="icon-btn" data-act="next-month" aria-label="Nächster Monat">${icon.right}</button>
      </div>
    </header>
    ${filterChips(app)}
    <div class="month-grid" role="grid" aria-label="${MONTHS[m - 1]} ${y}">
      ${WEEKDAYS_SHORT.map((d, i) => `<span class="wd${i === 6 ? ' red' : ''}" aria-hidden="true">${d}</span>`).join('')}
      ${cells.join('')}
    </div>
    ${dayPanel(app, instances)}`;
}

export function renderUpcoming(app) {
  const today = app.today();
  const end = addDays(today, 60);
  const instances = expandEvents(filtered(app), today, end);
  const byDay = new Map();
  for (let k = today; k <= end; k = addDays(k, 1)) {
    const list = instancesOnDay(instances, k);
    const holiday = app.prefs.holidays ? holidayName(k) : null;
    if (list.length || (holiday && diffDays(today, k) <= 30)) byDay.set(k, { list, holiday });
  }
  const sections = [...byDay.entries()].map(([k, { list, holiday }]) => {
    const rel = relativeDayName(k, today);
    const wd = WEEKDAYS_LONG[weekdayMon0(k)];
    const { d, m } = parseKey(k);
    return `<section class="upday">
      <h2 class="${weekdayMon0(k) === 6 || holiday ? 'red' : ''}">${rel ? `<span class="rel">${rel}</span>` : ''}${wd}, ${d}. ${MONTHS[m - 1]}</h2>
      ${holiday ? `<p class="holiday">${esc(holiday)}</p>` : ''}
      ${list.length ? `<ul class="evlist">${list.map((i) => eventRow(app, i, k)).join('')}</ul>` : ''}
    </section>`;
  });
  return `<header class="page-head"><h1>Demnächst</h1><p class="muted">Die nächsten 60 Tage</p></header>
    ${filterChips(app)}
    ${sections.length ? sections.join('') : `<div class="empty-block">
      <p>In den nächsten 60 Tagen steht nichts an.</p>
      <button class="btn soft" data-act="add">Termin eintragen</button></div>`}`;
}
