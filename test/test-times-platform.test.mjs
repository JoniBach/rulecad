// The warning that a quick test file has grown slow (scripts/test.mjs) comes from Linux alone. A pull request runs the
// quick files on macOS and Windows too (issue #655), whose runners are slower, and a file put in the table because it was
// slow only there would no longer run there on a pull request. The table's minutes are Linux's.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { timesReport } from '../scripts/test.mjs';

test('a quick file slow on macOS or Windows alone is listed with its time, not warned of', () => {
  const seconds = { 'a.test.mjs': 45 };
  const linux = timesReport(seconds, { quick: true, platform: 'linux' }, {});
  assert.equal(linux.warnings.length, 1);
  for (const platform of ['darwin', 'win32']) {
    const r = timesReport(seconds, { quick: true, platform }, {});
    assert.deepEqual(r.warnings, [], platform);
    assert.equal(r.summary, linux.summary, `${platform}: the run's summary still lists the file`);
  }
});

// The other warning, of a file in the table that took far longer than its time there (issue #814), is given on every
// platform: it names only files the table already holds, which run on macOS and Windows on main alone either way, and
// it never says to add a file to the table.
test('a file of the table grown slow is warned of on every platform, and a quick one beside it on Linux alone', () => {
  const minutes = { 'listed.test.mjs': 1 };
  const seconds = { 'listed.test.mjs': 4 * 60, 'a.test.mjs': 45 };
  for (const platform of ['linux', 'darwin', 'win32'])
    for (const quick of [true, false]) {
      const { warnings } = timesReport(seconds, { quick, platform }, minutes);
      const grown = warnings.filter((w) => w.startsWith('listed.test.mjs took 4.0 minutes, more than '));
      assert.equal(grown.length, 1, `${platform}: ${warnings.join('\n')}`);
      assert.doesNotMatch(grown[0], /add it to MINUTES/, platform);
      const added = warnings.filter((w) => /add it to MINUTES/.test(w));
      assert.deepEqual(
        added.map((w) => w.split(' ')[0]),
        quick && platform === 'linux' ? ['a.test.mjs'] : [],
        `${platform}, ${quick ? 'the quick files' : 'a part'}: only the Linux quick job says to add a file`,
      );
      assert.equal(warnings.length, grown.length + added.length, platform);
    }
  // A report not told its platform counts as Linux's, whatever machine works it out
  assert.deepEqual(
    timesReport(seconds, { quick: true }, minutes),
    timesReport(seconds, { quick: true, platform: 'linux' }, minutes),
  );
});

test('the run gives the report the platform it is on', () => {
  const script = fs.readFileSync(new URL('../scripts/test.mjs', import.meta.url), 'utf8');
  const given = script.match(/timesReport\(seconds, \{([^}]*)\}\)/);
  assert.ok(given, 'the run calls timesReport with its options written out');
  assert.match(given[1], /\bquick: o\.quick,/);
  assert.match(given[1], /\bplatform: process\.platform\b/);
});
