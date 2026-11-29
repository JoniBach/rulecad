// Three of the lint's rules have no old faults left (issue #489): no name set and never read, no empty block (an empty
// catch says in a comment inside it why the failure is safe to ignore), no object with the same key twice. So none of
// them may come back on the list of old faults (eslint-suppressions.json), where `--suppress-all` would put a new one.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const CLEARED = ['no-unused-vars', 'no-empty', 'no-dupe-keys'];

test('the list of old faults holds no unused name, empty block or repeated key', () => {
  const listed = JSON.parse(fs.readFileSync(new URL('../eslint-suppressions.json', import.meta.url), 'utf8'));
  const back = Object.entries(listed).flatMap(([file, rules]) =>
    CLEARED.filter((rule) => rule in rules).map((rule) => `${file}: ${rule}`),
  );
  assert.deepEqual(back, [], 'put these right in the code rather than list them: the lint says where each is');
});
