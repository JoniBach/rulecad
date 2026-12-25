// A built-in breakaway support is not a loose piece (#587). A pad one gap under a flat underside is not joined to it, so
// the same report passed the support and warned that a piece was loose: a warning nobody could clear.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { check, meshPieces } from '@rulecad/printcheck';
import { box } from '../../../test/box.mjs';
import { firstByCode } from '../../../test/assert.mjs';

const printer = { bed: 256, overhang: 45, layer: 0.2, support_gap: 0.2, bridge: 5, line: 0.42 };
const look = (mesh, options) => check(mesh, printer, { slice: false, ...options });
const said = (found) => found.map((x) => `${x.level} ${x.code}: ${x.text}`).join('\n');
const slab = box([-20, -20, 10], [20, 20, 12]);
const pad = box([-20, -20, 0], [20, 20, 9.8]); // (heavier than the slab: which is the support is not told by size)
const bit = box([40, 0, 0], [42, 2, 2]);

test('a slab on a breakaway pad is one piece, and the pass counts the support', () => {
  const found = look([...slab, ...pad]);
  assert.equal(firstByCode(found, 'print.breakaway')?.level, 'pass', said(found));
  const pieces = firstByCode(found, 'print.pieces');
  assert.equal(pieces.level, 'pass', said(found));
  assert.deepEqual(pieces.values, { pieces: 1, supports: 1 });
  assert.match(pieces.text, /1 breakaway support to snip off/);
});

test('two pads under it are two supports', () => {
  const pads = [...box([-20, -20, 0], [-1, 20, 9.8]), ...box([1, -20, 0], [20, 20, 9.8])];
  const pieces = firstByCode(look([...slab, ...pads]), 'print.pieces');
  assert.equal(pieces.level, 'pass');
  assert.deepEqual(pieces.values, { pieces: 1, supports: 2 });
});

test('a loose bit beside the slab and its pad still warns, and only the bit is called loose', () => {
  const found = look([...slab, ...pad, ...bit]);
  assert.equal(firstByCode(found, 'print.breakaway')?.level, 'pass', said(found));
  const pieces = firstByCode(found, 'print.pieces');
  assert.equal(pieces.level, 'warn', said(found));
  assert.equal(pieces.values.pieces, 2);
  assert.equal(pieces.values.supports, 1);
  assert.equal(pieces.values.loose.length, 1);
  assert.ok(Math.abs(pieces.values.loose[0] - 8) < 1e-6);
  assert.deepEqual(pieces.box, { lo: [40, 0, 0], hi: [42, 2, 2] });
});

test('a pad too far below to be a support is a loose piece', () => {
  const found = look([...slab, ...box([-20, -20, 0], [20, 20, 9.4])]);
  assert.equal(firstByCode(found, 'print.breakaway'), undefined, said(found));
  assert.equal(firstByCode(found, 'print.pieces').level, 'warn', said(found));
});

// two solids meant to be one, left a hair apart: nothing would snip off there, and the loose piece is the only clue
test('a cap drawn a hair above its post is loose, not a part on a support', () => {
  const post = box([0, 0, 0], [10, 10, 10]);
  for (const gap of [0.01, 0.05, 0.09]) {
    const found = look([...post, ...box([0, 0, 10 + gap], [10, 10, 14])]);
    assert.equal(firstByCode(found, 'print.pieces').level, 'warn', `${gap} mm apart\n${said(found)}`);
  }
  for (const gap of [0.1, 0.2, 0.3]) {
    const found = look([...post, ...box([0, 0, 10 + gap], [10, 10, 14])]);
    assert.equal(firstByCode(found, 'print.pieces').level, 'pass', `${gap} mm apart\n${said(found)}`);
  }
});

test('a post beside the pad that only grazes the slab is loose, not a second support', () => {
  const found = look([...slab, ...pad, ...box([19.9999, 0, 0], [24, 2, 9.8])]);
  const pieces = firstByCode(found, 'print.pieces');
  assert.equal(pieces.level, 'warn', said(found));
  assert.equal(pieces.values.supports, 1);
});

test('a small foot on a small pad is held, though it is under half a square millimetre', () => {
  const part = [...box([0, 0, 0], [0.6, 0.6, 4.8]), ...box([0, 0, 5], [0.6, 0.6, 8])];
  assert.deepEqual(firstByCode(look(part), 'print.pieces').values, { pieces: 1, supports: 1 });
});

// a base with a tower on it, and a bit hovering one gap over the base: the base's highest face is the tower's top, so
// the part is no support, and the bit is loose
test('a bit hovering over a lower ledge of the part is loose, and the part is not taken for its support', () => {
  const part = [...box([0, 0, 0], [30, 30, 5]), ...box([0, 0, 5], [5, 30, 20])];
  const found = look([...part, ...box([20, 10, 5.2], [22, 12, 7.2])]);
  const pieces = firstByCode(found, 'print.pieces');
  assert.equal(pieces.level, 'warn', said(found));
  assert.equal(pieces.values.supports, undefined);
});

test('a part another part rests over is still said to be one piece, not a support', () => {
  const parts = [{ triangles: pad }, { triangles: slab }];
  const pieces = look([...pad, ...slab], { parts }).filter((x) => x.code === 'print.pieces');
  assert.deepEqual(
    pieces.map((x) => [x.level, x.values]),
    [
      ['pass', { pieces: 1 }],
      ['pass', { pieces: 1 }],
    ],
  );
});

test('a support within one of several parts is left out too, given as copies of the faces', () => {
  const held = [...slab, ...pad],
    parts = structuredClone([{ triangles: held }, { triangles: bit }]);
  const pieces = look([...held, ...bit], { parts }).filter((x) => x.code === 'print.pieces');
  assert.deepEqual(
    pieces.map((x) => [x.level, x.values]),
    [
      ['pass', { pieces: 1, supports: 1 }],
      ['pass', { pieces: 1 }],
    ],
  );
});

test('meshPieces still counts every piece, a support too', () => {
  const got = meshPieces([...slab, ...pad]);
  assert.equal(got.pieces.length, 2);
  assert.deepEqual(Object.keys(got), ['pieces', 'tips']);
});
