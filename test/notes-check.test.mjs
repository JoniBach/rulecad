// scripts/notes-check.mjs (issue #459): a pull request that changes what a package ships, with no change note, fails
// CI, since no release would otherwise carry the change; the label "no change note" lets one through.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { missingNotes, noteFaults, parseNameStatus, waitingNotes, OPT_OUT } from '../scripts/notes-check.mjs';

const script = fileURLToPath(new URL('../scripts/notes-check.mjs', import.meta.url));
const FIT = { name: '@rulecad/fit', version: '0.5.2', files: ['fit.mjs', 'fit.d.mts', 'README.md', 'LICENSE'] };

// A repository with packages/fit on main, and a branch to change
function repo() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'rulecad-notes-check-'));
  const git = (...a) =>
    execFileSync('git', a, { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
  const write = (f, text) => {
    fs.mkdirSync(path.dirname(path.join(root, f)), { recursive: true });
    fs.writeFileSync(path.join(root, f), text);
  };
  git('init', '-q', '-b', 'main');
  git('config', 'user.email', 'test@example.com');
  git('config', 'user.name', 'test');
  git('config', 'commit.gpgsign', 'false');
  write('packages/fit/package.json', `${JSON.stringify(FIT, null, 2)}\n`);
  write('packages/fit/fit.mjs', 'export const fit = 1;\n');
  write('packages/fit/README.md', '# fit\n');
  write('packages/fit/test/fit.test.mjs', '// a test\n');
  write('packages/fit/changes/README.md', 'Change notes. See CONTRIBUTING.md.\n');
  write('docs/guide.md', '# guide\n');
  git('add', '-A');
  git('commit', '-qm', 'main');
  git('checkout', '-qb', 'change');
  const commit = () => {
    git('add', '-A');
    git('commit', '-qm', 'change', '--allow-empty');
  };
  return { root, git, write, commit };
}
const check = (root, ...args) =>
  spawnSync(process.execPath, [script, '--root', root, '--base', 'main', ...args], {
    encoding: 'utf8',
    env: { ...process.env, GITHUB_ACTIONS: '' },
  });

test('a pull request that changes packages/fit/fit.mjs with no change note fails, naming the package, the file and the label', () => {
  const r = repo();
  try {
    r.write('packages/fit/fit.mjs', 'export const fit = 2;\n');
    r.commit();
    const out = check(r.root);
    assert.equal(out.status, 1, out.stdout);
    assert.match(out.stderr, /@rulecad\/fit ships fit\.mjs, which this pull request changes/);
    assert.match(out.stderr, /packages\/fit\/changes\//);
    assert.match(out.stderr, /"no change note"/);
    // labelled, it passes
    assert.equal(check(r.root, '--labels', `documentation,${OPT_OUT}`).status, 0);
    assert.equal(check(r.root, '--labels', 'documentation').status, 1, 'another label does not let it through');
    // with a note, it passes
    r.write('packages/fit/changes/fit-2.md', '---\ntitle: fit is 2\n---\n### Changed\n\n- 2\n');
    r.commit();
    const noted = check(r.root);
    assert.equal(noted.status, 0, noted.stderr);
  } finally {
    fs.rmSync(r.root, { recursive: true, force: true });
  }
});

test('changes nobody installs pass without a note: tests, files outside the packages, the changes folder README', () => {
  const r = repo();
  try {
    r.write('packages/fit/test/fit.test.mjs', '// another test\n');
    r.write('docs/guide.md', '# a better guide\n');
    r.write('packages/fit/changes/README.md', 'Change notes, for the next release. See CONTRIBUTING.md.\n');
    r.commit();
    const out = check(r.root);
    assert.equal(out.status, 0, out.stderr);
  } finally {
    fs.rmSync(r.root, { recursive: true, force: true });
  }
});

test('a shipped README changed, or a shipped file deleted, needs a note; a release (the version changed) does not', () => {
  for (const change of [
    (r) => r.write('packages/fit/README.md', '# fit, better\n'),
    (r) => r.git('rm', '-q', 'packages/fit/fit.mjs'),
    (r) => r.git('mv', 'packages/fit/fit.mjs', 'packages/fit/old.mjs'),
  ]) {
    const r = repo();
    try {
      change(r);
      r.commit();
      assert.equal(check(r.root).status, 1);
      // the same change in a release, which raised the version and removed the notes
      r.write('packages/fit/package.json', `${JSON.stringify({ ...FIT, version: '0.5.3' }, null, 2)}\n`);
      r.commit();
      assert.equal(check(r.root).status, 0, 'a release needs no note');
    } finally {
      fs.rmSync(r.root, { recursive: true, force: true });
    }
  }
});

test('missingNotes reads renames at both ends, and a package that is new or removed needs no note', () => {
  assert.deepEqual(parseNameStatus('M\tpackages/fit/fit.mjs\nR087\tpackages/fit/a.mjs\tpackages/fit/b.mjs\n'), [
    { status: 'M', file: 'packages/fit/fit.mjs' },
    { status: 'D', file: 'packages/fit/a.mjs' },
    { status: 'A', file: 'packages/fit/b.mjs' },
  ]);
  const json = JSON.stringify(FIT);
  const changes = [{ status: 'M', file: 'packages/fit/fit.mjs' }];
  assert.deepEqual(
    missingNotes(
      changes,
      () => json,
      () => json,
    ),
    [{ dir: 'fit', name: '@rulecad/fit', files: ['fit.mjs'] }],
  );
  assert.deepEqual(
    missingNotes(
      changes,
      () => json,
      () => null,
    ),
    [],
    'new',
  );
  assert.deepEqual(
    missingNotes(
      changes,
      () => null,
      () => json,
    ),
    [],
    'removed',
  );
  // a note that was deleted is not one added
  assert.equal(
    missingNotes(
      [...changes, { status: 'D', file: 'packages/fit/changes/old.md' }],
      () => json,
      () => json,
    ).length,
    1,
  );
});

test('--waiting lists the notes waiting for the next release, as a warning, and never fails', () => {
  const r = repo();
  try {
    assert.deepEqual(waitingNotes(r.root), []);
    r.write('packages/fit/changes/one.md', '---\ntitle: one\n---\n- one\n');
    assert.deepEqual(waitingNotes(r.root), ['packages/fit/changes/one.md']);
    const out = spawnSync(process.execPath, [script, '--root', r.root, '--waiting'], {
      encoding: 'utf8',
      env: { ...process.env, GITHUB_ACTIONS: 'true' },
    });
    assert.equal(out.status, 0);
    assert.match(
      out.stdout,
      /^::warning title=Change notes waiting::1 change note still waiting.*packages\/fit\/changes\/one\.md/,
    );
  } finally {
    fs.rmSync(r.root, { recursive: true, force: true });
  }
});

test('a note whose upgrading paragraph the release could not place fails, naming the note and the paragraph (#1007)', () => {
  const r = repo();
  try {
    r.write('packages/fit/fit.mjs', 'export const fit = 2;\n');
    const note = (body) => r.write('packages/fit/changes/fit-2.md', `---\ntitle: fit is 2\n---\n${body}\n`);
    note('### Changed\n\n- fit refuses 1\n\n### Removed\n\n- `loose`\n\nUpgrading: give fit a 2.');
    r.commit();
    const out = check(r.root);
    assert.equal(out.status, 1, out.stdout);
    assert.match(out.stderr, /packages\/fit\/changes\/fit-2\.md: "Upgrading: give fit a 2\." closes a note/);
    assert.match(out.stderr, /"### Changed" and "### Removed"/);
    assert.match(out.stderr, /CONTRIBUTING\.md, Releasing/);
    assert.equal(check(r.root, '--labels', OPT_OUT).status, 1, 'the label excuses a missing note, not a faulty one');
    // one under each, and it passes
    note(
      '### Changed\n\n- fit refuses 1\n\nUpgrading: give fit a 2.\n\n### Removed\n\n- `loose`\n\nUpgrading: use fit.',
    );
    r.commit();
    const placed = check(r.root);
    assert.equal(placed.status, 0, placed.stderr);
    // a note the release cannot read at all is said here too, not first at the release
    const at = (text) => noteFaults([{ status: 'A', file: 'packages/fit/changes/a.md' }], () => text);
    assert.match(at('---\nbump: major\n---\n- x')[0].fault, /bump is patch or minor/);
    assert.match(at('---\ntitle: x\n---\n')[0].fault, /no entries/);
    // a note taken away, a README and a file outside the changes folder are not read
    for (const [status, file] of [
      ['D', 'packages/fit/changes/a.md'],
      ['M', 'packages/fit/changes/README.md'],
      ['M', 'packages/fit/README.md'],
    ])
      assert.deepEqual(
        noteFaults([{ status, file }], () => 'Upgrading: x'),
        [],
      );
  } finally {
    fs.rmSync(r.root, { recursive: true, force: true });
  }
});

// The YAML read as text, as test/workflows.test.mjs reads it
const workflow = (name) =>
  fs.readFileSync(new URL(`../.github/workflows/${name}`, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const job = (text, name) => {
  const start = text.indexOf(`\n  ${name}:\n`);
  if (start < 0) return null;
  const rest = text.slice(start + 1);
  const end = rest.slice(1).search(/\n {2}[a-z][\w-]*:\n/);
  return end < 0 ? rest : rest.slice(0, end + 1);
};

test("the test workflow's change-notes job checks a pull request's own changes, and the tests check needs it", () => {
  const text = workflow('test.yml');
  const notes = job(text, 'change-notes');
  assert.ok(notes, 'test.yml has a change-notes job');
  assert.match(notes, /fetch-depth:\s*2/, "the merge commit's first parent, the branch it goes into, is at hand");
  assert.match(notes, /node scripts\/notes-check\.mjs --base HEAD\^1/);
  assert.match(notes, /pull-requests:\s*read/, 'it reads the labels when it runs, so a re-run sees a new label');
  assert.match(notes, /--labels/);
  assert.match(job(text, 'tests'), /needs:\s*\[[^\]]*change-notes/, 'the one required check fails with it');
  const publish = workflow('publish.yml');
  assert.match(job(publish, 'plan'), /node scripts\/notes-check\.mjs --waiting/, 'the publish run warns of notes left');
});

test("the base branch's own commits since the branch was made are not read as the pull request's changes", () => {
  const r = repo();
  try {
    r.git('checkout', '-q', 'main');
    r.write('packages/fit/fit.mjs', 'export const fit = 3;\n');
    r.write('packages/fit/changes/fit-3.md', '---\ntitle: fit is 3\n---\n- 3\n');
    r.commit();
    r.git('checkout', '-q', 'change');
    r.write('docs/guide.md', '# guide, again\n');
    r.commit();
    const out = check(r.root);
    assert.equal(out.status, 0, out.stderr);
  } finally {
    fs.rmSync(r.root, { recursive: true, force: true });
  }
});
