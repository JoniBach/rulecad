// triangles(geom3): a JSCAD solid as the triangle list printcheck, fit and model-link take (issue #431). It reads the
// solid as plain data, so it must give what JSCAD's own geom3.toPolygons gives, transforms and mirrors included, with
// no JSCAD of its own (test/zero-deps.test.mjs holds printcheck to that).
import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import jscad from '@jscad/modeling';
import { triangles, check } from '@rulecad/printcheck';

const { cuboid, cylinder, sphere } = jscad.primitives,
  { translate, rotate, mirrorX, scale } = jscad.transforms,
  { union, subtract } = jscad.booleans,
  { geom3 } = jscad.geometries,
  { measureVolume } = jscad.measurements;

// JSCAD's own faces, cut into fans, as plain numbers
const fromJscad = (g) =>
  geom3
    .toPolygons(g)
    .flatMap((p) =>
      p.vertices.slice(1, -1).map((_, i) => [p.vertices[0], p.vertices[i + 1], p.vertices[i + 2]].map((v) => [...v])),
    );

// the volume the triangles close, by the divergence theorem: positive when their corners run counter-clockwise outside
const volume = (tris) =>
  tris.reduce(
    (s, [a, b, c]) =>
      s +
      (a[0] * (b[1] * c[2] - b[2] * c[1]) - a[1] * (b[0] * c[2] - b[2] * c[0]) + a[2] * (b[0] * c[1] - b[1] * c[0])) /
        6,
    0,
  );

const close = (a, b) => {
  assert.equal(a.length, b.length, 'as many triangles');
  for (let i = 0; i < a.length; i++)
    for (let k = 0; k < 3; k++)
      for (let d = 0; d < 3; d++) assert.ok(Math.abs(a[i][k][d] - b[i][k][d]) < 1e-9, `triangle ${i} corner ${k}`);
};

test("a cube is twelve triangles, the faces JSCAD's toPolygons gives, closing its volume", () => {
  const cube = cuboid({ size: [20, 10, 4], center: [10, 5, 2] }),
    t = triangles(cube);
  assert.equal(t.length, 12);
  close(t, fromJscad(cube));
  assert.ok(Math.abs(volume(t) - 800) < 1e-9);
  for (const tri of t) for (const v of tri) assert.ok(Array.isArray(v) && v.every((x) => typeof x === 'number'));
});

test('a solid moved, turned and scaled: its transforms are applied, as JSCAD applies them', () => {
  const moved = translate([5, -3, 7], rotate([0.3, 0.2, 1.1], scale([2, 1, 0.5], cylinder({ radius: 4, height: 6 }))));
  assert.ok(
    moved.transforms.some((x, i) => x !== (i % 5 === 0 ? 1 : 0)),
    'JSCAD has kept the transforms beside it',
  );
  const t = triangles(moved);
  close(t, fromJscad(moved));
  assert.ok(Math.abs(volume(t) - measureVolume(moved)) < 1e-6);
});

test('a mirrored solid stays the right way out', () => {
  const m = mirrorX(translate([10, 0, 5], cuboid({ size: [6, 4, 2] }))),
    t = triangles(m);
  close(t, fromJscad(m));
  assert.ok(volume(t) > 47.99, 'its volume is positive: the faces point outwards');
});

test('polygons with many corners, booleans and a list of solids', () => {
  const holed = subtract(
    cuboid({ size: [30, 30, 5], center: [15, 15, 2.5] }),
    cylinder({ radius: 5, height: 20, center: [15, 15, 0] }),
  );
  close(triangles(holed), fromJscad(holed));
  assert.ok(Math.abs(volume(triangles(holed)) - measureVolume(holed)) < 1e-6);
  const ball = translate([50, 0, 5], sphere({ radius: 5 })),
    both = triangles([holed, ball]);
  assert.equal(both.length, triangles(holed).length + triangles(ball).length);
  close(triangles(union(cuboid({ size: [2, 2, 2] }))), fromJscad(union(cuboid({ size: [2, 2, 2] }))));
});

test('the triangles go straight to check(): a cube on the bed is a closed solid that fits', () => {
  const found = check(
    triangles(cuboid({ size: [20, 10, 4], center: [10, 5, 2] })),
    { bed: 256, overhang: 45 },
    { slice: false },
  );
  assert.deepEqual(
    found.filter((f) => f.level === 'warn' || f.level === 'fail'),
    [],
  );
  assert.ok(found.some((f) => f.level === 'pass' && /fits the bed/.test(f.text)));
});

test('a 2D shape or anything else without polygons is refused in words that say what to do', () => {
  const square = jscad.primitives.square({ size: 4 });
  assert.throws(() => triangles(square), /takes a JSCAD solid.*extrudeLinear/s);
  assert.throws(() => triangles(null), /takes a JSCAD solid/);
  assert.deepEqual(triangles([]), []);
});
