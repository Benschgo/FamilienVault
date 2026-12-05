// Erinnerungen per Push: Erlaubnis holen, Gerät anmelden, Nachrichten bei offener App anzeigen.
import { isIOS, isStandalone } from './ui.js';

const key = (app, suffix = '') => `fk.push.${app.code}${suffix}`;

function swReady(timeoutMs = 8000) {
  return Promise.race([
    navigator.serviceWorker.ready,
    new Promise((_, reject) => setTimeout(() => reject(new Error('Service Worker nicht bereit')), timeoutMs)),
  ]);
}

function platformName() {
  if (isIOS()) return 'ios';
  if (/android/i.test(navigator.userAgent)) return 'android';
  return 'desktop';
}

/** demo | ios-install | unsupported | denied | off | on */
export function pushState(app) {
  if (app.store.mode === 'demo') return 'demo';
  if (isIOS() && !isStandalone()) return 'ios-install';
  if (!('Notification' in window) || !('serviceWorker' in navigator) || !('PushManager' in window)) return 'unsupported';
  if (Notification.permission === 'denied') return 'denied';
  if (Notification.permission === 'granted' && localStorage.getItem(key(app)) === '1') return 'on';
  return 'off';
}

async function register(app, token) {
  await app.store.registerDevice(app.code, app.deviceId, {
    personId: app.me || null,
    token,
    platform: platformName(),
    updatedAt: Date.now(),
  });
  localStorage.setItem(key(app, '.sig'), `${token}|${app.me || ''}`);
}

export async function enablePush(app) {
  const state = pushState(app);
  if (state === 'demo' || state === 'ios-install' || state === 'unsupported') return state;
  // Safari verlangt die Abfrage direkt nach dem Antippen – deshalb kommt sie vor allem anderen
  const perm = await Notification.requestPermission();
  if (perm !== 'granted') return perm === 'denied' ? 'denied' : 'off';
  if (!(await app.store.pushSupported())) return 'unsupported';
  const reg = await swReady();
  const token = await app.store.getPushToken(reg);
  if (!token) throw new Error('Kein Push-Token erhalten');
  await register(app, token);
  localStorage.setItem(key(app), '1');
  return 'on';
}

/** Beim Start und bei Personenwechsel: Token prüfen und Gerät aktualisieren. */
export async function refreshPush(app, { force = false } = {}) {
  if (pushState(app) !== 'on') return;
  try {
    const reg = await swReady();
    const token = await app.store.getPushToken(reg);
    if (!token) return;
    const sig = `${token}|${app.me || ''}`;
    if (force || localStorage.getItem(key(app, '.sig')) !== sig) await register(app, token);
  } catch (e) {
    console.warn('Push aktualisieren fehlgeschlagen', e);
  }
}

export async function testNotification() {
  const reg = await swReady();
  await reg.showNotification('Familienkalender', {
    body: 'So sehen Erinnerungen aus. Alles klappt!',
    icon: 'icons/icon-192.png',
    badge: 'icons/badge-96.png',
    tag: 'test',
  });
}

export function listenForeground(app) {
  app.store.onForegroundMessage(async (data) => {
    try {
      const reg = await swReady();
      await reg.showNotification(data.title || 'Familienkalender', {
        body: data.body || '',
        tag: data.tag,
        icon: 'icons/icon-192.png',
        badge: 'icons/badge-96.png',
        data: { url: data.url || './' },
      });
    } catch (e) {
      console.warn(e);
    }
  });
}
