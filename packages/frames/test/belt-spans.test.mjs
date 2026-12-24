// beltSpans: a belt's two spans under a push, shared by their lengths and taken at their worst along the travel (#358).
// The motor holds the pulley, so the carriage hangs between span a and span b, each as stiff as one over its length:
// a push F changes span a by F b / (a + b), not by F / 2.
import test from 'node:test';
import assert from 'node:assert/strict';
import { beltLayout, beltSpans, railModel } from '../frames.mjs';
import { load as loadFrames } from '@rulecad/frames';
// (every rule set these tests read, loaded first: the packages load their sets when asked, issue #509)
await loadFrames();

// the README's layout: an MGN12H rail 300 mm long from 30 mm on a 400 mm 2020, the kit's NEMA 17, GT2 pulley and idler
const m = railModel('rail-mgn12', { length: 300, variant: 'MGN12H' }),
  c = m.carriage,
  lane = m.lanes[0];
const L = beltLayout('2020-misumi-hfs5', {
  face: 'top',
  beam: 400,
  rail: { from: 30, length: 300, width: m.rail.width, height: m.rail.height },
  carriage: {
    top: c.height,
    width: c.width,
    length: c.lengthMax,
    clearance: c.clearance,
    holes: c.holes,
    thread: c.thread,
    depth: c.depth,
    rest: lane.rest,
    travel: lane.travel,
  },
});

test("beltSpans: the short span at the travel's start takes the push by the spans' lengths, by hand", () => {
  // the carriage's middle at its start, 30 + 22.9 = 52.9 mm; span a from the clamp's end (15 mm short of the middle) to
  // the pulley's top at -22.15 mm: 60.05 mm. Span b from the clamp's other end to the idler's top at 364 - 0.55 =
  // 363.45 mm, half round its 6.366 mm pitch circle and back along the 385.6 mm return run: 295.55 + 20.0 + 385.6 =
  // 701.15 mm. Span a takes 701.15 / 761.2 = 0.9211 of the push: 24.7 N leaves it 25 - 22.75 = 2.25 N, under the belt's
  // 9.3 N least static tension, where half and half would have given 12.65 N
  const s = beltSpans(L, { force: 24.7 });
  assert.deepEqual([s.at, s.span, s.a, s.b], [52.9, 'a', 60.05, 701.149]);
  assert.ok(Math.abs(s.share - 701.149 / 761.199) < 1e-6, `${s.share}`);
  assert.ok(Math.abs(s.slack - 2.25) < 0.005 && Math.abs(s.tight - 47.75) < 0.005, `${s.slack} to ${s.tight} N`);
  assert.deepEqual([s.tension, s.least, s.rated, s.ok], [25, 9.3, 173, false]);
  // the bench's own push, 1.68 N: 25 ∓ 1.55 N, well within
  const b = beltSpans(L, { force: 1.68 });
  assert.ok(b.ok && Math.abs(b.slack - (25 - 1.68 * 0.92111)) < 1e-4, JSON.stringify(b));
  // with no push both spans stay at the tension
  const z = beltSpans(L, { force: 0 });
  assert.deepEqual([z.slack, z.tight, z.ok], [25, 25, true]);
});

test('beltSpans: every place along the travel is held, and the worst is the one where the spans differ most', () => {
  const shares = L.samples.map((x) => {
    const q = L.pathAt(x);
    return Math.max(q.a, q.b) / (q.a + q.b);
  });
  const s = beltSpans(L, { force: 10 });
  assert.equal(s.share, Math.max(...shares));
  // the middle of the travel takes less than the start, and more than half: span b holds the return run too
  assert.ok(shares[10] < shares[0] && shares[10] > 0.5, JSON.stringify(shares));
});

test('beltSpans: a force that is not a number of newtons, 0 or more, is refused by name', () => {
  for (const force of [undefined, -1, NaN, '5'])
    assert.throws(() => beltSpans(L, { force }), /beltSpans: force is what the belt carries along the travel, N/);
  assert.throws(() => beltSpans(L, { force: 1, push: 2 }), /push/);
});
