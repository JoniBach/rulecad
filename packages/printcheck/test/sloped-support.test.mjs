// A breakaway support drawn too near a sloped underside prints joined to it, as one under a flat underside does (issue
// #1109). The gap is measured square to the slope: straight up, a gap under 45° reads 1.4 times as wide.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { check } from '@rulecad/printcheck';
import { firstByCode } from '../../../test/assert.mjs';
import { assertClosed } from '../../../test/closed.mjs';

const printer = { bed: 256, overhang: 45, layer: 0.2, support_gap: 0.2, bridge: 5, line: 0.42 };
const tan = (deg) => Math.tan((deg * Math.PI) / 180),
  cos = (deg) => Math.cos((deg * Math.PI) / 180);
// An outline in x and z (anticlockwise, seen with x to the right and z up), drawn out from y 0 to 20
const prism = (outline) => {
  const [front, back] = [0, 20].map((y) => outline.map(([x, z]) => [x, y, z])),
    n = outline.length;
  const polys = [
    front,
    [...back].reverse(),
    ...front.map((v, i) => [front[(i + 1) % n], v, back[i], back[(i + 1) % n]]),
  ];
  assertClosed(polys);
  return polys;
};
// A part whose underside rises at `slope`, and a support under it with a top that follows it `gap` mm off, square to it
const rise = (slope) => 20 * tan(slope),
  part = (slope) => prism([[0, 5], [20, 5 + rise(slope)], [20, 10 + rise(slope)], [0, 10 + rise(slope)]]), // prettier-ignore
  support = (slope, gap) => {
    const z = 5 - gap / cos(slope);
    return prism([[0, 0], [20, 0], [20, z + rise(slope)], [0, z]]); // prettier-ignore
  };
const look = (parts) =>
  check(parts.flatMap((p) => p.triangles), printer, { slice: false, parts: parts.length > 1 ? parts : null }); // prettier-ignore
const faults = (found, code) => found.filter((f) => f.code === code && f.level === 'warn');

test('a support nearer than half the gap to a sloped underside warns, at three slopes', () => {
  for (const slope of [15, 30, 45])
    for (const gap of [0, 0.02, 0.05, 0.09]) {
      const found = look([{ triangles: part(slope) }, { triangles: support(slope, gap), role: 'support' }]),
        [f] = faults(found, 'print.breakaway');
      assert.ok(f, `${slope}°, ${gap} mm: ${found.map((x) => x.text).join('; ')}`);
      assert.match(f.text, /measured square to the slope/);
      assert.ok(Math.abs(f.values.area - (20 * 20) / cos(slope)) < 0.01, `${f.values.area} mm²`);
      for (const d of f.values.drawn) assert.ok(Math.abs(d - gap) < 1e-3, `${d} mm drawn, ${gap} mm given`);
    }
});

test('a support half a gap off or more says nothing, though less would be read straight up for a wider one', () => {
  for (const slope of [15, 30, 45])
    for (const gap of [0.1, 0.2])
      assert.deepEqual(
        faults(
          look([{ triangles: part(slope) }, { triangles: support(slope, gap), role: 'support' }]),
          'print.breakaway',
        ),
        [],
        `${slope}°, ${gap} mm`,
      );
});

test('drawn into the part, as its own piece, the two are said to print joined, and to be one where they touch', () => {
  for (const slope of [15, 30, 45]) {
    const near = firstByCode(look([{ triangles: [...part(slope), ...support(slope, 0.05)] }]), 'print.pieces');
    assert.equal(near.level, 'warn');
    assert.match(near.text, /2 pieces are drawn 0.05 mm apart.*measured square to the slope.*print joined/);
    const touching = firstByCode(look([{ triangles: [...part(slope), ...support(slope, 0)] }]), 'print.pieces');
    assert.equal(touching.level, 'pass', touching.text);
  }
});

test('what prints well says nothing: a block that meets the slope along an edge, two parts, a notch to a point', () => {
  for (const slope of [15, 30, 45]) {
    // a flat-topped block whose far edge comes up to the underside
    const block = prism([[0, 0], [5, 0], [5, 4.95], [0, 4.95]]); // prettier-ignore
    assert.deepEqual(
      faults(look([{ triangles: part(slope) }, { triangles: block, role: 'support' }]), 'print.breakaway'),
      [],
    );
    // a part printed with it that is no support, as a screw's thread lies in its nut's
    const pair = look([{ triangles: part(slope) }, { triangles: support(slope, 0.05) }]);
    assert.equal(firstByCode(pair, 'print.breakaway'), undefined);
  }
  // a wedge cut into the side of a block, 8° wide, to a point
  const notched = prism([[0, 0], [20, 0], [20, 5 + 20 * tan(20)], [0, 5], [20, 5 + 20 * tan(28)], [20, 30], [-5, 30], [-5, 0]]); // prettier-ignore
  const found = look([{ triangles: notched }]);
  assert.equal(firstByCode(found, 'print.breakaway'), undefined);
  assert.equal(firstByCode(found, 'print.pieces').level, 'pass');
});

test('a slit no wider than half a gap in one solid prints shut, sloped as flat', () => {
  // (a tongue of a block over the rest of it, 0.05 mm off, joined at its far end)
  for (const slope of [0, 30]) {
    const up = 0.05 / cos(slope),
      solid = prism([[0, 0], [20, 0], [20, 5 + rise(slope)], [0, 5], [0, 5 + up], [20, 5 + up + rise(slope)], [20, 20 + rise(slope)], [-5, 20 + rise(slope)], [-5, 0]]); // prettier-ignore
    assert.equal(faults(look([{ triangles: solid }]), 'print.breakaway').length, 1, `${slope}°`);
  }
});
