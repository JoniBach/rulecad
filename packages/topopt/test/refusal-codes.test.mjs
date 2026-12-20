// Since 9.16 (#538) topopt refused bad input by name, in words, but with nothing a program could read: optimise({})
// threw "filter: the filter's radius is a distance above 0 mm ..." and a caller could only match the words. Each
// refusal now goes through @rulecad/fea's refuse, with a code, the field at fault and what it got, and keeps its
// words; null given as a problem, spec or options is refused the same way rather than met as JavaScript's own error
// (issue #481, Hardening 6.16).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { discretise, model, optimise, outlines, refine, mma } from '@rulecad/topopt';

const base = {
  space: { at: [10, 5], size: [20, 10] },
  supports: [{ at: [0, 5], size: [0.1, 10] }],
  loads: [{ at: [20, 5], r: 1, force: [0, -1] }],
  material: { E: 2000, nu: 0.3 },
  thickness: 2,
  cell: 1,
  volume: 0.4,
  steps: 15,
};

// What was thrown, which must be an Error with a code, a field and got (a key, though got may be undefined)
const thrown = (run) => {
  try {
    run();
  } catch (e) {
    return e;
  }
  assert.fail('taken without a word');
};
const coded = (what, run, code, field, words) => {
  const e = thrown(run);
  assert.ok(e instanceof Error, `${what}: ${e}`);
  assert.equal(e.code, code, `${what}: ${e.message}`);
  assert.equal(e.field, field, `${what}: ${e.message}`);
  assert.ok('got' in e, `${what}: no got`);
  if (words) assert.match(e.message, words, `${what}: ${e.message}`);
  return e;
};

test('optimise({}) is refused with a code and its words kept', () => {
  coded(
    'optimise({})',
    () => optimise({}),
    'topopt.size',
    'filter',
    /^filter: the filter's radius is a distance above 0 mm, about the thinnest member \(got none given\)$/,
  );
  coded('model({})', () => model({}), 'topopt.size', 'filter', /^filter: the filter's radius/);
});

test('null as a problem, spec or options is refused with a code, never a TypeError', () => {
  for (const [what, run, field] of [
    ['optimise(null)', () => optimise(null), 'spec'],
    ['optimise(spec, null)', () => optimise(discretise(base), null), 'options'],
    ['model(null)', () => model(null), 'spec'],
    ['model(spec, null)', () => model(discretise(base), null), 'options'],
    ['discretise(null)', () => discretise(null), 'problem'],
    ['discretise([])', () => discretise([]), 'problem'],
  ])
    coded(what, run, 'topopt.input', field, /give/);
  // a list is shown as it was given, not as an empty "(got )"
  coded('discretise([])', () => discretise([]), 'topopt.input', 'problem', /\(got \[\]\)$/);
  coded('optimise(7)', () => optimise(/** @type {any} */ (7)), 'topopt.input', 'spec', /\(got 7\)$/);
  const e = coded('discretise({})', () => discretise({}), 'topopt.region', 'space', /^space: give the space/);
  assert.equal(e.got, undefined);
});

test('each slip in a problem carries the field it is in and what it got', () => {
  for (const [what, change, code, field, got] of [
    ['filter 0', { filter: 0 }, 'topopt.size', 'filter', 0],
    ['thickness -2', { thickness: -2 }, 'topopt.size', 'thickness', -2],
    ['E negative', { material: { E: -2000, nu: 0.3 } }, 'topopt.material', 'material.E', -2000],
    ['nu missing', { material: { E: 2000 } }, 'topopt.material', 'material.nu', undefined],
    ['steps 2.5', { steps: 2.5 }, 'topopt.count', 'steps', 2.5],
    ['a misspelt case', { cases: { lod: 2 } }, 'topopt.load', 'cases.lod', 2],
    ['cell NaN', { cell: NaN }, 'topopt.size', 'cell', NaN],
    ['voids "some"', { voids: 'some' }, 'topopt.option', 'voids', 'some'],
    ['printed and milled', { overhang: '+y', mill: '+y' }, 'topopt.process', 'mill', '+y'],
    ['a support off the space', { supports: [{ at: [90, 90], r: 1 }] }, 'topopt.region', 'supports', undefined],
  ]) {
    const e = coded(what, () => model(discretise({ ...base, ...change })), code, field);
    if (got !== undefined) assert.deepEqual(e.got, got, what);
  }
  // keep regions that fill more than the volume: the volume is what to raise, so it is the field refused
  const kept = coded(
    'keep over the volume',
    () => optimise(discretise({ ...base, keep: [{ at: [7.5, 5], size: [15, 10] }] })),
    'topopt.region',
    'volume',
    /raise the volume/,
  );
  assert.equal(kept.got, base.volume);
});

test('the helpers that draw a result say which part of the grid or densities is at fault', () => {
  coded('outlines nx 0', () => outlines({ nx: 0, ny: 2, h: 1 }, [0, 0]), 'topopt.grid', 'grid.nx');
  coded(
    'outlines density NaN',
    () => outlines({ nx: 2, ny: 1, h: 1 }, [0.5, NaN]),
    'topopt.input',
    'density[1]',
    /cell 1's density is not a number/,
  );
  coded('refine factor 0', () => refine({ nx: 1, ny: 1, h: 1 }, [1], 0), 'topopt.size', 'factor');
  const step = mma({ n: 2, m: 1, xmin: new Float64Array(2), xmax: new Float64Array(2).fill(1) });
  coded('mma objective NaN', () => step([0.5, 0.5], NaN, [1, 1], [0], [[1, 1]]), 'topopt.mma', 'f0');
});

test('no topopt module throws a plain Error: each refusal goes through refuse', () => {
  const dir = new URL('../', import.meta.url);
  for (const f of readdirSync(dir).filter((name) => name.endsWith('.mjs') && name !== 'test.mjs')) {
    const text = readFileSync(new URL(f, dir), 'utf8')
      .replace(/\/\*[\s\S]*?\*\//g, '')
      .replace(/\/\/.*$/gm, '');
    assert.doesNotMatch(text, /new Error\(/, `${f} throws a plain Error`);
  }
});
