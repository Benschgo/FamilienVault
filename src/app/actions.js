// Klick-Aktionen der Hauptansicht (data-act="…").
import { shiftMonth } from './calendar.js';
import { settingsActions } from './settings.js';
import { onboardingActions } from './onboarding.js';
import { promptInstall } from './install.js';

const LS_INSTALL_DISMISSED = 'fk.installDismissed';

const coreActions = {
  view: (app, el) => app.setView(el.dataset.view),
  add: (app, el) => app.addEvent(el.dataset.date),
  day: (app, el) => app.select(el.dataset.key),
  'prev-month': (app) => moveMonth(app, -1),
  'next-month': (app) => moveMonth(app, 1),
  today: (app) => {
    app.selected = app.today();
    app.showMonth(app.selected.slice(0, 7));
  },
  filter: (app, el) => {
    app.filter = el.dataset.id || null;
    app.render();
  },
  open: (app, el) => app.openEvent(el.dataset.id, el.dataset.occ),
  reload: () => location.reload(),
  'install-banner': (app) => promptInstall(app),
  'install-dismiss': (app) => {
    localStorage.setItem(LS_INSTALL_DISMISSED, '1');
    app.render();
  },
};

function moveMonth(app, delta) {
  const month = shiftMonth(app.month, delta);
  const today = app.today();
  app.selected = today.slice(0, 7) === month ? today : `${month}-01`;
  app.showMonth(month);
}

const all = { ...coreActions, ...settingsActions, ...onboardingActions };

export function handleAction(app, act, el, event) {
  const fn = all[act];
  if (!fn) return;
  if (event && el && el.tagName === 'BUTTON' && el.type === 'submit') event.preventDefault();
  fn(app, el, event);
}

export function installBannerDismissed() {
  return localStorage.getItem(LS_INSTALL_DISMISSED) === '1';
}
