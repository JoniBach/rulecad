// scripts/release.mjs: change notes become one release, so feature PRs never touch versions, CHANGELOG headings or the
// lockfile (the cause of a conflict on every merge)
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import {
  release,
  parseNote,
  groupEntries,
  nextVersion,
  satisfies,
  parseRange,
  rangeFloors,
  raiseRange,
  unpublishedFloors,
  needsReleaseNpm,
  RELEASE_NODE,
  RELEASE_NPM,
} from '../scripts/release.mjs';
import { lockfileDiffs, lostLibc } from '../scripts/lockfile-check.mjs';

const repo = (pkgs) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'rulecad-release-'));
  for (const [name, { version, deps = {}, changelog, notes = {}, files = {}, ...more }] of Object.entries(pkgs)) {
    const dir = path.join(root, 'packages', name);
    fs.mkdirSync(path.join(dir, 'changes'), { recursive: true });
    fs.writeFileSync(
      path.join(dir, 'package.json'),
      `${JSON.stringify({ name: name === 'create-rulecad' ? name : `@rulecad/${name}`, version, dependencies: deps, ...more }, null, 2)}\n`,
    );
    for (const [f, text] of Object.entries(files)) fs.writeFileSync(path.join(dir, f), text);
    if (changelog) fs.writeFileSync(path.join(dir, 'CHANGELOG.md'), changelog);
    for (const [f, text] of Object.entries(notes)) fs.writeFileSync(path.join(dir, 'changes', f), text);
  }
  return root;
};
const read = (root, f) => fs.readFileSync(path.join(root, f), 'utf8');

test('a change note: its title and bump from the front matter, patch by default, refused by name when wrong', () => {
  assert.deepEqual(parseNote('---\ntitle: slot nuts\n---\n### Added\n\n- a nut'), {
    title: 'slot nuts',
    bump: 'patch',
    body: '### Added\n\n- a nut',
  });
  assert.equal(parseNote('---\r\nbump: minor\r\n---\r\n- x').bump, 'minor');
  assert.throws(() => parseNote('---\nbump: major\n---\n- x', 'n.md'), /n\.md: bump is patch or minor/);
  assert.throws(() => parseNote('---\ntitle: t\n---\n', 'n.md'), /n\.md: no entries/);
  assert.equal(nextVersion('0.7.93', 'patch'), '0.7.94');
  assert.equal(nextVersion('0.7.93', 'minor'), '0.8.0');
  // two notes' entries grouped under their headings, in the order each heading first appears
  assert.equal(
    groupEntries(['### Added\n\n- one', '### Fixed\n\n- two\n\n### Added\n\n- three', '- loose']),
    '### Added\n\n- one\n\n- three\n\n### Fixed\n\n- two\n\n### Changed\n\n- loose',
  );
});

test('a note may say what is deprecated and what is removed, and the release keeps those headings (issue #464)', () => {
  assert.equal(
    groupEntries([
      "### Deprecated\n\n- `latticeFindings`: use the model's findings. It goes in the next minor.",
      '### Removed\n\n- `oldName`, deprecated in 0.4.0.\n\n### Fixed\n\n- a fix',
      '### Deprecated\n\n- `--old`: use `--new`.',
    ]),
    "### Deprecated\n\n- `latticeFindings`: use the model's findings. It goes in the next minor.\n\n- `--old`: use `--new`.\n\n### Removed\n\n- `oldName`, deprecated in 0.4.0.\n\n### Fixed\n\n- a fix",
  );
  // CONTRIBUTING.md gives every heading a note may use
  const contributing = fs.readFileSync(new URL('../CONTRIBUTING.md', import.meta.url), 'utf8');
  for (const h of ['Added', 'Changed', 'Deprecated', 'Removed', 'Fixed'])
    assert.ok(contributing.includes(`\`### ${h}\``), `CONTRIBUTING.md names ### ${h}`);
});

test('an upgrading paragraph stays with its change: a note with two headings and one, and two notes under one heading (#1007)', () => {
  const a =
    '### Changed\n\n- A now refuses x.\n\n### Fixed\n\n- A fault in A is mended.\n\nUpgrading: give A a y.\nThen build it again.';
  const b = '### Changed\n\n- B is quicker.\n\nUpgrading: nothing to change.';
  assert.equal(
    groupEntries([a, b]),
    '### Changed\n\n- A now refuses x.\n\nUpgrading: give A a y.\nThen build it again.\n\n- B is quicker.\n\nUpgrading: nothing to change.\n\n### Fixed\n\n- A fault in A is mended.',
  );
  // an entry with no upgrading paragraph goes below those that have one, or it would read as covered by the next one's
  assert.equal(
    groupEntries(['### Changed\n\n- C draws a pocket higher.', b, '- D']),
    '### Changed\n\n- B is quicker.\n\nUpgrading: nothing to change.\n\n- C draws a pocket higher.\n\n- D',
  );
  // what stays where it was written: one under each heading; one not at the note's end; one about the sizes; and one
  // that closes a note with nothing under Changed, Deprecated or Removed. In bold, or as the list's last item, too
  for (const kept of [
    '### Changed\n\n- a\n\nUpgrading: b\n\n### Fixed\n\n- c\n\nUpgrading: d',
    '### Changed\n\n- a\n\nUpgrading: b\n\n### Fixed\n\n- c',
    '### Changed\n\n- a\n\n### Printed sizes that moved\n\n- b\n\nUpgrading: give `base: 10`',
    '### Added\n\n- a\n\n### Fixed\n\n- c\n\n**Upgrading:** d',
    '### Added\n\n- a\n\n### Changed\n\n- c\n- Upgrading: d',
  ])
    assert.equal(groupEntries([kept]), kept);
  for (const said of ['For someone upgrading: d', '**Upgrading:** d', '- Upgrading: d'])
    assert.equal(
      groupEntries([`### Removed\n\n- a\n\n### Added\n\n- c\n\n${said}`]),
      `### Removed\n\n- a\n\n${said}\n\n### Added\n\n- c`,
    );
  // an entry that speaks of upgrading, or a line that only wraps there, is no upgrading paragraph
  const words = '### Fixed\n\n- Upgrading a workspace keeps its notes.\n\nIt did not when\nUpgrading twice.\n\n- b';
  assert.equal(groupEntries([words]), words);
});

test('an upgrading paragraph the release cannot place stops it, naming the note and the paragraph, and nothing is written', () => {
  for (const [body, why] of [
    ['### Changed\n\n- a\n\n### Removed\n\n- b\n\nUpgrading: use c', /"### Changed" and "### Removed"/],
    ['### Changed\n\n- a\n\n### Fixed\n\nUpgrading: use c', /has no entry of its note above it under "### Fixed"/],
    ['Upgrading: use c\n\n- a', /has no entry of its note above it under "### Changed"/],
    ['### Fixed\n\n- a\n\nUpgrading: use c\n\n- b', /has entries below it under "### Fixed"/],
  ]) {
    const root = repo({ a: { version: '0.2.4', notes: { 'x.md': `---\ntitle: x\n---\n${body}\n` } } });
    try {
      const before = snapshot(root);
      for (const write of [false, true])
        assert.throws(
          () => release(root, { write }),
          (e) =>
            /nothing was changed/.test(e.message) &&
            e.message.includes('packages/a/changes/x.md: "Upgrading: use c"') &&
            why.test(e.message),
          body,
        );
      assert.deepEqual(snapshot(root), before);
    } finally {
      fs.rmSync(root, { recursive: true, force: true });
    }
  }
});

test('a release: each package with notes gets its next version and one CHANGELOG section, the notes are removed, released dependents take the new ranges, and the order to publish is dependencies first', () => {
  const root = repo({
    a: {
      version: '0.2.4',
      changelog: '# Changelog: @rulecad/a\n\nIntro.\n\n## 0.2.4: before\n\n- old\n',
      notes: {
        'x.md': '---\ntitle: slot nuts\n---\n### Added\n\n- nuts',
        'y.md': '---\ntitle: bolts\n---\n### Fixed\n\n- bolts',
      },
    },
    b: {
      version: '0.5.1',
      deps: { '@rulecad/a': '^0.2.0' },
      changelog:
        '# Changelog: @rulecad/b\n\n## Unreleased: an older entry\n\n### Added\n\n- left from before\n\n## 0.5.1: x\n\n- y\n',
      notes: { 'z.md': '---\ntitle: gauges\n---\n### Added\n\n- a gauge' },
    },
    c: { version: '1.0.0', deps: { '@rulecad/a': '^0.2.0' } },
  });
  try {
    const dry = release(root);
    assert.deepEqual(
      dry.released.map((x) => [x.name, x.to]),
      [
        ['@rulecad/a', '0.2.5'],
        ['@rulecad/b', '0.5.2'],
      ],
    );
    assert.ok(fs.existsSync(path.join(root, 'packages/a/changes/x.md')), 'a dry run writes nothing');
    const r = release(root, { write: true });
    assert.deepEqual(r.order, ['@rulecad/a', '@rulecad/b']);
    assert.equal(JSON.parse(read(root, 'packages/a/package.json')).version, '0.2.5');
    // a's notes in one section under the intro, above the last release, titles joined
    assert.equal(
      read(root, 'packages/a/CHANGELOG.md'),
      '# Changelog: @rulecad/a\n\nIntro.\n\n## 0.2.5: slot nuts; bolts\n\n### Added\n\n- nuts\n\n### Fixed\n\n- bolts\n\n## 0.2.4: before\n\n- old\n',
    );
    assert.deepEqual(fs.readdirSync(path.join(root, 'packages/a/changes')), []);
    // b: its old Unreleased section folded in with its note; its range on a raised, as both are released
    const b = read(root, 'packages/b/CHANGELOG.md');
    const top = ['# Changelog: @rulecad/b', '', '## 0.5.2: gauges; an older entry', '', '### Added', '', '- a gauge'];
    assert.ok(b.startsWith([...top, '', '- left from before', '', '## 0.5.1: x'].join('\n')), b);
    assert.ok(!/Unreleased/.test(b));
    assert.equal(JSON.parse(read(root, 'packages/b/package.json')).dependencies['@rulecad/a'], '^0.2.5');
    // c is not released: its range still covers a's patch, so it is left as it was
    assert.equal(JSON.parse(read(root, 'packages/c/package.json')).dependencies['@rulecad/a'], '^0.2.0');
    assert.equal(JSON.parse(read(root, 'packages/c/package.json')).version, '1.0.0');
    assert.deepEqual(release(root).released, [], 'nothing left to release');
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('a minor release of a 0.x package releases the dependents whose caret range no longer covers it, as following it', () => {
  const root = repo({
    a: { version: '0.2.4', notes: { 'x.md': '---\ntitle: a new shape\nbump: minor\n---\n### Added\n\n- shape' } },
    b: { version: '0.5.1', deps: { '@rulecad/a': '^0.2.0' } },
  });
  try {
    const r = release(root, { write: true });
    assert.deepEqual(
      r.released.map((x) => [x.name, x.to, x.title]),
      [
        ['@rulecad/a', '0.3.0', 'a new shape'],
        ['@rulecad/b', '0.5.2', 'follows @rulecad/a 0.3.0'],
      ],
    );
    assert.equal(JSON.parse(read(root, 'packages/b/package.json')).dependencies['@rulecad/a'], '^0.3.0');
    assert.match(
      read(root, 'packages/b/CHANGELOG.md'),
      /## 0\.5\.2: follows @rulecad\/a 0\.3\.0\n\n### Changed\n\n- Takes @rulecad\/a 0\.3\.0\./,
    );
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

// Every file under a folder, with its text, to see that a run changed nothing
const snapshot = (root) => {
  const out = {};
  const walk = (d) => {
    for (const e of fs.readdirSync(d, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
      const f = path.join(d, e.name);
      if (e.isDirectory()) walk(f);
      else out[path.relative(root, f)] = fs.readFileSync(f, 'utf8');
    }
  };
  walk(root);
  return out;
};
const script = fileURLToPath(new URL('../scripts/release.mjs', import.meta.url));
const run = (args) => spawnSync(process.execPath, [script, ...args], { encoding: 'utf8' });

test('the release script: --help prints the usage and changes nothing; an option it does not know is refused by name, with the options listed, and changes nothing', () => {
  const root = repo({ a: { version: '0.2.4', notes: { 'x.md': '---\ntitle: nuts\n---\n### Added\n\n- nuts' } } });
  try {
    const before = snapshot(root);
    const help = run(['--help', '--root', root, '--no-install']);
    assert.equal(help.status, 0, help.stderr);
    assert.match(help.stdout, /node scripts\/release\.mjs \[--dry-run\] \[--no-install\] \[--root <repo>\]/);
    assert.deepEqual(snapshot(root), before, '--help writes nothing');
    for (const args of [
      ['--nonsense', '--root', root, '--no-install'],
      ['--root', root, '--no-install', '--dryrun'],
      ['-n', '--root', root, '--no-install'],
      ['extra', '--root', root, '--no-install'],
    ]) {
      const r = run(args);
      const bad = args.find((a) => a !== root && !['--root', '--no-install'].includes(a));
      assert.notEqual(r.status, 0, `${bad} is refused`);
      assert.ok(r.stderr.includes(`"${bad}"`), `the message names ${bad}: ${r.stderr}`);
      assert.match(r.stderr, /--dry-run/);
      assert.match(r.stderr, /--no-install/);
      assert.match(r.stderr, /--root <repo>/);
      assert.match(r.stderr, /--help/);
      assert.deepEqual(snapshot(root), before, `${bad} writes nothing`);
    }
    for (const args of [
      ['--no-install', '--root'],
      ['--dry-run', '--no-install', '--root', ''], // a dry run, so that the script's own repository is safe if it is not refused
      ['--root', '--dry-run', '--no-install'],
    ]) {
      const noRoot = run(args);
      assert.notEqual(noRoot.status, 0, `${JSON.stringify(args)} is refused`);
      assert.match(noRoot.stderr, /--root needs the repository's folder/);
      assert.deepEqual(snapshot(root), before);
    }
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

// A folder with an npm of its own, first on PATH: it says it is `version`, notes each call in calls.txt beside it, and
// on npm install runs `install` (a line of JavaScript) in the folder it was called in
const fakeNpm = (version, install = '') => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rulecad-npm-'));
  fs.writeFileSync(
    path.join(dir, 'npm.mjs'),
    `import fs from 'node:fs';
const args = process.argv.slice(2);
fs.appendFileSync(new URL('./calls.txt', import.meta.url), args.join(' ') + '\\n');
if (args[0] === '--version') console.log(${JSON.stringify(version)});
if (args[0] === 'install') { ${install} }
`,
  );
  fs.writeFileSync(path.join(dir, 'npm'), `#!/bin/sh\nexec "${process.execPath}" "${dir}/npm.mjs" "$@"\n`, {
    mode: 0o755,
  });
  fs.writeFileSync(path.join(dir, 'npm.cmd'), `@"${process.execPath}" "%~dp0npm.mjs" %*\r\n`);
  const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => !/^(path|github_actions)$/i.test(k)));
  env.PATH = `${dir}${path.delimiter}${process.env.PATH}`;
  const calls = () => {
    const f = path.join(dir, 'calls.txt');
    return fs.existsSync(f) ? fs.readFileSync(f, 'utf8').trim().split('\n') : [];
  };
  return { dir, calls, run: (file, args) => spawnSync(process.execPath, [file, ...args], { encoding: 'utf8', env }) };
};

test("a release under another npm than the workflows' stops before it writes anything, and says which Node to use (#1006)", () => {
  assert.throws(() => needsReleaseNpm(() => '10.9.9'), /npm 10\.9\.9 .*nothing was changed.*Node 24.*--no-install/);
  assert.throws(() => needsReleaseNpm(() => '12.0.0'), /npm 12\.0\.0/, 'a newer one may write it another way too');
  assert.doesNotThrow(() => needsReleaseNpm(() => '11.21.3'));
  const none = () => {
    throw new Error('spawnSync npm ENOENT');
  };
  assert.throws(
    () => needsReleaseNpm(none),
    /could not run npm \(.*ENOENT\): nothing was changed.*Node 24.*--no-install/,
  );
  const cases = [
    { npm: '10.9.9', args: [], status: 1, calls: ['--version'] },
    { npm: '11.21.3', args: [], status: 0, calls: ['--version', 'install --no-audit --no-fund'] },
    { npm: '10.9.9', args: ['--no-install'], status: 0, calls: [] },
    { npm: '10.9.9', args: ['--dry-run'], status: 0, calls: [] },
  ];
  for (const c of cases) {
    const root = repo({ a: { version: '0.2.4', notes: { 'x.md': '---\ntitle: nuts\n---\n### Added\n\n- nuts' } } });
    const npm = fakeNpm(c.npm);
    const said = `npm ${c.npm} ${c.args.join(' ')}`;
    try {
      const before = snapshot(root);
      const r = npm.run(script, ['--root', root, ...c.args]);
      assert.equal(r.status, c.status, `${said}: ${r.stderr}`);
      assert.deepEqual(npm.calls(), c.calls, said);
      const written = c.status === 0 && !c.args.includes('--dry-run');
      if (!written) assert.deepEqual(snapshot(root), before, `${said} writes nothing`);
      assert.equal(JSON.parse(read(root, 'packages/a/package.json')).version, written ? '0.2.5' : '0.2.4', said);
      if (c.status) assert.match(r.stderr, /^a release writes package-lock\.json, and npm 10\.9\.9 /);
    } finally {
      fs.rmSync(root, { recursive: true, force: true });
      fs.rmSync(npm.dir, { recursive: true, force: true });
    }
  }
});

test("the release's Node is the one the workflows install with, and CONTRIBUTING.md names it", () => {
  const dir = new URL('../.github/workflows/', import.meta.url);
  const nodes = (text) => [...text.matchAll(/^ +node-version: (\d\S*)/gm)].map((m) => m[1]);
  const publish = nodes(fs.readFileSync(new URL('publish.yml', dir), 'utf8'));
  assert.ok(publish.length >= 3, publish.join(', '));
  assert.deepEqual([...new Set(publish)], [String(RELEASE_NODE)]);
  // the lockfile job of the test workflow runs the check under it, on every pull request
  const job = fs
    .readFileSync(new URL('test.yml', dir), 'utf8')
    .replace(/\r\n/g, '\n')
    .match(/\n {2}lockfile:\n(?: {4}.*\n)+/)?.[0];
  assert.ok(job, 'test.yml has a lockfile job');
  assert.deepEqual(nodes(job), [String(RELEASE_NODE)]);
  assert.match(job, /run: node scripts\/lockfile-check\.mjs$/m);
  assert.doesNotMatch(job, /continue-on-error/);
  const contributing = fs.readFileSync(new URL('../CONTRIBUTING.md', import.meta.url), 'utf8').replace(/\s+/g, ' ');
  assert.ok(contributing.includes(`A release is made under Node ${RELEASE_NODE}`));
});

test("a lockfile that is not as the workflows' npm writes it is found, entry by entry; Dependabot's one caret is passed over", () => {
  const lock = () => ({
    name: 'rulecad',
    lockfileVersion: 3,
    packages: {
      '': { name: 'rulecad', devDependencies: { sharp: '^0.35.5' } },
      'node_modules/@img/sharp-linux-x64': { version: '0.35.5', cpu: ['x64'], libc: ['glibc'], optional: true },
      'packages/pcb': { devDependencies: { router: '0.0.982', three: '^0.187.0' } },
    },
  });
  const text = (l) => `${JSON.stringify(l, null, 2)}\n`;
  const diffs = (change) => {
    const l = lock();
    change(l.packages, l);
    return lockfileDiffs(text(l), text(lock()));
  };
  assert.deepEqual(
    diffs(() => {}),
    { moved: [], carets: [] },
  );
  // as npm 10 writes it
  const ten = diffs((p) => {
    const sharp = p['node_modules/@img/sharp-linux-x64'];
    delete sharp.libc;
    sharp.dev = true;
  });
  assert.deepEqual(ten.moved, ['node_modules/@img/sharp-linux-x64 (dev, libc)']);
  // a package.json changed and the lockfile not, an entry too many or too few, another version of the format, a layout
  const three = diffs((p) => (p['packages/pcb'].devDependencies.three = '^0.186.0'));
  assert.deepEqual(three.moved, ['packages/pcb (devDependencies)']);
  assert.deepEqual(diffs((p) => (p['node_modules/x'] = {})).moved, ['node_modules/x (not needed)']);
  assert.deepEqual(diffs((p) => delete p['packages/pcb']).moved, ['packages/pcb (missing)']);
  assert.deepEqual(diffs((p, l) => (l.lockfileVersion = 2)).moved, ['lockfileVersion']);
  assert.deepEqual(lockfileDiffs(JSON.stringify(lock()), text(lock())).moved, ['its layout']);
  // Dependabot's caret on a version package.json gives exactly: passed over alone, and never for another version
  const caret = diffs((p) => (p['packages/pcb'].devDependencies.router = '^0.0.982'));
  assert.deepEqual(caret, { moved: [], carets: ['packages/pcb: router ^0.0.982, for 0.0.982'] });
  const other = diffs((p) => (p['packages/pcb'].devDependencies.router = '^0.0.981'));
  assert.deepEqual(other, { moved: ['packages/pcb (devDependencies)'], carets: [] });
});

test('a lockfile that lost any of its libc fields to npm 10 is found, though npm 11 would leave it as it is', () => {
  const linux = (libc) => ({ os: ['linux'], ...(libc && { libc: [libc] }) });
  const lost = (packages) => lostLibc(JSON.stringify({ packages }));
  const [gnu, musl] = ['node_modules/@img/sharp-linux-x64', 'node_modules/@img/sharp-linuxmusl-x64'];
  assert.deepEqual(lost({ [gnu]: linux('glibc'), [musl]: linux('musl') }), []);
  assert.deepEqual(lost({ [gnu]: linux(), [musl]: linux() }), [musl]);
  // npm 10 wrote the file, then npm 11 updated sharp: sharp's entries have the field again, and the others do not
  const resvg = 'node_modules/@resvg/resvg-js-linux-x64-musl';
  assert.deepEqual(lost({ [gnu]: linux('glibc'), [musl]: linux('musl'), [resvg]: linux() }), [resvg]);
  assert.deepEqual(lost({ 'node_modules/@esbuild/linux-x64': linux() }), [], 'one built for no C library says none');
  // and this repository's own has them
  assert.deepEqual(lostLibc(fs.readFileSync(new URL('../package-lock.json', import.meta.url), 'utf8')), []);
});

test('the lockfile check has npm write the file, fails when it moves, and puts it back; it asks for the right npm', () => {
  const check = fileURLToPath(new URL('../scripts/lockfile-check.mjs', import.meta.url));
  const adds = "fs.writeFileSync('package-lock.json', JSON.stringify({ packages: { a: { libc: 1 } } }));";
  for (const { npm, install = '', lock = { a: {} }, status, says } of [
    { npm: '11.21.3', status: 0, says: /package-lock\.json is as npm 11\.21\.3 writes it/ },
    {
      npm: '11.21.3',
      install: adds,
      status: 1,
      says: /a \(libc\)\. Under Node 24, take main's file/,
    },
    { npm: '11.21.3', install: 'process.exit(1);', status: 1, says: /npm could not write package-lock\.json/ },
    {
      npm: '11.21.3',
      lock: { 'x-linux-musl': { os: ['linux'], libc: ['musl'] }, 'y-linux-musl': { os: ['linux'] } },
      status: 1,
      says: /has lost the "libc" fields of some entries, y-linux-musl:.* take main's file/,
    },
    { npm: '10.9.9', status: 1, says: /needs npm 11, which comes with Node 24, and found npm 10\.9\.9/ },
  ]) {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'rulecad-lock-'));
    const fake = fakeNpm(npm, install);
    try {
      const before = JSON.stringify({ packages: lock });
      fs.writeFileSync(path.join(root, 'package-lock.json'), before);
      const r = fake.run(check, ['--root', root]);
      assert.equal(r.status, status, `${r.stdout}${r.stderr}`);
      assert.match(`${r.stdout}${r.stderr}`, says);
      assert.equal(read(root, 'package-lock.json'), before, 'the file is as it was');
      if (npm.startsWith(`${RELEASE_NPM}.`))
        assert.equal(fake.calls()[1], 'install --package-lock-only --ignore-scripts --no-audit --no-fund');
    } finally {
      fs.rmSync(root, { recursive: true, force: true });
      fs.rmSync(fake.dir, { recursive: true, force: true });
    }
  }
});

test('a release leaves each changes folder README in place and does not read it as a note', () => {
  const readme = 'Change notes for the next release.\nSee CONTRIBUTING.md.\n';
  const root = repo({
    a: {
      version: '0.2.4',
      notes: { 'README.md': readme, 'x.md': '---\ntitle: nuts\n---\n### Added\n\n- nuts' },
    },
    b: { version: '0.5.1', notes: { 'README.md': readme } },
  });
  try {
    const dry = release(root);
    assert.deepEqual(
      dry.released.map((x) => [x.name, x.to, x.notes.map((n) => n.replace(/\\/g, '/'))]),
      [['@rulecad/a', '0.2.5', ['packages/a/changes/x.md']]],
      'only the real note is read, and b, with only its README, is not released',
    );
    release(root, { write: true });
    assert.deepEqual(fs.readdirSync(path.join(root, 'packages/a/changes')), ['README.md']);
    assert.equal(read(root, 'packages/a/changes/README.md'), readme);
    assert.ok(!read(root, 'packages/a/CHANGELOG.md').includes('Change notes for the next release'));
    assert.deepEqual(release(root).released, [], 'nothing left to release');
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('a release refuses while a change note sits outside its changes folder, naming the file and where it belongs', () => {
  const root = repo({ a: { version: '0.2.4', notes: { 'x.md': '---\ntitle: nuts\n---\n### Added\n\n- nuts' } } });
  try {
    fs.writeFileSync(path.join(root, 'packages/a/lost-351.md'), '---\ntitle: lost\nbump: patch\n---\n- lost');
    const before = snapshot(root);
    assert.throws(
      () => release(root, { write: true }),
      /packages\/a\/lost-351\.md .*packages\/a\/changes\/lost-351\.md/,
    );
    assert.deepEqual(snapshot(root), before, 'nothing written');
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

// The range reader (issue #459): the old one took every range that was not a plain caret as covering, and ^0.0.3 as
// allowing 0.0.4, so a dependent pinned by such a range was never released with its dependency
test('ranges are read as npm reads them: caret (0.x and 0.0.x too), tilde, exact, || and comparisons', () => {
  const cases = [
    ['^1.2.3', '1.9.0', true],
    ['^1.2.3', '2.0.0', false],
    ['^1.2.3', '1.2.2', false],
    ['^0.2.3', '0.2.9', true],
    ['^0.2.3', '0.3.0', false],
    ['^0.0.3', '0.0.3', true],
    ['^0.0.3', '0.0.4', false],
    ['~0.2.3', '0.2.7', true],
    ['~0.2.3', '0.3.0', false],
    ['~1.2.3', '1.3.0', false],
    ['0.2.3', '0.2.3', true],
    ['0.2.3', '0.2.4', false],
    ['=0.2.3', '0.2.3', true],
    ['^0.1.0 || ^0.5.0', '0.5.2', true],
    ['^0.1.0 || ^0.5.0', '0.3.0', false],
    ['>=0.2.0 <0.4.0', '0.3.9', true],
    ['>=0.2.0 <0.4.0', '0.4.0', false],
    ['*', '9.9.9', true],
    ['^0.0.0', '0.0.0-stage', false],
  ];
  for (const [range, v, ok] of cases)
    assert.equal(satisfies(v, range), ok, `${range} ${ok ? 'allows' : 'refuses'} ${v}`);
  for (const bad of ['1.x', '^1.2', 'workspace:*', 'file:../a', '^1.2.3-beta.1'])
    assert.throws(() => parseRange(bad), /cannot read/, `${bad} is refused, not taken as covering`);
  assert.deepEqual(rangeFloors('^0.1.0 || ~0.5.2'), ['0.1.0', '0.5.2']);
  assert.deepEqual(rangeFloors('0.4.1'), ['0.4.1']);
  assert.deepEqual(rangeFloors('*'), [null]);
  assert.equal(raiseRange('^0.2.0', '0.3.0'), '^0.3.0');
  assert.equal(raiseRange('~0.2.0', '0.3.0'), '~0.3.0');
  assert.equal(raiseRange('0.2.0', '0.2.1'), '0.2.1');
  assert.equal(raiseRange('^0.2.0 || ^0.3.0', '0.3.1'), '^0.2.0 || ^0.3.0');
  assert.equal(raiseRange('^0.1.0 || ^0.2.0', '0.3.0'), null);
});

test('a dependent whose exact, tilde or 0.0.x range no longer allows its dependency is released as following it, its range raised in the same form', () => {
  const root = repo({
    a: { version: '0.0.3', notes: { 'x.md': '---\ntitle: fix\n---\n### Fixed\n\n- fix' } },
    b: { version: '0.2.4', notes: { 'x.md': '---\ntitle: new\nbump: minor\n---\n### Added\n\n- new' } },
    zero: { version: '1.0.0', deps: { '@rulecad/a': '^0.0.3' } },
    exact: { version: '1.0.0', deps: { '@rulecad/a': '0.0.3' } },
    tilde: { version: '1.0.0', deps: { '@rulecad/b': '~0.2.4' } },
    either: { version: '1.0.0', deps: { '@rulecad/b': '^0.2.0 || ^0.3.0' } },
  });
  try {
    const r = release(root, { write: true });
    assert.deepEqual(
      r.released.map((x) => [x.name, x.to, x.title]),
      [
        ['@rulecad/a', '0.0.4', 'fix'],
        ['@rulecad/b', '0.3.0', 'new'],
        ['@rulecad/exact', '1.0.1', 'follows @rulecad/a 0.0.4'],
        ['@rulecad/tilde', '1.0.1', 'follows @rulecad/b 0.3.0'],
        ['@rulecad/zero', '1.0.1', 'follows @rulecad/a 0.0.4'],
      ],
      'either, whose || range allows b 0.3.0, is not released',
    );
    const dep = (d, n) => JSON.parse(read(root, `packages/${d}/package.json`)).dependencies[`@rulecad/${n}`];
    assert.equal(dep('zero', 'a'), '^0.0.4');
    assert.equal(dep('exact', 'a'), '0.0.4');
    assert.equal(dep('tilde', 'b'), '~0.3.0');
    assert.equal(dep('either', 'b'), '^0.2.0 || ^0.3.0');
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('a release refuses, writing nothing, a range it cannot read or cannot raise', () => {
  for (const range of ['^0.1.0 || ^0.2.0', '0.x']) {
    const root = repo({
      a: { version: '0.2.4', notes: { 'x.md': '---\ntitle: new\nbump: minor\n---\n- new' } },
      b: { version: '1.0.0', deps: { '@rulecad/a': range } },
    });
    try {
      const before = snapshot(root);
      assert.throws(() => release(root, { write: true }), /@rulecad\/a|cannot read/);
      assert.deepEqual(snapshot(root), before, `nothing written for ${range}`);
    } finally {
      fs.rmSync(root, { recursive: true, force: true });
    }
  }
});

test('a package that bundles another (the viewer bundles printcheck) is released whenever that one is, its range raised and published after it', () => {
  const root = repo({
    printcheck: { version: '0.6.0', notes: { 'x.md': '---\ntitle: a fix\n---\n### Fixed\n\n- fix' } },
    robots: { version: '0.3.0' },
    viewer: {
      version: '0.4.2',
      bundles: ['@rulecad/printcheck', '@rulecad/robots'],
      devDependencies: { '@rulecad/printcheck': '^0.6.0', '@rulecad/robots': '^0.3.0', three: '^0.186.1' },
    },
  });
  try {
    const r = release(root, { write: true });
    assert.deepEqual(
      r.released.map((x) => [x.name, x.to, x.title]),
      [
        ['@rulecad/printcheck', '0.6.1', 'a fix'],
        ['@rulecad/viewer', '0.4.3', 'follows @rulecad/printcheck 0.6.1'],
      ],
    );
    assert.deepEqual(r.order, ['@rulecad/printcheck', '@rulecad/viewer']);
    assert.deepEqual(JSON.parse(read(root, 'packages/viewer/package.json')).devDependencies, {
      '@rulecad/printcheck': '^0.6.1',
      '@rulecad/robots': '^0.3.0',
      three: '^0.186.1',
    });
    assert.match(
      read(root, 'packages/viewer/CHANGELOG.md'),
      /## 0\.4\.3: follows @rulecad\/printcheck 0\.6\.1\n\n### Changed\n\n- Bundles @rulecad\/printcheck 0\.6\.1\./,
    );
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
  const bad = repo({ viewer: { version: '0.4.2', bundles: ['@rulecad/nothing'] } });
  try {
    assert.throws(() => release(bad), /"bundles" lists the packages of this repository/);
  } finally {
    fs.rmSync(bad, { recursive: true, force: true });
  }
});

test("create-rulecad's CAD constant is raised by the release when cad's new minor leaves it behind, and create-rulecad is released with it", () => {
  const index = "#!/usr/bin/env node\n// the cad a new workspace gets\nconst CAD = '^0.13.0';\nconsole.log(CAD);\n";
  const make = (bump) =>
    repo({
      cad: { version: '0.13.0', notes: { 'x.md': `---\ntitle: cad change\nbump: ${bump}\n---\n- change` } },
      'create-rulecad': { version: '0.6.2', files: { 'index.mjs': index } },
    });
  let root = make('minor');
  try {
    const r = release(root, { write: true });
    assert.deepEqual(
      r.released.map((x) => [x.name, x.to, x.title]),
      [
        ['@rulecad/cad', '0.14.0', 'cad change'],
        ['create-rulecad', '0.6.3', 'follows @rulecad/cad 0.14.0'],
      ],
    );
    assert.equal(read(root, 'packages/create-rulecad/index.mjs'), index.replace("'^0.13.0'", "'^0.14.0'"));
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
  root = make('patch');
  try {
    const r = release(root, { write: true });
    assert.deepEqual(
      r.released.map((x) => x.name),
      ['@rulecad/cad'],
      'a patch of cad is still allowed by ^0.13.0',
    );
    assert.equal(read(root, 'packages/create-rulecad/index.mjs'), index);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
  root = repo({
    cad: { version: '0.13.0' },
    'create-rulecad': { version: '0.6.2', files: { 'index.mjs': "const CAD = '^0.13.0' + '';\n" } },
  });
  try {
    assert.throws(() => release(root), /no longer holds the range of @rulecad\/cad/);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('every internal range floor is checked against the versions npm has, devDependencies and pins too', () => {
  const root = repo({
    printcheck: { version: '0.6.0' },
    fea: { version: '0.5.0' },
    fit: { version: '0.5.2', deps: { '@rulecad/printcheck': '^0.3.0' } },
    flexures: { version: '0.10.0', deps: { '@rulecad/fea': '^0.5.0' } },
    viewer: { version: '0.4.2', devDependencies: { '@rulecad/printcheck': '^0.6.0 || ^0.2.5' } },
    cad: { version: '0.13.0' },
    'create-rulecad': { version: '0.6.2', files: { 'index.mjs': "const CAD = '^0.12.9';\n" } },
  });
  const npm = {
    '@rulecad/printcheck': ['0.2.4', '0.4.0', '0.6.0'],
    '@rulecad/fea': ['0.5.0'],
    '@rulecad/cad': ['0.12.0', '0.13.0'],
  };
  try {
    assert.deepEqual(
      unpublishedFloors(root, (n) => npm[n] ?? []),
      [
        "packages/create-rulecad's @rulecad/cad pin gives @rulecad/cad the range ^0.12.9, but npm has no @rulecad/cad 0.12.9: raise it to a version npm has",
        "packages/fit's dependencies gives @rulecad/printcheck the range ^0.3.0, but npm has no @rulecad/printcheck 0.3.0: raise it to a version npm has",
        "packages/viewer's devDependencies gives @rulecad/printcheck the range ^0.6.0 || ^0.2.5, but npm has no @rulecad/printcheck 0.2.5: raise it to a version npm has",
      ],
    );
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test("an example workspace's ranges on the kit are raised with each release, its other ranges left alone, and it is never released itself (issue #442)", () => {
  const example = (deps) =>
    `${JSON.stringify({ name: 'rulecad-bench', private: true, devDependencies: deps }, null, 2)}\n`;
  const make = (bench) => {
    const root = repo({
      cad: { version: '0.19.0', notes: { 'x.md': '---\ntitle: cad change\nbump: minor\n---\n- change' } },
      gears: { version: '0.7.1', notes: { 'y.md': '---\ntitle: gears fix\n---\n- fix' } },
      flexures: { version: '0.14.1' },
    });
    fs.mkdirSync(path.join(root, 'examples', 'bench'), { recursive: true });
    fs.writeFileSync(path.join(root, 'examples', 'bench', 'package.json'), bench);
    // an example that installs nothing of the kit, and a file beside the examples that is not one
    fs.mkdirSync(path.join(root, 'examples', 'bicycle'));
    fs.writeFileSync(path.join(root, 'examples', 'bicycle', 'package.json'), example({ '@jscad/modeling': '^2.12.0' }));
    fs.writeFileSync(path.join(root, 'examples', 'expected-findings.json'), '{}\n');
    return root;
  };
  const bench = example({
    '@jscad/modeling': '^2.12.0',
    '@rulecad/cad': '^0.19.0',
    '@rulecad/flexures': '^0.14.1',
    '@rulecad/gears': '~0.7.1',
  });
  let root = make(bench);
  try {
    const dry = release(root);
    assert.deepEqual(dry.examples, ['examples/bench/package.json']);
    assert.equal(read(root, 'examples/bench/package.json'), bench, 'a dry run writes nothing');
    const r = release(root, { write: true });
    assert.deepEqual(
      r.released.map((x) => [x.name, x.to]),
      [
        ['@rulecad/cad', '0.20.0'],
        ['@rulecad/gears', '0.7.2'],
      ],
      'the example is not released, and nothing follows it',
    );
    assert.equal(
      read(root, 'examples/bench/package.json'),
      bench.replace('"^0.19.0"', '"^0.20.0"').replace('"~0.7.1"', '"~0.7.2"'),
      "cad's and gears' ranges raised in their own form; flexures (not released) and @jscad/modeling left alone",
    );
    assert.equal(read(root, 'examples/bicycle/package.json'), example({ '@jscad/modeling': '^2.12.0' }));
    assert.deepEqual(release(root).released, [], 'nothing left to release');
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
  // a range the script cannot raise is refused, with nothing written
  root = make(example({ '@rulecad/cad': '>=0.18.0 <0.20.0' }));
  try {
    assert.throws(
      () => release(root, { write: true }),
      /examples\/bench\/package\.json \(devDependencies\) gives @rulecad\/cad/,
    );
    assert.match(read(root, 'packages/cad/package.json'), /"version": "0\.19\.0"/, 'no package written');
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
  // and an example's floor is checked against npm as a package's is
  root = make(example({ '@rulecad/cad': '^0.18.5' }));
  try {
    assert.deepEqual(
      unpublishedFloors(root, (n) => (n === '@rulecad/cad' ? ['0.18.0', '0.19.0'] : ['0.7.1', '0.14.1'])),
      [
        "examples/bench's devDependencies gives @rulecad/cad the range ^0.18.5, but npm has no @rulecad/cad 0.18.5: raise it to a version npm has",
      ],
    );
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test("an example workspace takes a released package's new peer range with the release that brings it, and not before (issue #1049)", () => {
  const bench = (manifold) =>
    `${JSON.stringify({ name: 'rulecad-bench', private: true, devDependencies: { '@jscad/modeling': '^2.12.0', '@rulecad/flexures': '^0.16.1', 'manifold-3d': manifold } }, null, 2)}\n`;
  const after = (manifold, notes) => {
    const root = repo({ flexures: { version: '0.16.1', notes } });
    try {
      const file = path.join(root, 'packages', 'flexures', 'package.json'),
        json = JSON.parse(fs.readFileSync(file, 'utf8'));
      json.peerDependencies = { '@jscad/modeling': '^2.12.0', 'manifold-3d': '^4.0.0' };
      fs.writeFileSync(file, `${JSON.stringify(json, null, 2)}\n`);
      fs.mkdirSync(path.join(root, 'examples', 'bench'), { recursive: true });
      fs.writeFileSync(path.join(root, 'examples', 'bench', 'package.json'), bench(manifold));
      release(root, { write: true });
      return read(root, 'examples/bench/package.json');
    } finally {
      fs.rmSync(root, { recursive: true, force: true });
    }
  };
  const notes = { 'x.md': '---\ntitle: a new manifold\nbump: minor\n---\n- change' };
  assert.equal(after('^3.5.4', {}), bench('^3.5.4'), 'flexures not released: the bench installs the one before');
  const raised = (manifold) => bench(manifold).replace('"^0.16.1"', '"^0.17.0"');
  assert.equal(after('^3.5.4', notes), raised('^4.0.0'), 'released: its range, with its version');
  assert.equal(after('^4.1.0', notes), raised('^4.1.0'), 'a range the package takes is left as it is');
});

test("the viewer's bundles are the packages its build copies into its site", () => {
  const viewer = new URL('../packages/viewer/', import.meta.url);
  const build = fs.readFileSync(new URL('scripts/build.mjs', viewer), 'utf8');
  const copied = [...new Set([...build.matchAll(/require\.resolve\('(@rulecad\/[^']+)'\)/g)].map((m) => m[1]))].sort();
  const json = JSON.parse(fs.readFileSync(new URL('package.json', viewer), 'utf8'));
  assert.deepEqual(
    [...json.bundles].sort(),
    copied,
    'packages/viewer/package.json "bundles" lists each package build.mjs copies',
  );
  for (const n of copied)
    assert.ok(json.devDependencies[n], `${n} is a devDependency of the viewer, so it is installed to copy`);
});
