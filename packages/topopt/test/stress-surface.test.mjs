// A stress-limited optimisation holds its limit at the cells' centres, half a cell inside the part, while cad check
// judges strength at the surface, where a bending part reads higher: the tests' cantilever held to 40 MPa came back as
// drawn at 40.1 MPa at the centres and 66.9 MPa at its surface, and nothing said it was over. Now the surface peak is
// what the limit is judged by, away from the cells beside a support or load (where stress on a few cells reads higher
// the smaller they are, as cad's analysis says it); a part that reads over there is optimised again under a lower
// centre limit, and a result still over says so, by how much. These tests check the verdict against an analysis of the
// part as drawn made here, with fea alone.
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
    method: 'direct',
  });
  const s = surfaceStress(g, u[0], modulus, spec.material.nu, solid).cells,
    mark = besideHolds(g, spec.fixed, spec.loads[0].force);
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
