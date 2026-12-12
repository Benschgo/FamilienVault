// Einstellungen: wer bin ich, Erinnerungen, Einladen, Personen, Darstellung.
import { esc, icon, openSheet, closeSheet, choose, toast, $ } from './ui.js';
import { COLORS, DEFAULT_PERSON_COLORS } from '../shared/constants.js';
import { pushState, enablePush, testNotification } from './push.js';
import { installState, promptInstall } from './install.js';
import { shareBlock, copyLink, shareLink, pickColor, customSwatch, onCustomColor } from './share.js';

const PUSH_TEXT = {
  demo: 'Im Demo-Modus gibt es noch keine Erinnerungen.',
  'ios-install': 'Auf dem iPhone kommen Erinnerungen nur, wenn der Kalender auf dem Home-Bildschirm liegt. Tippe weiter unten auf „Auf den Home-Bildschirm holen“.',
  unsupported: 'Dieser Browser kann keine Erinnerungen empfangen. Öffne den Kalender am besten in Chrome.',
  denied: 'Benachrichtigungen sind für den Kalender blockiert. Erlaube sie in den Einstellungen des Browsers unter Website-Einstellungen → Benachrichtigungen.',
  off: 'Auf diesem Handy sind Erinnerungen noch aus.',
  on: 'Erinnerungen sind auf diesem Handy an.',
};

function serviceStatus(app) {
  if (app.store.mode === 'demo') return '';
  const s = app.group?.scheduler;
  if (!s || !s.lastRun) return 'Der Erinnerungs-Dienst ist noch nicht eingerichtet.';
  const mins = Math.max(0, Math.round((Date.now() - s.lastRun) / 60000));
  if (!s.ok) return `Der Erinnerungs-Dienst meldet einen Fehler: ${s.error || 'unbekannt'}`;
  if (mins <= 30) return `Erinnerungs-Dienst aktiv, zuletzt vor ${mins <= 1 ? 'einer Minute' : `${mins} Minuten`}.`;
  const hours = Math.round(mins / 60);
  return `Achtung: Der Erinnerungs-Dienst ist seit ${hours < 48 ? `${hours} Stunden` : `${Math.round(hours / 24)} Tagen`} nicht gelaufen.`;
}

function seg(key, value, options, current) {
  return `<div class="seg" role="group">${options.map(([v, label]) => `<button class="${current === v ? 'on' : ''}" data-act="pref" data-key="${key}" data-value="${v}" aria-pressed="${current === v}">${label}</button>`).join('')}</div>`;
}

export function renderSettings(app) {
  const persons = app.activePersons;
  const ps = pushState(app);
  const inst = installState();
  const meChips = persons.map((p) => {
    const on = app.me === p.id;
    return `<button class="chip${on ? ' on' : ''}" data-act="set-me" data-id="${p.id}" aria-pressed="${on}" style="--c:${p.color}"><i class="dot"></i>${esc(p.name)}</button>`;
  }).join('') + `<button class="chip${!app.me ? ' on' : ''}" data-act="set-me" data-id="" aria-pressed="${!app.me}">Nur zuschauen</button>`;

  let pushButton = '';
  if (ps === 'off') pushButton = `<button class="btn primary" data-act="push-enable">${icon.bell}Erinnerungen einschalten</button>`;
  if (ps === 'on') pushButton = '<button class="btn" data-act="push-test">Test-Benachrichtigung zeigen</button>';

  return `<header class="page-head"><h1>Einstellungen</h1>
      <button class="link-btn" data-act="rename-group">${esc(app.group?.name || 'Familie')} ${icon.edit}</button></header>

    <section class="set-sec">
      <h2>Ich bin</h2>
      <p class="muted">Erinnerungen für diese Person kommen auf dieses Handy.</p>
      <div class="chips wrap">${meChips}</div>
    </section>

    <section class="set-sec">
      <h2>Erinnerungen</h2>
      <p>${PUSH_TEXT[ps]}</p>
      ${ps === 'on' && !app.me ? '<p class="muted">Du bekommst nur Erinnerungen für Termine, die für alle sind.</p>' : ''}
      ${pushButton}
      ${serviceStatus(app) ? `<p class="muted small">${esc(serviceStatus(app))}</p>` : ''}
    </section>

    <section class="set-sec">
      <h2>Familie einladen</h2>
      <p class="muted">Wer diesen Link öffnet, sieht und bearbeitet alle Termine. Schick ihn nur an die Familie.</p>
      ${shareBlock(app.code)}
      <p class="muted small">Ist der Link in falsche Hände geraten? Dann bekommt die Familie einen neuen Code und der alte Link funktioniert nicht mehr.</p>
      <button class="btn danger-outline" data-act="new-code">Neuen Code erzeugen</button>
    </section>

    <section class="set-sec">
      <h2>Personen und Farben</h2>
      <ul class="plist">
        ${persons.map((p) => `<li><button data-act="person-edit" data-id="${p.id}" style="--c:${p.color}"><i class="dot big"></i><span>${esc(p.name)}</span>${icon.edit}</button></li>`).join('')}
        <li><button data-act="all-color" style="--c:${app.allColor}"><i class="dot big"></i><span>Termine für alle</span>${icon.edit}</button></li>
      </ul>
      <button class="btn soft" data-act="person-add">Person hinzufügen</button>
    </section>

    <section class="set-sec">
      <h2>Darstellung</h2>
      <div class="setting"><span>Schriftgröße</span>${seg('size', app.prefs.size, [['m', 'Normal'], ['l', 'Groß'], ['xl', 'Sehr groß']], app.prefs.size)}</div>
      <div class="setting"><span>Farben</span>${seg('theme', app.prefs.theme, [['auto', 'Automatisch'], ['light', 'Hell'], ['dark', 'Dunkel']], app.prefs.theme)}</div>
      <label class="switch-row"><span>Feiertage in Sachsen anzeigen</span><input type="checkbox" data-act="toggle-holidays" ${app.prefs.holidays ? 'checked' : ''}><i class="switch"></i></label>
    </section>

    ${inst !== 'installed' ? `<section class="set-sec">
      <h2>Auf den ${inst === 'ios' ? 'Home-Bildschirm' : 'Startbildschirm'} holen</h2>
      <p class="muted">Dann öffnet sich der Kalender wie eine normale App.</p>
      <button class="btn primary" data-act="install">${inst === 'prompt' ? 'Jetzt installieren' : 'So geht’s'}</button>
    </section>` : ''}

    <section class="set-sec">
      <h2>Über die App</h2>
      <p class="muted small">Familienkalender, Version ${__BUILD__}${app.store.mode === 'demo' ? ', Demo-Modus' : ''}</p>
      <button class="btn ghost danger-text" data-act="leave">Familie auf diesem Gerät verlassen</button>
    </section>`;
}

function personSheet(app, person) {
  const isNew = !person;
  let color = person?.color || DEFAULT_PERSON_COLORS[app.activePersons.length % DEFAULT_PERSON_COLORS.length];
  const html = `<form class="sheet-body" novalidate>
    <h2>${isNew ? 'Person hinzufügen' : 'Person bearbeiten'}</h2>
    <label class="field"><span>Name</span><input name="name" value="${esc(person?.name || '')}" maxlength="30" autocomplete="off" autofocus></label>
    <div class="field"><span class="label">Farbe</span>
      <div class="swatches" data-part="colors">${COLORS.map((c) => `<button type="button" class="swatch${c === color ? ' on' : ''}" data-act="pc" data-v="${c}" style="--c:${c}" aria-label="Farbe ${c}" aria-pressed="${c === color}"></button>`).join('')}${customSwatch(color)}</div></div>
    <p class="form-error" role="alert" hidden></p>
    <div class="btn-row">
      <button type="button" class="btn ghost" data-sheet-close>Abbrechen</button>
      <button type="button" class="btn primary" data-act="psave">Speichern</button>
    </div>
    ${!isNew && app.activePersons.length > 1 ? '<button type="button" class="btn danger-outline wide" data-act="premove">Person entfernen</button>' : ''}
  </form>`;
  const personEntry = openSheet(html, {
    label: isNew ? 'Person hinzufügen' : 'Person bearbeiten',
    onAction: async (act, btn, entry) => {
      const form = entry.layer.querySelector('form');
      if (act === 'pc') {
        color = btn.dataset.v;
        form.querySelector('.swatch.custom')?.classList.remove('on');
        form.querySelectorAll('button.swatch').forEach((s) => {
          s.classList.toggle('on', s.dataset.v === color);
          s.setAttribute('aria-pressed', String(s.dataset.v === color));
        });
      } else if (act === 'psave') {
        const name = form.name.value.trim();
        if (!name) {
          const p = form.querySelector('.form-error');
          p.textContent = 'Bitte einen Namen eintragen.';
          p.hidden = false;
          return;
        }
        const data = isNew
          ? { name, color, order: app.persons.length, hidden: false }
          : { id: person.id, name, color };
        app.store.savePerson(app.code, data).catch(() => toast('Speichern hat nicht geklappt.'));
        closeSheet(entry);
        toast('Gespeichert');
      } else if (act === 'premove') {
        const ok = await choose(`${person.name} entfernen?`, 'Vorhandene Termine bleiben erhalten.', [{ label: 'Entfernen', value: true, kind: 'danger' }]);
        if (!ok) return;
        app.store.savePerson(app.code, { id: person.id, hidden: true }).catch(() => toast('Hat nicht geklappt.'));
        if (app.me === person.id) app.setMe(null);
        closeSheet(entry);
      }
    },
  });
  onCustomColor(personEntry.layer, (c) => {
    color = c;
    personEntry.layer.querySelectorAll('button.swatch').forEach((s) => {
      s.classList.remove('on');
      s.setAttribute('aria-pressed', 'false');
    });
  });
}

function renameSheet(app) {
  openSheet(`<form class="sheet-body" novalidate>
    <h2>Name der Familie</h2>
    <label class="field"><span>Name</span><input name="gname" value="${esc(app.group?.name || '')}" maxlength="40" autofocus></label>
    <div class="btn-row"><button type="button" class="btn ghost" data-sheet-close>Abbrechen</button>
    <button type="button" class="btn primary" data-act="gsave">Speichern</button></div></form>`, {
    label: 'Name der Familie',
    onAction: (act, btn, entry) => {
      if (act !== 'gsave') return;
      const name = entry.layer.querySelector('[name=gname]').value.trim();
      if (name) app.store.updateGroup(app.code, { name }).catch(() => toast('Hat nicht geklappt.'));
      closeSheet(entry);
    },
  });
}

export const settingsActions = {
  'set-me': (app, el) => { app.setMe(el.dataset.id || null); app.render(); },
  'push-enable': async (app) => {
    try {
      const r = await enablePush(app);
      if (r === 'on') toast('Erinnerungen sind an.');
      else if (r === 'denied') toast('Benachrichtigungen wurden blockiert.');
    } catch (e) {
      console.error(e);
      toast('Einschalten hat nicht geklappt. Bitte später noch einmal versuchen.');
    }
    app.render();
  },
  'push-test': () => testNotification().catch(() => toast('Test hat nicht geklappt.')),
  'share-link': (app) => shareLink(app.code, app.group?.name),
  'copy-link': (app) => copyLink(app.code),
  'person-edit': (app, el) => personSheet(app, app.persons.find((p) => p.id === el.dataset.id)),
  'person-add': (app) => personSheet(app, null),
  'all-color': async (app) => {
    const c = await pickColor('Farbe für Termine für alle', app.allColor);
    if (c) app.store.updateGroup(app.code, { allColor: c }).catch(() => toast('Hat nicht geklappt.'));
  },
  'rename-group': (app) => renameSheet(app),
  pref: (app, el) => app.setPrefs({ [el.dataset.key]: el.dataset.value }),
  'toggle-holidays': (app, el) => app.setPrefs({ holidays: el.checked }),
  install: (app) => promptInstall(app),
  'new-code': async (app) => {
    const ok = await choose('Neuen Code erzeugen?',
      'Der alte Einladungs-Link funktioniert danach auf keinem Handy mehr. Du schickst allen den neuen Link. Wer ihn einmal öffnet, ist wieder dabei, alle Termine bleiben erhalten.',
      [{ label: 'Neuen Code erzeugen', value: true, kind: 'danger' }]);
    if (!ok) return;
    if (app.store.mode === 'firebase' && !navigator.onLine) {
      toast('Dafür braucht das Handy Internet.');
      return;
    }
    const sheet = openSheet(`<div class="sheet-body center" aria-live="polite">
      <div class="spinner" aria-hidden="true"></div><p class="move-step">Umzug wird vorbereitet …</p></div>`, { label: 'Neuer Code' });
    try {
      await app.moveToNewCode((text) => {
        const el = $('.move-step', sheet.layer);
        if (el) el.textContent = text;
      });
      closeSheet(sheet);
    } catch (e) {
      console.error(e);
      closeSheet(sheet);
      toast('Das hat nicht geklappt. Der alte Link gilt weiter. Bitte mit Internet noch einmal versuchen.');
    }
  },
  leave: async (app) => {
    const ok = await choose('Familie auf diesem Gerät verlassen?', 'Die Termine bleiben für alle anderen erhalten. Mit dem Einladungs-Link kannst du jederzeit wieder beitreten.', [
      { label: 'Verlassen', value: true, kind: 'danger' },
    ]);
    if (ok) app.leave();
  },
};
