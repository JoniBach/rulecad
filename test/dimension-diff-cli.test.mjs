// The dimension diff (scripts/dimension-diff.mjs) run as a command, on a real two-commit diff: a scratch git
// repository holding the kit and the template, committed twice (the second with the printer's M3 pilot hole drawn
// larger, so the template's box changes), then a third time with only package-lock.json changed. The row is printed,
// --fail exits 1, --md prints the table, an unknown commit exits 0 with its message, an object failing at both commits
// is listed as not compared, the summary says when a commit was not built with its own dependencies, and --clean
// removes the copies it made. And --help prints the usage, where any word the script does not know is refused.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';
import { ROOT } from '../scripts/dimension-diff.mjs';

const BOX = 'packages/create-rulecad/template/home/box';
const BROKEN = 'packages/create-rulecad/template/home/broken';
const OBJECTS = 'packages/create-rulecad/template/projects/home/objects';

// The kit's files as this checkout has them (its working tree: the script under test included), less what no build
// reads: tests, the machines' workspaces and the viewer's site
function copyKit(repo) {
  const files = execFileSync('git', ['ls-files', '--', 'packages', 'package.json', 'package-lock.json'], {
    cwd: ROOT,
    encoding: 'utf8',
  })
    .split('\n')
    .filter((f) => f && !/\/test\/|^packages\/create-rulecad\/machines\/|^packages\/viewer\//.test(f))
    .filter((f) => fs.existsSync(path.join(ROOT, f)));
  for (const f of [...files, 'scripts/dimension-diff.mjs', 'scripts/started.mjs']) {
    fs.mkdirSync(path.dirname(path.join(repo, f)), { recursive: true });
    fs.copyFileSync(path.join(ROOT, f), path.join(repo, f));
  }
  // this checkout's installed dependencies, linked in as the repository's own
  fs.symlinkSync(path.join(ROOT, 'node_modules'), path.join(repo, 'node_modules'), 'junction');
  for (const p of fs.readdirSync(path.join(ROOT, 'packages'))) {
    const own = path.join(ROOT, 'packages', p, 'node_modules');
    if (fs.existsSync(own) && fs.existsSync(path.join(repo, 'packages', p)))
      fs.symlinkSync(own, path.join(repo, 'packages', p, 'node_modules'), 'junction');
  }
  fs.writeFileSync(path.join(repo, '.gitignore'), 'node_modules\n.cache\n');
}

// An object whose build fails, the same way at every commit
function addBroken(repo) {
  const at = path.join(repo, OBJECTS);
  fs.writeFileSync(
    path.join(at, 'broken.js'),
    "export function main () { throw new Error('this object is broken on purpose') }\n",
  );
  fs.writeFileSync(
    path.join(at, 'broken.json'),
    JSON.stringify({ name: 'broken', title: 'Broken', version: '0.1.0', uses: ['x1c'], variables: {} }, null, 2),
  );
}

// A link taken off (a junction on Windows may need rmdirSync)
const unlink = (at) => {
  try {
    fs.unlinkSync(at);
  } catch {
    fs.rmdirSync(at);
  }
};
const git = (repo, ...args) =>
  execFileSync('git', ['-c', 'user.name=test', '-c', 'user.email=test@example.com', ...args], {
    cwd: repo,
    encoding: 'utf8',
  }).trim();
const commit = (repo, message) => {
  git(repo, 'add', '-A');
  git(repo, 'commit', '-q', '--no-gpg-sign', '--no-verify', '-m', message);
  return git(repo, 'rev-parse', 'HEAD');
};

test('the dimension diff as a command, on two real commits of the template', (t) => {
  const repo = fs.mkdtempSync(path.join(os.tmpdir(), 'rulecad-dd-cli-'));
  const copies = path.join(repo, '.copies');
  t.after(() => {
    // (the links to this checkout's node_modules taken off first, so nothing is removed through them)
    unlink(path.join(repo, 'node_modules'));
    for (const p of fs.readdirSync(path.join(repo, 'packages'))) {
      const own = path.join(repo, 'packages', p, 'node_modules');
      if (fs.existsSync(own)) unlink(own);
    }
    spawnSync(process.execPath, [path.join(repo, 'scripts/dimension-diff.mjs'), '--clean'], {
      env: { ...process.env, DIMENSION_DIFF_TMP: copies },
    });
    fs.rmSync(repo, { recursive: true, force: true });
  });
  copyKit(repo);
  addBroken(repo);
  git(repo, 'init', '-q');
  const first = commit(repo, 'the kit and the template');
  // the printer's measured M3 pilot drawn 0.3 mm larger: the box's pilots grow
  const x1c = path.join(repo, 'packages/rules/x1c.json');
  const was = fs.readFileSync(x1c, 'utf8');
  const now = was.replace(/("pilot_m3": \{\s*"value": )2\.9,/, '$13.2,');
  assert.notEqual(now, was, 'the pilot rule is where the test expects it');
  fs.writeFileSync(x1c, now);
  const second = commit(repo, 'a larger pilot');

  const diff = (args, env = {}) => {
    const r = spawnSync(process.execPath, [path.join(repo, 'scripts/dimension-diff.mjs'), ...args], {
      cwd: repo,
      encoding: 'utf8',
      env: { ...process.env, DIMENSION_DIFF_TMP: copies, DIMENSION_DIFF_SAME_DEPS: '', ...env },
    });
    return { status: r.status, out: r.stdout, err: r.stderr };
  };
  const only = ['--only', 'template/home/b', '--jobs', '1'];

  const text = diff([first, second, ...only]);
  assert.equal(text.status, 0, text.out + text.err);
  assert.match(text.out, new RegExp(`^${BOX}  v\\.fixings drew: `, 'm'), 'the box is a row');
  assert.match(text.out, new RegExp(`^${BOX}  part body volume \\(mm³\\): `, 'm'));
  assert.match(
    text.out,
    new RegExp(`^${BROKEN}  not compared: its build fails the same way at both commits: .*broken on purpose`, 'm'),
  );
  assert.match(
    text.out,
    /^1 of 2 objects compared, \w+ to \w+: 0 made from the same files at both, 0 built again alike, 1 differ, 1 not/m,
    'the counts add up to every object',
  );

  const failing = diff([first, second, ...only, '--fail']);
  assert.equal(failing.status, 1, '--fail: something differs');

  const md = diff([first, second, ...only, '--md']);
  assert.equal(md.status, 0);
  const lines = md.out.split('\n');
  assert.equal(lines[0], `Dimension diff, ${first} to ${second}: 1 of 2 objects compared.`);
  assert.ok(lines.includes('| Object | What | From | To |'), md.out);
  assert.ok(
    lines.some((l) => l.startsWith(`| ${BOX} | part body volume (mm³) |`)),
    md.out,
  );
  assert.ok(lines.includes('Not compared (1): the table says nothing of these.'), md.out);

  const json = JSON.parse(diff([first, second, ...only, '--json']).out);
  assert.equal(json.unchanged + json.same + json.differ + json.notMeasured.length, json.total);
  assert.match(json.notMeasured[0].why, /^its build fails the same way at both commits: .*broken on purpose/);
  assert.equal(json.dependencies, null, 'the same lock at both: nothing said');

  const unknown = diff(['0123456789abcdef0123456789abcdef01234567', second]);
  assert.equal(unknown.status, 0);
  assert.equal(
    unknown.out.trim(),
    'No commit 0123456789abcdef0123456789abcdef01234567 to compare with: nothing to diff.',
  );

  // a lock that differs: told not to install the earlier one, the summary says both used this checkout's
  fs.appendFileSync(path.join(repo, 'package-lock.json'), '\n');
  const third = commit(repo, 'the lock changed');
  fs.rmSync(path.join(repo, '.cache'), { recursive: true, force: true });
  const locked = diff([first, third, ...only, '--md'], { DIMENSION_DIFF_SAME_DEPS: '1' });
  assert.equal(locked.status, 0, locked.out + locked.err);
  assert.match(
    locked.out,
    new RegExp(
      `^Dependencies: package-lock\\.json differs between the commits, but ${first} was built with this checkout's, not its own \\(DIMENSION_DIFF_SAME_DEPS=1`,
      'm',
    ),
  );
  assert.match(locked.out, /a change in a dependency does not show in this table\.$/m);

  assert.ok(fs.readdirSync(copies).length > 0, 'the copies were made in the folder named');
  const cleaned = diff(['--clean']);
  assert.equal(cleaned.status, 0);
  assert.match(cleaned.out, /^Removed \d+ kept copies from /);
  assert.deepEqual(fs.readdirSync(copies), []);
});

test('--help prints the usage, and a command line it does not know is refused by name, before anything is done', (t) => {
  // A copy a day past its use: a run's first act is to remove it, so it is still there when the run did nothing
  const copies = fs.mkdtempSync(path.join(os.tmpdir(), 'rulecad-dd-help-'));
  t.after(() => fs.rmSync(copies, { recursive: true, force: true }));
  const old = path.join(copies, '0123456789abcdef');
  const marker = path.join(old, '.complete');
  const ask = (...args) => {
    fs.mkdirSync(old, { recursive: true });
    fs.writeFileSync(marker, '');
    fs.utimesSync(marker, new Date(0), new Date(0));
    const r = spawnSync(process.execPath, [path.join(ROOT, 'scripts/dimension-diff.mjs'), ...args], {
      encoding: 'utf8',
      env: { ...process.env, DIMENSION_DIFF_TMP: copies },
      timeout: 60_000,
      killSignal: 'SIGKILL',
    });
    assert.ok(fs.existsSync(marker), `${args.join(' ')}: nothing was removed`);
    return r;
  };
  for (const help of ['--help', '-h']) {
    const r = ask(help);
    assert.equal(r.status, 0, r.stderr);
    assert.match(r.stdout, /^node scripts\/dimension-diff\.mjs \[from\] \[to\]/);
    for (const option of ['--md', '--json', '--only', '--skip', '--jobs', '--out', '--status', '--fail', '--clean'])
      assert.match(r.stdout, new RegExp(`^ +${option} `, 'm'), `${help} tells of ${option}`);
    assert.doesNotMatch(r.stdout + r.stderr, /objects compared/, 'nothing was compared');
  }
  for (const [args, said] of [
    [['--olny', 'home/box'], /does not know "--olny"/],
    [['--job', '1'], /does not know "--job"/],
    [['HEAD', '.', '--fial'], /does not know "--fial"/],
    [['--only=home/box'], /does not know "--only=home\/box"/],
    [['--clean', '--olny'], /does not know "--olny"/],
    [['--jobs'], /--jobs needs a value after it/],
    [['--only', '--md'], /--only needs a value after it/],
    [['--jobs', 'two'], /--jobs is how many builds at once.*"two"/],
    [['HEAD~1', 'HEAD', 'home/box'], /compares two commits.*"home\/box"/],
  ]) {
    const r = ask(...args);
    assert.equal(r.status, 3, `${args.join(' ')}: ${r.stdout}${r.stderr}`);
    assert.match(r.stderr, said);
    assert.match(r.stderr, /^node scripts\/dimension-diff\.mjs \[from\] \[to\]/m, 'and the usage follows');
    assert.equal(r.stdout, '');
  }
});
