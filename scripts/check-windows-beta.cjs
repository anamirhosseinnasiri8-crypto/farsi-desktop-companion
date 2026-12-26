// SPDX-License-Identifier: Apache-2.0
// Read-only preflight for a local Windows beta package. No downloads or build.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');

const required = [
  'build/icon.ico',
  'node_modules/.bin/electron-builder.cmd',
  'vendor/whisper/whisper-cli.exe',
  'vendor/whisper/whisper-server.exe',
  'vendor/whisper-models/ggml-base.en-q5_1.bin',
  'vendor/voice/kokoro-multi-lang-v1_0/model.onnx',
  'vendor/voice/kokoro-multi-lang-v1_0/voices.bin',
  'vendor/voice/kokoro-multi-lang-v1_0/tokens.txt',
  'vendor/voice/kokoro-multi-lang-v1_0/lexicon-gb-en.txt',
  'vendor/voice/kokoro-multi-lang-v1_0/lexicon-us-en.txt',
  'vendor/voice/kokoro-multi-lang-v1_0/LICENSE',
  'vendor/embed-models/all-MiniLM-L6-v2/model_quantized.onnx',
  'vendor/embed-models/all-MiniLM-L6-v2/vocab.txt',
];
const problems = [];
function read(file) {
  try { return fs.readFileSync(path.join(root, file), 'utf8'); }
  catch { problems.push('Missing source: ' + file); return ''; }
}
if (process.platform !== 'win32') problems.push('Use Windows for this Windows build.');
for (const file of required) {
  try {
    const stat = fs.statSync(path.join(root, file));
    if (!stat.isFile() || stat.size === 0) problems.push('Missing or empty: ' + file);
  } catch { problems.push('Missing: ' + file); }
}
try {
  if (!fs.statSync(path.join(root, 'vendor/voice/kokoro-multi-lang-v1_0/espeak-ng-data')).isDirectory()) {
    problems.push('Missing eSpeak voice data directory.');
  }
} catch { problems.push('Missing eSpeak voice data directory.'); }

const config = read('electron-builder.companion.config.js');
const main = read('src/main-companion.js');
const updateChannel = read('companion/src/channel.js');
const uninstaller = read('companion/installer/uninstall.nsh');
if (/appId:\s*['"]com\.nus\.companion['"]/.test(config) ||
    /productName:\s*['"]Nus Companion['"]/.test(config)) {
  problems.push('Inherited app identity: create a distinct Farsi beta package.');
}
if (/publish:[^\n]*potlakai/.test(config)) problems.push('Inherited publish destination: do not publish to upstream.');
if (/app\.setName\(['"]Nus Companion['"]\)/.test(main) ||
    /app\.getPath\(['"]appData['"]\)\s*,\s*['"]Nus Companion['"]/.test(main)) {
  problems.push('Inherited runtime identity/profile: isolate beta data before distribution.');
}
if (/potlakai\.github\.io\/nus\/companion\/channel\.json/.test(updateChannel)) {
  problems.push('Inherited signed update channel: establish a separate reviewed beta update policy.');
}
if (/potlakai\.github\.io\/nus\/feedback\.html/.test(uninstaller)) {
  problems.push('Inherited uninstall feedback destination: review before distributing this fork.');
}
console.log(JSON.stringify({ ok: problems.length === 0, problems }, null, 2));
process.exitCode = problems.length ? 1 : 0;
// A clean preflight is not a security review or installer verification.
