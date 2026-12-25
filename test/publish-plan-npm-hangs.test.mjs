// The publish plan and an npm that does not answer (issue #876). scripts/publish-plan.mjs asked npm about each package
// with no time limit, so one hung `npm view` held the releases job until its own limit and failed the release with no
// word on why. Each question now has a limit (60 seconds), and the plan stops there with a message naming the package.
// Here npm is a stand-in script on PATH that hangs on one kind of question, in a repository of its own, and the plan
// is started as the workflow starts it, with the limit set to two seconds so the test does not wait a minute.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { NPM_SECONDS, npmSeconds } from '../scripts/publish-plan.mjs';

const SCRIPT = fileURLToPath(new URL('../scripts/publish-plan.mjs', import.meta.url));

// npm view <what> <field>: noted in FAKE_CALLS, then never answered when the field is FAKE_HANGS_ON (sleep takes this
// process's place, so stopping it leaves nothing running). Otherwise it answers as npm does of a package whose
// latest version is 0.3.4: the package is there, a later version is not.
const NPM = `#!/bin/sh
[ "$1" = view ] || { echo "fake npm: only view" >&2; exit 2; }
echo "npm $*" >> "$FAKE_CALLS"
[ "$3" = "$FAKE_HANGS_ON" ] && exec sleep 600
case "$3" in
  name) echo "$2" ;;
  dist-tags.latest) echo 0.3.4 ;;
  version) exit 1 ;;
  *) exit 2 ;;
esac
`;

/** A repository with one package released at 0.3.5 (its parent had 0.3.4), and npm stood in for. */
function workspace() {
  const top = fs.mkdtempSync(path.join(os.tmpdir(), 'publish-plan-hangs-')),
    dir = path.join(top, 'repo'),
    bin = path.join(top, 'bin'),
    calls = path.join(top, 'calls'),
    outputs = path.join(top, 'outputs');
  const git = (...a) =>
    execFileSync('git', a, { cwd: dir, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
  const gears = (version) => {
    fs.mkdirSync(path.join(dir, 'packages/gears'), { recursive: true });
    fs.writeFileSync(
      path.join(dir, 'packages/gears/package.json'),
      JSON.stringify({ name: '@rulecad/gears', version }, null, 2),
    );
  };
  fs.mkdirSync(bin);
  fs.writeFileSync(path.join(bin, 'npm'), NPM, { mode: 0o755 });
  const PATH = `${bin}${path.delimiter}${process.env.PATH}`;
  // The stand-in must be what the script finds: one that could not be run would leave the real npm next on PATH
  const found = spawnSync('npm', ['which'], { env: { PATH }, encoding: 'utf8' });
  if (!/^fake npm:/.test(found.stderr || '')) {
    fs.rmSync(top, { recursive: true, force: true });
    throw new Error(`the stand-in npm in ${bin} is not the one found on PATH: nothing is run`);
  }
  fs.mkdirSync(dir);
  git('init', '-q', '-b', 'main');
  git('config', 'user.email', 'test@example.com');
  git('config', 'user.name', 'test');
  gears('0.3.4');
  git('add', '.');
  git('commit', '-q', '-m', 'before');
  gears('0.3.5');
  git('commit', '-q', '-am', 'Release: @rulecad/gears 0.3.5');
  /** The plan started as the workflow starts it. The limit here only guards the test: the plan must stop by itself. */
  const run = (env = {}) => {
    fs.writeFileSync(calls, '');
    fs.writeFileSync(outputs, '');
    const r = spawnSync(process.execPath, [SCRIPT], {
      cwd: dir,
      encoding: 'utf8',
      env: { PATH, FAKE_CALLS: calls, GITHUB_OUTPUT: outputs, ...env },
      timeout: 3 * 60_000,
      killSignal: 'SIGKILL',
    });
    return {
      code: r.status,
      signal: r.signal,
      out: `${r.stdout}${r.stderr}`,
      calls: fs.readFileSync(calls, 'utf8').trim().split('\n').filter(Boolean),
      outputs: fs.readFileSync(outputs, 'utf8'),
    };
  };
  return { run, done: () => fs.rmSync(top, { recursive: true, force: true }) };
}

test('each question to npm is given 60 seconds, unless RULECAD_NPM_SECONDS gives another number above zero', () => {
  assert.equal(NPM_SECONDS, 60);
  assert.equal(npmSeconds({}), 60);
  assert.equal(npmSeconds({ RULECAD_NPM_SECONDS: '2' }), 2);
  assert.equal(npmSeconds({ RULECAD_NPM_SECONDS: '0.5' }), 0.5);
  for (const bad of ['', '0', '-3', 'soon', 'Infinity'])
    assert.equal(npmSeconds({ RULECAD_NPM_SECONDS: bad }), 60, `"${bad}" is no limit: 60`);
});

test('a hung npm stops the plan at its limit, naming the package it asked about, whichever question hangs', (t) => {
  if (process.platform === 'win32') return t.skip('npm is stood in for by a shell script: run on Linux and macOS');
  const w = workspace();
  try {
    // the questions in the order the plan asks them of one package: each hang is reached after the ones before it
    const questions = [
      ['version', '@rulecad/gears@0.3.5'],
      ['name', '@rulecad/gears'],
      ['dist-tags.latest', '@rulecad/gears'],
    ];
    questions.forEach(([field, what], i) => {
      const r = w.run({ FAKE_HANGS_ON: field, RULECAD_NPM_SECONDS: '2' });
      assert.equal(r.signal, null, `hung on ${field}: the plan stopped by itself, not at the test's own limit`);
      assert.equal(r.code, 1, `hung on ${field}: the plan fails\n${r.out}`);
      assert.ok(
        r.out.includes(`::error::npm did not answer within 2 s when asked about ${what} (npm view ${what} ${field})`),
        `hung on ${field}: it says so, naming ${what}\n${r.out}`,
      );
      assert.match(r.out, /No plan was made, so the publish job does not run and nothing is published/);
      assert.doesNotMatch(r.out, /\n\s+at /, 'in one line, with no stack of calls');
      assert.equal(r.calls.length, i + 1, `it asked npm nothing more after the question that hung\n${r.calls}`);
      assert.equal(r.calls.at(-1), `npm view ${what} ${field}`);
      assert.equal(r.outputs, '', 'and gave the jobs after it no plan');
      assert.doesNotMatch(r.out, /is due|nothing new to publish/, 'nor a verdict');
    });
  } finally {
    w.done();
  }
});

test('a limit that is no whole number of milliseconds, or a huge one, still asks npm', (t) => {
  if (process.platform === 'win32') return t.skip('npm is stood in for by a shell script: run on Linux and macOS');
  const w = workspace();
  try {
    // node refuses such a limit before it starts npm; read as npm saying no, every package would look new to npm
    for (const seconds of ['20.0005', '1e306']) {
      const r = w.run({ RULECAD_NPM_SECONDS: seconds });
      assert.equal(r.calls.length, 3, `${seconds} s: npm is asked\n${r.out}`);
      assert.match(r.out, /\+ @rulecad\/gears@0\.3\.5 is due/, `${seconds} s`);
    }
  } finally {
    w.done();
  }
});

test('an npm that answers is planned from as before, under the usual limit', (t) => {
  if (process.platform === 'win32') return t.skip('npm is stood in for by a shell script: run on Linux and macOS');
  const w = workspace();
  try {
    const r = w.run();
    assert.equal(r.code, 0, r.out);
    assert.match(r.out, /\+ @rulecad\/gears@0\.3\.5 is due/);
    assert.equal(r.outputs, 'due=true\nversions=@rulecad/gears@0.3.5\n');
    assert.deepEqual(r.calls, [
      'npm view @rulecad/gears@0.3.5 version',
      'npm view @rulecad/gears name',
      'npm view @rulecad/gears dist-tags.latest',
    ]);
  } finally {
    w.done();
  }
});
