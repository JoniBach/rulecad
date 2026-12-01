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
