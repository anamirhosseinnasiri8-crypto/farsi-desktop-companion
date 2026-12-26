// Modified in the Farsi Desktop Companion derivative (2026). See README and LICENSE.
'use strict';
const test = require('node:test'), assert = require('node:assert/strict'); const { createPlaces } = require('../src/route-places');
test('the quickest place is asked first, and what is old counts less', () => {
  let t = 1e6; const p = createPlaces({ names: ['a', 'b', 'c'], now: () => t }); assert.deepEqual(p.order(), ['a', 'b', 'c']); assert.ok(p.stale());
  p.told('a', 12000); p.told('b', 3000); assert.deepEqual(p.order(), ['b', 'c', 'a']); assert.ok(!p.stale());
  // One bad answer does not throw a quick place out at once, two do.
  p.told('b', 9000); assert.ok(p.expected('b') < 7000); p.told('b', 9000); assert.equal(p.best(), 'c');
  // "Nothing yet after 2 s" never makes a slow place better.
  p.told('a', 2000, { atLeast: true }); assert.equal(p.expected('a'), 12000);
  t += 13 * 60000; assert.ok(p.stale()); assert.deepEqual(p.order(), ['a', 'b', 'c']);
});
const ev = (x) => Buffer.from('data: ' + JSON.stringify(x) + '\n\n'); const text = (d) => ev({ type: 'response.output_text.delta', delta: d }); const nap = (ms) => new Promise((r) => setTimeout(r, ms));
test('a late answer is asked for at another place, and the quick place is taken from then on', async () => {
  delete require.cache[require.resolve('../src/persian-brain')]; const B = require('../src/persian-brain'); const [slow, quick] = B.places.ids(); const asked = [];
  const fetchFn = async (u, o) => { const id = o.headers.session_id; asked.push(id); o.onSend?.(); return { ok: true, body: (async function* () { yield ev({ type: 'response.in_progress' }); await nap(id === slow ? 900 : 20); yield text('{"do":[{"a":"done","say":"x"}]}'); })() }; };
  const how = { system: 's', user: 'u', key: 'k', double: false, fetchFn, lines: [[{ model: 'm', effort: 'high' }, 0], [{ model: 'm', effort: 'high' }, 150]] };
  const t0 = Date.now(); let a = await B.thinkLive(how); assert.equal((await a.next()).a, 'done'); a.close(); assert.ok(Date.now() - t0 < 600); assert.deepEqual(asked, [slow, quick]);
  asked.length = 0; a = await B.thinkLive(how); await a.next(); a.close(); assert.deepEqual(asked, [quick]);
  asked.length = 0; await B.think({ system: 's', user: 'u', key: 'k', double: false, fetchFn }); assert.deepEqual(asked, [quick]);
  // A name given from outside stays as it is.
  asked.length = 0; a = await B.thinkLive({ ...how, thread: 'mine' }); await a.next(); a.close(); assert.deepEqual(asked, ['mine']);
});
test('a tiny question finds the quick place, once in a while only', async () => {
  delete require.cache[require.resolve('../src/persian-brain')]; const B = require('../src/persian-brain'); const ids = B.places.ids(); let n = 0, now = 0, most = 0;
  const fetchFn = async (u, o) => { n++; most = Math.max(most, ++now); const id = o.headers.session_id; return { ok: true, body: (async function* () { try { await nap(id === ids[4] ? 20 : 250); yield text('{"ok":true'); await nap(id === ids[1] ? 0 : 160); yield text('}'); } finally { now--; } })() }; };
  await B.scout({ key: 'k', fetchFn }); assert.equal(n, 6); assert.ok(most <= 3); assert.equal(B.places.best(), ids[4]); assert.equal(B.places.order().at(-1), ids[1]);
  await B.scout({ key: 'k', fetchFn }); assert.equal(n, 6);
});
