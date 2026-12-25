// Racks, worms and internal gears are drawn to the print tolerance, as gear flanks are (issue #881, after #534). A
// helical rack was cut into a slice each half millimetre though its teeth run straight up it; a worm's thread had 90
// points a start and 72 slices a turn whatever its size, and strayed further from its true thread than the 0.01 mm the
// rest keep to; and a ring's rim had 96 points whatever its size, so a big one was visibly a polygon. These tests hold
// how far each may stray from its true shape, and that no part takes more slices than that needs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import jscad from '@jscad/modeling';
import { rack, rackProfile, worm, wormModel, internal, internalProfile } from '@rulecad/gears';

const TAU = 2 * Math.PI;
const polys = (g) => jscad.geometries.geom3.toPolygons(g);
const levels = (g) =>
  [...new Set(polys(g).flatMap((q) => q.vertices.map((v) => +v[2].toFixed(6))))].sort((a, b) => a - b);

// How far a point of the plane is from the nearest edge of a line of points (closed when shut)
function toLine(q, pts, shut) {
  let best = Infinity;
  for (let i = 0; i + (shut ? 0 : 1) < pts.length; i++) {
    const a = pts[i],
      b = pts[(i + 1) % pts.length],
      d = [b[0] - a[0], b[1] - a[1]],
      l2 = d[0] ** 2 + d[1] ** 2,
      t = l2 > 0 ? Math.min(1, Math.max(0, ((q[0] - a[0]) * d[0] + (q[1] - a[1]) * d[1]) / l2)) : 0;
    best = Math.min(best, Math.hypot(q[0] - a[0] - t * d[0], q[1] - a[1] - t * d[1]));
  }
  return best;
}
// Points all over a face: its corners, and a grid between them
function over(face, n = 4) {
  const [a, b, c] = face.vertices,
    out = [];
  for (let i = 0; i <= n; i++)
    for (let j = 0; i + j <= n; j++) out.push([0, 1, 2].map((k) => a[k] + ((b[k] - a[k]) * i + (c[k] - a[k]) * j) / n));
  return out;
}
const level = (face) => face.vertices.every((v) => Math.abs(v[2] - face.vertices[0][2]) < 1e-9);

test("a helical rack has a slice only where its teeth turn, and every one of its faces lies on the rack's own", () => {
  const p = { module: 1, teeth: 6, width: 10, helix: 20 },
    bed = 0.25, // the bed chamfer's height, a quarter module
    k = Math.tan((20 * Math.PI) / 180);
  assert.deepEqual(levels(rack(p)), [0, bed, 10], 'a helical rack: the bed, the chamfer and the top');
  assert.deepEqual(levels(rack({ ...p, herringbone: true })), [0, bed, 5, 10], 'a herringbone: its apex too');
  // each face, slid back to where it was at the bed, against the rack's own outline drawn to a thousandth
  const exact = rackProfile({ ...p, tolerance: 0.001 }).loops[0];
  for (const [q, slide] of [
    [p, (z) => k * z],
    [{ ...p, herringbone: true }, (z) => k * Math.min(z, 10 - z)],
  ]) {
    let worst = 0;
    for (const face of polys(rack(q))) {
      if (level(face) || face.vertices.some((v) => v[2] < bed - 1e-9)) continue; // the caps and the chamfer
      for (const [x, y, z] of over(face)) worst = Math.max(worst, toLine([x - slide(z), y], exact, true));
    }
    assert.ok(worst <= 0.01, `${JSON.stringify(q)}: the faces stray ${worst.toFixed(4)} mm`);
  }
});

// The most a worm's faces stray from its true thread: each point turned back down the thread's helix to the section at
// the bed, true being that section as a line of points
function wormMiss(p, truth) {
  const w = wormModel(p),
    sense = p.hand === 'left' ? -1 : 1;
  // (the section's edges filed by degree round the axis, so a point is measured against those by it, not all of them:
  // leaving the others out can only make the miss come out larger, and the test takes a second rather than a minute)
  const SECTORS = 360,
    sector = ([x, y]) => Math.floor(((Math.atan2(y, x) + TAU) / TAU) * SECTORS) % SECTORS,
    by = Array.from({ length: SECTORS }, () => []);
  truth.forEach((a, i) => {
    const b = truth[(i + 1) % truth.length],
      from = sector(a),
      wide = (((sector(b) - from + SECTORS + SECTORS / 2) % SECTORS) - SECTORS / 2) | 0;
    for (let k = -1; k <= Math.abs(wide) + 1; k++)
      by[(from + Math.sign(wide || 1) * k + SECTORS) % SECTORS].push([a, b]);
  });
  const miss = (q) => Math.min(...by[sector(q)].map((edge) => toLine(q, edge, false)));
  let worst = 0;
  for (const face of polys(worm(p))) {
    if (level(face)) continue;
    for (const [x, y, z] of over(face)) {
      const a = (-sense * TAU * z) / w.lead,
        q = [x * Math.cos(a) - y * Math.sin(a), x * Math.sin(a) + y * Math.cos(a)];
      worst = Math.max(worst, miss(q));
    }
  }
  return worst;
}

test("a worm's faces stay within the tolerance of the basic rack's thread, between slices as well as on them", () => {
  for (const p of [
    { module: 1, length: 2, flanks: 'standard' },
    { module: 2, starts: 2, length: 4, flanks: 'standard' },
    { module: 1.5, length: 2, flanks: 'standard', hand: 'left' },
    { module: 1, length: 2, flanks: 'standard', tolerance: 0.03 },
  ]) {
    // the true section across the axis, from the rack's own outline: a space of the rack at angle 0, a pitch of it for
    // each start round the worm
    const w = wormModel(p),
      pitch = Math.PI * p.module,
      starts = p.starts ?? 1,
      sense = p.hand === 'left' ? -1 : 1,
      top = rackProfile({ module: p.module, teeth: 4, backlash: w.backlash })
        .loops[0].slice(2)
        .filter(([x]) => x >= pitch - 1e-9 && x <= 2 * pitch + 1e-9)
        .sort((a, b) => a[0] - b[0]);
    const truth = [];
    for (let s = 0; s < starts; s++)
      for (let i = 1; i < top.length; i++)
        for (let j = 0; j < 40; j++) {
          const x = top[i - 1][0] + ((top[i][0] - top[i - 1][0]) * j) / 40 - pitch,
            y = top[i - 1][1] + ((top[i][1] - top[i - 1][1]) * j) / 40,
            t = (-sense * TAU * (x + s * pitch)) / w.lead;
          truth.push([(w.pitch / 2 + y) * Math.cos(t), (w.pitch / 2 + y) * Math.sin(t)]);
        }
    const worst = wormMiss(p, truth),
      tol = p.tolerance ?? 0.01;
    assert.ok(worst <= tol, `${JSON.stringify(p)}: the thread strays ${worst.toFixed(4)} mm`);
    assert.ok(worst > tol / 3, `${JSON.stringify(p)}: drawn far finer than asked, ${worst.toFixed(4)} mm`);
  }
});

test('a big worm, and one asked for finely, keep to the tolerance at the corners and roots of the thread too', () => {
  // (the section was read at 360 places a pitch off a rack of a fixed count of points, whatever the size and the
  // tolerance: 0.021 mm out at module 5, 0.044 mm at module 10, and 0.004 mm at module 1 when asked for 0.001)
  const FINE = 50; // the true rack: drawn fifty times over to 0.002 mm, and brought back to size
  for (const p of [
    { module: 5, length: 8 },
    { module: 10, length: 15 },
    { module: 5, starts: 3, length: 8, hand: 'left', tolerance: 0.002 },
    { module: 1, length: 1, tolerance: 0.001 },
  ]) {
    const w = wormModel({ ...p, flanks: 'standard' }),
      pitch = Math.PI * p.module,
      sense = p.hand === 'left' ? -1 : 1,
      tol = p.tolerance ?? 0.01,
      rackAt = rackProfile({ module: p.module * FINE, teeth: 4, backlash: w.backlash * FINE, tolerance: 0.002 })
        .loops[0].slice(2)
        .map(([x, y]) => [x / FINE, y / FINE])
        .filter(([x]) => x >= pitch - 1e-9 && x <= 2 * pitch + 1e-9);
    const bed = polys(worm({ ...p, flanks: 'standard' }))
      .filter((f) => !level(f))
      .flatMap((f) => f.vertices)
      .filter((v) => Math.abs(v[2]) < 1e-9)
      .map(([x, y]) => [x, y])
      .sort((a, b) => Math.atan2(a[1], a[0]) - Math.atan2(b[1], b[0]));
    let worst = 0;
    for (const [x, y] of rackAt) {
      const t = (-sense * TAU * (x - pitch)) / w.lead,
        r = w.pitch / 2 + y;
      worst = Math.max(worst, toLine([r * Math.cos(t), r * Math.sin(t)], bed, true));
    }
    assert.ok(worst <= tol, `${JSON.stringify(p)}: the thread strays ${worst.toFixed(4)} mm`);
  }
});

test("a worm's laid-back thread keeps to the tolerance too, and takes the one it is given", () => {
  const bedLoop = (p) => {
    const at = polys(worm({ ...p, tolerance: 0.001 }))
      .filter((f) => !level(f))
      .flatMap((f) => f.vertices)
      .filter((v) => Math.abs(v[2]) < 1e-9);
    return at.map(([x, y]) => [x, y]).sort((a, b) => Math.atan2(a[1], a[0]) - Math.atan2(b[1], b[0]));
  };
  for (const p of [
    { module: 1, length: 2 },
    { module: 1.5, starts: 2, length: 3, hand: 'left' },
  ]) {
    const worst = wormMiss(p, bedLoop(p)); // (the reference is itself within a thousandth of the true thread)
    assert.ok(worst <= 0.011, `${JSON.stringify(p)}: the thread strays ${worst.toFixed(4)} mm`);
  }
  const n = (tolerance) => polys(worm({ module: 1, length: 4, tolerance })).length;
  assert.ok(n(0.03) < n(undefined) && n(undefined) < n(0.003), 'coarser when told, finer when told');
  assert.throws(() => n(0.5), /worm: tolerance is a number from 0\.001 to 0\.1 mm/);
});

test("a ring's rim stays within the tolerance of its circle whatever its size, and measures its own width", () => {
  for (const p of [
    { module: 0.5, teeth: 30, width: 3 },
    { module: 1, teeth: 60, width: 3 },
    { module: 2, teeth: 100, width: 3 },
    { module: 2, teeth: 100, width: 3, helix: 20 },
    { module: 2, teeth: 100, width: 3, tolerance: 0.05 },
  ]) {
    const r = internalProfile(p).model.rim / 2,
      tol = p.tolerance ?? 0.01;
    let least = Infinity;
    for (const face of polys(internal(p))) {
      if (level(face) || !face.vertices.every((v) => v[2] > 0.5 - 1e-9 && Math.hypot(v[0], v[1]) > r - 0.2)) continue;
      for (const [x, y] of over(face)) least = Math.min(least, Math.hypot(x, y));
    }
    assert.ok(r - least <= tol + 1e-9, `${JSON.stringify(p)}: the rim's flats lie ${(r - least).toFixed(4)} mm in`);
    const [lo, hi] = jscad.measurements.measureBoundingBox(internal({ ...p, helix: 0 }));
    for (const k of [0, 1]) assert.ok(Math.abs(hi[k] - lo[k] - 2 * r) < 1e-6, `${hi[k] - lo[k]} mm across`);
  }
  // an outline in 2D is as fine as it was unless told
  assert.equal(internalProfile({ module: 1, teeth: 60 }).loops[0].length, 96);
});
