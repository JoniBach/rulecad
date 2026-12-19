// lamina.force says the travel in the joint's own units, as the state sets it (#532). The hand drives a body's centre
// along a straight line; a leaf's tip swings on an arc, so its centre goes further than the tip travel the state
// sets, and a leaf set to 11 mm used to read 'driving leaf 12.83 mm'. Now the line reads the state's 11 mm, with the
// hand's own 12.83 mm along its line beside it, and the travel the physics reached, read back through the motion.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import jscad from '@jscad/modeling';
import { lamina, flexureMaterial } from '@rulecad/flexures';

const rect = (x0, y0, x1, y1) =>
  jscad.primitives.rectangle({
    size: [Math.abs(x1 - x0), Math.abs(y1 - y0)],
    center: [(x0 + x1) / 2, (y0 + y1) / 2],
  });
const petg = flexureMaterial({ modulus: 2100, strength: 50 }),
  fdm = { line: 0.42, layer: 0.2, wall_min: 0.84 };
const base = {
  height: 6,
  gap: 0.3,
  material: petg,
  printer: fdm,
  physics: { steps: 12 },
  check: { fe: false, frame: false, across: false, body: false },
};
const forces = (m) => m.findings.filter((f) => f.code === 'lamina.force');

test("a leaf set to 11 mm of tip travel reads 11 mm, the hand's line beside it", async () => {
  const m = await lamina({
    ...base,
    ground: [rect(-8, -8, 0, 8), rect(45, 30, 50, 35)],
    bodies: { tip: rect(30, -2, 37, 2) },
    joints: {
      leaf: {
        kind: 'leaf',
        params: { length: 30, thickness: 0.84, fillet: 1, tip: true, into: 0.84 },
        at: [0, 0],
        from: 'ground',
        to: 'tip',
      },
    },
    states: { bent: { leaf: 11 } },
    sequence: ['rest', 'bent', 'rest'],
  });
  const [f] = forces(m);
  assert.equal(forces(m).length, 1, 'one driven step');
  assert.equal(f.travel, 11);
  assert.equal(f.unit, 'mm');
  assert.ok(Math.abs(f.reached - 11) < 0.11, `the physics took the tip ${f.reached} mm`);
  assert.ok(f.line > 12.5 && f.line < 13.2, `the hand's line ${f.line} mm`);
  assert.match(
    f.text,
    /^rest to bent: driving leaf 11 mm \(its tip; the hand moved 12\.\d+ mm along its line\) takes up to/,
  );
});

test('a slide reads its own millimetres, and a second step its own travel from where the first left it', async () => {
  const m = await lamina({
    ...base,
    ground: [rect(-8, -6, 0.5, 6), rect(-8, 20, 45, 24)],
    bodies: { shuttle: rect(30, -5, 40, 5) },
    joints: {
      guide: {
        kind: 'parallelGuide',
        params: { length: 30, thickness: 0.84, gap: 6, shuttle: 3, base: 3, fillet: 1, into: 0.84 },
        at: [0, 0],
        from: 'ground',
        to: 'shuttle',
      },
    },
    states: { a: { guide: 2 }, b: { guide: -3 } },
    sequence: ['rest', 'a', 'b'],
  });
  const [a, b] = forces(m);
  assert.deepEqual([a.travel, b.travel], [2, 5]);
  for (const f of [a, b]) {
    assert.ok(Math.abs(f.reached - f.travel) < 0.05 * f.travel, `${f.text}: reached ${f.reached}`);
    assert.match(f.text, /driving guide \d mm \(along its axis; the hand moved/);
  }
});

test('a pivot pair reads its turn in degrees, not the millimetres its arm went', async () => {
  // test.mjs's pivot pair: leaves 16 long at 235° and 270°, their lines meeting at the origin, the arm about it
  const L = 16,
    near = 8,
    a = 2.5,
    into = 0.84,
    angles = [235, 270],
    dirs = angles.map((d) => [Math.cos((d * Math.PI) / 180), Math.sin((d * Math.PI) / 180)]);
  const disc = (c, r) => jscad.primitives.circle({ center: c, radius: r, segments: 32 }),
    along = (r) => dirs.map(([c, s]) => [c * r, s * r]);
  const m = await lamina({
    ...base,
    height: 14,
    ground: [jscad.hulls.hull(...along(near + L + a - into).map((p) => disc(p, a)))],
    bodies: { arm: [jscad.hulls.hull(...along(near - a + into).map((p) => disc(p, a)), disc([10, -4], 2))] },
    joints: {
      pair: {
        kind: 'pivotPair',
        params: { length: L, thickness: 0.84, angles, near },
        at: [0, 0],
        from: 'ground',
        to: 'arm',
      },
    },
    states: { turned: { pair: -4 } },
    sequence: ['rest', 'turned'],
  });
  const [f] = forces(m);
  assert.equal(f.travel, 4);
  assert.equal(f.unit, '°');
  assert.ok(Math.abs(f.reached - 4) < 0.2, `the physics turned it ${f.reached}°`);
  assert.match(f.text, /^rest to turned: driving pair 4° \(its turn; the hand moved \d+(\.\d+)? mm along its line\)/);
});
