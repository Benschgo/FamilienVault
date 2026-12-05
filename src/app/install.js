// „Zum Startbildschirm hinzufügen“: Knopf auf Android, Anleitung auf dem iPhone.
import { isIOS, isStandalone, openSheet, toast, esc } from './ui.js';

let deferred = null;

export function initInstall(app) {
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferred = e;
    if (app.screen === 'main') app.render();
  });
  window.addEventListener('appinstalled', () => {
    deferred = null;
    toast('Der Kalender ist jetzt auf dem Startbildschirm.');
    if (app.screen === 'main') app.render();
  });
}

/** installed | prompt | ios | manual */
export function installState() {
  if (isStandalone()) return 'installed';
  if (deferred) return 'prompt';
  if (isIOS()) return 'ios';
  return 'manual';
}

export async function promptInstall(app) {
  if (deferred) {
    deferred.prompt();
    await deferred.userChoice.catch(() => null);
    deferred = null;
    app.render();
    return;
  }
  showInstallHelp();
}

export function showInstallHelp() {
  const ios = isIOS();
  const steps = ios
    ? [
      'Diese Seite in <b>Safari</b> öffnen (nicht in WhatsApp oder einer anderen App).',
      'Unten auf das Teilen-Symbol tippen (Quadrat mit Pfeil nach oben).',
      'Nach unten scrollen und <b>„Zum Home-Bildschirm“</b> wählen, dann <b>„Hinzufügen“</b>.',
      'Den Kalender ab jetzt über das neue Symbol auf dem Home-Bildschirm öffnen.',
    ]
    : [
      'Diese Seite in <b>Chrome</b> öffnen (nicht in WhatsApp).',
      'Oben rechts auf die drei Punkte <b>⋮</b> tippen.',
      'Auf <b>„Zum Startbildschirm hinzufügen“</b> oder <b>„App installieren“</b> tippen und bestätigen.',
      'Im Samsung-Browser: unten auf <b>≡</b>, dann <b>„Seite hinzufügen zu“</b> → <b>„Startbildschirm“</b>.',
    ];
  openSheet(`<div class="sheet-body">
    <h2>Auf den ${ios ? 'Home-Bildschirm' : 'Startbildschirm'} holen</h2>
    <ol class="steps">${steps.map((s) => `<li>${s}</li>`).join('')}</ol>
    ${ios ? `<p class="hint">Wichtig: Nach dem Hinzufügen fragt der Kalender einmal nach dem Einladungs-Link. Den Link also vorher kopieren.</p>` : ''}
    <button class="btn primary wide" data-sheet-close>${esc('Verstanden')}</button>
  </div>`, { label: 'Installieren' });
}
