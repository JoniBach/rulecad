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

test('a pad a hair narrower than the slab (under a line all round) leaves no ledge', () => {
  const found = check([...box([-20, -20, 10], [20, 20, 12]), ...box([-19.9, -19.9, 0], [19.9, 19.9, 9.8])], printer);
  assert.equal(one(found, 'print.ledge'), undefined, said(found));
  assert.equal(one(found, 'print.mid-air'), undefined, said(found));
});
