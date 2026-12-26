// Modified in the Farsi Desktop Companion derivative (2026). See README and LICENSE.
'use strict';
// Finds and reads the person's own text files (Obsidian vaults, Documents, Desktop,
// Downloads) straight from disk. Read-only. Files that look like keys or passwords,
// and hidden folders, are never listed or read.
const fs = require('fs');
const path = require('path');
const os = require('os');
const TEXT = /\.(md|markdown|txt|csv|json|html?|xml|ya?ml|log|js|ts|py|css|srt|tex|rtf)$/i;
const PRIVATE = /(?:^|[^a-z])(?:pass(?:word|wd|code|phrase)?s?|secrets?|tokens?|api[-_ ]?keys?|keys?|credentials?|recovery|seed[-_ ]?phrase|wallet|2fa|otp|id_rsa)(?:[^a-z]|$)|رمز|پسورد|\.(?:env|pem|key|pfx|kdbx)$/i;
const SKIP = new Set(['node_modules', 'AppData', '$RECYCLE.BIN']);
const MAX_FILES = 8000, MAX_BYTES = 3e6;

function vaults(home = os.homedir()) {
  try {
    const j = JSON.parse(fs.readFileSync(path.join(process.env.APPDATA || path.join(home, 'AppData', 'Roaming'), 'obsidian', 'obsidian.json'), 'utf8'));
    return Object.values(j.vaults || {}).sort((a, b) => (b.open ? 1 : 0) - (a.open ? 1 : 0) || (b.ts || 0) - (a.ts || 0)).map((v) => v.path).filter((p) => p && fs.existsSync(p));
  } catch (_) { return []; }
}
function places({ home = os.homedir(), vaultPaths = vaults(home) } = {}) {
  return { obsidian: vaultPaths, documents: [path.join(home, 'Documents')], desktop: [path.join(home, 'Desktop')], downloads: [path.join(home, 'Downloads')] };
}
const norm = (s) => String(s || '').toLowerCase().replace(/[يى]/g, 'ی').replace(/ك/g, 'ک').replace(/[\u064B-\u065F\u200c\u200f]/g, '').replace(/[\s_\-]+/g, ' ');
function inside(file, roots) {
  let real; try { real = fs.realpathSync(file); } catch (_) { return false; }
  return roots.some((r) => { try { const rel = path.relative(fs.realpathSync(r), real); return rel && !rel.startsWith('..') && !path.isAbsolute(rel); } catch (_) { return false; } });
}
const allowed = (file, roots) => TEXT.test(file) && !PRIVATE.test(path.basename(file)) && !file.split(/[\\/]/).some((p) => /^\.[^.]/.test(p)) && inside(file, roots);

// Words that say nothing about which file is meant.
const EMPTY = new Set('the a an of for with where that which i my me in on to and about chat file note من که رو را یه یک با از در تو توی به و برای این اون های ها هم چت گفتگو گفتگوی فایل یادداشت مربوط درباره دنبال'.split(' '));
// "X (older 3).json", "X (version 2026-…).json", "X.json" next to "X.md": one thing, its newest readable copy.
const COPY = / ?\((?:older|version|copy|old|backup|نسخه)[^)]*\)| - copy(?: \(\d+\))?/i;
const bare = (n) => norm(n.replace(/\.[a-z0-9]{1,8}$/i, '').replace(COPY, '')).trim();
const rank = (n) => (COPY.test(n) ? 0 : 4) + (/\.(?:md|markdown)$/i.test(n) ? 3 : /\.txt$/i.test(n) ? 2 : /\.(?:json|xml|html?|log)$/i.test(n) ? 0 : 1);
// Other files (a CNC drawing, a song) are found by name, kind and date only: never opened.
async function findFiles({ words, where, ext, days, roots = places(), limit = 8 }) {
  const kinds = new Set(String(ext || '').toLowerCase().split(/[^a-z0-9]+/).filter(Boolean)), since = Number(days) > 0 ? Date.now() - Number(days) * 864e5 : 0;
  const others = [];
  const dirs = roots[String(where || '').toLowerCase()] || [...new Set(Object.values(roots).flat())];
  const said = [...new Set(norm(words).split(' ').filter((w) => w.length > 1))], real = said.filter((w) => !EMPTY.has(w)); const want = (real.length ? real : said).slice(0, 12);
  const list = [], seen = new Set(), stack = dirs.slice().reverse();
  while (stack.length && list.length < MAX_FILES) {
    const d = stack.pop(); if (seen.has(d)) continue; seen.add(d);
    let es; try { es = await fs.promises.readdir(d, { withFileTypes: true }); } catch (_) { continue; }
    for (const e of es) {
      if (e.name.startsWith('.') || SKIP.has(e.name)) continue;
      const f = path.join(d, e.name);
      if (e.isDirectory()) stack.push(f); else if (e.isFile() && !PRIVATE.test(e.name)) { if (kinds.size && !kinds.has(path.extname(e.name).slice(1).toLowerCase())) continue; if (TEXT.test(e.name)) list.push(f); else if (others.length < 60000) others.push(f); }
    }
  }
  const hits = [];
  const one = async (f) => {
    try {
      const st = await fs.promises.stat(f); const name = norm(path.basename(f));
      if (st.mtimeMs < since) return;
      let body = ''; if (st.size <= MAX_BYTES && TEXT.test(f)) body = await fs.promises.readFile(f, 'utf8');
      const low = norm(body); const names = [], inside = [], spots = [];
      want.forEach((w, k) => { if (name.includes(w)) names.push(k); let i = low.indexOf(w), n = 0; if (i >= 0) inside.push([k, low.split(w).length - 1]); while (i >= 0 && n++ < 60) { spots.push([i, k]); i = low.indexOf(w, i + w.length); } });
      if (want.length && !names.length && !inside.length && !kinds.size) return;
      // Where the words stand together, for the line shown and for the score.
      spots.sort((a, b) => a[0] - b[0]); let best = new Set(), at = spots.length ? spots[0][0] : -1;
      for (let a = 0, b = 0; a < spots.length; a++) { while (b < spots.length && spots[b][0] - spots[a][0] < 300) b++; const s = new Set(spots.slice(a, b).map((x) => x[1])); if (s.size > best.size) { best = s; at = spots[a][0]; } if (best.size === want.length) break; }
      hits.push({ path: f, name: path.basename(f), changed: new Date(st.mtimeMs).toISOString().slice(0, 16).replace('T', ' '), size: st.size, names, inside, near: [...best], mtime: st.mtimeMs, snippet: low.slice(Math.max(0, at - 40), Math.max(0, at - 40) + 160).trim() });
    } catch (_) { /* gone or locked */ }
  };
  for (const f of others) { const n = norm(path.basename(f)); if (kinds.size || want.some((w) => n.includes(w))) list.push(f); }
  // Copies and older versions are not even read when the thing itself is there.
  const heads = new Map(); for (const f of list) { if (!TEXT.test(f)) continue; const k = bare(path.basename(f)), n = rank(path.basename(f)); if (!heads.has(k) || heads.get(k) < n) heads.set(k, n); }
  const todo = kinds.size ? list : list.filter((f) => !TEXT.test(f) || rank(path.basename(f)) === heads.get(bare(path.basename(f))));
  for (let i = 0; i < todo.length; i += 64) await Promise.all(todo.slice(i, i + 64).map(one));
  // A word that is in every second file tells little; one that is in three tells nearly all.
  const weigh = want.map((_, k) => Math.log(1 + todo.length / (1 + hits.filter((h) => h.names.includes(k) || h.inside.some((x) => x[0] === k)).length))); const all = weigh.reduce((a, b) => a + b, 0) || 1;
  for (const h of hits) h.score = (h.names.reduce((a, k) => a + weigh[k], 0) * 3 + h.inside.reduce((a, [k, n]) => a + weigh[k] * (0.6 + Math.min(1, n / 12)), 0) + h.near.reduce((a, k) => a + weigh[k], 0) * 1.4) / all + Math.max(0, 0.3 - (Date.now() - h.mtime) / 864e5 / 300);
  hits.sort((a, b) => b.score - a.score || b.mtime - a.mtime);
  const one1 = new Set(), files = hits.filter((h) => { const k = kinds.size ? h.path : bare(h.name); if (one1.has(k)) return false; one1.add(k); return true; });
  const sure = files.length === 1 || (files.length > 1 && files[0].score >= files[1].score * 1.3);
  return { searched: list.length, sure, files: files.slice(0, limit).map(({ score, mtime, names, inside, near, ...h }) => h) };
}
async function readFile(file, { roots = places(), max = 60000 } = {}) {
  const f = path.resolve(String(file || ''));
  if (!allowed(f, Object.values(roots).flat())) return { ok: false, error: 'not a text file in the folders this may read' };
  const text = await fs.promises.readFile(f, 'utf8');
  return { ok: true, name: path.basename(f), text: text.slice(0, max), cut: text.length > max };
}
// What may be opened in its own program: things to look at or work on, nothing that runs.
const VIEW = /\.(?:md|markdown|txt|csv|pdf|docx?|xlsx?|pptx?|png|jpe?g|gif|webp|bmp|svg|mp3|wav|flac|m4a|mp4|mov|mkv|flp|art|dxf|stl|step|3mf|psd|ai|html?)$/i;
function viewable(file, { roots = places() } = {}) { const f = path.resolve(String(file || '')); return VIEW.test(f) && !PRIVATE.test(path.basename(f)) && !f.split(/[\\/]/).some((p) => /^\.[^.]/.test(p)) && inside(f, Object.values(roots).flat()) ? f : null; }
const inVault = (file, roots = places()) => inside(file, roots.obsidian || []);
// Adding to a note, or a new note, straight on disk: Obsidian shows it at once. Nothing that is
// there is ever changed or replaced; what was added can be taken out again by hand.
const NOTE = /\.(?:md|markdown|txt)$/i;
// Does the new text bring along what stands in the note already? Then the note would hold it twice.
const plainText = (x) => String(x || '').replace(/[^\p{L}\p{N}]+/gu, '').toLowerCase();
const TWICE = 'nothing written: what you gave holds the words that stand in this note already, and they stay there by themselves. Give only the new words';
const brings = (rest, text) => plainText(rest).length > 15 && plainText(text).includes(plainText(rest));
async function addTo(file, text, { roots = places() } = {}) {
  const f = path.resolve(String(file || '')); if (!NOTE.test(f) || !allowed(f, Object.values(roots).flat())) return { ok: false, error: 'only a note (.md or .txt) in the person\'s own folders can be added to' };
  let was = ''; try { was = await fs.promises.readFile(f, 'utf8'); } catch (_) { return { ok: false, error: 'that note is not there' }; }
  if (brings(was, text)) return { ok: false, error: TWICE };
  await fs.promises.appendFile(f, (was && !was.endsWith('\n') ? '\n' : '') + (was.trim() ? '\n' : '') + String(text).trim() + '\n'); return { ok: true, path: f };
}
// Puts other words in the place of words this program itself added a moment ago; the person's own are never touched.
async function redo(file, mine, text, { roots = places() } = {}) {
  const f = path.resolve(String(file || '')); if (!NOTE.test(f) || !allowed(f, Object.values(roots).flat())) return { ok: false, error: 'only a note (.md or .txt) in the person\'s own folders can be changed' };
  let was = ''; try { was = await fs.promises.readFile(f, 'utf8'); } catch (_) { return { ok: false, error: 'that note is not there' }; }
  const old = String(mine || '').trim(), i = old ? was.lastIndexOf(old) : -1; if (i < 0) return { ok: false, error: 'what you wrote there has been changed since: it stays as it is' };
  if (brings(was.slice(0, i) + was.slice(i + old.length), text)) return { ok: false, error: TWICE };
  await fs.promises.writeFile(f, was.slice(0, i) + String(text).trim() + was.slice(i + old.length)); return { ok: true, path: f };
}
async function newNote(title, text, { roots = places(), where = '' } = {}) {
  const dir = (roots[where] || [])[0] || (roots.obsidian || [])[0] || (roots.documents || [])[0]; const t = String(title || '').trim().replace(/\.(?:md|markdown|txt)$/i, '').replace(/[\\/:*?"<>|#^[\]\u0000-\u001f]+/g, ' ').replace(/\s+/g, ' ').replace(/^[. ]+|[. ]+$/g, '').slice(0, 90);
  if (!dir || !t) return { ok: false, error: 'a new note needs a title' }; if (PRIVATE.test(t)) return { ok: false, error: 'not under that name' };
  const f = path.join(dir, t + '.md');
  try { await fs.promises.writeFile(f, String(text || '').trim() + '\n', { flag: 'wx' }); return { ok: true, path: f }; } catch (e) { return e.code === 'EEXIST' ? { ok: false, path: f, there: true, error: 'a note of that name is there already' } : { ok: false, error: e.message }; }
}
module.exports = { addTo, redo, newNote, viewable, inVault, findFiles, readFile, vaults, places, PRIVATE };
