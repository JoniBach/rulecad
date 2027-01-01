// An overhang warning says where the overhang is (#1188): it gave an area alone, and a maker wrote a slicer of their own
// to find a slope drawn the wrong way round. Each of the biggest few places is told with a point on it and its height.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import jscad from '@jscad/modeling';
import { check, islands, triangles } from '@rulecad/printcheck';
import { absClose, firstByCode } from '../../../test/assert.mjs';

const { polygon } = jscad.primitives,
  { extrudeLinear, extrudeRotate } = jscad.extrusions,
  { translate, rotateX } = jscad.transforms;
const printer = { bed: 256, overhang: 45, layer: 0.2, support_gap: 0.2, bridge: 5, line: 0.42 };
// A post 10 mm wide and 20 high, `long` mm along y from y, with a lip on its +x side: from z 10 it leans out 60° from
// upright over `out` mm, then is upright to the top
const lipped = (x, y, long, out) => {
  const rise = out / Math.tan(Math.PI / 3),
    side = polygon({
      points: [
        [x, 0],
        [x + 10, 0],
        [x + 10, 10],
        [x + 10 + out, 10 + rise],
        [x + 10 + out, 20],
        [x, 20],
      ],
    });
  return translate([0, y + long, 0], rotateX(Math.PI / 2, extrudeLinear({ height: long }, side)));
};
const two = triangles([lipped(0, 0, 30, 6), lipped(40, 0, 10, 4)]);
const said = (found, code = 'print.overhang.sliced') => firstByCode(found, code);

test('two overhangs apart are each told, the bigger first, with a place on each', () => {
  const x = said(check(two, printer));
  assert.equal(x.level, 'warn');
  const [big, small] = x.values.places;
  assert.equal(x.values.places.length, 2);
  assert.equal(x.values.more, 0);
  absClose(big.area + small.area, x.values.area, 1e-6, 'the places together');
  assert.ok(big.area > small.area);
  // on the lip, near its middle: x 10 to 16 on the one and 50 to 54 on the other
  for (const [place, x0, out, y] of [
    [big, 10, 6, 15],
    [small, 50, 4, 5],
  ]) {
    assert.ok(place.at[0] > x0 && place.at[0] < x0 + out, `${place.at}`);
    absClose(place.at[1], y, 2, 'along the lip');
    const slope = 10 + (place.at[0] - x0) / Math.tan(Math.PI / 3);
    absClose(place.at[2], slope, 0.3, 'on the slope');
    assert.ok(place.z[0] >= 10 && place.z[1] <= 10 + out / Math.tan(Math.PI / 3) + 0.2, `${place.z}`);
  }
  assert.deepEqual(x.at, big.at);
  assert.match(x.text, /The largest: [\d.]+ mm² at \(1\d(\.\d)?, 1\d(\.\d)?\), z 10\.\d to 13\.\d; [\d.]+ mm² at \(5/);
});

test('one overhang alone is said where it is, and a place is on it where its middle is not', () => {
  const x = said(check(triangles(lipped(0, 0, 30, 6)), printer));
  assert.match(x.text, /It is at \(1\d(\.\d)?, 1\d(\.\d)?\), z 10\.\d to 13\.\d$/);
  // a collar round a post: the middle of its overhang is inside the post
  const collar = triangles(
    extrudeRotate(
      { segments: 64 },
      polygon({
        points: [
          [0, 0],
          [5, 0],
          [5, 10],
          [12, 12],
          [12, 15],
          [0, 15],
        ],
      }),
    ),
  );
  const [place] = said(check(collar, printer)).values.places;
  assert.ok(Math.hypot(place.at[0], place.at[1]) > 5, `${place.at}`);
});

test('of many, the three biggest are told and the rest counted', () => {
  const many = triangles([30, 25, 20, 10, 10].map((long, i) => lipped(40 * i, 0, long, 6))),
    x = said(check(many, { ...printer, bed: 300 }));
  assert.equal(x.values.places.length, 3);
  assert.equal(x.values.more, 2);
  assert.match(x.text, /; and 2 more$/);
  assert.deepEqual(
    x.values.places.map((p) => Math.floor(p.at[0] / 40)),
    [0, 1, 2],
  );
});

test('the faces not sliced say where too, and a note of them does', () => {
  const warned = said(check(two, { bed: 256, overhang: 45 }, { slice: false }), 'print.overhang');
  for (const x of [warned, said(check(two, printer), 'print.overhang')]) {
    assert.equal(x.values.places.length, 2);
    absClose(x.values.places[0].area, (30 * 6) / Math.sin(Math.PI / 3), 1e-3, 'the bigger slope');
    assert.ok(x.at[0] > 10 && x.at[0] < 16 && x.at[1] > 0 && x.at[1] < 30, `${x.at}`);
    absClose(x.at[2], 10 + (x.at[0] - 10) / Math.tan(Math.PI / 3), 1e-3, 'on the slope');
    assert.match(x.text, /The largest: 207\.8 mm² at \(1/);
  }
});

test('islands() gives every place, and none where nothing leans too far', () => {
  const found = islands(two, { layer: 0.2, overhang: 45, line: 0.42 });
  assert.equal(found.overhangs.length, 2);
  assert.deepEqual(islands(triangles(lipped(0, 0, 10, 0.3)), { layer: 0.2, overhang: 45, line: 0.42 }).overhangs, []);
});
