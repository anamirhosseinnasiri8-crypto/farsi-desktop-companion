// Modified in the Farsi Desktop Companion derivative (2026). See README and LICENSE.
'use strict';
// Local change: Persian ears, Persian app names, instant scrolling.
const { test } = require('node:test');
const assert = require('node:assert');
const { createPersianListener } = require('../src/persian-ears');
const { buildCatalog } = require('../src/reflex/catalog');
const { ruleAnswers } = require('../src/reflex/rules');
const { decide } = require('../src/reflex/router');

const KEY = 'test-key-that-is-long-enough';
const loud = () => { const b = Buffer.alloc(3200 * 5); for (let i = 0; i < b.length; i += 2) b.writeInt16LE(i % 4 ? 4000 : -4000, i); return b; };
function fakeSocket(reply) {
  const made = [];
  class Socket {
    constructor() { this.sent = []; made.push(this); setImmediate(() => this.onopen && this.onopen()); }
    send(s) {
      const m = JSON.parse(s); this.sent.push(m);
      if (m.setup) setImmediate(() => this.onmessage({ data: '{"setupComplete":{}}' }));
      if (m.realtimeInput && m.realtimeInput.activityEnd) setImmediate(() => reply(this));
    }
    close() { this.closed = true; }
  }
  return { Socket, made };
}
const command = (args) => (s) => s.onmessage({ data: JSON.stringify({ toolCall: { functionCalls: [{ id: '1', name: 'command', args }] } }) });

test('speech becomes one English final, with Persian text kept', async () => {
  const { Socket, made } = fakeSocket(command({ heard: 'بنویس سلام', english: 'type سلام' }));
  const finals = [];
  const l = createPersianListener({ Socket, key: KEY, onFinal: (t, m) => finals.push([t, m.reason]) });
  l.reset(); l.push(loud()); await l.flush(); l.close();
  assert.deepStrictEqual(finals, [['type سلام', 'flush']]);
  const kinds = made[0].sent.slice(1).map((m) => Object.keys(m.realtimeInput)[0]);
  assert.deepStrictEqual(kinds, ['activityStart', 'audio', 'audio', 'activityEnd'], 'a little quiet goes first');
});
test('silence, an empty answer and a dropped connection do nothing', async () => {
  for (const [audio, reply] of [[Buffer.alloc(16000), command({ english: 'open x' })], [loud(), command({ heard: '', english: '' })], [loud(), (s) => s.onclose({ code: 1011, reason: 'bad ' + KEY })]]) {
    const { Socket } = fakeSocket(reply); const finals = [], logs = [];
    const l = createPersianListener({ Socket, key: KEY, onFinal: (t) => finals.push(t), log: (m) => logs.push(m), fetchFn: async () => { throw new Error('offline ' ); } });
    l.reset(); l.push(audio); await l.flush(); l.close();
    assert.deepStrictEqual(finals, []);
    assert.ok(!logs.join().includes(KEY), 'the key is never logged');
  }
});
test('a press the fast ears did not follow is heard again', async () => {
  for (const args of [{ heard: 'must reply', english: 'please reply' }, { heard: 'none', english: 'none' }]) {
    const { Socket } = fakeSocket(command(args)); const finals = [];
    const fetchFn = async () => ({ ok: true, json: async () => ({ candidates: [{ content: { parts: [{ text: '{"heard":"تب جدید","english":"new tab"}' }] } }] }) });
    const l = createPersianListener({ Socket, key: KEY, fetchFn, onFinal: (t) => finals.push(t) });
    l.reset(); l.push(loud()); await l.flush(); l.close();
    assert.deepStrictEqual(finals, ['new tab']);
  }
});
// "Three kilos two hundred" was once heard as 6.2 and answered with a wrong sum (24 Dec 2026).
test('where a number decides, two hearings must agree on it', async () => {
  const { figures } = require('../src/persian-ears'); const run = async (said) => { let n = 0; const { Socket, made } = fakeSocket((s) => command({ heard: 'سه کیلو و دویست گرم', kind: 'simple', ...said[Math.min(n++, said.length - 1)] })(s)); const finals = [], misses = []; const l = createPersianListener({ Socket, key: KEY, onFinal: (t) => finals.push(t), onMiss: (w) => misses.push(w) }); l.reset(); l.push(loud()); await l.flush(); l.close(); return { finals, misses, asked: made.filter((s) => s.sent.some((m) => m.realtimeInput && m.realtimeInput.activityEnd)).length }; };
  const sum = (e) => ({ english: 'calculate ' + e });
  assert.deepEqual((await run([sum('3.2 * 40')])).finals, ['calculate 3.2 * 40']);
  assert.match((await run([sum('6.2 * 40'), sum('3.2 * 40'), sum('3.2*40')])).finals[0], /3\.2/, 'two against the first');
  const none = await run([sum('6.2 * 40'), sum('3.2 * 40'), sum('3.3 * 40')]); assert.deepEqual(none.finals, []); assert.deepEqual(none.misses, ['numbers']);
  const plain = await run([{ english: 'set volume to 30%' }]); assert.deepEqual(plain.finals, ['set volume to 30%']); assert.equal(plain.asked, 1, 'nothing is heard twice without need');
  assert.equal(figures({ task: true, english: 'write to Ali: 45 euros at 8:30' }), '45 8:30'); assert.equal(figures({ english: 'open calculator and calculate 3 + 2 × 7' }), '3+2*7');
});
test('a new press drops the answer to the one before it', async () => {
  let late; const { Socket } = fakeSocket((s) => { late = () => command({ heard: 'x', english: 'open x' })(s); });
  const finals = []; const l = createPersianListener({ Socket, key: KEY, onFinal: (t) => finals.push(t) });
  l.reset(); l.push(loud()); const done = l.flush();
  await new Promise((r) => setTimeout(r, 30)); l.reset(); late(); await done; l.close();
  assert.deepStrictEqual(finals, []);
});
test('Persian Windows app names are found by their English name', () => {
  const apps = buildCatalog([{ name: 'ماشین حساب', appId: 'Microsoft.WindowsCalculator_8wekyb3d8bbwe!App' }, { name: 'امنیت Windows', appId: 'Microsoft.SecHealthUI_8wekyb3d8bbwe!SecHealthUI' }, { name: 'Google Chrome', appId: 'Chrome' }]);
  assert.deepStrictEqual(apps.map((a) => a.name).sort(), ['Calculator', 'Google Chrome', 'Windows Security']);
  const d = decide('open calculator', ruleAnswers('open calculator', { apps }), { final: true, apps, keyed: true });
  assert.ok(d.fire && d.app.appId.startsWith('Microsoft.WindowsCalculator'));
});
test('scroll is instant only as the whole sentence', () => {
  const go = (t) => decide(t, ruleAnswers(t, {}), { final: true, apps: [], keyed: true });
  assert.strictEqual(go('Scroll down.').intent, 'scroll_down'); assert.ok(go('scroll up').fire);
  assert.ok(!go('scroll down to the prices and click buy').fire);
});
test('sums are worked out by code, in the usual order', () => {
  const { calculation } = require('../src/reflex/calc');
  const line = (t) => { const c = calculation(t); return c && c.line; };
  assert.strictEqual(line('calculate 2 + 4 * 5 + 65 / 3'), '2 + 4 × 5 + 65 ÷ 3 ≈ 43.67');
  assert.strictEqual(line('calculate (2 + 4) * 5'), '(2 + 4) × 5 = 30');
  assert.strictEqual(line('Calculate 20% * 850,000.'), '20% × 850000 = 170,000');
  assert.strictEqual(line('what is ۱۲ × ۸?'), '12 × 8 = 96');
  assert.strictEqual(line('calculate 0.1 + 0.2'), '0.1 + 0.2 = 0.3');
  assert.strictEqual(line('calculate 10 - -3 - 2 ^ 3'), '10 - -3 - 2 ^ 3 = 5');
  assert.strictEqual(line('calculate 5 / 0'), 'Cannot divide by zero.');
  for (const t of ['calculate the total', 'what is 5', 'what is process.exit() + 1', 'calculate 2 +', 'calculate 3 4 + 1', 'open calculator']) assert.strictEqual(line(t), null, t);
});
test('open an app and ask for a sum in one breath', async () => {
  const { route, splitClauses } = require('../src/reflex/router');
  const { createReflex } = require('../src/reflex');
  assert.deepStrictEqual(splitClauses('open calculator and calculate 2 + 4 * 5', { keyed: true }), ['open calculator', 'calculate 2 + 4 * 5']);
  assert.strictEqual((await route('calculate 2 + 4', { final: false, apps: [], jev: { systemOne: async () => ({ answers: {} }) } })).fire, false);
  assert.ok(typeof createReflex === 'function');
});
test('words to type or search keep their Persian', () => {
  const { keepWords } = require('../src/persian-ears');
  assert.strictEqual(keepWords('type we have a meeting', 'جلسه داریم'), 'type جلسه داریم');
  assert.strictEqual(keepWords('open notepad and type hello', 'سلام'), 'open notepad and type سلام');
  assert.strictEqual(keepWords('search YouTube for happy music and full screen', 'آهنگ شاد'), 'search YouTube for آهنگ شاد and full screen');
  assert.strictEqual(keepWords('search for قیمت دلار', 'دلار'), 'search for قیمت دلار');
  for (const t of ['open calculator', 'type hello']) assert.strictEqual(keepWords(t, ''), t);
  assert.strictEqual(keepWords('open Chrome', 'کروم'), 'open Chrome');
});
test('words that make it a task, and words that do not', () => {
  const { taskWords } = require('../src/persian-ears');
  for (const s of ['برو تو آبسیدین یادداشت ایده‌ها رو دربیار بده به کلاد', 'منو ببر اونجا', 'اینو پیدا نمی‌کنم', 'به علی پیام بده بگو دیر میام', 'این فایل رو پاک کن', 'متنی که کپی کردم رو بده چت جی پی تی ترجمه کنه', 'از چت جی پی تی بپرس', 'آخرین یادداشتی که نوشتم رو پیدا کن', 'نه، اون یکی رو بزن', 'جواباشونو ببر تو کلاد']) assert.strictEqual(taskWords(s), true, s);
  for (const s of ['ماشین حساب رو وا کن', 'چت جی پی تی رو وا کن', 'کلاد رو باز کن', 'نوت‌پد رو باز کن و بنویس سلام', 'همه رو انتخاب کن و کپی کن', 'صدا رو کم کن', 'تو یوتیوب آهنگ شاد پیدا کن', 'تب بعدی', 'بنویس فردا جلسه دارم']) assert.strictEqual(taskWords(s), false, s);
});
test('a stalled connection: the recording is sent again on a fresh one', async () => {
  let n = 0; const answer = command({ heard: 'پوشه دانلودا رو باز کن', english: 'open downloads folder' });
  const { Socket, made } = fakeSocket((s) => { if (++n > 1) answer(s); }); // the first never answers
  const finals = [];
  const l = createPersianListener({ Socket, key: KEY, hedgeMs: 20, fetchFn: () => new Promise(() => {}), onFinal: (t) => finals.push(t) });
  l.reset(); l.push(loud()); const t = Date.now(); await l.flush();
  assert.deepStrictEqual(finals, ['open downloads folder']); assert.ok(Date.now() - t < 1500); assert.ok(made.length >= 2);
  l.close();
});
test('the downloads folder is not the list of downloads in the browser', async () => {
  const { Socket } = fakeSocket(command({ heard: 'برو پوشه دانلودها', english: 'open browser downloads' })); const finals = [];
  const l = createPersianListener({ Socket, key: KEY, onFinal: (t) => finals.push(t) }); l.reset(); l.push(loud()); await l.flush(); l.close();
  assert.deepStrictEqual(finals, ['open downloads folder']);
});
test('looking for something inside an app is a task, not a web search', () => {
  const { taskWords } = require('../src/persian-ears');
  for (const s of ['دنبال چتی بگرد که من عکس هتل ساختم', 'توی آبسیدین دنبال هتل بگرد', 'دو تا نیو چت وا کن', 'اون فایل قیمت‌ها رو پیدا کن']) assert.equal(taskWords(s), true, s);
  for (const s of ['بگرد دنبال بلیت مشهد', 'توی یوتیوب آموزش برنز سرچ کن', 'ماشین حساب رو باز کن', 'نوت‌پد رو باز کن']) assert.equal(taskWords(s), false, s);
});
test('a connection stands ready before the first press', () => {
  const { createPersianListener } = require('../src/persian-ears'); let made = 0; class S { constructor() { made++; this.readyState = 0; } send() {} close() {} }
  const l = createPersianListener({ key: 'k', Socket: S }); assert.equal(made, 0); l.warm(); assert.equal(made, 1); l.warm(); assert.equal(made, 1); l.close();
});

test('idle disconnects back off for half an hour and a real press skips the delay', async t => {
  t.mock.timers.enable({ apis: ['Date','setInterval'], now: 100000 });
  const { Socket, made } = fakeSocket(command({ heard: 'وا کن', english: 'open notes' }));
  const finals = [], log = [];
  const listener = createPersianListener({ Socket, key: KEY, log: m => log.push(m), onFinal: text => finals.push(text) });
  listener.warm();
  for (let i=0; i<120; i++) {
    const s = made.at(-1);
    if (!s.closed) s.onclose({ code: 1006 });
    t.mock.timers.tick(15000);
  }
  assert.ok(made.length >= 3 && made.length <= 5, 'connections: ' + made.length);
  assert.ok(log.some(m => m.includes('idle') && m.includes('1006')));
  listener.reset(); listener.push(loud()); await listener.flush(); listener.close();
  assert.deepStrictEqual(finals, ['open notes']);
});

test('a fallback without Persian speech never becomes a command', async () => {
  const { Socket } = fakeSocket(s => s.onclose({ code:1006 }));
  const fetchFn = async () => ({ ok:true, json:async () => ({ candidates:[{ content:{ parts:[{ text:JSON.stringify({heard:'',english:'open notes'}) }] } }] }) });
  const commands=[], misses=[];
  const l = createPersianListener({Socket, key:KEY, fetchFn, onFinal:x=>commands.push(x),onMiss:x=>misses.push(x)});
  l.reset(); l.push(loud()); await l.flush(); l.close();
  assert.deepStrictEqual(commands,[]);
  assert.equal(misses.length,1);
});
test('speech errors report only known categories without secrets or guessed causes', async () => {
  for (const [message,expected] of [['Access denied','HTTP 403'],['User location is not supported','HTTP 403 region'],['API key not valid','HTTP 403 credential']]) {
    const { Socket } = fakeSocket(s => s.onclose({ code:1006 }));
    const log=[],misses=[];
    const fetchFn=async()=>({ok:false,status:403,json:async()=>({error:{message:message+' '+KEY}})});
    const l=createPersianListener({Socket,key:KEY,fetchFn,log:m=>log.push(m),onMiss:x=>misses.push(x)});
    l.reset(); l.push(loud()); await l.flush(); l.close();
    assert.deepStrictEqual(misses,[expected]);
    assert.ok(!log.join(' ').includes(KEY));
  }
});

test('connection readiness is recorded only after a setup acknowledgement, without speech or app names',async()=>{
  const {Socket,made}=fakeSocket(()=>{});
  const notes=[];
  const l=createPersianListener({Socket,key:KEY,names:()=> 'private app',log:x=>notes.push(x)});
  l.warm();
  assert.ok(!notes.some(x=>x.includes('listener ready')));
  await new Promise(resolve=>setImmediate(resolve));
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(notes.filter(x=>x.includes('listener ready')).length,1);
  assert.ok(!notes.join().includes('private app'));
  assert.ok(made[0].sent.every(x=>!x.realtimeInput));
  l.close();
});

test('the usual end of an unused connection is no failure: another one stands ready within a quarter of a minute', async t => {
  t.mock.timers.enable({ apis: ['Date','setInterval'], now: 100000 });
  const { Socket, made } = fakeSocket(() => {}); const l = createPersianListener({ Socket, key: KEY });
  const settle = async () => { for (let i = 0; i < 4; i++) await new Promise((r) => setImmediate(r)); };
  l.warm(); await settle(); let bare = 0;
  for (let i = 0; i < 80; i++) {   // twenty minutes, Google closing each one at 120 s
    t.mock.timers.tick(15000); await settle(); const s = made.at(-1);
    if (s.born == null) s.born = Date.now(); if (!s.closed && Date.now() - s.born >= 120000) { s.closed = true; s.onclose({ code: 1008 }); }
    if (s.closed) bare++;
  }
  l.close(); assert.ok(made.length >= 9 && made.length <= 13, 'connections: ' + made.length); assert.ok(bare <= made.length, 'without one: ' + bare);
});
test('the log shows what was heard, but no secret, no long number and no dictated words', async () => {
  const hear = async (heard, english) => { const log = []; const { Socket } = fakeSocket(command({ heard, english })); const l = createPersianListener({ Socket, key: KEY, log: (m) => log.push(m) }); l.reset(); l.push(loud()); await l.flush(); l.close(); return log.join(' '); };
  assert.match(await hear('ماشین نه حساب رو باز کن', 'open Calculator'), /ماشین نه حساب.*open Calculator/);
  assert.doesNotMatch(await hear('رمز من گلابیه بازش کن', 'open X'), /گلابی/);
  assert.doesNotMatch(await hear('به علی زنگ بزن ۹۱۲۳۴۵۶۷۸۹', 'call 9123456789'), /۹۱۲۳۴|91234/);
  assert.doesNotMatch(await hear('به علی پیام بده دیر میام خونه', 'tell him I come home late'), /دیر میام|late/);
});
test('a sum for the calculator itself is typed there, in digits, and two hearings agree on it', () => {
  const { keepWords, figures, SYSTEM } = require('../src/persian-ears');
  assert.equal(keepWords('open calculator and type 235*4=', 'دویست و سی و پنج ضربدر چهار'), 'open calculator and type 235*4=');
  assert.equal(figures({ english: 'open calculator and type 235*4=' }), '235*4'); assert.equal(figures({ english: 'open notepad and type سلام' }), ''); assert.match(SYSTEM, /type 235\*4=/);
  const { splitClauses, typePayload } = require('../src/reflex/router'); assert.deepEqual(splitClauses('open calculator and type (12+3)*4=', { keyed: true }).map(typePayload), [null, '(12+3)*4=']);
});
