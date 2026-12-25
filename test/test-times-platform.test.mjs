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

test('the run gives the report the platform it is on', () => {
  const script = fs.readFileSync(new URL('../scripts/test.mjs', import.meta.url), 'utf8');
  assert.match(script, /timesReport\(seconds, \{ quick: o\.quick, platform: process\.platform \}\)/);
});
