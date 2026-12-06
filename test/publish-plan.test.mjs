// The release plan: what goes out, in what order, and when a release must stop before publishing anything
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { compareVersions, outputs, plan, planAt } from '../scripts/publish-plan.mjs';

const pkg = (dir, version, dependencies = {}) => ({
  dir,
  name: dir === 'create-rulecad' ? dir : `@rulecad/${dir}`,
  version,
  dependencies,
});
// As on 2026-10-27: cad 0.6.0 needed fea and topopt (new to npm) and new versions of rules, shapes and variables
const release = [
  pkg('cad', '0.6.0', {
    '@rulecad/fea': '^0.1.0',
    '@rulecad/topopt': '^0.1.0',
    '@rulecad/rules': '^0.3.0',
    '@rulecad/shapes': '^0.3.0',
    '@rulecad/variables': '^0.2.0',
  }),
  pkg('create-rulecad', '0.3.5'),
  pkg('fea', '0.1.0'),
  pkg('fit', '0.2.1'),
  pkg('rules', '0.3.0'),
  pkg('shapes', '0.3.0', { '@rulecad/variables': '^0.2.0' }),
  pkg('topopt', '0.1.0', { '@rulecad/fea': '^0.1.0' }),
  pkg('variables', '0.2.0'),
];
const npm = {
  onNpm: (name) => name === '@rulecad/fit',
  exists: (name) => !['@rulecad/fea', '@rulecad/topopt'].includes(name),
  latest: () => null,
};
// none of these versions was set before the commit tested
const fresh = { before: new Map() };

test('packages go out after the ones they depend on, and those already on npm are left alone', () => {
  const order = plan(release, { ...npm, exists: () => true }, fresh).publish.map((p) => p.dir);
  assert.ok(!order.includes('fit'));
  for (const [before, after] of [
    ['fea', 'topopt'],
    ['topopt', 'cad'],
    ['variables', 'shapes'],
    ['shapes', 'cad'],
    ['rules', 'cad'],
  ]) {
    assert.ok(order.indexOf(before) < order.indexOf(after), `${before} before ${after}: ${order.join(', ')}`);
  }
});

test('packages new to npm are found before anything is published', () => {
  assert.deepEqual(
    plan(release, npm, fresh).new.map((p) => p.name),
    ['@rulecad/fea', '@rulecad/topopt'],
  );
  assert.deepEqual(plan(release, { ...npm, exists: () => true }, fresh).new, []);
});

test('a dependency loop is reported, not followed forever', () => {
  assert.throws(
    () =>
      plan(
        [pkg('a', '1.0.0', { '@rulecad/b': '1' }), pkg('b', '1.0.0', { '@rulecad/a': '1' })],
        {
          onNpm: () => false,
          exists: () => true,
          latest: () => null,
        },
        fresh,
      ),
    /loop/,
  );
});

test('a package new to npm holds back only itself and what depends on it: the rest go out', () => {
  const r = plan(release, npm, fresh);
  assert.deepEqual(
    r.new.map((p) => p.dir),
    ['fea', 'topopt'],
  );
  assert.deepEqual(
    r.held.map((p) => p.dir),
    ['cad'],
    'cad needs topopt and fea',
  );
  assert.deepEqual(
    r.publish.map((p) => p.dir).sort(),
    ['create-rulecad', 'rules', 'shapes', 'variables'],
    'everything that needs nothing new',
  );
});

// 2026-11-29: release #574 (64f33f6) set thirteen versions; #573 (f735d68) merged while its tests ran. The release's
// publish run saw main had moved on and stood down; f735d68's run then published its own files, #573 and all, as the
// release. A publish run now publishes the commit its tests passed on, and a version only from the commit that set it.
const NOW = { '@rulecad/gears': '0.3.5', '@rulecad/cad': '0.8.0', '@rulecad/fit': '0.4.1' };
const BEFORE = { '@rulecad/gears': '0.3.4', '@rulecad/cad': '0.7.97', '@rulecad/fit': '0.4.1' };
const shipped = [pkg('fit', '0.4.1'), pkg('gears', '0.3.5'), pkg('cad', '0.8.0', { '@rulecad/gears': '^0.3.5' })];
/** npm with the versions before the release on it, and what has been published since. */
const registryWith = (on = {}) => ({
  onNpm: (name, version) => version === BEFORE[name] || on[name] === version,
  exists: () => true,
  latest: (name) => on[name] || BEFORE[name],
});

test('the run for a release commit publishes what that commit set, whatever has merged since', () => {
  const r = plan(shipped, registryWith(), { before: new Map(Object.entries(BEFORE)) });
  assert.deepEqual(
    r.publish.map((p) => `${p.name}@${p.version}`),
    ['@rulecad/gears@0.3.5', '@rulecad/cad@0.8.0'],
  );
  assert.deepEqual(r.earlier, []);
});

test('the run for a commit merged after the release publishes none of the versions the release set', () => {
  // f735d68: the same versions as its parent, the release, which were not on npm yet when its run came
  const r = plan(shipped, registryWith(), { before: new Map(Object.entries(NOW)) });
  assert.deepEqual(r.publish, [], 'nothing of the release goes out from a later commit');
  assert.deepEqual(
    r.earlier.map((p) => p.name),
    ['@rulecad/gears', '@rulecad/cad'],
  );
  // its files can't be told unchanged here (no check given): left out, and the publish job runs to fail the run (#653)
  assert.equal(outputs(r).due, 'true', 'so the publish job runs, to say so and fail');
  assert.equal(outputs(r).versions, '', 'and publishes none of them');
});

test("an older commit's run never publishes a version below the one npm gives as latest", () => {
  // the release's run came late, after a newer release had gone out
  const r = plan(shipped, registryWith({ '@rulecad/gears': '0.3.6' }), { before: new Map(Object.entries(BEFORE)) });
  assert.deepEqual(
    r.behind.map((p) => p.name),
    ['@rulecad/gears'],
  );
  assert.deepEqual(
    r.held.map((p) => p.name),
    ['@rulecad/cad'],
    'cad 0.8.0 needs gears 0.3.5, which is not going out',
  );
  assert.deepEqual(r.publish, []);
});

test('the plan needs the versions at the commit before the one tested', () => {
  assert.throws(() => plan(shipped, registryWith()), /before/);
});

test('versions compare as numbers, a pre-release before its release', () => {
  assert.ok(compareVersions('0.3.10', '0.3.9') > 0);
  assert.ok(compareVersions('1.0.0-beta.1', '1.0.0') < 0);
  assert.equal(compareVersions('0.8.0', '0.8.0'), 0);
  assert.ok(compareVersions('0.7.97', '0.8.0') < 0);
});

// The same in a real repository: the release commit, then a fix merged after it. Each commit is checked out as its
// publish run checks it out, and the plan read from it as the workflow reads it (versions at the commit and its parent).
test('a publish run for the release commit publishes its files even when main has moved on', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'publish-plan-'));
  const git = (...a) =>
    execFileSync('git', a, { cwd: dir, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
  const write = (file, text) => {
    fs.mkdirSync(path.dirname(path.join(dir, file)), { recursive: true });
    fs.writeFileSync(path.join(dir, file), text);
  };
  const gears = (version, judged) => {
    write('packages/gears/package.json', JSON.stringify({ name: '@rulecad/gears', version }, null, 2));
    write('packages/gears/core.mjs', `export const judged = '${judged}';\n`);
  };
  try {
    git('init', '-q', '-b', 'main');
    git('config', 'user.email', 'test@example.com');
    git('config', 'user.name', 'test');
    gears('0.3.4', 'at the nominal centre');
    git('add', '.');
    git('commit', '-q', '-m', 'before');
    gears('0.3.5', 'at the nominal centre');
    git('commit', '-q', '-am', 'Release: @rulecad/gears 0.3.5');
    const releaseCommit = git('rev-parse', 'HEAD');
    write('packages/gears/core.mjs', "export const judged = 'at the centre given';\n");
    git('commit', '-q', '-am', 'gear pairs are judged at the centre distance given');
    const before = registryWith();

    // main has moved on; the release commit's run checks out the release commit
    git('checkout', '-q', releaseCommit);
    const atRelease = planAt(dir, before);
    assert.deepEqual(
      atRelease.publish.map((p) => `${p.name}@${p.version}`),
      ['@rulecad/gears@0.3.5'],
    );
    assert.match(
      fs.readFileSync(path.join(dir, 'packages/gears/core.mjs'), 'utf8'),
      /nominal centre/,
      "what goes out is the release's files",
    );

    // the fix's own run publishes nothing of the release
    git('checkout', '-q', 'main');
    const atFix = planAt(dir, before);
    assert.deepEqual(atFix.publish, []);
    assert.deepEqual(
      atFix.earlier.map((p) => p.name),
      ['@rulecad/gears'],
    );
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
