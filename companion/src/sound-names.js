// Modified in the Farsi Desktop Companion derivative (2026). See README and LICENSE.
'use strict';
// A name that came out wrong is matched by its SOUND against the programs that are really
// installed (local change). There is no list of wrong names here and there never needs to be
// one: "گیگلی کروم", "گوگل بروم" and "google crom" all sound most like Google Chrome.
// Persian and Latin letters are first written as the same rough sounds, vowels nearly dropped.
const FA = { ا: 'a', آ: 'a', أ: 'a', إ: 'a', ع: 'a', ب: 'p', پ: 'p', ت: 't', ط: 't', د: 't', ث: 's', س: 's', ص: 's', ز: 's', ذ: 's', ض: 's', ظ: 's', ج: 'j', چ: 'j', ش: 'j', ژ: 'j', ح: 'h', ه: 'h', خ: 'k', ک: 'k', ك: 'k', گ: 'k', ق: 'k', غ: 'k', ر: 'r', ل: 'l', م: 'm', ن: 'n', ف: 'f', و: 'o', ی: 'i', ي: 'i', ئ: 'i', ڈ: 't' };
const EN = { b: 'p', p: 'p', t: 't', d: 't', s: 's', z: 's', j: 'j', k: 'k', g: 'k', q: 'k', c: 'k', r: 'r', l: 'l', m: 'm', n: 'n', f: 'f', v: 'f', w: 'o', h: 'h', y: 'i', i: 'i', e: 'e', a: 'a', o: 'o', u: 'o' };
const VOWEL = /[aeoih]/;
function sound(text) {
  let s = String(text || '').toLowerCase().normalize('NFC').replace(/[\u064B-\u065F\u0670\u200c\u200f\u0640]/g, '').replace(/[®™]/g, '');
  s = s.replace(/chr/g, 'kr').replace(/sch|sh|ch/g, 'j').replace(/ph/g, 'f').replace(/ck/g, 'k').replace(/x/g, 'ks').replace(/ce|ci/g, 'se').replace(/ge(?=\b)/g, 'j').replace(/tion/g, 'jn').replace(/st(?=udio)/g, 'est');
  let out = ''; for (const c of s) { const x = FA[c] || EN[c] || (/\d/.test(c) ? c : ''); if (x && x !== out[out.length - 1]) out += x; }
  return out;
}
// How far two sounds are apart: vowels cost little, a wrong consonant one.
function distance(a, b) {
  const w = (c) => (VOWEL.test(c) ? 0.25 : 1); const d = [0]; for (let j = 0; j < b.length; j++) d.push(d[j] + w(b[j]));
  for (const x of a) { let was = d[0]; d[0] += w(x); for (let j = 1; j <= b.length; j++) { const old = d[j], y = b[j - 1]; d[j] = Math.min(d[j] + w(x), d[j - 1] + w(y), was + (x === y ? 0 : VOWEL.test(x) && VOWEL.test(y) ? 0.1 : Math.max(w(x), w(y)))); was = old; } }
  return d[b.length];
}
const weight = (s) => [...s].reduce((n, c) => n + (VOWEL.test(c) ? 0.25 : 1), 0);
const like = (a, b) => (a && b ? 1 - distance(a, b) / Math.max(weight(a), weight(b)) : 0);
const SKIP = /\b(?:uninstall|manuals?|module docs|help|faqs?|website|web site|what'?s new|what is new|readme|troubleshooter|install additional|reinstall|register)\b/i;
const EXTRA = /\b(?:20\d\d|\d+(?:\.\d+)*|pro|premium|desktop|classic|new|legacy|microsoft|google|autodesk|windows|app|browser|studio|for|the|of)\b|\(.*?\)/gi;
// -> { app, score, clear }: clear when it sounds like that one and like no other.
function closest(said, apps) {
  const words = String(said || '').trim(); if (!words) return null; const whole = sound(words), core = sound(words.replace(EXTRA, ' ')); const list = [];
  for (const a of apps || []) {
    if (!a || !a.name || SKIP.test(a.name)) continue;
    let best = 0; for (const n of [a.name, a.localName]) { if (!n) continue; const short = String(n).replace(EXTRA, ' ').trim(); best = Math.max(best, like(whole, sound(n)), short ? Math.max(like(whole, sound(short)), like(core, sound(short)) - 0.03) : 0); }
    list.push({ app: a, score: best });
  }
  list.sort((x, y) => y.score - x.score || x.app.name.length - y.app.name.length); if (!list.length) return null;
  const [a, b] = list; const solid = weight(whole) >= 2.5;
  return { app: a.app, score: a.score, next: b ? b.app.name : '', clear: solid && a.score >= 0.7 && (!b || a.score - b.score >= 0.08 || (a.score >= 0.7 && String(b.app.name).toLowerCase().startsWith(String(a.app.name).toLowerCase()))) };
}
// The programs worth telling the ears about.
const worth = (apps) => (apps || []).filter((a) => a && a.name && a.name.length < 32 && !SKIP.test(a.name) && !/\b(?:python|idle|git|utility|promotion|subscribe|redistributable|driver)\b/i.test(a.name)).map((a) => a.name);
module.exports = { sound, like, closest, worth };
