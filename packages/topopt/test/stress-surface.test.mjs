// A stress-limited optimisation holds its limit at the cells' centres, half a cell inside the part, while cad check
// judges strength at the surface, where a bending part reads higher: the tests' cantilever held to 40 MPa came back as
// drawn at 40.1 MPa at the centres and 66.9 MPa at its surface, and nothing said it was over. Now the surface peak is
// what the limit is judged by, away from the cells beside a support or load (where stress on a few cells reads higher
// the smaller they are, as cad's analysis says it); a part that reads over there is optimised again under a lower
// centre limit, and a result still over says so, by how much. These tests check the verdict against an analysis of the
// part as drawn made here, with fea alone. A mechanism's force and travel to its limit were worked out from the cells'
// centres alone (issue #996): the README's robust inverter was given 9.66 N where its surface can take 1.85 N. The
// tests of it are at the end of this file.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { discretise, optimise } from '@rulecad/topopt';
import { grid as makeGrid, solve, cellStiffness, surfaceStress, besideHolds } from '@rulecad/fea';

// The tests' short cantilever: held along its left edge, loaded at the middle of its right, on 2 mm cells
const cantilever = (more) => ({
  space: { at: [30, 10], size: [60, 20] },
  supports: [{ at: [0, 10], size: [0.1, 20] }],
  loads: [{ at: [60, 10], r: 2, force: [0, -50] }],
  keep: [{ at: [58, 10], size: [4, 4] }],
  material: { E: 2680, nu: 0.36 },
  thickness: 2,
  cell: 2,
  filter: 4.5,
  ...more,
});

// The part as drawn (each cell solid at half density or more), analysed here: its surface peak over every solid cell,
// and over the cells beside no support or load (within 3 mm)
function asDrawn(spec, density) {
  const g = makeGrid(spec.grid),
    E = spec.material.E,
    solid = Float64Array.from(density, (v) => (v >= 0.5 ? 1 : 0)),
    modulus = Float64Array.from(solid, (v) => (v ? E : E * 1e-9));
  const { u } = solve(g, {
    scale: Float64Array.from(modulus, (v) => v * spec.thickness),
    ke: cellStiffness(spec.material.nu, 2),
    fixed: spec.fixed,
    loads: spec.loads.map((l) => l.force),
    ...(spec.springs ? { springs: spec.springs } : {}),
    method: 'direct',
  });
  // (a mechanism's output is held on a pad as its load is, so its cells count as beside the load)
  const acts = spec.output ? spec.loads[0].force.map((f, q) => f || spec.output.force[q]) : spec.loads[0].force,
    s = surfaceStress(g, u[0], modulus, spec.material.nu, solid).cells,
    mark = besideHolds(g, spec.fixed, acts);
  let surface = 0,
    away = 0;
  for (let e = 0; e < g.cells; e++)
    if (solid[e]) {
      surface = Math.max(surface, s[e]);
      if (!mark[e]) away = Math.max(away, s[e]);
    }
  return { surface, away };
}

// The verdict the result gives, held to what an analysis of its part as drawn reads: never within the limit while the
// surface away from supports and loads reads over it, and when over, a warning that says so and by how much
function holdsTrue(spec, r, limit) {
  const here = asDrawn(spec, r.density),
    d = r.stress.drawn;
  assert.ok(Math.abs(d.surface - here.surface) <= 1e-6 * here.surface, `surface ${d.surface} against ${here.surface}`);
  assert.ok(Math.abs(d.judged - here.away) <= 1e-6 * here.away, `judged ${d.judged} against ${here.away} away`);
  assert.equal(r.stress.limit, limit, 'reported against the limit asked');
  assert.ok(r.stress.held <= limit, `held ${r.stress.held} at the centres, no more than the limit`);
  assert.equal(typeof r.stress.within, 'boolean', 'the result says whether the part is within its limit');
  const over = here.away > limit * 1.02 || r.stress.peak > limit * 1.02;
  assert.equal(r.stress.within, !over, `within ${r.stress.within}, surface away ${here.away} against ${limit}`);
  const said = (r.warnings || []).find((w) => /surface peaks at/.test(w));
  if (here.away > limit * 1.02) {
    assert.ok(said, `a part over its limit at its surface says so: ${JSON.stringify(r.warnings)}`);
    const [, figure] = said.match(/surface peaks at ([\d.]+) MPa/),
      [, share] = said.match(new RegExp(`([\\d.]+)% over the limit of ${limit} MPa`));
    assert.ok(Math.abs(+figure - here.away) < 0.01, `the warning gives the figure: ${said}`);
    assert.ok(Math.abs(+share - (here.away / limit - 1) * 100) < 0.01, `and by how much: ${said}`);
    assert.match(said, /min_safety/);
  } else assert.equal(said, undefined, 'no warning when the surface keeps to the limit');
  return here;
}

test('the cantilever at 40 MPa: its surface peak is beside the held edge, judged away from it, and said so', () => {
  const spec = discretise(cantilever({ stress: 40 })),
    r = optimise(spec),
    d = r.stress.drawn;
  const here = holdsTrue(spec, r, 40);
  // As #413 found it on one system: 66.9 MPa at the surface, in the cells beside the held edge (x 0 to 4 mm). The
  // layout differs a little from system to system (32.7 to 66.9 MPa here), so what is said about the place is checked
  // only where the surface reads well over the limit
  if (d.surface > 40 * 1.2) {
    assert.equal(d.beside, 'support');
    assert.ok(d.at[0] < 4, `the surface peak is at the held edge: ${d.at}`);
    assert.ok(d.away && d.away.stress < d.surface && d.away.at[0] > 3, `away from it: ${JSON.stringify(d.away)}`);
    assert.equal(d.judged, d.away.stress);
  }
  assert.ok(here.away <= 40 * 1.02, `away from the held edge it keeps to the limit: ${here.away} MPa`);
  assert.equal(r.stress.within, true);
  assert.ok(r.stress.held <= 40);
});

test('a cantilever over its limit at its surface is optimised again under a lower centre limit, and its verdict holds', () => {
  // At 30 MPa the first run reads about a tenth over at its surface, on the bottom edge near the root, on some systems
  const spec = discretise(cantilever({ stress: 30 })),
    r = optimise(spec);
  if (r.stress.runs > 1) assert.ok(r.stress.held < 30, `held lower: ${r.stress.held}`);
  holdsTrue(spec, r, 30);
});

test('at 20 MPa, whatever the runs reach, the result never calls the part within while its surface reads over', () => {
  const spec = discretise(cantilever({ stress: 20 })),
    r = optimise(spec);
  holdsTrue(spec, r, 20);
});

test('a stiffest layout (a volume, no stress limit) is not judged or run again', () => {
  const r = optimise(discretise(cantilever({ volume: 0.5, steps: 40 })));
  assert.equal(r.stress, undefined);
  assert.equal(r.steps, 40);
});

test('a part every cell of which is beside a support or load is judged at its surface peak, and said so', () => {
  // An 8 mm square on 2 mm cells, held along its left edge and loaded on its right: every cell is within 3 mm of one,
  // so there is no peak away from them and the surface peak itself is judged (this threw before the review)
  const spec = discretise({
      space: { at: [4, 4], size: [8, 8] },
      supports: [{ at: [0, 4], size: [0.1, 8] }],
      loads: [{ at: [8, 4], r: 1, force: [0, -200] }],
      material: { E: 2680, nu: 0.36 },
      thickness: 2,
      cell: 2,
      filter: 3,
      stress: 5,
      steps: 60,
    }),
    r = optimise(spec),
    d = r.stress.drawn;
  assert.ok(d.beside, `beside ${d.beside}`);
  assert.equal(d.away, null);
  assert.equal(d.judged, d.surface);
  assert.equal(r.stress.within, false);
  const said = r.warnings.find((w) => /surface peaks at/.test(w));
  assert.match(said, /as every cell of the part is/);
  assert.doesNotMatch(said, /away from supports and loads/);
});

// The README's force inverter in PLA 4 mm thick, pushed with 10 N (its "A mechanism's strength")
const inverter = (more) =>
  discretise({
    space: { at: [20, 10], size: [40, 20] },
    cell: 1,
    volume: 0.3,
    filter: 1.5,
    thickness: 4,
    supports: [
      { at: [0.5, 0.5], size: [1, 1] },
      { at: [0.5, 19.5], size: [1, 1] },
    ],
    loads: [{ at: [0.5, 10], size: [1, 2], force: [10, 0] }],
    input_spring: 0.268,
    output: { at: [39.5, 10], size: [1, 2], direction: [-1, 0], spring: 0.268 },
    material: { E: 2680, nu: 0.36 },
    ...more,
  });
const near = (a, b, what) => assert.ok(Math.abs(a - b) <= 1e-6 * Math.abs(b), `${what}: ${a} against ${b}`);
const strengthWarnings = (r) => (r.warnings || []).filter((w) => /over its limit|cannot be given/.test(w));

// A part that comes apart as drawn: no force, no travel, not within its limit, and one warning that says why
function givesNone(r) {
  const { force, travel, within } = r.stress,
    said = strengthWarnings(r);
  assert.deepEqual({ force, travel, within }, { force: null, travel: null, within: false }, JSON.stringify(r.stress));
  assert.equal(said.length, 1, JSON.stringify(r.warnings));
  assert.match(said[0], /^The force this mechanism can take cannot be given/);
  return said[0];
}

// What a mechanism says of its strength, held to what an analysis of its part as drawn reads: pushed with the force it
// gives, neither its surface away from supports and loads nor its cells' centres pass the limit, its travel is that
// force's, and at its input force it says whether it is over, by how much and what it may be pushed with
function mechanismHolds(spec, r) {
  const { peak, limit, within, force, travel, drawn } = r.stress,
    push = spec.loads[0].size,
    here = asDrawn(spec, r.density),
    figures = JSON.stringify(r.stress);
  // (what a robust run under a limit ends as differs from machine to machine: one that comes apart says so)
  if (drawn.apart && spec.robust) return givesNone(r);
  assert.equal(drawn.apart, undefined, `the part as drawn is joined, push to output and support: ${figures}`);
  near(drawn.judged, here.away, 'judged, against the surface away from supports and loads');
  assert.ok((here.away * force) / push <= limit * 1.02, `at ${force} N its surface passes ${limit} MPa: ${figures}`);
  assert.ok((peak * force) / push <= limit * 1.02, `at ${force} N its centres pass ${limit} MPa: ${figures}`);
  near(force, (push * limit) / Math.max(peak, here.away), 'the force, by the larger reading');
  near(travel, (r.mechanism.travel * force) / push, 'the travel at that force');
  const over = Math.max(peak, here.away) > limit * 1.02,
    said = strengthWarnings(r);
  assert.equal(within, !over, `within ${within}: ${figures}`);
  assert.equal(said.length, over ? 1 : 0, `warned once when over, else not: ${JSON.stringify(r.warnings)}`);
  if (!over) return;
  const worst = here.away > limit * 1.02 ? here.away : peak,
    [, figure] = said[0].match(/peaks? at ([\d.]+) MPa/),
    [, share] = said[0].match(/([\d.]+)% over the limit of/),
    [, most] = said[0].match(/Push it with no more than ([\d.]+) N/);
  assert.ok(Math.abs(+figure - worst) < 0.01, `the warning gives the figure, ${worst}: ${said[0]}`);
  assert.ok(Math.abs(+share - (worst / limit - 1) * 100) < 0.01, `and by how much: ${said[0]}`);
  assert.ok(Math.abs(+most - force) <= 0.005 * force, `and the force it may be pushed with, ${force}: ${said[0]}`);
  if (worst === here.away) {
    const at = drawn.beside ? drawn.away.at : drawn.at;
    assert.ok(said[0].includes(`(${at.join(', ')})`), `and where, ${at}: ${said[0]}`);
  }
}

test("a robust mechanism's force to its limit keeps the surface of the part as drawn to it, and over it at its input force it says so", (t) => {
  // On Linux, Node 24: 8.32 MPa at the cells' centres and 43.5 at the surface, for a limit of 8.04: 9.66 N by the
  // centres alone, 1.85 N by the surface
  const spec = inverter({ robust: true, strain: 0.003 }),
    r = optimise(spec),
    { force, peak, limit, drawn } = r.stress;
  t.diagnostic(`centres ${peak} MPa, surface ${drawn.judged} MPa, limit ${limit} MPa, force ${force} N`);
  assert.ok((force * drawn.judged) / 10 <= limit * 1.02, `${force} N takes the surface past ${limit} MPa`);
  mechanismHolds(spec, r);
});

test("a mechanism's force rests on its cells' centres where they read higher, and it says whether it keeps to each limit", (t) => {
  // Without robust the limit does not shape the layout, so one layout is judged here by three limits. On Linux it
  // peaks at 17.9 MPa at its centres and 15.0 at its surface
  const spec = inverter({ stress: 5 }),
    r = optimise(spec),
    readings = [r.stress.peak, r.stress.drawn.judged],
    [low, high] = [Math.min(...readings), Math.max(...readings)];
  t.diagnostic(`centres ${readings[0]} MPa, surface ${readings[1]} MPa`);
  mechanismHolds(spec, r);
  // Over by one reading alone, the higher of the two
  if (high > low * 1.1) {
    const between = inverter({ stress: (low + high) / 2 }),
      one = optimise(between);
    assert.equal(one.stress.within, false, 'over by one reading is over');
    mechanismHolds(between, one);
  }
  const loose = inverter({ stress: high * 1.5 }),
    kept = optimise(loose);
  assert.equal(kept.stress.within, true, 'under its limit by both');
  assert.ok(kept.stress.force > 10, `so it may be pushed harder: ${kept.stress.force} N`);
  mechanismHolds(loose, kept);
});

test('a mechanism that comes apart as drawn gives no force or travel, and says why', () => {
  // Stopped at 30 steps, the robust inverter is 40% grey: its solid cells do not join its push to its output, so the
  // part as drawn is hardly loaded (0.0001 MPa), and by the grey design's centres it was given 40.5 N. After one step
  // nothing is solid at all, and the force was Infinity
  for (const [more, apart, why] of [
    [{ robust: true, steps: 30 }, /^(output|support)$/, /no solid cells joining its push to/],
    [{ steps: 1 }, /^push$/, /nothing solid where it is pushed/],
  ]) {
    const r = optimise(inverter({ strain: 0.003, ...more }));
    assert.match(givesNone(r), why);
    assert.match(r.stress.drawn.apart, apart);
  }
});
