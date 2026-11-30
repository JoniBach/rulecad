// Simple mistakes are refused before anything is built, in plain words that say what is wrong and what to give: a
// board with no size, a place that isn't a number (NaN shown as NaN), a header with no pin count, a rounded outline
// whose corners are too big for it, a KiCad 5 footprint. Each used to crash far away, or build something wrong.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { render, part, mount, header, shape, fromKicad } from '@rulecad/pcb';

const base = (o = {}) => ({
  center: { x: 0, y: 0 },
  width: 30,
  height: 20,
  thickness: 1.6,
  track: 0.25,
  parts: [part('R1', '0603', 0, 0)],
  ...o,
});

test('a board with no size is refused, saying it needs one', async () => {
  await assert.rejects(render({}), /the board needs a size: its width is nothing/);
  await assert.rejects(render(base({ height: -5 })), /its height is -5, and it must be a number above 0/);
  await assert.rejects(render(null), /the board is an object/);
});

test('a part placed at NaN is refused by name, NaN shown as NaN', async () => {
  await assert.rejects(render(base({ parts: [part('R1', '0603', NaN, 0)] })), /part R1: x is NaN/);
  const pads = [{ pin: '1', smd: true, x: 0, y: NaN, w: 1, h: 1 }, null];
  await assert.rejects(render(base({ parts: [{ ...part('U1', '0603', 0, 0), pads }] })), /part U1, pad 1: y is NaN/);
  pads[0].y = 0;
  await assert.rejects(
    render(base({ parts: [{ ...part('U1', '0603', 0, 0), pads }] })),
    /part U1, pad 2: x is nothing/,
  );
});

test("a board hole or a track's point that isn't a number is refused, saying which", async () => {
  await assert.rejects(render(base({ holes: [{ x: 3, y: Infinity, d: 2 }] })), /the board's hole 1: y is Infinity/);
  await assert.rejects(
    render(
      base({
        parts: [part('R1', '0603', -5, 0), part('R2', '0603', 5, 0)],
        traces: [{ from: ['R1', 'pin2'], to: ['R2', 'pin1'], width: 0.25, path: [{ x: 0, y: NaN }] }],
      }),
    ),
    /trace 1, its point 1: y is NaN/,
  );
});

test('a mounting hole at NaN says it got NaN, not null', () => {
  assert.throws(() => mount('M2', NaN, 0), /got NaN/);
});

test('a header with no pin count is refused, not built as an "undefined-pin header"', () => {
  assert.throws(
    () => header('J1', 0, 0, 0, { pitch: 2.54, drill: 1, pad: 1.7 }),
    /header J1: how many pins\? pins is nothing/,
  );
});

test('a rounded outline with corners more than half its shorter side is refused, not drawn crossing itself', () => {
  assert.throws(() => shape.rounded(10, 10, 8), /more than half the shorter side \(5 mm/);
  assert.equal(shape.rounded(10, 10, 5).length, 36, 'a radius of half the side is a circle, and allowed');
});

test('a KiCad 5 footprint ("(module") is named as one, with what to do, not refused as having no pads', () => {
  const k5 =
    '(module R_0603 (layer F.Cu) (pad 1 smd rect (at -0.8 0) (size 0.8 0.9) (layers F.Cu F.Paste F.Mask)) (pad 2 smd rect (at 0.8 0) (size 0.8 0.9) (layers F.Cu F.Paste F.Mask)))';
  assert.throws(() => fromKicad(k5), /a KiCad 5 footprint .*open it in KiCad 6 or later, save it/);
});
