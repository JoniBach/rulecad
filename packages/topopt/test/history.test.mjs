// Three small problems optimised step by step, their whole histories held to the bit (issue #494): the stiffest part
// that fills a volume, a mechanism, and a solid part whose voids are kept open to the outside. Each history (every
// step's figures and densities, then the result's densities, compliance and figures) is kept as a digest, so a change
// that moves any number, however little, fails here. They were recorded with the default backend, in one thread,
// before topopt.mjs was split into modules; a change meant to move the numbers records them again (RECORD=1 prints
// the new digests) and says why in its change note.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { discretise, optimise } from '@rulecad/topopt';

// A digest of a value: numbers by their 64 bits, typed arrays by their bytes, objects key by key in order of name.
// How long the run took (seconds) is left out, as it differs from run to run
function digest(value) {
  const hash = crypto.createHash('sha256'),
    bits = Buffer.alloc(8);
  const add = (v) => {
    if (v === null || v === undefined) hash.update(String(v));
    else if (typeof v === 'number') {
      bits.writeDoubleLE(v);
      hash.update(bits);
    } else if (typeof v === 'string' || typeof v === 'boolean') hash.update(`${typeof v}:${v}`);
    else if (ArrayBuffer.isView(v)) {
      hash.update(v.constructor.name);
      hash.update(Buffer.from(v.buffer, v.byteOffset, v.byteLength));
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

const RECORDED = {
  compliance: 'e6efb552c243e351ad84c4333eb5cebb0fdbb58efa9525a55d2f4f03d3d31d06',
  mechanism: '4db3bf1d4bcdec97f054fc82adeda4ad6d296f4de33f445a04506ec221b112de',
  vent: '63d8e28d731e09e679e1d523428a2f3da54bba2252d51e489c92bf7a6402cba3',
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
    steps: 60,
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
};

for (const [name, problem] of Object.entries(PROBLEMS))
  test(`${name}: every step's figures and densities, and the result, are as recorded to the bit`, () => {
    const h = history(problem),
      d = digest(h);
    if (process.env.RECORD) console.log(`${name}: '${d}', (${h.steps.length} steps)`);
    assert.ok(h.steps.length > 10, `it ran: ${h.steps.length} steps`);
    assert.equal(d, RECORDED[name], `${name}'s history has moved`);
  });
