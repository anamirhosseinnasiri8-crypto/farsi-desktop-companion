// Modified in the Farsi Desktop Companion derivative (2026). See README and LICENSE.
'use strict';
// Badly said names, by sound against what is installed (src/sound-names.js). No list of wrong names.
const { test } = require('node:test'); const assert = require('node:assert/strict');
const { closest, worth } = require('../src/sound-names');
const apps = ['Excel', 'FL Studio 2026', 'Google Chrome', 'Microsoft Edge', 'Notepad', 'Spotify', 'Autodesk Fusion', 'Telegram', 'Claude', 'Clock', 'ChatGPT', 'ArtSpool', 'ArtCAM Pro 9.1', 'Obsidian', 'Steam', 'Microsoft Store', 'Python 3.11 Manuals (64-bit)'].map((name) => ({ name })).concat({ name: 'Calculator', localName: 'ماشین حساب' }, { name: 'Paint', localName: 'نقاشی' });
test('a mangled name is the program it sounds like', () => {
  for (const [said, name] of [['گیگلی کروم', 'Google Chrome'], ['گوگل بروم', 'Google Chrome'], ['گوگلی کروم', 'Google Chrome'], ['google broom', 'Google Chrome'], ['تلگراف', 'Telegram'], ['اسپاتی فور', 'Spotify'], ['ابسیدان', 'Obsidian'], ['فیوزن', 'Autodesk Fusion'], ['آرت کمپ', 'ArtCAM Pro 9.1'], ['ماشین نه حساب', 'Calculator'], ['استیم', 'Steam']]) { const r = closest(said, apps); assert.equal(r.app.name, name, said); assert.equal(r.clear, true, said); }
});
test('what is not installed, or is no name at all, is not guessed', () => { for (const s of ['واتساپ', 'فتوشاپ', 'فردا', 'بلیت مشهد', 'پنیر', '']) { const r = closest(s, apps); assert.ok(!r || !r.clear, s); } });
test('manuals and helpers are not told to the ears', () => { assert.ok(!worth(apps).some((n) => /Manuals/.test(n))); assert.ok(worth(apps).includes('Obsidian')); });
