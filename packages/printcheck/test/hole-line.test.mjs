// A gap in a flat underside is a hole when the printer can lay a line round it, and a crack the slicer closes over when
// it is narrower than a line: the line is the printer's own, not a 0.4 mm nozzle's 0.42 mm (#587).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import jscad from '@jscad/modeling';
import { check, ledges, triangles, widest } from '@rulecad/printcheck';

const { cuboid } = jscad.primitives,
  { subtract } = jscad.booleans;
// a cup upside down on the bed: walls round a seat 8 mm square (or `seat`), its underside 5 mm up, with a square hole up
// through it
const cup = (hole, seat = 8) =>
  triangles(
    subtract(
      cuboid({ size: [16, 16, 8], center: [0, 0, 4] }),
      cuboid({ size: [seat, seat, 10], center: [0, 0, 0] }),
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

// The two measures on their own take the line too, and read as check() does (#1045): the seat's faces, held all round
// their outside
const measured = (measure, size, line) =>
  measure(
    cup(0.5, size).filter((t) => t.every((v) => v[2] === 5)),
    (a, b) => [0, 1].some((k) => Math.abs(a[k]) === size / 2 && a[k] === b[k]),
    [],
    5,
    line,
  );
const near = (got, want) => assert.ok(Math.abs(got - want) < 0.01, `${got} mm, not ${want}`);

test('ledges() told the line reads the gap as check() does: a hole to a 0.4 mm line, a crack to a 0.6 mm one', () => {
  near(measured(ledges, 8, 0.4), 3.75);
  assert.equal(measured(ledges, 8, 0.6), 0);
  near(measured(ledges, 8), 3.75); // (0.42 mm where none is given)
});

test('widest() told the line fills a hole in, and measures round a crack', () => {
  near(measured(widest, 4, 0.4), 4);
  near(measured(widest, 4, 0.6), 3.5);
  near(measured(widest, 4), 4);
});
