// Every solid @rulecad/motors draws is closed: each edge of each face has exactly one edge running back along it, so
// Manifold reads it without falling back to JSCAD, and a part cut with it has no seams printcheck takes for holes
// (issue #410). Checked by the edges themselves (test/closed.mjs, no Manifold) and in the manifold engine.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import jscad from '@jscad/modeling';
import { ops } from '@rulecad/shapes';
import { motors, motorModel, motor, motorParts, mount, bore } from '@rulecad/motors';
import { assertClosed } from '../../../test/closed.mjs';
import { load as loadMotors } from '@rulecad/motors';
// (every rule set these tests read, loaded first: the packages load their sets when asked, issue #509)
await loadMotors();

const cases = [];
const add = (name, make) => cases.push([name, make]);
for (const name of motors()) {
  const m = motorModel(name);
  add(`motor ${name}`, () => motor(m));
  add(`motorParts ${name} body`, () => motorParts(m).body);
  if (motorParts(m).shaft) add(`motorParts ${name} shaft`, () => motorParts(m).shaft);
  for (const p of [
    { plate: 5 },
    { plate: 6, counterbore: true },
    { plate: 8, counterbore: true, printer: { fit: 0.15, hole_comp: 0.2, layer: 0.28 } },
    { plate: 4, recess: 10 },
  ])
    add(`mount ${name} ${JSON.stringify(p)}`, () => mount(m, p));
  if (!['servo', 'brushless'].includes(m.type))
    for (const depth of [6, 15]) add(`bore ${name} ${depth} deep`, () => bore(m, { depth }));
}
// a motor of the user's own whose flat is as wide as the shaft (one corner given twice), and one whose flat is a hair
// narrower (the round's steps across a wide arc are not flats to fill back in)
for (const [name, change] of [
  ['nema17', { shaft_flat_across: 5 }],
  ['nema17', { shaft_flat_across: 5, shaft_flat_length: 8 }],
  ['28byj48', { shaft_flat_across: 5, shaft_flat_length: 8 }],
  ['nema17', { shaft_flat_across: 4.95, shaft_flat_length: 8 }],
]) {
  const m = motorModel(name, change),
    tag = `${name} ${JSON.stringify(change)}`;
  add(`motor ${tag}`, () => motor(m));
  add(`bore ${tag}`, () => bore(m, { depth: 15 }));
}

test('every solid motors draws is closed: each edge has one edge running back along it', () => {
  const faults = [];
  for (const [name, make] of cases) {
    try {
      assertClosed(make(), name);
    } catch (e) {
      faults.push(e.message.slice(0, 160));
    }
  }
  assert.deepEqual(faults, [], `${faults.length} of ${cases.length} are not closed`);
});

test('Manifold reads every one without falling back to JSCAD, and mount() through Manifold is closed too', async () => {
  const o = await ops('manifold');
  const touch = jscad.primitives.cuboid({ size: [0.5, 0.5, 0.5], center: [200, 200, 200] });
  const fell = [];
  for (const [name, make] of cases) {
    const before = o.stats.fallbacks;
    o.union(make(), touch);
    if (o.stats.fallbacks > before) fell.push(name);
  }
  assert.deepEqual(fell, [], 'these fell back to JSCAD');
  // a design's own ops: mount's cutters, unioned by Manifold, are read without a fallback and come out closed
  const before = o.stats.fallbacks;
  for (const name of motors())
    assertClosed(mount(motorModel(name), { plate: 6, counterbore: true }, o), `${name} by Manifold`);
  assert.equal(o.stats.fallbacks, before);
});

test('a bore round below its flat fills the circle back in only past the flat, with no slivers along the round', () => {
  // a flat a hair narrower than the shaft: the round's own steps are wide, but they are not flats
  const g = bore(motorModel('nema17', { shaft_flat_across: 4.95, shaft_flat_length: 8 }), { depth: 15 });
  const thin = jscad.geometries.geom3.toPolygons(g).filter(({ vertices: v }) => {
    const n = [0, 0, 0];
    let longest = 0;
    v.forEach((a, i) => {
      const b = v[(i + 1) % v.length];
      n[0] += a[1] * b[2] - a[2] * b[1];
      n[1] += a[2] * b[0] - a[0] * b[2];
      n[2] += a[0] * b[1] - a[1] * b[0];
      longest = Math.max(longest, Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]));
    });
    return Math.hypot(...n) / longest < 0.01; // twice the area over the longest edge: the face's thickness
  });
  assert.equal(thin.length, 0, `${thin.length} faces thinner than a hundredth of a mm`);
  assertClosed(g, 'the bore');
});
