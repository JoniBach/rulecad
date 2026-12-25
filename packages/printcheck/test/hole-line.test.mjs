// A gap in a flat underside is a hole when the printer can lay a line round it, and a crack the slicer closes over when
// it is narrower than a line: the line is the printer's own, not a 0.4 mm nozzle's 0.42 mm (#587).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import jscad from '@jscad/modeling';
import { check, triangles } from '@rulecad/printcheck';

const { cuboid } = jscad.primitives,
  { subtract } = jscad.booleans;
// a cup upside down on the bed: walls round a seat 8 mm square, its underside 5 mm up, with a square hole up through it
const cup = (hole) =>
  triangles(
    subtract(
      cuboid({ size: [16, 16, 8], center: [0, 0, 4] }),
      cuboid({ size: [8, 8, 10], center: [0, 0, 0] }),
      cuboid({ size: [hole, hole, 20], center: [0, 0, 5] }),
    ),
  );
const look = (line) =>
  check(cup(0.5), { bed: 256, overhang: 45, layer: 0.2, bridge: 5, ...(line && { line }) }, { slice: false })
    .filter((x) => x.level === 'warn')
    .map((x) => x.code);

test('a 0.5 mm gap is a hole to a 0.4 mm line: the seat round it is a ledge', () => {
  assert.deepEqual(look(0.4), ['print.ledge']);
});

test('the same gap is a crack to a 0.6 mm line: the seat is one bridge, wall to wall', () => {
  assert.deepEqual(look(0.6), ['print.bridge']);
});

test('a printer that gives no line is taken to lay 0.42 mm, so the gap is a hole', () => {
  assert.deepEqual(look(), ['print.ledge']);
});
