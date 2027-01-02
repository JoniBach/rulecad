// Frames that nothing holds one way but their loads, as a frame hangs from its pins: the factor they buckle at as they
// swing, found against closed forms, and when they tip over (frame.mjs, leanedOn and firstFactors)
import test from 'node:test';
import assert from 'node:assert/strict';
import { frame, subdivide } from '@rulecad/fea/frame';

const alu = { E: 70000, nu: 0.33 },
  near = (got, want, rel, what) =>
    assert.ok(Math.abs(got - want) <= rel * Math.abs(want), `${what}: ${got}, not ${want}`),
  at = (node, ...force) => ({ node, force }),
  bars = (list) => list.map(([id, a, b, section]) => ({ id, a, b, section, material: alu }));

test('a post that stands on a pin, held up by a weight hung below it, buckles as it swings: the closed form, not that of a post held at its foot', () => {
  // The pin is at O. Above it a post of height c carries P at its top; below it a stiff arm of length h carries W. The
  // post leans by θ at O and its top moves by δ. Bending (EI y'' = P (δ − y), y(0) = 0, y'(0) = θ, y(c) = δ, with
  // k² = P / EI) gives δ = θ tan(k c) / k, and turning about the pin gives P δ = W h θ. So with x = k c,
  //   tan x = ρ x,  ρ = W h / (P c),
  // and the first root above 0 is the load P = EI x² / c². It has one where ρ > 1, and there x < π/2, a clamped post's.
  // Where ρ < 1 the whole turns over, whatever the post.
  const c = 400,
    h = 250,
    Wt = 100,
    I = 4000,
    model = (ratio, turn = 'pinned') => ({
      nodes: { O: [0, 0, 0], top: [0, 0, c], low: [0, 0, -h] },
      elements: bars([
        ['post', 'O', 'top', { A: 200, Iy: I, Iz: 3 * I, J: 8000 }],
        ['arm', 'O', 'low', { A: 2e5, Iy: 1e9, Iz: 1e9, J: 1e9 }],
      ]),
      supports: { O: turn },
      loads: [at('top', 0, 0, -Wt), at('low', 0, 0, (-ratio * Wt * c) / h)],
      loose: 'hold',
    }),
    root = (ratio) => {
      let [lo, hi] = [1e-6, Math.PI / 2 - 1e-12];
      for (let i = 0; i < 100; i++) {
        const x = (lo + hi) / 2;
        if (Math.tan(x) < ratio * x) lo = x;
        else hi = x;
      }
      return lo;
    };
  for (const ratio of [1.02, 1.2, 2, 5, 40]) {
    const b = frame(subdivide(model(ratio), 6)).buckling();
    near(b.factors[0] * Wt, (alu.E * I * root(ratio) ** 2) / c ** 2, 2e-3, `ratio ${ratio}`);
    assert.ok(b.rests.length && !b.tipped && b.least === undefined, JSON.stringify(b.rests));
  }
  // held at its foot it stands nearly five times as much as it does where it swings at 1.2
  const clamped = frame(subdivide(model(1.2, 'fixed'), 6)).buckling().factors[0];
  assert.ok(clamped > 4.5 * frame(subdivide(model(1.2), 6)).buckling().factors[0]);
  for (const ratio of [0, 0.5, 0.98]) {
    const b = frame(subdivide(model(ratio), 6)).buckling();
    assert.deepEqual([b.factors[0], !!b.tipped], [0, true], `ratio ${ratio}`);
  }
});

test('ways that the loads each hold up can tip the frame over together', () => {
  // A triangle O A B lies flat on a pin at O, with a weight W hung h below the pin. Its corners at A (0, L, 0) and B
  // (L, 0, 0) are pushed by F along x and along y, which turns it no way. Tilted about x alone, or about y alone, only the
  // weight does work, and pulls it back. Tilted by θ about the line between x and y both corners go in the way they are
  // pushed: F L θ² against the weight's W h θ². So it tips over where F L > W h.
  const L = 300,
    h = 200,
    W = 60,
    bar = { A: 300, Iy: 9000, Iz: 9000, J: 15000 },
    pushed = (share) => {
      const F = (share * W * h) / L;
      return frame(
        subdivide(
          {
            nodes: { O: [0, 0, 0], A: [0, L, 0], B: [L, 0, 0], low: [0, 0, -h] },
            elements: bars([
              ['a', 'O', 'A', bar],
              ['b', 'O', 'B', bar],
              ['ab', 'A', 'B', bar],
              ['hang', 'O', 'low', bar],
            ]),
            supports: { O: { x: true, y: true, z: true, rz: true } },
            loads: [at('A', F, 0, 0), at('B', 0, F, 0), at('low', 0, 0, -W)],
            loose: 'hold',
          },
          4,
        ),
      ).buckling();
    };
  for (const share of [0.3, 0.9]) assert.ok(pushed(share).factors[0] > 1 && !pushed(share).tipped, `share ${share}`);
  for (const share of [1.1, 1.5, 4]) {
    const b = pushed(share);
    assert.deepEqual([b.factors[0], b.tipped?.length], [0, 2], `share ${share}`);
  }
});

// Two arms lean out at 45 degrees from a pin, c up and c out each, a weight on the end of each, and a hanger h long below
// with a weight that holds them up `share` times over. Turned about the pin line it is 2 P c that leans against W h. Half
// of what each arm carries is a shear, and what a member's shear does to a frame is in no factor
const vee = (share) => {
  const c = 300,
    h = 400,
    P = 100,
    arm = { A: 400, Iy: 3e4, Iz: 3e4, J: 4e4 };
  return {
    model: subdivide(
      {
        nodes: { o: [0, 0, 0], low: [0, 0, -h], p: [c, 0, c], q: [-c, 0, c] },
        elements: bars([
          ['h', 'o', 'low', { A: 1600, Iy: 2e6, Iz: 2e6, J: 3e6 }],
          ['a', 'o', 'p', arm],
          ['b', 'o', 'q', arm],
        ]),
        supports: { o: { x: true, y: true, z: true, ry: true, rz: true } },
        loose: 'hold',
      },
      4,
    ),
    loads: [at('low', 0, 0, (-share * 2 * P * c) / h), at('p', 0, 0, -P), at('q', 0, 0, -P)],
  };
};

test('a frame tips over where its loads do lean it over, though the forces along its members alone would hold it up', () => {
  for (const share of [0.6, 0.95]) {
    const { model, loads } = vee(share),
      b = frame(model).buckling({ loads });
    assert.deepEqual([b.factors[0], !!b.tipped], [0, true], `share ${share}`);
  }
});

test('where the forces along the members tell more than the loads give, the least the factor may be is given with it', () => {
  // (the share of it that the whole force gives back. By the energy of large turns, worked out apart from this solver,
  // the frame at 1.1 buckles between 24 and 48 times its load, where the forces along its members give 240)
  const { model, loads } = vee(1.1),
    f = frame(model),
    b = f.buckling({ loads });
  assert.ok(b.factors[0] > 200 && b.rests.length && b.least >= 0 && b.least < 48, `${b.factors[0]}, ${b.least}`);
  // of sums of loads, each is named, and no sum's factor is under `least`
  const c = f.combine({ all: { loads } }),
    w = c.soonest([{ all: 1 }, { all: 2 }]);
  near(w.factors[0], b.factors[0] / 2, 1e-6, 'twice the load');
  assert.ok(w.least <= b.least / 2 + 1e-9, `${w.least}`);
  assert.deepEqual(c.under([{ all: 1 }, { all: 2 }], 5).unsure, [0, 1]);
  // held up many times over, it is next to what the forces along them tell
  const far = vee(60),
    sure = frame(far.model).buckling({ loads: far.loads });
  assert.ok(sure.factors[0] > 1 && sure.least === undefined, `${sure.least}`);
});

test('the factor of a hanging frame is the one it tends to on ever weaker springs', () => {
  let a = 11,
    told = 0,
    held = 0;
  const rnd = () => {
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    },
    between = (x, y) => x + (y - x) * rnd();
  for (let i = 0; i < 40; i++) {
    const H = between(300, 900),
      W = between(150, 700),
      up = between(50, 300),
      sec = { A: 160, Iy: between(500, 7000), Iz: between(500, 7000), J: 1500 },
      P = between(20, 300),
      // (on one pin and a slide it can also turn about the plumb line, which plumb loads leave alone)
      second = i % 4 < 2 ? { x: true, y: true, z: true } : { z: true },
      model = subdivide(
        {
          nodes: { t: [0, 0, 0], u: [W, 0, 0], b: [0, 0, -H], c: [W, 0, -H], e: [W * rnd(), up, -H] },
          elements: bars([
            ['z1', 't', 'b', sec],
            ['z2', 'u', 'c', sec],
            ['x1', 'b', 'c', sec],
            ['s', i % 3 ? 'b' : 'c', 'e', sec],
          ]),
          supports: { t: 'pinned', u: second },
          loads: [at('b', between(-3, 3) * P, 0, -P), at('c', 0, 0, -P * between(-0.3, 1.5))],
          loose: 'hold',
        },
        3,
      ),
      b = frame(model)
        .combine({ all: { loads: model.loads } })
        .soonest([{ all: 1 }]); // (null where nothing is squeezed)
    if (!b?.rests) continue;
    told++;
    // the same frame on a spring against each turn it was found loose in, as weak as the solve can bear
    const springs = { t: { x: true, y: true, z: true }, u: second };
    for (const { node, freedom } of b.rests)
      springs[node] = { ...springs[node], [freedom]: freedom[0] === 'r' ? 1 : 1e-5 };
    near(b.factors[0], frame({ ...model, supports: springs }).buckling().factors[0], 2e-3, `frame ${i}`);
    const fixed = Object.fromEntries(
      Object.entries(springs).map(([n, s]) => [n, Object.fromEntries(Object.keys(s).map((k) => [k, true]))]),
    );
    if (frame({ ...model, supports: fixed }).buckling().factors[0] > 1.1 * b.factors[0]) held++;
  }
  assert.ok(told >= 10 && held >= 5, `${told} frames hang, ${held} of them far from the factor they have held there`);
});

test('a short rigid link said to be whole stays in one piece as the rest is cut, and a soft sway beside it is not lost', () => {
  // A mast of 1200 mm stands fixed, and a short rigid link at its top carries a beam out to one side with a weight
  const bar = { A: 160, Iy: 6700, Iz: 6700, J: 1500 },
    rigid = { A: 1e6, Iy: 1e8, Iz: 1e8, J: 1e8 },
    model = (whole) => ({
      nodes: { foot: [0, 0, 0], top: [0, 0, 1200], side: [10, 0, 1200], end: [330, 0, 1200] },
      elements: bars([
        ['z', 'foot', 'top', bar],
        ['link', 'top', 'side', rigid],
        ['x', 'side', 'end', bar],
      ]).map((e) => (e.id === 'link' && whole !== undefined ? { ...e, whole } : e)),
      supports: { foot: 'fixed' },
      loads: [at('end', 0, 0, -20)],
      loose: 'hold',
    });
  const cut = subdivide(model(true), 4);
  assert.deepEqual(
    cut.elements.filter((e) => e.section === rigid).map((e) => [e.id, e.a, e.b]),
    [['link', 'top', 'side']],
  );
  assert.equal(subdivide(model(false), 4).elements.length, 12);
  assert.equal(subdivide(model(), 4).elements.length, 12);
  const b = frame(cut).buckling();
  assert.ok(!frame(cut).loose.length && b.factors[0] > 1, `${b.factors[0]}`);
  assert.throws(
    () => subdivide(model('yes'), 4),
    (e) => e.code === 'fea.frame.input' && e.got === 'yes',
  );
});
