// SPDX-License-Identifier: Apache-2.0
// Run from the repository root: node scripts/test-persian.cjs
// Executes the checked-in Persian regression suite, not a live desktop test.
const { readdirSync } = require('node:fs');
const { resolve, join } = require('node:path');
const { spawnSync } = require('node:child_process');

const root = resolve(__dirname, '..');
const testDir = join(root, 'companion', 'test');
let files;
try {
  files = readdirSync(testDir, { withFileTypes: true })
    .filter(entry => entry.isFile() && /^persian-.*\.test\.js$/.test(entry.name))
    .map(entry => join(testDir, entry.name))
    .sort();
} catch (error) {
  console.error('Cannot read Persian test directory:', error.message);
  process.exit(1);
}
if (files.length === 0) {
  console.error('No Persian regression tests found. Check your checkout.');
  process.exit(1);
}

console.log('Running ' + files.length + ' Persian regression test files.');
const result = spawnSync(process.execPath, ['--test', ...files], {
  cwd: root,
  stdio: 'inherit',
  shell: false,
});
if (result.error) {
  console.error('Unable to run tests:', result.error.message);
  process.exit(1);
}
if (result.signal) console.error('Test runner stopped:', result.signal);
process.exitCode = result.status ?? 1;
