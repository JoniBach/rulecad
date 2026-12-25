// The release plan: what goes out, in what order, and when a release must stop before publishing anything
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';
import { compareVersions, firstPublishOrder, outputs, plan, planAt } from '../scripts/publish-plan.mjs';
import { releases } from '../scripts/publish.mjs';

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

test('a first publish takes new packages each after the new ones it needs, and refuses a missing dependency', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'first-order-'));
  try {
    for (const p of release) {
      fs.mkdirSync(path.join(dir, 'packages', p.dir), { recursive: true });
      fs.writeFileSync(path.join(dir, 'packages', p.dir, 'package.json'), JSON.stringify(p));
    }
    // fea and topopt are new to npm; topopt needs fea
    assert.deepEqual(firstPublishOrder([], dir, npm), {
      order: ['fea', 'topopt'],
      already: release.map((p) => p.name).filter((n) => !['@rulecad/fea', '@rulecad/topopt'].includes(n)),
    });
    assert.deepEqual(firstPublishOrder(['topopt', 'fea', 'fit'], dir, npm), {
      order: ['fea', 'topopt'],
      already: ['@rulecad/fit'],
    });
    assert.throws(
      () => firstPublishOrder(['topopt'], dir, npm),
      /@rulecad\/topopt depends on @rulecad\/fea, which is not on npm either: name fea as well/,
    );
    assert.throws(() => firstPublishOrder(['nothing'], dir, npm), /no package in packages\/nothing/);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

// scripts/first-publish.sh --dry-run in a repository of its own, with an origin, and npm stood in for by a script on
// PATH that knows only the names in FAKE_NPM_HAS: it refuses a dirty tree and a commit not on origin/main, and
// otherwise names the packages it would test and publish, in order, publishing nothing.
test('first-publish.sh refuses a dirty tree, a commit not on origin/main or failing or missing tests, and orders new packages', (t) => {
  if (process.platform === 'win32') return t.skip('a bash script: run on Linux and macOS');
  const top = fs.mkdtempSync(path.join(os.tmpdir(), 'first-publish-')),
    dir = path.join(top, 'repo'),
    bin = path.join(top, 'bin');
  const git = (...a) => execFileSync('git', a, { cwd: dir, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
  const write = (file, text) => {
    fs.mkdirSync(path.dirname(path.join(dir, file)), { recursive: true });
    fs.writeFileSync(path.join(dir, file), text);
  };
  const calls = path.join(top, 'npm-calls');
  // without NODE_TEST_CONTEXT, which would make the script's own node --test skip its files as nested in this test
  const { NODE_TEST_CONTEXT: _nested, ...env } = process.env;
  const run = (...args) => {
    const r = spawnSync('bash', ['scripts/first-publish.sh', ...args], {
      cwd: dir,
      encoding: 'utf8',
      env: {
        ...env,
        PATH: `${bin}${path.delimiter}${process.env.PATH}`,
        FAKE_NPM_HAS: '@rulecad/fit',
        FAKE_NPM_CALLS: calls,
      },
    });
    return { code: r.status, out: `${r.stdout}${r.stderr}` };
  };
  try {
    fs.mkdirSync(bin);
    fs.writeFileSync(
      path.join(bin, 'npm'),
      '#!/bin/sh\n# npm view <name>[@version] <field>: found when the name is in FAKE_NPM_HAS\n[ "$1" = view ] || { echo "$*" >> "$FAKE_NPM_CALLS"; echo "fake npm: only view" >&2; exit 2; }\nname="${2%@*}"; [ -n "$name" ] || name="$2"\nfor n in $FAKE_NPM_HAS; do [ "$n" = "$name" ] && { echo "$name"; exit 0; }; done\nexit 1\n',
      { mode: 0o755 },
    );
    fs.mkdirSync(dir);
    git('init', '-q', '-b', 'main');
    git('config', 'user.email', 'test@example.com');
    git('config', 'user.name', 'test');
    for (const f of ['first-publish.sh', 'publish-plan.mjs', 'started.mjs'])
      write(`scripts/${f}`, fs.readFileSync(new URL(`../scripts/${f}`, import.meta.url), 'utf8'));
    for (const p of [pkg('topopt', '0.1.0', { '@rulecad/fea': '^0.1.0' }), pkg('fea', '0.1.0'), pkg('fit', '0.2.1')])
      write(`packages/${p.dir}/package.json`, JSON.stringify(p, null, 2));
    git('add', '.');
    git('commit', '-q', '-m', 'packages');
    execFileSync('git', ['init', '-q', '--bare', '-b', 'main', path.join(top, 'origin.git')]);
    git('remote', 'add', 'origin', path.join(top, 'origin.git'));
    git('push', '-q', 'origin', 'main');

    const ok = run('--dry-run');
    assert.equal(ok.code, 0, ok.out);
    assert.match(ok.out, /@rulecad\/fit is on npm already: left alone/);
    const lines = ok.out.split('\n').filter((l) => l.startsWith('would'));
    assert.deepEqual(lines, [
      'would run the tests of packages/fea, publish @rulecad/fea@0.1.0 and trust the workflow for it',
      'would run the tests of packages/topopt, publish @rulecad/topopt@0.1.0 and trust the workflow for it',
    ]);

    // A real run tests every package before publishing any: a failing test, or a package with none, publishes nothing
    write(
      'packages/fea/test.mjs',
      "import { test } from 'node:test';\nimport assert from 'node:assert/strict';\ntest('fails', () => assert.equal(1, 2));\n",
    );
    git('add', '.');
    git('commit', '-q', '-m', 'a failing test');
    git('push', '-q', 'origin', 'main');
    const failing = run();
    assert.equal(failing.code, 1, failing.out);
    assert.match(failing.out, /== packages\/fea: tests/);
    assert.match(failing.out, /packages\/fea's tests failed: nothing was published/);
    assert.equal(fs.existsSync(calls), false, 'npm was asked only to view');
    write('packages/fea/test.mjs', "import { test } from 'node:test';\ntest('passes', () => {});\n");
    git('commit', '-q', '-am', 'a passing test');
    git('push', '-q', 'origin', 'main');
    const untested = run();
    assert.equal(untested.code, 1, untested.out);
    assert.match(untested.out, /packages\/topopt has no tests/);
    assert.equal(fs.existsSync(calls), false, 'npm was asked only to view');

    write('packages/fea/index.mjs', 'export const x = 1;\n');
    const dirty = run('--dry-run');
    assert.equal(dirty.code, 1, dirty.out);
    assert.match(dirty.out, /uncommitted or untracked files/);
    assert.doesNotMatch(dirty.out, /would/);

    git('add', '.');
    git('commit', '-q', '-m', 'not pushed');
    const ahead = run('--dry-run');
    assert.equal(ahead.code, 1, ahead.out);
    assert.match(ahead.out, /is not on origin\/main/);
    assert.doesNotMatch(ahead.out, /would/);
  } finally {
    fs.rmSync(top, { recursive: true, force: true });
  }
});

// A GitHub Release's notes (issue #464): they used to be the package's commit titles alone ("worst of thin, as made and
// thick (#39, #82)"), while its CHANGELOG section for the version, written for someone upgrading, went unused
test("a version's GitHub Release opens with its CHANGELOG section, the commits below it", () => {
  const SHA = 'b'.repeat(40);
  const changelog = [
    '# Changelog: @rulecad/gears',
    '',
    'Where the package stands.',
    '',
    '## 0.3.6: pairs at the centre distance given',
    '',
    '### Fixed',
    '',
    '- A pair is judged at the centre distance its assembly gives. No printed size moves.',
    '',
    '## 0.3.5: racks',
    '',
    '### Added',
    '',
    '- Racks.',
    '',
  ].join('\n');
  const run = (RELEASES, log) => {
    const made = [];
    releases({
      env: { RELEASE_SHA: SHA, RELEASES },
      packages: [
        { dir: 'gears', name: '@rulecad/gears', version: '0.3.6' },
        { dir: 'fit', name: '@rulecad/fit', version: '0.4.2' },
      ],
      onNpm: () => true,
      gh: (args) => {
        if (args[1] === 'view') throw new Error('release not found');
        made.push({ tag: args[2], notes: args[args.indexOf('--notes') + 1] });
      },
      git: (...a) => {
        if (a[0] === 'show') {
          assert.equal(a[1], `${SHA}:packages/gears/CHANGELOG.md`, 'read at the commit tested');
          if (log === null) throw new Error('no such path');
          return log;
        }
        if (a[0] === 'tag')
          return a[2].startsWith('@rulecad/gears') ? '@rulecad/gears@0.3.6\n@rulecad/gears@0.3.5' : '';
        return '- gear pairs are judged at the centre distance given (abc1234)';
      },
      log: () => {},
    });
    return made;
  };
  const [gears] = run('@rulecad/gears@0.3.6', changelog);
  assert.ok(
    gears.notes.startsWith(
      '## 0.3.6: pairs at the centre distance given\n\n### Fixed\n\n- A pair is judged at the centre distance its assembly gives. No printed size moves.\n\n',
    ),
    gears.notes,
  );
  assert.doesNotMatch(gears.notes, /Racks|Where the package stands/, "only this version's section");
  assert.match(gears.notes, /### Commits since @rulecad\/gears@0\.3\.5\n\n- gear pairs are judged .*\(abc1234\)/);
  assert.match(
    gears.notes,
    /\[@rulecad\/gears on npm\]\(https:\/\/www\.npmjs\.com\/package\/@rulecad\/gears\/v\/0\.3\.6\)/,
  );
  // a version its CHANGELOG has no section for (or a package with no CHANGELOG) gets the commits, and says why
  for (const log of [changelog.replace('## 0.3.6', '## 0.3.4'), null]) {
    const [bare] = run('@rulecad/gears@0.3.6', log);
    assert.match(bare.notes, /^@rulecad\/gears's CHANGELOG has no section for 0\.3\.6/, bare.notes);
    assert.match(bare.notes, /- gear pairs are judged/);
  }
});
