// The packages' CHANGELOGs read by version (scripts/changelog.mjs, issue #464): a version's section for its GitHub
// Release, the newest for the docs site's "What's new" page, and the sections of versions npm never had folded into
// the next version it has. The last test holds every CHANGELOG in the repository to the shape these read.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { fold, newest, sectionFor, sections } from '../scripts/changelog.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));

const LOG = `# Changelog: @rulecad/x

Where it stands.

## 0.3.8: robust limits

### Added

- robust limits

## 0.3.7: tool radius

### Added

- a tool radius

### Fixed

- a crash

## 0.3.6: fewer triangles

- fewer triangles

## 0.3.5: problems from a part

### Fixed

- a part's problem
`;

test("a CHANGELOG's sections: each version with its title and entries, up to the next heading", () => {
  const s = sections(LOG);
  assert.deepEqual(
    s.map((x) => [x.version, x.title]),
    [
      ['0.3.8', 'robust limits'],
      ['0.3.7', 'tool radius'],
      ['0.3.6', 'fewer triangles'],
      ['0.3.5', 'problems from a part'],
    ],
  );
  assert.equal(sectionFor(LOG, '0.3.6'), '## 0.3.6: fewer triangles\n\n- fewer triangles');
  assert.equal(sectionFor(LOG, '0.3.4'), null);
  assert.equal(newest(LOG)?.version, '0.3.8');
  assert.equal(newest('# Changelog\n\nNothing yet.\n'), null);
  // an old "## Unreleased" heading is not part of the version below it
  assert.equal(sectionFor('## Unreleased\n\n- soon\n\n## 0.1.0\n\n- one\n', '0.1.0'), '## 0.1.0\n\n- one');
  assert.equal(sectionFor('## 0.1.1\n\n- two\n\n## Unreleased\n\n- soon\n', '0.1.1'), '## 0.1.1\n\n- two');
});

test('a version npm never had is folded into the next one it has, under the same headings, with a line saying so', () => {
  const { text, folded } = fold(LOG, ['0.3.6', '0.3.8']);
  assert.deepEqual(folded, [
    { from: '0.3.7', into: '0.3.8' },
    { from: '0.3.5', into: '0.3.6' },
  ]);
  assert.deepEqual(
    sections(text).map((s) => s.version),
    ['0.3.8', '0.3.6'],
  );
  assert.ok(text.startsWith('# Changelog: @rulecad/x\n\nWhere it stands.\n\n## 0.3.8'), 'the opening is kept');
  assert.equal(
    sectionFor(text, '0.3.8'),
    '## 0.3.8: robust limits; tool radius\n\n0.3.7 was never published to npm: its changes first went out in 0.3.8, and are listed here with its own.\n\n### Added\n\n- robust limits\n\n- a tool radius\n\n### Fixed\n\n- a crash',
  );
  // a section's lines before any heading go under ### Changed, as the release reads a note's
  assert.match(sectionFor(text, '0.3.6') ?? '', /### Changed\n\n- fewer triangles\n\n### Fixed\n\n- a part's problem$/);
  // folding again changes nothing
  assert.deepEqual(fold(text, ['0.3.6', '0.3.8']), { text, folded: [] });
});

test('a fold keeps what it cannot place: a section newer than npm, and refuses an unknown heading', () => {
  // 0.3.8 is still being published: nothing later is on npm, so it stays; 0.3.7 goes into 0.3.8 only once 0.3.8 is out
  const kept = fold(LOG, ['0.3.5', '0.3.6']);
  assert.deepEqual(kept.folded, []);
  assert.equal(kept.text, LOG);
  // two versions folded into one later version: one line names them both, oldest first
  const both = fold(LOG, ['0.3.8']);
  const lines = both.text.split('\n'),
    heading = lines.indexOf('## 0.3.8: robust limits; problems from a part; fewer triangles; tool radius');
  assert.ok(heading >= 0, both.text);
  assert.match(lines[heading + 2], /^0\.3\.5, 0\.3\.6 and 0\.3\.7 were never published to npm: /, 'under its heading');
  assert.match(lines[heading + 2], /first went out in 0\.3\.8/);
  // a later version with no section of its own gets one
  const made = fold(LOG, ['0.3.6', '0.3.9']);
  assert.deepEqual(
    sections(made.text).map((s) => s.version),
    ['0.3.9', '0.3.6'],
  );
  assert.match(made.text, /^## 0\.3\.9: tool radius; robust limits\n\n0\.3\.7 and 0\.3\.8 were never published/m);
  assert.throws(() => fold(`${LOG}\n## Unreleased\n\n- soon\n`, ['0.3.8']), /"## Unreleased" sits among them/);
});

test("every package has a CHANGELOG that opens with where it stands, and no version's section twice", () => {
  const dirs = fs.readdirSync(`${ROOT}packages`).filter((d) => fs.existsSync(`${ROOT}packages/${d}/package.json`));
  assert.ok(dirs.length >= 21, `found the packages (${dirs.length})`);
  for (const d of dirs) {
    const file = `${ROOT}packages/${d}/CHANGELOG.md`;
    assert.ok(
      fs.existsSync(file),
      `packages/${d} has no CHANGELOG.md: add one, opening with a few words on where the package stands`,
    );
    const text = fs.readFileSync(file, 'utf8');
    const s = sections(text);
    assert.ok(s.length, `packages/${d}/CHANGELOG.md has no section for a version: write one for the version on npm`);
    const opening = text
      .slice(0, s[0].start)
      .replace(/^# .*\n/, '')
      .trim();
    assert.ok(
      opening.length > 40,
      `packages/${d}/CHANGELOG.md has no opening: say what the package is and where it stands before its first version`,
    );
    const versions = s.map((x) => x.version);
    assert.equal(new Set(versions).size, versions.length, `packages/${d}/CHANGELOG.md names a version twice`);
  }
});
