// Every program cad starts has a time limit (issue #812). git held up by a slow or broken network, or waiting for a
// password it has no way to ask for, gh the same, and node checking a design for a syntax error were each waited for
// without end, so the command never finished and said nothing. Now a program that runs past its limit is stopped, and
// cad says in one plain sentence which program it was and what cad was doing (lib/programs.mjs); and git is started
// with GIT_TERMINAL_PROMPT=0, so one with no credential fails at once instead of waiting at a prompt.
// A stand-in git or gh is a shell script, first on PATH, which Windows does not start from PATH (lib/programs.mjs
// takes only .com and .exe there), so the tests that plant one run on Linux and macOS. The shared helpers are in
// ./helpers.mjs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { workspace, object, runNode, remove, BOX } from './helpers.mjs';
import { findProgram, programLimit, PROGRAM_SECONDS, stalledAgain } from '../lib/programs.mjs';

const skip = process.platform === 'win32' && 'a stand-in git is a shell script, which Windows does not start from PATH';
const GIST = pathToFileURL(fileURLToPath(new URL('../lib/targets/gist.mjs', import.meta.url))).href;
const box = {
  variables: {
    w: { value: 20, unit: 'mm', rule: 'Width' },
    d: { value: 20, unit: 'mm', rule: 'Depth' },
    h: { value: 10, unit: 'mm', rule: 'Height' },
  },
};
// How long a stand-in that stalls sleeps, in seconds: far past the limits the tests give, and short enough that a
// test of a cad with no limits ends, and fails on what cad then says
const STALL = 20;

// A folder outside any workspace holding a stand-in program, a shell script of the lines given (from the folder's
// path), and PATH with that folder first
function standIn(name, lines) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), `rulecad-${name}-`));
  fs.writeFileSync(path.join(dir, name), ['#!/bin/sh', ...lines(dir), ''].join('\n'), { mode: 0o755 });
  return { dir, env: { PATH: `${dir}${path.delimiter}${process.env.PATH}` } };
}
// The real git, by its full path, for a stand-in that hands on what it does not stall on
const realGit = () => findProgram('git', { avoid: [] });
// A workspace kept in git, with one object committed: the real git run in it
function inGit(ws) {
  const git = (...a) =>
    execFileSync(realGit(), a, { cwd: ws, encoding: 'utf8', stdio: 'pipe', timeout: 60_000, killSignal: 'SIGKILL' });
  object(ws, 'home/box', box, BOX);
  fs.writeFileSync(path.join(ws, '.gitignore'), 'node_modules\n.trusted.json\n.cache\n');
  git('init', '-q', '-b', 'main');
  for (const [k, v] of [
    ['user.email', 'test@example.com'],
    ['user.name', 'Test'],
    ['commit.gpgsign', 'false'],
    ['tag.gpgsign', 'false'],
  ])
    git('config', k, v);
  git('add', '-A');
  git('commit', '-q', '-m', 'The box');
  return git;
}

test('the time limits: about a minute for work on this computer, a few minutes for a server, seconds to read a file', () => {
  assert.deepEqual(PROGRAM_SECONDS, { local: 60, network: 300, parse: 10 });
  assert.deepEqual(
    ['local', 'network', 'parse'].map((kind) => programLimit(kind, {})),
    [60_000, 300_000, 10_000],
  );
  assert.equal(programLimit(undefined, {}), 60_000, 'work on this computer, unless said');
  // CAD_PROGRAM_SECONDS: one limit for every program, in seconds; 0 for none
  for (const kind of ['local', 'network', 'parse']) {
    assert.equal(programLimit(kind, { CAD_PROGRAM_SECONDS: '900' }), 900_000);
    assert.equal(programLimit(kind, { CAD_PROGRAM_SECONDS: '0.5' }), 500);
    assert.equal(programLimit(kind, { CAD_PROGRAM_SECONDS: '0' }), 0, 'no limit');
    assert.equal(programLimit(kind, { CAD_PROGRAM_SECONDS: '' }), PROGRAM_SECONDS[kind] * 1000, 'as if not set');
    assert.equal(programLimit(kind, { CAD_PROGRAM_SECONDS: ' ' }), PROGRAM_SECONDS[kind] * 1000, 'nor is a space 0');
  }
  for (const bad of ['abc', '-1', 'Infinity', '5 minutes'])
    assert.throws(
      () => programLimit('local', { CAD_PROGRAM_SECONDS: bad }),
      (e) => e.code === 'program.limit' && e.message.includes(`(got "${bad}")`),
      bad,
    );
  // a stall is passed on by a catch that reads any other failure as an answer
  const stalled = Object.assign(new Error('stopped'), { code: 'program.stalled' });
  assert.throws(
    () => stalledAgain(stalled),
    (e) => e === stalled,
  );
  assert.doesNotThrow(() => stalledAgain(Object.assign(new Error('no such tag'), { status: 128 })));
});

test('a git that stalls is stopped at its limit, and cad says so in one plain sentence that names it', { skip }, () => {
  const { ws, cad, done } = workspace(),
    git = standIn('git', () => [`exec sleep ${STALL}`]);
  try {
    object(ws, 'home/box', box, BOX);
    const quick = cad.with({ env: { ...git.env, CAD_PROGRAM_SECONDS: '1' }, timeout: 60_000 });
    // (cad status waited for ever, and said nothing)
    let r = quick.run('status');
    assert.equal(r.status, 1, r.out);
    assert.match(r.stderr, /^git, which keeps releases, had not finished after 1 second, so cad stopped it\. /);
    assert.match(r.stderr, /cad was listing git's settings for this workspace \(git config\)\. /, 'what cad was doing');
    assert.match(r.stderr, /set CAD_PROGRAM_SECONDS to a number of seconds \(0 for no limit\)\n$/, 'and what to do');
    assert.equal(r.stderr.trim().split('\n').length, 1, `one line:\n${r.stderr}`);
    assert.doesNotMatch(r.out, /ETIMEDOUT|spawnSync|^\s+at /m, "none of Node's words");
    // to a program, by its code
    r = quick.run('history', 'home/box', '--json');
    assert.equal(r.status, 1, r.out);
    assert.equal(r.json?.error?.code, 'program.stalled', r.out);
    // a release says the stall as a stall, not as a folder that is no repository, and writes nothing
    const before = fs.readFileSync(path.join(ws, 'projects/home/objects/box.json'), 'utf8');
    r = quick.run('release', 'home/box', '-m', 'First');
    assert.equal(r.status, 1, r.out);
    assert.match(r.out, /git, which keeps releases, had not finished after 1 second/);
    assert.doesNotMatch(r.out, /is not a git repository yet/);
    assert.equal(fs.readFileSync(path.join(ws, 'projects/home/objects/box.json'), 'utf8'), before);
    // a limit that is no number is refused by name
    r = cad.with({ env: { ...git.env, CAD_PROGRAM_SECONDS: 'soon' }, timeout: 60_000 }).run('status', '--json');
    assert.equal(r.json?.error?.code, 'program.limit', r.out);
  } finally {
    done();
    remove(git.dir);
  }
});

test(
  'a push that stalls leaves the release made and says it was not pushed, and git is told not to prompt',
  { skip },
  () => {
    const { ws, cad, done } = workspace(),
      // a git that notes whether it may prompt, stalls on a push, and is the real git for the rest
      git = standIn('git', (dir) => [
        `echo "prompt=$GIT_TERMINAL_PROMPT" >> '${dir}/seen.txt'`,
        `for a in "$@"; do if [ "$a" = push ]; then exec sleep ${STALL}; fi; done`,
        `exec '${realGit()}' "$@"`,
      ]),
      seen = path.join(git.dir, 'seen.txt');
    try {
      inGit(ws)('remote', 'add', 'origin', 'https://example.invalid/never.git');
      const env = { ...git.env, CAD_PROGRAM_SECONDS: '5', GIT_TERMINAL_PROMPT: undefined };
      const r = cad.with({ env, timeout: 240_000 }).run('release', 'home/box', '-m', 'First', '--push');
      assert.equal(r.status, 1, r.out);
      assert.match(
        r.out,
        /released and tagged home\/box@0\.1\.0 here, but not pushed: git said git, which keeps releases,/,
      );
      assert.match(r.out, /after 5 seconds, so cad stopped it\. cad was pushing the release to origin \(git push\)/);
      assert.match(r.out, /Push it when you can: git push --follow-tags/);
      const said = fs.readFileSync(seen, 'utf8').trim().split('\n');
      assert.ok(said.length > 5, `git ran ${said.length} times`);
      assert.deepEqual([...new Set(said)], ['prompt=0'], 'every git cad started, the push among them');
      // the release is there, as the message says (read with the real git, which does not stall)
      assert.match(cad('status', 'home'), /box\s+0\.1\.0\s+up to date/);
      // one who sets GIT_TERMINAL_PROMPT keeps their setting
      fs.rmSync(seen);
      cad.with({ env: { ...git.env, GIT_TERMINAL_PROMPT: '1' } })('status', 'home');
      assert.deepEqual([...new Set(fs.readFileSync(seen, 'utf8').trim().split('\n'))], ['prompt=1']);
    } finally {
      done();
      remove(git.dir);
    }
  },
);

test('a git that stalls reading a release is said as that, not as a release with no such design', { skip }, () => {
  const { ws, cad, done } = workspace(),
    // a git that reads one file of the release, then stalls on the next (the design's own, read again as an object's)
    git = standIn('git', (dir) => [
      `for a in "$@"; do if [ "$a" = show ]; then`,
      `  if [ -f '${dir}/shown' ]; then exec sleep ${STALL}; fi`,
      `  touch '${dir}/shown'`,
      'fi; done',
      `exec '${realGit()}' "$@"`,
    ]);
  try {
    inGit(ws)('tag', '-a', 'home/box@0.1.0', '-m', 'First');
    const r = cad
      .with({ env: { ...git.env, CAD_PROGRAM_SECONDS: '5' }, timeout: 120_000 })
      .run('values', 'home/box@0.1.0', '--json');
    assert.equal(r.json?.error?.code, 'program.stalled', r.out); // (it said the release "has no home/box that can be read")
    assert.match(r.json.error.message, /reading a file as a release has it \(git show\)/);
  } finally {
    done();
    remove(git.dir);
  }
});

test('a gh that stalls while it makes a short link is stopped, and the refusal names gh and the step', { skip }, () => {
  const { ws, done } = workspace({ targets: { shorten: 'gist' } }),
    gh = standIn('gh', () => [`exec sleep ${STALL}`]);
  try {
    const out = runNode(
      'the gist target run with a gh that stalls',
      [
        '--input-type=module',
        '-e',
        `const { shorten } = await import(${JSON.stringify(GIST)});
         try { console.log(JSON.stringify({ id: await shorten('1.abc', { desc: 'model: demo/box' }) })); }
         catch (e) { console.log(JSON.stringify({ code: e.code ?? null, message: e.message })); }`,
      ],
      { cwd: ws, env: { ...process.env, ...gh.env, CAD_WORKSPACE: ws, CAD_PROGRAM_SECONDS: '1' }, timeout: 60_000 },
    );
    const r = JSON.parse(out.trim().split('\n').pop());
    assert.equal(r.code, 'program.stalled', out);
    assert.match(r.message, /^gh, GitHub's command that makes the short link's Gist, had not finished after 1 second/);
    assert.match(r.message, /cad was storing the link's data in a Gist \(gh gist create\)/);
  } finally {
    done();
    remove(gh.dir);
  }
});

test("a design's syntax error is still said, without its line, when node's check of the file runs out of time", () => {
  const { ws, cad, done } = workspace();
  try {
    object(ws, 'home/bad', box, 'export function main (v) {\n  return (\n}\n');
    const refusal = (run) => {
      const r = run('check', 'home/bad', '--json');
      assert.equal(r.status, 1, r.out);
      return r.json.error;
    };
    const full = refusal(cad.run);
    assert.deepEqual([full.code, full.line], ['design.run', 3], 'with time to read the file: the line it stopped at');
    // (a thousandth of a second: node has not started by then, as if it had stalled)
    const short = refusal(cad.with({ env: { CAD_PROGRAM_SECONDS: '0.001' } }).run);
    assert.deepEqual([short.code, short.line], ['design.run', undefined]);
    assert.match(short.message, /^Unexpected token/, 'the error as JavaScript says it');
  } finally {
    done();
  }
});
