// scripts/publish.mjs run the way .github/workflows/publish.yml runs it: as a script, by its own entry point, for both
// ways in (the publish job, here with --dry-run, and the releases job, --releases-only). Release 10's releases job
// stopped at once with "Cannot access 'took' before initialization" (publish run 50513262689): the script's top-level
// call ran before a const further down the file was set, and the tests of #813 called releases() by import, after the
// whole module had loaded, so they never saw it. Here npm and GitHub are stand-in scripts on PATH, in a repository of
// its own, so nothing is published and no release is made.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const SCRIPT = fileURLToPath(new URL('../scripts/publish.mjs', import.meta.url));

// npm view <name>@<version> version: listed, a second later, when it is in FAKE_NPM_HAS (so the step measures a wait);
// npm view <name> name / dist-tags.latest: the package is there, at 0.3.4; npm publish: noted in FAKE_CALLS, only as a
// dry run. Anything else fails.
const NPM = `#!/bin/sh
if [ "$1" = publish ]; then
  echo "npm $*" >> "$FAKE_CALLS"
  case " $* " in *" --dry-run "*) exit 0 ;; esac
  echo "fake npm: a dry run only" >&2; exit 2
fi
[ "$1" = view ] || { echo "fake npm: only view and publish" >&2; exit 2; }
case "$3" in
  name) echo "$2" ;;
  dist-tags.latest) echo 0.3.4 ;;
  version)
    for v in $FAKE_NPM_HAS; do [ "$v" = "$2" ] && { sleep 1.2; echo "\${2##*@}"; exit 0; }; done
    exit 1 ;;
  *) exit 2 ;;
esac
`;
// gh release view: no release yet; gh release create: noted in FAKE_CALLS. Anything else fails.
const GH = `#!/bin/sh
[ "$1" = release ] || { echo "fake gh: only release" >&2; exit 2; }
case "$2" in
  view) exit 1 ;;
  create) echo "gh $*" >> "$FAKE_CALLS"; exit 0 ;;
esac
exit 2
`;

/** A repository with one package released at 0.3.5 (its parent had 0.3.4), and npm and gh stood in for. */
function workspace() {
  const top = fs.mkdtempSync(path.join(os.tmpdir(), 'publish-entry-')),
    dir = path.join(top, 'repo'),
    bin = path.join(top, 'bin'),
    calls = path.join(top, 'calls');
  const git = (...a) =>
    execFileSync('git', a, { cwd: dir, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
  const write = (file, text) => {
    fs.mkdirSync(path.dirname(path.join(dir, file)), { recursive: true });
    fs.writeFileSync(path.join(dir, file), text);
  };
  fs.mkdirSync(bin);
  fs.writeFileSync(path.join(bin, 'npm'), NPM, { mode: 0o755 });
  fs.writeFileSync(path.join(bin, 'gh'), GH, { mode: 0o755 });
  fs.writeFileSync(calls, '');
  const PATH = `${bin}${path.delimiter}${process.env.PATH}`;
  // The stand-ins must be what the script finds: one that could not be run (a temporary folder that runs nothing)
  // would leave the real npm and gh next on PATH
  for (const cmd of ['npm', 'gh']) {
    const r = spawnSync(cmd, ['which'], { env: { PATH }, encoding: 'utf8' });
    if (!new RegExp(`^fake ${cmd}:`).test(r.stderr || '')) {
      fs.rmSync(top, { recursive: true, force: true });
      throw new Error(`the stand-in ${cmd} in ${bin} is not the one found on PATH: nothing is run`);
    }
  }
  fs.mkdirSync(dir);
  git('init', '-q', '-b', 'main');
  git('config', 'user.email', 'test@example.com');
  git('config', 'user.name', 'test');
  // the declarations step, stood in for: the real one runs the type checker over every package
  write('scripts/types.mjs', "console.log('declarations (stand-in)');\n");
  const gears = (version) =>
    write('packages/gears/package.json', JSON.stringify({ name: '@rulecad/gears', version }, null, 2));
  gears('0.3.4');
  write('packages/gears/core.mjs', 'export const teeth = 12;\n');
  git('add', '.');
  git('commit', '-q', '-m', 'before');
  git('tag', '@rulecad/gears@0.3.4');
  gears('0.3.5');
  git('commit', '-q', '-am', 'Release: @rulecad/gears 0.3.5');
  const sha = git('rev-parse', 'HEAD');
  /** The script started as the workflow starts it, with only the environment given (no GITHUB_ACTIONS, no token). */
  const run = (args, env = {}) => {
    const r = spawnSync(process.execPath, [SCRIPT, ...args], {
      cwd: dir,
      encoding: 'utf8',
      env: { PATH, FAKE_CALLS: calls, ...env },
      timeout: 5 * 60_000,
      killSignal: 'SIGKILL',
    });
    return { code: r.status, out: `${r.stdout}${r.stderr}` };
  };
  return {
    sha,
    run,
    calls: () => fs.readFileSync(calls, 'utf8'),
    done: () => fs.rmSync(top, { recursive: true, force: true }),
  };
}

test('the releases job, started as the workflow starts it, waits for npm and makes the release', (t) => {
  if (process.platform === 'win32')
    return t.skip('npm and gh are stood in for by shell scripts: run on Linux and macOS');
  const w = workspace();
  try {
    const r = w.run(['--releases-only'], {
      RELEASE_SHA: w.sha,
      RELEASES: '@rulecad/gears@0.3.5',
      FAKE_NPM_HAS: '@rulecad/gears@0.3.5',
    });
    assert.doesNotMatch(r.out, /before initialization/);
    assert.equal(r.code, 0, r.out);
    assert.match(r.out, /@rulecad\/gears@0\.3\.5 is on npm, listed after \d+ s/, 'it measured the wait and said so');
    assert.match(r.out, /made 1 release/);
    const made = w.calls();
    assert.match(made, new RegExp(`^gh release create @rulecad/gears@0\\.3\\.5 --target ${w.sha} `, 'm'));
    assert.match(made, /changes since @rulecad\/gears@0\.3\.4/);
  } finally {
    w.done();
  }
});

test('the publish job, started as the workflow starts it, goes through to the end (as a dry run)', (t) => {
  if (process.platform === 'win32')
    return t.skip('npm and gh are stood in for by shell scripts: run on Linux and macOS');
  const w = workspace();
  try {
    const r = w.run(['--dry-run']);
    assert.doesNotMatch(r.out, /before initialization/);
    assert.equal(r.code, 0, r.out);
    assert.match(r.out, /declarations \(stand-in\)/);
    assert.match(r.out, /\+ @rulecad\/gears@0\.3\.5 \(dry run\)/);
    assert.match(r.out, /published 1/);
    assert.equal(
      w.calls().trim(),
      'npm publish --workspace packages/gears --access public --dry-run',
      'npm was asked for a dry run and nothing else',
    );
  } finally {
    w.done();
  }
});
