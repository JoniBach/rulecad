// scripts/npm-behind.mjs and its workflow: a version on main that npm lacks fails a named job, naming the package,
// once its release has had time to go out; a package npm has never had is named as needing its first publish.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { GRACE_HOURS, behindNote, npmBehind } from '../scripts/npm-behind.mjs';

const pkg = (dir, version) => ({ dir, name: `@rulecad/${dir}`, version });
const packages = [pkg('fit', '0.3.0'), pkg('flexures', '0.5.17'), pkg('topopt', '0.3.8'), pkg('gears', '0.1.0')];
// As on 26 November: npm held flexures 0.5.15 and topopt 0.3.6 while main had 0.5.17 and 0.3.8; gears never published
const npm = {
  onNpm: (name, version) =>
    ({ '@rulecad/fit': '0.3.0', '@rulecad/flexures': '0.5.15', '@rulecad/topopt': '0.3.6' })[name] === version,
  exists: (name) => name !== '@rulecad/gears',
};
const NOW = Date.UTC(2026, 10, 28);
const hoursAgo = (h) => NOW - h * 3600e3;

test('npm lacking the version main has is named, package by package, once past the grace', () => {
  const r = npmBehind(packages, npm, () => hoursAgo(48), NOW);
  assert.deepEqual(
    r.behind.map((p) => `${p.name}@${p.version}${p.brandNew ? ' (new)' : ''}`),
    ['@rulecad/flexures@0.5.17', '@rulecad/topopt@0.3.8', '@rulecad/gears@0.1.0 (new)'],
  );
  assert.deepEqual(r.waiting, []);
  assert.match(behindNote(r.behind[0]), /^::error::@rulecad\/flexures@0\.5\.17 is on main and not on npm/);
  assert.match(
    behindNote(r.behind[2]),
    /^::error::@rulecad\/gears is on main at 0\.1\.0 and not on npm at all: .*first-publish\.sh/,
  );
});

test('a version set within the grace is waited for, and one whose setting commit cannot be found is not', () => {
  const r = npmBehind(packages, npm, (p) => (p.dir === 'topopt' ? hoursAgo(GRACE_HOURS - 1) : null), NOW);
  assert.deepEqual(
    r.waiting.map((p) => p.name),
    ['@rulecad/topopt'],
  );
  assert.deepEqual(
    r.behind.map((p) => p.name),
    ['@rulecad/flexures', '@rulecad/gears'],
  );
  assert.deepEqual(
    npmBehind([packages[0]], npm, () => null, NOW),
    { behind: [], waiting: [] },
  );
});

test('the npm-behind workflow runs the check every day, on main with its history, in a job of its own', () => {
  const yml = fs
    .readFileSync(new URL('../.github/workflows/npm-behind.yml', import.meta.url), 'utf8')
    .replace(/\r\n/g, '\n');
  assert.match(yml, /^ {2}schedule:\n {4}- cron: '\d+ \d+ \* \* \*'/m, 'every day');
  assert.match(yml, /^ {2}workflow_dispatch:/m, 'and by hand');
  assert.match(yml, /^permissions:\n {2}contents: read$/m, 'read-only');
  assert.match(yml, /^ {2}npm-behind-main:\n {4}name: npm has main's versions$/m, 'a named job');
  assert.match(yml, /ref: main\n\s+fetch-depth: 0/, 'main, with its history');
  assert.match(yml, /timeout-minutes: \d+/);
  assert.match(yml, /run: node scripts\/npm-behind\.mjs\s*$/, 'the check is its last step');
  assert.doesNotMatch(yml, /continue-on-error/);
});
