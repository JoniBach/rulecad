// How the repository's scripts tell that they were started as a command (issue #877). Most compared the path they were
// started by, as typed, with their own address, which node gives with links followed. Started through a linked folder
// (macOS's /tmp is one), the two differ, so a script took itself for a module a test had loaded and ended at once,
// reporting success having done nothing. Each now asks the one helper, scripts/started.mjs, which follows both paths
// to the file they name: here the helper is tried on a linked folder, every script in scripts/ is held to using it,
// and two scripts are started through a link to the folder and must do their work.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { startedDirectly } from '../scripts/started.mjs';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const SCRIPTS = path.join(ROOT, 'scripts');

/**
 * A temporary folder holding `link`, a link to a folder (a junction on Windows, which needs no special rights),
 * removed after `fn`.
 * @param {string | null} target the folder linked to, or null for a new folder `real` beside the link
 * @param {(at: { link: string, real: string }) => void} fn
 */
function linked(target, fn) {
  const top = fs.mkdtempSync(path.join(os.tmpdir(), 'rulecad-started-')),
    link = path.join(top, 'link');
  try {
    const real = target ?? path.join(top, 'real');
    if (!target) fs.mkdirSync(real);
    fs.symlinkSync(real, link, 'junction');
    fn({ link, real });
  } finally {
    // the link by itself first, so that nothing removing the folder can follow it into the repository
    fs.rmSync(link, { force: true });
    fs.rmSync(top, { recursive: true, force: true });
  }
}

test('a script is known as started when the path given reaches its file, through a linked folder or not', () => {
  linked(null, ({ link, real }) => {
    fs.writeFileSync(path.join(real, 'script.mjs'), '');
    fs.writeFileSync(path.join(real, 'other.mjs'), '');
    // node gives a module its address with links followed
    const url = pathToFileURL(fs.realpathSync(path.join(real, 'script.mjs'))).href;
    assert.equal(startedDirectly(url, path.join(real, 'script.mjs')), true, 'by its own path');
    assert.equal(startedDirectly(url, path.join(link, 'script.mjs')), true, 'through the linked folder');
    assert.equal(startedDirectly(url, path.join(link, 'other.mjs')), false, 'another file was started: loaded by it');
    assert.equal(startedDirectly(url, undefined), false, 'node started with no file (node -e)');
    assert.equal(startedDirectly(url, path.join(link, 'gone.mjs')), false, 'a path that names no file');
  });
  // and with nothing given, it reads the path this process was started by: this file, not the helper
  assert.equal(startedDirectly(pathToFileURL(path.join(SCRIPTS, 'started.mjs')).href), false);
});

test('every script in scripts/ asks the one helper, and none compares the paths itself', () => {
  // test-running.mjs is loaded into each test file's process and reads the path to name the file that is running:
  // it never asks whether it was started itself
  const READS_THE_PATH = ['started.mjs', 'test-running.mjs'];
  const scripts = fs.readdirSync(SCRIPTS).filter((name) => name.endsWith('.mjs'));
  const own = [],
    asks = [];
  for (const name of scripts) {
    const text = fs.readFileSync(path.join(SCRIPTS, name), 'utf8');
    if (/startedDirectly\(import\.meta\.url\)/.test(text)) asks.push(name);
    if (!READS_THE_PATH.includes(name) && /process\.argv\[1\]|import\.meta\.main/.test(text)) own.push(name);
  }
  assert.deepEqual(
    own,
    [],
    'these read process.argv[1] (or import.meta.main) themselves: ask startedDirectly(import.meta.url), from ' +
      'scripts/started.mjs, which also knows a script started through a linked folder',
  );
  for (const name of [
    'check-codes.mjs',
    'ci-red.mjs',
    'ci-rerun.mjs',
    'ci-verdict.mjs',
    'firmware.mjs',
    'fixings-inventory.mjs',
    'lint.mjs',
    'notes-check.mjs',
    'npm-behind.mjs',
    'publish-plan.mjs',
    'publish.mjs',
    'release.mjs',
    'rules-table.mjs',
    'test.mjs',
  ])
    assert.ok(asks.includes(name), `scripts/${name} asks the helper`);
  assert.ok(asks.length >= 29, `${asks.length} scripts ask the helper`);
});

test('the two scripts kept outside scripts/ ask the helper too', () => {
  linked(ROOT, ({ link }) => {
    const run = (script, ...args) =>
      spawnSync(process.execPath, [path.join(link, script), ...args], { cwd: ROOT, encoding: 'utf8', timeout: 60_000 });
    // with no folder to weigh it refuses: before, it ended with success, having weighed nothing
    const weigh = run('test/install-weight.mjs');
    assert.equal(weigh.status, 1, weigh.stderr);
    assert.match(weigh.stderr, /say which installed project to weigh/);
  });
  // machines.mjs says nothing when all is in step, so a run could not tell doing its work from doing none
  const machines = fs.readFileSync(path.join(ROOT, 'packages/create-rulecad/scripts/machines.mjs'), 'utf8');
  assert.match(machines, /if \(startedDirectly\(import\.meta\.url\)\)/);
  assert.doesNotMatch(machines, /process\.argv\[1\]/);
});

test('a script started through a linked folder does its work', () => {
  linked(SCRIPTS, ({ link }) => {
    const run = (script, ...args) =>
      spawnSync(process.execPath, [path.join(link, script), ...args], {
        cwd: ROOT,
        encoding: 'utf8',
        timeout: 2 * 60_000,
        killSignal: 'SIGKILL',
      });
    // the release script's help: before, it printed nothing and ended with success
    const help = run('release.mjs', '--help');
    assert.equal(help.status, 0, help.stderr);
    assert.match(help.stdout, /node scripts\/release\.mjs \[--dry-run\]/, 'it printed its options');
    // the order of a first publish, asked for a package that is not there: refused before npm is asked anything
    const first = run('publish-plan.mjs', '--first', 'no-such-package');
    assert.equal(first.status, 1, `${first.stdout}${first.stderr}`);
    assert.match(first.stderr, /no package in packages\/no-such-package/);
  });
});
