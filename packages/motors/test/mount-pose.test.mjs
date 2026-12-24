// A motor's mount prints with no supports in the pose it is drawn for, and says which pose that is (issue #405, review
// finding gap-print-without-supports-claims-4). A NEMA 17 or 14 mount printed motor face down used to have a flat
// roof over the boss's pocket (an 8 mm ring with nothing under it); turned over, with the screw heads counterbored,
// each counterbore ended in a flat 1 mm ledge round the screw's hole. printcheck passes those ledges, so the tests also
// read the facets: none facing down may lean past 45° from upright, the bed face aside.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import jscad from '@jscad/modeling';
import { check } from '@rulecad/printcheck';
import { motorModel, mount, mountModel } from '@rulecad/motors';
import { load as loadMotors } from '@rulecad/motors';
// (every rule set these tests read, loaded first: the packages load their sets when asked, issue #509)
await loadMotors();

const { cuboid } = jscad.primitives,
  { subtract } = jscad.booleans,
  { mirrorZ, translate } = jscad.transforms;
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
const tris = (g) =>
  jscad.geometries.geom3
    .toPolygons(g)
    .flatMap((p) =>
      p.vertices.slice(1, -1).map((_, i) => [p.vertices[0], p.vertices[i + 1], p.vertices[i + 2]].map((v) => [...v])),
    );
const troubles = (g) =>
  check(tris(g), PRINTER)
    .filter((f) => f.level === 'warn' || f.level === 'fail')
    .map((f) => `${f.code}: ${f.text}`);
// facets facing down that lean past 45° from upright (a little over, for the facets of a drawn cone), the bed face aside
function overhangs(g) {
  const out = [];
  for (const [a, b, c] of tris(g)) {
    if (Math.max(a[2], b[2], c[2]) < 1e-6) continue;
    const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]],
      v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]],
      n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]],
      L = Math.hypot(...n);
    if (L > 1e-12 && n[2] < 0 && (Math.asin(-n[2] / L) * 180) / Math.PI > 46) out.push(+a[2].toFixed(2));
  }
  return [...new Set(out)];
}
// a 6 mm plate cut for the motor, set on the bed in its pose: motor face down as drawn, or turned over
function part(name, o) {
  const m = motorModel(name),
    plate = 6,
    cut = subtract(cuboid({ size: [60, 60, plate], center: [0, 0, plate / 2] }), mount(m, { plate, ...o }));
  return o.pose === 'outside' ? translate([0, 0, plate], mirrorZ(cut)) : cut;
}

test('a counterbored NEMA 17 mount turned over (pose outside) has no ledge: each counterbore ends in a 45° cone', () => {
  const g = part('nema17', { counterbore: true, pose: 'outside' });
  assert.deepEqual(overhangs(g), [], 'facets leaning past 45° at these heights');
  assert.deepEqual(troubles(g), []);
});

test("a NEMA 17 mount motor face down (the default pose) has no bridge: the boss's pocket ends in a 45° cone", () => {
  for (const counterbore of [false, true]) {
    const g = part('nema17', { counterbore });
    assert.deepEqual(overhangs(g), [], `counterbore ${counterbore}: facets leaning past 45° at these heights`);
    assert.deepEqual(troubles(g), [], `counterbore ${counterbore}`);
  }
  // a pocket shallower than the cone in to the shaft: the 28BYJ-48's closes on the shaft hole inside the plate
  assert.deepEqual(overhangs(part('28byj48', {})), []);
  const roof = mountModel(motorModel('28byj48'), { plate: 6 }).roof;
  assert.equal(roof.through, false);
});

test('mountModel names the pose it is drawn to print in (mount.printable), and warns where it leaves a bridge', () => {
  const said = (name, o) =>
    mountModel(motorModel(name), { plate: 6, ...o }).findings.find((f) => f.code === 'mount.printable');
  const motorDown = said('nema17', { counterbore: true });
  assert.equal(motorDown.level, 'pass', motorDown.text);
  assert.equal(motorDown.values.pose, 'motor');
  assert.match(motorDown.text, /motor's face on the bed/);
  const outside = said('nema17', { counterbore: true, pose: 'outside' });
  assert.equal(outside.level, 'pass', outside.text);
  assert.match(outside.text, /outer face on the bed/);
  assert.match(outside.text, /45° cones/);
  // with no counterbores asked for, it speaks of none
  const plain = said('nema17', { pose: 'outside' });
  assert.equal(plain.level, 'pass', plain.text);
  assert.doesNotMatch(plain.text, /counterbore/);
  assert.match(plain.text, /the boss's pocket opens upward: nothing spans/);
  // motor face down, a recess for the body opens onto the bed with a roof as wide as the body
  const recessed = said('nema17', { recess: 3 });
  assert.equal(recessed.level, 'warn', recessed.text);
  assert.match(recessed.text, /pose: 'outside'/);
  assert.equal(said('nema17', { recess: 3, pose: 'outside' }).level, 'pass');
  // a servo goes through its plate: either face down
  assert.match(said('sg90', {}).text, /either face/);
  assert.throws(
    () => mountModel(motorModel('nema17'), { plate: 6, pose: 'up' }),
    /pose is the face the part prints on/,
  );
});

test("a plate no thicker than the boss's pocket is deep has no roof to cone: mount() still cuts it, and mountModel says it is a hole", () => {
  // a NEMA 17's pocket is 2.4 mm deep (the boss and two layers): through a thinner plate it is a hole, with nothing over it
  const m = motorModel('nema17');
  for (const plate of [1, 1.5, 2.4]) {
    const g = mountModel(m, { plate });
    assert.equal(g.roof, null, `plate ${plate}`);
    assert.equal(g.findings.find((f) => f.code === 'mount.plate').level, 'fail');
    const said = g.findings.find((f) => f.code === 'mount.printable');
    assert.equal(said.level, 'pass', said.text);
    assert.match(said.text, /goes right through the plate/);
    assert.doesNotMatch(said.text, /cone/);
    // (the cone was once drawn with a height of nothing or less, which the modeller refuses)
    const cut = subtract(cuboid({ size: [60, 60, plate], center: [0, 0, plate / 2] }), mount(m, { plate }));
    assert.deepEqual(overhangs(cut), [], `plate ${plate}: facets leaning past 45° at these heights`);
  }
  // a hair thicker, and the cone is there, running out of the far face
  const roofed = mountModel(m, { plate: 2.6 }).roof;
  assert.equal(roofed.through, true);
  assert.ok(roofed.rise > 0 && roofed.rise < 0.3, `a cone ${roofed.rise} mm high`);
  assert.deepEqual(overhangs(part('nema17', {})), []);
});

test('outer face down, a counterbore whose cone will not fit in the plate is refused in plain words, by mountModel and by mount()', () => {
  // an M3 cap head is 3 mm high and its seat's cone 1.25 mm: 4.25 mm into the plate
  const m = motorModel('nema17'),
    thin = { plate: 4, counterbore: true, pose: 'outside' },
    said = mountModel(m, thin).findings.find((f) => f.code === 'mount.printable');
  assert.equal(said.level, 'fail', said.text);
  assert.equal(said.values.seat, 4.25);
  assert.match(said.text, /head's 3 mm and the cone's 1\.25 mm go 4\.25 mm into a plate 4 mm thick/);
  assert.match(said.text, /at least 4\.25 mm thick at the screws, leave the counterbores out, or .*pose: 'motor'/);
  assert.throws(
    () => mount(m, thin),
    (e) => e.message === `mount: ${said.text}` && !/length is the whole hole's/.test(e.message),
  );
  // the same plate prints motor face down, its counterbores opening upward, and a plate that holds the cone is cut
  assert.equal(
    mountModel(m, { ...thin, pose: 'motor' }).findings.find((f) => f.code === 'mount.printable').level,
    'pass',
  );
  assert.ok(mount(m, { ...thin, pose: 'motor' }));
  for (const plate of [4.25, 5]) {
    const o = { plate, counterbore: true, pose: 'outside' };
    assert.equal(mountModel(m, o).findings.find((f) => f.code === 'mount.printable').level, 'pass', `plate ${plate}`);
    const cut = subtract(cuboid({ size: [60, 60, plate], center: [0, 0, plate / 2] }), mount(m, o));
    assert.deepEqual(overhangs(translate([0, 0, plate], mirrorZ(cut))), [], `plate ${plate}`);
  }
});
