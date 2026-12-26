// Modified in the Farsi Desktop Companion derivative (2026). See README and LICENSE.
'use strict';
// Keeps steps.ps1 running and passes it one JSON line per request.
const { spawn } = require('child_process');
const path = require('path');
const readline = require('readline');
// Only fixed control labels are safe. A tab or button can contain a private title.
const labels = /^(?:stop|stop generating|stop streaming|stop response|stop answering|توقف|ارسال|send|send message|send prompt|new chat|new|chat|claude|code|cowork|codex|tab|focus)$/i;
const keys = { 8:'Backspace', 9:'Tab', 13:'Enter', 16:'Shift', 17:'Ctrl', 18:'Alt', 27:'Esc', 32:'Space', 33:'PageUp', 34:'PageDown', 35:'End', 36:'Home', 37:'Left', 38:'Up', 39:'Right', 40:'Down', 46:'Delete' };
function auditName(j) {
  if (typeof j.press === 'string') return 'press ' + (labels.test(j.press) ? j.press : 'control');
  if (!Array.isArray(j.chord) || !j.chord.every(Number.isInteger)) return '';
  const shortcut = j.chord.includes(17) || j.chord.includes(18);
  return 'keys ' + j.chord.map(k => keys[k] || (k >= 112 && k <= 123 ? 'F' + (k-111) :
    shortcut && ((k >= 65 && k <= 90) || (k >= 48 && k <= 57)) ? String.fromCharCode(k) : 'printable')).join('+');
}
function createSidecar({ log = () => {}, file = path.join(__dirname, 'steps.ps1'), spawnFn = spawn } = {}) {
  let p = null, n = 0; const waiting = new Map();
  function up() {
    if (p) return p;
    const me = spawnFn('powershell.exe', ['-NoProfile', '-Sta', '-ExecutionPolicy', 'Bypass', '-File', file], { stdio: ['pipe', 'pipe', 'ignore'], windowsHide: true });
    p = me;
    readline.createInterface({ input: me.stdout }).on('line', (l) => { let j; try { j = JSON.parse(l.replace(/^\uFEFF/, '')); } catch (_) { return; } if (j.audit) { const name = auditName(j); if (name) log('steps: ' + name); return; } const w = waiting.get(j.id); if (w) { waiting.delete(j.id); w(j); } });
    const gone = () => { if (p === me) p = null; for (const [, w] of waiting) w({ ok: false, error: 'the reader stopped' }); waiting.clear(); };
    me.on('exit', gone); me.on('error', gone); me.stdin.on('error', () => {});
    return me;
  }
  return {
    request(op, params = {}, ms = 20000) {
      return new Promise((done) => {
        const id = ++n; const t = setTimeout(() => { if (waiting.delete(id)) done({ ok: false, error: 'no answer from the reader' }); }, ms);
        waiting.set(id, (j) => { clearTimeout(t); done(j); });
        try { up().stdin.write(JSON.stringify(Object.assign({}, params, { id, op })) + '\n'); } catch (e) { waiting.delete(id); clearTimeout(t); done({ ok: false, error: e.message }); }
      });
    },
    close() { const q = p; p = null; if (q) { try { q.stdin.end(); } catch (_) {} try { q.kill(); } catch (_) {} } },
  };
}
module.exports = { createSidecar, auditName };
