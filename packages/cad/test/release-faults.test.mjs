// cad's tests of releases that go wrong: a workspace in a folder below its git repository's root, a commit that a
// hook refuses, a workspace with no repository or no name to commit under, and a project released then changed with
// cad set. Each starts as versions.test.mjs's release test does. The shared helpers are in ./helpers.mjs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { workspace, cadIn } from './helpers.mjs';

// A git repository at `root`, with a name and address to commit under, and the workspace's generated folders ignored
function repo(root) {
  const git = (...a) => execFileSync('git', a, { cwd: root, encoding: 'utf8', stdio: 'pipe' });
  git('init', '-q', '-b', 'main');
  git('config', 'user.email', 'test@example.com');
  git('config', 'user.name', 'Test');
  git('config', 'commit.gpgsign', 'false');
  git('config', 'tag.gpgsign', 'false');
  fs.writeFileSync(
    path.join(root, '.gitignore'),
    'node_modules\n.cache\nexports\n.preview\n.versions\n.trusted.json\n',
  );
  return git;
}

// A pre-commit hook that refuses every commit (on or off), through core.hooksPath so the test needn't write in .git
function refusingHook(root, git) {
  const dir = path.join(root, '.test-hooks');
  fs.mkdirSync(dir, { recursive: true });
  const hook = path.join(dir, 'pre-commit');
  fs.writeFileSync(hook, '#!/bin/sh\necho "the test hook refuses this commit" >&2\nexit 1\n');
  fs.chmodSync(hook, 0o755);
  return {
    on: () => git('config', 'core.hooksPath', dir),
    off: () => git('config', '--unset', 'core.hooksPath'),
  };
}

const read = (ws, f) => (fs.existsSync(path.join(ws, f)) ? fs.readFileSync(path.join(ws, f), 'utf8') : null);
const wider = (ws, cad) => {
  const w = JSON.parse(read(ws, 'projects/home/objects/tray.json')).variables.width,
    to = Math.min(w.tweak?.max ?? w.value + 5, w.value + 5);
  cad('set', 'home/tray', `width=${to}`);
};

test('releases in a workspace below its git root: status, history, diff and an earlier export work after a release, and shared code is still seen', () => {
  const { ws: root, done } = workspace();
  try {
    const git = repo(root);
    // The workspace is designs/, inside the repository (as examples/bench is in the kit's own)
    const ws = path.join(root, 'designs');
    fs.mkdirSync(ws);
    fs.writeFileSync(path.join(ws, 'cad.config.json'), '{}\n');
    const cad = cadIn(ws, { env: { CAD_TRUSTED: path.join(root, '.trusted.json') } });
    cad('new', 'home/tray');
    git('add', '-A');
    git('commit', '-q', '-m', 'A tray');
    assert.match(cad('release', 'home/tray', '-m', 'First tray'), /tagged home\/tray@0\.1\.0/);
    assert.match(cad('status'), /tray +0\.1\.0 +up to date/);
    assert.match(cad('history', 'home/tray'), /0\.1\.0 .*First tray/);
    wider(ws, cad);
    assert.match(cad('status'), /tray +0\.1\.0 +changed since: needs a patch release/);
    assert.match(cad('release', 'home/tray', '-m', 'Wider'), /tagged home\/tray@0\.1\.1/);
    assert.match(cad('diff', 'home/tray', '0.1.0', '0.1.1'), /width/);
    cad('export', 'home/tray@0.1.0');
    assert.ok(fs.existsSync(path.join(ws, 'exports', 'home', 'tray@0.1.0.3mf')), 'the earlier release, rebuilt');
    // Uncommitted shared code in the workspace (its lib/) still stops a release, though git names it from the root
    wider(ws, cad);
    fs.mkdirSync(path.join(ws, 'lib'));
    fs.writeFileSync(path.join(ws, 'lib', 'helper.mjs'), 'export const x = 1\n');
    cad.refused(/commit shared code first.*lib\/helper\.mjs/, 'release', 'home/tray', '-m', 'Wider again');
  } finally {
    done();
  }
});

test('a release whose commit a hook refuses leaves the files as they were, and the retry writes one changelog entry', () => {
  const { ws, cad, done } = workspace();
  try {
    const git = repo(ws),
      hook = refusingHook(ws, git);
    cad('new', 'home/tray');
    git('add', '-A');
    git('commit', '-q', '-m', 'A tray');
    assert.match(cad('release', 'home/tray', '-m', 'First tray'), /tagged home\/tray@0\.1\.0/);
    wider(ws, cad);
    const json = read(ws, 'projects/home/objects/tray.json'),
      log = read(ws, 'projects/home/CHANGELOG.md');
    hook.on();
    const out = cad.refused(/not released/, 'release', 'home/tray', '-m', 'Wider');
    assert.match(out, /the test hook refuses this commit/, "git's reason is passed on");
    assert.doesNotMatch(out, /Command failed/);
    assert.equal(read(ws, 'projects/home/objects/tray.json'), json, 'the version is as it was');
    assert.equal(read(ws, 'projects/home/CHANGELOG.md'), log, 'the changelog is as it was');
    assert.equal(git('diff', '--cached', '--name-only'), '', 'nothing is left staged');
    assert.doesNotMatch(git('tag', '-l'), /0\.1\.1/);
    hook.off();
    assert.match(cad('release', 'home/tray', '-m', 'Wider'), /tagged home\/tray@0\.1\.1/);
    assert.equal(read(ws, 'projects/home/CHANGELOG.md').match(/^## tray 0\.1\.1 /gm)?.length, 1);

    // The project release, the other place a release commits: refused, project.json and the changelog as they were
    const pj = read(ws, 'projects/home/project.json'),
      log2 = read(ws, 'projects/home/CHANGELOG.md');
    hook.on();
    cad.refused(/not released/, 'release', 'home', '-m', 'The set');
    assert.equal(read(ws, 'projects/home/project.json'), pj);
    assert.equal(read(ws, 'projects/home/CHANGELOG.md'), log2);
    assert.equal(git('diff', '--cached', '--name-only'), '');
    hook.off();
    assert.match(cad('release', 'home', '-m', 'The set'), /tagged home@0\.1\.0/);
    assert.equal(read(ws, 'projects/home/CHANGELOG.md').match(/^## home 0\.1\.0 /gm)?.length, 1);
  } finally {
    done();
  }
});

test('a changelog entry left by an earlier attempt is replaced, not repeated', () => {
  const { ws, cad, done } = workspace();
  try {
    const git = repo(ws);
    cad('new', 'home/tray');
    git('add', '-A');
    git('commit', '-q', '-m', 'A tray');
    // A changelog that already holds this release's entry (as a failed release of an earlier version of cad left it)
    fs.writeFileSync(
      path.join(ws, 'projects/home/CHANGELOG.md'),
      '# home changelog\n\n## tray 0.1.0 (first), 2026-01-01\n\nHalf done\n\n## older 0.1.0 (first), 2025-12-01\n\nKept\n',
    );
    assert.match(cad('release', 'home/tray', '-m', 'First tray'), /tagged home\/tray@0\.1\.0/);
    const log = read(ws, 'projects/home/CHANGELOG.md');
    assert.equal(log.match(/^## tray 0\.1\.0 /gm)?.length, 1);
    assert.match(log, /First tray/);
    assert.doesNotMatch(log, /Half done/);
    assert.match(log, /## older 0\.1\.0 \(first\), 2025-12-01\n\nKept/);
  } finally {
    done();
  }
});

test('cad set works on a project after cad release <project> --all, and the release keeps project.json as it was laid out', () => {
  const { ws, cad, done } = workspace();
  try {
    const git = repo(ws);
    cad('new', 'home/tray');
    // project.json laid out by hand: four spaces; the release adds its fields and changes nothing else
    const pj = path.join(ws, 'projects/home/project.json');
    fs.writeFileSync(pj, JSON.stringify(JSON.parse(fs.readFileSync(pj, 'utf8')), null, 4) + '\n');
    git('add', '-A');
    git('commit', '-q', '-m', 'A tray');
    assert.match(cad('release', 'home', '--all', '-m', 'Everything'), /tagged home@0\.1\.0/);
    const text = fs.readFileSync(pj, 'utf8'),
      p = JSON.parse(text);
    assert.equal(p.version, '0.1.0');
    assert.deepEqual(p.release, { tray: '0.1.0' });
    assert.match(text, /^ {4}"name"/m, 'its own layout kept');
    cad('set', 'home', 'material=PETG');
    assert.equal(JSON.parse(fs.readFileSync(pj, 'utf8')).material, 'PETG');
    // The release's own fields are left to cad release
    cad.refused(/a project's version is written by cad release home/, 'set', 'home', 'version=9.9.9');
    assert.match(cad('status'), /^home@0\.1\.0/m);
  } finally {
    done();
  }
});

test('a release is refused in plain words outside a git repository, or with no name to commit under', () => {
  const { ws, cad, done } = workspace();
  // git reads no settings but the repository's own: no name from the user's home or the system
  const bare = cad.with({
    env: {
      HOME: ws,
      XDG_CONFIG_HOME: ws,
      GIT_CONFIG_NOSYSTEM: '1',
      GIT_CONFIG_GLOBAL: path.join(ws, 'no-such-gitconfig'),
      GIT_CEILING_DIRECTORIES: path.dirname(ws),
      GIT_AUTHOR_NAME: undefined,
      GIT_AUTHOR_EMAIL: undefined,
      GIT_COMMITTER_NAME: undefined,
      GIT_COMMITTER_EMAIL: undefined,
      EMAIL: undefined,
    },
  });
  try {
    cad('new', 'home/tray');
    let out = bare.refused(/not a git repository yet.*git init/s, 'release', 'home/tray', '-m', 'First tray');
    assert.doesNotMatch(out, /Command failed|fatal:/);
    assert.doesNotMatch(read(ws, 'projects/home/objects/tray.json'), /"version": "0\.1\.0",\s*"version"/);
    out = bare.refused(/not a git repository yet/, 'release', 'home', '--all', '-m', 'Everything');
    assert.equal(read(ws, 'projects/home/CHANGELOG.md'), null, 'nothing written');
    // A repository, but no name and address to commit under (and git told not to make one up)
    const git = (...a) => execFileSync('git', a, { cwd: ws, encoding: 'utf8', stdio: 'pipe' });
    git('init', '-q', '-b', 'main');
    git('config', 'user.useConfigOnly', 'true');
    git('config', 'commit.gpgsign', 'false');
    out = bare.refused(/git config user\.name/, 'release', 'home/tray', '-m', 'First tray');
    assert.match(out, /git config user\.email/);
    assert.doesNotMatch(out, /Command failed|fatal:/);
    assert.equal(read(ws, 'projects/home/CHANGELOG.md'), null, 'nothing written');
    // The dry run still says what it would release, with no repository needed
    assert.match(bare('release', 'home/tray', '-m', 'First tray', '--dry-run'), /home\/tray@0\.1\.0 \(first\)/);
  } finally {
    done();
  }
});

test("an object named as its project keeps its changelog entry when the project's release of the same version follows", () => {
  const { ws, cad, done } = workspace();
  try {
    const git = repo(ws);
    cad('new', 'lamp/lamp');
    git('add', '-A');
    git('commit', '-q', '-m', 'A lamp');
    assert.match(cad('release', 'lamp', '--all', '-m', 'Everything'), /tagged lamp@0\.1\.0/);
    const log = read(ws, 'projects/lamp/CHANGELOG.md');
    // Both releases are lamp 0.1.0 (the object lamp/lamp@0.1.0 and the project lamp@0.1.0): neither replaces the other
    assert.equal(log.match(/^## lamp 0\.1\.0 /gm)?.length, 2, log);
  } finally {
    done();
  }
});

test('a release whose tag git refuses takes its commit back, and leaves the files and what was staged as they were', () => {
  const { ws, cad, done } = workspace();
  try {
    const git = repo(ws);
    cad('new', 'home/tray');
    git('add', '-A');
    git('commit', '-q', '-m', 'A tray');
    // A tag named home stands where the release's tag (home/tray@0.1.0) would go, so git refuses to make it
    git('tag', 'home');
    // Work in progress, staged, that the release must leave staged
    fs.writeFileSync(path.join(ws, 'notes.txt'), 'staged\n');
    git('add', 'notes.txt');
    const head = git('rev-parse', 'HEAD'),
      json = read(ws, 'projects/home/objects/tray.json'),
      log = read(ws, 'projects/home/CHANGELOG.md');
    const out = cad.refused(/not released: git refused the release's tag/, 'release', 'home/tray', '-m', 'First tray');
    assert.doesNotMatch(out, /Command failed/);
    assert.equal(git('rev-parse', 'HEAD'), head, 'the commit is taken back');
    assert.equal(read(ws, 'projects/home/objects/tray.json'), json);
    assert.equal(read(ws, 'projects/home/CHANGELOG.md'), log);
    assert.equal(git('diff', '--cached', '--name-only').trim(), 'notes.txt', 'only what was staged before');
  } finally {
    done();
  }
});

test('a design whose code has Windows line endings is up to date straight after its release', () => {
  const { ws, cad, done } = workspace();
  try {
    const git = repo(ws);
    git('config', 'core.autocrlf', 'true'); // (as git on Windows is set up: \r\n in the files, \n in the repository)
    cad('new', 'home/tray');
    const js = path.join(ws, 'projects/home/objects/tray.js');
    fs.writeFileSync(js, fs.readFileSync(js, 'utf8').replace(/\r?\n/g, '\r\n'));
    git('add', '-A');
    git('commit', '-q', '-m', 'A tray');
    assert.match(cad('release', 'home/tray', '-m', 'First tray'), /tagged home\/tray@0\.1\.0/);
    assert.match(cad('status'), /tray +0\.1\.0 +up to date/);
  } finally {
    done();
  }
});
