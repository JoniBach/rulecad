// Seats going up from the bed print with no bridge past the printer's limit (issue #393, review finding
// gap-print-without-supports-claims-5). These seats give geometry only, so printcheck alone judges them: each is cut
// from a 30 mm block in its print pose. A plain bearing's or a pulley's bore, a linear bearing's rod hole, and a ball
// bearing seat's relief going through used to end in a flat roof as wide as the bore (8.5, 10 and 18.5 mm).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import jscad from '@jscad/modeling';
import { check } from '@rulecad/printcheck';
import { plainBearing, pulleyBore, lm8uuPocket, bearingSeat, nutPocket } from '@rulecad/shapes';

const { cuboid } = jscad.primitives,
  { subtract } = jscad.booleans;
const tris = (g) =>
  jscad.geometries.geom3
    .toPolygons(g)
    .flatMap((p) =>
      p.vertices.slice(1, -1).map((_, i) => [p.vertices[0], p.vertices[i + 1], p.vertices[i + 2]].map((v) => [...v])),
    );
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
// the X1C's fits, as the seats read them
const P = { hole_comp: 0.1, fit: 0.2, press: 0.05, slip: 0.1, layer: 0.2 };
const H = 30,
  block = cuboid({ size: [50, 50, H], center: [0, 0, H / 2] });
const troubles = (g) =>
  check(tris(g), PRINTER)
    .filter((f) => f.level !== 'pass' && f.level !== 'info')
    .map((f) => `${f.code}: ${f.text}`);
const b608 = { bore: 8, outer_diameter: 22, width: 7 },
  lm8 = { bore: 8, outer_diameter: 15, length: 24 };

test('a bore going up from the bed that stops inside the part ends in a 45° cone', () => {
  for (const [what, cut] of [
    ['a plain bearing for an 8 mm shaft, 20 mm up', plainBearing(8, { length: 20, printer: P, into: '+z' })],
    ["a pulley's 5 mm bore, 20 mm up", pulleyBore({ bore: 5 }, { length: 20, printer: P, into: '+z' })],
    ['an LM8UU pocket, up from the bed', lm8uuPocket(lm8, { printer: P, into: '+z' })],
    ['a blind 608 seat, up from the bed', bearingSeat(b608, { printer: P, into: '+z' })],
  ])
    assert.deepEqual(troubles(subtract(block, cut)), [], what);
});

test('a seat going through runs out of the thickness given, and past it ends in a cone', () => {
  for (const [what, cut] of [
    [
      'a 608 seat through a 30 mm part',
      bearingSeat(b608, { printer: P, into: '+z', through: true, relief: 5, thickness: H }),
    ],
    // told no thickness, the relief runs 5 mm past the seat: in a thicker part it ends in a cone, not a roof
    ['a 608 seat through, no thickness given', bearingSeat(b608, { printer: P, into: '+z', through: true, relief: 5 })],
    ['an LM8UU pocket through a 30 mm part', lm8uuPocket(lm8, { printer: P, into: '+z', through: true, thickness: H })],
    ['an LM8UU pocket through, no thickness given', lm8uuPocket(lm8, { printer: P, into: '+z', through: true })],
    ['a plain bearing through, 20 mm given', plainBearing(8, { length: 20, through: true, printer: P, into: '+z' })],
  ])
    assert.deepEqual(troubles(subtract(block, cut)), [], what);
  // through the thickness given: open at the top face, as wide as the relief
  const seat = bearingSeat(b608, { printer: P, into: '+z', through: true, relief: 5, thickness: H }),
    top = jscad.measurements.measureBoundingBox(seat)[1][2];
  assert.ok(top >= H + 0.1 - 1e-6, `the relief runs out of the top face: ${top}`);
  assert.throws(
    () => bearingSeat(b608, { printer: P, into: '+z', thickness: H }),
    /thickness is for a seat that goes through/,
  );
  assert.throws(
    () => lm8uuPocket(lm8, { printer: P, into: '+z', through: true, thickness: 25 }),
    /a part 25 mm thick has no room past the bearing's/,
  );
});

test("a nut pocket on its side, given the printer's bridge, rises to a flat that wide", () => {
  // an M8 nut, 13.1 mm across its flats as drawn: its top flat is 7.56 mm long, past a 5 mm bridge
  const at = [-25, 0, 15],
    flat = (g) =>
      Math.max(
        0,
        ...check(tris(g), PRINTER)
          .filter((f) => f.code === 'print.bridge')
          .map((f) => f.values.span),
      );
  const bare = subtract(block, nutPocket({ flats: 13.1, height: 7, hole: 8.6, at, into: '+x' })),
    risen = subtract(block, nutPocket({ flats: 13.1, height: 7, hole: 8.6, at, into: '+x', bridge: 4 }));
  assert.ok(
    troubles(bare).some((t) => /^print\.bridge/.test(t)),
    'with no bridge given, the flat top as it was',
  );
  assert.deepEqual(troubles(risen), []);
  assert.ok(flat(risen) <= 4 + 0.05, `a ${flat(risen)} mm bridge`);
});
