// The releases step waits for npm to list each version it has just published before making its GitHub Release. npm
// can take several minutes to list a version it has accepted; the step used to give up after under a minute per
// version, so the first try of the releases job failed in nine of nine releases (#813). These run the step with a
// stand-in registry, GitHub and clock, so nothing sleeps and nothing is asked of npm or GitHub.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { releases } from '../scripts/publish.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const SHA = 'a'.repeat(40);
const packages = [
  { dir: 'cad', name: '@rulecad/cad', version: '0.16.0' },
  { dir: 'fit', name: '@rulecad/fit', version: '0.4.2' },
];

/** The step run with stand-ins: npm lists a version from its `listedOn`-th ask (never, without one). */
function run(listedOn, RELEASES = '@rulecad/cad@0.16.0') {
  let clock = 0;
  const asks = new Map();
  const made = [];
  const lines = [];
  const result = releases({
    env: { RELEASE_SHA: SHA, RELEASES },
    packages,
    onNpm: (name, version) => {
      const tag = `${name}@${version}`;
      asks.set(tag, (asks.get(tag) || 0) + 1);
      return listedOn[tag] !== undefined && asks.get(tag) >= listedOn[tag];
    },
    gh: (args) => {
      if (args[1] === 'view') throw new Error('release not found');
      made.push(args[2]);
    },
    git: () => '',
    sleep: (ms) => {
      assert.ok(ms > 0, 'never a wait of nothing');
      clock += ms;
    },
    now: () => clock,
    log: (l) => lines.push(l),
    warn: (l) => lines.push(l),
  });
  return { result, asks, made, waited: clock, out: lines.join('\n') };
}

test('the releases step waits through a slow npm listing and still makes the release', () => {
  const r = run({ '@rulecad/cad@0.16.0': 6 });
  assert.deepEqual(r.result, { made: ['@rulecad/cad@0.16.0'], missing: [] });
  assert.deepEqual(r.made, ['@rulecad/cad@0.16.0']);
  assert.equal(r.asks.get('@rulecad/cad@0.16.0'), 6);
  assert.match(r.out, /@rulecad\/cad@0\.16\.0 is on npm, listed after 2 min 30 s/, 'it says how long it waited');
});

test('a version npm never lists fails the step within its budget, and is named', () => {
  const r = run({}, '@rulecad/cad@0.16.0 @rulecad/fit@0.4.2');
  assert.deepEqual(r.result, { made: [], missing: ['@rulecad/cad@0.16.0', '@rulecad/fit@0.4.2'] });
  assert.ok(r.waited >= 9 * 60_000, `it waits about ten minutes before giving up (waited ${r.waited / 1000} s)`);
  assert.ok(r.waited <= 10 * 60_000, `inside the job's 15 minutes (waited ${r.waited / 1000} s)`);
  assert.match(r.out, /not on npm, so no release made: @rulecad\/cad@0\.16\.0, @rulecad\/fit@0\.4\.2/);
  assert.match(r.out, /@rulecad\/cad@0\.16\.0 is not listed on npm after 10 min/);
  // the budget is shared: once spent, the next version is asked once more and not waited for
  assert.equal(r.asks.get('@rulecad/fit@0.4.2'), 1);
});

test('a version listed at once is not waited for, and the wait left goes to the next', () => {
  const r = run({ '@rulecad/cad@0.16.0': 1, '@rulecad/fit@0.4.2': 3 }, '@rulecad/cad@0.16.0 @rulecad/fit@0.4.2');
  assert.deepEqual(r.result.made, ['@rulecad/cad@0.16.0', '@rulecad/fit@0.4.2']);
  assert.equal(r.waited, 60_000, 'two waits of thirty seconds, for fit alone');
  assert.match(r.out, /@rulecad\/cad@0\.16\.0 is on npm$/m);
  assert.match(r.out, /@rulecad\/fit@0\.4\.2 is on npm, listed after 1 min$/m);
});

test('the step still runs when started through a linked folder, rather than quietly doing nothing', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'releases-link-'));
  try {
    const link = path.join(dir, 'repo');
    fs.symlinkSync(ROOT, link, 'junction'); // a junction on Windows needs no extra rights; elsewhere a plain link
    const out = execFileSync(process.execPath, [path.join(link, 'scripts', 'publish.mjs'), '--releases-only'], {
      cwd: dir,
      encoding: 'utf8',
      env: { PATH: process.env.PATH, RELEASE_SHA: SHA, RELEASES: '' },
    });
    assert.match(out, /no releases to make/);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
