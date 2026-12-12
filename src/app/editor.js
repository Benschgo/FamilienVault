// Termin ansehen, eintragen, bearbeiten und löschen.
import { addDays, diffDays, todayKey } from '../shared/dates.js';
import { spanDays } from '../shared/recurrence.js';
import { COLORS, REMINDERS_TIMED, REMINDERS_ALLDAY, REPEAT_OPTIONS, TZ } from '../shared/constants.js';
import { formatDateLong, formatTimeRange, eventTitle, formatDateShort } from '../shared/format.js';
import { esc, icon, openSheet, closeSheet, choose, toast, $, $$ } from './ui.js';
import { colorOf, whoLabel, repeatLabel, reminderLabel, finalizeEvent, patchAfterExdate } from './events.js';
import { customSwatch, onCustomColor } from './share.js';

const isSeries = (ev) => (ev.repeat?.freq || 'none') !== 'none';

function saveFailed(e) {
  console.error(e);
  toast('Speichern hat nicht geklappt. Bitte erneut versuchen.');
}

// ---------- Ansicht ----------

export function openDetail(app, ev, occ) {
  occ = occ || ev.date;
  const persons = app.personsById;
  const color = colorOf(ev, persons, app.allColor);
  const end = addDays(occ, spanDays(ev));
  const when = end !== occ
    ? `${formatDateLong(occ)} bis ${formatDateLong(end)}${ev.allDay ? '' : `, ${ev.start}${ev.end ? `–${ev.end}` : ''} Uhr`}`
    : `${formatDateLong(occ)}, ${ev.allDay ? 'ganztägig' : `${formatTimeRange(ev)} Uhr`}`;
  const facts = [
    `<li>${icon.user}<span>Für ${esc(whoLabel(ev, persons))}</span></li>`,
    ev.location ? `<li>${icon.pin}<span>${esc(ev.location)}</span></li>` : '',
    repeatLabel(ev) ? `<li>${icon.repeat}<span>${esc(repeatLabel(ev))}</span></li>` : '',
    reminderLabel(ev) ? `<li>${icon.bell}<span>Erinnerung: ${esc(reminderLabel(ev))}</span></li>` : '',
    ev.note ? `<li>${icon.note}<span class="note">${esc(ev.note)}</span></li>` : '',
  ].join('');
  const by = ev.createdBy ? persons.get(ev.createdBy)?.name : null;
  const created = ev.createdAt ? formatDateShort(todayKey(TZ, ev.createdAt)) : null;
  const html = `<div class="sheet-body detail" style="--c:${color}">
    <button class="icon-btn sheet-x" data-sheet-close aria-label="Schließen">${icon.close}</button>
    <div class="detail-head">
      <i class="detail-bar"></i>
      <div>
        <h2>${ev.birthday ? icon.cake : ''}${esc(eventTitle(ev, occ))}</h2>
        <p class="detail-when">${esc(when)}</p>
      </div>
    </div>
    <ul class="facts">${facts}</ul>
    ${created ? `<p class="muted small">Eingetragen${by ? ` von ${esc(by)}` : ''} am ${created}</p>` : ''}
    <div class="detail-actions">
      <button class="btn primary" data-act="edit">${icon.edit}Bearbeiten</button>
      <button class="btn danger-outline" data-act="delete">${icon.trash}Löschen</button>
    </div>
  </div>`;
  openSheet(html, {
    label: eventTitle(ev, occ),
    onAction: async (act, btn, entry) => {
      if (act === 'edit') {
        closeSheet(entry);
        openEditor(app, { ev, occ });
      } else if (act === 'delete') {
        if (await removeEvent(app, ev, occ)) closeSheet(entry);
      }
    },
  });
}

export async function removeEvent(app, ev, occ) {
  const now = Date.now();
  if (isSeries(ev) && occ) {
    const scope = await choose('Termin löschen', eventTitle(ev, occ), [
      { label: `Nur diesen Termin (${formatDateShort(occ)})`, value: 'one', kind: 'danger' },
      { label: 'Alle Termine dieser Serie', value: 'all', kind: 'danger' },
    ]);
    if (!scope) return false;
    if (scope === 'one') app.store.addExdate(app.code, ev.id, occ, patchAfterExdate(ev, occ, now)).catch(saveFailed);
    else app.store.deleteEvent(app.code, ev.id).catch(saveFailed);
  } else {
    const ok = await choose('Termin löschen?', eventTitle(ev, occ), [{ label: 'Ja, löschen', value: true, kind: 'danger' }]);
    if (!ok) return false;
    app.store.deleteEvent(app.code, ev.id).catch(saveFailed);
  }
  toast('Gelöscht');
  return true;
}

// ---------- Eintragen / Bearbeiten ----------

function chipsWho(app, st) {
  const all = !st.persons.length;
  return `<button type="button" class="chip${all ? ' on' : ''}" data-act="who" data-id="" aria-pressed="${all}" style="--c:${app.allColor}"><i class="dot"></i>Alle</button>`
    + app.activePersons.map((p) => {
      const on = st.persons.includes(p.id);
      return `<button type="button" class="chip${on ? ' on' : ''}" data-act="who" data-id="${p.id}" aria-pressed="${on}" style="--c:${p.color}"><i class="dot"></i>${esc(p.name)}</button>`;
    }).join('');
}

function chipsRepeat(st) {
  return REPEAT_OPTIONS.map((o) => {
    const on = st.freq === o.value;
    return `<button type="button" class="chip${on ? ' on' : ''}" data-act="freq" data-v="${o.value}" aria-pressed="${on}">${o.label}</button>`;
  }).join('');
}

function chipsReminder(st) {
  const list = st.allDay ? REMINDERS_ALLDAY : REMINDERS_TIMED;
  const none = !st.reminders.length;
  return `<button type="button" class="chip${none ? ' on' : ''}" data-act="rem" data-v="" aria-pressed="${none}">Keine</button>`
    + list.map((o) => {
      const on = st.reminders.includes(o.value);
      return `<button type="button" class="chip${on ? ' on' : ''}" data-act="rem" data-v="${o.value}" aria-pressed="${on}">${o.label}</button>`;
    }).join('');
}

function swatches(app, st) {
  const auto = colorOf({ persons: st.persons }, app.personsById, app.allColor);
  return `<button type="button" class="swatch auto${!st.color ? ' on' : ''}" data-act="color" data-v="" style="--c:${auto}" aria-pressed="${!st.color}"><span>Automatisch</span></button>`
    + COLORS.map((c) => `<button type="button" class="swatch${st.color === c ? ' on' : ''}" data-act="color" data-v="${c}" style="--c:${c}" aria-label="Farbe ${c}" aria-pressed="${st.color === c}"></button>`).join('')
    + customSwatch(st.color);
}

export function openEditor(app, { ev = null, occ = null, date = null } = {}) {
  const editing = Boolean(ev);
  const startKey = editing ? occ || ev.date : date || app.selected || app.today();
  const st = editing
    ? {
      title: ev.title || '', persons: [...(ev.persons || [])], allDay: Boolean(ev.allDay),
      date: startKey, endDate: addDays(startKey, spanDays(ev)), start: ev.start || '', end: ev.end || '',
      freq: ev.repeat?.freq || 'none', until: ev.repeat?.until || '', birthday: Boolean(ev.birthday),
      reminders: [...(ev.reminders || [])], color: ev.color || null, location: ev.location || '', note: ev.note || '',
    }
    : {
      title: '', persons: app.me ? [app.me] : [], allDay: false, date: startKey, endDate: startKey,
      start: '', end: '', freq: 'none', until: '', birthday: false, reminders: [60], color: null, location: '', note: '',
    };
  if (editing && isSeries(ev) && occ) st.date = occ;

  const html = `<form class="editor" novalidate>
    <header class="sheet-head">
      <button type="button" class="btn ghost" data-sheet-close>Abbrechen</button>
      <h2>${editing ? 'Termin bearbeiten' : 'Neuer Termin'}</h2>
      <button type="button" class="btn primary" data-act="save">Speichern</button>
    </header>
    <div class="sheet-body">
      <label class="field big"><span>Was steht an?</span>
        <input name="title" value="${esc(st.title)}" placeholder="z. B. Zahnarzt" maxlength="80" autocomplete="off" ${editing ? '' : 'autofocus'}></label>
      <div class="field"><span class="label">Für wen?</span><div class="chips wrap" data-part="who">${chipsWho(app, st)}</div></div>
      <label class="switch-row"><span>Ganztägig</span><input type="checkbox" name="allDay" ${st.allDay ? 'checked' : ''} data-act="allday"><i class="switch"></i></label>
      <div class="grid2">
        <label class="field"><span>Datum</span><input type="date" name="date" value="${st.date}" required></label>
        <label class="field"><span>Letzter Tag</span><input type="date" name="endDate" value="${st.endDate}"></label>
      </div>
      <div class="grid2 times"${st.allDay ? ' hidden' : ''}>
        <label class="field"><span>Von</span><input type="time" name="start" value="${st.start}"></label>
        <label class="field"><span>Bis <em>(optional)</em></span><input type="time" name="end" value="${st.end}"></label>
      </div>
      <div class="field"><span class="label">Wiederholen</span><div class="chips wrap" data-part="freq">${chipsRepeat(st)}</div></div>
      <label class="field until"${st.freq === 'none' ? ' hidden' : ''}><span>Wiederholen bis <em>(leer = immer)</em></span><input type="date" name="until" value="${st.until}"></label>
      <label class="switch-row"><span>Geburtstag <em>– zeigt, wie alt jemand wird</em></span><input type="checkbox" name="birthday" ${st.birthday ? 'checked' : ''} data-act="birthday"><i class="switch"></i></label>
      <p class="hint birthday-hint"${st.birthday ? '' : ' hidden'}>Als Datum den Geburtstag mit dem Geburtsjahr eintragen, z. B. 07.12.1946.</p>
      <div class="field"><span class="label">Erinnerung</span><div class="chips wrap" data-part="rem">${chipsReminder(st)}</div></div>
      <div class="field"><span class="label">Farbe <em>(nur für diesen Termin, egal für wen)</em></span><div class="swatches" data-part="color">${swatches(app, st)}</div></div>
      <label class="field"><span>Ort <em>(optional)</em></span><input name="location" value="${esc(st.location)}" maxlength="120" autocomplete="off"></label>
      <label class="field"><span>Notiz <em>(optional)</em></span><textarea name="note" rows="3" maxlength="1000">${esc(st.note)}</textarea></label>
      <p class="form-error" role="alert" hidden></p>
      ${editing ? `<button type="button" class="btn danger-outline wide" data-act="delete">${icon.trash}Termin löschen</button>` : ''}
    </div>
  </form>`;

  const entry = openSheet(html, {
    full: true,
    label: editing ? 'Termin bearbeiten' : 'Neuer Termin',
    onAction: async (act, btn, ent) => {
      const form = ent.layer.querySelector('form');
      const part = (name, content) => { form.querySelector(`[data-part="${name}"]`).innerHTML = content; };
      switch (act) {
        case 'who': {
          const id = btn.dataset.id;
          if (!id) st.persons = [];
          else if (st.persons.includes(id)) st.persons = st.persons.filter((p) => p !== id);
          else st.persons = [...st.persons, id];
          const active = app.activePersons.map((p) => p.id);
          if (active.length > 1 && active.every((p) => st.persons.includes(p))) st.persons = [];
          part('who', chipsWho(app, st));
          part('color', swatches(app, st));
          break;
        }
        case 'freq':
          st.freq = btn.dataset.v;
          part('freq', chipsRepeat(st));
          form.querySelector('.until').hidden = st.freq === 'none';
          break;
        case 'rem': {
          const v = btn.dataset.v;
          if (v === '') st.reminders = [];
          else {
            const n = Number(v);
            st.reminders = st.reminders.includes(n) ? st.reminders.filter((r) => r !== n) : [...st.reminders, n].sort((a, b) => a - b);
          }
          part('rem', chipsReminder(st));
          break;
        }
        case 'color':
          st.color = btn.dataset.v || null;
          part('color', swatches(app, st));
          break;
        case 'allday':
          setAllDay(btn.checked);
          break;
        case 'birthday':
          st.birthday = btn.checked;
          form.querySelector('.birthday-hint').hidden = !st.birthday;
          if (st.birthday) {
            form.endDate.value = form.date.value;
            form.allDay.checked = true;
            setAllDay(true);
            st.freq = 'yearly';
            part('freq', chipsRepeat(st));
            form.querySelector('.until').hidden = false;
            if (!st.reminders.length || st.reminders.every((r) => r === -480)) {
              st.reminders = [360, -480];
              part('rem', chipsReminder(st));
            }
          }
          break;
        case 'save':
          await save(form, ent);
          break;
        case 'delete':
          if (await removeEvent(app, ev, occ)) closeSheet(ent);
          break;
        default:
      }

      function setAllDay(on) {
        st.allDay = on;
        form.querySelector('.times').hidden = on;
        const valid = new Set((on ? REMINDERS_ALLDAY : REMINDERS_TIMED).map((o) => o.value));
        const had = st.reminders.length > 0;
        st.reminders = st.reminders.filter((r) => valid.has(r));
        if (had && !st.reminders.length) st.reminders = on ? [-480] : [60];
        part('rem', chipsReminder(st));
      }
    },
  });

  const form = entry.layer.querySelector('form');
  form.addEventListener('submit', (e) => { e.preventDefault(); save(form, entry); });
  onCustomColor(form, (c) => {
    st.color = c;
    form.querySelector('[data-part="color"]').innerHTML = swatches(app, st);
  });
  // Endzeit wandert mit, wenn die Startzeit verschoben wird (Dauer bleibt gleich)
  let lastStart = form.start.value;
  const toMin = (hm) => { const [h, m] = hm.split(':').map(Number); return h * 60 + m; };
  const toHm = (min) => `${String(Math.floor(min / 60)).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`;
  form.start.addEventListener('change', () => {
    const now = form.start.value;
    if (lastStart && now && form.end.value) {
      const shifted = toMin(form.end.value) + (toMin(now) - toMin(lastStart));
      form.end.value = toHm(Math.min(Math.max(shifted, toMin(now)), 23 * 60 + 59));
    }
    lastStart = now;
  });
  // Letzter Tag wandert mit dem Datum mit (Dauer bleibt gleich)
  let lastDate = form.date.value;
  form.date.addEventListener('change', () => {
    const now = form.date.value;
    if (!now) return;
    if (lastDate && form.endDate.value && form.endDate.value >= lastDate) {
      form.endDate.value = addDays(now, diffDays(lastDate, form.endDate.value));
    } else {
      form.endDate.value = now;
    }
    lastDate = now;
  });

  function fail(msg, field) {
    const p = form.querySelector('.form-error');
    p.textContent = msg;
    p.hidden = false;
    if (field) form[field].focus();
    else p.scrollIntoView({ block: 'center', behavior: 'smooth' });
  }

  async function save(f, ent) {
    const title = f.title.value.trim();
    const dateV = f.date.value;
    let endDate = f.endDate.value || dateV;
    const start = f.start.value;
    const end = f.end.value;
    if (!title) return fail('Bitte eintragen, was ansteht.', 'title');
    if (!dateV) return fail('Bitte ein Datum wählen.', 'date');
    if (endDate < dateV) endDate = dateV;
    if (!st.allDay && !start) return fail('Bitte eine Uhrzeit wählen oder „Ganztägig“ einschalten.', 'start');
    if (!st.allDay && end && end <= start && endDate === dateV) return fail('Die Endzeit liegt vor der Startzeit.', 'end');
    const until = st.freq === 'none' ? null : f.until.value || null;
    if (until && until < dateV) return fail('„Wiederholen bis“ liegt vor dem Datum.', 'until');
    const span = diffDays(dateV, endDate);
    const maxSpan = { none: 366, daily: 0, weekly: 6, biweekly: 13, monthly: 27, yearly: 364 }[st.freq];
    if (st.birthday && span > 0) endDate = dateV;
    else if (span > maxSpan) {
      return fail(st.freq === 'none'
        ? 'Ein Termin kann höchstens ein Jahr dauern. Bitte „Letzter Tag“ prüfen.'
        : 'Der Termin dauert länger als der Abstand bis zur nächsten Wiederholung. Bitte „Letzter Tag“ prüfen.', 'endDate');
    }

    const base = {
      title,
      persons: st.persons,
      allDay: st.allDay,
      date: dateV,
      endDate,
      start: st.allDay ? null : start,
      end: st.allDay ? null : end || null,
      repeat: { freq: st.freq, until },
      birthday: st.birthday,
      reminders: st.reminders,
      color: st.color,
      location: f.location.value.trim() || null,
      note: f.note.value.trim() || null,
    };
    const now = Date.now();
    const meta = { now, me: app.me || null, deviceId: app.deviceId };
    const others = base.persons.length
      ? base.persons.some((id) => id !== app.me)
      : app.activePersons.some((p) => p.id !== app.me);
    const notice = app.store.mode === 'firebase' && others;

    if (!editing) {
      const doc = finalizeEvent({ ...base, id: app.store.newId(app.code), exdates: [] }, { ...meta, isNew: true, notice });
      app.store.saveEvent(app.code, doc).catch(saveFailed);
    } else if (isSeries(ev) && occ) {
      const scope = await choose('Welche Termine ändern?', eventTitle(ev, occ), [
        { label: `Nur diesen Termin (${formatDateShort(occ)})`, value: 'one' },
        { label: 'Alle Termine dieser Serie', value: 'all' },
      ]);
      if (!scope) return undefined;
      if (scope === 'one') {
        const single = finalizeEvent(
          { ...base, repeat: { freq: 'none', until: null }, id: app.store.newId(app.code), exdates: [] },
          { ...meta, isNew: true, notice: false },
        );
        single.createdAt = ev.createdAt || now;
        single.createdBy = ev.createdBy || null;
        app.store.saveEvent(app.code, single).catch(saveFailed);
        app.store.addExdate(app.code, ev.id, occ, patchAfterExdate(ev, occ, now)).catch(saveFailed);
      } else {
        const delta = diffDays(occ, base.date);
        const span = diffDays(base.date, base.endDate);
        const newStart = addDays(ev.date, delta);
        const merged = {
          ...ev, ...base,
          date: newStart,
          endDate: addDays(newStart, span),
          exdates: (ev.exdates || []).map((k) => addDays(k, delta)),
        };
        app.store.saveEvent(app.code, finalizeEvent(merged, { ...meta, isNew: false, notice: false })).catch(saveFailed);
      }
    } else {
      const merged = { ...ev, ...base, exdates: ev.exdates || [] };
      app.store.saveEvent(app.code, finalizeEvent(merged, { ...meta, isNew: false, notice: false })).catch(saveFailed);
    }
    closeSheet(ent);
    toast('Gespeichert');
    app.select(base.date);
    return undefined;
  }
}
