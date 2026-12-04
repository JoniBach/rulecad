// A breakaway support holds only the part of an underside that lies over it (#407). The underside's centre over a
// support's top was taken for the whole of it: a 40 mm slab 0.2 mm over a 14 mm pad, its underside two triangles
// whose centres lie over the pad, passed as all held, though 13 mm of it hangs free on every side.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { check } from '@rulecad/printcheck';
import { box } from '../../../test/box.mjs';

const printer = { bed: 256, overhang: 45, layer: 0.2, support_gap: 0.2, bridge: 5, line: 0.42 };
const said = (found) => found.map((x) => `${x.level} ${x.code}: ${x.text}`).join('\n');
const one = (found, code) => found.find((x) => x.code === code);
const slabOn = (pad) => [...box([-20, -20, 10], [20, 20, 12]), ...box([-pad, -pad, 0], [pad, pad, 9.8])];

test('a 40 mm slab on a 14 mm pad hangs out as a ledge, and only the pad holds its 196 mm²', () => {
  const found = check(slabOn(7), printer);
  const ledge = one(found, 'print.ledge');
  assert.equal(ledge?.level, 'warn', said(found));
  assert.ok(Math.abs(ledge.values.reach - Math.hypot(13, 13)) < 0.5, said(found)); // out to the slab's corners
  const held = one(found, 'print.breakaway');
  assert.equal(held?.level, 'pass', said(found));
  assert.ok(Math.abs(held.values.area - 196) < 0.5, said(found));
});

test('the same slab on a 3 mm pad, its centres off the pad, is the same ledge', () => {
  const found = check(slabOn(1.5), printer);
  assert.equal(one(found, 'print.ledge')?.level, 'warn', said(found));
  assert.ok(Math.abs(one(found, 'print.breakaway').values.area - 9) < 0.5, said(found));
});

test('a slab over a pad as big as itself rests wholly on it: no ledge, bridge or mid-air', () => {
  const found = check(slabOn(20), printer);
  assert.equal(one(found, 'print.breakaway')?.level, 'pass', said(found));
  assert.ok(Math.abs(one(found, 'print.breakaway').values.area - 1600) < 0.5, said(found));
  for (const code of ['print.ledge', 'print.bridge', 'print.mid-air'])
    assert.equal(one(found, code), undefined, said(found));
});

test('a pad a hair narrower than the slab (under a line all round) leaves no ledge, and no bridge to speak of', () => {
  const found = check([...box([-20, -20, 10], [20, 20, 12]), ...box([-19.9, -19.9, 0], [19.9, 19.9, 9.8])], printer);
  for (const code of ['print.ledge', 'print.bridge', 'print.mid-air'])
    assert.equal(one(found, code), undefined, said(found));
  assert.ok(Math.abs(one(found, 'print.breakaway').values.area - 39.8 * 39.8) < 0.5, said(found));
});

// What a support leaves bare is judged wherever on the underside it lies. The slab's underside is two triangles,
// measured at steps of 6.7 mm across each: a gap between two supports that fell between two steps was never measured,
// and the report read "bridge 0 mm".
const slab = box([-20, -20, 10], [20, 20, 12]);
test('a gap 5.5 mm wide between two pads is a bridge too wide, though no step across the slab lands in it', () => {
  const found = check([...slab, ...box([-20, -20, 0], [0.5, 20, 9.8]), ...box([6, -20, 0], [20, 20, 9.8])], printer);
  const bridge = one(found, 'print.bridge');
  assert.equal(bridge?.level, 'warn', said(found));
  assert.ok(Math.abs(bridge.values.span - 5.5) < 0.3, said(found));
  assert.ok(Math.abs(one(found, 'print.breakaway').values.area - 34.5 * 40) < 0.5, said(found));
});

test('a hole 5.5 mm square in the support under the slab is a bridge too wide as well', () => {
  const round = [
    box([-20, -20, 0], [1, 20, 9.8]),
    box([6.5, -20, 0], [20, 20, 9.8]),
    box([1, -20, 0], [6.5, 1, 9.8]),
    box([1, 6.5, 0], [6.5, 20, 9.8]),
  ];
  const found = check([...slab, ...round.flat()], printer);
  assert.equal(one(found, 'print.bridge')?.level, 'warn', said(found));
  assert.ok(Math.abs(one(found, 'print.bridge').values.span - 5.5) < 0.3, said(found));
});

test('two pads that meet under the slab hold all of it between them', () => {
  const found = check([...slab, ...box([-20, -20, 0], [3, 20, 9.8]), ...box([3, -20, 0], [20, 20, 9.8])], printer);
  assert.ok(Math.abs(one(found, 'print.breakaway').values.area - 1600) < 0.5, said(found));
  for (const code of ['print.ledge', 'print.bridge', 'print.mid-air'])
    assert.equal(one(found, code), undefined, said(found));
});

// Supports that lie over each other (two solids not joined into one) hold their footprint once. Each one's share of
// the underside was added up, so two pads covering the same 30 mm of a 40 mm slab came to more than all of it.
test('two pads lying over each other are counted once: the 10 mm they leave bare is a ledge', () => {
  const found = check([...slab, ...box([-20, -20, 0], [10, 20, 9.8]), ...box([-15, -20, 0], [10, 20, 9.8])], printer);
  const ledge = one(found, 'print.ledge');
  assert.equal(ledge?.level, 'warn', said(found));
  assert.ok(Math.abs(ledge.values.reach - 10) < 0.5, said(found));
  assert.ok(Math.abs(one(found, 'print.breakaway').values.area - 1200) < 0.5, said(found));
});

test('and two pads lying over each other that cover the slab between them hold all of it', () => {
  const found = check([...slab, ...box([-20, -20, 0], [5, 20, 9.8]), ...box([-5, -20, 0], [20, 20, 9.8])], printer);
  assert.ok(Math.abs(one(found, 'print.breakaway').values.area - 1600) < 0.5, said(found));
  for (const code of ['print.ledge', 'print.bridge', 'print.mid-air'])
    assert.equal(one(found, code), undefined, said(found));
});

// a grid of n by n square posts under the slab, out to its edges, each given `times` over
const posts = (n, wide, times = 1) => {
  const pitch = (40 - wide) / (n - 1),
    out = [];
  for (let i = 0; i < n; i++)
    for (let j = 0; j < n; j++)
      for (let t = 0; t < times; t++)
        out.push(...box([-20 + i * pitch, -20 + j * pitch, 0], [-20 + i * pitch + wide, -20 + j * pitch + wide, 9.8]));
  return out;
};

test('169 posts each given twice hold their own tops, and the gaps between them are measured', () => {
  // 2.4 mm posts 0.73 mm apart cover 0.61 of the slab: added up twice over, that came to more than all of it
  const found = check([...slab, ...posts(13, 2.4, 2)], printer, { slice: false });
  assert.ok(Math.abs(one(found, 'print.breakaway').values.area - 169 * 2.4 * 2.4) < 1, said(found));
  const bridge = one(found, 'print.bridge');
  assert.equal(bridge?.level, 'pass', said(found));
  assert.ok(Math.abs(bridge.values.span - (37.6 / 12 - 2.4) * Math.SQRT2) < 0.15, said(found)); // corner to corner across a gap
  for (const code of ['print.ledge', 'print.mid-air']) assert.equal(one(found, code), undefined, said(found));
});

test('a roof on more posts than can be followed one by one is still judged, and nothing of it warns', () => {
  // 1 mm posts 0.625 mm apart, 625 of them: past what the check cuts an underside by, it is measured whole
  const found = check([...slab, ...posts(25, 1)], printer, { slice: false });
  assert.ok(Math.abs(one(found, 'print.breakaway').values.area - 625) < 1, said(found));
  for (const code of ['print.ledge', 'print.bridge', 'print.mid-air'])
    assert.ok(!found.some((x) => x.code === code && x.level !== 'pass'), said(found));
});
