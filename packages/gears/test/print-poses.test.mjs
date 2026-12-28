// Worms and helical gears print with no supports in the pose they are drawn in (issue #405, review findings
// gap-print-without-supports-claims-3 and -9). A worm stood on its end used to have the rack's own flank facing down,
// 70° from upright, and printable() refused a worm; a helical gear's bed chamfer turned with the helix, so one flank
// of it leaned atan(1 + tan β) from upright (58° at a 30° helix) while gear.helix said it printed with no supports.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import jscad from '@jscad/modeling';
import { check } from '@rulecad/printcheck';
import { worm, wormModel, wormMesh, spur, helical, herringbone, rack, gearModel, printable } from '@rulecad/gears';

const PRINTER = {
  bed: 256,
  overhang: 45,
  layer: 0.2,
  support_gap: 0.2,
  bridge: 5,
  line: 0.42,
  print_gap: 0.3,
  foot: 0.15,
};
const PR = { line: 0.42, layer: 0.2 };
const polygons = (g) => jscad.geometries.geom3.toPolygons(g);
const tris = (g) =>
  polygons(g).flatMap((p) =>
    p.vertices.slice(1, -1).map((_, i) => [p.vertices[0], p.vertices[i + 1], p.vertices[i + 2]].map((v) => [...v])),
  );
// what printcheck, slicing at 0.2 mm layers, says needs supports
const troubles = (g) =>
  check(tris(g), PRINTER)
    .filter((f) => f.level === 'warn' || f.level === 'fail')
    .map((f) => `${f.code}: ${f.text}`);
// the steepest a facet facing down leans from upright, leaving out the bed face itself
function steepest(g) {
  let most = 0;
  for (const [a, b, c] of tris(g)) {
    if (Math.max(a[2], b[2], c[2]) < 1e-6) continue;
    const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]],
      v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]],
      n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]],
      L = Math.hypot(...n);
    if (L > 1e-12 && n[2] < 0) most = Math.max(most, (Math.asin(-n[2] / L) * 180) / Math.PI);
  }
  return most;
}

test('a worm stood on its end slices with no overhang: the flank facing down is laid back to 45°', () => {
  const g = worm({ module: 1, starts: 1, length: 20 });
  assert.deepEqual(troubles(g), [], 'module 1, one start, 20 mm long');
  const w = wormModel({ module: 1 });
  assert.equal(w.flanks, 'printed');
  assert.ok(Math.abs(w.print.lean - 45) < 0.01, `the flank facing down leans ${w.print.lean}°`);
  assert.ok(w.print.crest > 0.5 && w.print.crest < 1, `the crest comes lower: ${w.print.crest} mm over the pitch line`);
  // the rack's own flank, kept on request, leans 70° and is said to need supports
  const std = wormModel({ module: 1, flanks: 'standard' });
  assert.ok(Math.abs(std.print.lean - 70) < 0.01, `the standard flank leans ${std.print.lean}°`);
  assert.throws(() => wormModel({ module: 1, flanks: 'flat' }), /flanks is 'printed'/);
  assert.throws(() => wormModel({ module: 1, overhang: 90 }), /overhang is the steepest/);
});

test("a worm's laid-back thread only takes material away: it lies inside the rack's own thread", () => {
  for (const p of [
    { module: 1, length: 4 },
    { module: 1.5, starts: 2, length: 6, hand: 'left' },
  ]) {
    // the section at the bed face: each point the laid-back thread is drawn through, against the rack's own thread at
    // the same angle (each is drawn at angles of its own, so the rack's is read between two points, drawn to 0.001 mm)
    const at0 = (g) =>
      polygons(g)
        .flatMap((q) => q.vertices)
        .filter((v) => Math.abs(v[2]) < 1e-9)
        .map((v) => [Math.atan2(v[1], v[0]), Math.hypot(v[0], v[1])])
        .sort((a, b) => a[0] - b[0]);
    const std = at0(worm({ ...p, flanks: 'standard', tolerance: 0.001 })),
      laid = at0(worm(p));
    const rackAt = (t) => {
      const i = Math.max(
          1,
          std.findIndex(([a]) => a >= t),
        ),
        [a, b] = [std[i - 1], std[i]];
      return b[0] - a[0] < 1e-9 ? b[1] : a[1] + ((b[1] - a[1]) * (t - a[0])) / (b[0] - a[0]);
    };
    let lower = 0;
    for (const [t, r] of laid) {
      if (t < std[0][0] || t > std.at(-1)[0]) continue; // (the gap where the angle comes round, with no point past it)
      assert.ok(r <= rackAt(t) + 1e-3, `at ${t} rad the laid-back thread reaches ${r}, past ${rackAt(t)}`);
      if (r < rackAt(t) - 1e-3) lower++;
    }
    assert.ok(lower > 0 && lower < laid.length, `${lower} of ${laid.length} points laid back`);
  }
});

test('printable() takes a worm and names the pose it prints in (gear.pose)', () => {
  const ok = printable(wormModel({ module: 1 }), PR, 20),
    pose = ok.find((f) => f.code === 'gear.pose');
  assert.equal(pose.level, 'pass', pose.text);
  assert.equal(pose.values.pose, 'standing');
  assert.match(pose.text, /standing on its end/);
  assert.match(pose.text, /turn the worm clockwise, seen from its top end/);
  assert.match(
    printable(wormModel({ module: 1, hand: 'left' }), PR, 20).find((f) => f.code === 'gear.pose').text,
    /anticlockwise/,
  );
  // the rack's own flank: a warn with the angle and the area that needs supports
  const bad = printable(wormModel({ module: 1, flanks: 'standard' }), PR, 20).find((f) => f.code === 'gear.pose');
  assert.equal(bad.level, 'warn');
  assert.match(bad.text, /leans 70° from upright/);
  assert.ok(bad.values.area > 300 && bad.values.area < 500, `about ${bad.values.area} mm² under the flank`);
  // a printer that lays less than the worm was laid back to: the whole laid-back flank is past its limit, and the
  // warn counts it (it once said "about 0 mm²", counting only what leans past the worm's own 45°)
  const tight = printable(wormModel({ module: 1 }), { ...PR, overhang: 40 }, 20).find((f) => f.code === 'gear.pose');
  assert.equal(tight.level, 'warn');
  assert.match(tight.text, /leans 45° from upright, past the 40° the printer lays/);
  assert.ok(tight.values.area > 280 && tight.values.area < 380, `about ${tight.values.area} mm² under the flank`);
  assert.match(tight.text, /overhang: 40/);
  // the model's flank, by the degree, holds what sag is counted from
  const std = wormModel({ module: 1, flanks: 'standard' }),
    past = std.print.flank.reduce((sum, [deg, area]) => (deg > 45.5 ? sum + area : sum), 0);
  assert.ok(Math.abs(past - std.print.sag) < 1e-3, `${past} mm² a mm past 45°, sag ${std.print.sag}`);
  assert.equal(wormModel({ module: 1 }).print.sag, 0);
});

test('a worm laid back for printing still meshes: the flank that drives gives a contact ratio over 1.2', () => {
  for (const [w, teeth] of [
    [{ module: 1 }, 30],
    [{ module: 1 }, 20],
    [{ module: 1.5, starts: 2 }, 20],
  ]) {
    const f = wormMesh(w, { teeth }).findings.find((x) => x.code === 'worm.flanks');
    assert.equal(f.level, 'info', f.text);
    assert.ok(f.values.contact > 1.2 && f.values.contact < f.values.full, JSON.stringify(f.values));
  }
  assert.equal(
    wormMesh({ module: 1, flanks: 'standard' }, { teeth: 30 }).findings.some((x) => x.code === 'worm.flanks'),
    false,
  );
});

test("a 30° helical gear's bed chamfer leans no more than a spur gear's, and slices clean", () => {
  // a spur gear's chamfer is 45° on its flanks; its steepest facet, at the tip's round, leans a little more (about 47°)
  assert.ok(steepest(spur({ module: 1.5, teeth: 20, width: 8 })) < 47.5);
  // how much more hangs on how finely the round is drawn: a twisted gear's outline is drawn to half the tolerance (the
  // twist takes the other half, issue #534), so it is held to a spur gear drawn as finely
  const flat = steepest(spur({ module: 1.5, teeth: 20, width: 8, tolerance: 0.005 }));
  assert.ok(flat < 47.5, `the spur gear's steepest facet leans ${flat.toFixed(1)}°`);
  const g = helical({ module: 1.5, teeth: 20, width: 8, helix: 30 });
  assert.ok(steepest(g) <= flat + 0.1, `a facet leans ${steepest(g).toFixed(1)}° from upright`);
  assert.deepEqual(troubles(g), []);
  for (const [what, s, straight] of [
    ['a 45° helical gear', helical({ module: 1.5, teeth: 20, width: 8, helix: 45 }), flat],
    ['a herringbone', herringbone({ module: 1.5, teeth: 20, width: 8 }), flat],
    // (a rack's chamfer at its tips' round leans about 48°, straight or helical)
    [
      'a helical rack',
      rack({ module: 1, teeth: 10, width: 6, helix: 30 }),
      steepest(rack({ module: 1, teeth: 10, width: 6 })),
    ],
  ])
    assert.ok(steepest(s) <= straight + 0.1, `${what}: a facet leans ${steepest(s).toFixed(1)}° from upright`);
});

test('gear.helix judges the bed chamfer as well as the flank', () => {
  const g = gearModel({ module: 1.5, teeth: 20, helix: 30 });
  const ok = printable(g, PR, 8).find((f) => f.code === 'gear.helix');
  assert.equal(ok.level, 'pass');
  assert.match(ok.text, /bed chamfer 45°/);
  // a printer that lays 40° at most: the 45° chamfer is past it, though the flank (32°) is not
  const tight = printable(g, { ...PR, overhang: 40 }, 8).find((f) => f.code === 'gear.helix');
  assert.equal(tight.level, 'warn');
  assert.match(tight.text, /bed chamfer leans 45°/);
});
