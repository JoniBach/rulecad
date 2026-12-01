// A part one layer over a breakaway support is not also an island when sliced (#407). The support's gap slices to an
// empty layer, so the layer over it had nothing under it, and the same report passed the breakaway and warned of an
// island: someone clearing the warning would take out the support it was told to add.
import { test } from 'node:test';
import assert from 'node:assert/strict';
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
