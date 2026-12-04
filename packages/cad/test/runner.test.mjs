// The one runner cad's tests start the command through (./helpers.mjs): a run that should succeed fails its test on any
// other exit, and a run that should fail fails its test when it succeeds, so no test passes on a status it never read.
// And the one way they remove a workspace or scratch folder (helpers' remove): Windows refuses a removal now and then,
// so no test file has a removal of its own that fails a test which passed.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { workspace, runCad, findingsOf, object, remove, BOX } from './helpers.mjs';

const HERE = fileURLToPath(new URL('./', import.meta.url));

test('cad() fails its test, with the command, its exit status and what it printed, when the command exits 1', () => {
  const { cad, done } = workspace();
  try {
    assert.match(cad('--version'), /^\d+\.\d+\.\d+\s*$/, 'a run that exits 0 gives its output');
    assert.equal(cad.ok('--version'), cad('--version'), 'cad.ok is cad by name');
    assert.throws(
      () => cad('chekc', 'demo/block'),
      (e) => {
        assert.equal(e.name, 'AssertionError');
        assert.match(e.message, /a run that should succeed did not/);
        assert.match(e.message, /cad chekc demo\/block/, 'the command');
        assert.match(e.message, /exited 1/, 'its exit status');
        assert.match(e.message, /no command "chekc"/, 'what it printed');
        return true;
      },
    );
    assert.throws(() => cad.json('chekc'), /exited 1/, 'cad.json fails the same way');
    assert.throws(() => cad.json('--version'), /printed no JSON/, 'and fails when the output is not JSON');
  } finally {
    done();
  }
});

test('cad.refused() fails its test when the command exits 0, or fails without the code or text it was to print', () => {
  const { cad, done } = workspace();
  try {
    assert.match(
      cad.refused('no command "chekc"', 'chekc'),
      /cad help lists them/,
      'a refusal with its text gives the output',
    );
    assert.match(cad.refused(/no command "\w+"/, 'chekc'), /chekc/, 'the text can be a pattern');
    assert.throws(
      () => cad.refused('anything', '--version'),
      (e) => {
        assert.equal(e.name, 'AssertionError');
        assert.match(e.message, /a run that should fail succeeded/);
        assert.match(e.message, /cad --version/);
        assert.match(e.message, /exited 0/);
        return true;
      },
    );
    assert.throws(
      () => cad.refused('model.sealed', 'chekc'),
      /a run failed, but without "model\.sealed"/,
      'a failure for another reason is not the refusal asked for',
    );
  } finally {
    done();
  }
});

test('cad.run() keeps the exit status whatever it is, and a timeout stops a run that would hang and says so', () => {
  const { ws, cad, done } = workspace();
  try {
    const r = cad.run('chekc');
    assert.equal(r.status, 1);
    assert.equal(r.code, 1, 'code is status under its older name');
    assert.match(r.out, /no command "chekc"/);
    assert.equal(r.json, undefined, 'output that is not JSON reads as no JSON');
    assert.equal(cad.run('--version').status, 0);
    assert.equal(runCad(ws, ['--version']).status, 0, 'runCad is the same runner, for a folder of any kind');
    const slow = cad.with({ timeout: 1 });
    assert.equal(slow.run('--version').status, null, 'a run past its timeout is stopped');
    assert.throws(() => slow('--version'), /ran past 0\.001 s, so it may hang/);
    assert.throws(
      () => slow.refused('x', '--version'),
      /a run that should fail was stopped/,
      'a run stopped by its timeout is no refusal',
    );
    assert.equal(
      cad.with({ env: { CAD_TRUSTED: undefined } }).run('--version').status,
      0,
      'env adds to the environment, or takes a name out',
    );
  } finally {
    done();
  }
});

test("cad.findings() gives a check's findings, pass or fail, and fails its test when the exit status disagrees with them", () => {
  const { ws, cad, done } = workspace();
  try {
    const plate = (w) => ({
      uses: ['x1c'],
      variables: {
        w: { value: w, unit: 'mm', rule: 'Width' },
        d: { value: 20, unit: 'mm', rule: 'Depth' },
        h: { value: 2, unit: 'mm', rule: 'Height' },
      },
    });
    object(ws, 'demo/plate', plate(40), BOX);
    object(ws, 'demo/wide', plate(400), BOX);
    assert.ok(
      !cad.findings('check', 'demo/plate', '--json').some((x) => x.level === 'fail'),
      'a check that passes, exit 0',
    );
    assert.equal(
      cad.findings('check', 'demo/wide', '--json').find((x) => x.code === 'print.bed').level,
      'fail',
      'a check that fails, exit 1: its findings all the same',
    );
    // the same runs, as if the command had exited otherwise: a crash after printing, or a failure left at exit 0
    const r = cad.run('check', 'demo/wide', '--json');
    assert.throws(
      () => findingsOf({ ...r, json: r.json, status: 0 }),
      /a run with a failing finding should exit 1, and this one did not[\s\S]*exited 0/,
    );
    const p = cad.run('check', 'demo/plate', '--json');
    assert.throws(() => findingsOf({ ...p, json: p.json, status: 1 }), /a run with no failing finding should exit 0/);
    assert.throws(
      () => findingsOf({ ...p, json: p.json, status: null, signal: 'SIGKILL' }),
      /exited on SIGKILL/,
      'a run stopped part way is no answer',
    );
    assert.throws(
      () => cad.findings('chekc', '--json'),
      /the run printed no findings[\s\S]*exited 1/,
      'nor is a run that printed no findings',
    );
  } finally {
    done();
  }
});

test('no cad test starts the command itself: every run goes through the runner in ./helpers.mjs', () => {
  const files = fs.readdirSync(HERE).filter((f) => f.endsWith('.test.mjs'));
  // the command's path (helpers' BIN) as an argument of its own in a list, or a path of the file's own to the command
  const own = files.filter((f) =>
    /[[,]\s*BIN\s*[,\]]|bin\/cad\.mjs/.test(
      fs.readFileSync(new URL(f, import.meta.url), 'utf8').replace(/^import\b[\w$*\s{},]*?\bfrom\s+'[^']+';?/gm, ''),
    ),
  );
  assert.deepEqual(
    own,
    [],
    'these test files start the cad command with a spawnSync or execFileSync of their own, so a wrong exit status can pass: use cad(), cad.refused() or cad.run() from workspace() instead',
  );
});

// A folder removed with all in it, as a test file would write it: fs.rmSync or fs.rm with `recursive`, or fs.rmdirSync
// or fs.rmdir. (A single file removed, with no `recursive`, is a step of a test and stays as it is.)
const REMOVES = /\brm(?:Sync)?\s*\([^;]*?\brecursive\b|\brmdir(?:Sync)?\s*\(/;

test('no cad test removes a folder itself: a workspace or scratch folder goes through remove() in ./helpers.mjs', () => {
  // (this file is left out: it holds the examples below)
  const files = fs.readdirSync(HERE).filter((f) => f.endsWith('.test.mjs') && f !== 'runner.test.mjs');
  const own = files.filter((f) => REMOVES.test(fs.readFileSync(new URL(f, import.meta.url), 'utf8')));
  assert.deepEqual(
    own,
    [],
    'these test files remove a folder with an fs.rmSync of their own, which Windows refuses now and then while something still has the folder open: use done() from workspace(), or remove() from ./helpers.mjs',
  );
  // the rule reads these as a folder removed, however the call is laid out
  for (const text of [
    'fs.rmSync(ws, { recursive: true, force: true })',
    'done: () => fs.rmSync(\n    ws,\n    { force: true, recursive: true, maxRetries: 10 },\n  )',
    "await fs.promises.rm(path.join(ws, '.cache'), { recursive: true })",
    'rmSync(dir, { recursive: true })',
    'fs.rmdirSync(dir)',
  ])
    assert.match(text, REMOVES);
  // and not these: one file removed, the helper itself, the command's own `remove`
  for (const text of [
    "fs.rmSync(path.join(ws, 'rules/m3.json'));\nfs.mkdirSync(dir, { recursive: true });",
    'fs.rmSync(alias, { force: true });',
    'remove(ws);',
    "cad('remove', 'p/box');",
    'const arm = (v) => v;',
  ])
    assert.doesNotMatch(text, REMOVES);
});

test('remove() removes a folder with all in it, tries again for as long as asked when refused, and a folder that is not there is no error', () => {
  const { ws, done } = workspace();
  try {
    const dir = path.join(ws, 'scratch');
    fs.mkdirSync(path.join(dir, 'deep/er'), { recursive: true });
    fs.writeFileSync(path.join(dir, 'deep/er/file.txt'), 'x');
    remove(dir);
    assert.ok(!fs.existsSync(dir));
    remove(dir); // (gone already)
    remove(path.join(ws, 'never-made'), { wait: 0 });
    // an error of another kind (here a path Node will not take) is not tried again: it fails the test at once, as itself
    const t0 = Date.now();
    assert.throws(
      () => remove(`${ws}\0`),
      (e) => e.code !== 'EPERM',
    );
    assert.ok(Date.now() - t0 < 1000, 'it did not wait');
    // a folder that can't be removed yet is tried again for as long as asked, then fails the test as itself. Here it
    // is one whose parent may not be written to, which no wait will change (not on Windows, where a folder's mode
    // doesn't keep what is in it; nor as root, who may write anywhere)
    if (process.platform !== 'win32' && process.getuid() !== 0) {
      const held = path.join(ws, 'held'),
        refusal = (e) => ['EACCES', 'EPERM'].includes(e.code);
      fs.mkdirSync(path.join(held, 'in'), { recursive: true });
      fs.chmodSync(held, 0o555);
      try {
        const t1 = Date.now();
        assert.throws(() => remove(path.join(held, 'in'), { wait: 300 }), refusal);
        const waited = Date.now() - t1;
        assert.ok(waited >= 300 && waited < 5000, `it kept trying for 300 ms (${waited} ms)`);
        const t2 = Date.now();
        assert.throws(() => remove(path.join(held, 'in'), { wait: 0 }), refusal);
        assert.ok(Date.now() - t2 < 1000, 'and with no wait it tries once');
      } finally {
        fs.chmodSync(held, 0o755);
      }
    }
  } finally {
    done();
  }
  assert.ok(!fs.existsSync(ws), 'done() removes the workspace through it');
});
