// Einstieg der App: Zustand, Start, Navigation.
import { createFirebaseStore } from './store-firebase.js';
import { createDemoStore } from './store-demo.js';
import { normalizeCode, generateCode, TZ, DEFAULT_ALL_COLOR, OLD_DEFAULT_ALL_COLOR } from '../shared/constants.js';
import { todayKey, addDays } from '../shared/dates.js';
import { esc, toast, sheetOpen, $, icon } from './ui.js';
import { renderMonth, renderUpcoming, monthGridRange } from './calendar.js';
import { renderSettings } from './settings.js';
import { renderWelcome, renderWho, renderJoin, renderCreate, renderShare, renderMoved } from './onboarding.js';
import { openEditor, openDetail } from './editor.js';
import { refreshPush, listenForeground } from './push.js';
import { initInstall, installState } from './install.js';
import { handleAction, installBannerDismissed } from './actions.js';

const LS = {
  code: 'fk.code',
  device: 'fk.device',
  prefs: 'fk.prefs',
  me: (code) => `fk.me.${code}`,
};

function readPrefs() {
  try { return { theme: 'auto', size: 'l', holidays: true, ...JSON.parse(localStorage.getItem(LS.prefs) || '{}') }; } catch { return { theme: 'auto', size: 'l', holidays: true }; }
}

function deviceId() {
  let id = localStorage.getItem(LS.device);
  if (!id) {
    id = Array.from(crypto.getRandomValues(new Uint8Array(12)), (b) => b.toString(16).padStart(2, '0')).join('');
    localStorage.setItem(LS.device, id);
  }
  return id;
}

const config = self.FK_CONFIG || {};
const hasFirebase = Boolean(config.firebase && config.firebase.apiKey);

const today = todayKey(TZ);

export const app = window.__fkApp = {
  store: hasFirebase ? createFirebaseStore(config) : createDemoStore(),
  config,
  deviceId: deviceId(),
  code: null,
  me: null,
  group: null,
  persons: [],
  events: [],
  loaded: { group: false, persons: false, events: false },
  view: 'month',
  month: today.slice(0, 7),
  selected: today,
  filter: null,
  prefs: readPrefs(),
  unsubscribe: null,
  screen: 'loading', // loading | welcome | join | who | main | error

  get personsById() {
    return new Map(this.persons.map((p) => [p.id, p]));
  },
  get activePersons() {
    return this.persons.filter((p) => !p.hidden).sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
  },
  get allColor() {
    return this.group?.allColor || DEFAULT_ALL_COLOR;
  },
  today() {
    return todayKey(TZ);
  },

  setPrefs(patch) {
    this.prefs = { ...this.prefs, ...patch };
    localStorage.setItem(LS.prefs, JSON.stringify(this.prefs));
    applyPrefs();
    this.render();
  },

  setMe(personId) {
    this.me = personId;
    localStorage.setItem(LS.me(this.code), personId || '');
    refreshPush(this, { force: true });
  },

  async join(code) {
    localStorage.setItem(LS.code, code);
    this.code = code;
    // Waren Erinnerungen auf diesem Gerät schon einmal an (z. B. vor einem Code-Umzug), bleiben sie an
    const pushWasOn = Object.keys(localStorage).some((k) => /^fk\.push\.[0-9A-Z]{16}$/.test(k) && localStorage.getItem(k) === '1');
    if (pushWasOn && 'Notification' in window && Notification.permission === 'granted') localStorage.setItem(`fk.push.${code}`, '1');
    const stored = localStorage.getItem(LS.me(code));
    this.me = stored === null ? undefined : stored || null;
    startSync();
  },

  /** Familie auf einen neuen Code umziehen (alter Link wird gesperrt). */
  async moveToNewCode(onStep) {
    const oldCode = this.code;
    const newCode = generateCode();
    this.moving = true;
    try {
      await this.store.moveGroup(oldCode, newCode, onStep);
    } finally {
      this.moving = false;
    }
    if (this.unsubscribe) this.unsubscribe();
    localStorage.setItem(LS.me(newCode), this.me || '');
    if (localStorage.getItem(`fk.push.${oldCode}`) === '1') localStorage.setItem(`fk.push.${newCode}`, '1');
    localStorage.removeItem(LS.me(oldCode));
    localStorage.removeItem(`fk.push.${oldCode}`);
    localStorage.removeItem(`fk.push.${oldCode}.sig`);
    localStorage.setItem(LS.code, newCode);
    this.code = newCode;
    this.go('share', { justMoved: true });
  },

  leave() {
    if (this.unsubscribe) this.unsubscribe();
    // Dieses Gerät bekommt danach keine Erinnerungen mehr
    this.store.registerDevice(this.code, this.deviceId, { token: null, personId: null, updatedAt: Date.now() }).catch(() => {});
    localStorage.removeItem(`fk.push.${this.code}`);
    localStorage.removeItem(LS.code);
    this.code = null;
    this.group = null;
    this.persons = [];
    this.events = [];
    this.loaded = { group: false, persons: false, events: false };
    this.go('welcome');
  },

  go(screen, extra = {}) {
    const changed = this.screen !== screen;
    this.screen = screen;
    Object.assign(this, extra);
    this.render();
    if (changed) window.scrollTo(0, 0);
  },

  setView(view) {
    this.view = view;
    this.render();
    window.scrollTo(0, 0);
  },

  showMonth(month) {
    this.month = month;
    const range = monthGridRange(month);
    this.store.ensureEventsFrom(range.start);
    this.render();
  },

  select(key) {
    this.selected = key;
    if (key.slice(0, 7) !== this.month) this.showMonth(key.slice(0, 7));
    else this.render();
  },

  addEvent(date) {
    openEditor(this, { date: date || this.selected });
  },

  openEvent(id, occ) {
    const ev = this.events.find((e) => e.id === id);
    if (ev) openDetail(this, ev, occ);
  },

  render() {
    render();
  },
};

function applyPrefs() {
  const root = document.documentElement;
  root.dataset.theme = app.prefs.theme;
  root.dataset.size = app.prefs.size;
  const dark = app.prefs.theme === 'dark' || (app.prefs.theme === 'auto' && matchMedia('(prefers-color-scheme: dark)').matches);
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', dark ? '#14171f' : '#f4f6f9');
}

function startSync() {
  if (app.unsubscribe) app.unsubscribe();
  app.loaded = { group: false, persons: false, events: false };
  app.go('loading');
  const range = monthGridRange(app.month);
  app.store.ensureEventsFrom(addDays(range.start, -62));
  app.unsubscribe = app.store.subscribe(app.code, {
    onGroup: (g) => {
      app.loaded.group = true;
      if (!g) {
        if (app.unsubscribe) app.unsubscribe();
        localStorage.removeItem(LS.code);
        app.go('join', { joinError: 'Diese Familie wurde nicht gefunden. Bitte den Link oder Code prüfen.' });
        return;
      }
      if (g.closed || g.movedAway) {
        if (app.moving) return; // dieses Gerät zieht gerade selbst um
        if (app.unsubscribe) app.unsubscribe();
        localStorage.removeItem(LS.code);
        app.go('moved');
        return;
      }
      app.group = g;
      migrateGroup(g);
      afterLoad();
    },
    onPersons: (list) => { app.persons = list; app.loaded.persons = true; afterLoad(); },
    onEvents: (list) => { app.events = list; app.loaded.events = true; afterLoad(); },
    onError: (e) => {
      console.error(e);
      toast('Verbindung zur Datenbank fehlgeschlagen. Die App versucht es weiter.');
    },
  });
}

/** Einmalige Umstellungen an der Familie (läuft auf dem ersten Gerät, das die neue Version öffnet). */
const migrated = new Set();
function migrateGroup(g) {
  if (migrated.has(app.code) || g.allColorV >= 2) return;
  migrated.add(app.code);
  const patch = { allColorV: 2 };
  // Standardfarbe für „Termine für alle“: Lila → Rot (eine selbst gewählte Farbe bleibt)
  if (!g.allColor || g.allColor.toUpperCase() === OLD_DEFAULT_ALL_COLOR) patch.allColor = DEFAULT_ALL_COLOR;
  app.store.updateGroup(app.code, patch).catch((e) => console.warn('Umstellung', e));
}

/** Nach einem Code-Umzug: dieselbe Person wie vorher automatisch wählen. */
function rememberedPerson() {
  const ids = new Set(app.persons.filter((p) => !p.hidden).map((p) => p.id));
  for (const k of Object.keys(localStorage)) {
    if (!k.startsWith('fk.me.')) continue;
    const id = localStorage.getItem(k);
    if (id && ids.has(id)) return id;
  }
  return null;
}

let pushCheckedFor = null;
function afterLoad() {
  if (!app.loaded.group || !app.loaded.persons) return;
  if (app.screen === 'loading' || app.screen === 'join') {
    if (app.me === undefined) {
      const known = rememberedPerson();
      if (known) {
        app.me = known;
        localStorage.setItem(LS.me(app.code), known);
      }
    }
    app.screen = app.me === undefined ? 'who' : 'main';
  }
  if (pushCheckedFor !== app.code) {
    pushCheckedFor = app.code;
    refreshPush(app);
  }
  app.render();
}

function navButton(view, label, iconHtml) {
  const active = app.view === view;
  return `<button class="tab${active ? ' active' : ''}" data-act="view" data-view="${view}" ${active ? 'aria-current="page"' : ''}>${iconHtml}<span>${label}</span></button>`;
}

function renderMain() {
  let body;
  if (app.view === 'upcoming') body = renderUpcoming(app);
  else if (app.view === 'settings') body = renderSettings(app);
  else body = renderMonth(app);
  const demo = app.store.mode === 'demo'
    ? '<div class="banner demo">Demo-Modus: Termine bleiben nur auf diesem Gerät, bis Firebase eingerichtet ist.</div>'
    : '';
  const inst = installState();
  const installBanner = inst !== 'installed' && !installBannerDismissed() && app.view !== 'settings'
    ? `<div class="banner install"><span>Tipp: Hol dir den Kalender als App auf den ${inst === 'ios' ? 'Home-Bildschirm' : 'Startbildschirm'}.</span>
        <button class="btn small primary" data-act="install-banner">${inst === 'prompt' ? 'Installieren' : 'So geht’s'}</button>
        <button class="icon-btn" data-act="install-dismiss" aria-label="Tipp ausblenden">${icon.close}</button></div>`
    : '';
  return `${demo}${installBanner}
    <main id="main" class="view-${app.view}">${body}</main>
    ${app.view !== 'settings' ? `<button class="fab" data-act="add" aria-label="Termin eintragen">${icon.plus}</button>` : ''}
    <nav class="tabs" aria-label="Bereiche">
      ${navButton('month', 'Kalender', icon.calendar)}
      ${navButton('upcoming', 'Demnächst', icon.list)}
      ${navButton('settings', 'Einstellungen', icon.settings)}
    </nav>`;
}

function render() {
  const root = $('#app');
  switch (app.screen) {
    case 'welcome': root.innerHTML = renderWelcome(app); break;
    case 'join': root.innerHTML = renderJoin(app); break;
    case 'who': root.innerHTML = renderWho(app); break;
    case 'create': root.innerHTML = renderCreate(app); break;
    case 'share': root.innerHTML = renderShare(app); break;
    case 'moved': root.innerHTML = renderMoved(app); break;
    case 'main': root.innerHTML = renderMain(); break;
    case 'error':
      root.innerHTML = `<div class="center-screen"><h1>Familienkalender</h1><p>${esc(app.errorText)}</p><button class="btn primary" data-act="reload">Neu laden</button></div>`;
      break;
    default:
      root.innerHTML = '<div class="center-screen"><div class="spinner" aria-label="Lädt"></div></div>';
  }
}

// Klicks in der Hauptansicht (Blätter haben eigene Handler)
document.addEventListener('click', (e) => {
  if (e.target.closest('.sheet-layer')) return;
  const el = e.target.closest('[data-act]');
  if (el) handleAction(app, el.dataset.act, el, e);
});
document.addEventListener('submit', (e) => {
  if (e.target.closest('.sheet-layer')) return;
  e.preventDefault();
  const el = e.target.querySelector('[data-act][type="submit"]') || e.target;
  handleAction(app, e.target.dataset.submit, el, e);
});

// Wischen zwischen Monaten in der Monatsansicht
let touchX = null;
let touchY = null;
document.addEventListener('touchstart', (e) => {
  if (!e.target.closest('.month-grid')) { touchX = null; return; }
  touchX = e.touches[0].clientX; touchY = e.touches[0].clientY;
}, { passive: true });
document.addEventListener('touchend', (e) => {
  if (touchX === null) return;
  const dx = e.changedTouches[0].clientX - touchX;
  const dy = e.changedTouches[0].clientY - touchY;
  touchX = null;
  if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.5) handleAction(app, dx < 0 ? 'next-month' : 'prev-month');
}, { passive: true });

matchMedia('(prefers-color-scheme: dark)').addEventListener('change', applyPrefs);

// Mitternacht / Rückkehr in die App: „Heute“ aktualisieren
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible' && app.screen === 'main' && !sheetOpen()) app.render();
});

function registerServiceWorker() {
  if (!('serviceWorker' in navigator)) return;
  navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).catch((e) => console.warn('SW', e));
  let reloading = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (reloading) return;
    const hadController = sessionStorage.getItem('fk.hadController');
    if (!hadController) return;
    const reload = () => { reloading = true; location.reload(); };
    if (!sheetOpen()) reload();
    else document.addEventListener('fk:sheets-closed', reload, { once: true });
  });
  if (navigator.serviceWorker.controller) sessionStorage.setItem('fk.hadController', '1');
}

function initErrorText(e) {
  const code = (e && e.code) || '';
  if (code === 'auth/admin-restricted-operation' || code === 'auth/operation-not-allowed') {
    return 'Die anonyme Anmeldung ist in Firebase noch nicht eingeschaltet (Anleitung, Schritt 4). Danach neu laden.';
  }
  if (code === 'auth/network-request-failed' || !navigator.onLine) {
    return 'Keine Internetverbindung. Bitte Internet prüfen und neu laden.';
  }
  if (code === 'auth/api-key-not-valid' || code === 'auth/invalid-api-key') {
    return 'Die Firebase-Werte in config.js stimmen nicht. Bitte prüfen.';
  }
  return `Die App konnte keine Verbindung herstellen. Bitte Internet prüfen und neu laden.${code ? ` (Fehler: ${code})` : ''}`;
}

async function boot() {
  applyPrefs();
  registerServiceWorker();
  initInstall(app);
  try {
    await app.store.init();
  } catch (e) {
    console.error(e);
    app.go('error', { errorText: initErrorText(e) });
    return;
  }
  listenForeground(app);

  const fromUrl = normalizeCode(location.hash);
  if (fromUrl) history.replaceState(null, '', location.pathname + location.search);
  const code = fromUrl || localStorage.getItem(LS.code);
  if (!code) {
    app.go('welcome');
    return;
  }
  if (fromUrl && fromUrl !== localStorage.getItem(LS.code)) {
    try {
      const status = await app.store.groupStatus(fromUrl);
      if (status === 'missing') {
        app.go('join', { joinError: 'Diese Familie wurde nicht gefunden. Bitte den Link oder Code prüfen.' });
        return;
      }
      if (status === 'closed') {
        app.go('moved');
        return;
      }
    } catch {
      // offline: trotzdem beitreten, die Prüfung passiert beim Synchronisieren
    }
  }
  app.join(code);
}

boot();
