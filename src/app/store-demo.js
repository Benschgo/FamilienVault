// Demo-Speicher: gleiche Schnittstelle wie Firebase, aber nur im Browser dieses Geräts.
const KEY = 'fk.demo';

function load() {
  try { return JSON.parse(localStorage.getItem(KEY)) || { groups: {} }; } catch { return { groups: {} }; }
}

export function createDemoStore() {
  let data = load();
  const listeners = new Map();
  let counter = 0;

  const save = () => localStorage.setItem(KEY, JSON.stringify(data));
  const g = (code) => data.groups[code];
  const emit = (code) => {
    const grp = g(code);
    const l = listeners.get(code);
    if (!grp || !l) return;
    queueMicrotask(() => {
      l.onGroup({ ...grp.group });
      l.onPersons(Object.entries(grp.persons).map(([id, p]) => ({ id, ...p })));
      l.onEvents(Object.entries(grp.events).map(([id, e]) => ({ id, ...structuredClone(e) })));
    });
  };
  const newId = () => `d${Date.now().toString(36)}${(counter++).toString(36)}${Math.random().toString(36).slice(2, 6)}`;

  return {
    mode: 'demo',
    async init() {},
    async groupExists(code) { return Boolean(g(code)); },
    async createGroup(code, { name, allColor, tz, persons }) {
      const ps = {};
      persons.forEach((p, i) => { ps[newId()] = { name: p.name, color: p.color, order: i, hidden: false }; });
      data.groups[code] = { group: { name, allColor, tz, createdAt: Date.now() }, persons: ps, events: {} };
      save();
    },
    subscribe(code, handlers) {
      listeners.set(code, handlers);
      emit(code);
      return () => listeners.delete(code);
    },
    ensureEventsFrom() {},
    newId() { return newId(); },
    async saveEvent(code, ev) {
      const { id, ...rest } = ev;
      g(code).events[id] = rest;
      save(); emit(code);
    },
    async updateEvent(code, id, patch) {
      Object.assign(g(code).events[id], patch);
      save(); emit(code);
    },
    async addExdate(code, id, key, patch) {
      const e = g(code).events[id];
      Object.assign(e, patch);
      e.exdates = [...new Set([...(e.exdates || []), key])];
      save(); emit(code);
    },
    async deleteEvent(code, id) {
      delete g(code).events[id];
      save(); emit(code);
    },
    async savePerson(code, person) {
      const { id, ...rest } = person;
      const pid = id || newId();
      g(code).persons[pid] = { ...(g(code).persons[pid] || {}), ...rest };
      save(); emit(code);
      return pid;
    },
    async updateGroup(code, patch) {
      Object.assign(g(code).group, patch);
      save(); emit(code);
    },
    async registerDevice() {},
    async pushSupported() { return false; },
    async getPushToken() { return null; },
    onForegroundMessage() { return () => {}; },
  };
}
