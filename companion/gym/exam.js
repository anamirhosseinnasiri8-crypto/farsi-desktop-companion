// Modified in the Farsi Desktop Companion derivative (2026). See README and LICENSE.
'use strict';
// The guard of the practice hall (local change). The same fixed exam for every version of the helper,
// at the same time, so that a change is kept only when it is really no worse. Whoever changes the
// helper does not read the exam: it prints numbers and kinds of failure, never the sentences.
//   node companion/gym/exam.js pool  HOW_MANY           write candidate sentences (gym/out/exam/pool.json)
//   node companion/gym/exam.js freeze ID,ID...          the chosen ones become the exam, once and for all
//   node companion/gym/exam.js run   NAME REPS ARM...   ARM = name=folder[@effort or @model:effort]; folder holds companion/src
//   node companion/gym/exam.js show  NAME               the marks again
//   node companion/gym/exam.js purse                    what the practice has cost since it was allowed
// Limits: CAP (US dollars since the start, kept in gym/out/exam/ledger.json). The key is never printed.
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const ROOT = path.join(__dirname, '..', '..'), DIR = path.join(__dirname, 'out', 'exam'); fs.mkdirSync(DIR, { recursive: true });
if (!process.env.NUS_FA_BRAIN_KEY_FILE) process.env.NUS_FA_BRAIN_KEY_FILE = path.join(ROOT, 'chatgpt-route-key.txt');
if (!process.env.NUS_FA_BRAIN_DOUBLE) process.env.NUS_FA_BRAIN_DOUBLE = '0';   // practice has time: one question after the other, also in rough minutes
const { one, judge, onDisk, OUT, pool, model, PLACE, LEVELS, THEMES } = require('./run'); const { readKey, thinkLive, linesFor, scout, places } = require('../src/persian-brain');
// PRACTICE=tasks-5.json,tasks-4.json compares versions on the open practice sentences instead: good for finding causes, no proof.
const PRACTICE = process.env.PRACTICE ? process.env.PRACTICE.split(',').map((f) => path.join(__dirname, f)) : null, WORLD = PRACTICE ? './world' : './exam-world';
const EXAM = path.join(__dirname, 'exam-tasks.json'), LEDGER = path.join(DIR, 'ledger.json');
const load = (f, d) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch (_) { return d; } };
const save = (f, x) => { fs.writeFileSync(f + '.new', JSON.stringify(x, null, 1)); fs.renameSync(f + '.new', f); };
// Marks can only be compared when sentences, pretend PC and judge were the same.
const stamp = () => crypto.createHash('sha256').update([...(PRACTICE || [EXAM]), require.resolve(WORLD), path.join(__dirname, 'run.js')].map((f) => fs.readFileSync(f, 'utf8').replace(/\r/g, '')).join('\0')).digest('hex').slice(0, 12);

async function spent() {
  const key = readKey(); const r = await fetch('https://api.aisubs.id/v1/usage', { headers: { Authorization: 'Bearer ' + key }, signal: AbortSignal.timeout(20000) }); if (!r.ok) throw new Error('purse: HTTP ' + r.status);
  const j = await r.json(); let cost = 0, tokens = 0, asked = 0; for (const m of j.model_stats || []) { cost += m.actual_cost; tokens += m.total_tokens; asked += m.requests; } return { cost, tokens, asked };
}
async function purse() {
  const now = await spent(); let l = load(LEDGER, null); if (!l) { l = { since: new Date().toISOString(), start: now, cap: 0.55 }; save(LEDGER, l); }
  return { cost: now.cost - l.start.cost, tokens: now.tokens - l.start.tokens, asked: now.asked - l.start.asked, cap: l.cap };
}
// As the shop counts: its 512.4M tokens are $2.846, whatever the model.
const SITE = 512.4 / 2.846;
const money = (p) => (p.cost * SITE).toFixed(1) + 'M of ' + Math.round(p.cap * SITE) + 'M tokens as the site counts, $' + p.cost.toFixed(4) + ', ' + p.asked + ' questions';

async function write(many) {
  // The person's own unsent words give the tone; they are practice sentences, not exam ones.
  const tone = load(path.join(__dirname, 'tasks-0.json'), []).map((t) => t.fa).slice(0, 8); const levels = [2, 3, 4, 5]; const jobs = []; for (let i = 0; jobs.length < Math.ceil(many / 2); i++) jobs.push({ theme: THEMES[i % THEMES.length], level: levels[(i + Math.floor(i / THEMES.length)) % levels.length] });
  const got = await pool(jobs, 10, async (j) => {
    const a = await model('You write exam requests for a Persian voice assistant that works a Windows PC. Answer with JSON only: {"tasks":[{"fa":string,"english":string,"start":string,"goal":string,"answers":string}]}.\n"fa": what the person SAYS, everyday spoken Persian, as a speech recogniser would write it. "english": a faithful plain English translation. "start": what is open at the beginning, joined with " + ", the last one in front; program names as listed or full https addresses. "goal": in English, exactly what must be true at the end, only what follows from the words said, checkable from a log. "answers": what the person would say if asked back.\nEverything must be possible in this PC: ' + PLACE + '\nThe tone of this person (never reuse these requests): ' + JSON.stringify(tone), 'Theme: ' + j.theme + '. Difficulty ' + j.level + ' of 5: ' + LEVELS[j.level] + '. Write 2, different from each other.');
    return (a.tasks || []).slice(0, 2).map((t) => ({ ...t, ...j }));
  });
  const fresh = got.flat().filter((t) => t && t.fa && t.goal && t.start).map((t, i) => ({ id: 'C' + (i + 1), ...t }));
  // Fair? Possible on this PC, and the goal asks for nothing the person did not say.
  await pool(fresh, 10, async (t) => { const a = await model('You check an exam sentence for a voice assistant on a pretend PC. JSON only: {"possible":boolean,"fair":boolean,"clear":boolean}. possible: everything asked for exists on that PC. fair: the goal asks only for what the person said or plainly meant. clear: two judges would agree whether it was reached.\nThe PC: ' + PLACE, JSON.stringify({ request: t.fa, english: t.english, start: t.start, goal: t.goal })); t.check = a.possible === true && a.fair === true && a.clear === true; });
  save(path.join(DIR, 'pool.json'), fresh); const by = {}; for (const t of fresh) if (t.check) by[t.level] = (by[t.level] || 0) + 1; console.log(fresh.length + ' written, ' + fresh.filter((t) => t.check).length + ' passed the check; by level ' + JSON.stringify(by));
}
function freeze(ids) {
  if (fs.existsSync(EXAM)) throw new Error('there is an exam already; a new one makes all marks so far useless');
  const all = load(path.join(DIR, 'pool.json'), []); const list = ids.map((id) => all.find((t) => t.id === id)); if (list.some((t) => !t) || new Set(ids).size !== ids.length) throw new Error('unknown or double id');
  save(EXAM, list.map((t, i) => ({ id: 'X' + String(i + 1).padStart(2, '0'), level: t.level, theme: t.theme, fa: t.fa, english: t.english, start: t.start, goal: t.goal, answers: t.answers }))); console.log(list.length + ' sentences are the exam now, stamp ' + stamp());
}
function loadArm(text) {
  const m = /^([\w-]+)=(.+?)(?:@(?:([\w.-]+):)?(\w+))?$/.exec(text); if (!m) throw new Error('not an arm: ' + text); const src = path.join(path.resolve(m[2]), 'companion', 'src');
  // Its own copy of the code in memory, with its own effort, also when two arms share a folder.
  for (const k of Object.keys(require.cache)) if (k.toLowerCase().startsWith(src.toLowerCase())) delete require.cache[k];
  // The same lines to the route for all, the ones the program itself uses now.
  // What is compared is the helper and its effort, not whose question the route forgot.
  const X = { model: m[3] || 'gpt-6.2-sol', effort: m[4] || 'high' }, lines = linesFor(X);
  const what = { createStepsAgent: require(path.join(src, 'steps', 'agent.js')).createStepsAgent, F: require(path.join(src, 'steps', 'files.js')), thinkLive: (q) => thinkLive({ ...q, lines, giveUpMs: 60000 }) };
  what.createWorld = require(WORLD).createWorld;   // the exam has its own pretend PC, so that the one for practice can get better
  return { name: m[1], what };
}
const mid = (a) => { const s = a.slice().sort((x, y) => x - y); return s.length ? s[s.length >> 1] : 0; };
function marks(rs) {
  const arms = [...new Set(rs.map((r) => r.arm))]; const ids = [...new Set(rs.map((r) => r.task))].sort(); const rate = (a, id) => { const x = rs.filter((r) => r.arm === a && r.task === id); return x.length ? x.filter((r) => r.pass).length / x.length : null; };
  const out = arms.map((a) => { const x = rs.filter((r) => r.arm === a), bad = {}; for (const r of x) if (!r.pass) bad[r.kind || '?'] = (bad[r.kind || '?'] || 0) + 1; const byLevel = {}; for (const r of x) { const l = byLevel[r.level] = byLevel[r.level] || [0, 0]; l[1]++; if (r.pass) l[0]++; } return { arm: a, right: x.filter((r) => r.pass).length, of: x.length, seconds: mid(x.map((r) => r.wait)), turns: mid(x.map((r) => r.turns)), split: x.filter((r) => r.split).length, byLevel: Object.entries(byLevel).map(([l, [p, n]]) => 'L' + l + ' ' + p + '/' + n).join(' '), bad }; });
  // The difference from the first arm, sentence by sentence, and how far chance alone moves it.
  for (const o of out.slice(1)) { const d = ids.map((id) => { const p = rate(arms[0], id), q = rate(o.arm, id); return p == null || q == null ? null : q - p; }).filter((x) => x != null); let seed = 7; const rnd = () => (seed = (seed * 48271) % 2147483647) / 2147483647; const mean = (x) => x.reduce((s, y) => s + y, 0) / (x.length || 1); const tries = Array.from({ length: 4000 }, () => mean(d.map(() => d[Math.floor(rnd() * d.length)]))).sort((x, y) => x - y); o.versusFirst = Math.round(mean(d) * 100) + ' points (by chance ' + Math.round(tries[200] * 100) + ' to ' + Math.round(tries[3799] * 100) + ')'; }
  return out;
}
function print(name, rs) { console.log('EXAM ' + name + ', stamp ' + (rs[0] && rs[0].stamp)); for (const o of marks(rs)) console.log(o.arm.padEnd(12) + ' right ' + o.right + '/' + o.of + ' (' + Math.round(100 * o.right / o.of) + '%)  thinking ' + o.seconds + 's  turns ' + o.turns + '  ' + o.byLevel + '  judges split ' + o.split + (o.versusFirst ? '  against the first: ' + o.versusFirst : '') + '  wrong: ' + JSON.stringify(o.bad)); }
// A turn the route never answered says nothing about the helper: such a run is done again, and not counted if it happens twice.
const unanswered = (r) => (r.trace || []).filter((l) => /no answer from the brain/.test(l)).length + (/مغز ChatGPT جواب نداد/.test(r.say || '') ? 1 : 0);
// The route has moments in which it takes a question and never writes a word. 25 Dec 2026: 36 questions in a dozen
// seconds and the last twelve were all left lying, a quarter of a minute later it answered again. So all lanes wait
// for it together, with one small question at a time.
let waking = null; const nap = (ms) => new Promise((r) => setTimeout(r, ms));
function awake() { waking = waking || (async () => { for (let i = 0; i < 40; i++) { const a = await model('Answer with JSON only: {"ok":true}', 'ok'); if (!a.error && a.ms < 9000) return true; if (i % 4 === 0) console.log('the route is stuck, waiting'); await nap(12000); } return false; })().finally(() => { waking = null; }); return waking; }
// The same runs under a better judge: costs the judging only. "cut": only those whose notes the judge had not seen whole.
async function again(name, which) {
  const f = path.join(DIR, (PRACTICE ? 'practice-' : '') + name + '.json'), rs = load(f, []), tasks = PRACTICE ? PRACTICE.flatMap((x) => load(x, [])) : load(EXAM, []); let turned = 0;
  const whole = (r) => { const pc = path.join(OUT, 'pc', [name, r.arm, r.task, r.rep].join('-')); return fs.existsSync(pc) ? r.state.split('\nNotes on disk: ')[0] + onDisk(pc) : r.state; };
  await pool(rs.filter((r) => which !== 'cut' || whole(r) !== r.state), Number(process.env.LANES) || 8, async (r) => { r.state = whole(r); const v = await judge(tasks.find((t) => t.id === r.task), r, 2); if (v.error) return; if ((v.pass === true) !== r.pass) turned++; Object.assign(r, { pass: v.pass === true, why: v.why, kind: v.kind || '', split: v.split || false }); });
  for (const r of rs) r.stamp = stamp();
  save(f, rs); console.log(turned + ' of ' + rs.length + ' marks turned'); print(name, rs);
}
async function run(name, reps, arms) {
  const f = path.join(DIR, (PRACTICE ? 'practice-' : '') + name + '.json'), st = stamp(); let rs = load(f, []); if (rs.some((r) => r.stamp !== st)) throw new Error('older marks under this name come from another exam'); const only = process.env.ONLY ? process.env.ONLY.split(',') : null;
  const tasks = (PRACTICE ? PRACTICE.flatMap((f) => load(f, [])) : load(EXAM, [])).filter((t) => !only || only.includes(t.id)), vs = arms.map(loadArm); const p0 = await purse(); console.log('spent so far ' + money(p0)); if (!tasks.length) throw new Error('no exam'); await scout(); console.log('places, seconds to the first words: ' + places.seen()); if (!await awake()) throw new Error('the route did not come back');
  const t0 = Date.now(); let out = false, done = 0, stuck = 0;
  for (let rep = 1; rep <= reps && !out; rep++) {
    // Every sentence goes to all versions side by side: a slow minute of the route hits all alike.
    const jobs = tasks.flatMap((t) => vs.map((v) => ({ t, v }))).filter(({ t, v }) => !rs.some((r) => r.arm === v.name && r.task === t.id && r.rep === rep));
    await pool(jobs, Number(process.env.LANES) || 5, async ({ t, v }) => {
      if (waking) await waking; if (out) return; if (++done % 15 === 0) { try { const p = await purse(); if (p.cost > p.cap) { out = true; console.log('the cap is reached: ' + money(p)); return; } } catch (_) { /* asked again later */ } }
      const go = () => one({ ...t, id: name + '-' + v.name + '-' + t.id + '-' + rep }, v.what, 2), lame = (x) => !x.judged || x.spoiled || unanswered(x) > 0; let r = await go(); if (lame(r)) { stuck++; await awake(); r = await go(); } if (lame(r)) { stuck++; return; }
      rs.push({ ...r, arm: v.name, task: t.id, level: t.level || Number((/^L(\d)/.exec(t.id) || [])[1]) || 0, rep, stamp: st }); save(f, rs);
    });
    console.log('round ' + rep + ' after ' + Math.round((Date.now() - t0) / 1000) + 's, ' + stuck + ' runs spoiled by the route, ' + money(await purse())); print(name, rs);
  }
}
if (require.main === module) (async () => {
  const [what, a, b, ...rest] = process.argv.slice(2);
  if (what === 'pool') { console.log('before: ' + money(await purse())); await write(Number(a) || 40); console.log('after: ' + money(await purse())); } else if (what === 'freeze') freeze(a.split(',')); else if (what === 'judge') await again(a, b); else if (what === 'run') await run(a, Number(b) || 1, rest); else if (what === 'show') print(a, load(path.join(DIR, a + '.json'), [])); else if (what === 'purse') console.log(money(await purse())); else console.log('pool | freeze | run | show | purse');
  process.exit();
})().catch((e) => { const k = readKey(); console.log('stopped: ' + String(e.message).split(k || '\0').join('<key>')); process.exit(1); });
module.exports = { marks };
