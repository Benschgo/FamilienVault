// Service Worker: App offline verfügbar machen und Erinnerungen anzeigen, auch wenn die App zu ist.
import { initializeApp } from 'firebase/app';
import { getMessaging, onBackgroundMessage } from 'firebase/messaging/sw';

/* global __BUILD__ */
const CACHE = `fk-${__BUILD__}`;
const SHELL = [
  './',
  'index.html',
  'app.js',
  'style.css',
  'config.js',
  'manifest.webmanifest',
  'icons/icon-192.png',
  'icons/badge-96.png',
  'fonts/atkinson-400.woff2',
  'fonts/atkinson-700.woff2',
];

try {
  importScripts('config.js');
} catch (e) {
  // ohne config.js läuft die App im Demo-Modus
}

const cfg = self.FK_CONFIG || {};
if (cfg.firebase && cfg.firebase.apiKey) {
  const app = initializeApp(cfg.firebase);
  const messaging = getMessaging(app);
  onBackgroundMessage(messaging, (payload) => {
    const d = payload.data || {};
    return self.registration.showNotification(d.title || 'Familienkalender', {
      body: d.body || '',
      tag: d.tag || undefined,
      icon: 'icons/icon-192.png',
      badge: 'icons/badge-96.png',
      data: { url: d.url || self.registration.scope },
    });
  });
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE)
      .then((c) => c.addAll(SHELL.map((u) => new Request(u, { cache: 'reload' }))))
      .catch(() => {})
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('fk-') && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

// Netz zuerst (damit Updates sofort ankommen), sonst aus dem Zwischenspeicher
self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    try {
      const res = await Promise.race([
        fetch(req),
        new Promise((_, reject) => setTimeout(() => reject(new Error('timeout')), 4000)),
      ]);
      if (res && res.ok && res.type === 'basic') cache.put(req, res.clone()).catch(() => {});
      return res;
    } catch {
      const hit = await cache.match(req, { ignoreSearch: true });
      if (hit) return hit;
      if (req.mode === 'navigate') {
        const shell = await cache.match('index.html');
        if (shell) return shell;
      }
      return Response.error();
    }
  })());
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const target = (event.notification.data && event.notification.data.url) || self.registration.scope;
  event.waitUntil((async () => {
    const all = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const c of all) {
      if (c.url.startsWith(self.registration.scope)) {
        await c.focus();
        return;
      }
    }
    await self.clients.openWindow(target);
  })());
});
