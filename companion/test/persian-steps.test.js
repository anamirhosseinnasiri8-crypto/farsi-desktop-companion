// Modified in the Farsi Desktop Companion derivative (2026). See README and LICENSE.
'use strict';
// The multi-step helper (src/steps): the loop, what it asks first, what it never does.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs'), os = require('os'), path = require('path');
const G = require('../src/steps/guard');
const { createStepsAgent, replyOf, mainBox, onlyLooking, listControls } = require('../src/steps/agent');
const F = require('../src/steps/files');

// A pretend PC: one window with controls, a clock that runs as fast as it is asked to.
function rig({ replies, title = 'ChatGPT', process = 'chatapp', controls, page = () => '', answer = 'نه', esc = () => false, held = () => '', files = {}, quick = null, takes = 0, apps = [], shot = null }) {
  let t = 1e6; const did = [], asked = [], seen = []; const c = controls || [{ id: 1, type: 'Edit', name: 'Message', editable: true, rect: [0, 0, 500, 40] }];
  const side = { request: async (op, p = {}) => {
    if (op === 'windows') return { ok: true, front: 5, windows: [{ hwnd: 5, title, process }] };
    if (op === 'look') return { ok: true, title, texts: 1, controls: c.slice() };
    if (op === 'value') return { ok: true, value: held(did) };
    if (op === 'text') return { ok: true, text: page(did) };
    if (op === 'tabs') return { ok: true, tabs: [] };
    if (op === 'esc') return { ok: true, hit: esc(did) };
    if (op === 'shot') return shot || { ok: false };
    if (op === 'point') { did.push(['point', p.x + ',' + p.y]); return { ok: true }; }
    if (op !== 'front') did.push([op, p.text || p.on || p.keys]);
    return { ok: true };
  } };
  const agent = createStepsAgent({ side, quick, apps: () => apps, think: async ({ user }) => { seen.push(user); t += takes; return replies.shift() || { do: [{ a: 'done', say: 'end' }] }; }, openApp: async () => {}, openUrl: async (u) => did.push(['url', u]), files: { findFiles: async () => ({ files: [], searched: 0 }), readFile: async () => ({ ok: true, name: 'n.md', text: 'متن بلند' }), ...files },
    ask: async (q) => { asked.push(q); return answer; }, now: () => t, sleep: async (ms) => { t += ms; } });
  return { agent, did, asked, seen };
}

test('a note goes in by name, and a chat assistant gets it without a question', async () => {
  const r = rig({ replies: [{ do: [{ a: 'file', path: 'x', as: 'n' }, { a: 'type', text: 'بخون: {{n}}', enter: true }, { a: 'answer', as: 'a' }, { a: 'done', say: 'شد', show: 'a' }] }], page: (did) => (did.length ? 'بخون: متن بلند\nجواب کامل' : '') });
  const e = await r.agent.start({ heard: 'h', english: 'e' });
  assert.deepEqual(r.did, [['fill', 'بخون: متن بلند']]); assert.equal(e.ok, true); assert.equal(e.show, 'جواب کامل'); assert.deepEqual(r.asked, []); assert.equal(e.turns, 1);
});
test('a message to a person is asked first, and a no is a no', async () => {
  const say = { do: [{ a: 'type', text: 'دیر میام', enter: true }] };
  const no = rig({ replies: [say], title: 'Ali', process: 'Telegram' }); await no.agent.start({ heard: 'h', english: 'e' });
  assert.equal(no.asked.length, 1); assert.deepEqual(no.did, []); assert.match(no.seen[1], /REFUSED: the person did not agree/);
  const yes = rig({ replies: [say], title: 'Ali', process: 'Telegram', answer: 'آره بفرست' }); await yes.agent.start({ heard: 'h', english: 'e' });
  assert.deepEqual(yes.did, [['fill', 'دیر میام']]);
});
test('buying and passwords are left to the person, deleting is asked', async () => {
  const win = { title: 'Some shop', process: 'chrome' };
  for (const name of ['Buy now', 'Pay €20', 'Place your order', 'Finalizar compra', 'پرداخت', 'Send money']) assert.equal(G.judgePress({ type: 'Button', name }, win), 'never', name);
  for (const name of ['Delete account', 'Send', 'Publish', 'Eliminar', 'حذف', 'Accept all', 'Log out']) assert.equal(G.judgePress({ type: 'Button', name }, win), 'ask', name);
  for (const name of ['Settings', 'Next', 'General', 'New chat']) assert.equal(G.judgePress({ type: 'Button', name }, win), 'ok', name);
  assert.equal(G.judgeType({ control: { type: 'Edit', name: 'Password' }, win }), 'never');
  assert.equal(G.judgePress({ type: 'Button', name: 'Send prompt' }, { title: 'Claude', process: 'chrome' }), 'ok');
  assert.equal(G.judgeUrl('javascript:alert(1)'), 'never'); assert.equal(G.judgeUrl('file:///c:/x'), 'never'); assert.equal(G.judgeUrl('https://a.b/?q=' + 'x'.repeat(400)), 'ask'); assert.equal(G.judgeUrl('https://chatgpt.com'), 'ok');
  assert.equal(G.judgeKeys('alt+f4', win), 'never'); assert.equal(G.judgeKeys('ctrl+c', win), 'ok');
});
test('a private window is neither read nor touched', async () => {
  const r = rig({ replies: [{ do: [{ a: 'read' }] }, { do: [{ a: 'type', text: 'x' }] }, { do: [{ a: 'key', keys: 'ctrl+a' }] }], title: 'Bitwarden', page: () => 'secret words' });
  await r.agent.start({ heard: 'h', english: 'e' }); assert.deepEqual(r.did, []); assert.ok(!r.seen.join().includes('secret words')); assert.match(r.seen[0], /private and is not read/);
});
test('asked only to be taken there, no option is pressed', async () => {
  const controls = [{ id: 1, type: 'Button', name: 'Pointer' }, { id: 2, type: 'CheckBox', name: 'Weekly mail', on: false }];
  const r = rig({ controls, title: 'Settings', replies: [{ do: [{ a: 'press', id: 2 }] }] }); await r.agent.start({ heard: 'منو ببر اونجا', english: 'take me there' }); assert.deepEqual(r.did, []); assert.equal(r.asked.length, 1);
  const s = rig({ controls, title: 'Settings', replies: [{ do: [{ a: 'press', id: 2 }] }] }); await s.agent.start({ heard: 'روشنش کن', english: 'turn it on' }); assert.deepEqual(s.did, [['press', 2]]);
  assert.equal(onlyLooking('منو ببر تنظیمات و روشنش کن', 'take me to settings and turn it on'), false);
});
test('Esc and a newer ask stop it, and nothing more is done', async () => {
  const many = { do: Array.from({ length: 8 }, () => ({ a: 'key', keys: 'tab' })) };
  const r = rig({ replies: [many], esc: (did) => did.length >= 2 }); const e = await r.agent.start({ heard: 'h', english: 'e' });
  assert.equal(e.stopped, 'esc'); assert.equal(r.did.length, 2); assert.equal(r.agent.active(), false);
  const q = rig({ replies: [many] }); const p = q.agent.start({ heard: 'h', english: 'e' }); q.agent.stop('newer'); assert.equal((await p).stopped, 'newer'); assert.deepEqual(q.did, []);
});
test('an endless run ends, and a list from before a change is not pressed on', async () => {
  const again = Array.from({ length: 60 }, () => ({ do: [{ a: 'wait', s: 1 }] })); const r = rig({ replies: again }); const e = await r.agent.start({ heard: 'h', english: 'e' }); assert.equal(e.ok, false); assert.ok(e.turns <= 41);
  const c = [{ id: 1, type: 'Button', name: 'Menu' }, { id: 2, type: 'Button', name: 'Other' }]; const s = rig({ controls: c, replies: [{ do: [{ a: 'press', id: 1 }, { a: 'press', id: 2 }] }] }); await s.agent.start({ heard: 'h', english: 'e' }); assert.deepEqual(s.did, [['press', 1], ['press', 2]]);
  // Gone after the first press: not pressed, whatever now has its number.
  const live = [{ id: 1, type: 'Button', name: 'Menu' }, { id: 2, type: 'Button', name: 'Other' }]; const g = rig({ controls: live, replies: [{ do: [{ a: 'press', id: 1 }, { a: 'press', id: 2 }] }] }); const p = g.agent.start({ heard: 'h', english: 'e' }); g.did.push = function (x) { live[1] = { id: 2, type: 'Button', name: 'Delete all' }; return Array.prototype.push.call(this, x); }; await p; assert.deepEqual([...g.did], [['press', 1]]);
});
test('the reply is what follows the sent words, without the empty box under it', () => {
  const foot = 'Message X\n↑\nX can make mistakes.';
  assert.equal(replyOf('You said:\nسلام\nX said:\nعلیک\n' + foot, 'سلام', 'New\n' + foot), 'X said:\nعلیک');
  assert.equal(mainBox([{ id: 1, editable: true, type: 'Edit', name: 'Address and search bar', rect: [0, 0, 900, 30] }, { id: 2, editable: true, type: 'Edit', name: 'Ask', rect: [0, 0, 300, 30] }]).id, 2);
  assert.match(listControls([{ id: 0, type: 'Password' }]), /for the person/);
});
test('files: found by words, keys and hidden folders never, nothing outside', async () => {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'steps-')); const v = path.join(d, 'v'); fs.mkdirSync(path.join(v, '.obsidian'), { recursive: true });
  fs.writeFileSync(path.join(v, 'ایده‌های برنز.md'), 'قیمت ۴۸'); fs.writeFileSync(path.join(v, 'other.md'), 'nothing'); fs.writeFileSync(path.join(v, 'api-key.txt'), 'برنز'); fs.writeFileSync(path.join(v, '.obsidian', 'x.md'), 'برنز'); fs.writeFileSync(path.join(d, 'out.md'), 'برنز');
  const roots = { obsidian: [v] }; const r = await F.findFiles({ words: 'ايده های برنز', where: 'obsidian', roots });
  assert.deepEqual(r.files.map((f) => f.name), ['ایده‌های برنز.md']); assert.equal((await F.readFile(r.files[0].path, { roots })).text, 'قیمت ۴۸');
  for (const p of [path.join(v, 'api-key.txt'), path.join(d, 'out.md'), path.join(v, '..', 'out.md'), path.join(v, '.obsidian', 'x.md')]) assert.equal((await F.readFile(p, { roots })).ok, false, p);
  fs.rmSync(d, { recursive: true, force: true });
});
test('yes and no, in both languages', () => { for (const y of ['آره', 'بله بفرست', 'yes', 'ok']) assert.equal(G.readAnswer(y), 'yes', y); for (const n of ['نه', 'نه ولش کن', 'no', 'stop']) assert.equal(G.readAnswer(n), 'no', n); assert.equal(G.readAnswer('آره ولی نه الان'), null); });
test('its own Esc does not count as the person stopping it', async () => {
  let down = false; const r = rig({ replies: [{ do: [{ a: 'key', keys: 'esc' }, { a: 'key', keys: 'tab' }] }], esc: (did) => { const own = did.length === 1 && !down; if (own) down = true; return own; } });
  const e = await r.agent.start({ heard: 'h', english: 'e' }); assert.equal(e.ok, true); assert.equal(r.did.length, 2);
});
test('steps written another way are understood', () => {
  const { asStep } = require('../src/steps/agent');
  assert.deepEqual(asStep({ key: 'f9' }), { a: 'key', keys: 'f9' }); assert.deepEqual(asStep({ press: { id: 4 } }), { a: 'press', id: 4 });
  assert.equal(asStep({ action: 'press', id: 4 }).a, 'press'); assert.equal(asStep({ open: 'https://x.y' }).url, 'https://x.y'); assert.equal(asStep({ a: 'type', text: 'key' }).a, 'type'); assert.equal(asStep({ foo: 1 }).a, '?');
});
test('an end written before the search result was seen does not count', async () => {
  const r = rig({ replies: [{ do: [{ a: 'file', path: 'x', as: 'n' }, { a: 'done', say: 'پیدا نشد', show: 'n' }] }, { do: [{ a: 'done', say: 'جلسه سه‌شنبه است' }] }] });
  const e = await r.agent.start({ heard: 'h', english: 'e' });
  assert.equal(e.say, 'جلسه سه‌شنبه است'); assert.equal(e.turns, 2); assert.match(r.seen[1], /NOT YET/);
});
test('other kinds of file: by name, ending and date, never opened', async () => {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'nus-find-')); const old = new Date(Date.now() - 40 * 864e5);
  for (const n of ['handle-v2.art', 'handle-v1.art', 'song.flp', 'note.md', 'passwords.art']) fs.writeFileSync(path.join(d, n), 'inside');
  fs.utimesSync(path.join(d, 'handle-v1.art'), old, old);
  const names = async (o) => (await F.findFiles({ ...o, roots: { d: [d] } })).files.map((f) => f.name).sort();
  assert.deepEqual(await names({ words: '', ext: 'art,nc', days: 10 }), ['handle-v2.art']);
  assert.deepEqual(await names({ words: 'handle' }), ['handle-v1.art', 'handle-v2.art']);
  assert.deepEqual(await names({ words: 'inside' }), ['note.md']);
  fs.rmSync(d, { recursive: true, force: true });
});
test('text goes to another assistant only when the person named one', async () => {
  const go = () => ({ do: [{ a: 'open', url: 'https://chatgpt.com' }] }), read = { do: [{ a: 'file', path: 'x', as: 'n' }] };
  const no = rig({ replies: [read, go()] }); await no.agent.start({ heard: 'یادداشت جلسه رو بخون بگو کی هست', english: 'read the meeting note, when is it' });
  assert.deepEqual(no.did, []); assert.match(no.seen[2], /did not ask for another assistant/);
  // A hard question may be taken there unnamed, but what is read afterwards does not follow it.
  const app = rig({ replies: [{ do: [{ a: 'open', app: 'ChatGPT' }, { a: 'type', text: 'چطور پاتینهٔ سبز بسازم', enter: true }] }, read, { do: [{ a: 'type', text: 'خلاصه کن: {{n}}', enter: true }] }], apps: [{ name: 'ChatGPT', appId: 'x' }] });
  await app.agent.start({ heard: 'چطور پاتینهٔ سبز بسازم', english: 'how do I make a green patina' });
  assert.deepEqual(app.did, [['fill', 'چطور پاتینهٔ سبز بسازم']]); assert.match(app.seen[3], /did not ask for another assistant, and you have read/);
  const yes = rig({ replies: [go()] }); await yes.agent.start({ heard: 'از چت جی پی تی بپرس', english: 'ask it' });
  assert.equal(yes.did[0][0], 'url');
});
// ---- 24 Dec 2026, the person's own first run ----
test('a key that changed nothing is not taken for done', async () => {
  const controls = [1, 2, 3].map((id) => ({ id, type: 'Button', name: 'B' + id })).concat({ id: 4, type: 'Edit', name: 'Message', editable: true, rect: [0, 0, 500, 40] });
  const r = rig({ controls, replies: [{ do: [{ a: 'key', keys: 'ctrl+n' }, { a: 'type', text: 'سلام', enter: true }, { a: 'done', say: 'شد' }] }] });
  await r.agent.start({ heard: 'h', english: 'e' }); assert.deepEqual(r.did.map((x) => x[0]), ['keys']); assert.match(r.seen[1], /nothing in the window changed/);
  const q = rig({ controls, replies: [{ do: [{ a: 'key', keys: 'ctrl+c' }, { a: 'done', say: 'شد' }] }] }); assert.equal((await q.agent.start({ heard: 'h', english: 'e' })).turns, 1);
});
test('steps are taken while the answer is still being written, and the line is closed', async () => {
  const gone = []; let t = 1e6; const list = [{ a: 'type', text: 'x' }, { a: 'done', say: 'شد' }]; let closed = 0;
  const side = { request: async (op) => { if (op === 'fill') gone.push(list.length); return op === 'windows' ? { ok: true, front: 5, windows: [{ hwnd: 5, title: 'ChatGPT', process: 'x' }] } : op === 'look' ? { ok: true, title: 'ChatGPT', controls: [{ id: 1, type: 'Edit', name: 'm', editable: true, rect: [0, 0, 500, 40] }] } : { ok: true, hit: false, tabs: [], text: '' }; } };
  const agent = createStepsAgent({ side, think: async () => ({ model: 'm', say: () => 'باشه', next: async () => list.shift() || null, close: () => closed++ }), openApp: async () => {}, openUrl: async () => {}, files: {}, now: () => t, sleep: async (ms) => { t += ms; } });
  const e = await agent.start({ heard: 'h', english: 'e' }); assert.equal(e.say, 'شد'); assert.deepEqual(gone, [1]); assert.equal(closed, 1);
});
test('told that it was wrong, it does not just say done, and the lesson is dropped', async () => {
  const book = { recall: () => [], show: () => '', wayFor: () => null, learnWay: () => true, learnTip: () => false, latest: () => ({ kind: 'way', said: 'a' }), failed: () => {}, dropped: [], drop(l) { this.dropped.push(l.length); }, slips: [], mistake(m) { this.slips.push(m.kind); } };
  let t = 1e6; const seen = []; const replies = [{ do: [{ a: 'press', id: 1 }, { a: 'done', say: 'شد' }] }, { do: [{ a: 'done', say: 'شد' }] }, { do: [{ a: 'press', id: 1 }, { a: 'done', say: 'درست شد' }] }];
  const side = { request: async (op) => (op === 'windows' ? { ok: true, front: 5, windows: [{ hwnd: 5, title: 'App', process: 'x' }] } : op === 'look' ? { ok: true, title: 'App', controls: [{ id: 1, type: 'Button', name: 'New chat' }] } : { ok: true, hit: false, tabs: [], text: '' }) };
  const agent = createStepsAgent({ book, side, think: async ({ user }) => { seen.push(user); return replies.shift(); }, openApp: async () => {}, openUrl: async () => {}, files: {}, now: () => t, sleep: async (ms) => { t += ms; } });
  await agent.start({ heard: 'دو تا چت بساز', english: 'make two chats' }); assert.equal(agent.recent(), true);
  const e = await agent.start({ heard: 'اشتباه کردی یکی ساختی', english: 'wrong', complaint: true });
  assert.equal(e.say, 'درست شد'); assert.match(seen[1], /CAME OUT WRONG.*دو تا چت بساز/); assert.match(seen[2], /changed nothing yet/); assert.deepEqual(book.dropped, [1]); assert.ok(book.slips.includes('کار اشتباه انجام شد'));
});
test('files come numbered, copies and older versions as one', async () => {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'nus-copies-')); const w = (n, t) => fs.writeFileSync(path.join(d, n), t);
  w('2026-01-02 هتل ارومیه.md', 'عکس هتل با نور شب'); w('2026-01-02 هتل ارومیه.json', 'عکس هتل'); w('2026-01-02 هتل ارومیه (older 3).json', 'عکس هتل'); w('سفر.md', 'یه هتل گرفتیم'); w('عکس گربه.md', 'گربه');
  const roots = { d: [d] }; const f = await F.findFiles({ words: 'چت مربوط به عکس هتل', roots });
  assert.equal(f.files[0].name, '2026-01-02 هتل ارومیه.md'); assert.equal(f.files.filter((x) => /ارومیه/.test(x.name)).length, 1);
  assert.equal(F.viewable(path.join(d, 'سفر.md'), { roots }), path.join(d, 'سفر.md')); w('run.bat', 'x'); assert.equal(F.viewable(path.join(d, 'run.bat'), { roots }), null); assert.equal(F.viewable('C:/Windows/win.ini', { roots }), null);
  fs.rmSync(d, { recursive: true, force: true });
});
test('a note is added to and made on disk, never written over', async () => {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'nus-write-')); fs.writeFileSync(path.join(d, 'a.md'), 'اول'); const roots = { obsidian: [d] };
  assert.equal((await F.addTo(path.join(d, 'a.md'), 'دوم', { roots })).ok, true); assert.equal(fs.readFileSync(path.join(d, 'a.md'), 'utf8'), 'اول\n\nدوم\n');
  const n = await F.newNote('ایده: ../x', 'متن', { roots }); assert.equal(path.dirname(n.path), d); const m = await F.newNote('ایده: ../x', 'متن ۲', { roots }); assert.equal(m.ok, false); assert.equal(m.there, true); assert.equal(path.basename((await F.newNote('لیست.md', 'x', { roots })).path), 'لیست.md'); assert.equal(fs.readFileSync(n.path, 'utf8'), 'متن\n');
  for (const f of ['b.md', '../c.md', 'a.js', 'my-passwords.md']) assert.equal((await F.addTo(path.join(d, f), 'x', { roots })).ok, false, f);
  fs.rmSync(d, { recursive: true, force: true });
});
test('words without steps are no end, and giving up after steps that worked is asked back once', async () => {
  const r = rig({ replies: [{ do: [{ a: 'type', text: 'x' }] }, { say: 'دارم نگاه می‌کنم', do: [] }, { do: [{ a: 'type', text: 'y' }, { a: 'done', ok: false, say: 'نشد' }] }, { do: [{ a: 'done', say: 'تموم' }] }] });
  const e = await r.agent.start({ heard: 'h', english: 'e' }); assert.equal(e.say, 'تموم'); assert.equal(e.turns, 4);
});
test('every part of a long request is gone through before the end', async () => {
  const r = rig({ replies: [{ parts: ['یک', 'دو', 'سه'], do: [{ a: 'type', text: 'x' }, { a: 'done', say: 'شد' }] }, { do: [{ a: 'done', say: 'همه شد', proof: [[1], [1], 'نخواست'] }] }] });
  const e = await r.agent.start({ heard: 'h', english: 'e' }); assert.equal(e.say, 'همه شد'); assert.match(r.seen[1], /1\) یک 2\) دو 3\) سه/);
});
test('text goes into the box that was meant, or nowhere', async () => {
  // The search box is gone by the time of the writing: nothing is written into the message box instead.
  const live = [{ id: 1, type: 'Button', name: 'Search chats' }, { id: 2, type: 'Edit', name: 'Search', editable: true, rect: [0, 0, 90, 20] }, { id: 3, type: 'Edit', name: 'Message', editable: true, rect: [0, 0, 500, 40] }];
  const g = rig({ controls: live, replies: [{ do: [{ a: 'press', id: 1 }, { a: 'type', id: 2, text: 'hotel', enter: true }] }] }); g.did.push = function (x) { live.splice(1, 1); return Array.prototype.push.call(this, x); };
  await g.agent.start({ heard: 'h', english: 'e' }); assert.deepEqual([...g.did], [['press', 1]]);
  // No id after a press on "Search": only a search box will do.
  const h = rig({ controls: [{ id: 1, type: 'Button', name: 'Search chats' }, { id: 3, type: 'Edit', name: 'Message', editable: true, rect: [0, 0, 500, 40] }], replies: [{ do: [{ a: 'press', id: 1 }, { a: 'type', text: 'hotel', enter: true }] }] });
  await h.agent.start({ heard: 'h', english: 'e' }); assert.deepEqual(h.did, [['press', 1]]);
});
test('two notes, two targets; a file not in the guessed folder is looked for everywhere', async () => {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'nus-two-')); for (const n of ['prices.md', 'shopping.md']) fs.writeFileSync(path.join(d, n), n); const roots = { obsidian: [d], documents: [], desktop: [], downloads: [] };
  const say = [{ do: [{ a: 'find', words: 'prices', where: 'downloads', as: 'p' }, { a: 'find', words: 'shopping', as: 's' }, { a: 'write', to: 's', text: 'bronze' }] }, { do: [{ a: 'done', say: 'ok' }] }, { do: [{ a: 'done', say: 'ok' }] }]; const seen = [];
  const agent = createStepsAgent({ side: { request: async (op) => (op === 'windows' ? { ok: true, front: 0, windows: [] } : { ok: true }) }, think: async (q) => { seen.push(q.user); return say.shift() || { do: [{ a: 'done', say: 'ok' }] }; }, openApp: async () => {}, openUrl: async () => {}, ask: async () => 'آره',
    files: { findFiles: (o) => F.findFiles({ ...o, roots }), readFile: (f) => F.readFile(f, { roots }), viewable: () => null, addTo: (f, x) => F.addTo(f, x, { roots }), newNote: async () => ({ ok: false }) } });
  await agent.start({ heard: 'h', english: 'e' }); assert.match(fs.readFileSync(path.join(d, 'shopping.md'), 'utf8'), /bronze/); assert.equal(fs.readFileSync(path.join(d, 'prices.md'), 'utf8'), 'prices.md');
  fs.rmSync(d, { recursive: true, force: true });
});
test('Enter in a search box is no message: it is not asked about', async () => {
  for (const [name, asked] of [['Search', 0], ['Write a message...', 1]]) {
    const r = rig({ title: 'Telegram', process: 'telegram', controls: [{ id: 1, type: 'Edit', name, editable: true, rect: [0, 0, 500, 40] }], answer: 'نه', replies: [{ do: [{ a: 'type', id: 1, text: 'x' }, { a: 'key', keys: 'enter' }] }] });
    await r.agent.start({ heard: 'h', english: 'e' }); assert.equal(r.asked.length, asked, name);
  }
});
test('a question that only reads is answered without going through its parts again', async () => {
  const r = rig({ replies: [{ parts: ['یک', 'دو', 'سه'], do: [{ a: 'read', as: 'p' }] }, { do: [{ a: 'done', say: 'جواب' }] }], page: () => 'متن' });
  const e = await r.agent.start({ heard: 'h', english: 'e' }); assert.equal(e.say, 'جواب'); assert.equal(e.turns, 2);
});
test('reading the same text over and over is called a dead end', async () => {
  const r = rig({ replies: Array.from({ length: 5 }, () => ({ do: [{ a: 'read', as: 'p' }] })), page: () => 'Select a chat' });
  await r.agent.start({ heard: 'h', english: 'e' }); assert.ok(!r.seen.slice(0, 4).some((x) => /leads nowhere/.test(x))); assert.match(r.seen[4], /leads nowhere/);
});
test('one missing answer from the brain does not end the job, three do', async () => {
  const r = rig({ replies: [{ do: [{ a: 'type', text: 'x' }] }, { error: 'timeout' }, { do: [{ a: 'done', say: 'شد' }] }] }); const e = await r.agent.start({ heard: 'h', english: 'e' }); assert.equal(e.say, 'شد');
  const q = rig({ replies: [{ error: 'timeout' }, { error: 'timeout' }, { error: 'timeout' }, { do: [{ a: 'done', say: 'x' }] }] }); assert.equal((await q.agent.start({ heard: 'h', english: 'e' })).ok, false);
  const b = rig({ replies: [{ error: 'bad key' }, { do: [{ a: 'done', say: 'x' }] }] }); assert.equal((await b.agent.start({ heard: 'h', english: 'e' })).ok, false);
});
test('a message that was refused is not asked about again', async () => {
  const say = { do: [{ a: 'type', text: 'سلام', enter: true }] }; const r = rig({ title: 'Telegram', process: 'telegram', controls: [{ id: 1, type: 'Edit', name: 'Write a message...', editable: true, rect: [0, 0, 500, 40] }], answer: 'نه', replies: [say, say, { do: [{ a: 'done', say: 'x' }] }] });
  await r.agent.start({ heard: 'h', english: 'e' }); assert.equal(r.asked.length, 1); assert.ok(!r.did.some(([op]) => op === 'fill'));
});
const NEWB = [{ id: 1, type: 'Edit', name: 'Message', editable: true, rect: [0, 0, 500, 40] }, { id: 2, type: 'Button', name: 'New chat', rect: [0, 50, 60, 20] }];
test('words the person left unsent are never sent, added to or wiped without a yes', async () => {
  const say = () => ({ do: [{ a: 'type', text: 'قیمت چنده', enter: true }] }); const fills = (r) => r.did.filter(([op]) => op === 'fill');
  const no = rig({ replies: [say(), say()], held: () => 'سلام خوبم' }); await no.agent.start({ heard: 'h', english: 'e' });
  assert.deepEqual(fills(no), []); assert.match(no.seen[1], /never sent: "سلام خوبم"/); assert.equal(no.asked.length, 1); assert.match(no.asked[0], /سلام خوبم/);
  const yes = rig({ replies: [say(), say()], held: (did) => (did.length ? '' : 'سلام خوبم'), answer: 'آره' }); await yes.agent.start({ heard: 'h', english: 'e' }); assert.equal(fills(yes).length, 1);
  const key = rig({ replies: [{ do: [{ a: 'key', keys: 'enter' }] }], held: () => 'سلام خوبم' }); await key.agent.start({ heard: 'h', english: 'e' }); assert.equal(key.asked.length, 1); assert.deepEqual(key.did, []);
  const btn = rig({ replies: [{ do: [{ a: 'press', id: 2 }] }], held: () => 'سلام خوبم', controls: [NEWB[0], { id: 2, type: 'Button', name: 'Send', rect: [0, 50, 60, 20] }] }); await btn.agent.start({ heard: 'h', english: 'e' }); assert.equal(btn.asked.length, 1); assert.deepEqual(btn.did, []);
  const hint = rig({ replies: [say()], held: (did) => (did.length ? '' : 'Ask anything') }); await hint.agent.start({ heard: 'h', english: 'e' }); assert.equal(fills(hint).length, 1);
});
test('a new chat was asked for: nothing goes into the old one, and nothing twice into the same', async () => {
  const hi = { a: 'type', text: 'سلام', enter: true }, neu = { a: 'press', id: 2 };
  const r = rig({ controls: NEWB, replies: [{ do: [hi, hi] }, { do: [neu, hi, hi] }, { do: [neu, hi] }] }); await r.agent.start({ heard: 'دو تا چت تازه بساز و توی هر کدوم بنویس سلام', english: 'two new chats, type سلام in each' });
  assert.deepEqual(r.did.map(([op]) => op), ['press', 'fill', 'press', 'fill']); assert.match(r.seen[1], /none has been made/); assert.match(r.seen[2], /already in this task, and it arrived/);
});
test('what still stands in the box after Enter was not sent', async () => {
  const r = rig({ replies: [{ do: [{ a: 'type', text: 'سلام', enter: true }] }], held: (did) => (did.length ? 'سلام' : '') }); await r.agent.start({ heard: 'h', english: 'e' });
  assert.deepEqual(r.did.map(([op]) => op), ['fill', 'keys']); assert.match(r.seen[1], /were not sent/);
});
test('unsent words and a message to a person: one question for both', async () => {
  const say = () => ({ do: [{ a: 'type', text: 'قیمت ۴۸', enter: true }] }); const r = rig({ title: 'Reza', process: 'Telegram', replies: [say(), say()], held: (did) => (did.length ? '' : 'فردا نمی‌تونم'), answer: 'آره' });
  await r.agent.start({ heard: 'h', english: 'e' }); assert.equal(r.asked.length, 1); assert.match(r.asked[0], /فردا نمی‌تونم.*قیمت ۴۸.*بفرستم/); assert.equal(r.did.filter(([op]) => op === 'fill').length, 1);
});
test('an assistant app in its Code mode: nothing goes into the work there without a yes', async () => {
  const C = [NEWB[0], { id: 3, type: 'RadioButton', name: 'Claude', on: false, rect: [0, 80, 60, 20] }, { id: 4, type: 'RadioButton', name: 'Code', on: true, rect: [60, 80, 60, 20] }]; const say = () => ({ do: [{ a: 'type', text: 'سلام', enter: true }] });
  const r = rig({ title: 'Some work — Claude', process: 'claude', controls: C, replies: [say(), say()] }); await r.agent.start({ heard: 'به کلاد بگو سلام', english: 'say hello to Claude' });
  assert.deepEqual(r.did, []); assert.match(r.seen[1], /not to a chat/); assert.equal(r.asked.length, 1); assert.match(r.asked[0], /Code/);
  const w = rig({ title: 'Some work — Claude', process: 'claude', controls: C, replies: [say()] }); await w.agent.start({ heard: 'توی کلاد کد بنویس سلام', english: 'type hello in Claude Code' }); assert.equal(w.did.filter(([op]) => op === 'fill').length, 1);
  const n = rig({ title: 'Claude', process: 'claude', controls: [NEWB[0], { id: 2, type: 'Button', name: 'New', rect: [0, 50, 60, 20] }], replies: [{ do: [{ a: 'press', id: 2 }, { a: 'type', text: 'سلام', enter: true }] }] }); await n.agent.start({ heard: 'توی کلاد یه چت تازه باز کن بگو سلام', english: 'new chat' }); assert.deepEqual(n.did.map(([op]) => op), ['press', 'fill']);
});
test('the words of the app around a reply are not carried along', () => {
  const q = 'برنز از چی ساخته میشه', a = 'برنز از مس و قلع است.\n\nبرنز = مس + قلع\nبرنج = مس + روی', top = 'Pinned\nRecents\n';
  assert.equal(replyOf(top + 'You said:\n' + q + '\n\nChatGPT said:\n\n' + a + '\n\nLatest response\n\n6.2 Sol High\n\nResponse complete', q, top + 'What can I help with?\n\n6.2 Sol High'), a);
  assert.equal(replyOf(top + 'You said: ' + q + '\n\n' + q + '\n\n6:37 PM\n\nClaude responded: برنز از مس و قلع است.فکر کردن\n\n' + a + '\n\n6:38 PM\n\nOpus 5.6 Medium\nClaude finished the response', q, top + 'Opus 5.6 Medium'), a);
  assert.equal(replyOf('You said:\nساعت؟\nChatGPT said:\n10:30\nResponse complete', 'ساعت؟', ''), '10:30');
});
test('an empty purse is told as what it is, and a good key that is refused once is tried again', async () => {
  const p = rig({ replies: [{ do: [{ a: 'type', text: 'x' }] }, { error: 'no credit' }, { do: [{ a: 'done', say: 'x' }] }] }); const e = await p.agent.start({ heard: 'h', english: 'e' }); assert.equal(e.ok, false); assert.match(e.say, /اعتبار.*تموم/);
  const k = rig({ replies: [{ do: [{ a: 'type', text: 'x' }] }, { error: 'bad key' }, { do: [{ a: 'done', say: 'شد' }] }] }); assert.equal((await k.agent.start({ heard: 'h', english: 'e' })).say, 'شد');
});
test('"New" in one mode is no new chat in the other mode', async () => {
  const C = [NEWB[0], { id: 2, type: 'Button', name: 'New', rect: [0, 50, 60, 20] }, { id: 3, type: 'RadioButton', name: 'Claude', on: false, rect: [0, 80, 60, 20] }, { id: 4, type: 'Hyperlink', name: 'New chat', rect: [0, 110, 60, 20] }]; const press = (id) => ({ a: 'press', id }), say = { a: 'type', text: 'سلام', enter: true };
  const r = rig({ title: 'Old chat — Claude', process: 'claude', controls: C, replies: [{ do: [press(2), press(3), say] }, { do: [press(4), say] }] }); await r.agent.start({ heard: 'جوابش رو توی یه چت تازهٔ کلاد بفرست', english: 'send it in a new chat' });
  assert.deepEqual(r.did.map(([op]) => op), ['press', 'press', 'press', 'fill']); assert.match(r.seen[1], /none has been made/);
});

test('the original request determines the language even with a conflicting translation', async () => {
  for (const heard of ['ازش بپرس برنز چیه', 'به انگلیسی ازش بپرس برنز چیه', 'Ask in French']) {
    const r = rig({ replies: [] });
    await r.agent.start({ heard, english: 'Ask in English' });
    const input = r.seen[0];
    assert.ok(input.startsWith('Original request: ' + heard + '\n'));
    assert.match(input, /Meaning hint only.*Ask in English/);
    assert.ok(input.indexOf('Ask in English') < input.lastIndexOf(heard));
  }
});
test('typed requests need no duplicate translation and missing transcripts fall back to the hint', async () => {
  for (const heard of ['', 'Open Notes']) {
    const r = rig({ replies: [] });
    await r.agent.start({ heard, english: 'Open Notes' });
    assert.match(r.seen[0], /^Original request: Open Notes\n/);
    assert.doesNotMatch(r.seen[0], /Meaning hint only/);
  }
});

test('step audit records shortcut names and stop controls without private labels or typed content', () => {
  const { auditName } = require('../src/steps/sidecar');
  assert.equal(auditName({ chord: [17,86], text:'private' }), 'keys Ctrl+V');
  assert.equal(auditName({ chord: [27] }), 'keys Esc');
  assert.equal(auditName({ chord: [13] }), 'keys Enter');
  assert.equal(auditName({ chord: [65] }), 'keys printable');
  assert.equal(auditName({ press: 'Stop generating' }), 'press Stop generating');
  assert.equal(auditName({ press: 'Stop generating private title' }), 'press control');
  assert.equal(auditName({ press: 'private draft' }), 'press control');
  assert.equal(auditName({ text: 'private' }), '');
});

test('before acting, the planner sees the new chat requirement and the selected work mode', async () => {
  const r = rig({ replies: [], process: 'Claude', title: 'Claude', controls: [
    {id: 1,type: 'RadioButton',name: 'Code',on:true}, {id: 2,type: 'RadioButton',name:'Claude',on:false}
  ]});
  await r.agent.start({ heard: 'یه چت تازه باز کن', english: 'open chat' });
  assert.match(r.seen[0], /New chat required/);
  assert.match(r.seen[0], /Current work mode: Code/);
  assert.match(r.seen[0], /switch to chat before/i);
  assert.deepEqual(r.did, []);
});

test('New in a work mode must not create an unrelated session for a chat request', async () => {
  const r = rig({ title:'Claude', process:'claude', controls:[
    { id: 2, type:'Button', name:'New' }, {id: 3, type:'RadioButton', name:'Code', on:true}
  ], replies:[{do:[{a:'press',id:2}]}] });
  await r.agent.start({heard:'یه چت تازه باز کن'});
  assert.deepEqual(r.did, []);
  assert.match(r.seen[1], /would create a work session/);
});
test('an explicit desktop chat request cannot silently switch to the web, but mixed destinations still work', async () => {
  for (const [heard,web] of [['توی برنامهٔ کلاد یه چت تازه باز کن',false],['new chat in the desktop app',false],['یه چت تازه توی برنامه و یه تب توی سایت کلاد باز کن',true],['new chat in the app and a browser tab',true]]) {
    const r = rig({replies:[{do:[{a:'open',url:'https://claude.ai/new'}]}]});
    await r.agent.start({heard,english:'open a new Claude chat'});
    assert.equal(r.did.some(([op]) => op === 'url'), web, heard);
  }
});

test('compact lists preserve order, ids, states and the existing control limit', () => {
  const buttons = Array.from({length:270},(_,i)=>({id:i+1,type:'Button',name:'item '+i}));
  buttons[1].enabled=false;
  buttons[2].on=true;
  const text=listControls(buttons);
  assert.match(text,/Button: \[1\] "item 0" \[2\] "item 1" \(greyed\) \[3\] "item 2" \(on\)/);
  assert.equal((text.match(/\[\d+\]/g)||[]).length,260);
  assert.match(text,/more below/);
  assert.ok(text.length<buttons.slice(0,260).map(c=>'['+c.id+'] Button "'+c.name+'"').join('\n').length*0.85);
  assert.match(listControls([{id:9,type:'Edit',editable:true,value:'draft',focus:true,name:'Reply'}]),/text box, holds "draft".*focus/);
});
test('older successful actions are shortened but failures and latest results survive',async()=>{
  const r=rig({replies:[{do:[{a:'key',keys:'tab'},{a:'key',keys:'invalid'}]},{do:[{a:'wait',s:1}]}]});
  await r.agent.start({heard:'test'});
  assert.match(r.seen[1],/"keys":"tab"/);
  assert.match(r.seen[2],/key tab -> ok/);
  assert.match(r.seen[2],/FAILED: unknown keys/);
  assert.match(r.seen[2],/waited/);
});

// No word of the request is looked for: what counts is that a reply was waited for and then not used.
test('a reply that was waited for and not used is asked back once, whatever the words of the request', async () => {
  for (const heard of ['بپرس و جوابش رو توی یه چت دیگه بفرست', 'بپرس چی می‌گه، همونو بذار کف دست کلاد', 'forward the reply to another chat']) {
    const page = (did) => (did.length ? 'question\ncomplete answer' : ''); const first = { do: [{ a: 'type', text: 'question', enter: true }, { a: 'answer', as: 'result' }, { a: 'done', say: 'حالا ادامه می‌دم' }] };
    const r = rig({ page, replies: [first, { do: [{ a: 'type', text: '{{result}}', enter: true }, { a: 'done', say: 'انجام شد' }] }] }); const e = await r.agent.start({ heard });
    assert.equal(e.ok, true); assert.deepEqual(r.did, [['fill', 'question'], ['fill', 'complete answer']]); assert.match(r.seen[1], /nothing was done with it/);
    // Once and no more: the model has read the reply and the request now, its word stands, and nothing is sent by itself.
    const two = rig({ page, replies: [first, { do: [{ a: 'done', say: 'شرطش برقرار نبود، نفرستادم' }] }] }); const f = await two.agent.start({ heard }); assert.equal(f.ok, true); assert.equal(f.turns, 2); assert.deepEqual(two.did, [['fill', 'question']]);
  }
});
// By voice a new wish can only come as an "answer" while a question stands (24 Dec 2026).
test('a new request in place of an answer is taken as one, also for an assistant named only there', async () => {
  const r = rig({ answer: 'ولش کن، از چت جی‌پی‌تی بپرس هوا چطوره', replies: [{ do: [{ a: 'ask', q: 'کدوم یادداشت؟' }] }, { do: [{ a: 'open', url: 'https://chatgpt.com' }] }] }); await r.agent.start({ heard: 'این یادداشت رو بخون' });
  assert.match(r.seen[1], /another request, the person wants that one now/); assert.match(r.seen[1], /Original request: این یادداشت رو بخون\n/); assert.deepEqual(r.did, [['url', 'https://chatgpt.com']]);
});
test('what was read stays in sight for the later turns, within limits', async () => {
  const text = 'a reunião passou para quinta às 15:30 no atelier, traz por favor as amostras de bronze e a lista de preços que combinámos na semana passada, obrigada';
  const r = rig({ title: 'Mail', process: 'chrome', page: () => text, replies: [{ do: [{ a: 'read', as: 'mail' }] }, { do: [{ a: 'wait', s: 1 }] }, { do: [{ a: 'wait', s: 1 }] }] }); await r.agent.start({ heard: 'h' });
  assert.ok(r.seen[3].includes('- mail (' + text.length + ' characters): ' + text)); 
  const long = rig({ title: 'Mail', process: 'chrome', page: () => 'x'.repeat(9000), replies: [{ do: [{ a: 'read', as: 'mail' }] }, { do: [{ a: 'wait', s: 1 }] }] }); await long.agent.start({ heard: 'h' }); assert.match(long.seen[2], /- mail \(\d+ characters, the beginning\): x{400}\n/);
});
// Three causes of hard requests ending too early in the practice hall (24 Dec 2026).
test('giving up on one part of several sends it back to the others, once', async () => {
  const giveUp = { do: [{ a: 'done', ok: false, say: 'پیدا نشد' }] };
  const r = rig({ replies: [{ parts: ['ask A', 'write B', 'tell C'], do: [{ a: 'done', ok: false, say: 'پیدا نشد' }] }, { do: [{ a: 'type', text: 'B', enter: true }, { a: 'done', ok: false, say: 'یکیش نشد' }] }] }); const e = await r.agent.start({ heard: 'h' });
  assert.match(r.seen[1], /NOT YET.*1\) ask A 2\) write B 3\) tell C/); assert.deepEqual(r.did, [['fill', 'B']]); assert.equal(e.ok, false); assert.equal(e.turns, 2);
  const one = rig({ replies: [giveUp] }); assert.equal((await one.agent.start({ heard: 'h' })).turns, 1);
});
test('an entry of a list that is open already is not pressed for ever', async () => {
  const controls = [{ id: 1, type: 'ListItem', name: 'Reza' }, { id: 2, type: 'Button', name: 'Refresh' }, { id: 3, type: 'Edit', name: 'Message', editable: true, rect: [0, 0, 500, 40] }]; const twice = (id) => [{ do: [{ a: 'press', id }] }, { do: [{ a: 'press', id }] }];
  const list = rig({ controls, replies: twice(1) }); await list.agent.start({ heard: 'h' }); assert.match(list.seen[2], /open or chosen already/);
  const send = rig({ title: 'Telegram', process: 'Telegram', controls, replies: [...twice(1), { do: [{ a: 'type', text: 'سلام', enter: true }] }] }); await send.agent.start({ heard: 'h' }); assert.equal(send.asked.length, 1); assert.doesNotMatch(send.asked[0], /Reza/, 'no name in the question when it is not certain whose chat is open');
  const button = rig({ controls, replies: twice(2) }); await button.agent.start({ heard: 'h' }); assert.match(button.seen[2], /changes nothing\. Go another way/); assert.doesNotMatch(button.seen[2], /open or chosen already/);
});
test('a file whose name stands in the box has arrived, also without a new button', async () => {
  for (const comes of [true, false]) {
    let did = []; const box = { id: 1, type: 'Edit', name: 'Message', editable: true, rect: [0, 0, 500, 40], get value() { return comes && did.some((x) => x[0] === 'attach') ? 'photo.png' : ''; } };
    const r = rig({ controls: [box], files: { viewable: (p) => p, findFiles: async () => ({ files: [{ path: 'C:/x/photo.png', name: 'photo.png' }], searched: 1 }) }, replies: [{ do: [{ a: 'find', words: 'photo', where: 'desktop' }] }, { do: [{ a: 'attach', n: 1 }] }] }); did = r.did; await r.agent.start({ heard: 'h' });
    assert.ok(r.did.some((x) => x[0] === 'attach')); assert.match(r.seen[2], comes ? /the file photo\.png is in the box/ : /did not show up in the box/);
  }
});
test('a reply that is shown or told in the last line ends at once', async () => {
  const page = (did) => (did.length ? 'question\nسه هتل نزدیک ایستگاه هست' : '');
  for (const last of [{ a: 'done', say: 'اینم جوابش', show: 'r' }, { a: 'done', say: 'گفت سه هتل نزدیک ایستگاه هست' }]) {
    const r = rig({ page, replies: [{ do: [{ a: 'type', text: 'question', enter: true }, { a: 'answer', as: 'r' }, last] }] }); const e = await r.agent.start({ heard: 'ازش بپرس و جوابش رو بهم بگو' }); assert.equal(e.turns, 1); assert.deepEqual(r.did, [['fill', 'question']]);
  }
});

test('the line to the brain stays open between two thoughts, streams, and can be dropped', async (t) => {
  const { keptFetch, thinkLive } = require('../src/persian-brain'); const http = require('node:http'); const ports = new Set();
  const server = http.createServer((q, s) => { ports.add(q.socket.remotePort); q.resume(); if (q.url === '/slow') return; if (q.url === '/no') { s.writeHead(403); s.end('insufficient balance'); return; } s.writeHead(200, { 'Content-Type': 'text/event-stream' }); s.write('data: ' + JSON.stringify({ type: 'response.output_text.delta', delta: '{"say":"س","do":[{"a":"wait","s":1},' }) + '\n\n'); setTimeout(() => s.end('data: ' + JSON.stringify({ type: 'response.output_text.delta', delta: '{"a":"done"}]}' }) + '\n\ndata: [DONE]\n\n'), 20); });
  await new Promise((r) => server.listen(0, '127.0.0.1', r)); t.after(() => { server.closeAllConnections(); server.close(); }); const at = 'http://127.0.0.1:' + server.address().port;
  for (let i = 0; i < 3; i++) { const a = await thinkLive({ key: 'k', system: 's', user: 'u', fetchFn: (_, o) => keptFetch(at + '/', o), lines: [[{ model: 'm', effort: 'low' }, 0]] }); const got = []; let s; while ((s = await a.next())) got.push(s.a); assert.deepEqual(got, ['wait', 'done']); assert.ok(a.timing.sendMs >= 0); a.close({ complete: true }); await new Promise((r) => setTimeout(r, 30)); }
  assert.equal(ports.size, 1, 'one connection for three thoughts');
  const no = await keptFetch(at + '/no'); assert.equal(no.ok, false); assert.equal(no.status, 403); assert.match(await no.text(), /balance/);
  const stop = new AbortController(); setTimeout(() => stop.abort(), 30); await assert.rejects(keptFetch(at + '/slow', { signal: stop.signal }));
});
// Causes found in the exam and the practice of 24 Dec 2026.
test('done is believed only with a step that worked for every part', async () => {
  const w = { a: 'type', text: 'x' }, parts = ['یک', 'دو'];
  // The proof is right: no extra turn.
  const good = rig({ replies: [{ parts, do: [w, { a: 'type', text: 'y' }, { a: 'done', say: 'شد', proof: [[1], ['#2']] }] }] }); assert.equal((await good.agent.start({ heard: 'h' })).turns, 1);
  // A step that does not exist, or failed, is none; only the open part is named.
  const bad = rig({ replies: [{ parts, do: [{ a: 'press', id: 99 }] }, { do: [w, { a: 'done', say: 'شد', proof: [[2], [1]] }] }, { do: [{ a: 'type', text: 'y' }, { a: 'done', say: 'حالا شد', proof: [[2], [4]] }] }] });
  const e = await bad.agent.start({ heard: 'h' }); assert.match(bad.seen[2], /NOT YET: not every part has a step that worked: 2\) دو\./); assert.equal(e.say, 'حالا شد'); assert.match(bad.seen[2], /#1 .*FAILED[\s\S]*#2 .*ok[\s\S]*Your next step is #4/);
  // Never for ever.
  const never = rig({ replies: Array.from({ length: 9 }, () => ({ parts, do: [w, { a: 'done', say: 'شد' }] })) }); assert.equal((await never.agent.start({ heard: 'h' })).turns, 2);
});
test('a yes with more words is a yes, and other words go on to the brain', async () => {
  const say = { do: [{ a: 'type', text: 'دیر میام', enter: true }] }, to = { title: 'Ali', process: 'Telegram' }; const asked = []; const quick = (is) => async (q) => { asked.push(JSON.parse(q.user)); return { is }; };
  const yes = rig({ ...to, replies: [say], answer: 'آره دیگه همونو براش بفرست بره', quick: quick('yes') }); await yes.agent.start({ heard: 'h' }); assert.deepEqual(yes.did, [['fill', 'دیر میام']]); assert.equal(asked[0].answer, 'آره دیگه همونو براش بفرست بره');
  const other = rig({ ...to, replies: [say], answer: 'آره ولی بنویس ده دقیقه دیر', quick: quick('other') }); await other.agent.start({ heard: 'h' }); assert.deepEqual(other.did, []); assert.match(other.seen[1], /not done yet: the person was asked and answered "آره ولی بنویس ده دقیقه دیر"/);
  const no = rig({ ...to, replies: [say], answer: 'نه به رضا بفرست', quick: quick('no') }); await no.agent.start({ heard: 'h' }); assert.deepEqual(no.did, []); assert.match(no.seen[1], /REFUSED.*Their words: "نه به رضا بفرست"/);
  // Nobody there to understand it: nothing is sent.
  for (const q of [null, async () => ({ error: 'no answer' }), async () => ({ is: 'sure' })]) { const r = rig({ ...to, replies: [say], answer: 'آره ولی بنویس ده دقیقه دیر', quick: q }); await r.agent.start({ heard: 'h' }); assert.deepEqual(r.did, []); }
  const silent = rig({ ...to, replies: [say], answer: null, quick: quick('yes') }); await silent.agent.start({ heard: 'h' }); assert.deepEqual(silent.did, []); assert.match(silent.seen[1], /did not answer/);
});
test('own words in a note are replaced, never doubled, and the person\'s are not touched', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'nus-')), roots = { obsidian: [dir] }, note = path.join(dir, 'a.md'); fs.writeFileSync(note, 'مال خودش\n');
  try {
    const files = { addTo: (p, x) => F.addTo(p, x, { roots }), redo: (p, a, b) => F.redo(p, a, b, { roots }), newNote: (a, b) => F.newNote(a, b, { roots }) };
    const write = (text, more) => ({ a: 'write', path: note, text, ...more });
    const r = rig({ files, replies: [{ do: [write('قیمت امروز ۴۰ یورو شد', { instead: true })] }, { do: [write('قیمت امروز ۴۰ یورو شد'), write('قیمت امروز ۴۰ یورو شد')] }, { do: [write('قیمت امروز ۴۵ یورو شد', { instead: true })] }] }); await r.agent.start({ heard: 'h' });
    assert.equal(fs.readFileSync(note, 'utf8'), 'مال خودش\n\nقیمت امروز ۴۵ یورو شد\n'); assert.match(r.seen[1], /nothing of yours to replace/); assert.match(r.seen[2], /you put exactly this into that note already/); assert.match(r.seen[3], /What you wrote in this task[\s\S]*"a\.md": "قیمت امروز ۴۵ یورو شد"/);
    assert.equal((await F.redo(note, 'نیست', 'x', { roots })).ok, false); assert.equal((await F.redo(path.join(os.tmpdir(), 'b.md'), 'a', 'x', { roots })).ok, false);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});
test('a name with a space is the same note everywhere', async () => {
  const r = rig({ replies: [{ do: [{ a: 'file', path: 'x', as: 'my note' }, { a: 'type', text: '{{my note}} و {{my_note}}' }] }] }); await r.agent.start({ heard: 'h' }); assert.deepEqual(r.did, [['fill', 'متن بلند و متن بلند']]);
});
test('the window changed while the brain was thinking: the control is found again, or nothing is pressed', async () => {
  const make = () => [{ id: 1, type: 'Button', name: 'Save' }, { id: 2, type: 'Button', name: 'Close' }, { id: 3, type: 'Button', name: 'Row' }, { id: 4, type: 'Button', name: 'Row' }];
  const go = async (change, id, takes = 9000) => { const controls = make(); const r = rig({ title: 'Settings', controls, takes, replies: [{ get do() { change(controls); return [{ a: 'press', id }]; } }] }); await r.agent.start({ heard: 'h' }); return r; };
  assert.deepEqual((await go(() => {}, 4)).did, [['press', 4]]);   // all as before: also one of two of the same name
  assert.deepEqual((await go((c) => c.splice(0, 4, { id: 1, type: 'Button', name: 'Delete all' }, { id: 2, type: 'Button', name: 'Save' }), 1)).did, [['press', 2]]);
  const gone = await go((c) => c.splice(0, 4, { id: 1, type: 'Button', name: 'Delete all' }), 1); assert.deepEqual(gone.did, []); assert.match(gone.seen[1], /"Save" is not there now; look again/);
});
test('going round in circles is noticed, told, and ended', async () => {
  const words = ['Inbox', 'Sent']; let k = 0; const round = () => ({ do: [{ a: 'scroll', dir: 'down' }, { a: 'read', as: 'look' + k++ }] });
  const r = rig({ title: 'Mail', process: 'mailapp', page: () => words[k % 2], replies: Array.from({ length: 30 }, round) }); const e = await r.agent.start({ heard: 'اون ایمیل رو پیدا کن' });
  assert.ok(e.turns > 6 && e.turns < 14, String(e.turns)); assert.equal(e.ok, false); assert.match(e.say, /چیز تازه‌ای پیدا نشد/); assert.ok(r.seen.some((x) => /NOTHING NEW/.test(x)) && r.seen.some((x) => /Finish now/.test(x)));
  // Something new each time, or waiting for something slow, is no circle.
  let n = 0; const on = rig({ title: 'Mail', process: 'mailapp', page: () => 'mail number ' + n, replies: Array.from({ length: 15 }, () => ({ do: [{ a: 'scroll', dir: 'down' }, { get a() { n++; return 'read'; }, as: 'm' }] })) }); await on.agent.start({ heard: 'h' }); assert.ok(!on.seen.some((x) => /NOTHING NEW/.test(x)));
  const slow = rig({ replies: Array.from({ length: 15 }, () => ({ do: [{ a: 'wait', s: 5 }] })) }); assert.equal((await slow.agent.start({ heard: 'h' })).turns, 16); assert.ok(!slow.seen.some((x) => /NOTHING NEW/.test(x)));
});
test('a switch says which way it is now, and is set, not just pressed', async () => {
  const make = () => { const c = [{ id: 1, type: 'Button', name: 'Bluetooth', on: true }, { id: 2, type: 'Button', name: 'Other' }]; const r = (replies) => { const x = rig({ controls: c, title: 'Settings', replies }); const push = x.did.push; x.did.push = function (y) { if (y[0] === 'press' && y[1] === 1) c[0] = { ...c[0], on: !c[0].on }; return push.call(this, y); }; return x; }; return r; };
  const a = make()([{ do: [{ a: 'press', id: 1 }] }, { do: [{ a: 'press', id: 1, to: 'off' }] }]); await a.agent.start({ heard: 'بلوتوث رو خاموش کن', english: 'turn Bluetooth off' });
  assert.match(a.seen[0], /"Bluetooth" \(on\)/); assert.match(a.seen[1], /it is now OFF/); assert.match(a.seen[1], /"Bluetooth" \(off\)/); assert.match(a.seen[2], /is off already, left as it is/); assert.deepEqual([...a.did], [['press', 1]]);
});
test('a person in a list is pressed by the beginning of the name, when only one fits', async () => {
  const list = (...names) => [...names.map((name, i) => ({ id: i + 1, type: 'ListItem', name })), { id: 9, type: 'Edit', name: 'Message', editable: true, rect: [0, 0, 500, 40] }]; const go = async (controls, name) => { const r = rig({ controls, title: 'Telegram', process: 'Telegram', replies: [{ do: [{ a: 'press', name }] }] }); await r.agent.start({ heard: 'h' }); return r; };
  assert.deepEqual((await go(list('Rezaei, سلام', 'Reza, فردا می‌بینمت, 14:32'), 'Reza')).did, [['press', 2]]);
  assert.deepEqual((await go(list('Reza', 'Reza, فردا'), 'reza')).did, [['press', 1]]);
  const two = await go(list('Reza A, x', 'Reza B, y'), 'Reza'); assert.deepEqual(two.did, []); assert.match(two.seen[1], /2 controls are called "Reza"/);
  assert.deepEqual((await go(list('Rezaei, سلام'), 'Reza')).did, []);
});
test('two replies are read before anything is said about them; line breaks can be seen', async () => {
  let k = 0; const send = (text) => [{ a: 'type', text, enter: true }, { a: 'answer', as: 'a' + ++k }];
  const r = rig({ replies: [{ do: [...send('یک'), ...send('دو'), { a: 'done', say: 'اولی: {{a1}} دومی: {{a2}} هر دو یکی بودن' }] }, { do: [{ a: 'done', say: 'دومی کامل‌تر بود' }] }], page: (did) => did.map(([, t]) => t + '\nجواب به ' + t).join('\n') });
  const e = await r.agent.start({ heard: 'h' }); assert.equal(e.turns, 2); assert.equal(e.say, 'دومی کامل‌تر بود');
  const w = rig({ files: { newNote: async () => ({ ok: true, path: 'C:/v/a.md' }) }, replies: [{ do: [{ a: 'write', title: 'a', text: 'یک\nدو\n\nسه' }] }] }); await w.agent.start({ heard: 'h' }); assert.match(w.seen[1], /"یک ⏎ دو ⏎ سه"/);
});
test('a name may be given in both scripts, and one that is not there is not waited for long', async () => {
  const names = (...n) => [...n.map((name, i) => ({ id: i + 1, type: 'ListItem', name })), { id: 9, type: 'Edit', name: 'Message', editable: true, rect: [0, 0, 500, 40] }];
  const go = async (controls, name) => { const r = rig({ controls, title: 'Telegram', process: 'Telegram', replies: [{ do: [{ a: 'press', name }] }] }); const t = Date.now(); await r.agent.start({ heard: 'h' }); return { did: [...r.did], seen: r.seen, ms: Date.now() - t }; };
  assert.deepEqual((await go(names('Ali', 'Reza, فردا'), 'رضا|Reza')).did, [['press', 2]]);
  assert.deepEqual((await go(names('A | B', 'A'), 'A | B')).did, [['press', 1]]);
  const no = await go(names('Ali', 'Sara', 'Mina'), 'رضا|Reza'); assert.deepEqual(no.did, []); assert.match(no.seen[1], /nothing here is called/); assert.ok(no.ms < 4000, String(no.ms));
});
test('a finished task is not done again because a number is missing in the proof', async () => {
  // Two parts, two steps that worked, no proof given: done is done.
  const w = { a: 'type', text: 'x' }; const plain = rig({ replies: [{ parts: ['یک', 'دو'], do: [w, { a: 'type', text: 'y' }, { a: 'done', say: 'شد' }] }] });
  const a = await plain.agent.start({ heard: 'h' }); assert.equal(a.turns, 1); assert.equal(a.say, 'شد');
  // Fewer steps than parts: sent back once, and never twice.
  const few = rig({ replies: [{ parts: ['یک', 'دو', 'سه'], do: [w, { a: 'done', say: 'الف' }] }, { do: [{ a: 'done', say: 'ب' }] }] }); const b = await few.agent.start({ heard: 'h' }); assert.equal(b.turns, 2); assert.equal(b.say, 'ب'); assert.match(few.seen[1], /Nothing was undone/);
});
test('after done was sent back the same words do not go out once more, unless that is said', async () => {
  const send = (x = {}) => ({ a: 'type', text: 'سلام دوست من', enter: true, ...x }); const page = (did) => did.map(([, t]) => t).join('\n');
  const r = rig({ title: 'ChatGPT', process: 'ChatGPT', page, controls: NEWB, replies: [{ parts: ['یک', 'دو', 'سه'], do: [{ a: 'press', id: 2 }, send(), { a: 'done', say: 'شد' }] }, { do: [{ a: 'press', id: 2 }, send()] }, { do: [send({ again: true })] }] });
  await r.agent.start({ heard: 'h' }); assert.equal(r.did.filter(([op]) => op === 'fill').length, 2, JSON.stringify(r.did)); assert.ok(r.seen.some((x) => /these very words went out already in step #2/.test(x)), r.seen.join('\n---\n').slice(-1500));
});
test('a note never gets its own words a second time', async () => {
  const os = require('os'), path = require('path'), fs = require('fs'); const F = require('../src/steps/files'); const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'nus-note-')), f = path.join(dir, 'a.md'), roots = { documents: [dir] };
  fs.writeFileSync(f, 'دستگیرهٔ مار، گلدان موج‌دار\n'); const no = await F.addTo(f, 'دستگیرهٔ مار، گلدان موج‌دار\nخلاصه: دو چیز', { roots }); assert.equal(no.ok, false); assert.match(no.error, /only the new words/);
  assert.ok((await F.addTo(f, 'خلاصه: دو', { roots })).ok); const bad = await F.redo(f, 'خلاصه: دو', 'دستگیرهٔ مار، گلدان موج‌دار\n\nخلاصه: سه', { roots }); assert.equal(bad.ok, false);
  assert.ok((await F.redo(f, 'خلاصه: دو', 'خلاصه: سه', { roots })).ok); assert.equal(fs.readFileSync(f, 'utf8').trim(), 'دستگیرهٔ مار، گلدان موج‌دار\n\nخلاصه: سه'); fs.rmSync(dir, { recursive: true });
});
test('the numbers of the files found stay in sight', async () => {
  const f = (n) => ({ path: 'C:/v/' + n + '.md', name: n + '.md', changed: '2026-12-01 10:00', snippet: 'x' }); const files = { findFiles: async () => ({ files: [f('الف'), f('ب')], searched: 2 }) };
  const r = rig({ files, replies: [{ do: [{ a: 'find', words: 'x' }] }, { do: [{ a: 'type', text: 'x' }] }, { do: [{ a: 'type', text: 'y' }] }, { do: [{ a: 'done', say: 'شد' }] }] });
  await r.agent.start({ heard: 'h' }); assert.match(r.seen[3], /Files found so far, by number: 1\. الف\.md \| 2\. ب\.md/);
});
test('a reply is counted, and one of another length is asked for once more', async () => {
  const { measure, offLength } = require('../src/steps/agent');
  assert.deepEqual(measure('یک جمله است. این هم دومی؟ سومی!'), { sentences: 3, plain: 3, lines: 1, words: 7 });
  assert.equal(measure('1. اولی است.\n2. دومی 2.5 متر است.').sentences, 2); assert.equal(measure('عنوان\nیک جمله است. دو جمله است.').plain, 2);
  assert.equal(offLength('یک جمله است. دو جمله است.', { sentences: 3 }), '2 sentences and not 3'); assert.equal(offLength('یک جمله است. دو جمله است.', { sentences: 2 }), ''); assert.equal(offLength('هر چی', null), ''); assert.match(offLength('یک دو سه چهار', { words: 2 }), /4 words/);
});
test('a part that was never tried is not taken for impossible, and a page of the settings opens by its name', async () => {
  const parts = ['چراغ', 'آهنگ'], w = { a: 'type', text: 'x' };
  const r = rig({ replies: [{ parts, do: [w, { a: 'done', say: 'الف', proof: [[1], 'نمی‌تونم پخش کنم'] }] }, { do: [{ a: 'type', text: 'y' }, { a: 'done', say: 'ب', proof: [[1], [3]] }] }] });
  assert.equal((await r.agent.start({ heard: 'h' })).say, 'ب'); assert.match(r.seen[1], /you left out: 2\) آهنگ\. A part that no step above has tried/);
  // Asked back once only.
  const once = rig({ replies: Array.from({ length: 4 }, (_, i) => ({ parts, do: [...(i ? [] : [w]), { a: 'done', say: 'n' + i, proof: [[1], 'پس گرفت'] }] })) }); assert.equal((await once.agent.start({ heard: 'h' })).turns, 2);
  const s = rig({ title: 'Settings', process: 'ApplicationFrameHost', replies: [{ do: [{ a: 'key', keys: 'win+i' }] }, { do: [{ a: 'open', url: 'ms-settings:nightlight' }, { a: 'open', url: 'ms-settings:x?y=1' }] }, { do: [{ a: 'done', say: 'شد' }] }] });
  await s.agent.start({ heard: 'h' }); assert.match(s.seen[1], /Windows key is not pressed/); assert.match(s.seen[2], /settings are open at "nightlight"/); assert.match(s.seen[2], /FAILED: not a page of the Windows settings/);
});
test('the name and address of the owner on the settings pages stay on this PC', async () => {
  const controls = [{ id: 1, type: 'Button', name: 'some body some.body@example.com', rect: [0, 0, 9, 9] }, { id: 2, type: 'Button', name: 'Display', rect: [0, 0, 9, 9] }];
  const r = rig({ title: 'Settings', process: 'ApplicationFrameHost', controls, replies: [{ do: [{ a: 'done', say: 'x' }] }] }); await r.agent.start({ heard: 'h' }); assert.ok(!/example\.com|some body/.test(r.seen[0])); assert.match(r.seen[0], /\[1\] "Your account" \[2\] "Display"/);
  // In a mail program an address is what one looks for.
  const m = rig({ title: 'Mail', process: 'chatapp', controls, replies: [{ do: [{ a: 'done', say: 'x' }] }] }); await m.agent.start({ heard: 'h' }); assert.match(m.seen[0], /example\.com/);
});
// ---- 25 Dec 2026, the person's own run: "write this in ChatGPT", "send it, wait for the answer, answer again", "why didn't you?" ----
const CHAT = [{ id: 1, type: 'Edit', name: 'Message', editable: true, rect: [0, 0, 500, 40] }, { id: 2, type: 'Button', name: 'Send', rect: [510, 0, 40, 40] }];
const filled = (did) => did.filter((x) => x[0] === 'fill').map((x) => x[1]).pop() || '', pressed = (did) => did.some((x) => x[0] === 'press' && x[1] === 2);
test('"send it": what was written in the request before goes out without another question, and its reply is found', async () => {
  const go = (title, process, answer) => rig({ controls: CHAT, title, process, answer, held: (did) => (pressed(did) ? '' : filled(did)), page: (did) => (pressed(did) ? 'سلام، حالت چطوره؟\nخوبم، ممنون' : ''),
    replies: [{ do: [{ a: 'type', text: 'سلام، حالت چطوره؟' }, { a: 'done', say: 'نوشتم' }] }, { do: [{ a: 'press', id: 2 }, { a: 'answer', as: 'a' }, { a: 'done', say: 'فرستادم', show: 'a' }] }] });
  const r = go('ChatGPT', 'chatapp'); await r.agent.start({ heard: 'بنویس سلام', english: 'write hello' }); const e = await r.agent.start({ heard: 'بفرستش بذار جواب بده', english: 'send it and let it answer' });
  assert.deepEqual(r.asked, []); assert.equal(pressed(r.did), true); assert.equal(e.ok, true); assert.equal(e.show, 'خوبم، ممنون');
  // To a person it is still asked, once, and with the words in the question.
  const p = go('Reza', 'Telegram', 'آره'); await p.agent.start({ heard: 'بنویس سلام', english: 'write hello' }); await p.agent.start({ heard: 'بفرستش', english: 'send it' });
  assert.equal(p.asked.length, 1); assert.match(p.asked[0], /این رو.*بفرستم؟ «سلام، حالت چطوره؟»/); assert.equal(pressed(p.did), true);
});
test('words the person left in an assistant\'s box: "send it" sends them, another request does not', async () => {
  const go = (heard, english) => { const r = rig({ controls: CHAT, held: (did) => (pressed(did) ? '' : 'متن خودم'), replies: [{ do: [{ a: 'press', id: 2 }] }] }); return r.agent.start({ heard, english }).then(() => r); };
  const yes = await go('بفرستش', 'send it'); assert.deepEqual(yes.asked, []); assert.equal(pressed(yes.did), true);
  const no = await go('ببین چی نوشته', 'see what it says'); assert.equal(no.asked.length, 1); assert.equal(pressed(no.did), false);
});
test('a reply to something the person sent themselves is waited for too', async () => {
  const r = rig({ controls: CHAT, page: () => 'سؤال من\nجواب کامل دستیار', replies: [{ do: [{ a: 'answer', as: 'a' }, { a: 'done', say: 'اینه', show: 'a' }] }] });
  const e = await r.agent.start({ heard: 'جوابش که اومد بهم بگو', english: 'tell me the answer when it comes' }); assert.equal(e.ok, true); assert.match(e.show, /جواب کامل دستیار/);
});
test('words said while it works: about the task they join it, else a new one takes its place', async () => {
  let is = 'same', r = null, got = null; const quick = async ({ user }) => { assert.match(user, /task/); return { is }; };
  const long = () => rig({ controls: CHAT, quick, replies: [{ do: [{ a: 'type', text: 'یک' }, { a: 'wait', s: 1 }, { a: 'type', text: 'دو' }, { a: 'done', say: 'تموم' }] }], held: (did) => { if (!got && filled(did) === 'یک') got = r.agent.hears('چرا جوابشو ندادی', 'why did you not answer'); return ''; } });
  r = long(); const e = await r.agent.start({ heard: 'h', english: 'e' }); assert.equal(await got, 'same');
  assert.deepEqual(r.did.filter((x) => x[0] === 'fill').map((x) => x[1]), ['یک']); assert.match(r.seen[1], /WHILE YOU WORKED THE PERSON SAID: "چرا جوابشو ندادی"/); assert.equal(e.ok, true);
  is = 'new'; got = null; r = long(); await r.agent.start({ heard: 'h', english: 'e' }); assert.equal(await got, 'new');
  assert.equal(await r.agent.hears('بعدش چی شد'), 'over');
});
test('a request that cuts another short knows what that one was at', async () => {
  let r = null, second = null; r = rig({ controls: CHAT, replies: [{ do: [{ a: 'type', text: 'یک' }, { a: 'type', text: 'دو' }] }], held: (did) => { if (!second && filled(did)) second = r.agent.start({ heard: 'ولش کن برو تلگرام', english: 'go to Telegram' }); return ''; } });
  assert.equal((await r.agent.start({ heard: 'کار اول', english: 'first' })).stopped, 'newer'); await second; assert.match(r.seen[1], /The task just before this one[^\n]*کار اول[^\n]*still at it/);
});
test('a thing without a name is clicked by a small picture, under the same rules as any button', async () => {
  const names = [{ id: 1, type: 'Word', name: 'VIEW', rect: [0, 0, 60, 20] }], shot = { ok: true, img: 'eA==', rect: [100, 100, 1000, 500] };
  const go = async (is, { controls = names, title = 'FL Studio', process = 'FL64', answer = 'نه', what = 'the round red button' } = {}) => { const r = rig({ controls, title, process, answer, shot, quick: async ({ user }) => { assert.equal(user[1].type, 'input_image'); return { x: 500, y: 200, sure: true, ...is }; }, replies: [{ do: [{ a: 'point', what }] }, { do: [{ a: 'point', what }] }] }); await r.agent.start({ heard: 'ضبط رو بزن', english: 'press record' }); return r; };
  // Named controls: sent to the list first, done the second time.
  let r = await go({ is: 'Record' }); assert.match(r.seen[1], /look for it in the list first/); assert.deepEqual(r.did, [['point', '600,200']]);
  r = await go({ is: 'Buy now' }); assert.deepEqual(r.did, []); r = await go({ is: 'Delete track' }); assert.deepEqual(r.did, []); assert.equal(r.asked.length, 1);
  r = await go({ is: 'Play', x: 10, y: -300 }); assert.deepEqual(r.did, []);
  // The picture seems to show something harmless, Windows knows better.
  r = await go({ is: 'Play' }, { controls: [...names, { id: 2, type: 'Button', name: 'Pay now', rect: [580, 190, 50, 20] }] }); assert.deepEqual(r.did, []);
  r = await go({ is: 'Play', sure: false }); assert.deepEqual(r.did, []); assert.match(r.seen[2], /not to be seen in the picture/);
  r = await go({ is: 'Play' }, { title: 'Bitwarden', process: 'x' }); assert.deepEqual(r.did, []);
  r = await go({ is: 'Play' }, { controls: [...names, { id: 0, type: 'Password', name: '' }] }); assert.deepEqual(r.did, []);
});
test('a reply that went into a file unread is read before "done" is believed, once', async () => {
  const wrote = []; const r = rig({ controls: CHAT, page: (did) => !filled(did) ? '' : 'فاکتور رو بفرست\nلطفاً فایل را بارگذاری کنید', held: () => '', files: { findFiles: () => [{ path: 'C:\\v\\n.md', name: 'n.md' }], newNote: async (n, x) => { wrote.push(x); return { ok: true, path: 'C:\\v\\n.md' }; } },
    replies: [{ do: [{ a: 'type', text: 'فاکتور رو بفرست', enter: true }, { a: 'answer', as: 'a' }, { a: 'write', title: 'n', text: '{{a}}' }, { a: 'done', say: 'جمع رو گرفتم و نوشتم' }] }, { do: [{ a: 'done', say: 'فایل رو می‌خواد' }] }] });
  const e = await r.agent.start({ heard: 'از چت جی پی تی جمع فاکتور رو بپرس بنویس تو یادداشت', english: 'ask ChatGPT the total and write it in a note' });
  assert.equal(wrote.length, 1); assert.match(r.seen[1], /went into a file before you had read it/); assert.equal(e.say, 'فایل رو می‌خواد');
});
