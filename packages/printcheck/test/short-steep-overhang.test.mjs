// A steep overhang only a millimetre or so long is still past the limit (#407). Each layer of it stepped out less than
// a line past the one below, inside the line's grace, so collars leaning 75° over 1.15 mm and the flanks of a
// standard trapezoidal thread passed, while threadModel itself warned of those flanks.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import jscad from '@jscad/modeling';
import { thread } from '@rulecad/fixings';
import { check } from '@rulecad/printcheck';

const printer = { bed: 256, overhang: 45, layer: 0.2, support_gap: 0.2, bridge: 5, line: 0.42 };
const said = (found) => found.map((x) => `${x.level} ${x.code}: ${x.text}`).join('\n');
const one = (found, code) => found.find((x) => x.code === code);
const tris = (g) =>
  jscad.geometries.geom3
    .toPolygons(g)
    .flatMap((p) =>
      p.vertices.slice(1, -1).map((_, i) => [[...p.vertices[0]], [...p.vertices[i + 1]], [...p.vertices[i + 2]]]),
    );
const onBed = (t) => {
  const z0 = Math.min(...t.flatMap((p) => p.map((v) => v[2])));
  return t.map((p) => p.map((v) => [v[0], v[1], v[2] - z0]));
};
// A column 8 mm across under a wider collar, joined by a cone leaning `deg` from upright over `reach` mm
const collar = (deg, reach) => {
  const rise = reach / Math.tan((deg * Math.PI) / 180);
  const outline = [
    [0, 0],
    [4, 0],
    [4, 5],
    [4 + reach, 5 + rise],
    [4 + reach, 8 + rise],
    [0, 8 + rise],
  ];
  return tris(jscad.extrusions.extrudeRotate({ segments: 96 }, jscad.primitives.polygon({ points: outline })));
};

test('a collar leaning 75° over 1.15 mm is past the 45° limit', () => {
  const found = check(collar(75, 1.15), printer);
  assert.equal(one(found, 'print.overhang.sliced')?.level, 'warn', said(found));
});

test('the same collar leaning 75° over 2 mm still warns, and 40° over 1.15 mm passes', () => {
  assert.equal(one(check(collar(75, 2), printer), 'print.overhang.sliced')?.level, 'warn');
  const found = check(collar(40, 1.15), printer);
  assert.equal(one(found, 'print.overhang.sliced')?.level, 'pass', said(found));
  assert.equal(one(found, 'print.overhang')?.level, 'pass', said(found));
});

test("a Tr8x2 thread with the standard's flanks warns standing up, as threadModel does; laid back it passes", () => {
  const standard = check(onBed(tris(thread('Tr8x2', { length: 16, flanks: 'standard' }))), printer);
  assert.equal(one(standard, 'print.overhang.sliced')?.level, 'warn', said(standard));
  const printed = check(onBed(tris(thread('Tr8x2', { length: 16 }))), printer);
  assert.equal(one(printed, 'print.overhang.sliced')?.level, 'pass', said(printed));
});

test("the facets' range of heights runs from the lowest to the highest point of a leaning face", () => {
  const found = check(collar(75, 1.15), printer),
    z = one(found, 'print.overhang').values.z;
  assert.ok(z[0] < 5.01 && z[1] > 5.3, said(found)); // the cone runs from z 5 to 5.31
});
