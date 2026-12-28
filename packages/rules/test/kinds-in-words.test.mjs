// The six kinds, in words (issue #550). `kind` says how far to trust a figure, and the sets use `derived` for two
// things: a figure worked out from others (a Poisson's ratio from a sheet's two moduli, a printed slot from its nuts
// and the printer's rules) and one read off someone else's model. The README, CONTRIBUTING.md and the front page's
// trust note said only the second, and an earlier list left out measured, the most trusted. This holds each of the
// three to all six kinds, in order of trust, and to both meanings of derived.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../../../', import.meta.url));
const text = (file) => fs.readFileSync(root + file, 'utf8').replace(/\r\n/g, '\n');
const KINDS = ['measured', 'spec', 'community', 'default', 'derived', 'estimate']; // most to least trusted
// Both meanings, however the lines break and whichever apostrophe is written
const BOTH = /worked\s+out\s+from\s+other\s+figures,\s+or\s+read\s+off\s+someone\s+else[’']s\s+model/i;

test('the rules README gives the six kinds in one list, most trusted first, and both meanings of derived', () => {
  const readme = text('packages/rules/README.md'),
    from = readme.indexOf('**How far to trust a value.**');
  assert.ok(from > 0, 'the README has "How far to trust a value"');
  const list = readme.slice(from).split('\n\n')[1],
    named = [...list.matchAll(/^- \*\*([a-z]+)\*\*:/gm)].map((m) => m[1]);
  assert.deepEqual(named, KINDS);
  const derived = list.split(/^- /m).find((item) => item.startsWith('**derived**'));
  assert.match(derived, BOTH);
});

test('CONTRIBUTING.md and the trust note say the same of derived', () => {
  const contributing = text('CONTRIBUTING.md'),
    kinds = contributing.slice(contributing.indexOf('Kinds, from most to least trusted'));
  assert.deepEqual(
    [...kinds.split('\n\n')[0].matchAll(/`([a-z]+)`(?= \(|\.)/g)].map((m) => m[1]),
    KINDS,
    'CONTRIBUTING.md names the six in order',
  );
  assert.match(kinds.split('\n\n')[0], BOTH);
  const row = text('README.md')
    .split('\n')
    .find((line) => line.startsWith('| derived |'));
  assert.ok(row, "the front page's trust note has a row for derived");
  assert.match(row, BOTH);
});

test('the sets do use derived for a figure worked out from others', () => {
  const dir = root + 'packages/rules/';
  const derived = fs
    .readdirSync(dir)
    .filter((f) => f.endsWith('.json') && !['package.json', 'vocabulary.json'].includes(f))
    .flatMap((f) => Object.values(JSON.parse(fs.readFileSync(dir + f, 'utf8')).rules ?? {}))
    .filter((r) => r.kind === 'derived');
  assert.ok(
    derived.some((r) => /worked out/i.test(`${r.rule} ${r.source}`)),
    'one worked out from other figures',
  );
});
