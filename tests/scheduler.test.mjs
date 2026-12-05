import { test } from 'node:test';
import assert from 'node:assert/strict';
import { planEvent, targetDevices, buildMessage, processGroup, MAX_LATE_MS } from '../scheduler/plan.mjs';

const TZ = 'Europe/Berlin';
const at = (s) => Date.parse(s);

const ev = {
  id: 'e1', title: 'Zahnarzt', date: '2026-12-10', endDate: '2026-12-10', allDay: false, start: '14:00',
  repeat: { freq: 'none' }, reminders: [30], persons: ['mama'], location: 'Praxis',
};

test('due reminder is planned once and next time moves on', () => {
  const now = at('2026-12-10T12:33:00Z'); // Erinnerung war 12:30Z
  const p = planEvent({ ...ev, reminderCursor: at('2026-12-01T00:00:00Z') }, now, TZ);
  assert.equal(p.sends.length, 1);
  assert.equal(p.sends[0].kind, 'reminder');
  assert.equal(p.update.nextReminderAt, null);
  assert.equal(p.update.reminderCursor, now);
  // zweiter Lauf direkt danach: nichts mehr
  const p2 = planEvent({ ...ev, ...p.update }, now + 5 * 60000, TZ);
  assert.equal(p2.sends.length, 0);
});

test('reminders older than 3 hours are dropped', () => {
  const now = at('2026-12-10T12:30:00Z') + MAX_LATE_MS + 60000;
  const p = planEvent({ ...ev, reminderCursor: at('2026-12-01T00:00:00Z') }, now, TZ);
  assert.equal(p.sends.length, 0);
});

test('new-event notice skips the creator', () => {
  const evAll = { ...ev, persons: [], pendingNotice: { personId: 'papa', deviceId: 'd2' } };
  const now = at('2026-12-05T20:00:00Z');
  const p = planEvent({ ...evAll, reminderCursor: now - 1000 }, now, TZ);
  assert.equal(p.sends[0].kind, 'new');
  assert.equal(p.update.pendingNotice, null);
  const devices = [
    { id: 'd1', personId: 'mama', token: 't1' },
    { id: 'd2', personId: 'papa', token: 't2' },
    { id: 'd3', personId: 'papa', token: 't3' },
    { id: 'd4', personId: null, token: null },
  ];
  assert.deepEqual(targetDevices(devices, evAll, p.sends[0]).map((d) => d.id), ['d1']);
  // Erinnerung für nur Mama
  assert.deepEqual(targetDevices(devices, ev, { kind: 'reminder' }).map((d) => d.id), ['d1']);
  const persons = new Map([['papa', { name: 'Papa' }], ['mama', { name: 'Mama' }]]);
  const msg = buildMessage(p.sends[0], evAll, persons, TZ, now);
  assert.equal(msg.title, 'Neuer Termin von Papa');
  assert.equal(msg.body, 'Do, 10.12., 14:00 Uhr – Zahnarzt');
});

function fakeGroup({ events, devices, persons }) {
  const deleted = [];
  const updates = [];
  const mkDoc = (coll, d) => ({
    id: d.id, data: () => { const { id, ...rest } = d; return rest; }, updateTime: 'T',
    ref: {
      update: async (data, pre) => { updates.push({ coll, id: d.id, data, pre }); },
      delete: async () => { deleted.push(d.id); },
    },
  });
  const coll = (name, rows) => ({
    get: async () => ({ empty: !rows.length, docs: rows.map((r) => mkDoc(name, r)), size: rows.length }),
    where: (f, op, v) => ({
      get: async () => {
        const hit = rows.filter((r) => Number.isFinite(r[f]) && r[f] <= v);
        return { empty: !hit.length, docs: hit.map((r) => mkDoc(name, r)) };
      },
    }),
  });
  const groupRef = { collection: (n) => coll(n, { events, devices, persons }[n]) };
  return { groupRef, deleted, updates };
}

test('processGroup sends, removes dead tokens, updates with precondition', async () => {
  const now = at('2026-12-10T12:33:00Z');
  const g = fakeGroup({
    events: [
      { ...ev, nextReminderAt: at('2026-12-10T12:30:00Z'), reminderCursor: at('2026-12-01T00:00:00Z') },
      { ...ev, id: 'later', nextReminderAt: at('2026-12-20T12:30:00Z') },
    ],
    devices: [
      { id: 'd1', personId: 'mama', token: 'good' },
      { id: 'd2', personId: 'mama', token: 'dead' },
    ],
    persons: [{ id: 'mama', name: 'Mama' }],
  });
  const sent = [];
  const messaging = {
    sendEachForMulticast: async (m) => {
      sent.push(m);
      return { responses: m.tokens.map((t) => (t === 'dead'
        ? { success: false, error: { code: 'messaging/registration-token-not-registered' } }
        : { success: true })) };
    },
  };
  const r = await processGroup({ groupRef: g.groupRef, groupData: { tz: TZ }, messaging, nowMs: now, appUrl: 'https://x/' });
  assert.equal(r.due, 1);
  assert.equal(r.sent, 1);
  assert.equal(r.removedDevices, 1);
  assert.deepEqual(g.deleted, ['d2']);
  assert.equal(sent[0].data.title, 'Zahnarzt');
  assert.equal(sent[0].data.body, 'Heute um 14:00 Uhr · Praxis · für Mama');
  assert.equal(g.updates.length, 1);
  assert.deepEqual(g.updates[0].pre, { lastUpdateTime: 'T' });
});
