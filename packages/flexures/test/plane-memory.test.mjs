// The plane's booleans and solids give back the memory they take (#809, #1049). WASM memory never shrinks, so an object
// or a list of points left in it is held till the process ends: version 3 of manifold-3d left lists of points behind
// (checking the in-line launcher, thousands of booleans one after another, held about 2 GB), and version 4 leaves
// none, so plane.mjs has only its own objects to delete. The memory is what the process holds outside JavaScript's own
// (the WASM's), which grows only when the WASM runs out of room: the same on every run, whatever else the machine is
// doing.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { lamina } from '@rulecad/flexures';
import * as plane from '../plane.mjs';
import { shotStopLip } from './shot-stop-lip.mjs';
import { relClose, firstByCode } from '../../../test/assert.mjs';

const MB = 1024 * 1024;
const ring = (n, r, x = 0) => [
  Array.from({ length: n }, (_, i) => [x + r * Math.cos((2 * Math.PI * i) / n), r * Math.sin((2 * Math.PI * i) / n)]),
];

test('thousands of booleans in the plane hold no more memory than a few', async () => {
  await plane.ready();
  const a = ring(400, 10),
    b = ring(400, 9, 4);
  const each = () => {
    plane.union([a, b]);
    plane.subtract(a, b);
    plane.grow(a, 1);
    plane.area(a);
    plane.apart(a);
  };
  for (let i = 0; i < 20; i++) each();
  const before = process.memoryUsage().external;
  for (let i = 0; i < 1000; i++) each();
  const grown = (process.memoryUsage().external - before) / MB;
  // (it grew by over 80 MB when the lists were left)
  assert.ok(grown < 10, `${grown.toFixed(1)} MB more held after 5,000 booleans`);
});

test('thousands of solids hold no more memory than a few', async () => {
  await plane.ready();
  const a = ring(400, 10),
    cuts = [{ shape: ring(400, 3), from: 1, to: 3 }];
  const each = () => {
    plane.solidOf(a, 5);
    plane.solidOf(a, 2);
    plane.solidWith(a, 5, cuts, []);
  };
  for (let i = 0; i < 20; i++) each();
  const before = process.memoryUsage().external;
  for (let i = 0; i < 1000; i++) each();
  const grown = (process.memoryUsage().external - before) / MB;
  // (it grew by 12 MB on version 3 of manifold-3d, whose extrude left its list of points behind)
  assert.ok(grown < 6, `${grown.toFixed(1)} MB more held after 3,000 solids`);
});

// The figures are those the code gave before it freed the lists: freeing them changes no finding
test("a small firing lamina's frame finding is as it was", async () => {
  const m = await lamina(shotStopLip({ lip: 2.5 })),
    f = firstByCode(m.findings, 'lamina.frame');
  assert.equal(f.level, 'fail', f.text);
  assert.equal(f.part, 'disc');
  assert.ok(f.shot, 'in the shot');
  relClose(f.most, 4.339046, 1e-3, 'the most the frame bends (mm)');
  relClose(f.t, 0.00269985, 1e-3, 'when (s)');
  relClose(f.loads[0].force, 21.844, 1e-3, "the pusher's push (N)");
  relClose(f.loads[0].blow.impulse, 1.3495, 1e-3, "its blow's impulse (N ms)");
  relClose(f.loads[1].force, 3.284, 1e-3, "the spring's pull (N)");
  relClose(f.kept.work, 149.534, 1e-3, 'what the blows held as steady pushes would put in (mJ)');
});
