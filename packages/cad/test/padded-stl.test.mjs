// A binary STL with a few bytes of padding after its last triangle is read by cad measure too, as
// @rulecad/model-link's fromSTL reads it: cad's own reader said "not an STL: no triangles found" (issue #547).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readStl } from '../lib/mesh.mjs';

const corners = [
  [0, 0, 0],
  [10, 0, 0],
  [0, 10, 0],
];
// One triangle as a binary STL, with some bytes over
function file(over) {
  const buf = Buffer.alloc(84 + 50 + over);
  buf.writeUInt32LE(1, 80);
  corners.flat().forEach((c, i) => buf.writeFloatLE(c, 84 + 12 + i * 4));
  return buf;
}

test('cad reads a padded binary STL, and refuses one with room for another triangle', () => {
  for (const over of [0, 1, 2, 49]) assert.deepEqual(readStl(file(over)), [corners], `${over} bytes over`);
  assert.throws(() => readStl(file(50)), /not an STL/);
  assert.throws(() => readStl(Buffer.alloc(86)), /not an STL/, 'a count of no triangles, and padding');
});
