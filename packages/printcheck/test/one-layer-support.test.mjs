// A part one layer over a breakaway support is not also an island when sliced (#407). The support's gap slices to an
// empty layer, so the layer over it had nothing under it, and the same report passed the breakaway and warned of an
// island: someone clearing the warning would take out the support it was told to add.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import jscad from '@jscad/modeling';
import { check, islands } from '@rulecad/printcheck';
import { box } from '../../../test/box.mjs';

const printer = { bed: 256, overhang: 45, layer: 0.2, support_gap: 0.2, bridge: 5, line: 0.42 };
const said = (found) => found.map((x) => `${x.level} ${x.code}: ${x.text}`).join('\n');
const one = (found, code) => found.find((x) => x.code === code);
const slabOver = (gap) => [...box([0, 0, 0], [20, 20, 10]), ...box([0, 0, 10 + gap], [20, 20, 12])];

test('a slab 0.2 mm over a block rests on a breakaway support, and is no island', () => {
  const found = check(slabOver(0.2), printer);
  assert.equal(one(found, 'print.breakaway')?.level, 'pass', said(found));
  assert.equal(one(found, 'print.islands')?.level, 'pass', said(found));
});

test('a slab 0.6 mm over the block, past the support gap, starts in mid-air and is an island', () => {
  const found = check(slabOver(0.6), printer);
  assert.equal(one(found, 'print.breakaway'), undefined, said(found));
  assert.equal(one(found, 'print.mid-air')?.level, 'warn', said(found));
  assert.equal(one(found, 'print.islands')?.level, 'warn', said(found));
});

test('islands() holds a layer over a support gap only when it is given one', () => {
  const mesh = slabOver(0.2);
  assert.equal(islands(mesh, { layer: 0.2, line: 0.42 }).islands.length, 1);
  assert.equal(islands(mesh, { layer: 0.2, line: 0.42, support_gap: 0.2 }).islands.length, 0);
});

// Parts printed together are sliced one by one, so a support that is a part of its own (as cad passes a design's
// "role": "support" part) is not among the layers of the part it holds: the kit's own keycap, its post on a breakaway
// pillar, passed the support and warned of an island on it.
const { cuboid } = jscad.primitives,
  { subtract, union } = jscad.booleans;
const tris = (g) =>
  jscad.geometries.geom3
    .toPolygons(g)
    .flatMap((p) =>
      p.vertices.slice(1, -1).map((_, i) => [[...p.vertices[0]], [...p.vertices[i + 1]], [...p.vertices[i + 2]]]),
    );
// a block with a slot 5 mm wide through it, open to the bed, and a boss hanging from the slot's roof down to z = 6
const hung = tris(
  union(
    subtract(cuboid({ size: [40, 20, 12], center: [20, 10, 6] }), cuboid({ size: [5, 30, 10], center: [30.5, 10, 5] })),
    cuboid({ size: [2, 10, 5], center: [30.5, 10, 8.5] }),
  ),
);
const pillar = (top) => box([29.5, 5, 0], [31.5, 15, top]);
const together = (support) =>
  check([...hung, ...support], printer, {
    parts: [
      { triangles: hung, role: 'part' },
      { triangles: support, role: 'support' },
    ],
  });

test('a boss resting on a support that is a part of its own is on it, and no island', () => {
  const found = together(pillar(5.8));
  const held = one(found, 'print.breakaway');
  assert.equal(held?.level, 'pass', said(found));
  assert.ok(Math.abs(held.values.area - 20) < 0.5, said(found));
  assert.equal(one(found, 'print.islands')?.level, 'pass', said(found));
  assert.equal(one(found, 'print.overhang.sliced')?.level, 'pass', said(found));
});

test('the same boss with its support three layers short of it starts in mid-air, and is an island', () => {
  const found = together(pillar(5.4));
  assert.equal(one(found, 'print.breakaway'), undefined, said(found));
  assert.equal(one(found, 'print.mid-air')?.level, 'warn', said(found));
  assert.equal(one(found, 'print.islands')?.level, 'warn', said(found));
});

test('and with the support under only half of it, the boss is on it still: a ledge, but no island', () => {
  const found = together(box([29.5, 5, 0], [31.5, 10, 5.8]));
  assert.ok(Math.abs(one(found, 'print.breakaway').values.area - 10) < 0.5, said(found));
  assert.equal(one(found, 'print.ledge')?.level, 'warn', said(found));
  assert.equal(one(found, 'print.islands')?.level, 'pass', said(found));
});
