// Five small problems optimised step by step, their whole histories held to the bit, one for each of optimise's
// strategies: the stiffest part that fills a volume (by the optimality criteria), a mechanism, a solid part whose voids
// are kept open to the outside (issue #494), the lightest part under a stress limit and the worst of a robust
// mechanism's three copies under a strain limit (issue #495, recorded before each strategy became a step of its own).
// Each history (every step's figures and densities, then the result's densities, compliance and figures) is kept as a
// digest, so a change that moves any number fails here. The numbers are held to 6 significant figures: the last bits of
// a result differ between systems (the maths library's exp and pow are not the same on Linux, macOS and Windows), and a
// digest of the bits failed on the first CI run. At the split itself the results were compared to the bit, before and
// after, on the machine it was made on. They were recorded with the default backend, in one thread, before topopt.mjs
// was split into modules; a change meant to move the numbers records them again (RECORD=1 prints the new digests) and
// says why in its change note. What a mechanism's result says of its layout changed with issues #1004
// (this one barely moves, by the rule there is now) and #1082 (how the part drawn from it is joined): that is held apart
// from the digest, which still says that no step, density or figure has moved.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { discretise, optimise } from '@rulecad/topopt';

// A digest of a value: numbers to 6 significant figures, typed arrays of floats the same, other typed arrays by their bytes, objects key by key in order of name.
// How long the run took (seconds) is left out, as it differs from run to run
function digest(value) {
  const hash = crypto.createHash('sha256'),
    bits = Buffer.alloc(8);
  const add = (v) => {
    if (v === null || v === undefined) hash.update(String(v));
    else if (typeof v === 'number') {
      bits.writeDoubleLE(Number(v.toPrecision(6)));
      hash.update(bits);
    } else if (typeof v === 'string' || typeof v === 'boolean') hash.update(`${typeof v}:${v}`);
    else if (ArrayBuffer.isView(v)) {
      hash.update(v.constructor.name);
      if (v instanceof Float64Array || v instanceof Float32Array) for (const x of v) add(x);
      else hash.update(Buffer.from(v.buffer, v.byteOffset, v.byteLength));
    } else if (Array.isArray(v)) {
      hash.update('[');
      v.forEach(add);
      hash.update(']');
    } else
      for (const k of Object.keys(v).sort())
        if (k !== 'seconds') {
          hash.update(k);
          add(v[k]);
        }
  };
  add(value);
  return hash.digest('hex');
}

// A problem optimised, every step's figures kept as they come, then the result
function history(problem) {
  const spec = discretise(problem),
    steps = [];
  const result = optimise(spec, { onStep: (s) => steps.push({ ...s, density: Float64Array.from(s.density) }) });
  return { steps, result };
}

// A mechanism's history as it was recorded, before issues #1004 and #1082, and what its result now says beside it
function parted({ steps, result: { warnings, ...result } }) {
  const { joined, apart, corners, outline, loose, finer, barelyMoves, ...mechanism } = result.mechanism;
  return {
    recorded: { steps, result: { ...result, mechanism: { ...mechanism, barelyMoves: false } } },
    said: { joined, apart, corners, outline, loose, finer, barelyMoves, warnings },
  };
}

const RECORDED = {
  compliance: '3b68de7aae5be0f46e5be3f606a52466efb9b56cbd6672535ebb7b48f211e03b',
  mechanism: 'c089b6f304e443585a8b055d525d16544f889a65ad1ca4db69679ab89f995f3d', // (again with issue #651: steps half as long)
  vent: '7136d8a4f65f2a3c02ab97b4c2a7bdbcfbad2e714583dd54133cd3c7bfc2d48f',
};

// The two problems of issue #495 swing from step to step (the stress limit and the strain limit switch on and off), so
// a rounding difference between systems grows until the digests of whole histories differ. They were compared to the
// bit before and after the change on one machine; here the step count and the first two steps' compliance are held to
// a part in ten thousand
const LOOSE = {
  lightest: { steps: 40, compliance: [410.8317, 145.4204] },
  worst: { steps: 10, compliance: [0.1523332, 0.1167145] }, // (the second again with issue #651: steps half as long)
};

const PROBLEMS = {
  // The README's first problem, a third of its size: a lever held at one boss and pushed down at the other
  compliance: {
    space: { at: [20, 0], size: [48, 14] },
    keep: [
      { at: [0, 0], r: 4 },
      { at: [40, 0], r: 3 },
    ],
    avoid: [
      { at: [0, 0], r: 1.8 },
      { at: [40, 0], r: 1.3 },
    ],
    supports: [{ at: [0, 0], r: 1.8 }],
    loads: [{ at: [40, 0], r: 1.3, force: [0, -20], case: 'down' }],
    material: { E: 2680, nu: 0.36 },
    thickness: 6,
    cell: 1,
    volume: 0.5,
    filter: 2,
    steps: 80,
  },
  // The README's force inverter on 2 mm cells: pushed to the right at its left edge, its right edge should move left
  mechanism: {
    space: { at: [20, 10], size: [40, 20] },
    cell: 2,
    volume: 0.3,
    filter: 3,
    material: { E: 1, nu: 0.3 },
    thickness: 1,
    supports: [
      { at: [1, 1], size: [2, 2] },
      { at: [1, 19], size: [2, 2] },
    ],
    loads: [{ at: [1, 10], size: [2, 4], force: [1, 0] }],
    input_spring: 0.1,
    output: { at: [39, 10], size: [2, 4], direction: [-1, 0], spring: 0.1 },
    steps: 10, // (a longer run of a mechanism drifts on another system until its last figures differ: CI, 2026-12-19)
  },
  // A small solid block held at its foot and twisted at its top, its voids prevented
  vent: {
    space: { at: [0, 0, 5], size: [8, 8, 10] },
    keep: [
      { at: [0, 0, 0.5], size: [8, 8, 1] },
      { at: [0, 0, 9.5], size: [8, 8, 1] },
    ],
    supports: [{ at: [0, 0, 0.5], size: [8, 8, 1] }],
    loads: [
      { at: [3.5, 0, 9.5], r: 1, force: [0, 1, 0] },
      { at: [-3.5, 0, 9.5], r: 1, force: [0, -1, 0] },
      { at: [0, 3.5, 9.5], r: 1, force: [-1, 0, 0] },
      { at: [0, -3.5, 9.5], r: 1, force: [1, 0, 0] },
    ],
    material: { E: 1000, nu: 0.3 },
    cell: 1,
    volume: 0.45,
    voids: 'prevented',
    steps: 30,
  },
  // The tests' cantilever under a stress limit of 20 MPa, its first 40 steps (long before it settles)
  lightest: {
    space: { at: [30, 10], size: [60, 20] },
    supports: [{ at: [0, 10], size: [0.1, 20] }],
    loads: [{ at: [60, 10], r: 2, force: [0, -50] }],
    keep: [{ at: [58, 10], size: [4, 4] }],
    material: { E: 2680, nu: 0.36 },
    thickness: 2,
    cell: 2,
    stress: 20,
    filter: 4.5,
    steps: 40,
  },
  // The force inverter above in PLA, robust under a strain limit of 0.15%: its first ten steps, as the mechanism's
  worst: {
    space: { at: [20, 10], size: [40, 20] },
    cell: 2,
    volume: 0.3,
    filter: 3,
    material: { E: 2680, nu: 0.36 },
    thickness: 4,
    supports: [
      { at: [1, 1], size: [2, 2] },
      { at: [1, 19], size: [2, 2] },
    ],
    loads: [{ at: [1, 10], size: [2, 4], force: [10, 0] }],
    input_spring: 0.268,
    output: { at: [39, 10], size: [2, 4], direction: [-1, 0], spring: 0.268 },
    robust: true,
    strain: 0.0015,
    steps: 10,
  },
};

for (const [name, problem] of Object.entries(PROBLEMS))
  if (LOOSE[name])
    test(`${name}: the step count and the first steps' compliance are as recorded`, () => {
      const h = history(problem),
        want = LOOSE[name];
      assert.equal(h.steps.length, want.steps);
      want.compliance.forEach((c, i) =>
        assert.ok(Math.abs(h.steps[i].compliance - c) <= 1e-4 * c, `${name} step ${i + 1}: ${h.steps[i].compliance}`),
      );
    });
  else
    test(`${name}: every step's figures and densities, and the result, are as recorded to the bit`, () => {
      const h = history(problem),
        { recorded, said } = h.result.mechanism ? parted(h) : { recorded: h },
        d = digest(recorded);
      if (process.env.RECORD) console.log(`${name}: '${d}', (${h.steps.length} steps)`);
      assert.ok(h.steps.length >= 10, `it ran: ${h.steps.length} steps`);
      assert.equal(d, RECORDED[name], `${name}'s history has moved`);
      if (!said) return;
      const { warnings, ...how } = said;
      assert.deepEqual(how, {
        joined: false,
        apart: undefined,
        corners: true,
        outline: 'apart',
        loose: [
          { size: 52, at: [32.15, 10] },
          { size: 16, at: [21, 4] },
          { size: 16, at: [21, 16] },
        ],
        finer: 1,
        barelyMoves: true,
      });
      assert.equal(warnings.length, 2);
      assert.match(warnings[0], /barely moves: its output travels 0\.86 mm, only 3\.4 times the 0\.25 mm/);
      assert.match(warnings[1], /comes apart: .* a hinge of no width\. Give it smaller cells, .*: 1 mm$/);
    });
