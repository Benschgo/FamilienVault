// Speicher über Firebase Firestore: live synchronisiert, offline zwischengespeichert.
import { initializeApp } from 'firebase/app';
import { initializeAuth, indexedDBLocalPersistence, browserLocalPersistence, signInAnonymously } from 'firebase/auth';
import {
  initializeFirestore, persistentLocalCache, persistentMultipleTabManager, memoryLocalCache,
  doc, getDoc, setDoc, updateDoc, deleteDoc, collection, query, where, onSnapshot, writeBatch, arrayUnion,
} from 'firebase/firestore';
import { getMessaging, getToken, isSupported, onMessage } from 'firebase/messaging';

export function createFirebaseStore(config) {
  let app;
  let db;
  let auth;
  let eventsCutoff = null;
  let resubscribeEvents = null;

  const groupDoc = (code) => doc(db, 'groups', code);
  const sub = (code, name) => collection(db, 'groups', code, name);

  return {
    mode: 'firebase',

    async init() {
      app = initializeApp(config.firebase);
      auth = initializeAuth(app, { persistence: [indexedDBLocalPersistence, browserLocalPersistence] });
      try {
        db = initializeFirestore(app, {
          localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }),
          ignoreUndefinedProperties: true,
        });
      } catch {
        db = initializeFirestore(app, { localCache: memoryLocalCache(), ignoreUndefinedProperties: true });
      }
      await auth.authStateReady();
      if (!auth.currentUser) await signInAnonymously(auth);
    },

    async groupExists(code) {
      const snap = await getDoc(groupDoc(code));
      return snap.exists();
    },

    async createGroup(code, { name, allColor, tz, persons }) {
      const batch = writeBatch(db);
      batch.set(groupDoc(code), { name, allColor, tz, createdAt: Date.now() });
      persons.forEach((p, i) => {
        const ref = doc(sub(code, 'persons'));
        batch.set(ref, { name: p.name, color: p.color, order: i, hidden: false });
      });
      await batch.commit();
    },

    subscribe(code, { onGroup, onPersons, onEvents, onError }) {
      const unsubs = [];
      unsubs.push(onSnapshot(groupDoc(code), (s) => onGroup(s.exists() ? s.data() : null), onError));
      unsubs.push(onSnapshot(sub(code, 'persons'), (s) => {
        onPersons(s.docs.map((d) => ({ id: d.id, ...d.data() })));
      }, onError));
      let unsubEvents = null;
      resubscribeEvents = () => {
        if (unsubEvents) unsubEvents();
        const q = query(sub(code, 'events'), where('untilKey', '>=', eventsCutoff));
        unsubEvents = onSnapshot(q, (s) => onEvents(s.docs.map((d) => ({ id: d.id, ...d.data() }))), onError);
      };
      resubscribeEvents();
      return () => {
        unsubs.forEach((u) => u());
        if (unsubEvents) unsubEvents();
        unsubEvents = null;
        resubscribeEvents = null;
      };
    },

    /** Termine ab diesem Tag laden (wird beim Zurückblättern erweitert). */
    ensureEventsFrom(key) {
      if (eventsCutoff === null || key < eventsCutoff) {
        eventsCutoff = key;
        if (resubscribeEvents) resubscribeEvents();
      }
    },

    newId(code) {
      return doc(sub(code, 'events')).id;
    },

    saveEvent(code, ev) {
      const { id, ...data } = ev;
      return setDoc(doc(db, 'groups', code, 'events', id), data);
    },

    updateEvent(code, id, patch) {
      return updateDoc(doc(db, 'groups', code, 'events', id), patch);
    },

    addExdate(code, id, key, patch) {
      return updateDoc(doc(db, 'groups', code, 'events', id), { ...patch, exdates: arrayUnion(key) });
    },

    deleteEvent(code, id) {
      return deleteDoc(doc(db, 'groups', code, 'events', id));
    },

    savePerson(code, person) {
      const { id, ...data } = person;
      const ref = id ? doc(db, 'groups', code, 'persons', id) : doc(sub(code, 'persons'));
      return setDoc(ref, data, { merge: true }).then(() => ref.id);
    },

    updateGroup(code, patch) {
      return updateDoc(groupDoc(code), patch);
    },

    registerDevice(code, deviceId, data) {
      return setDoc(doc(db, 'groups', code, 'devices', deviceId), data, { merge: true });
    },

    // --- Push ---
    async pushSupported() {
      try { return await isSupported(); } catch { return false; }
    },

    async getPushToken(registration) {
      const messaging = getMessaging(app);
      return getToken(messaging, { vapidKey: config.vapidKey, serviceWorkerRegistration: registration });
    },

    onForegroundMessage(cb) {
      try {
        const messaging = getMessaging(app);
        return onMessage(messaging, (payload) => cb(payload.data || {}));
      } catch {
        return () => {};
      }
    },
  };
}
