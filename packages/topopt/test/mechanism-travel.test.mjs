// A compliant mechanism made by topopt can end barely moving: a run that leaves the output all but still keeps any
// stress limit, so neither its result nor a test that reads only the stress said so. A mechanism's result now says how
// far its first step moved the output (firstTravel) and whether it ends moving less than that (barelyMoves, with a
// warning). The plain mechanism mode also divides its objective by the first step's travel, as the worst-of-three
// mode does, so the same part in other units or under another force is optimised the same way.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { discretise, optimise } from '@rulecad/topopt';

// Sigmund's force inverter (as in test.mjs): a 40 × 20 mm block held at its left corners, pushed to the right at the
// middle of its left edge against a spring; the output, the middle of its right edge, should move to the left
const inverter = (extra = {}) =>
  discretise({
    space: { at: [20, 10], size: [40, 20] },
    cell: 1,
    volume: 0.3,
    filter: 1.5,
    material: { E: 1, nu: 0.3 },
    thickness: 1,
    supports: [
      { at: [0.5, 0.5], size: [1, 1] },
      { at: [0.5, 19.5], size: [1, 1] },
    ],
    loads: [{ at: [0.5, 10], size: [1, 2], force: [1, 0] }],
    input_spring: 0.1,
    output: { at: [39.5, 10], size: [1, 2], direction: [-1, 0], spring: 0.1 },
    ...extra,
  });

test("a mechanism that barely moves says so: a field and a warning, against the first step's travel", () => {
  // Stopped after three steps the design is still near the even block it started from, whose output moves the way
  // it is pushed: the wrong way
  let first = null;
  const short = optimise(inverter({ steps: 3 }), {
    onStep: (s) => {
      first ??= s.travel;
    },
  });
  assert.ok(short.mechanism.firstTravel > 0, `the first step's travel: ${short.mechanism.firstTravel} mm`);
  assert.equal(short.mechanism.firstTravel, Math.abs(first), "the first step's travel, either way");
  assert.ok(short.mechanism.travel < short.mechanism.firstTravel, `ends at ${short.mechanism.travel} mm`);
  assert.equal(short.mechanism.barelyMoves, true);
  const warning = (short.warnings || []).find((w) => /barely moves/.test(w));
  assert.ok(warning, JSON.stringify(short.warnings));
  assert.match(warning, /the even block the optimiser started from moved it/);
  assert.match(warning, /volume a hair either side \(say 0\.3001 or 0\.2999 in place of 0\.3\)/);
  // (the volume it suggests is the problem's own, a hair either side)
  const other = optimise(inverter({ steps: 3, volume: 0.4 }));
  assert.equal(other.mechanism.barelyMoves, true);
  assert.match(
    other.warnings.find((w) => /barely moves/.test(w)),
    /say 0\.4001 or 0\.3999 in place of 0\.4\)/,
  );
  // Optimised to the end, the output moves several times as far as the first step's, and nothing is said
  const done = optimise(inverter({ steps: 400 }));
  assert.ok(done.mechanism.travel > 5 * done.mechanism.firstTravel, JSON.stringify(done.mechanism));
  assert.equal(done.mechanism.barelyMoves, false);
  assert.equal(done.warnings, undefined);
});

test("the plain mechanism mode is optimised the same under any force: its objective is over the first step's travel", () => {
  // The part is linear: a thousand times the force moves everything a thousand times as far. Divided by the first
  // step's travel, the objective is the same, so the layout is too. (Unscaled, the optimiser's steps depended on the
  // force, and the layouts parted)
  const at = (f) => optimise(inverter({ steps: 30, loads: [{ at: [0.5, 10], size: [1, 2], force: [f, 0] }] }));
  const one = at(1),
    many = at(1000);
  const apart = Math.max(...one.density.map((d, e) => Math.abs(d - many.density[e])));
  assert.ok(apart < 1e-6, `the layouts differ by up to ${apart} in a cell's density`);
  assert.ok(
    Math.abs(many.mechanism.travel / one.mechanism.travel - 1000) < 1e-3,
    `${many.mechanism.travel} mm against ${one.mechanism.travel}`,
  );
});
