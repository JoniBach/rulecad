// Nothing is left out of a release with only a warning (#653): a version whose own publish run never ran is published
// by a later run when its package's files are unchanged since, or turns the publish run red; and a change note is read
// whatever the case of its .md, while any other file in a changes folder stops the release.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { outputs, plan, planAt, settingCommit } from '../scripts/publish-plan.mjs';
import { release } from '../scripts/release.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const pkg = (dir, version, dependencies = {}) => ({ dir, name: `@rulecad/${dir}`, version, dependencies });
const nothingOnNpm = { onNpm: () => false, exists: () => true, latest: () => null };

test('a version set by an earlier commit goes out from a later one when its files are unchanged since', () => {
  const packages = [pkg('gears', '0.3.5'), pkg('cad', '0.8.0', { '@rulecad/gears': '^0.3.5' })];
  const before = new Map([
    ['@rulecad/gears', '0.3.5'],
    ['@rulecad/cad', '0.8.0'],
  ]);
  const r = plan(packages, nothingOnNpm, { before, unchanged: () => true });
  assert.deepEqual(
    r.publish.map((p) => p.name),
    ['@rulecad/gears', '@rulecad/cad'],
  );
  assert.deepEqual(
    r.caughtUp.map((p) => p.name),
    ['@rulecad/gears', '@rulecad/cad'],
  );
  assert.deepEqual(r.earlier, []);
});

test('a version set by an earlier commit whose files have changed since is left out, and the run is red', () => {
  const packages = [pkg('gears', '0.3.5'), pkg('cad', '0.8.0', { '@rulecad/gears': '^0.3.5' }), pkg('fit', '0.4.2')];
  const before = new Map([
    ['@rulecad/gears', '0.3.5'],
    ['@rulecad/cad', '0.8.0'],
    ['@rulecad/fit', '0.4.1'],
  ]);
  const r = plan(packages, nothingOnNpm, { before, unchanged: (p) => p.dir !== 'gears' });
  assert.deepEqual(
    r.earlier.map((p) => p.name),
    ['@rulecad/gears'],
  );
  assert.deepEqual(
    r.held.map((p) => p.name),
    ['@rulecad/cad'],
    'cad needs the gears version that is not going out',
  );
  assert.deepEqual(
    r.publish.map((p) => p.name),
    ['@rulecad/fit'],
  );
  // with nothing else due, the publish job still runs, to fail the run with the note
  const only = plan([pkg('gears', '0.3.5')], nothingOnNpm, { before, unchanged: () => false });
  assert.equal(outputs(only).due, 'true');
  assert.equal(outputs(only).versions, '');
  // the plan cannot tell without the check: left out, so the run is red
  assert.deepEqual(
    plan([pkg('gears', '0.3.5')], nothingOnNpm, { before }).earlier.map((p) => p.name),
    ['@rulecad/gears'],
  );
});

test('the publish job fails when a version is left out, after publishing the rest', () => {
  const src = fs.readFileSync(path.join(ROOT, 'scripts/publish.mjs'), 'utf8');
  assert.match(src, /if \(earlier\.length\)[\s\S]{0,400}process\.exitCode = 1/);
  const planSrc = fs.readFileSync(path.join(ROOT, 'scripts/publish-plan.mjs'), 'utf8');
  assert.match(planSrc, /earlierNote = [\s\S]{0,40}::error::/, 'said as an error, not a warning');
});

/** A repository with packages gears and fit, as a publish run checks it out. */
function repo() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'nothing-left-out-'));
  const git = (...a) =>
    execFileSync('git', a, { cwd: dir, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
  const write = (file, text) => {
    fs.mkdirSync(path.dirname(path.join(dir, file)), { recursive: true });
    fs.writeFileSync(path.join(dir, file), text);
  };
  const version = (d, v) =>
    write(`packages/${d}/package.json`, JSON.stringify({ name: `@rulecad/${d}`, version: v }, null, 2));
  git('init', '-q', '-b', 'main');
  git('config', 'user.email', 'test@example.com');
  git('config', 'user.name', 'test');
  version('gears', '0.3.4');
  write('packages/gears/core.mjs', 'export const a = 1;\n');
  version('fit', '0.4.1');
  write('packages/fit/core.mjs', 'export const b = 1;\n');
  git('add', '.');
  git('commit', '-q', '-m', 'before');
  version('gears', '0.3.5');
  git('commit', '-q', '-am', 'Release: @rulecad/gears 0.3.5');
  return { dir, git, write, release: git('rev-parse', 'HEAD') };
}
const onlyOld = { onNpm: (n, v) => v === '0.3.4' || v === '0.4.1', exists: () => true, latest: () => null };

test("a commit after the release that left gears alone publishes the release's gears version", () => {
  const { dir, git, write, release: setBy } = repo();
  try {
    write('packages/fit/core.mjs', 'export const b = 2;\n');
    git('commit', '-q', '-am', 'a fix to fit');
    assert.equal(settingCommit({ dir: 'gears', version: '0.3.5' }, dir), setBy);
    const r = planAt(dir, onlyOld);
    assert.deepEqual(
      r.publish.map((p) => `${p.name}@${p.version}`),
      ['@rulecad/gears@0.3.5'],
    );
    assert.deepEqual(r.earlier, []);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("a commit after the release that changed gears leaves the release's version out, and says so as an error", () => {
  const { dir, git, write } = repo();
  try {
    write('packages/gears/core.mjs', 'export const a = 2;\n');
    git('commit', '-q', '-am', 'a fix to gears');
    const r = planAt(dir, onlyOld);
    assert.deepEqual(r.publish, []);
    assert.deepEqual(
      r.earlier.map((p) => p.name),
      ['@rulecad/gears'],
    );
    assert.equal(outputs(r).due, 'true', 'the publish job runs, and fails');
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('the commit that set a version is found past later edits of package.json, and a release merged as a merge commit', () => {
  const { dir, git, write, release: setBy } = repo();
  try {
    // a later commit edits gears' package.json but keeps its version: the release commit still set it
    const json = JSON.parse(fs.readFileSync(path.join(dir, 'packages/gears/package.json'), 'utf8'));
    write('packages/gears/package.json', JSON.stringify({ ...json, description: 'gears' }, null, 2));
    git('commit', '-q', '-am', 'describe gears');
    assert.equal(settingCommit({ dir: 'gears', version: '0.3.5' }, dir), setBy);
    assert.equal(settingCommit({ dir: 'gears', version: '0.3.6' }, dir), null, 'not the version checked out');
    // a release merged as a merge commit: that merge, on main's line, set the version
    git('checkout', '-q', '-b', 'release');
    write('packages/fit/package.json', JSON.stringify({ name: '@rulecad/fit', version: '0.4.2' }, null, 2));
    git('commit', '-q', '-am', 'Release: @rulecad/fit 0.4.2');
    git('checkout', '-q', 'main');
    git('merge', '-q', '--no-ff', '-m', 'Merge the release', 'release');
    const merge = git('rev-parse', 'HEAD');
    write('packages/gears/core.mjs', 'export const a = 3;\n');
    git('commit', '-q', '-am', 'a fix to gears');
    assert.equal(settingCommit({ dir: 'fit', version: '0.4.2' }, dir), merge);
    const r = planAt(dir, onlyOld);
    assert.deepEqual(
      r.publish.map((p) => `${p.name}@${p.version}`),
      ['@rulecad/fit@0.4.2'],
    );
    assert.deepEqual(
      r.earlier.map((p) => p.name),
      ['@rulecad/gears'],
    );
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('in a checkout without the history, the commit that set a version is not guessed: the version is left out', () => {
  const { dir, git, write } = repo();
  const shallow = fs.mkdtempSync(path.join(os.tmpdir(), 'nothing-left-out-shallow-'));
  try {
    write('packages/fit/core.mjs', 'export const b = 2;\n');
    git('commit', '-q', '-am', 'a fix to fit');
    // the fix and the release commit, but not the commit before the release
    execFileSync('git', ['clone', '-q', '--depth', '2', `file://${dir}`, shallow], { stdio: 'ignore' });
    assert.equal(settingCommit({ dir: 'gears', version: '0.3.5' }, shallow), null);
    assert.deepEqual(
      planAt(shallow, onlyOld).earlier.map((p) => p.name),
      ['@rulecad/gears'],
    );
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
    fs.rmSync(shallow, { recursive: true, force: true });
  }
});

/** A repository for release.mjs, with one package and the given files in its changes folder. */
function notes(files) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'nothing-left-out-notes-'));
  fs.mkdirSync(path.join(dir, 'packages/gears/changes'), { recursive: true });
  fs.writeFileSync(
    path.join(dir, 'packages/gears/package.json'),
    JSON.stringify({ name: '@rulecad/gears', version: '0.3.4' }, null, 2),
  );
  fs.writeFileSync(path.join(dir, 'packages/gears/changes/README.md'), 'Change notes for this package.\n');
  for (const [f, text] of Object.entries(files)) fs.writeFileSync(path.join(dir, 'packages/gears/changes', f), text);
  return dir;
}
const NOTE =
  '---\ntitle: gear pairs at the centre given\nbump: patch\n---\n### Fixed\n\n- Judged at the centre given.\n';

test('a change note named X.MD is released', () => {
  const dir = notes({ 'centre.MD': NOTE });
  try {
    const r = release(dir);
    assert.deepEqual(
      r.released.map((x) => `${x.name} ${x.to}`),
      ['@rulecad/gears 0.3.5'],
    );
    assert.deepEqual(r.released[0].notes, [path.join('packages', 'gears', 'changes', 'centre.MD')]);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('a file in a changes folder that is neither a note nor its README stops the release', () => {
  for (const name of ['centre.markdown', 'centre.md.txt', 'centre']) {
    const dir = notes({ [name]: NOTE, 'other.md': NOTE });
    try {
      assert.throws(
        () => release(dir),
        (e) => e.message.includes(`packages/gears/changes/${name}`) && /nothing was changed/.test(e.message),
        name,
      );
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  }
  // hidden files (.DS_Store and the like) are not notes and are left alone
  const dir = notes({ '.DS_Store': 'x', 'other.md': NOTE });
  try {
    assert.equal(release(dir).released.length, 1);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
