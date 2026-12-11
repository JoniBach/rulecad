// A stress-limited run used to stop at a projection sharpness of 8, while about a third of its cells were still grey
// (between empty and solid), and its peak stress was that of a blurred part. It now ends with a sharpening phase, and
// every result reports how grey it is; a stress-limited one reports the peak of the part as drawn (cut at half density)
// as well, read at the cells' centres and at the part's surface.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { discretise, optimise, grey } from '@rulecad/topopt';

// The tests' short cantilever: held along its left edge, loaded at the middle of its right, on 2 mm cells
const cantilever = (more) => ({
  space: { at: [30, 10], size: [60, 20] },
  supports: [{ at: [0, 10], size: [0.1, 20] }],
  loads: [{ at: [60, 10], r: 2, force: [0, -50] }],
  keep: [{ at: [58, 10], size: [4, 4] }],
  material: { E: 2680, nu: 0.36 },
  thickness: 2,
  cell: 2,
  filter: 4.5,
  ...more,
});

test('a stress-limited result ends crisp (under a tenth grey), and reports its grey share and the peak as drawn', () => {
  const spec = discretise(cantilever({ stress: 40 })),
    r = optimise(spec);
  assert.equal(r.grey, grey(r.density, spec.passive), 'grey is the share of design cells between 0.1 and 0.9');
  assert.ok(r.grey < 0.1, `grey ${r.grey}`);
  assert.ok(r.stress.peak <= 40 * 1.03, `peak ${r.stress.peak} MPa against 40`);
  const { peak, surface } = r.stress.drawn;
  assert.ok(peak > 0 && Number.isFinite(peak), `as drawn, at the cells' centres: ${peak} MPa`);
  assert.ok(surface >= peak, `as drawn, at the surface (${surface} MPa) reads no lower than at the centres (${peak})`);
  assert.ok(peak < 40 * 1.25, `as drawn, the peak (${peak} MPa) is near the limit, not a blurred part's`);
  assert.equal(r.warnings, undefined, 'crisp: no warning');
});

test('a stress-limited result that ends grey says so, and to check it on finer cells', () => {
  // Too few steps to settle or sharpen
  const r = optimise(discretise(cantilever({ stress: 40, steps: 30 })));
  assert.ok(r.grey > 0.1, `grey ${r.grey}`);
  assert.ok(r.stress.drawn, 'the peak as drawn is reported however grey it is');
  // (stopped early, its part as drawn may also read over the limit at its surface, which is a warning of its own:
  // test/stress-surface.test.mjs)
  const said = (r.warnings || []).filter((w) => /grey/.test(w));
  assert.equal(said.length, 1, JSON.stringify(r.warnings));
  assert.match(said[0], /smaller cells/);
});

test('every result reports its grey share, the stiffest layout too', () => {
  const spec = discretise(cantilever({ volume: 0.5, steps: 40 })),
    r = optimise(spec);
  assert.equal(r.grey, grey(r.density, spec.passive));
  assert.equal(r.stress, undefined);
});
