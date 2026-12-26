// Modified in the Farsi Desktop Companion derivative (2026). See README and LICENSE.
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const { instant, isInstant, LIST, PHRASES, PATTERNS, answerFor } = require('../src/reflex/instant');
const { route, splitClauses } = require('../src/reflex/router');
const { endsMidPhrase } = require('../src/reflex/rules');
const { createExecutor } = require('../src/reflex/executor');
const { askBrain } = require('../src/persian-brain');
const APPS = [{ key: 'calculator', name: 'Calculator', localName: 'ماشین حساب', appId: 'c', describe: 'Calculator (calculator)' }, { key: 'word', name: 'Word', appId: 'w', describe: 'Word (word, microsoft word)' }, { key: 'notepad', name: 'Notepad', appId: 'n', describe: 'Notepad (notepad, note pad)' }];
const noModel = { systemOne: async () => { throw new Error('a model was asked'); } };

test('every ready-made phrase fires its own action with no model', async () => {
  const seen = new Set();
  for (const [phrases] of LIST) for (const p of phrases.split('|')) {
    assert.ok(!seen.has(p), 'twice: ' + p); seen.add(p);
    const d = await route(p, { final: true, keyed: true, apps: APPS, jev: noModel });
    assert.strictEqual(d.intent, 'instant', p); assert.strictEqual(d.text, phrases.split('|')[0], p); assert.ok(d.fire);
    assert.deepStrictEqual(splitClauses(p, { keyed: true }), [p]);
    assert.strictEqual(endsMidPhrase(p, { keyUp: true }), false, 'would wait for more: ' + p);
  }
  assert.ok(PHRASES.length + PATTERNS.length >= 100);
});
test('only keys the key sidecar accepts', () => {
  const ps = fs.readFileSync(path.join(__dirname, '../src/reflex/hands.ps1'), 'utf8');
  const line = /\$PressVk = (.+)/.exec(ps)[1];
  const ok = new Set((line.match(/0x[0-9A-F]{2}(?!\.\.)/g) || []).map(Number));
  for (const m of line.matchAll(/0x([0-9A-F]{2})\.\.0x([0-9A-F]{2})/g)) for (let v = parseInt(m[1], 16); v <= parseInt(m[2], 16); v++) ok.add(v);
  for (const [p, , act] of LIST) for (const combo of act.keys || []) for (const v of combo) assert.ok(ok.has(v), p + ' needs key ' + v);
  for (const [p, , act] of LIST) if (act.hands) assert.ok(ps.includes("'" + act.hands[0] + "' {"), p);
});
test('steps joined with and', () => {
  const cut = (t) => splitClauses(t, { keyed: true });
  assert.deepStrictEqual(cut('select all and copy'), ['select all', 'copy']);
  assert.deepStrictEqual(cut('open notepad and paste'), ['open notepad', 'paste']);
  assert.deepStrictEqual(cut('select all, copy and close window'), ['select all', 'copy', 'close window']);
  assert.deepStrictEqual(cut('type salt and undo'), ['type salt and undo']);
  assert.deepStrictEqual(cut('search for copy and paste tricks'), ['search for copy and paste tricks']);
});
test('phrases with words in them', () => {
  assert.deepStrictEqual(instant('go to tab 3').act.keys, [[0x11, 0x33]]);
  assert.deepStrictEqual(instant('set volume to 30%').act.hands, ['volume', { to: 30 }]);
  assert.strictEqual(instant('set volume to 300%'), null);
  assert.deepStrictEqual(instant('close calculator', APPS).act.hands, ['win.close', { titles: ['Calculator', 'ماشین حساب'], exe: 'calculator' }]);
  assert.strictEqual(instant('close Word', APPS).act.hands[1].exe, 'winword');
  assert.strictEqual(instant('close the thing nobody has', APPS), null);
  for (const t of ['close tab', 'close it', 'close all windows', 'copy the file to my desktop', 'delete everything', 'shut down', 'scroll down to the prices']) assert.strictEqual(isInstant(t), false, t);
  assert.match(instant('translate سلام to English').act.url, /tl=en&text=%D8%B3/);
  assert.match(answerFor('time', null, new Date(2026, 11, 24, 9, 5)), /۹:۰۵/);
  assert.match(answerFor('battery', { percent: 80, charging: true }), /۸۰/);
});
test('the executor does what the table says, and says why when it cannot', async () => {
  const sent = [], started = [];
  const hands = { request: async (op, p) => { sent.push([op, p]); return op === 'win.close' ? { ok: false } : { ok: true, percent: 50 }; } };
  const x = createExecutor({ probe: { request: async () => ({ hwnd: 1 }) }, hands, shell: {}, spawnFn: (...a) => { started.push(a.slice(0, 2)); return { unref() {} }; } });
  const run = (t) => x.run({ intent: 'instant', act: instant(t, APPS).act });
  assert.ok((await run('copy')).ok); assert.deepStrictEqual(sent[0], ['keys.press', { keys: [0x11, 0x43] }]);
  assert.ok((await run('open downloads folder')).ok); assert.deepStrictEqual(started[0], ['explorer.exe', ['shell:Downloads']]);
  const no = await run('close word'); assert.strictEqual(no.ok, false); assert.ok(no.line);
  assert.match((await run('battery level')).line, /۵۰/);
});
test('the helper: answer, asked again, bad key, no key', async () => {
  const reply = (o) => ({ ok: true, body: (async function* () { yield Buffer.from('data: ' + JSON.stringify({ type: 'response.output_text.delta', delta: '```json\n' + JSON.stringify(o) + '\n```' }) + '\n\n'); })() });
  const key = 'k'.repeat(30); let body;
  const a = await askBrain({ heard: 'ماشین نه حساب رو وا کن', english: 'open machine', apps: APPS, key, fetchFn: async (u, o) => { body = JSON.parse(o.body); return reply({ command: 'open Calculator', say: 'باز کردم.' }); } });
  assert.strictEqual(a.command, 'open Calculator'); assert.ok(body.instructions.includes('Calculator; Word; Notepad')); assert.ok(!JSON.stringify(body).includes(key));
  let n = 0; const b = await askBrain({ heard: 'x', key, fetchFn: async () => (++n === 1 ? { ok: false, status: 503 } : reply({ command: '', say: 'سلام' })) });
  assert.strictEqual(b.say, 'سلام'); assert.equal(b.model, 'gpt-6.2-sol'); n = 0;
  const slow = await askBrain({ heard: 'x', key, spareAfterMs: 10, fetchFn: () => (++n === 1 ? new Promise(() => {}) : Promise.resolve(reply({ command: 'undo', say: '' }))) });
  assert.strictEqual(slow.command, 'undo');
  assert.strictEqual((await askBrain({ heard: 'x', key, fetchFn: async () => ({ ok: false, status: 401 }) })).error, 'bad key');
  assert.strictEqual((await askBrain({ heard: 'x', key, giveUpMs: 20, fetchFn: () => new Promise(() => {}) })).error, 'no answer');
  assert.strictEqual((await askBrain({ heard: 'x', key: null })).error, 'no key');
});
test('an app opens by its full name, however long', async () => {
  const apps = APPS.concat({ key: 'artcam', name: 'Autodesk ArtCAM Premium 2018', appId: 'a', describe: 'Autodesk ArtCAM Premium 2018' });
  const d = await route('open Autodesk ArtCAM Premium 2018', { final: true, keyed: true, apps, jev: noModel });
  assert.strictEqual(d.app.key, 'artcam'); assert.ok(d.fire);
  assert.ok(instant('close Autodesk ArtCAM Premium 2018', apps));
});
test('a very long sentence is cut at once', () => {
  const t0 = Date.now();
  splitClauses(Array(400).fill('salt, pepper and then some words').join(' and '), { keyed: true });
  splitClauses('open notepad and ' + Array(400).fill('undo').join(' and '), { keyed: true });
  assert.ok(Date.now() - t0 < 1500, 'took ' + (Date.now() - t0) + 'ms');
});
test('a browser that is open comes to the front instead of opening once more', async () => {
  const { createExecutor } = require('../src/reflex/executor'); const run = async (name, open) => { const did = []; const side = { request: async (op, p) => { if (op === 'win.activate' || op === 'win.place') { did.push('front'); return { ok: open, hwnd: open ? 5 : 0 }; } return { ok: true, hwnd: 1, process: 'x', title: '' }; } };
    const e = createExecutor({ probe: side, hands: side, shell: {}, spawnFn: () => { did.push('start'); return { unref() {}, on() {} }; } }); await e.run({ intent: 'open_app', app: { name, appId: 'x' } }); return did.join(); };
  assert.equal(await run('Google Chrome', true), 'front'); assert.equal(await run('Google Chrome', false), 'front,start'); assert.equal(await run('Notepad', true), 'front'); assert.equal(await run('Notepad', false), 'front,start'); assert.equal(await run('File Explorer', true), 'start');
});
test('writing into a chat program goes to the brain, other quick writing stays quick', () => {
  const fs = require('fs'), path = require('path'); const s = fs.readFileSync(path.join(__dirname, '..', 'index.js'), 'utf8').replace(/\r\n/g, '\n');
  const f = new Function('require', s.slice(s.indexOf('const INSIDE = '), s.indexOf('\n}\n', s.indexOf('function beyondQuick(')) + 3) + '\nreturn beyondQuick;')((x) => require(path.join(__dirname, '..', x)));
  for (const [e, h] of [['open Claude and type سلام and press enter', 'توی کلاد یه چت تازه باز کن و سلام بفرست'], ['open Telegram and type دیر میام and press enter', 'تلگرام رو باز کن بنویس دیر میام'], ['open Claude and press enter', 'کلاد رو باز کن یه گفت‌وگوی جدید']]) assert.equal(f(e, h), true, e);
  for (const [e, h] of [['open Notepad and type سلام', 'نوت پد رو باز کن بنویس سلام'], ['type I use ChatGPT daily', 'بنویس آی یوز'], ['open Claude', 'کلاد رو باز کن'], ['new chat', 'یه چت تازه باز کن']]) assert.equal(f(e, h), false, e);
});
test('an empty purse is not a bad key', async () => {
  const { askBrain, thinkLive } = require('../src/persian-brain'); const fetchFn = async () => ({ ok: false, status: 403, text: async () => '{"error":{"message":"insufficient balance","type":"billing_error"}}' });
  assert.equal((await askBrain({ heard: 'x', key: 'k', fetchFn })).error, 'no credit'); assert.equal((await thinkLive({ system: 's', user: 'u', key: 'k', fetchFn })).error, 'no credit');
});
test('the steps and the one-command helper ask Sol at low effort, once', async () => {
  const { askBrain, thinkLive } = require('../src/persian-brain'); const asked = [];
  const live = async (u, o) => { const b = JSON.parse(o.body); asked.push(b.model + ' ' + b.reasoning.effort); return { ok: true, body: (async function* () { yield Buffer.from('data: ' + JSON.stringify({ type: 'response.output_text.delta', delta: '{"command":"undo","do":[{"a":"done","say":"x"}]}' }) + '\n\ndata: [DONE]\n\n'); })() }; };
  const a = await thinkLive({ system: 's', user: 'u', key: 'k', fetchFn: live }); assert.equal((await a.next()).a, 'done'); a.close(); assert.deepEqual(asked, ['gpt-6.2-sol low']);
  asked.length = 0; assert.equal((await askBrain({ heard: 'x', key: 'k', fetchFn: live })).command, 'undo'); assert.deepEqual(asked, ['gpt-6.2-sol low']);
});
// Lost on the way: a sign comes within 2.2 s nine times in ten, or it takes 7 s and more (25 Dec 2026).
test('a question that gets no sign of life is asked somewhere else soon', async () => {
  const { thinkLive } = require('../src/persian-brain'); const asked = []; const t0 = Date.now();
  const fetchFn = async (u, o) => { asked.push(o.headers.session_id); o.onSend(); if (asked.length === 1) return new Promise((_, no) => o.signal.addEventListener('abort', () => no(new Error('aborted')))); return { ok: true, body: (async function* () { yield Buffer.from('data: ' + JSON.stringify({ type: 'response.output_text.delta', delta: '{"do":[{"a":"done","say":"x"}]}' }) + '\n\n'); })() }; };
  const a = await thinkLive({ system: 's', user: 'u', key: 'k', fetchFn, double: false, signMs: 60 }); assert.equal((await a.next()).a, 'done'); a.close();
  assert.equal(asked.length, 2); assert.notEqual(asked[0], asked[1]); assert.ok(Date.now() - t0 < 1000);
});
test('the helper hears which task went just before, so that "why did you not" is no question', async () => {
  const { askBrain } = require('../src/persian-brain'); let body; const fetchFn = async (u, o) => { body = JSON.parse(o.body); return { ok: true, body: (async function* () { yield Buffer.from('data: ' + JSON.stringify({ type: 'response.output_text.delta', delta: '{"command":"","say":"باشه","task":true}' }) + '\n\n'); })() }; };
  const a = await askBrain({ heard: 'چرا جوابشو ندادی', key: 'k', fetchFn, after: { heard: 'بفرستش', say: 'فرستادم' } }); assert.equal(a.task, true); assert.match(body.instructions, /"after" is the task/); assert.match(body.input[0].content, /بفرستش/);
});
// The route puts a question in its queue, and takes it up a moment later or never (25 Dec 2026).
const queueing = (asked, plan) => async (u, o) => { const b = JSON.parse(o.body), after = plan(asked.length); asked.push(b.model + ' ' + b.reasoning.effort); const ev = (x) => Buffer.from('event: x\ndata: ' + JSON.stringify(x) + '\n\n'); return { ok: true, body: (async function* () { yield ev({ type: 'response.created' }); if (after) { yield ev({ type: 'response.queued' }); await new Promise((r) => setTimeout(r, after).unref()); } yield ev({ type: 'response.in_progress' }); yield ev({ type: 'response.output_text.delta', delta: '{"command":"undo","do":[{"a":"done","say":"x"}]}' }); })() }; };
test('a question left in the queue is asked again beside it, of the same model', async () => {
  const { askBrain, thinkLive } = require('../src/persian-brain'); const never = 9e6;
  const go = async (plan, more = {}) => { const a1 = [], a2 = [], how = { key: 'k', queueMs: 30, double: false, ...more }; const a = await thinkLive({ system: 's', user: 'u', fetchFn: queueing(a1, plan), ...how }); const step = a.next ? await a.next() : null; if (a.close) a.close(); const b = await askBrain({ heard: 'x', fetchFn: queueing(a2, plan), ...how }); return { a, step, b, a1, a2 }; };
  const t0 = Date.now();
  // Taken up in time: one question and no more.
  let x = await go(() => 10); assert.equal(x.step.a, 'done'); assert.equal(x.b.command, 'undo'); assert.deepEqual([x.a1.length, x.a2.length], [1, 1]);
  // Left there once, or four times in a row: asked again, no other model ever.
  for (const n of [1, 4]) { x = await go((k) => (k < n ? never : 0)); assert.equal(x.step.a, 'done'); assert.equal(x.b.command, 'undo'); assert.deepEqual(x.a1, Array(n + 1).fill('gpt-6.2-sol low')); assert.deepEqual(x.a2, Array(n + 1).fill('gpt-6.2-sol low')); }
  // The first one comes after all, before the second: it still counts.
  x = await go((k) => (k ? never : 60)); assert.equal(x.step.a, 'done'); assert.equal(x.b.command, 'undo'); assert.deepEqual([x.a1.length, x.a2.length], [2, 2]);
  // Never: an end, not a loop.
  x = await go(() => never, { giveUpMs: 500 }); assert.equal(x.a.error, 'no answer'); assert.equal(x.b.error, 'no answer'); assert.deepEqual([x.a1.length, x.a2.length], [9, 9]);
  // In rough minutes two from the start.
  x = await go(() => 0, { double: true }); assert.deepEqual([x.a1.length, x.a2.length], [2, 2]); assert.equal(x.step.a, 'done');
  assert.ok(Date.now() - t0 < 4000);
});

test('typed chat writing reaches steps before instant commands while arithmetic stays local', async () => {
  const s = fs.readFileSync(path.join(__dirname, '..', 'index.js'), 'utf8').replace(/\r\n/g,'\n');
  const begin = s.indexOf('const INSIDE = ');
  const checks = s.slice(begin,s.indexOf('\n}\n',s.indexOf('function beyondQuick('))+3);
  const start = s.indexOf("if (PERSIAN && !learnedNow && source === 'typed'");
  const branch = s.slice(start,s.indexOf('if (PERSIAN && await wantsSteps',start));
  const ready = s.slice(s.indexOf('async function readyMade('),s.indexOf('async function routeUtterance('));
  const engine = { enabled: () => true, handle: async text => {
    const result = await route(text, { final:true, keyed:true, apps:[] });
    calls.push(result.intent + ' ' + result.answer);
    return { handled: result.fire };
  }};
  const run = new Function('require','taskWords','runSteps','getReflex','splitClauses','isInstant','calculation', checks + ready +
    "let reflexTurn; const forLog=String, agent=null, guide=null, win=null, openMicSource=()=>false, restoreKnotState=()=>{}, routeLog=()=>{};" +
    "return async text => {const source='typed', PERSIAN=true, learnedNow=false, heardAt=0, uttId=1;" + branch + "}")(
    x => require(path.join(__dirname,'..',x)),require('../src/persian-ears').taskWords,
    async text => calls.push('steps ' + text),() => engine, splitClauses, isInstant, require('../src/reflex/calc').calculation);
  const calls = [];
  await run('open Claude and type hello');
  await run('calculate 2 + 3');
  assert.deepEqual(calls,['steps open Claude and type hello','calculate 2 + 3 = 5']);
});

test('live timings separate socket, headers, first content and first step without logging request data', async t => {
  const { thinkLive } = require('../src/persian-brain');
  const http = require('node:http');
  const server = http.createServer((req,res) => {
    req.resume();
    res.writeHead(200, { 'Content-Type': 'text/event-stream' });
    const emit = delta => res.write('data: ' + JSON.stringify({ type: 'response.output_text.delta', delta }) + '\n\n');
    emit('');
    setTimeout(() => {
      emit('{"say":"sample private text","do":[');
      setTimeout(() => { emit('{"a":"done"}]}'); res.end(); }, 20);
    }, 20);
  });
  await new Promise(resolve => server.listen(0,'127.0.0.1',resolve));
  t.after(() => { server.close(); server.closeAllConnections(); });
  const fetchFn = (_,options) => fetch('http://127.0.0.1:' + server.address().port, options);
  for (let i=0;i<2;i++) {
    const result = await thinkLive({ key:'test-only', system:'s', user:'u', fetchFn, giveUpMs:4000, double:false });
    assert.equal((await result.next()).a,'done');
    assert.equal(await result.next(),null);
    const m = result.timing;
    assert.ok(m && m.sendMs >= 0 && m.headersMs >= m.sendMs && m.firstTextMs >= m.headersMs && m.stepMs >= m.firstTextMs);
    assert.ok(Object.values(m).every(Number.isFinite));
    result.close();
    await new Promise(resolve => setImmediate(resolve));
  }
});

test('a finished plan releases its connection for reuse, cancellation stops immediately', async t => {
  const { thinkLive } = require('../src/persian-brain');
  const http = require('node:http');
  let connections = 0, signal;
  const server = http.createServer((req,res) => {
    req.resume();
    res.writeHead(200, { 'Content-Type':'text/event-stream' });
    res.write('data: '+JSON.stringify({type:'response.output_text.delta',delta:'{"do":[{"a":"done"}]}'})+'\n\n');
    setTimeout(() => res.end('data: [DONE]\n\n'), 35);
  });
  server.on('connection',()=>connections++);
  await new Promise(resolve => server.listen(0,'127.0.0.1',resolve));
  t.after(() => { server.close(); server.closeAllConnections(); });
  const fetchFn = (_,options) => { signal = options.signal; return fetch('http://127.0.0.1:' + server.address().port, options); };
  for (const complete of [true,false]) {
    const result = await thinkLive({ key:'test-only', system:'s', user:'u', fetchFn, giveUpMs:4000, double:false });
    assert.equal((await result.next()).a,'done');
    result.close({ complete });
    assert.equal(signal.aborted,!complete);
    assert.equal(await result.next(),null);
    if (complete) await new Promise(resolve=>setTimeout(resolve,130));
  }
  assert.equal(connections,1);
});
test('questions of one run are told to belong together, and a connection that does not come up is not waited for', async () => {
  const { thinkLive } = require('../src/persian-brain'); const got = []; const ev = (x) => Buffer.from('data: ' + JSON.stringify(x) + '\n\n'); const answer = async function* () { yield ev({ type: 'response.output_text.delta', delta: '{"do":[{"a":"done","say":"x"}]}' }); };
  const fetchFn = async (u, o) => { got.push([o.headers.session_id, JSON.parse(o.body).prompt_cache_key]); o.onSend?.(); return { ok: true, body: answer() }; }; const how = { system: 's', user: 'u', key: 'k', double: false };
  for (const thread of ['a', 'a', undefined, undefined]) (await thinkLive({ ...how, fetchFn, thread })).close();
  assert.deepEqual(got[0], ['a', 'a']); assert.deepEqual(got[1], got[0]); assert.ok(got[2][0].length > 20); assert.deepEqual(got[3], got[2]); assert.equal(got[2][0], got[2][1]);
  let n = 0; const t0 = Date.now(); const a = await thinkLive({ ...how, fetchFn: (u, o) => (n++ ? fetchFn(u, o) : new Promise((_, no) => o.signal.addEventListener('abort', () => no(new Error('aborted'))))) }); assert.equal((await a.next()).a, 'done'); a.close(); assert.equal(n, 2); assert.ok(Date.now() - t0 < 2500);
});
test('a window command with a name moves that program\'s window, never the one in front', async () => {
  const many = [...APPS, { name: 'Google Chrome', appId: 'g' }, { name: 'ArtCAM Pro', appId: 'p' }, { name: 'ArtCAM Files', appId: 'f' }]; const go = (t) => route(t, { final: true, keyed: true, apps: many, jev: noModel });
  for (const [t, how] of [['snap left Chrome', 'left'], ['snap Chrome to the right', 'right'], ['move Chrome to the left side of the screen', 'left'], ['maximize Google Chrome', 'max'], ['minimize chrome', 'min'], ['switch to Chrome', 'front']]) { const d = await go(t); assert.equal(d.intent, 'instant', t); assert.deepEqual(d.act.hands, ['win.place', { titles: ['Google Chrome'], exe: 'chrome', do: how }], t); }
  assert.deepEqual((await go('close Chrome')).act.hands[0], 'win.close');
  for (const t of ['snap left Foobar', 'maximize ArtCAM', 'minimize the picture']) { const d = await go(t); assert.equal(d.fire, false, t); assert.equal(d.intent, 'none', t); }
  for (const t of ['maximize this window', 'minimize it', 'snap left', 'maximize the current window']) assert.equal(instant(t, many), null, t);
  assert.equal(isInstant('minimize Chrome'), true); assert.equal(isInstant('switch to dark mode'), false);
  // Not open yet: opened once, then put in its place.
  let up = 0; const sent = [], started = []; const hands = { request: async (op, p) => { sent.push([op, p.do]); return ++up < 3 ? { ok: false, none: true } : { ok: true }; } };
  const x = createExecutor({ probe: { request: async () => ({ hwnd: 1 }) }, hands, shell: {}, spawnFn: (...a) => { started.push(a[1]); return { unref() {} }; } });
  assert.ok((await x.run({ intent: 'instant', act: instant('snap left Chrome', many).act })).ok); assert.deepEqual(started, [['shell:AppsFolder\\g']]); assert.equal(sent.length, 3);
  up = -99; started.length = 0; const no = await x.run({ intent: 'instant', act: instant('minimize Chrome', many).act }); assert.equal(no.ok, false); assert.ok(no.line); assert.equal(started.length, 0);
});
test('a program that is open comes to the front; words to be typed get a window of their own', async () => {
  const go = async (d, open) => { const sent = [], started = []; const x = createExecutor({ probe: { request: async () => ({ hwnd: 1 }) }, hands: { request: async (op, p) => { sent.push(op + ' ' + (p.do || '')); return open ? { ok: true, hwnd: 5 } : { ok: false, none: true }; } }, shell: {}, spawnFn: (...a) => { started.push(a[1]); return { unref() {} }; } }); const r = await x.run({ intent: 'open_app', app: APPS[0], clause: 'open calculator', ...d }); assert.ok(r.ok); return [sent.length, started.length]; };
  assert.deepEqual(await go({}, true), [1, 0]); assert.deepEqual(await go({}, false), [1, 1]); assert.deepEqual(await go({ typesNext: true }, true), [0, 1]); assert.deepEqual(await go({ clause: 'open a new calculator' }, true), [0, 1]);
});

test('words said while a task runs: ready-made ones as ever, others are asked about, and what belongs to it stays', async () => {
  const s = fs.readFileSync(path.join(__dirname, '..', 'index.js'), 'utf8').replace(/\r\n/g, '\n'), from = s.indexOf('const STOP_STEPS = '), body = s.slice(from, s.indexOf('function getSteps()')) + s.slice(s.indexOf('const NEVER_MIND = '), s.indexOf('// Two parts or more, and one of them'));
  const go = async (text, heard, is, { recent = true, quick = false, answering = false } = {}) => {
    const did = []; const steps = { active: () => true, stop: (w) => did.push('stop ' + w), hears: async (h) => { did.push('asked ' + h); return is; }, recent: () => recent };
    const f = new Function('PERSIAN', 'steps', 'did', 'heard', 'quick', 'answering', "const agent=null,guide=null,flash=()=>{},restoreKnotState=()=>{},getListener=()=>({heard:()=>heard}),openMicSource=()=>false,allQuick=async()=>quick,runSteps=async(t)=>did.push('run '+t);let stepsAnswer=answering?(a)=>did.push('answer '+a):null;" + body + ';return stepsHear;')(true, steps, did, heard, quick, answering);
    return [await f(text, 'voice'), ...did];
  };
  assert.deepEqual(await go('why did you not', 'چرا ندادی', 'same'), [true, 'asked چرا ندادی']);
  assert.deepEqual(await go('go to Telegram and write', 'برو تلگرام بنویس', 'new'), [false, 'asked برو تلگرام بنویس', 'stop newer']);
  assert.deepEqual(await go('and now a table', 'حالا جدولش کن', 'over'), [true, 'asked حالا جدولش کن', 'run and now a table']);
  assert.deepEqual(await go('open Chrome', 'کروم رو باز کن', 'same', { quick: true }), [false, 'stop newer']);
  assert.deepEqual(await go('stop', 'وایسا', 'same'), [true, 'stop said']);
  assert.deepEqual(await go('yes', 'آره', 'same', { answering: true }), [true, 'answer yes']);
});
