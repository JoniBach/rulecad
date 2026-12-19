// The beam solver's matrix is banded as its solve assumes (issue #521). Each Newton step solves the stiffness, and the
// solve is written for a banded matrix; but a moving body couples to the ends of every beam fixed to it, wherever they
// fall in the numbering, so a shuttle on eight leaves (939 unknowns) gave a band of 937, a dense solve at every step.
// The bodies (and any unknown a contact couples far along) are now solved apart, and the nodes as a band 5 wide. The
// answers must be what they were: the figures below are what the solver gave before the change.
import test from 'node:test';
import assert from 'node:assert/strict';
import { beamSystem, energyOf, equilibrium } from '../beams.mjs';

// A shuttle on eight leaves of PETG, 40 mm long, 3 mm apart: 939 unknowns
const guide = () =>
  beamSystem({
    bodies: { ground: { at: [0, 0], fixed: true }, shuttle: { at: [40, 0] } },
    beams: Array.from({ length: 8 }, (_, i) => ({
      name: `leaf ${i + 1}`,
      path: [
        [0, i * 3],
        [40, i * 3],
      ],
      thickness: 0.84,
      width: 6,
      E: 2100,
      from: 'ground',
      to: 'shuttle',
    })),
    segments: 40,
  });

const sys = guide(),
  d = sys.body.shuttle.dof,
  n = sys.dofs,
  mid1 = sys.nodes[19].dof, // the middle of leaf 1
  mid8 = sys.nodes[7 * 39 + 19].dof; // and of leaf 8, 819 unknowns further on

// Within the solver's own tolerance: it stops on what force is left, so places agree to about a millionth of a mm
const near = (got, want, what, tol = 1e-6) =>
  assert.ok(Math.abs(got - want) <= tol * Math.max(1, Math.abs(want)), `${what}: ${got}, before ${want}`);
const same = (r, want, label) => {
  [d, d + 1, d + 2, mid1, mid1 + 1, mid8 + 1].forEach((k, i) => near(r.q[k], want.q[i], `${label}: unknown ${k}`));
  for (const [k, v] of want.reaction) near(r.reaction.get(k), v, `${label}: reaction at ${k}`);
  assert.equal(r.converged, true, `${label} settles`);
};

test('a shuttle on eight leaves: 939 unknowns, and the solve sees a band under 30, not 937', () => {
  assert.equal(n, 939);
  const r = equilibrium(sys, { held: new Map([[d + 1, 3]]) });
  assert.ok(r.band < 30, `band ${r.band}`);
  assert.ok(r.border <= 3, `the shuttle's own unknowns solved apart, ${r.border}`);
});

test('the shuttle held 3 mm and 12 mm across: the same rest and the same force as before', () => {
  same(
    equilibrium(sys, { held: new Map([[d + 1, 3]]) }),
    {
      q: [-0.12774603276005675, 3, 0.000683549984771388, -0.06369808926679175, 1.496852188822838, 1.4962800499029152],
      reaction: [[d + 1, 2.8015844499557643]],
    },
    'held 3 mm',
  );
  same(
    equilibrium(sys, { held: new Map([[d + 1, 12]]) }),
    {
      q: [-2.105851406761687, 12, 0.011324075972852702, -1.0442603490245406, 5.960524833557123, 5.920663064199876],
      reaction: [[d + 1, 11.92391177650377]],
    },
    'held 12 mm',
  );
});

// A spring between the middles of leaf 1 and leaf 8, added through `extra` the way physics.mjs's contacts were
// written, into H[i * n + j]: a coupling far off the band, which the solve must take in, and the old way of writing it
// must still work
const k = 5;
const oldStyle = (q, g, H) => {
  const s = q[mid1 + 1] - q[mid8 + 1];
  g[mid1 + 1] += k * s;
  g[mid8 + 1] -= k * s;
  if (H) {
    H[(mid1 + 1) * n + mid1 + 1] += k;
    H[(mid8 + 1) * n + mid8 + 1] += k;
    H[(mid1 + 1) * n + mid8 + 1] -= k;
    H[(mid8 + 1) * n + mid1 + 1] -= k;
  }
  return 0.5 * k * s * s;
};
const newStyle = (q, g, H) => {
  const s = q[mid1 + 1] - q[mid8 + 1];
  g[mid1 + 1] += k * s;
  g[mid8 + 1] -= k * s;
  if (H) {
    H.add(mid1 + 1, mid1 + 1, k);
    H.add(mid8 + 1, mid8 + 1, k);
    H.add(mid1 + 1, mid8 + 1, -k);
    H.add(mid8 + 1, mid1 + 1, -k);
  }
  return 0.5 * k * s * s;
};
const tied = {
  q: [
    -0.06430307971503224, 2.145936845840859, 0.0004446359456622543, -0.03206208785022861, 1.070768314446362,
    1.070726591988274,
  ],
  reaction: [],
};

test('a spring between two leaves far apart in the numbering, written into H[i * n + j]: the same rest as before', () => {
  const r = equilibrium(sys, { extra: oldStyle, loads: new Map([[d + 1, 2]]) });
  same(r, tied, 'tied, written the old way');
  assert.ok(r.band < 30, `band ${r.band}: the far unknown is solved apart`);
  assert.ok(r.border > 3, 'the far coupling put an unknown on the border');
});

test('the same spring written with H.add: the very same answer', () => {
  const a = equilibrium(sys, { extra: oldStyle, loads: new Map([[d + 1, 2]]) }),
    b = equilibrium(sys, { extra: newStyle, loads: new Map([[d + 1, 2]]) });
  assert.deepEqual(Array.from(b.q), Array.from(a.q));
  same(b, tied, 'tied, written with add');
});

// Two leaves tied node to node in all three of their unknowns: every node of the second leaf couples to one far back,
// so more than half the unknowns would go to the border, and the step is solved whole as it always was. The answer
// must still be the old solver's
test('two leaves tied all along: the step is solved whole, and the rest is as before', () => {
  const two = beamSystem({
      bodies: { ground: { at: [0, 0], fixed: true }, shuttle: { at: [40, 0] } },
      beams: [0, 1].map((i) => ({
        name: `leaf ${i + 1}`,
        path: [
          [0, i * 3],
          [40, i * 3],
        ],
        thickness: 0.84,
        width: 6,
        E: 2100,
        from: 'ground',
        to: 'shuttle',
      })),
      segments: 30,
    }),
    m = two.dofs,
    per = two.nodes.length / 2,
    s = two.body.shuttle.dof;
  const ties = (q, g, H) => {
    let U = 0;
    for (let i = 0; i < per; i++)
      for (let c = 0; c < 3; c++) {
        const a = two.nodes[i].dof + c,
          b = two.nodes[per + i].dof + c,
          x = q[a] - q[b];
        g[a] += 2 * x;
        g[b] -= 2 * x;
        U += x * x;
        if (H) {
          H[a * m + a] += 2;
          H[b * m + b] += 2;
          H[a * m + b] -= 2;
          H[b * m + a] -= 2;
        }
      }
    return U;
  };
  const r = equilibrium(two, { extra: ties, loads: new Map([[s + 1, 2]]) });
  assert.equal(r.border, 0, 'solved whole');
  assert.ok(r.band > m / 2, `band ${r.band}: the whole matrix's`);
  assert.equal(r.converged, true);
  [-1.17779314522385, 9.103760748534777, 0.039077739547989924].forEach((v, i) =>
    near(r.q[s + i], v, `shuttle unknown ${i}`),
  );
  near(r.q[two.nodes[14].dof + 1], 4.367095535012132, 'middle of leaf 1');
  near(r.q[two.nodes[per + 14].dof + 1], 4.343357298207709, 'middle of leaf 2');
});

test("energyOf's stiffness keeps its entries, read three ways alike, and the dense array is all of them", () => {
  const q = equilibrium(sys, { held: new Map([[d + 1, 3]]) }).q,
    H = energyOf(sys, q).hessian,
    A = H.dense();
  assert.equal(A.length, n * n);
  assert.equal(H.length, n * n);
  let nonzero = 0;
  for (let i = 0; i < n; i++)
    for (let j = 0; j < n; j++) {
      const v = A[i * n + j];
      if (v !== 0) nonzero++;
      if (v !== 0 || (i * 7 + j) % 997 === 0) {
        assert.equal(H.get(i, j), v);
        assert.equal(H[i * n + j], v);
      }
    }
  assert.ok(nonzero < 0.05 * n * n, `${nonzero} entries are not zero, of ${n * n}`);
  // symmetric, as an energy's Hessian is
  for (let i = 0; i < n; i += 7) for (let j = 0; j < n; j += 5) near(H.get(i, j), H.get(j, i), `H(${i}, ${j})`, 1e-6);
});

test('without the stiffness asked for, none is made', () => {
  assert.equal(energyOf(sys, new Float64Array(n), { hessian: false }).hessian, null);
});
