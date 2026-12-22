// A slip in one number once ended deep in the solver: a filter of 0, a zero load, a missing thickness or E all gave
// "cell 0's stiffness is NaN", which points at the densities; a tiny cell gave a raw "Invalid array length"; steps 0,
// a misspelt case and a bridge without an overhang were taken silently. The helpers that draw and check results took
// malformed grids and densities silently or failed with JavaScript's own errors. Each is now refused by name, before
// any maths (issue #538, Hardening 9.16).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { discretise, model, outlines, surface, printableDensities, despike, voids, refine, mma } from '@rulecad/topopt';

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

// Refused, with a message that matches every pattern given, and never the solver's own words
const refused = (what, run, ...want) => {
  let message = null;
  try {
    run();
  } catch (e) {
    message = e.message;
  }
  assert.ok(message !== null, `${what}: taken without a word`);
  assert.doesNotMatch(
    message,
    /stiffness is|Invalid array length|Cannot read properties|undefined/,
    `${what}: ${message}`,
  );
  for (const w of want) assert.match(message, w, `${what}: ${message}`);
};

test('discretise refuses each slip in one number by name, saying what to give', () => {
  const bad = [
    ['filter 0', { filter: 0 }, /filter/, /above 0/],
    ['filter -1', { filter: -1 }, /filter/],
    ['filter NaN', { filter: NaN }, /filter/],
    ['case weight 0 alone', { cases: { load: 0 } }, /cases/, /above 0/],
    ['case weight -1', { cases: { load: -1 } }, /cases/, /"load"/],
    ['case weight NaN', { cases: { load: NaN } }, /cases/],
    ['a case that is no load case', { cases: { lod: 2 } }, /cases/, /"lod"/, /"load"/],
    ['zero force', { loads: [{ at: [20, 5], r: 1, force: [0, 0] }] }, /force/, /"load"/],
    ['thickness missing', { thickness: undefined }, /thickness/],
    ['thickness -2', { thickness: -2 }, /thickness/],
    ['E missing', { material: { nu: 0.3 } }, /\bE\b/],
    ['E negative', { material: { E: -2000, nu: 0.3 } }, /\bE\b/],
    ['nu missing', { material: { E: 2000 } }, /\bnu\b/],
    ['stress -5', { volume: undefined, stress: -5 }, /stress/, /above 0/],
    ['stress NaN', { volume: undefined, stress: NaN }, /stress/],
    ['steps 0', { steps: 0 }, /steps/, /1 or more/],
    ['steps -5', { steps: -5 }, /steps/],
    ['steps 2.5', { steps: 2.5 }, /steps/, /whole number/],
    ['bridge without overhang', { bridge: 5 }, /bridge/, /overhang/],
    ['bridge -1 with overhang', { bridge: -1, overhang: '+y' }, /bridge/],
    ['a cell that gives an absurd grid', { cell: 1e-3 }, /cell/, /million/],
  ];
  for (const [what, change, ...want] of bad) refused(what, () => discretise({ ...base, ...change }), ...want);
});

test('discretise still takes what is right: weight 0 beside a case above it, a bridge with its overhang', () => {
  const two = discretise({
    ...base,
    loads: [base.loads[0], { at: [20, 5], r: 1, force: [1, 0], case: 'side' }],
    cases: { load: 1, side: 0 },
  });
  assert.deepEqual(
    two.loads.map((l) => [l.name, l.weight]),
    [
      ['load', 1],
      ['side', 0],
    ],
  );
  assert.equal(discretise({ ...base, overhang: '+y', bridge: 4 }).bridge, 4);
  // (3D: no thickness is needed, and none is asked for)
  const solid = discretise({
    space: { at: [0, 0, 2], size: [4, 4, 4] },
    supports: [{ at: [0, 0, 0.5], size: [4, 4, 1] }],
    loads: [{ at: [0, 0, 3.5], r: 1, force: [0, 0, -1] }],
    material: { E: 1, nu: 0.3 },
    cell: 1,
    volume: 0.5,
  });
  assert.equal(solid.grid.nz, 4);
});

test('a spec built by hand: model refuses a filter, E or thickness that would give no stiffness, by name', () => {
  const spec = discretise(base);
  refused('filter 0', () => model({ ...spec, filter: 0 }), /filter/);
  refused('E 0', () => model({ ...spec, material: { E: 0, nu: 0.3 } }), /\bE\b/);
  refused('thickness missing', () => model({ ...spec, thickness: undefined }), /thickness/);
  // (an overhang without its sign, 'y', was taken as '+y')
  refused('overhang "y"', () => model(discretise({ ...base, overhang: 'y' })), /overhang/, /\+y/);
});

test('the drawing and checking helpers refuse a malformed grid, densities or build direction by name', () => {
  const flat = { nx: 4, ny: 4, h: 1 },
    solid = { nx: 3, ny: 3, nz: 3, h: 1 };
  refused('outlines, NaN densities', () => outlines(flat, new Float64Array(16).fill(NaN)), /densit/, /number/);
  refused('outlines, too few densities', () => outlines(flat, new Float64Array(5).fill(1)), /densit/, /16/);
  refused('outlines, a solid grid', () => outlines(solid, new Float64Array(27).fill(1)), /outlines/, /surface/);
  refused('outlines, no cell size', () => outlines({ nx: 4, ny: 4 }, new Float64Array(16).fill(1)), /\bh\b/);
  refused('surface, a flat grid', () => surface(flat, new Float64Array(16).fill(1)), /surface/, /outlines/);
  refused('surface, NaN densities', () => surface(solid, new Float64Array(27).fill(NaN)), /densit/);
  refused('surface, cells across not whole', () => surface({ ...solid, nx: 2.5 }, new Float64Array(27)), /nx/);
  refused('printable, up "z"', () => printableDensities(solid, new Float64Array(27), { up: 'z' }), /up/, /\+z/);
  refused('printable, no up', () => printableDensities(solid, new Float64Array(27), {}), /up/);
  refused(
    'printable, up "+z" on a flat grid',
    () => printableDensities(flat, new Float64Array(16), { up: '+z' }),
    /up/,
  );
  refused('despike, no up', () => despike(solid, new Float64Array(27), {}), /up/);
  refused('voids, no cell size', () => voids({ nx: 3, ny: 3, nz: 3 }, new Float64Array(27).fill(1)), /\bh\b/);
  refused('refine, factor 0', () => refine(flat, new Float64Array(16), 0), /factor/, /whole number/);
  refused('refine, factor -3', () => refine(flat, new Float64Array(16), -3), /factor/);
  refused('refine, factor 2.5', () => refine(flat, new Float64Array(16), 2.5), /factor/);
  // (what is right still runs)
  assert.equal(refine(flat, new Float64Array(16), 2).grid.nx, 8);
  assert.equal(printableDensities(solid, new Float64Array(27), { up: '+z' }).emptied, 0);
  assert.deepEqual(outlines(flat, new Float64Array(16)), []);
});

test('mma refuses a gradient, objective or limit that is not a number, and leaves x as it was', () => {
  const step = mma({ n: 2, m: 1, xmin: new Float64Array(2), xmax: new Float64Array(2).fill(1) });
  const x = new Float64Array(2).fill(0.5);
  refused('a NaN in the objective gradient', () => step(x, 1, Float64Array.from([NaN, 1]), [0], [[1, 1]]), /gradient/);
  refused('a NaN limit', () => step(x, 1, [1, 1], [NaN], [[1, 1]]), /limit/);
  refused('an infinite objective', () => step(x, Infinity, [1, 1], [0], [[1, 1]]), /objective/);
  refused('a NaN in a limit gradient', () => step(x, 1, [1, 1], [0], [[1, NaN]]), /gradient/);
  assert.deepEqual([...x], [0.5, 0.5]);
});

// The lever with kept regions and a build direction: kept cells nothing holds up cost a penalty, and dc is the
// gradient of compliance plus it (the penalty's weight, SUPPORT times the compliance, held at its value here)
test('model().evaluate(): dc, dc less dpenalty and dpenalty each match finite differences of what they are documented as', () => {
  const s = discretise({
    space: { at: [10, 0], size: [24, 10] },
    keep: [
      { at: [0, 0], r: 3 },
      { at: [20, 0], r: 2.5 },
    ],
    avoid: [
      { at: [0, 0], r: 1.2 },
      { at: [20, 0], r: 1 },
    ],
    supports: [{ at: [0, 0], r: 1.2 }],
    loads: [{ at: [20, 0], r: 1, force: [0, -1] }],
    material: { E: 1000, nu: 0.35 },
    thickness: 2,
    cell: 1,
    volume: 0.45,
    filter: 2,
    overhang: '+y',
  });
  const m = model(s),
    x = Float64Array.from(s.passive, (p, e) => (p ? 0 : 0.3 + (0.4 * ((e * 7) % 11)) / 11)),
    beta = 4,
    r0 = m.evaluate(x, beta);
  assert.ok(r0.unsupported > 0 && r0.penalty > 0, `some kept material hangs at x0: ${r0.unsupported}`);
  const weight = r0.penalty / r0.unsupported; // SUPPORT times the compliance here
  assert.ok(
    Math.abs(weight / r0.compliance - 10) < 1e-9,
    `the penalty's weight is SUPPORT (10) compliances: ${weight}`,
  );
  const scale = Math.max(...r0.dc.map(Math.abs));
  for (let e = 0; e < x.length; e++) assert.ok(Math.abs(r0.dc[e] - r0.dcompliance[e] - r0.dpenalty[e]) < 1e-12 * scale);
  const at = (y) => m.evaluate(y, beta),
    free = [...s.passive.keys()].filter((e) => s.passive[e] === 0 && e % 7 === 0),
    worst = { dc: 0, compliance: 0, penalty: 0 },
    big = (g) => 1e-3 * Math.max(...g.map(Math.abs));
  for (const e of free) {
    const up = Float64Array.from(x),
      dn = Float64Array.from(x);
    up[e] += 1e-6;
    dn[e] -= 1e-6;
    const a = at(up),
      b = at(dn),
      fd = {
        dc: (a.compliance + weight * a.unsupported - b.compliance - weight * b.unsupported) / 2e-6,
        compliance: (a.compliance - b.compliance) / 2e-6,
        penalty: (weight * (a.unsupported - b.unsupported)) / 2e-6,
      },
      got = { dc: r0.dc[e], compliance: r0.dcompliance[e], penalty: r0.dpenalty[e] },
      of = { dc: r0.dc, compliance: r0.dcompliance, penalty: r0.dpenalty };
    for (const k of Object.keys(fd))
      if (Math.abs(fd[k]) > big(of[k])) worst[k] = Math.max(worst[k], Math.abs(fd[k] - got[k]) / Math.abs(fd[k]));
  }
  for (const k of Object.keys(worst)) assert.ok(worst[k] < 1e-3, `${k}: worst relative error ${worst[k]}`);
});

test('model().evaluate() without a build direction: no penalty, dc is the compliance gradient', () => {
  const s = discretise(base),
    r = model(s).evaluate(new Float64Array(s.passive.length).fill(0.4), 1);
  assert.equal(r.penalty, 0);
  assert.ok(r.dpenalty.every((v) => v === 0));
  assert.deepEqual([...r.dc], [...r.dcompliance]);
});
