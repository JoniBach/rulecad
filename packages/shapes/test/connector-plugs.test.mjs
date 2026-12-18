// A case's port is checked by fitting the cable's plug through it: plug() draws a connector's plug and overmould from
// its rule set (usb-c, usb-a, micro-usb, barrel-jack-5-5), pushed home in its socket, and a port cut with wallOpening
// either clears it or overlaps it. wallOpening's at is the opening's centre, so a port placed by its bottom edge sits
// half its height low: 3.45 mm for a USB-C port 6.9 mm tall, which the plug finds as an overlap (issue #536).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import jscad from '@jscad/modeling';
import * as S from '@rulecad/shapes';

const { cuboid } = jscad.primitives,
  { subtract, intersect } = jscad.booleans,
  { measureVolume, measureBoundingBox } = jscad.measurements;

// A rule set as a design reads it: each rule's value by its name (v['usb-c'].overmould_width)
const set = (name) =>
  Object.fromEntries(
    Object.entries(JSON.parse(fs.readFileSync(new URL(`../../rules/${name}.json`, import.meta.url), 'utf8')).rules).map(
      ([k, r]) => [k, r.value],
    ),
  );
const usbc = set('usb-c');
const FIT = 0.2, // clearance each side of the overmould
  WALL = 2, // the case's wall, from y = 0 (outside) to y = WALL (inside)
  CENTRE = 10, // the socket's mouth, its centre this high
  BRIDGE = 10;
const width = usbc.overmould_width + 2 * FIT, // 12.75
  height = usbc.overmould_height + 2 * FIT; // 6.9

// The wall with a port whose `at` is `z` high, and the plug in the socket behind it, its mouth at the wall's inside
function port(z) {
  const wall = cuboid({ size: [40, WALL, 24], center: [0, WALL / 2, 12] });
  const cut = S.wallOpening({ width, height, depth: WALL, at: [0, 0, z], into: '+y', bridge: BRIDGE });
  return { wall: subtract(wall, cut), plug: S.plug(usbc, { at: [0, WALL, CENTRE], into: '+y' }) };
}
const overlap = (a, b) => measureVolume(intersect(a, b));

test("a USB-C port with at on its centre clears the kit's plug, and one placed by its bottom edge is 3.45 mm low and hits it", () => {
  const right = port(CENTRE);
  assert.equal(overlap(right.wall, right.plug), 0, 'the port placed by its centre clears the plug');
  // and by its fit, all round: a plug grown by just under the fit each side still clears
  const grown = S.plug(
    { ...usbc, overmould_width: usbc.overmould_width + 1.9 * FIT, overmould_height: usbc.overmould_height + 1.9 * FIT },
    { at: [0, WALL, CENTRE], into: '+y' },
  );
  assert.equal(overlap(right.wall, grown), 0, 'clear by the fit all round');

  const low = port(CENTRE - height / 2); // at put on the opening's bottom edge, as the README once read
  assert.equal(CENTRE - (CENTRE - height / 2), 3.45);
  const v = overlap(low.wall, low.plug);
  assert.ok(v > 10, `the low port hits the plug's overmould (${v.toFixed(3)} mm³)`);
});

test("plug() draws the shell into the socket and the overmould back out of its mouth, the overmould's full size", () => {
  const p = S.plug(usbc, { at: [1, 2, 3], into: '+y' });
  const [lo, hi] = measureBoundingBox(p);
  const near = (a, b) => Math.abs(a - b) < 1e-6;
  assert.ok(near(hi[1], 2 + usbc.plug_length), 'the shell runs plug_length into the socket');
  assert.ok(near(lo[1], 2 - usbc.overmould_length), 'the overmould runs back out overmould_length');
  assert.ok(near(hi[0] - lo[0], usbc.overmould_width) && near(hi[2] - lo[2], usbc.overmould_height), 'lying flat');
  assert.deepEqual(p.overmould, [12.35, 6.5]);
  // going in along x, it still lies flat; up, its width is along x
  const [xl, xh] = measureBoundingBox(S.plug(usbc, { into: '-x', length: 5 }));
  assert.ok(near(xh[0], 5) && near(xl[0], -usbc.plug_length) && near(xh[2] - xl[2], usbc.overmould_height));
  const [zl, zh] = measureBoundingBox(S.plug(usbc, { into: '+z' }));
  assert.ok(near(zh[0] - zl[0], usbc.overmould_width) && near(zh[2], usbc.plug_length));
  // every kit connector draws, the barrel jack round
  for (const name of ['usb-a', 'micro-usb', 'barrel-jack-5-5']) assert.ok(measureVolume(S.plug(set(name))) > 0, name);
  const [bl, bh] = measureBoundingBox(S.plug(set('barrel-jack-5-5')));
  assert.ok(Math.abs(bh[0] - bl[0] - 10) < 0.05, 'the barrel plug grip, 10 mm round');
});

test('plug() refuses a set it cannot draw, by name', () => {
  assert.throws(() => S.plug(), /plug: give it a connector's rule set/);
  assert.throws(() => S.plug({ ...usbc, plug_length: undefined }), /plug: plug_length is a size above 0 mm/);
  assert.throws(() => S.plug({ ...usbc, overmould_width: 5 }), /plug: a 8.25 x 2.4 mm plug is bigger than its 5 x 6.5/);
  assert.throws(() => S.plug(usbc, { length: 0 }), /plug: length is a size above 0 mm \(got 0\)/);
  assert.throws(() => S.plug(usbc, { into: 'y' }), /plug: into must be/);
});
