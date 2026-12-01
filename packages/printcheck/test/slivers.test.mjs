// Slivers a boolean leaves do not change what printcheck says (#393). A flat roof held along both long sides is a
// bridge, though the top of one side's 45° slope is cut into a sliver that dips less than half a layer below the roof
// (the M5 nut trap's roof, called two ledges), or a sliver thinner than a hairline runs along the roof's edge (the M4
// nut trap's, called mid-air). And a sliver thinner than a hairline hanging from a face, where a cone breaks out of
// it, is no tip starting in mid-air (an LM8UU pocket's rod hole, called an island).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import jscad from '@jscad/modeling';
import { check } from '@rulecad/printcheck';
import { box } from '../../../test/box.mjs';

const { polygon } = jscad.primitives,
  { extrudeLinear } = jscad.extrusions,
  { rotateY } = jscad.transforms;
const tris = (g) =>
  jscad.geometries.geom3
    .toPolygons(g)
    .flatMap((p) =>
      p.vertices.slice(1, -1).map((_, i) => [[...p.vertices[0]], [...p.vertices[i + 1]], [...p.vertices[i + 2]]]),
    );
const printer = { bed: 256, overhang: 45, layer: 0.2, support_gap: 0.2, bridge: 5, line: 0.42 };
const said = (found) => found.map((x) => `${x.level} ${x.code}: ${x.text}`).join('\n');
const find = (found, code) => found.filter((x) => x.code === code);

// A block 12 mm wide, 12 high and 10 long (along x) with a slot open to the bed under it: upright walls to z 8.4, then
// 45° each side to a flat roof 4 mm wide at z 10. Its section, seen along x, as [y, z]; `sliver` adds a corner 0.1 mm
// down the +y slope, so that slope's top is a strip 0.1 mm deep that dips less than half a layer under the roof
const section = (sliver) => [
  [-6, 0],
  [-3.6, 0],
  [-3.6, 8.4],
  [-2, 10],
  [2, 10],
  ...(sliver ? [[2.1, 9.9]] : []),
  [3.6, 8.4],
  [3.6, 0],
  [6, 0],
  [6, 12],
  [-6, 12],
];
// (drawn with x for -z and y for y, then turned so the 10 mm of extrusion runs along x)
const slot = (sliver) =>
  tris(
    rotateY(Math.PI / 2, extrudeLinear({ height: 10 }, polygon({ points: section(sliver).map(([y, z]) => [-z, y]) }))),
  );

test('a roof held along both long sides is a bridge, though one side starts in a sliver of slope', () => {
  for (const sliver of [false, true]) {
    const found = check(slot(sliver), printer, { slice: false });
    assert.equal(find(found, 'print.ledge').length, 0, `sliver ${sliver}:\n${said(found)}`);
    const bridge = find(found, 'print.bridge');
    assert.ok(bridge.length === 1 && bridge[0].level === 'pass', `sliver ${sliver}:\n${said(found)}`);
    assert.ok(Math.abs(bridge[0].values.span - 4) < 0.1, `sliver ${sliver}:\n${said(found)}`);
  }
});

test('a roof whose edge a sliver thinner than a hairline has bent is still held along that edge', () => {
  // the roof (flat at z 10, facing down) redrawn as four triangles: a sliver 0.004 mm deep along its -y edge, which
  // printcheck leaves out as facing nowhere, so the roof's own outline there bends in by that much
  const roof = (p) => p.every((v) => Math.abs(v[2] - 10) < 1e-9);
  const down = (t) => {
    const n = (t[1][0] - t[0][0]) * (t[2][1] - t[0][1]) - (t[1][1] - t[0][1]) * (t[2][0] - t[0][0]);
    return n < 0 ? t : [t[0], t[2], t[1]];
  };
  const m = [5, -1.996];
  const faces = [
    ...slot(false).filter((p) => !roof(p)),
    ...[
      [[0, -2], [10, -2], m],
      [[0, -2], m, [0, 2]],
      [m, [10, -2], [10, 2]],
      [m, [10, 2], [0, 2]],
    ].map((t) => down(t.map(([x, y]) => [x, y, 10]))),
  ];
  const found = check(faces, printer, { slice: false });
  assert.equal(find(found, 'print.closed')[0]?.level, 'pass', said(found));
  assert.equal(find(found, 'print.ledge').length + find(found, 'print.mid-air').length, 0, said(found));
  const bridge = find(found, 'print.bridge');
  assert.ok(bridge.length === 1 && bridge[0].level === 'pass', said(found));
});

test('a sliver thinner than a hairline hanging from a face is no tip starting in mid-air', () => {
  // a 10 mm cube, and a triangle 2 mm tall and 0.0004 mm wide hanging into it from its top face (its two top corners
  // closer than printcheck's 0.001 mm, so one corner), facing a hair down
  const found = check(
    [
      ...box([0, 0, 0], [10, 10, 10]),
      [
        [5, 5, 10],
        [5, 5.0004, 10],
        [5.0002, 5, 8],
      ],
    ],
    printer,
  );
  assert.equal(find(found, 'print.island')[0]?.level, 'pass', said(found));
  // a real tip, a cone 2 mm tall and 2 mm across hanging from the same place, is still one
  const cone = Array.from({ length: 8 }, (_, i) => {
    const a = (i * Math.PI) / 4,
      b = ((i + 1) * Math.PI) / 4;
    return [
      [5 + Math.cos(b), 5 + Math.sin(b), 10],
      [5 + Math.cos(a), 5 + Math.sin(a), 10],
      [5, 5, 8],
    ];
  });
  const tip = check([...box([0, 0, 0], [10, 10, 10]), ...cone], printer);
  assert.equal(find(tip, 'print.island')[0]?.level, 'warn', said(tip));
});
