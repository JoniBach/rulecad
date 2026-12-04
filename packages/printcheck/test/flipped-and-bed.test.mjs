// A face turned inside out is said as that, not as holes, and is not read as an underside (#407); and a printer's
// build volume can be given as [x, y, z] as well as one number.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { check, flipped, seams } from '@rulecad/printcheck';
import { box } from '../../../test/box.mjs';

const printer = { bed: 256, overhang: 45, layer: 0.2, support_gap: 0.2, bridge: 5, line: 0.42 };
const said = (found) => found.map((x) => `${x.level} ${x.code}: ${x.text}`).join('\n');
const one = (found, code) => found.find((x) => x.code === code);
const turn = (t) => [t[0], t[2], t[1]];
// a 20 mm cube with its i-th triangle turned (2 and 3 are the top's, 4 to 11 the sides')
const cube = (...turned) => box([0, 0, 0], [20, 20, 20]).map((t, i) => (turned.includes(i) ? turn(t) : t));

test('one triangle of a side turned round is a face turned inside out, not holes', () => {
  const found = check(cube(5), printer),
    closed = one(found, 'print.closed');
  assert.equal(closed.level, 'warn', said(found));
  assert.match(closed.text, /1 face turned inside out/);
  assert.doesNotMatch(closed.text, /hole/);
  assert.deepEqual([closed.values.flipped, closed.values.gaps], [1, 0]);
});

test('a triangle of the top turned round is not a ledge at the top: it is a face turned inside out', () => {
  const found = check(cube(2), printer);
  for (const code of ['print.ledge', 'print.mid-air', 'print.bridge', 'print.overhang.sliced'])
    assert.ok(!found.some((x) => x.code === code && x.level === 'warn'), said(found));
  assert.match(one(found, 'print.closed').text, /inside out/, said(found));
});

test('a cube with a triangle missing has holes, and none turned', () => {
  const found = check(cube().slice(1), printer),
    closed = one(found, 'print.closed');
  assert.match(closed.text, /holes/);
  assert.doesNotMatch(closed.text, /inside out/);
});

test('flipped() finds the fewer faces that disagree with the rest; seams counts them', () => {
  assert.deepEqual([...flipped(cube(5, 6))].sort(), [5, 6]);
  assert.equal(flipped(cube()).size, 0);
  assert.deepEqual(seams(cube(5)), { gaps: 0, tjunctions: 0, hairlines: 0, flipped: 1 });
});

test('the bed as [x, y, z]: a 240 x 215 part does not fit a 250 x 210 x 220 printer', () => {
  const part = box([0, 0, 0], [240, 215, 10]);
  const found = check(part, { ...printer, bed: [250, 210, 220] }, { slice: false });
  assert.equal(one(found, 'print.bed').level, 'fail', said(found));
  assert.match(one(found, 'print.bed').text, /250 × 210 × 220 mm build volume/);
  assert.equal(one(check(part, { ...printer, bed: [250, 220, 220] }, { slice: false }), 'print.bed').level, 'pass');
  assert.equal(one(check(part, printer, { slice: false }), 'print.bed').level, 'pass'); // one number is a cube, as before
  assert.throws(() => check(part, { ...printer, bed: [250, 210] }), /\[x, y, z\]/);
});

test('a bed given as a list is three sizes: one, two or four are refused, not read as a number', () => {
  const part = box([0, 0, 0], [240, 215, 10]);
  // ([250] read as the number 250 passed the door, and then only the width was held against it)
  for (const bed of [[250], [250, 210], [250, 210, 220, 5], [250, '210', 220], [250, 0, 220]])
    assert.throws(() => check(part, { ...printer, bed }, { slice: false }), /\[x, y, z\]/, JSON.stringify(bed));
});

test('a part too long for the bed as it lies, that fits turned a quarter turn, is told so', () => {
  const bed = [250, 210, 220];
  const lying = one(check(box([0, 0, 0], [200, 240, 10]), { ...printer, bed }, { slice: false }), 'print.bed');
  assert.equal(lying.level, 'fail');
  assert.match(lying.text, /turned a quarter turn on the bed, it fits/);
  assert.equal(lying.values.turned, true);
  // too long either way: nothing to turn
  const long = one(check(box([0, 0, 0], [260, 215, 10]), { ...printer, bed }, { slice: false }), 'print.bed');
  assert.equal(long.level, 'fail');
  assert.doesNotMatch(long.text, /turn/);
  // too tall: turning on the bed does not help
  const tall = one(check(box([0, 0, 0], [100, 100, 230]), { ...printer, bed }, { slice: false }), 'print.bed');
  assert.doesNotMatch(tall.text, /turn/);
});
