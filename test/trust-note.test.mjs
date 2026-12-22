// The front README and the bench's README say how many of the kit's figures were measured and how many are
// predicted, in figures this keeps current (issue #434): the "How far to trust the numbers" blocks must be what
// scripts/trust-note.mjs makes from the rule sets' kinds and the bench's ledgers, the bench must not call itself
// printed before its ledger holds a reading, and a waiting test piece is marked printed only with a photograph.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  census,
  frontNote,
  benchNote,
  benchWording,
  noteIn,
  withNote,
  stale,
  ruleKinds,
  projectFaults,
  PIECES,
  TARGETS,
} from '../scripts/trust-note.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const readme = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

test("the front README's trust note is the census of the rule sets and the ledgers", () => {
  assert.equal(noteIn(readme(TARGETS.front)), frontNote(), 'stale: run node scripts/trust-note.mjs');
});

test("the bench README's trust note is the census of its ledgers", () => {
  assert.equal(noteIn(readme(TARGETS.bench)), benchNote(), 'stale: run node scripts/trust-note.mjs');
});

test('nothing is stale: the notes, the bench’s descriptions and the table of printed pieces', () => {
  assert.deepEqual(stale(), []);
});

test('the census counts every kind the rule sets use, and the figures add up', () => {
  const c = census();
  const { counts, total } = c.rules;
  assert.equal(
    Object.values(counts).reduce((a, b) => a + b, 0),
    total,
  );
  assert.ok(total > 4000, `${total} figures: the rule sets were not all read`);
  assert.ok(counts.measured < total / 10, 'most figures are predictions: the note says so');
  assert.equal(c.bench.predicted.length, 9);
  assert.ok(c.measure.rows.length >= 47);
});

test('the front README has a row for every waiting test piece', () => {
  const text = readme(TARGETS.front);
  for (const p of PIECES) assert.match(text, new RegExp(`/issues/${p.issue}\\)`), `no row for #${p.issue}`);
});

// A small repository of its own, to see the check fail where it should
function fixture() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'trust-note-'));
  const put = (rel, text) => {
    fs.mkdirSync(path.dirname(path.join(dir, rel)), { recursive: true });
    fs.writeFileSync(path.join(dir, rel), typeof text === 'string' ? text : JSON.stringify(text, null, 2));
  };
  const rule = (kind) => ({ value: 1, kind, source: 'x', checked: '2026-12-22' });
  put('packages/rules/a.json', { rules: { a: rule('spec'), b: rule('estimate') } });
  put('packages/rules/b.json', {
    rules: { c: rule('measured') },
    variants: { v: { kind: 'community', values: {}, rules: { w: rule('derived') } } },
  });
  put('packages/rules/package.json', { name: 'x' });
  put('packages/rules/vocabulary.json', { words: {} });
  put('examples/bench/results.json', {
    predicted: { _doc: '', 'lever-bar': { down: 1 }, bracket: { down: 2 } },
    measured: { 'lever-bar': [[], [], []], bracket: [[], [], []] },
  });
  put('examples/bench/projects/flexures/results.json', {
    predicted: { _doc: '', leaf: {} },
    measured: { leaf: { readings: [], failure: { travel_mm: null, angle_deg: null } } },
  });
  put(
    'examples/bench/projects/benchmarks/MEASURE.md',
    '| # | What | How | The kit assumes | Measured |\n|---|---|---|---|---|\n| 1 | a | b | c | |\n| 2 | a | b | c | 5 mm |\n',
  );
  put('examples/bench/package.json', { description: 'Test blocks, to be printed and load-tested.' });
  put('examples/bench/projects/bench/project.json', { description: 'Test blocks, to be printed and load-tested.' });
  const markers = (body) =>
    `<!-- trust: written by node scripts/trust-note.mjs from the rule sets and the bench ledgers; do not edit by hand -->\n${body}\n<!-- /trust -->\n`;
  const rows = PIECES.map((p) => `| piece | [#${p.issue}](https://x/issues/${p.issue}) | it | Not yet printed | — |`);
  put(
    'README.md',
    `# x\n\n${markers('')}\n### Printed and measured\n\n| a | b | c | d | e |\n|---|---|---|---|---|\n${rows.join('\n')}\n`,
  );
  put('examples/bench/README.md', `# The benches\n\nTest blocks, to be printed and load-tested.\n\n${markers('')}`);
  const c = census(dir);
  for (const [k, rel] of Object.entries(TARGETS))
    put(rel, withNote(fs.readFileSync(path.join(dir, rel), 'utf8'), k === 'front' ? frontNote(c) : benchNote(c)));
  return { dir, put, read: (rel) => fs.readFileSync(path.join(dir, rel), 'utf8') };
}

test('the census counts rules, variants and their rules by kind, and leaves out files that are not rule sets', (t) => {
  const f = fixture();
  t.after(() => fs.rmSync(f.dir, { recursive: true, force: true }));
  const r = ruleKinds(f.dir);
  assert.deepEqual(r.counts, { measured: 1, spec: 1, community: 1, default: 0, derived: 1, estimate: 1 });
  assert.equal(r.total, 5);
  assert.equal(r.sets, 2);
  assert.match(frontNote(census(f.dir)), /Of the 5 figures in the kit's 2 rule sets .*, 1 was measured on a print/);
  assert.match(frontNote(census(f.dir)), /1 of 2 measurements have a result/);
  assert.deepEqual(stale(f.dir), []);
});

test('a figure added or measured makes the note stale', (t) => {
  const f = fixture();
  t.after(() => fs.rmSync(f.dir, { recursive: true, force: true }));
  f.put('packages/rules/c.json', { rules: { d: { value: 2, kind: 'default', source: 'slicer', checked: 'x' } } });
  assert.deepEqual(stale(f.dir), ['README.md: the trust note is stale: run node scripts/trust-note.mjs']);
});

test('a kind the README does not explain is refused, not counted', (t) => {
  const f = fixture();
  t.after(() => fs.rmSync(f.dir, { recursive: true, force: true }));
  f.put('packages/rules/c.json', { rules: { d: { value: 2, kind: 'guess' } } });
  assert.throws(() => ruleKinds(f.dir), /rules\.d has kind "guess"/);
});

test('the bench is "to be printed" until its ledger holds a reading, and "printed" after', (t) => {
  const f = fixture();
  t.after(() => fs.rmSync(f.dir, { recursive: true, force: true }));
  assert.equal(benchWording(census(f.dir)), 'to be printed and load-tested');
  // Calling it printed before any reading is caught, in each place the bench describes itself
  f.put('examples/bench/package.json', { description: 'Test blocks, printed and load-tested.' });
  assert.deepEqual(stale(f.dir), [
    'examples/bench/package.json: describe the bench as "to be printed and load-tested", as its ledger stands',
  ]);
  // A reading in the ledger: the notes and every description must follow
  const r = JSON.parse(f.read('examples/bench/results.json'));
  r.measured['lever-bar'][0].push([1, 0.05]);
  f.put('examples/bench/results.json', r);
  assert.equal(benchWording(census(f.dir)), 'printed and load-tested');
  assert.deepEqual(stale(f.dir), [
    'README.md: the trust note is stale: run node scripts/trust-note.mjs',
    'examples/bench/README.md: the trust note is stale: run node scripts/trust-note.mjs',
    'examples/bench/README.md: describe the bench as "printed and load-tested", as its ledger stands',
    'examples/bench/projects/bench/project.json: describe the bench as "printed and load-tested", as its ledger stands',
  ]);
});

test('a waiting piece marked printed needs a photograph and a reading in its ledger', (t) => {
  const f = fixture();
  t.after(() => fs.rmSync(f.dir, { recursive: true, force: true }));
  const base = f.read('README.md');
  const mark = (photo) =>
    f.put(
      'README.md',
      base.replace(
        '[#32](https://x/issues/32) | it | Not yet printed | — |',
        `[#32](https://x/issues/32) | it | 2026-12-30 | ${photo} |`,
      ),
    );
  mark('—');
  assert.deepEqual(stale(f.dir), [
    'README.md: #32 is marked printed, but its row links no photograph in the repository',
    'README.md: #32 is marked printed, but its ledger holds no reading for it yet',
  ]);
  f.put('docs/photos/lever.jpg', 'jpeg');
  mark('[the levers](docs/photos/lever.jpg)');
  assert.deepEqual(stale(f.dir), ['README.md: #32 is marked printed, but its ledger holds no reading for it yet']);
  // A row taken out is caught too
  f.put('README.md', f.read('README.md').replace(/^.*\/issues\/251\).*\n/m, ''));
  assert.ok(stale(f.dir).includes('README.md: "Printed and measured" has no row for issue #251'));
});

test('the census counts packs.json, a rule set of one estimate, as the rules README lists it', () => {
  const { counts, sets } = ruleKinds();
  const files = fs.readdirSync(path.join(ROOT, 'packages/rules')).filter((f) => f.endsWith('.json'));
  assert.ok(files.includes('packs.json'));
  assert.equal(sets, files.length - 2, 'every .json there but package.json and vocabulary.json is a rule set');
  assert.ok(counts.estimate > 0);
});

test('another bench project called printed and measured is caught until its piece is marked printed', (t) => {
  const f = fixture();
  t.after(() => fs.rmSync(f.dir, { recursive: true, force: true }));
  f.put('examples/bench/projects/gears/project.json', { description: 'Gears to be printed and measured: a sampler.' });
  assert.deepEqual(stale(f.dir), []);
  f.put('examples/bench/projects/gears/project.json', { description: 'Gears, printed and measured: a sampler.' });
  assert.deepEqual(stale(f.dir), [
    'examples/bench/projects/gears/project.json: says it was printed and measured, but none of its pieces is marked printed: say "to be printed"',
  ]);
  // Its piece (#130) marked printed, with a photograph: the description may say so
  f.put('docs/photos/gears.jpg', 'jpeg');
  f.put(
    'README.md',
    f
      .read('README.md')
      .replace(
        '[#130](https://x/issues/130) | it | Not yet printed | — |',
        '[#130](https://x/issues/130) | it | 2026-12-30 | [the plate](docs/photos/gears.jpg) |',
      ),
  );
  assert.deepEqual(stale(f.dir), []);
});

test('every project on the real bench describes itself as its pieces stand', () => {
  assert.deepEqual(projectFaults(readme(TARGETS.front)), []);
});
