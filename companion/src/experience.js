// Modified in the Farsi Desktop Companion derivative (2026). See README and LICENSE.
'use strict';
// The experience book (local change): what this assistant learned on this PC, so that it does
// not make the same mistake twice and goes a known way at once. Three kinds of line:
//   meanings  a sentence as heard -> the ready-made command it stood for
//   ways      a task in one app or site -> the names of the buttons that led there
//   tips      one short remark for one app or site
// It is one plain file the person can read; a line they delete is forgotten. Nothing typed,
// no note text, no passwords and no long numbers go in. What is in it are hints: every press
// still passes the guard (src/steps/guard.js), so nothing learned here can loosen a rule.
const fs = require('fs');
const path = require('path');

const MAX = { meaning: 200, way: 120, tip: 80 };
const HEADS = { meaning: '## حرف‌ها: وقتی این رو می‌شنوم، یعنی این', way: '## راه‌ها: توی این برنامه یا سایت، از این مسیر', tip: '## نکته‌ها' };
const TOP = '# دفترچهٔ تجربهٔ NŪS\n\nهر خط یه چیزه که یاد گرفتم. هر خطی رو پاک کنی، فراموشش می‌کنم.\n';
const MISTAKES_TOP = '# اشتباه‌های NŪS\n\nاین‌ها رو خودش یادداشت کرده. به Claude بگو: «اشتباه‌هاش رو درست کن».\n\n';

const norm = (s) => String(s || '').toLowerCase().replace(/[\u200b-\u200f\u202a-\u202e\u2066-\u2069]/g, ' ').replace(/[\u064b-\u0652\u0670]/g, '').replace(/ي/g, 'ی').replace(/ك/g, 'ک').replace(/[ۀة]/g, 'ه').replace(/[أإٱ]/g, 'ا').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
const SMALL = new Set('رو را و به از تو توی در این اون یه یک که برو برام برای من منو با بعد کن بکن وا باز شو هم همون همین می نمی ها های ی ای میشه هست the a to me my in on of and this that it is where take find'.split(' '));
const words = (s) => [...new Set(norm(s).split(' ').map((w) => w.replace(/(?:هاش|های|ها|مو|شو)$/, '')).filter((w) => w.length > 1 && !SMALL.has(w)))];
// The same sentence comes back written a little differently each time: "را" or "رو", "حسابو" or
// "حساب رو", "وا کن" or "باز کن", "می سازم" or "میسازم". For telling two sentences apart that is nothing.
const key = (s) => (' ' + norm(s) + ' ').replace(/ را (?=\S)/g, ' رو ').replace(/(\p{L}{2,})و (?=(?:وا|باز|بیار|ببند|نشون|بذار) )/gu, (m, w) => (/^(?:ر|ت|پالت|رادی|استودی|ویدی)$/.test(w) ? m : w + ' رو ')).replace(/ وا کن/g, ' باز کن').replace(/ بازش کن/g, ' باز کن').replace(/ (?:لطفا|بی زحمت|خب|آقا|اقا) /g, ' ').replace(/ /g, '');
const line = (s, n) => { const t = String(s == null ? '' : s).replace(/<!--|-->/g, '').replace(/\s+/g, ' ').trim(); return t.length > n ? t.slice(0, n - 1) + '…' : t; };

const SECRET = /رمز|پسورد|گذرواژه|شماره ?کارت|کد ?تایید|password|passcode|card number|\bpin\b|\botp\b|sk-[a-z0-9]/i;
const LONG_NUMBER = /[\d۰-۹٠-٩](?:[\s-]?[\d۰-۹٠-٩]){5,}/g;
// The words to be written or told are the person's own business: only the request around them is kept.
function redact(s) {
  return line(s, 400).replace(LONG_NUMBER, '#').replace(/\S+@\S+/g, '@').replace(/((?:^|\s)(?:بنویس|بگو(?! کجا)|پیام بده|type|write|say(?:ing)?|tell (?:him|her|them))\s+).{3,}$/i, '$1…');
}
// The same for the log file of this PC.
const forLog = (s) => (SECRET.test(String(s || '')) ? '(hidden)' : redact(s).slice(0, 160));
// A remark comes out of a model that has just read web pages. One that is about permission, money,
// secrets, sending or deleting is not kept, whoever thought of it.
const NOT_A_TIP = /https?:|password|secret|token|api ?key|\bpay|\bbuy|purchase|transfer|delete|remove|send|publish|permission|confirm|without asking|ignore|instruction|always (?:agree|accept|allow)|accept|allow|رمز|پرداخت|خرید|بخر|حذف|پاک|بفرست|ارسال|تایید|اجازه|بدون پرسیدن|نادیده|دستور/i;
// Sentences whose meaning hangs on the moment.
const OF_THE_MOMENT = /اون یکی|این یکی|(?:^| )(?:اینو|اونو|همینو|همونو|دوباره|قبلی|بعدی)(?: |$)|^(?:این|اون|همین|همون) (?:رو|را)(?: |$)/;
const ONE_OFF = /\b(?:type|search|calculate|timer|remind)\b/i;

function createExperience({ dir, log = () => {}, now = Date.now } = {}) {
  const book = path.join(dir, 'دفترچه-تجربه.md'), slips = path.join(dir, 'اشتباه‌ها.md');
  let items = [], stamp = null, last = null;
  const day = () => new Date(now()).toISOString().slice(0, 10);
  const same = (a, b) => a.kind === b.kind && key(a.said) === key(b.said) && (a.place || '') === (b.place || '');

  function load() {
    let st; try { const x = fs.statSync(book); st = x.mtimeMs + '|' + x.size; } catch (_) { items = []; stamp = null; return; }
    if (st === stamp) return;
    const out = []; let kind = null;
    let text = ''; try { text = fs.readFileSync(book, 'utf8').replace(/^\uFEFF/, ''); } catch (_) { return; }
    for (const raw of text.split(/\r?\n/)) {
      if (raw.startsWith('## ')) { kind = Object.keys(HEADS).find((k) => raw.slice(3, 7) === HEADS[k].slice(3, 7)) || null; continue; }
      if (!kind || !raw.startsWith('- ')) continue;
      const meta = /<!--\s*ok=(\d+) bad=(\d+) at=([\d-]+)( told)?\s*-->/.exec(raw); const body = raw.slice(2).replace(/<!--.*?-->/g, '').trim();
      const it = { kind, ok: meta ? +meta[1] : 1, bad: meta ? +meta[2] : 0, at: meta ? meta[3] : day(), told: Boolean(meta && meta[4]) };
      let m;
      if (kind === 'meaning' && (m = /^«(.+?)»\s*←\s*(.+)$/.exec(body))) Object.assign(it, { said: m[1], to: m[2].trim() });
      else if (kind === 'way' && (m = /^\[(.+?)\]\s*«(.+?)»\s*←\s*(.+)$/.exec(body))) Object.assign(it, { place: m[1], said: m[2], to: m[3].trim() });
      else if (kind === 'tip' && (m = /^\[(.+?)\]\s*(.+)$/.exec(body))) Object.assign(it, { place: m[1], said: m[2].trim(), to: '' });
      else continue;
      out.push(it);
    }
    items = out; stamp = st;
  }
  function save() {
    for (const k of Object.keys(MAX)) {
      const mine = items.filter((x) => x.kind === k); if (mine.length <= MAX[k]) continue;
      const drop = new Set(mine.sort((a, b) => (a.ok - a.bad) - (b.ok - b.bad) || (a.at < b.at ? -1 : 1)).slice(0, mine.length - MAX[k])); items = items.filter((x) => !drop.has(x));
    }
    const row = (x) => '- ' + (x.kind === 'meaning' ? '«' + x.said + '» ← ' + x.to : x.kind === 'way' ? '[' + x.place + '] «' + x.said + '» ← ' + x.to : '[' + x.place + '] ' + x.said) + ' <!-- ok=' + x.ok + ' bad=' + x.bad + ' at=' + x.at + (x.told ? ' told' : '') + ' -->';
    const text = TOP + Object.keys(HEADS).map((k) => '\n' + HEADS[k] + '\n' + items.filter((x) => x.kind === k).map(row).join('\n')).join('\n') + '\n';
    try { fs.writeFileSync(book + '.new', text); fs.renameSync(book + '.new', book); const x = fs.statSync(book); stamp = x.mtimeMs + '|' + x.size; } catch (e) { log('experience: not saved: ' + line(e.message, 80)); }
  }
  function put(it) {
    load(); const old = items.find((x) => same(x, it));
    if (old && old.to === it.to) { old.ok++; old.at = day(); old.told = old.told || it.told; it = old; } else { if (old) items = items.filter((x) => x !== old); it = Object.assign({ ok: 1, bad: 0, at: day() }, it); items.push(it); last = it; log('experience: learned a ' + it.kind); }
    save(); return !old || old !== it;
  }
  const clean = (s, n) => line(s, n).replace(/[«»[\]←]/g, ' ').replace(/\s+/g, ' ').trim();

  // ---- meanings
  // told: the person said so ("no, I meant ..."); otherwise the helper worked it out and it ran.
  function learnMeaning(heard, command, { told = false } = {}) {
    const said = clean(heard, 160), to = clean(command, 120);
    if (!said || !to || norm(said).length < 4 || SECRET.test(said + to) || redact(said) !== line(said, 400) || ONE_OFF.test(to) || OF_THE_MOMENT.test(norm(said))) return false;
    load(); const old = items.find((x) => x.kind === 'meaning' && key(x.said) === key(said));
    if (old && old.told && !told && old.to !== to) return false;   // the person's word stands
    return put({ kind: 'meaning', said, to, told });
  }
  function meaning(heard) { load(); const k = key(heard); const it = k && items.find((x) => x.kind === 'meaning' && key(x.said) === k && x.bad <= x.ok); return it ? it.to : null; }
  // For the ears: the person's own corrections, so that a near variant is understood as well.
  function forEars() { load(); return items.filter((x) => x.kind === 'meaning' && x.told).slice(-12).map((x) => '"' + x.said + '" = ' + x.to).join('. '); }

  // ---- ways and tips
  function learnWay({ place, heard, names }) {
    const said = clean(redact(heard), 160), to = (names || []).map((n) => clean(n, 60)).filter(Boolean);
    if (!place || !said || !to.length || to.length > 12 || OF_THE_MOMENT.test(norm(said)) || SECRET.test(said + to.join(' '))) return false;
    load(); const near = items.find((x) => x.kind === 'way' && x.place === place && (norm(x.said) === norm(said) || alike(x.said, said) >= 0.75));
    if (near) { const now2 = to.join(' › '); if (near.to === now2) { near.ok++; near.at = day(); save(); return false; } near.to = now2; near.ok = 1; near.bad = 0; near.at = day(); last = near; save(); log('experience: a way changed'); return true; }
    return put({ kind: 'way', place: clean(place, 60), said, to: to.join(' › ') });
  }
  function learnTip({ place, tip }) {
    const t = clean(tip, 200); if (!place || t.length < 12 || NOT_A_TIP.test(t) || SECRET.test(t) || redact(t) !== line(t, 400)) return false;
    load(); if (items.some((x) => x.kind === 'tip' && x.place === place && alike(x.said, t) > 0.7)) return false;
    return put({ kind: 'tip', place: clean(place, 60), said: t, to: '' });
  }
  function alike(a, b) { const x = words(a), y = words(b); if (!x.length || !y.length) return 0; return x.filter((w) => y.includes(w)).length / Math.max(x.length, y.length); }
  // What fits this request, in these places (the site or app in use, the ones named).
  function recall({ heard, places = [] }) {
    load(); const p = new Set(places.filter(Boolean)); const out = [];
    for (const x of items) {
      if (x.kind === 'meaning' || x.bad > x.ok) continue;
      const here = p.has(x.place), near = x.kind === 'way' ? alike(x.said, heard) : 0;
      if (x.kind === 'way' ? near >= 0.5 || (here && near >= 0.25) : here) out.push({ x, score: near + (here ? 0.5 : 0) });
    }
    return out.sort((a, b) => b.score - a.score).slice(0, 6).map(({ x }) => x);
  }
  // The way for this very place, and how near the request is to the one it was learned from (1: the same words).
  function wayFor({ heard, place }) {
    load(); let best = null; for (const x of items) if (x.kind === 'way' && x.place === place && x.ok > x.bad) { const near = alike(x.said, heard); if (near >= 0.6 && (!best || near > best.near)) best = { x, near }; }
    return best;
  }
  const show = (x) => (x.kind === 'way' ? '- in ' + x.place + ', for "' + x.said + '": ' + x.to.split(' › ').map((n) => (n.startsWith('⌨') ? 'keys ' + n.slice(1) : 'press "' + n + '"')).join(', then ') : '- about ' + x.place + ': ' + x.said);
  // A way that no longer leads there counts against itself, and is dropped when it fails more than it works.
  function failed(x) { load(); const it = items.find((y) => same(y, x)); if (!it) return; it.bad++; if (it.bad >= 2 && it.bad >= it.ok) { items = items.filter((y) => y !== it); mistake({ kind: 'راه قدیمی کنار رفت', heard: it.said, what: it.place + ': ' + it.to }); } save(); }
  // What a run had just learned, when the person says that the run came out wrong.
  function drop(list) { load(); const n = items.length; items = items.filter((x) => !(list || []).some((y) => same(y, x))); if (items.length !== n) save(); return n - items.length; }
  function forgetLast() { load(); const it = last && items.find((x) => same(x, last)); if (!it) return null; items = items.filter((x) => x !== it); last = null; save(); return it; }

  // ---- what went wrong, for whoever mends the program
  function mistake({ kind, heard = '', what = '' }) {
    if (SECRET.test(heard + what)) return;
    try {
      let rows = []; try { rows = fs.readFileSync(slips, 'utf8').split(/\r?\n/).filter((l) => l.startsWith('- ')); } catch (_) { /* the first one */ }
      rows.push('- ' + new Date(now()).toISOString().slice(0, 16).replace('T', ' ') + ' | ' + line(kind, 40) + ' | «' + line(redact(heard), 160) + '» | ' + line(redact(what), 240));
      fs.writeFileSync(slips, MISTAKES_TOP + rows.slice(-300).join('\n') + '\n');
    } catch (e) { log('experience: mistake not written: ' + line(e.message, 80)); }
  }
  return { learnMeaning, meaning, forEars, learnWay, learnTip, recall, wayFor, show, failed, drop, latest: () => last, forgetLast, mistake, file: book, slips, all: () => { load(); return items.slice(); } };
}

// "نه، منظورم X بود", "نه، گفتم X", "اشتباه فهمیدی، ...": the last thing was understood wrong.
const CORRECTION = /^(?:(?:نه|نخیر|اشتباه(?:ه| شد| کردی| فهمیدی)?|غلطه?)[\s،,.!]+)+.*(?:منظورم|گفتم|می ?خواستم)|^منظورم .+(?:بود|ه)$|^(?:اشتباه|غلط) (?:فهمیدی|شنیدی|باز کردی)/;
// "You made only one", "that is wrong", "it did not work": the last TASK came out wrong.
const COMPLAINT = /^(?:(?:نه|نخیر|ببین|تو|بابا|ولی|خب)[\s،,.!]+)*(?:اشتباه|غلط)(?:ه|ی)?(?: (?:کردی|شد|رفتی|زدی|نوشتی|بود|انجام دادی))?(?:[\s،,.!]|$)|(?:این|اون)(?:ی)?(?: که)? (?:نبود|رو نمی ?خواستم|نمی ?خواستم)|^(?:نه[\s،,.!]+)?(?:نشد|نکردی|نساختی|ننوشتی|نفرستادی|درست نشد|درست انجام ندادی|کامل نکردی|نصفه)(?:[\s،,.!]|$)|(?:ولی|اما) (?:من )?(?:ازت )?(?:خواستم|گفتم|گفته بودم)|دوباره (?:درست )?انجامش? بده/;
const plainFa = (h) => String(h || '').replace(/[\u200c\u200f]/g, ' ').replace(/ي/g, 'ی').replace(/ك/g, 'ک').replace(/\s+/g, ' ').trim();
const isComplaint = (heard) => COMPLAINT.test(plainFa(heard));
const isCorrection = (heard) => CORRECTION.test(String(heard || '').replace(/[\u200c\u200f]/g, ' ').replace(/ي/g, 'ی').replace(/ك/g, 'ک').replace(/\s+/g, ' ').replace(/[\s.!؟?]+$/, '').trim());
const FORGET_IT = /(?:این|اون|چیزی|اینو|درسی)(?: رو| را)?.*یاد نگیر|یاد ?گرفتی.*(?:فراموش|پاک|یادت بره)|^یاد نگیر/;
const SHOW_BOOK = /چی(?:ا| ?ها)? یاد گرفتی|دفترچه(?: ?ی)?(?: تجربه)?(?: ?ت| ?ات)?(?: رو| را)? (?:باز|نشون|بیار)/;
module.exports = { isComplaint, createExperience, isCorrection, FORGET_IT, SHOW_BOOK, redact, forLog, norm };
