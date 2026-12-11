// The rule sets the repository's own examples carry (examples/*/rules/*.json) held to what the published sets are held
// to: every value says what it is, how far to trust it, where it comes from and when it was checked, and cad rules
// check's own checks pass. A newcomer's first run in an example is cad rules check, so a set an example generates (the
// thin-picro module's pins, read from its KiCad board) must pass it as well as the sets in this package (issue #443).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

import { checkRuleSet } from '@rulecad/variables';

const examples = fileURLToPath(new URL('../../../examples/', import.meta.url));
const vocabulary = JSON.parse(fs.readFileSync(new URL('../vocabulary.json', import.meta.url), 'utf8'));
const KINDS = ['measured', 'spec', 'community', 'default', 'derived', 'estimate']; // as test.mjs holds the published sets

const sets = fs
  .readdirSync(examples)
  .filter((e) => fs.existsSync(`${examples}${e}/rules`))
  .flatMap((e) =>
    fs
      .readdirSync(`${examples}${e}/rules`)
      .filter((f) => f.endsWith('.json'))
      .map((f) => ({
        file: `examples/${e}/rules/${f}`,
        name: f.replace(/\.json$/, ''),
        set: JSON.parse(fs.readFileSync(`${examples}${e}/rules/${f}`, 'utf8')),
      })),
  );

/** What is wrong with one rule set as cad rules check and the published sets' test see it: a list of messages */
function exampleSetFaults({ file, name, set }) {
  const out = [];
  if (set.name !== name) out.push(`${file}: its "name" (${set.name}) is not its file's (${name})`);
  if (!Object.keys(set.rules || {}).length) out.push(`${file} has no rules`);
  for (const [rule, r] of Object.entries(set.rules || {})) {
    const at = `${file}: ${rule}`;
    if (!KINDS.includes(r.kind)) out.push(`${at}: kind "${r.kind}" is not one of ${KINDS.join(', ')}`);
    if (typeof r.source !== 'string' || !r.source) out.push(`${at} has no source`);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(String(r.checked))) out.push(`${at}: checked (${r.checked}) is not a date`);
  }
  for (const f of checkRuleSet(set, vocabulary)) out.push(`${file}: ${f.text ?? f.message ?? JSON.stringify(f)}`);
  return out;
}

test('the examples carry rule sets to check (thin-picro and bench at least)', () => {
  const files = sets.map((s) => s.file);
  assert.ok(files.includes('examples/thin-picro/rules/thin_picro_pins.json'), files.join(', '));
  assert.ok(
    files.some((f) => f.startsWith('examples/bench/rules/')),
    files.join(', '),
  );
});

test("every example's rule set passes cad rules check's checks", () => {
  assert.deepEqual(sets.flatMap(exampleSetFaults), []);
});

test('a generated set with an unknown kind and no checked date fails (the thin-picro pins as the review found them)', () => {
  const pins = sets.find((s) => s.file.endsWith('thin_picro_pins.json'));
  const old = structuredClone(pins);
  for (const r of Object.values(old.set.rules)) {
    r.kind = 'design';
    delete r.checked;
  }
  const faults = exampleSetFaults(old);
  assert.ok(
    faults.some((f) => /kind "design" is not one of/.test(f)),
    faults.join('\n'),
  );
  assert.ok(
    faults.some((f) => /checked \(undefined\) is not a date/.test(f)),
    faults.join('\n'),
  );
});

// (0.7.1's files were flagged by an engineer's review; 0.7.2 is the first board finished for the fab. The pins do not
// change with the copper, so a later release need not regenerate them, but they never name one not yet made.)
test('the thin-picro pins name a module release from 0.7.2 on, no later than the module itself', () => {
  const pins = sets.find((s) => s.file.endsWith('thin_picro_pins.json'));
  const current = JSON.parse(
    fs.readFileSync(`${examples}thin-picro/projects/thin-picro/objects/module.json`, 'utf8'),
  ).version;
  const parts = (v) => v.split('.').map(Number);
  const cmp = (a, b) => parts(a).reduce((d, n, i) => d || n - parts(b)[i], 0);
  for (const [rule, r] of Object.entries(pins.set.rules)) {
    const named = r.source.match(/^thin-picro\/module@(\d+\.\d+\.\d+),/)?.[1];
    assert.ok(named, `${rule}: its source names the module's release (${r.source})`);
    assert.ok(
      cmp(named, '0.7.2') >= 0 && cmp(named, current) <= 0,
      `${rule}: module@${named}, not 0.7.2 to ${current}`,
    );
  }
});
