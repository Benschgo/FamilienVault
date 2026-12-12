// Erste Schritte: Familie anlegen, beitreten, „Wer bist du?“.
import { esc, icon, toast } from './ui.js';
import { generateCode, normalizeCode, DEFAULT_ALL_COLOR, DEFAULT_PERSON_COLORS, TZ } from '../shared/constants.js';
import { shareBlock, pickColor } from './share.js';

const LOGO = `<svg class="logo" viewBox="0 0 64 64" aria-hidden="true">
  <rect x="6" y="10" width="52" height="48" rx="9" fill="var(--surface)" stroke="var(--ink)" stroke-width="3"/>
  <path d="M6 22h52" stroke="var(--ink)" stroke-width="3"/>
  <path d="M20 5v10M44 5v10" stroke="var(--ink)" stroke-width="3.5" stroke-linecap="round"/>
  <rect x="14" y="30" width="22" height="6" rx="3" fill="#1E88E5"/>
  <rect x="14" y="40" width="30" height="6" rx="3" fill="#43A047"/>
  <rect x="14" y="50" width="16" height="5" rx="2.5" fill="var(--accent)"/>
</svg>`;

export function renderWelcome() {
  return `<div class="onboard">
    <div class="brand">${LOGO}<h1>Familienkalender</h1></div>
    <p class="lead">Ein Kalender für die ganze Familie. Alle sehen dieselben Termine, jeder auf dem eigenen Handy.</p>
    <div class="stack">
      <button class="btn primary big" data-act="start-join">Ich habe einen Einladungs-Link</button>
      <button class="btn ghost" data-act="start-create">Neue Familie anlegen</button>
    </div>
  </div>`;
}

export function renderJoin(app) {
  return `<form class="onboard" data-submit="join-submit" novalidate>
    <button type="button" class="link-btn back" data-act="back-welcome">${icon.left}Zurück</button>
    <h1>Familie beitreten</h1>
    <p class="lead">Füge den Einladungs-Link ein oder tippe den Code ab. Der Code hat 16 Zeichen.</p>
    <label class="field big"><span>Link oder Code</span>
      <input name="code" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="XXXX-XXXX-XXXX-XXXX" value="${esc(app.joinValue || '')}"></label>
    ${navigator.clipboard && navigator.clipboard.readText ? '<button type="button" class="btn soft" data-act="paste">Aus der Zwischenablage einfügen</button>' : ''}
    ${app.joinError ? `<p class="form-error" role="alert">${esc(app.joinError)}</p>` : ''}
    <button type="submit" class="btn primary big" data-act="join-submit">Beitreten</button>
  </form>`;
}

export function renderWho(app) {
  const persons = app.activePersons;
  return `<div class="onboard">
    <h1>Wer bist du?</h1>
    <p class="lead">Damit dieses Handy die richtigen Erinnerungen bekommt.</p>
    <div class="who-list">
      ${persons.map((p) => `<button class="who-btn" data-act="who-pick" data-id="${p.id}" style="--c:${p.color}"><i class="dot big"></i>${esc(p.name)}</button>`).join('')}
    </div>
    <button class="btn ghost" data-act="who-pick" data-id="">Ich schaue nur zu</button>
    <p class="muted small">Das kannst du später in den Einstellungen ändern.</p>
  </div>`;
}

function draft(app) {
  if (!app.createDraft) {
    app.createDraft = {
      name: 'Familie',
      allColor: DEFAULT_ALL_COLOR,
      persons: [
        { name: 'Mama', color: DEFAULT_PERSON_COLORS[0] },
        { name: 'Papa', color: DEFAULT_PERSON_COLORS[1] },
      ],
    };
  }
  return app.createDraft;
}

export function renderCreate(app) {
  const d = draft(app);
  return `<form class="onboard" data-submit="create-submit" novalidate>
    <button type="button" class="link-btn back" data-act="back-welcome">${icon.left}Zurück</button>
    <h1>Neue Familie</h1>
    <label class="field"><span>Name der Familie</span><input name="gname" data-draft="name" value="${esc(d.name)}" maxlength="40"></label>
    <div class="field"><span class="label">Wer macht mit?</span>
      <ul class="person-rows">
        ${d.persons.map((p, i) => `<li>
          <button type="button" class="color-dot" data-act="draft-color" data-i="${i}" style="--c:${p.color}" aria-label="Farbe für ${esc(p.name || 'Person')} ändern"></button>
          <input data-draft="person" data-i="${i}" value="${esc(p.name)}" placeholder="Name" maxlength="30" aria-label="Name">
          ${d.persons.length > 1 ? `<button type="button" class="icon-btn" data-act="draft-remove" data-i="${i}" aria-label="Entfernen">${icon.close}</button>` : ''}
        </li>`).join('')}
      </ul>
      <button type="button" class="btn soft" data-act="draft-add">Person hinzufügen</button>
    </div>
    <p class="muted">Tippe auf einen Farbpunkt, um die Farbe zu ändern. Termine für alle bekommen diese Farbe:
      <button type="button" class="color-dot inline" data-act="draft-allcolor" style="--c:${d.allColor}" aria-label="Farbe für alle ändern"></button></p>
    ${app.createError ? `<p class="form-error" role="alert">${esc(app.createError)}</p>` : ''}
    <button type="submit" class="btn primary big" data-act="create-submit">Familie anlegen</button>
  </form>`;
}

export function renderShare(app) {
  if (app.justMoved) {
    return `<div class="onboard">
    <h1>Der neue Link ist fertig</h1>
    <p class="lead">Der alte Link funktioniert nicht mehr. Schick diesen neuen Link an alle in der Familie. Wer ihn einmal öffnet, ist wieder dabei, alle Termine sind erhalten.</p>
    ${shareBlock(app.code)}
    <button class="btn primary big" data-act="share-done">Weiter</button>
  </div>`;
  }
  return `<div class="onboard">
    <h1>Fertig! Jetzt einladen</h1>
    <p class="lead">Schick diesen Link an alle, die mitmachen sollen, zum Beispiel per WhatsApp. Wer ihn öffnet, ist dabei. Schick ihn also nur an die Familie.</p>
    ${shareBlock(app.code)}
    <button class="btn primary big" data-act="share-done">Weiter</button>
  </div>`;
}

export function renderMoved() {
  return `<div class="onboard">
    <h1>Neuer Link nötig</h1>
    <p class="lead">Eure Familie hat einen neuen Code bekommen. Der alte Link funktioniert nicht mehr. Lass dir bitte den neuen Einladungs-Link schicken und öffne ihn. Alle Termine sind noch da.</p>
    <button class="btn primary big" data-act="start-join">Neuen Link eingeben</button>
  </div>`;
}

// Eingaben im Anlege-Formular mitschreiben, damit nichts verloren geht, wenn neu gezeichnet wird
document.addEventListener('input', (e) => {
  const el = e.target;
  if (!el.dataset || !el.dataset.draft) return;
  const app = window.__fkApp;
  if (!app || !app.createDraft) return;
  if (el.dataset.draft === 'name') app.createDraft.name = el.value;
  if (el.dataset.draft === 'person') app.createDraft.persons[Number(el.dataset.i)].name = el.value;
});

export const onboardingActions = {
  'start-join': (app) => app.go('join', { joinError: null }),
  'start-create': (app) => app.go('create', { createError: null }),
  'back-welcome': (app) => app.go('welcome'),
  paste: async (app) => {
    try {
      const text = await navigator.clipboard.readText();
      const input = document.querySelector('[name=code]');
      if (input) input.value = text.trim();
    } catch {
      toast('Einfügen nicht möglich. Bitte lange auf das Feld tippen und „Einfügen“ wählen.');
    }
  },
  'join-submit': async (app) => {
    const value = document.querySelector('[name=code]')?.value || '';
    app.joinValue = value;
    const code = normalizeCode(value);
    if (!code) {
      app.go('join', { joinError: 'Das ist kein gültiger Link oder Code. Der Code hat 16 Zeichen.' });
      return;
    }
    try {
      const status = await app.store.groupStatus(code);
      if (status === 'missing') {
        app.go('join', { joinError: 'Diese Familie wurde nicht gefunden. Bitte den Link oder Code prüfen.' });
        return;
      }
      if (status === 'closed') {
        app.go('join', { joinError: 'Dieser Link gilt nicht mehr, weil die Familie einen neuen Code bekommen hat. Bitte nach dem neuen Link fragen.' });
        return;
      }
    } catch {
      app.go('join', { joinError: 'Keine Verbindung. Bitte Internet prüfen und noch einmal versuchen.' });
      return;
    }
    app.joinValue = '';
    app.join(code);
  },
  'who-pick': (app, el) => {
    app.setMe(el.dataset.id || null);
    app.go('main');
  },
  'draft-add': (app) => {
    const d = draft(app);
    d.persons.push({ name: '', color: DEFAULT_PERSON_COLORS[d.persons.length % DEFAULT_PERSON_COLORS.length] });
    app.render();
    const inputs = document.querySelectorAll('[data-draft=person]');
    inputs[inputs.length - 1]?.focus();
  },
  'draft-remove': (app, el) => {
    draft(app).persons.splice(Number(el.dataset.i), 1);
    app.render();
  },
  'draft-color': async (app, el) => {
    const d = draft(app);
    const p = d.persons[Number(el.dataset.i)];
    const c = await pickColor(`Farbe für ${p.name || 'diese Person'}`, p.color);
    if (c) { p.color = c; app.render(); }
  },
  'draft-allcolor': async (app) => {
    const d = draft(app);
    const c = await pickColor('Farbe für Termine für alle', d.allColor);
    if (c) { d.allColor = c; app.render(); }
  },
  'create-submit': async (app) => {
    const d = draft(app);
    const persons = d.persons.map((p) => ({ ...p, name: p.name.trim() })).filter((p) => p.name);
    if (!persons.length) {
      app.go('create', { createError: 'Bitte mindestens eine Person eintragen.' });
      return;
    }
    const code = generateCode();
    try {
      await app.store.createGroup(code, { name: d.name.trim() || 'Familie', allColor: d.allColor, tz: TZ, persons });
    } catch (e) {
      console.error(e);
      app.go('create', {
        createError: e && e.code === 'permission-denied'
          ? 'Neue Familien anlegen ist gesperrt. Zum Mitmachen brauchst du einen Einladungs-Link.'
          : 'Anlegen hat nicht geklappt. Bitte Internet prüfen und noch einmal versuchen.',
      });
      return;
    }
    app.createDraft = null;
    app.code = code;
    localStorage.setItem('fk.code', code);
    app.go('share');
  },
  'share-done': (app) => {
    app.justMoved = false;
    app.view = 'month';
    app.join(app.code);
  },
};
