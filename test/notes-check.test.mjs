// scripts/notes-check.mjs (issue #459): a pull request that changes what a package ships, with no change note, fails
// CI, since no release would otherwise carry the change; the label "no change note" lets one through.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import {
  missingNotes,
  noteFaults,
  noteMoves,
  parseNameStatus,
  waitingNotes,
  HEADINGS,
  OPT_OUT,
} from '../scripts/notes-check.mjs';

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
    const note = (body) =>
      r.write('packages/fit/changes/fit-2.md', `---\ntitle: fit is 2\nbump: minor\n---\n${body}\n`);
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

// What a note's form is told: each fault of one note, from its body (and its front matter)
const faultsOf = (body, head = 'title: x\nbump: minor') =>
  noteFaults([{ status: 'A', file: 'packages/fit/changes/a.md' }], () => `---\n${head}\n---\n${body}\n`).map(
    (f) => f.fault,
  );

test('a note under a heading CONTRIBUTING.md does not name fails (#1052)', () => {
  const contributing = fs.readFileSync(new URL('../CONTRIBUTING.md', import.meta.url), 'utf8');
  const listed = contributing
    .replace(/\r\n/g, '\n')
    .match(/\nThe headings a note's entries go under are ([\s\S]*?)\n\n/)[1];
  assert.deepEqual(
    [...new Set([...listed.matchAll(/`### ([^`]+)`/g)].map((m) => m[1]))].sort(),
    [...HEADINGS].sort(),
    "CONTRIBUTING.md's headings are the ones the check takes",
  );
  assert.deepEqual(faultsOf(HEADINGS.map((h) => `### ${h}\n\n- x`).join('\n\n')), []);
  for (const heading of ['### Figures that moved', '### fixed', '## Changed', '#### Fixed', '### Already published'])
    assert.match(
      faultsOf(`### Changed\n\n- x\n\n${heading}\n\n- y`).join('\n'),
      /is not one of a note's headings/,
      heading,
    );
  // (a comment in a block of shell is no heading)
  assert.deepEqual(faultsOf('### Added\n\n- So:\n\n```sh\n# the whole tree\ncad check\n```'), []);
});

test('a note that files a removal or a deprecation under another heading fails, with a way past a false alarm (#1052)', () => {
  // Release 15's own five entries: all stood under "### Changed"
  const misfiled = [
    "- `@rulecad/robots` no longer exports `refuse` or `zeros` (#491). `refuse` was the kit's own helper.",
    '- `need` is no longer exported by `@rulecad/flexures`: it is a helper of its own modules.',
    '- `nodeHost` is no longer exported by `@rulecad/cad/host`: import it from `@rulecad/cad/host-node`.',
    '- `configError` is no longer exported by `@rulecad/cad/workspace`.\n  `VIEW` is no longer exported by `@rulecad/cad/links`.',
    '- `mul`, `inv` and `turn` from `@rulecad/model-link` itself are marked\n  deprecated: the main entry still gives them.',
    // and the other ways of saying it
    '- The `--old` option is gone.',
    '- The field `last` has been removed from each case.',
    '- Removed the `cad old` command.',
    '- Deprecated: `beam`, for `member`.',
  ];
  for (const entry of misfiled) {
    for (const heading of ['Changed', 'Fixed', 'Added']) {
      const said = faultsOf(`### ${heading}\n\n- y\n${entry}`);
      assert.equal(said.length, 1, `${heading}: ${entry}`);
      assert.match(said[0], /"### Removed"/);
      assert.match(said[0], /"### Deprecated"/);
      assert.match(said[0], /removals: checked/, 'the way past a false alarm is said');
    }
    assert.equal(faultsOf(entry).length, 1, 'lines before any heading go under Changed');
    for (const heading of ['Removed', 'Deprecated']) assert.deepEqual(faultsOf(`### ${heading}\n\n${entry}`), []);
    assert.deepEqual(faultsOf(`### Changed\n\n${entry}`, 'title: x\nremovals: checked'), []);
  }
  assert.match(faultsOf('- x', 'title: x\nremovals: none').join(), /"removals: checked" is all it can say/);
  // What speaks of something else going passes
  for (const entry of [
    '- A file in `.cache/` (the overlaps, the links) is not removed.',
    '- `cad kit` removed a folder elsewhere, and its old files went too.',
    '- The warning that the push lands where there is no frame is gone.',
    '- `cad plates` names each part. The names nobody read are gone.',
  ])
    assert.deepEqual(faultsOf(`### Fixed\n\n${entry}`), [], entry);
});

test('a note with a removal is a minor, and one with a heading and no entry fails (#1052)', () => {
  for (const head of ['title: x\nbump: patch', 'title: x'])
    assert.match(faultsOf('### Removed\n\n- `a` is gone', head).join(), /a removal is a minor \(STABILITY\.md\)/, head);
  assert.deepEqual(faultsOf('### Deprecated\n\n- `a` will go: use `b`', 'title: x\nbump: patch'), []);
  assert.match(faultsOf('### Fixed').join(), /has no entry/);
  assert.match(faultsOf('### Changed\n\n### Fixed').join(), /has no entry/);
});

test('a name that works for one more release is a deprecation, in an entry or its upgrading paragraph (#1052)', () => {
  for (const body of [
    '- `foo` is now `bar`. The old name works for one release.',
    '- `foo` is now `bar`.\n\nUpgrading: write `bar`; `foo` still works for one more release.',
    '- `foo` is now `bar`, and the main entry gives one more release of it.',
    '- `fit` keeps `a` for one minor.',
    '- **Removed** `foo`.',
    '- We removed `foo`.',
    '- `foo` no longer exists.',
    '- `foo` is no longer available.',
  ]) {
    const said = faultsOf(`### Changed\n\n${body}`);
    assert.equal(said.length, 1, `${body}: ${said.join('\n')}`);
    assert.match(said[0], /"### Deprecated"/);
    assert.deepEqual(faultsOf(`### Deprecated\n\n${body}`), []);
  }
  // (an upgrading paragraph is read for that alone: it may speak of what an upgrade clears away)
  assert.deepEqual(faultsOf('### Changed\n\n- x\n\nUpgrading: nothing to do. Old files in `.cache/` are removed.'), []);
});

test('a heading the release would misread, in a block of code or slipped in its writing, fails (#1052)', () => {
  for (const line of ['### run it', '## the whole tree'])
    assert.match(
      faultsOf(`### Added\n\n- So:\n\n\`\`\`sh\n${line}\ncad check\n\`\`\``).join(),
      /in a block of code.*indent the block/,
      line,
    );
  assert.deepEqual(
    faultsOf('### Added\n\n- So:\n\n  ```sh\n  ### run it\n  cad check\n  ```'),
    [],
    'indented, it is read as code',
  );
  for (const line of ['###Removed', ' ### Removed', '  ## Fixed', '##Fixed'])
    assert.match(faultsOf(`### Changed\n\n- x\n\n${line}\n\n- y`).join(), /is not one of a note's headings/, line);
  assert.deepEqual(faultsOf('- x\n  #1052 asked for it\n#1098 too'), [], "an issue's number is no heading");
});

test('a change note whose name is not plain ASCII is found (#1052)', () => {
  const r = repo();
  try {
    r.write('packages/fit/fit.mjs', 'export const fit = 2;\n');
    r.write('packages/fit/changes/caf\u00e9.md', '---\ntitle: fit is 2\n---\n### Changed\n\n- 2\n');
    r.commit();
    const out = check(r.root);
    assert.equal(out.status, 0, out.stderr);
  } finally {
    fs.rmSync(r.root, { recursive: true, force: true });
  }
});

test('an upgrading line in a form the release does not know fails, with the form to use (#1098)', () => {
  const closed = (line) => faultsOf(`### Changed\n\n- x\n\n### Fixed\n\n- y\n\n${line}`);
  for (const line of [
    '*Upgrading:* give it a 2.',
    '_Upgrading:_ give it a 2.',
    'To upgrade: give it a 2.',
    '**To upgrade:** give it a 2.',
    'Upgrade: give it a 2.',
    'upgrading: give it a 2.',
    'If you upgrade: give it a 2.',
    '- To upgrade: give it a 2.',
    '- *Upgrading:* give it a 2.',
    '#### Upgrading\n\nGive it a 2.',
    '### Upgrading\n\nGive it a 2.',
  ]) {
    const said = closed(line);
    assert.equal(said.length, 1, `${line}: ${said.join('\n')}`);
    assert.match(said[0], /a paragraph of its own that begins "Upgrading:"/, line);
  }
  assert.match(faultsOf('- x\nUpgrading: give it a 2.').join(), /a blank line above it/, 'run on from an entry');
  assert.match(closed('Upgrading: give it a 2.\n\nUpgrading: and a 3.').join(), /two upgrading paragraphs in a row/);
  // The forms the release knows, and words that only speak of upgrading, pass
  for (const line of [
    'Upgrading: give it a 2.\nThen build it again.',
    '**Upgrading:** give it a 2.',
    '- Upgrading: give it a 2.',
    'For someone upgrading: give it a 2.',
    '- Upgrading a workspace keeps its notes.',
    '- A project is checked after\n  upgrading, as it was.',
  ])
    assert.deepEqual(closed(line), [], line);
});

test('the check says, without failing, which heading the release moves an upgrading paragraph to (#1098)', () => {
  const body = '### Changed\n\n- x\n\n### Fixed\n\n- y\n\nUpgrading: give fit a 2.';
  const at = (text) => noteMoves([{ status: 'A', file: 'packages/fit/changes/a.md' }], () => text);
  assert.deepEqual(at(body), [
    { file: 'packages/fit/changes/a.md', text: '"Upgrading: give fit a 2."', from: 'Fixed', to: 'Changed' },
  ]);
  assert.deepEqual(at('### Changed\n\n- x\n\nUpgrading: give fit a 2.\n\n### Fixed\n\n- y'), [], 'nothing to move');
  assert.deepEqual(at('---\nbump: major\n---\n- x'), [], 'one it cannot read is a fault, not a move');
  const r = repo();
  try {
    r.write('packages/fit/fit.mjs', 'export const fit = 2;\n');
    r.write('packages/fit/changes/fit-2.md', `---\ntitle: fit is 2\n---\n${body}\n`);
    r.commit();
    const out = check(r.root);
    assert.equal(out.status, 0, out.stderr);
    assert.match(out.stdout, /fit-2\.md: .*"Upgrading: give fit a 2\." from "### Fixed" to .*"### Changed"/);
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
