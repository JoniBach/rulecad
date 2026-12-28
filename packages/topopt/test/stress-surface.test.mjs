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
import { area, discretise, model, optimise, outlines, surface as surfaceOf } from '@rulecad/topopt';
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
  const travel = spec.output ? spec.output.force.reduce((t, f, q) => t + f * u[0][q], 0) : 0;
  return { surface, away, travel };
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
const hingeWarnings = (r) => (r.warnings || []).filter((w) => /a hinge of no width|a bar one cell thick/.test(w));
const chipWarnings = (r) => (r.warnings || []).filter((w) => /loose chips? beside it/.test(w));

// Whether the outline drawn from a flat mechanism joins its push to its output and to a support: of the loops round
// material, which come within a cell of the solid cells each of the three acts on, and is one loop at all three. And what
// is loose beside the loop the push is in: each other loop round material, its area, and whether it is at a support
function outlineJoins(spec, density) {
  const g = makeGrid(spec.grid),
    loops = outlines(spec.grid, density, spec.origin).filter((l) => area(l) > 0),
    from = (l, [x, y]) =>
      Math.min(
        ...l.map(([ax, ay], k) => {
          const [bx, by] = l[(k + 1) % l.length],
            t = ((x - ax) * (bx - ax) + (y - ay) * (by - ay)) / ((bx - ax) ** 2 + (by - ay) ** 2 || 1),
            c = Math.min(1, Math.max(0, t));
          return Math.hypot(ax + c * (bx - ax) - x, ay + c * (by - ay) - y);
        }),
      ),
    at = (f) => {
      const met = new Set();
      for (let e = 0; e < g.cells; e++)
        if (density[e] >= 0.5 && g.edof.slice(e * 8, e * 8 + 8).some((d) => f[d])) {
          const centre = [(e % g.nx) + 0.5, Math.floor(e / g.nx) + 0.5].map((c, q) => spec.origin[q] + c * g.h);
          loops.forEach((l, k) => from(l, centre) < 0.75 * g.h && met.add(k));
        }
      return met;
    },
    push = at(spec.loads[0].force),
    held = at(spec.fixed);
  return {
    loops: loops.length,
    loose: loops.map((l, k) => ({ size: area(l), support: held.has(k), main: push.has(k) })).filter((p) => !p.main),
    joined: [spec.output.force, spec.fixed].every((f) => [...at(f)].some((k) => push.has(k))),
  };
}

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
  // Its travel is the lesser of the design's and the part as drawn's, so that neither the force nor the travel, used as
  // the most the part is driven to, takes its surface past the limit
  near(drawn.travel, here.travel, "the part as drawn's travel");
  // (the part as drawn's when the two do not even move the same way)
  const made = r.mechanism.travel,
    least = made * here.travel > 0 && Math.abs(made) < Math.abs(here.travel) ? made : here.travel;
  near(travel, (least * force) / push, 'the travel at that force');
  assert.ok(
    (here.away * travel) / here.travel <= limit * 1.02,
    `driven until its output has moved ${travel} mm its surface passes ${limit} MPa: ${figures}`,
  );
  // Joined only at corners, or in pieces in the outline drawn from it, it says so whether it keeps to its limit or not
  const shape = outlineJoins(spec, r.density);
  const arms = shape.loose.filter((p) => p.support || p.size > 1.3 * 4 * spec.filter ** 2),
    chips = shape.loose.filter((p) => !p.support && p.size < 0.7 * 4 * spec.filter ** 2);
  // (between the two sizes the result's own count of it, by its grid's nodes, may fall either way)
  if (!shape.joined || arms.length)
    assert.equal(drawn.outline, 'apart', `the outline, ${shape.loops} loops: ${figures}`);
  else if (chips.length === shape.loose.length) assert.equal(drawn.outline, undefined, figures);
  assert.equal(drawn.loose?.length ?? 0, shape.loose.length, `every loose piece is listed: ${figures}`);
  assert.deepEqual(r.mechanism.loose, drawn.loose);
  assert.equal(chipWarnings(r).length, drawn.loose && !drawn.outline ? 1 : 0, JSON.stringify(r.warnings));
  assert.equal(hingeWarnings(r).length, drawn.corners || drawn.outline ? 1 : 0, JSON.stringify(r.warnings));
  const over = Math.max(peak, here.away) > limit * 1.02,
    said = strengthWarnings(r);
  // (in pieces in that outline, it is never within its limit, whatever its cells read: issue #1082)
  assert.equal(within, !over && shape.joined && !shape.loose.length, `within ${within}: ${figures}`);
  assert.equal(r.mechanism.joined, !drawn.corners && !drawn.outline, JSON.stringify(r.mechanism));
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
  assert.equal(kept.stress.within, !kept.stress.drawn.outline && !kept.stress.drawn.loose, 'under its limit by both');
  assert.ok(kept.stress.force > 10, `so it may be pushed harder: ${kept.stress.force} N`);
  mechanismHolds(loose, kept);
});

test('a mechanism in pieces as drawn is not within its limit, however low it reads, and says which cells to try', (t) => {
  // The robust inverter on 1 mm cells against 5% (134 MPa): 2.9 MPa at its centres and 8.1 at its surface, but on Linux
  // its cells meet only at corners and its outline is in pieces, and it said it was within its limit. Each of 13 such runs
  // is in pieces, so the finer cells it names are the way out (3 cells across the filter's radius, or more)
  const spec = inverter({ robust: true, strain: 0.05 }),
    r = optimise(spec),
    { joined, corners, outline, finer } = r.mechanism;
  t.diagnostic(JSON.stringify({ joined, corners, outline, finer, within: r.stress.within }));
  assert.ok(Math.max(r.stress.peak, r.stress.drawn.judged) < r.stress.limit, 'well under its limit by both readings');
  mechanismHolds(spec, r);
  // The same layout with no limit to read (or as good a one: such a loose limit hardly shapes it): it says so too
  for (const one of [r, optimise(inverter({ robust: true }))]) {
    const m = one.mechanism,
      said = hingeWarnings(one);
    assert.equal(m.joined, !(m.apart || m.corners || m.outline), JSON.stringify(m));
    assert.equal(m.finer, m.joined ? undefined : 0.5);
    assert.equal(said.length, m.joined ? 0 : 1, JSON.stringify(one.warnings));
    if (!m.joined) assert.match(said[0], /Give it smaller cells, .*: 0\.5 mm$/);
  }
});

test('a mechanism with an arm loose on a support of its own is in pieces, though its push, its output and another support are joined', (t) => {
  // The robust inverter under 1%, held at four places, two of them midway along its edges, with a filter of 3 cells. On
  // Linux both its layouts have an arm of 60 to 70 mm² that stands on one corner and ends in mid-air. The push reaches
  // the output and a support, so it was joined, and within its limit
  const spec = inverter({
      robust: true,
      strain: 0.01,
      filter: 3,
      supports: [0.5, 20].flatMap((x) => [0.5, 19.5].map((y) => ({ at: [x, y], size: [2, 1] }))),
    }),
    r = optimise(spec),
    { joined, apart, corners, loose } = r.mechanism,
    arms = outlineJoins(spec, r.density).loose.filter((p) => p.support || p.size > 1.3 * 4 * 9);
  t.diagnostic(JSON.stringify({ within: r.stress.within, runs: r.stress.runs, ...r.mechanism, warnings: r.warnings }));
  mechanismHolds(spec, r);
  if (arms.length) assert.deepEqual([joined, r.stress.within], [false, false], JSON.stringify(r.mechanism));
  if (joined) return;
  // It says that a second run was made and did not help, so that a looser limit is no way out
  const second = r.warnings.filter((w) => /optimised again without/.test(w));
  assert.deepEqual([r.stress.runs, r.stress.held], [2, r.stress.limit]);
  assert.equal(second.length, 1, JSON.stringify(r.warnings));
  assert.match(second[0], /that layout is in pieces too, so a looser limit will not join it/);
  assert.ok(!r.warnings.some((w) => /or with a looser stress or strain limit/.test(w)), JSON.stringify(r.warnings));
  if (apart) return;
  // Its filter already spans the cells a hinge needs, so finer cells alone are not what it is told to try
  const said = hingeWarnings(r)[0];
  assert.match(said, /radius is already 3 cells, .* a smaller filter and smaller cells with it \(0\.5 mm\)/);
  if (!corners)
    assert.ok(
      said.includes(`its largest loose piece is about ${loose[0].size} mm² at (${loose[0].at.join(', ')})`),
      said,
    );
});

test('of two layouts in pieces, the one whose push reaches its output is given, so that there is a force to go by', (t) => {
  // The inverter held at four places again, under 0.15%. On Linux the first layout does not join its push to its output,
  // so it has no force. The second, made without the limit, does, though an arm of it is loose
  const inFour = {
      robust: true,
      filter: 3,
      supports: [0.5, 20].flatMap((x) => [0.5, 19.5].map((y) => ({ at: [x, y], size: [2, 1] }))),
    },
    spec = inverter({ ...inFour, strain: 0.0015 }),
    r = optimise(spec),
    { joined, apart } = r.mechanism;
  t.diagnostic(JSON.stringify({ runs: r.stress.runs, held: r.stress.held, ...r.mechanism, warnings: r.warnings }));
  mechanismHolds(spec, r);
  if (joined) return;
  assert.equal(r.stress.runs, 2);
  // Given the first, with no force, the second must have had none either (elsewhere the runs may end otherwise)
  if (r.stress.held !== null) {
    if (apart) assert.ok(optimise(inverter(inFour)).mechanism.apart, 'the layout without the limit reaches its output');
    return;
  }
  assert.equal(apart, undefined, JSON.stringify(r.mechanism));
  assert.ok(r.stress.force > 0);
  assert.match(r.warnings[0], /in pieces too, so a looser limit will not join it, but its push reaches its output/);
});

test('a mechanism with a loose chip beside it is joined, but not within its limit until the chip is taken out, and names it', () => {
  // The inverter with a 2 mm square kept solid at (30, 10), where avoided cells all round it keep it apart: far under
  // its limit by both readings, and drawn in two pieces
  const box = (x, y, w, h) => ({ at: [x, y], size: [w, h] }),
    spec = inverter({
      strain: 0.1,
      filter: 2.5,
      volume: 0.35,
      keep: [box(30, 10, 2, 2)],
      avoid: [box(28.5, 10, 1, 4), box(31.5, 10, 1, 4), box(30, 8.5, 2, 1), box(30, 11.5, 2, 1)],
    }),
    r = optimise(spec);
  mechanismHolds(spec, r);
  const { joined, loose } = r.mechanism;
  assert.ok(Math.max(r.stress.peak, r.stress.drawn.judged) < r.stress.limit, 'under its limit by both readings');
  assert.equal(r.stress.within, false);
  assert.ok(
    loose.some(({ at, support }) => at[0] === 30 && at[1] === 10 && !support),
    JSON.stringify(loose),
  );
  // (elsewhere its run may end otherwise; here the chip is all that is wrong with it)
  if (joined && loose.length === 1)
    assert.match(chipWarnings(r)[0], /has a loose chip beside it: about 5 mm² at \(30, 10\)\./);
});

test('a robust mechanism that its limit breaks into pieces is optimised again without holding it, on cells fine enough', (t) => {
  // A filter of 3 cells, against springs of 5 N/mm. Held to 0.3%, on Linux its hinges stay grey and nothing solid joins
  // the push to the output, so no force could be given. Without the limit it is one piece
  const seen = [],
    spec = inverter({
      robust: true,
      strain: 0.003,
      filter: 3,
      volume: 0.4,
      steps: 330,
      input_spring: 5,
      output: { at: [39.5, 10], size: [1, 2], direction: [-1, 0], spring: 5 },
    }),
    r = optimise(spec, { onStep: (s) => seen.push([s.step, s.steps]) }),
    { runs, held, force, limit } = r.stress;
  t.diagnostic(JSON.stringify({ steps: r.steps, runs, held, force, ...r.mechanism }));
  assert.ok(force > 0, `a force can be given: ${JSON.stringify(r.stress)}`);
  assert.equal(r.mechanism.joined, true);
  near(limit, 0.003 * 2680, 'reported against the limit asked');
  mechanismHolds(spec, r);
  assert.equal(r.steps, seen.length);
  // (where another machine's first run is in one piece, it is kept, and there is no second)
  if (!runs) return assert.ok(r.steps <= 330);
  assert.deepEqual([runs, held], [2, null], 'the layout kept is the second, which held no limit');
  assert.match(
    r.warnings[0],
    /^Held to its limit this mechanism came out in pieces, so it was optimised again without it/,
  );
  // The steps are told as one run's: the second's follow the first's
  assert.deepEqual(
    seen.map(([step]) => step),
    seen.map((_, i) => i + 1),
  );
  assert.ok(seen.every(([step, steps]) => step <= steps) && r.steps > 330 / 2, JSON.stringify(seen.at(-1)));
});

test('a mechanism that comes apart as drawn gives no force or travel, and says why', () => {
  // Stopped at 30 steps, the robust inverter is 40% grey: its solid cells do not join its push to its output, so the
  // part as drawn is hardly loaded (0.0001 MPa), and by the grey design's centres it was given 40.5 N. After one step
  // nothing is solid at all, and the force was Infinity
  for (const [more, apart, why] of [
    [{ robust: true, steps: 30 }, /^(output|support)$/, /no solid cells joining its push to/],
    [{ steps: 1 }, /^push$/, /nothing solid where it is pushed/],
    // (asked to move its output the way it is pushed, it ends as a bar between its two springs: one sound piece)
    [
      { output: { at: [39.5, 10], size: [1, 2], direction: [1, 0], spring: 0.268 } },
      /^support$/,
      /only its springs hold it\. (?!.*(comes apart|says nothing))/,
    ],
  ]) {
    const r = optimise(inverter({ strain: 0.003, ...more }));
    assert.match(givesNone(r), why);
    assert.match(r.stress.drawn.apart, apart);
    assert.deepEqual([r.mechanism.joined, r.mechanism.apart], [false, r.stress.drawn.apart]);
    // With no limit it says so as well, in the words for that
    const said = optimise(inverter(more)).warnings.filter((w) => /cannot be made as drawn/.test(w));
    assert.equal(said.length, 1);
    assert.match(said[0], /smaller cells \(0\.5 mm\)$/);
  }
});

// A part as drawn made by hand, 12 × 8 cells held at its bottom left corner, pushed at the middle of its left end and
// moving its output at the middle of its right; solid cells at 0.95 and empty ones at 0.02 unless given. The filter has no
// reach, so that the part is the densities given, unless one is given; also, more supports
function byHand(cells, { solid = 0.95, empty = 0.02, deep, filter = 0.01, also = [] } = {}) {
  const spec = discretise({
    space: deep ? { at: [6, 4, 2], size: [12, 8, 4] } : { at: [6, 4], size: [12, 8] },
    cell: 1,
    volume: 0.5,
    filter: 1.5,
    ...(deep ? {} : { thickness: 4 }),
    supports: [{ at: deep ? [0.5, 0.5, 2] : [0.5, 0.5], size: deep ? [1, 1, 4] : [1, 1] }, ...also],
    loads: [{ at: deep ? [0.5, 4, 2] : [0.5, 4], size: deep ? [1, 2, 4] : [1, 2], force: deep ? [10, 0, 0] : [10, 0] }],
    input_spring: 1,
    output: {
      at: deep ? [11.5, 4, 2] : [11.5, 4],
      size: deep ? [1, 2, 4] : [1, 2],
      direction: deep ? [-1, 0, 0] : [-1, 0],
      spring: 1,
    },
    material: { E: 2680, nu: 0.36 },
    projection: false,
    stress: 10,
  });
  const { nx, ny, nz } = spec.grid,
    m = model({ ...spec, filter }),
    design = Float64Array.from({ length: nx * ny * (nz || 1) }, (_, e) =>
      cells(e % nx, Math.floor(e / nx) % ny, Math.floor(e / (nx * ny))) ? solid : empty,
    );
  const { apart, corners, outline, loose } = m.drawn(design, 1);
  return { spec, density: m.physical(design, 1), loose, joints: { apart, corners, outline } };
}

test('how a mechanism as drawn is joined is read as its cells and the shape drawn from them join it', () => {
  const none = { apart: undefined, corners: undefined, outline: undefined },
    ends = (i, j) => i < 6 === j < 4, // two blocks that meet at one corner, at the middle
    bar = (i, j) => i < 4 || i > 7 || j === 4;
  for (const [what, cells, densities, joints, loops] of [
    ['one block', () => true, {}, none, 1],
    ['two blocks that meet at a corner', ends, {}, { ...none, corners: true, outline: 'apart' }, 2],
    // (at 1 and 0 the four cells round that corner average half, so the outline just closes on it)
    ['the same, quite solid', ends, { solid: 1, empty: 0 }, { ...none, corners: true }, 1],
    ['a bar one cell thick', bar, {}, { ...none, outline: 'apart' }, 2],
    ['a bar one cell thick, quite solid', bar, { solid: 1, empty: 0 }, none, 1],
    ['two blocks that do not meet', (i) => i < 4 || i > 7, {}, { ...none, apart: 'output' }, 2],
    ['a bar that no support holds', (_, j) => j > 1 && j < 6, {}, { ...none, apart: 'support' }, 1],
  ]) {
    const flat = byHand(cells, densities);
    assert.deepEqual(flat.joints, joints, what);
    assert.equal(
      outlines(flat.spec.grid, flat.density).filter((l) => area(l) > 0).length,
      loops,
      `${what}: its outline`,
    );
  }
  // A solid: the same blocks meet along an edge, and the surface drawn from them is in two pieces
  for (const [what, cells, joints, pieces] of [
    ['one block', () => true, none, 1],
    ['two blocks that meet at an edge', ends, { ...none, corners: true, outline: 'apart' }, 2],
    ['a wall one cell thick', bar, { ...none, outline: 'apart' }, 2],
    ['a wall two cells thick', (i, j) => i < 4 || i > 7 || j === 3 || j === 4, none, 1],
  ]) {
    const solid = byHand(cells, { deep: true }),
      { vertices, faces } = surfaceOf(solid.spec.grid, solid.density),
      piece = vertices.map((_, k) => k),
      root = (k) => (piece[k] === k ? k : (piece[k] = root(piece[k])));
    for (const [a, b, c] of faces) {
      piece[root(a)] = root(b);
      piece[root(b)] = root(c);
    }
    assert.deepEqual(solid.joints, joints, `a solid, ${what}`);
    assert.equal(new Set(faces.map(([a]) => root(a))).size, pieces, `a solid, ${what}: its surface`);
  }
});

test('a loose piece of the shape drawn puts a mechanism in pieces when it can be an arm, and is named as a chip when it cannot', () => {
  // A sound part along the bottom, held at its corner, and beside it in the top two rows of cells a block of its own,
  // under a filter of 1.5 mm. A second support is at the middle of the top edge
  const part = (i, j) => (i < 2 && j < 4) || j === 2 || j === 3,
    also = [{ at: [6.5, 7.5], size: [1, 1] }],
    sound = { apart: undefined, corners: undefined, outline: undefined };
  for (const [what, block, joints, loose, supports = also] of [
    ['nothing beside it', () => false, sound, []],
    ['a chip of two cells by two', (i) => i > 1 && i < 4, sound, [{ support: false }]],
    ['a chip that holds the other support', (i) => i > 5 && i < 8, { ...sound, outline: 'apart' }, [{ support: true }]],
    ['a block of five cells by two', (i) => i < 5, sound, [{ support: false }]],
    ['a bar of twelve cells by two', () => true, { ...sound, outline: 'apart' }, [{ support: false }], []],
    [
      'both a chip and an arm on the other support',
      (i) => (i > 0 && i < 3) || (i > 5 && i < 11),
      { ...sound, outline: 'apart' },
      [{ support: true }, { support: false }],
    ],
  ]) {
    const one = byHand((i, j) => part(i, j) || (j > 5 && block(i)), { filter: 1.5, also: supports }),
      drawn = outlines(one.spec.grid, one.density).filter((l) => area(l) > 0);
    assert.deepEqual(one.joints, joints, what);
    assert.equal(drawn.length, 1 + loose.length, `${what}: its outline`);
    assert.deepEqual(
      (one.loose ?? []).map((p) => ({ support: !!p.support })),
      loose,
      `${what}: ${JSON.stringify(one.loose)}`,
    );
    // Each is placed where a loop of the outline is
    for (const { at } of one.loose ?? [])
      assert.ok(
        drawn.some((l) =>
          [0, 1].every((q) => Math.min(...l.map((v) => v[q])) < at[q] && at[q] < Math.max(...l.map((v) => v[q]))),
        ),
        `${what}: ${at}`,
      );
  }
});
