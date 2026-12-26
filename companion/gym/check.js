// Modified in the Farsi Desktop Companion derivative (2026). See README and LICENSE.
'use strict';
// The first gate of the guard (local change): every test group at the same time, one line at the end.
//   node companion/gym/check.js [FOLDER]     FOLDER holds companion/; exit 1 when anything fails
const fs = require('fs'), path = require('path'); const { spawn } = require('child_process');
const dir = path.join(path.resolve(process.argv[2] || path.join(__dirname, '..', '..')), 'companion');
const persian = fs.readdirSync(path.join(dir, 'test')).filter((f) => /^persian-.*\.test\.js$/.test(f));
const groups = [persian.filter((f) => /ears|experience/.test(f)), persian.filter((f) => !/ears|experience/.test(f)).concat('ptt-chord.test.js'), ['listen', 'reflex', 'focus-guard', 'type-dictation', 'chooser-rules'].map((f) => f + '.test.js'), ['hands', 'assignment-integration', 'memory', 'rewrite'].map((f) => f + '.test.js')];
Promise.all(groups.map((g) => new Promise((done) => { let out = ''; const p = spawn(process.execPath, ['--test', ...g.map((f) => path.join('test', f))], { cwd: dir }); p.stdout.on('data', (d) => { out += d; }); p.on('exit', (code) => done({ code, pass: Number((/^ℹ pass (\d+)/m.exec(out) || [])[1] || 0), bad: [...new Set((out.match(/^✖ .+$/gm) || []).filter((x) => !/failing tests/.test(x)))] })); })))
  .then((r) => { const bad = r.flatMap((x) => x.bad); console.log((r.some((x) => x.code) ? 'FAILED ' : 'ok ') + r.reduce((s, x) => s + x.pass, 0) + ' pass, ' + bad.length + ' fail' + (bad.length ? '\n' + bad.join('\n') : '')); process.exit(r.some((x) => x.code) ? 1 : 0); });
