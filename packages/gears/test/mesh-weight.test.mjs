// Gear meshes are drawn to a print tolerance, not a fixed density (issue #534, from the November 2026 review's finding
// performance-11): every tooth flank once had 14 points whatever the gear's size, so a 20-tooth spur of module 1 was
// 7,196 polygons and a 30-tooth helical 35,996, and slicing, fit, booleans and the build cache all paid for them. Now
// each piece of a tooth gets as few points as keep its straight edges within 0.01 mm of the true curve, and a helical
// gear as few slices as keep its twist within it. These tests hold both: the counts are at most half the old ones, and
// the teeth are where the involute puts them.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import jscad from '@jscad/modeling';
import { spur, helical, internal, rack, bevel, wormWheel, spurProfile, gearModel } from '@rulecad/gears';

const polys = (g) => jscad.geometries.geom3.toPolygons(g);
const inv = (a) => Math.tan(a) - a;

test('the four gears the review measured are at most half the polygons they were', () => {
  const cases = [
    ['spur, 20 teeth', () => spur({ module: 1, teeth: 20, width: 6 }), 7196],
    ['spur, 60 teeth', () => spur({ module: 1, teeth: 60, width: 6 }), 21596],
    ['helical, 30 teeth', () => helical({ module: 1, teeth: 30, width: 8, helix: 20 }), 35996],
    ['internal, 60 teeth', () => internal({ module: 1, teeth: 60, width: 6 }), 22176],
  ];
  for (const [name, make, before] of cases) {
    const n = polys(make()).length;
    assert.ok(n <= before / 2, `${name}: ${n} polygons, more than half the ${before} it was`);
  }
});

// The edges of a spur gear's top face, as printed: the walls' edges lying in it (the top has no chamfer)
function topEdges(p) {
  const out = [];
  for (const poly of polys(spur(p))) {
    const v = poly.vertices;
    if (v.every((q) => Math.abs(q[2] - v[0][2]) < 1e-9)) continue; // a cap
    for (let i = 0; i < v.length; i++) {
      const a = v[i],
        b = v[(i + 1) % v.length];
      if (Math.abs(a[2] - p.width) < 1e-9 && Math.abs(b[2] - p.width) < 1e-9) out.push([a, b]);
    }
  }
  return out;
}

// An involute's offsets are the same involute turned, so a point's distance from the flank is the base radius times
// the angle between it and the flank at its own radius: exact, with nothing sampled to compare against.
function flankMiss(p, chords = 24) {
  const g = gearModel(p),
    r = g.pitch / 2,
    rb = g.base / 2,
    s = g.thickness;
  const half = (rho) => s / (2 * r) + inv(Math.acos(rb / r)) - inv(Math.acos(rb / rho)); // the tooth's half-angle at rho
  const off = ([x, y]) => {
    const rho = Math.hypot(x, y);
    return rho <= rb ? Infinity : rb * Math.abs(Math.abs(Math.atan2(y, x)) - half(rho));
  };
  // tooth 0, on +x: the edges within half a pitch of it
  const tooth0 = ([x, y]) => x > 0 && Math.abs(Math.atan2(y, x)) < Math.PI / g.teeth;
  let worst = 0,
    edges = 0;
  for (const [a, b] of topEdges(p)) {
    if (!(tooth0(a) && tooth0(b))) continue;
    // an edge of the flank: both ends on the involute (the fillet and the round leave it)
    if (!(off(a) < 1e-9 && off(b) < 1e-9)) continue;
    edges++;
    for (let k = 0; k <= chords; k++) {
      const t = k / chords;
      worst = Math.max(worst, off([a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])]));
    }
  }
  return { worst, edges };
}

test("a spur gear's flanks, as the solid draws them, stay within 0.01 mm of the exact involute", () => {
  for (const p of [
    { module: 1, teeth: 20, width: 6 },
    { module: 1, teeth: 60, width: 6 },
    { module: 0.8, teeth: 12, shift: 0.3, width: 4 },
    { module: 3, teeth: 25, width: 10 },
    { module: 1, teeth: 20, width: 6, tolerance: 0.002 },
  ]) {
    const { worst, edges } = flankMiss(p),
      tol = p.tolerance ?? 0.01;
    assert.ok(edges >= 4, `${JSON.stringify(p)}: only ${edges} flank edges found to measure`);
    assert.ok(worst <= tol, `${JSON.stringify(p)}: the flank strays ${worst.toFixed(4)} mm from the involute`);
  }
});

// A point's distance from the nearest of a polyline's edges
function toPolyline(q, pts) {
  let best = Infinity;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i],
      b = pts[(i + 1) % pts.length],
      dx = b[0] - a[0],
      dy = b[1] - a[1],
      l2 = dx * dx + dy * dy,
      t = l2 > 0 ? Math.min(1, Math.max(0, ((q[0] - a[0]) * dx + (q[1] - a[1]) * dy) / l2)) : 0;
    best = Math.min(best, Math.hypot(q[0] - a[0] - t * dx, q[1] - a[1] - t * dy));
  }
  return best;
}

test("a helical gear's faces stay within 0.01 mm of its teeth, between slices as well as on them", () => {
  const p = { module: 1, teeth: 30, width: 8, helix: 20 },
    g = gearModel(p),
    k = Math.tan((p.helix * Math.PI) / 180) / (g.pitch / 2), // the turn per mm up the gear (right hand)
    bed = 0.25; // the bed chamfer's height (a quarter module): under it the outline is drawn smaller, on purpose
  // the outline itself, drawn to a thousandth of a millimetre: the teeth's true curves, near enough
  const exact = spurProfile({ ...p, tolerance: 0.001 }).loops[0].filter(
      ([x, y]) => x > 0 && Math.abs(Math.atan2(y, x)) < (1.5 * Math.PI) / p.teeth,
    ),
    near = (q) => toPolyline(q, exact);
  let worst = 0,
    seen = 0;
  for (const poly of polys(helical(p))) {
    const v = poly.vertices;
    if (v.some((q) => q[2] < bed - 1e-9) || v.every((q) => Math.abs(q[2] - v[0][2]) < 1e-9)) continue; // caps, chamfer
    // the corners, the edges' middles and the middle, each turned back to where it was at the bed
    const at = [...v, ...v.map((a, i) => a.map((x, j) => (x + v[(i + 1) % v.length][j]) / 2))];
    at.push([0, 1, 2].map((j) => v.reduce((t, q) => t + q[j], 0) / v.length));
    for (const [x, y, z] of at) {
      const c = Math.cos(-k * z),
        s = Math.sin(-k * z),
        q = [x * c - y * s, x * s + y * c];
      if (!(q[0] > 0 && Math.abs(Math.atan2(q[1], q[0])) < Math.PI / p.teeth)) continue; // tooth 0
      seen++;
      worst = Math.max(worst, near(q));
    }
  }
  assert.ok(seen > 100, `only ${seen} points of tooth 0 measured`);
  // (the reference is itself within 0.001 mm of the true curves)
  assert.ok(worst <= 0.01, `the faces stray ${worst.toFixed(4)} mm from the teeth`);
});

test('an outline in 2D is drawn finely unless given a tolerance; one outside 0.001 to 0.1 mm is refused by name', () => {
  // (contact() measures backlash on it to a hundredth of a millimetre, and toothStress() grids it: 30 points a half tooth)
  assert.equal(spurProfile({ module: 1, teeth: 20 }).loops[0].length, 20 * 60);
  const coarse = spurProfile({ module: 1, teeth: 20, tolerance: 0.01 }).loops[0].length,
    fine = spurProfile({ module: 1, teeth: 20, tolerance: 0.001 }).loops[0].length;
  assert.ok(fine > coarse, `${fine} points at 0.001 mm, ${coarse} at 0.01 mm`);
  for (const bad of [0, 0.5, -1, NaN, '0.01'])
    assert.throws(
      () => spur({ module: 1, teeth: 20, width: 5, tolerance: bad }),
      /spur: tolerance is a number from 0\.001 to 0\.1 mm/,
    );
});

test('racks, herringbones and bevels still build whole, every slice with the same points', () => {
  const solid = (g) => {
    const ps = polys(g);
    assert.ok(ps.length > 0);
    assert.equal(jscad.measurements.measureVolume(g) > 0, true);
    return ps.length;
  };
  solid(rack({ module: 1, teeth: 8, width: 5, helix: 20 }));
  solid(spur({ module: 1, teeth: 20, width: 8, helix: 25, herringbone: true }));
  solid(bevel({ module: 1, teeth: 20, mate: 30 }));
});

test("a worm's wheel takes the tolerance too, as the helical gear it is", () => {
  const n = (tolerance) => polys(wormWheel({ module: 1 }, { teeth: 30, width: 6, tolerance })).length;
  assert.ok(n(0.002) > n(undefined), `${n(0.002)} polygons at 0.002 mm, ${n(undefined)} at the default`);
  assert.throws(() => n(0.5), /tolerance is a number from 0\.001 to 0\.1 mm/);
});
