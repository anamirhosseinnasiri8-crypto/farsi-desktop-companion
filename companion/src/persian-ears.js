// Modified in the Farsi Desktop Companion derivative (2026). See README and LICENSE.
'use strict';
// Persian ears (added locally, not part of upstream Nus).
//
// Nus hears English only: its Whisper is an English model and its instant
// commands are English rules. This listener replaces it. While the talk key is
// down the microphone is streamed to Gemini Live, which answers with one short
// ENGLISH command ("ماشین حساب رو باز کن" -> "open calculator"). The rest of
// Nus then works unchanged.
//
// Same shape as createListener() in reflex/listen.js: push, flush, reset, whole,
// available, resident. One connection per press, opened ahead of time, so no
// press remembers the one before it.
//
// The Google AI Studio key is read from a file, never logged:
//   NUS_FA_KEY_FILE, else %USERPROFILE%\opendive-voice-bridge\gemini-key.txt
const fs = require('fs');
const os = require('os');
const path = require('path');
const { rms16, pcmToWav } = require('./wav');
const { forLog } = require('./experience');
const { PHRASES, PATTERNS, isInstant } = require('./reflex/instant');

const MODEL = process.env.NUS_FA_MODEL || 'gemini-4-live';
const HOST = 'wss://generativelanguage.googleapis.com/ws/google.ai.generativelanguage.v1beta.GenerativeService.BidiGenerateContent';
const RATE = 16000;
const BYTES_PER_MS = (RATE * 2) / 1000;
const SPEECH_RMS = 250;          // quieter than this is room noise
// Sums and amounts were misheard one time in six (24 Dec 2026, 24 sentences: "two hundred grams" as "three hundred"),
// each time another way. So where a number decides, two hearings have to agree on it. What is compared:
const TYPED_SUM = /\btype\s+[-(\d.,\s]*\d\s*[-+*\/×÷%][-+*\/×÷%().,\d\s]*\d/i;   // a sum to be put into a program: digits, not the words for them
function figures(r) {
  const e = String((r && r.english) || ''); if (!(r && r.task) && !/\bcalculate\b/i.test(e) && !TYPED_SUM.test(e)) return '';
  const latin = e.replace(/[۰-۹]/g, (d) => '۰۱۲۳۴۵۶۷۸۹'.indexOf(d)).replace(/٫/g, '.');
  const sum = /\b(?:calculate|type)\s+([-\d.,\s+*\/()%×÷]*\d[\d.,\s+*\/()%×÷-]*)/i.exec(latin); if (sum) return sum[1].replace(/[\s,()]/g, '').replace(/×/g, '*').replace(/÷/g, '/');
  return (latin.match(/\d+(?:[.,:]\d+)*/g) || []).sort().join(' ');
}
const MIN_SPEECH_MS = 300;       // a click or a cough is not a command
const ANSWER_MS = 9000;          // after the key is up, wait no longer than this
const LEAD_IN = Buffer.alloc(RATE * 2 * 0.4); // a little quiet first: without it the opening words were misheard
const SECOND_MODEL = process.env.NUS_FA_SECOND_MODEL || 'gemini-3.5-flash-lite';
const SPARE_SECOND = 'gemini-3.1-flash-lite'; // when that one is overloaded (HTTP 503)
const SECOND_MS = 6000;
// At speaking speed the answer comes in 0.2 to 0.9 s (24 Dec 2026). Later than this the connection
// has stalled: the recording goes out again, on a fresh one and to the second model; first usable answer wins.
const HEDGE_MS = 1500;
// Google closes a connection nobody speaks on after exactly 120 s (seen here on 24 Dec 2026, others report the same).
// So a waiting one is replaced a little before that, and such a close is no failure.
const REFRESH_MS = 105 * 1000, IDLE_LIMIT_MS = 100 * 1000;

const SYSTEM = [
  'You are the ears of a Windows computer assistant. The user speaks Persian, often mixed with English app names.',
  'Turn the recording into one English instruction, worded as an imperative.',
  'First decide the kind. "simple": the ready wordings below, one or two or three of them, do ALL of what was said, nothing left over. "task": anything more. It is a task when text or an answer is carried from one place to another, when someone or something is to be asked, told or written to (ChatGPT, Claude, a person), when a note, file, setting or button is to be found, read or deleted, when they want to be taken to a place inside a site or program, or when they correct you ("نه اون یکی"). For a task, "english" is the FULL request translated with every step, name and detail, however long; never shorten it to its first step.',
  'Task examples: "برو تو آبسیدین یادداشت خرید رو دربیار بده به کلاد بگو مرتبش کنه" = go to Obsidian, take out the shopping note, give it to Claude and tell it to tidy it up. "منو ببر اونجایی که زبان عوض میشه" = take me to where the language is changed. "این فایل رو پاک کن" = delete this file (never press backspace).',
  'Names you will hear: کلاد or کلود = Claude, چت جی پی تی = ChatGPT, جمنای = Gemini, آبسیدین = Obsidian, ام دی برنز = MD Bronze, اف ال استودیو = FL Studio (the program they make music with), اسپاتیفای = Spotify (the one they listen with), آرت کم = ArtCAM (their CNC program), فیوژن = Fusion.',
  'Use these exact wordings whenever they fit, because they run instantly: open NAME, new tab, close tab, next tab, scroll down, scroll up, maximize, minimize, snap left, snap right, volume up, volume down, mute, play, pause, screenshot, type TEXT, search for WORDS, search YouTube for WORDS, calculate EXPRESSION, ' + PHRASES.concat(PATTERNS).join(', ') + '. Join two steps with "and".',
  'People slip, mumble or forget a name. Give the command they plainly meant: "ماشین نه حساب رو وا کن" or "ماشین حسابی رو وا کن" = open calculator. A thing described instead of named is that thing: "اونی که باهاش عکس می‌گیرن رو باز کن" = open camera. When you cannot tell what was meant, translate it plainly and do not guess.',
  'press enter and click only when the person said exactly that.',
  'Opening a page of the settings is not switching something there: "برو تو تنظیمات و نور شب رو روشن کن" = turn on night light (a task), never only open night light settings.',
  'A ready wording is only for a request that means exactly that. Never bend another request into one: when none of them does what was asked, translate the request freely. "این صفحه رو برام خلاصه کن" = summarize this page (not find on page). "یه پوشه به اسم کار بساز" = create a folder named کار. "کامپیوترو خاموش کن" = shut down the computer.',
  'Examples: "ماشین حساب رو باز کن" = open calculator. "صفحه رو ببر پایین" = scroll down. "نوت‌پد رو ببند" = close notepad. "این پنجره رو ببند" = close window. "برگرد عقب" = browser back. "کاری که کردی رو برگردون" = undo. "صدا رو بذار رو سی" = set volume to 30%. "تلگرامو وا کن" = open Telegram. "پوشه دانلودامو وا کن" = open downloads folder. "دانلودام کو" = open downloads folder. "مرورگر رو باز کن" = open the browser. "صدا رو زیاد کن" = volume up. "برو یوتیوب" = open youtube. "کروم رو باز کن و تو یوتیوب آهنگ شاد پیدا کن" = open Chrome and search YouTube for آهنگ شاد.',
  'Everyday speech counts the same: "وا کن", "باز کن" and "بازش کن" are all open.',
  'Any arithmetic, asked in any way, becomes calculate and the expression in digits and + - * / % ( ) in the order it was said. Add no brackets that were not said and never give the result. Numbers and operators run together in fast speech, so listen for every به علاوه, منهای, ضربدر and تقسیم بر between two numbers: "ماشین حساب رو وا کن و سه به علاوه دو ضربدر هفت رو بگو چقدر میشه" = open calculator and calculate 3 + 2 * 7. "ده درصد دویست چقد میشه" = calculate 10% * 200. But when they want it put INTO the calculator (or another program) themselves, typed, written or pressed there, do that instead of calculating: type, the expression, and = at the end: "تو ماشین حساب بزن دویست و سی و پنج ضربدر چهار" = open calculator and type 235*4=. With units and a price for one unit it is amount times price, the amount first put into that unit: "دو کیلو و سیصد گرم، کیلویی پنجاه یورو" = calculate 2.3 * 50.',
  'If the user asks a question, translate the question to English and keep it a question.',
  'WORDS, TEXT and PLACE stay exactly as said, in Persian script, never translated: "نوت‌پد رو باز کن و بنویس سلام" = open notepad and type سلام. "بگرد دنبال بلیت مشهد" = search for بلیت مشهد.',
  'The recording is ALWAYS Persian, never another language, even when it is one or two short words. Very short things people say: "ولش کن", "بی‌خیال" = never mind; "بسه", "وایسا" = stop; "آره", "بله", "باشه" = yes; "نه" = no.',
  'Never add a step that was not said. Never answer the user.',
].join(' ');

const COMMAND_TOOL = { functionDeclarations: [{ name: 'command', description: 'The one instruction that was said', parameters: { type: 'OBJECT', properties: {
  heard: { type: 'STRING', description: 'every word as spoken, in Persian, with each number written out in words' },
  kind: { type: 'STRING', enum: ['simple', 'task'], description: 'simple only when ready wordings do all of it' },
  words: { type: 'STRING', description: 'only for type and search: the words to type or search for, copied from heard in Persian script; otherwise empty' },
  english: { type: 'STRING', description: 'the English instruction; empty if there was no clear speech' },
}, required: ['heard', 'kind', 'words', 'english'] } }] };

// Seen by code as well, from the Persian: these are never one ready-made command. On 24 Dec 2026
// "take the note out and give it to Claude" came back as just "open Obsidian" in seven of nine.
const AI = '(?:کلاد|کلود|چت ?جی|جی ?پی ?تی|chat ?gpt|claude|جمنای|جمینای|gemini|هوش مصنوعی)';
const TASK_WORDS = new RegExp(['(?:دنبال|بگرد|سرچ|پیدا).*(?:چت|گفتگو|گفت و گو|یادداشت|نوت(?! ?پد)|فایل|پوشه|ایمیل|پیام|آبسیدین|ابسیدین|اوبسیدین|عکسی|سندی)', '(?:آبسیدین|ابسیدین|اوبسیدین|آبسیڈین).*(?:دنبال|بگرد|پیدا|سرچ|چت|گفتگو)', '(?:دو|سه|چهار|پنج) ?تا (?:نیو ?چت|چت|تب|صفحه|یادداشت)', '(?:منو|من رو|من را|مرا) (?:ببر|برسون)', 'پیدا(?:ش|شون)? ?ن?می ?کنم', 'بپرس', '(?:پیام|پیغام|ایمیل|مسیج) (?:بده|بفرست|بزن)', AI + '.*(?:بگو|بده|بنویس|بساز|ترجمه)', '(?:به|بده|ببر|بذار|بزار) (?:به |تو |توی |برای )?' + AI, '(?:بگو|بده) (?:به )?' + AI, '(?:یادداشت|نوت(?! ?پد)|فایل).*(?:پیدا|بخون|بخوان|در ?بیار|پاک|حذف|بده|خلاصه)', '(?:پاک|حذف)(?:ش)? کن.*(?:فایل|یادداشت|پوشه)', '(?:جواب|متن)(?:ش|شون|شو|شونو|اشونو|اش)?.*(?:ببر|بده|بذار)', '^نه[،, ]+(?:اون|این|منظورم)'].join('|'), 'i');
function taskWords(heard) { return TASK_WORDS.test(String(heard || '').replace(/[\u200c\u200f]/g, ' ').replace(/ي/g, 'ی').replace(/ك/g, 'ک').replace(/\s+/g, ' ').trim()); }

function keyFile() { return process.env.NUS_FA_KEY_FILE || path.join(os.homedir(), 'opendive-voice-bridge', 'gemini-key.txt'); }
function readKey() {
  try { const k = fs.readFileSync(keyFile(), 'utf8').replace(/^\uFEFF/, '').trim(); return /^[A-Za-z0-9_.\-]{20,}$/.test(k) ? k : null; }
  catch (_) { return null; }
}
const tidy = (s) => String(s || '').replace(/<ctrl\d+>[\s\S]*?(?=<ctrl\d+>|$)|<ctrl\d+>/g, '').replace(/\s+/g, ' ').trim();

// "none", "empty", "...": the model's way of saying it heard nothing.
const NOTHING = /^[\s"'.()\[\]-]*(?:none|null|empty|n\/a|nothing|silence|no (?:clear )?speech|unclear|inaudible)?[\s"'.()\[\]-]*$/i;
const HAS_PERSIAN = /[\u0600-\u06FF]/;
// "بنویس فردا جلسه داریم" came back as "type we have a meeting tomorrow" one time in four:
// when the words to type or search lost their Persian, the ones copied from the speech go back in.
const PAYLOAD = /^(.*?\b(?:type|search(?: YouTube| images)?(?: for)?)\s+)(.+?)((?:\s+and\s+[a-z ]+)?)$/i;
// "برو پوشهٔ دانلودها" is the folder, not the browser's list of downloads.
function sameFolder(heard, english) { return /پوشه|فولدر/.test(heard) && /^open browser downloads$/i.test(english) ? 'open downloads folder' : english; }
function keepWords(english, words) {
  const m = PAYLOAD.exec(english);
  if (!m || TYPED_SUM.test(english) || !HAS_PERSIAN.test(words || '') || HAS_PERSIAN.test(m[2])) return english;
  const step = m[3].replace(/^\s+and\s+/i, '');
  return m[1] + words + (step && isInstant(step) ? m[3] : '');
}
// A press the fast ears made nothing of is heard once more by a second model, from the
// whole recording. Not every sum: it took over 6 s eight times out of nine (24 Dec 2026).
async function hearAgain({ key, pcm, names = '', fetchFn = globalThis.fetch, model = SECOND_MODEL }) {
  const res = await fetchFn('https://generativelanguage.googleapis.com/v1beta/models/' + model + ':generateContent', {
    method: 'POST', signal: AbortSignal.timeout(SECOND_MS),
    headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: SYSTEM + namesLine(names) + ' First write every word you heard in "heard", numbers in words, then the instruction in "english" (for a task the full request). If there is no clear speech both are empty.' }] },
      contents: [{ role: 'user', parts: [{ inlineData: { mimeType: 'audio/wav', data: pcmToWav(pcm, RATE, 1).toString('base64') } }] }],
      generationConfig: { temperature: 0, responseMimeType: 'application/json', responseSchema: { type: 'OBJECT', properties: { heard: { type: 'STRING' }, english: { type: 'STRING' } }, required: ['heard', 'english'], propertyOrdering: ['heard', 'english'] } },
    }),
  });
  if (!res.ok) {
    // Classify locally. Never include a service response body in a log.
    let category = '';
    if (res.status === 403 || res.status === 400) {
      try {
        const body = await res.json();
        const message = String(body?.error?.message || '');
        if (/location is not supported|unsupported (?:region|location)|not available in your country/i.test(message)) category = ' region';
        else if (/api key (?:not valid|is invalid|expired|has expired|was reported as leaked)/i.test(message)) category = ' credential';
      } catch (_) { /* no structured reason */ }
    }
    throw new Error('HTTP ' + res.status + category);
  }
  const j = await res.json();
  const parts = (((j.candidates || [])[0] || {}).content || {}).parts || [];
  const a = JSON.parse(parts.map((p) => p.text || '').join(''));
  return { heard: tidy(a.heard), english: NOTHING.test(tidy(a.english)) ? '' : tidy(a.english) };
}

// The programs that are really there: a mangled name ("گوگل بروم") is then the closest-sounding of them.
const namesLine = (names) => (names ? ' Programs installed on this PC: ' + names + '. When what they want opened, closed or brought up is a mangled or made-up name, take the program from this list that sounds closest and write its name as in the list; when it plainly means something else, leave it.' : '');
// One Live connection. Audio pushed before it is ready is kept and sent in order.
function openTurn({ key, say, onDisconnect, learned = '', names = '', Socket = globalThis.WebSocket }) {
  let ready = false, dead = false, queue = [], settle = null;
  const born = Date.now();
  const answer = new Promise((resolve) => { settle = resolve; });
  const ws = new Socket(HOST + '?key=' + encodeURIComponent(key));
  const raw = (o) => { try { ws.send(JSON.stringify(o)); } catch (_) { /* closing */ } };
  const send = (input) => { if (dead) return; if (ready) raw({ realtimeInput: input }); else queue.push(input); };
  const end = (result) => { dead = true; queue = []; settle(result); try { ws.close(); } catch (_) { /* already closed */ } };
  ws.onopen = () => raw({ setup: {
    model: 'models/' + MODEL,
    generationConfig: { responseModalities: ['AUDIO'] },
    realtimeInputConfig: { automaticActivityDetection: { disabled: true } },
    systemInstruction: { parts: [{ text: SYSTEM + namesLine(names) + (learned ? ' This person has corrected these before, so take them, and anything said nearly the same, this way: ' + learned + '.' : '') + ' Reply only by calling the tool "command" once, never by speaking.' }] },
    tools: [COMMAND_TOOL],
  } });
  ws.onmessage = async (e) => {
    let j; try { j = JSON.parse(typeof e.data === 'string' ? e.data : await e.data.text()); } catch (_) { return; }
    if (dead) return;
    if (j.setupComplete) { ready = true; say('[persian] listener ready after ' + (Date.now() - born) + 'ms'); const q = queue; queue = []; for (const input of q) raw({ realtimeInput: input }); return; }
    const call = j.toolCall && (j.toolCall.functionCalls || []).find((c) => c.name === 'command');
    if (call) { const a = call.args || {}; end({ heard: tidy(a.heard), task: a.kind === 'task', english: sameFolder(tidy(a.heard), keepWords(tidy(a.english), tidy(a.words))) }); return; }
    if (j.serverContent && j.serverContent.turnComplete) end({ why: 'no command in the reply' });
  };
  ws.onerror = () => { /* onclose says why */ };
  ws.onclose = (e) => { if (!dead) { const why = String((e && e.reason) || 'code ' + (e && e.code)).split(key).join('<key>').slice(0, 160); const age = Date.now() - born; say('[persian] connection closed after ' + age + 'ms, code ' + Number(e && e.code)); end({ why }); if (onDisconnect) onDisconnect(age, Number(e && e.code), ready); } };
  return { send, answer, close: () => end({ why: 'closed' }), usable: () => !dead && Date.now() - born < REFRESH_MS };
}

const WARM_MS = 2 * 3600 * 1000;
function createPersianListener({ onPartial, onFinal, onMiss, log, Socket, fetchFn, key: fixedKey, hedgeMs = HEDGE_MS, learned = () => '', names = () => '' } = {}) {
  const say = log || (() => {});
  let next = null;      // opened ahead, waiting for a press
  let turn = null;      // the press being spoken
  let spoken = [];      // this press's sound, kept only until it is answered
  let lastTask = false; // it takes several steps (src/steps), by the model's word or by the words themselves
  let lastHeard = '';   // the Persian behind the last command, for persian-brain.js
  let speechMs = 0, endedAt = 0, seg = 0, epoch = 0, finishing = Promise.resolve();
  const theKey = () => fixedKey || readKey();

  let idleFailures = 0, retryAt = 0;
  function prepare(background = false) {
    if (background && Date.now() < retryAt) return;
    if (!background) { idleFailures = 0; retryAt = 0; }
    if (next && next.usable()) return;
    if (next) next.close();
    const key = theKey();
    const candidate = key ? openTurn({ key, say, Socket, learned: learned(), names: names(),
      onDisconnect(age, code, wasReady) {
        if (next !== candidate) return;
        next = null;
        if (wasReady && age >= IDLE_LIMIT_MS) { idleFailures = 0; retryAt = 0; return; }   // the usual end of an unused one: the keeper opens the next
        const wait = [60, 180, 420, 900][Math.min(idleFailures++, 3)];
        retryAt = Date.now() + wait * 1000;
        say('[persian] idle disconnect code ' + code + ' after ' + age + 'ms, retry in ' + wait + 's');
      }
    }) : null;
    next = candidate;
  }
  // A connection stands ready before the first press too, and again when an idle one was closed:
  // the first words after a start took more than three seconds without it (24 Dec 2026).
  let usedAt = 0, keeper = null;
  function warm() {
    usedAt = Date.now(); prepare(true);
    if (!keeper) { keeper = setInterval(() => { if (!turn && Date.now() - usedAt < WARM_MS) prepare(true); }, 15000); if (keeper.unref) keeper.unref(); }
  }
  // A press starts here: whatever was going on is dropped.
  function reset() {
    epoch++; seg++; usedAt = Date.now();
    if (turn) { turn.close(); turn = null; }
    speechMs = 0; endedAt = 0; spoken = [];
    prepare();
  }
  function push(chunk) {
    const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    if (!turn) { prepare(); if (!next) return; turn = next; next = null; prepare(); /* a spare, connecting while the person speaks: through a slow VPN that alone took 1 to 8 s */ turn.send({ activityStart: {} }); turn.send({ audio: { mimeType: 'audio/pcm;rate=' + RATE, data: LEAD_IN.toString('base64') } }); }
    spoken.push(buf);
    turn.send({ audio: { mimeType: 'audio/pcm;rate=' + RATE, data: buf.toString('base64') } });
    if (rms16(buf) >= SPEECH_RMS) { speechMs += buf.length / BYTES_PER_MS; endedAt = Date.now(); }
  }
  async function finish(mine, spoke, heardAt, sound) {
    const session = epoch, id = seg, t0 = Date.now();
    if (spoke < MIN_SPEECH_MS) { mine.close(); prepare(); say('[persian] only ' + Math.round(spoke) + 'ms of speech, ignored'); return; }
    mine.send({ activityEnd: {} });
    let timer;
    const late = new Promise((r) => { timer = setTimeout(() => r({ why: 'no answer in ' + ANSWER_MS + 'ms' }), ANSWER_MS); });
    // No Persian in what it heard: the made-up "must reply" of a press it did not follow.
    const usable = (x) => Boolean(x && x.english && !NOTHING.test(x.english) && HAS_PERSIAN.test(x.heard));
    // The whole recording once more, on a connection of its own.
    const fresh = async (spare = true) => {
      const t2 = Date.now(); let c = null;
      if (spare && next && next.usable()) { c = next; next = null; } else c = openTurn({ key: theKey(), say, Socket, learned: learned(), names: names() });
      c.send({ activityStart: {} });
      const all = Buffer.concat([LEAD_IN, ...sound]);
      for (let i = 0; i < all.length; i += 32000) c.send({ audio: { mimeType: 'audio/pcm;rate=' + RATE, data: all.subarray(i, i + 32000).toString('base64') } });
      c.send({ activityEnd: {} });
      const stop = setTimeout(() => c.close(), ANSWER_MS);
      const x = await c.answer; clearTimeout(stop); c.close();
      if (!usable(x)) throw new Error('fresh connection: ' + (x.why || 'nothing clear'));
      say('[persian] heard on a fresh connection in ' + (Date.now() - t2) + 'ms');
      return x;
    };
    let again = null;
    const second = () => {
      if (again) return again;
      const t1 = Date.now();
      const pcm = Buffer.concat(sound), hearIt = () => hearAgain({ key: theKey(), pcm, fetchFn, names: names() });
      again = hearIt().catch((e) => { if (session !== epoch) throw e; say('[persian] second hearing failed, once more: ' + String((e && e.message) || e).slice(0, 60)); return hearAgain({ key: theKey(), pcm, fetchFn, names: names(), model: SPARE_SECOND }); })
        .then((x) => { say('[persian] heard again in ' + (Date.now() - t1) + 'ms'); return x; })
        .catch((e) => { const why = String((e && e.message) || e).slice(0, 80); say('[persian] second hearing failed: ' + why); return { why }; });
      const slow = again;
      again = Promise.any([slow.then((x) => { if (!usable(x)) throw new Error(x.why || 'nothing clear'); return x; }), fresh()]).catch(() => slow);
      return again;
    };
    // The first ears sometimes say nothing for nine seconds (one press in six, 24 Dec 2026).
    let hedge;
    const early = new Promise((go) => { hedge = setTimeout(() => { if (session === epoch) second().then((x) => { if (usable(x)) go(x); }); }, hedgeMs); });
    let r = await Promise.race([mine.answer, late, early]);
    clearTimeout(timer); clearTimeout(hedge); mine.close(); prepare();
    if (session !== epoch) return;
    if (!usable(r)) { r = await second(); if (session !== epoch) return; }
    if (!usable(r)) { say('[persian] nothing usable after ' + (Date.now() - t0) + 'ms: ' + (r.why || 'no clear speech')); if (onMiss) onMiss(r.why || ''); return; }
    if (figures(r)) {
      const t3 = Date.now(), heard = [r]; let sure = null;
      await new Promise((go) => {
        let open = 2; const done = () => { if (--open === 0) go(); };
        const take = (x) => { if (sure) return; const same = heard.find((y) => figures(y) === figures(x)); heard.push(x); if (same) { sure = same; go(); } };
        for (const spare of [true, false]) fresh(spare).then(take).catch(() => {}).finally(done);
      });
      if (session !== epoch) return;
      say('[persian] the numbers were heard ' + heard.length + ' times, ' + (sure ? 'two agree' : 'none agree') + (sure && sure !== r ? ', not the first' : '') + ', ' + (Date.now() - t3) + 'ms');
      if (!sure) { if (onMiss) onMiss('numbers'); return; }
      r = sure;
    }
    // On this PC only, and without dictated words, secrets or numbers: misheard words cannot be mended unseen.
    say('[persian] speech understood after ' + (Date.now() - t0) + 'ms "' + forLog(r.heard) + '" -> "' + forLog(r.english) + '"');
    lastHeard = r.heard || ''; lastTask = Boolean(r.task) || taskWords(r.heard);
    if (onFinal) onFinal(r.english, { heardAt: heardAt || t0, seg: id, reason: 'flush' });
  }
  function flush() {
    if (!turn) return finishing;
    const mine = turn, spoke = speechMs, heardAt = endedAt, sound = spoken;
    turn = null; speechMs = 0; endedAt = 0; spoken = [];
    finishing = finish(mine, spoke, heardAt, sound).catch((e) => { say('[persian] failed: ' + (e && e.message)); });
    return finishing;
  }
  function close() { clearInterval(keeper); keeper = null; if (turn) turn.close(); if (next) next.close(); turn = next = null; }
  const available = Boolean(theKey());
  if (!available) say('[persian] no Google key in ' + keyFile());
  return { push, flush, reset, warm, close, heardIt: (h, task) => { lastHeard = String(h || ''); lastTask = Boolean(task) || taskWords(lastHeard); }, heard: () => lastHeard, isTask: () => lastTask, whole: async () => '', available, resident: () => available, CFG: { speechRms: SPEECH_RMS } };
}

module.exports = { createPersianListener, figures, keepWords, taskWords, SYSTEM, keyFile };
