// The README's own mount says which way up it prints, and prints that way with no supports (issue #433, review finding
// journey-libraries-17). The review built the README's NEMA 17 in a 5 mm plate: the boss's 22.5 mm pocket opened at
// z = 0 with a flat roof, printcheck warned of a 16.6 mm bridge, and nothing said to turn it over. Since issue #405 the
// mount is drawn for its pose and mountModel says the pose (mount.printable); this holds the review's very case.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import jscad from '@jscad/modeling';
import { check, triangles } from '@rulecad/printcheck';
import { mount, mountModel } from '@rulecad/motors';
import { load as loadMotors } from '@rulecad/motors';
// (every rule set these tests read, loaded first: the packages load their sets when asked, issue #509)
await loadMotors();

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
const { cuboid } = jscad.primitives,
  { subtract } = jscad.booleans;

test("the README's NEMA 17 in a 5 mm plate names the face it prints on", () => {
  const held = mountModel('nema17', { plate: 5 }),
    pose = held.findings.find((f) => f.code === 'mount.printable');
  assert.equal(held.pose, 'motor');
  assert.equal(pose?.level, 'pass', pose?.text);
  assert.equal(pose.values.pose, 'motor');
  assert.match(pose.text, /motor's face on the bed/);
});

test('printed as drawn, that plate needs no supports: no bridge, ledge or underside in mid-air', () => {
  const plate = subtract(cuboid({ size: [50, 50, 5], center: [0, 0, 2.5] }), mount('nema17', { plate: 5 }));
  const faults = check(triangles(plate), PRINTER).filter((f) => f.level === 'warn' || f.level === 'fail');
  assert.deepEqual(
    faults.map((f) => `${f.code}: ${f.text}`),
    [],
  );
});
