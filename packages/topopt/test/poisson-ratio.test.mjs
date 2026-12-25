// discretise took any number as a material's Poisson's ratio. Most outside -1 to 0.5 then stopped inside the solver, with
// a message naming one of its functions, and a flat design at exactly 0.5 was solved, where fea's analyse refuses the
// same input in a plain sentence (issue #864, Hardening 10.101). It is now refused by name, before any maths, in
// analyse's words.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { discretise } from '@rulecad/topopt';
import { analyse, grid } from '@rulecad/fea';

const flat = {
  space: { at: [10, 5], size: [20, 10] },
  supports: [{ at: [0, 5], size: [0.1, 10] }],
  loads: [{ at: [20, 5], r: 1, force: [0, -1] }],
  thickness: 2,
  cell: 1,
  volume: 0.4,
};
const solid = {
  space: { at: [4, 2, 2], size: [8, 4, 4] },
  supports: [{ at: [0, 2, 2], size: [0.1, 4, 4] }],
  loads: [{ at: [8, 2, 2], r: 1, force: [0, 0, -1] }],
  cell: 1,
  volume: 0.4,
};

const refusal = (run) => {
  try {
    run();
  } catch (e) {
    return e;
  }
  return null;
};

for (const [name, design] of Object.entries({ flat, solid }))
  test(`a ${name} design refuses a Poisson's ratio outside -1 to 0.5 by name`, () => {
    for (const nu of [0.5, 0.7, 35, -1, -2, Infinity, NaN]) {
      const e = refusal(() => discretise({ ...design, material: { E: 2000, nu } }));
      assert.ok(e, `nu ${nu} was taken without a word`);
      assert.equal(e.code, 'topopt.material', `nu ${nu}: ${e.message}`);
      assert.equal(e.field, 'material.nu');
      assert.match(e.message, /Poisson's ratio nu between -1 and 0\.5/);
    }
    for (const nu of [0.499, 0.35, 0, -0.5]) discretise({ ...design, material: { E: 2000, nu } });
  });

test("a rule set's poisson is held to the same range", () => {
  const e = refusal(() => discretise({ ...flat, material: { modulus: 2000, poisson: 0.5 } }));
  assert.equal(e?.field, 'material.nu');
});

test('topopt and fea refuse the same slip in the same words', () => {
  const g = grid({ nx: 2, ny: 2, h: 1 }),
    material = { E: 2000, nu: 0.5 },
    ours = refusal(() => discretise({ ...flat, material })),
    theirs = refusal(() =>
      analyse({
        grid: g,
        density: new Float64Array(g.cells).fill(1),
        material,
        fixed: new Uint8Array(g.dofs).fill(1),
        loads: [new Float64Array(g.dofs)],
      }),
    );
  assert.equal(ours.message, theirs.message);
});
