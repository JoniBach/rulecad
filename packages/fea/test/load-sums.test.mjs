// Loads that may each act either way, judged in every mix of ways without a solve for each (issue #1126). A frame's
// statics are linear in its loads, so `combine` solves each load once and adds them up; its buckling is not, so
// `soonest` solves the mixes that could be worst and shows by a test of many at once that the rest are not. The speed is
// held here by counting solves, never by the clock, and the figures by solving every mix by itself.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { frame, sizing, subdivide } from '@rulecad/fea/frame';
import { readSizing, sizingDesigns } from '../sizing.mjs';
import { relClose } from '../../../test/assert.mjs';

const G = [0, 0, -9.81];
const rng = (seed) => {
  let s = seed;
  return () => (s = (s * 16807 + 11) % 2147483647) / 2147483647;
};
const bar = (b, h = b) => ({
  name: `bar ${b} x ${h}`,
  section: { A: b * h, Iy: (b * h ** 3) / 12, Iz: (h * b ** 3) / 12, J: 0.14 * b * h ** 3, cy: b / 2, cz: h / 2 },
  material: { E: 70000, nu: 0.33, density: 2.7, strength: 205 },
});
// a table on four posts, its rails on sprung joints, a mass on it, and `count` loads that may each act either way: a
// force aslant (or a moment) on a rail or a post, of a size of its own
function loaded(seed, count, supports = 'fixed') {
  const r = rng(seed * 977 + 5),
    [W, D, H] = [300 + 400 * r(), 200 + 300 * r(), 300 + 300 * r()],
    nodes = {
      a: [0, 0, 0],
      b: [W, 0, 0],
      c: [0, D, 0],
      d: [W, D, 0],
      A: [0, 0, H],
      B: [W, 0, H],
      C: [0, D, H],
      D: [W, D, H],
      m: [W * 0.4, 0, H],
      n: [W * 0.7, D, H],
      p: [0, 0, H * 0.6],
    },
    { section, material } = bar(12, 16),
    sprung = { a: { ry: 4e5, rz: 4e5 }, b: { ry: 4e5, rz: 4e5 } },
    el = (id, a, b, of, ends) => ({ id, of, a, b, section, material, ...(ends ? { ends } : {}) });
  const model = {
    nodes,
    elements: [
      el('z1a', 'a', 'p', 'z1'),
      el('z1b', 'p', 'A', 'z1'),
      el('z2', 'b', 'B', 'z2'),
      el('z3', 'c', 'C', 'z3'),
      el('z4', 'd', 'D', 'z4'),
      el('x1a', 'A', 'm', 'x1', { a: sprung.a }),
      el('x1b', 'm', 'B', 'x1', { b: sprung.b }),
      el('x2a', 'C', 'n', 'x2', { a: sprung.a }),
      el('x2b', 'n', 'D', 'x2', { b: sprung.b }),
      el('y1', 'A', 'C', 'y1', sprung),
      el('y2', 'B', 'D', 'y2', sprung),
    ],
    supports: Object.fromEntries(['a', 'b', 'c', 'd'].map((k) => [k, supports])),
    gravity: G,
  };
  const aslant = (size) => [0, 1, 2].map(() => size * (r() - 0.5)),
    parts = { weights: { gravity: G, loads: [{ node: 'm', force: [0, 0, -300 * r()] }] } };
  for (let i = 0; i < count; i++) {
    const node = ['m', 'n', 'p', 'B', 'C'][Math.floor(r() * 5)],
      size = 10 ** (1 + 2.5 * r());
    parts[`load ${i}`] = { loads: [r() < 0.25 ? { node, moment: aslant(100 * size) } : { node, force: aslant(size) }] };
  }
  const sums = Array.from({ length: 2 ** count }, (_, m) => ({
    weights: 1,
    ...Object.fromEntries(Array.from({ length: count }, (_i, i) => [`load ${i}`, (m >> i) & 1 ? -1 : 1])),
  }));
  return { model, parts, sums };
}
const turned = (l, k) => ({
  ...l,
  ...(l.force ? { force: l.force.map((v) => k * v) } : {}),
  ...(l.moment ? { moment: l.moment.map((v) => k * v) } : {}),
});
// a sum's loads, all said at once, as one solve takes them
const whole = (parts, sum) => Object.entries(sum).flatMap(([p, k]) => parts[p].loads.map((l) => turned(l, k)));
// the first buckling factor under every sum, each solved by itself (none where nothing is squeezed)
const eachByItself = (f, parts, sums) =>
  sums.map((sum) => {
    try {
      return f.buckling({ loads: whole(parts, sum) }).factors[0] ?? Infinity;
    } catch (e) {
      assert.equal(e.code, 'fea.frame.compression');
      return Infinity;
    }
  });

// two results alike, figure by figure, each to a share of the largest of its kind (so that 0 is asked no more than that)
function alike(got, want, what) {
  if (typeof want === 'number')
    return assert.ok(Math.abs(got - want) <= 1e-9 * Math.max(1, Math.abs(want)), `${what}: ${got}, ${want}`);
  if (want === null || typeof want !== 'object') return assert.equal(got, want, what);
  if (Array.isArray(want) && want.every((v) => typeof v === 'number')) {
    const size = Math.max(1, ...want.map(Math.abs));
    assert.equal(got.length, want.length, what);
    want.forEach((v, i) => assert.ok(Math.abs(got[i] - v) <= 1e-9 * size, `${what}[${i}]: ${got[i]}, ${v}`));
    return;
  }
  assert.deepEqual(Object.keys(got).sort(), Object.keys(want).sort(), what);
  for (const k of Object.keys(want)) alike(got[k], want[k], `${what}.${k}`);
}

test('any sum of loads solved once each gives every figure its loads give solved together', () => {
  for (let seed = 1; seed <= 6; seed++) {
    const { model, parts, sums } = loaded(seed, 3),
      f = frame(model),
      c = f.combine({ ...parts, along: { loads: [{ element: 'x2b', spread: [0.1, 0.2, -0.3], axes: 'local' }] } });
    for (const sum of sums)
      alike(c.statics(sum), f.statics({ loads: whole(parts, sum) }), `seed ${seed}, ${JSON.stringify(sum)}`);
    // a part may be taken any number of times, and a load spread along an element is a part like any other
    const direct = f.statics({
      loads: [
        ...whole(parts, { weights: 1, 'load 1': -2.5 }),
        { element: 'x2b', spread: [0.2, 0.4, -0.6], axes: 'local' },
      ],
      samples: 4,
    });
    alike(c.statics({ weights: 1, 'load 1': -2.5, along: 2 }, { samples: 4 }), direct, `seed ${seed}, taken in shares`);
  }
});

test('the mix that buckles a frame soonest is found among 64 with few solves, and no other buckles it sooner', () => {
  for (let seed = 1; seed <= 16; seed++) {
    const { model, parts, sums } = loaded(seed, seed % 4 ? 4 : 6),
      f = frame(subdivide(model, 2)),
      w = f.combine(parts).soonest(sums);
    const factors = eachByItself(f, parts, sums),
      least = Math.min(...factors);
    relClose(w.factors[0], least, 1e-5, `seed ${seed}: the least of ${sums.length} factors`);
    assert.equal(w.factors[0], factors[w.at], `seed ${seed}: to the last digit what buckling() gives for that mix`);
  }
  // the more loads, the smaller the share of the mixes worked on: of 256, no more than one in four is tested, and a
  // handful solved
  for (let seed = 1; seed <= 8; seed++) {
    const { model, parts, sums } = loaded(seed, 8),
      w = frame(subdivide(model, 2)).combine(parts).soonest(sums);
    assert.equal(sums.length, 256);
    assert.ok(w.solves <= 8, `seed ${seed}: ${w.solves} solves`);
    assert.ok(w.tests <= 64, `seed ${seed}: ${w.tests} tests`);
  }
});

test('every mix that buckles a frame under a limit is found, with its factor, and no other', () => {
  for (let seed = 1; seed <= 10; seed++) {
    const { model, parts, sums } = loaded(seed, 5),
      f = frame(subdivide(model, 2)),
      c = f.combine(parts),
      factors = eachByItself(f, parts, sums),
      sorted = factors.filter(Number.isFinite).sort((a, b) => a - b),
      // a limit between two of the factors, so that some are under it (and one that none is under)
      limit = (sorted[7] + sorted.find((v) => v > sorted[7] * 1.001)) / 2 || sorted[0] * 2,
      r = c.under(sums, limit);
    assert.deepEqual(
      r.found.map((x) => x.at),
      factors.flatMap((v, i) => (v < limit ? [i] : [])),
      `seed ${seed}, under ${limit}`,
    );
    for (const { at, factor } of r.found) assert.equal(factor, factors[at], `seed ${seed}, mix ${at}`);
    assert.deepEqual([r.whole, r.tipping], [true, []]);
    // where none is under it, one test shows it of them all
    const none = c.under(sums, sorted[0] * 0.2);
    assert.deepEqual([none.found, none.solves], [[], 0], `seed ${seed}`);
    // and it stops where it is told to, and says so
    const some = c.under(sums, limit, { most: 2 });
    assert.deepEqual([some.whole, some.solves], [false, 2], `seed ${seed}`);
    assert.throws(() => c.under(sums, 0), { code: 'fea.frame.input', field: 'limit' });
  }
});

test('mixes of loads that only bend a frame are solved once, as they squeeze it alike', () => {
  // a post under a weight, and six loads on its top that push it sideways: none changes what squeezes it
  const { section, material } = bar(20),
    post = {
      nodes: { foot: [0, 0, 0], top: [0, 0, 500] },
      elements: [{ id: 'z', a: 'foot', b: 'top', section, material }],
      supports: { foot: 'fixed' },
    },
    parts = { weight: { loads: [{ node: 'top', force: [0, 0, -500] }] } };
  for (let i = 0; i < 6; i++) parts[`side ${i}`] = { loads: [{ node: 'top', force: [100 * i + 7, 900 - 130 * i, 0] }] };
  const sums = Array.from({ length: 64 }, (_, m) => ({
      weight: 1,
      ...Object.fromEntries(Array.from({ length: 6 }, (_i, i) => [`side ${i}`, (m >> i) & 1 ? -1 : 1])),
    })),
    f = frame(subdivide(post, 4)),
    w = f.combine(parts).soonest(sums);
  assert.deepEqual([w.at, w.solves, w.tests], [0, 1, 0]);
  relClose(w.factors[0], f.buckling({ loads: parts.weight.loads }).factors[0], 1e-5, 'as under the weight alone');
});

test('a mix that tips the frame over is the soonest, and with nothing squeezed there is none', () => {
  // one post on a pinned foot, held from turning about its length: squeezed it falls over, pulled it hangs
  const { section, material } = bar(10),
    post = {
      nodes: { foot: [0, 0, 0], top: [0, 0, 400] },
      elements: [{ id: 'z', a: 'foot', b: 'top', section, material }],
      supports: { foot: { x: true, y: true, z: true, rz: true } },
      loose: 'hold',
    },
    c = frame(subdivide(post, 2)).combine({
      up: { loads: [{ node: 'top', force: [0, 0, 50] }] },
      push: { loads: [{ node: 'top', force: [0, 0, 80] }] },
    });
  const w = c.soonest([
    { up: 1, push: 1 },
    { up: 1, push: -1 },
  ]);
  assert.deepEqual([w.at, w.factors, w.tipped.length > 0], [1, [0], true]);
  // every sum that tips it is named, one for each way they squeeze it
  const all = c.soonest([
    { up: -1, push: -1 },
    { up: 1, push: 1 },
    { up: 1, push: -1 },
    { up: -1, push: -1 },
  ]);
  assert.deepEqual([all.at, all.tipping], [0, [0, 2]]);
  assert.equal(c.soonest([{ up: 1, push: 1 }]), null);
  assert.equal(c.soonest([]), null);
  // a sum that moves the frame where nothing holds it is refused, as its loads said together are
  const side = frame(post).combine({ side: { loads: [{ node: 'top', force: [5, 0, 0] }] } });
  assert.throws(
    () => side.statics({ side: 1 }),
    (e) => e.code === 'fea.frame.mechanism' && e.driven === true,
  );
});

test('of a frame that hangs from its pins, the mix that buckles it soonest is found too: a way the loads hold up is no way a test may pass over', () => {
  // two posts pinned at their tops, a thin rail between their feet, weights on it, and three loads that each act either
  // way. The frame swings about its pins, held up by the weights, and buckles as it swings
  const post = bar(14, 18),
    rail = bar(6),
    el = (id, a, b, { section, material }) => ({ id, a, b, section, material }),
    f = frame(
      subdivide(
        {
          nodes: { A: [0, 0, 0], D: [400, 0, 0], B: [0, 0, -220], C: [400, 0, -220], m: [160, 0, -220] },
          elements: [
            el('z1', 'A', 'B', post),
            el('x1', 'B', 'm', rail),
            el('x2', 'm', 'C', rail),
            el('z2', 'D', 'C', post),
          ],
          supports: { A: 'pinned', D: 'pinned' },
          loose: 'hold',
        },
        2,
      ),
    ),
    at = (node, ...force) => ({ node, force });
  assert.ok(f.loose.length, 'the frame is loose about its pins');
  for (const push of [27, 50, 100]) {
    const parts = {
        weights: { loads: [at('m', 0, 0, -60), at('B', 0, 0, -35)] },
        p: { loads: [at('C', -push, 0, -11)] },
        q: { loads: [at('C', -push, 0, -7)] },
        r: { loads: [at('m', -7, 0, -2)] },
      },
      sums = [1, -1].flatMap((p) => [1, -1].flatMap((q) => [1, -1].map((r) => ({ weights: 1, p, q, r })))),
      c = f.combine(parts),
      w = c.soonest(sums),
      each = eachByItself(f, parts, sums);
    relClose(w.factors[0], Math.min(...each), 1e-5, `pushed by ${push} N: mix ${w.at}`);
    // and so are all that buckle it under a limit
    for (const limit of [5, 32, 40])
      assert.deepEqual(
        c.under(sums, limit).found.map((x) => x.at),
        each.flatMap((v, i) => (v < limit ? [i] : [])),
        `pushed by ${push} N, under ${limit}`,
      );
    // each mix that squeezes anything has the weights, and they alone hold the frame from swinging about its pins
    const squeezing = each.flatMap((v, i) => (Number.isFinite(v) ? [i] : []));
    assert.deepEqual(w.resting, squeezing, `pushed by ${push} N`);
  }
  // the mixes that only hold the frame up by their loads are named also where another comes out soonest: two pushes that
  // squeeze the rail end to end leave the way the frame swings alone
  const squeeze = [at('B', 200, 0, 0), at('C', -200, 0, 0)],
    c = f.combine({ squeeze: { loads: squeeze }, weights: { loads: [at('B', 0, 0, -35), at('C', 0, 0, -35)] } }),
    w = c.soonest([{ squeeze: 1 }, { squeeze: 0.1, weights: 1 }]);
  assert.deepEqual([w.at, w.rests, w.resting], [0, undefined, [1]]);
  assert.equal(c.soonest([{ squeeze: 1 }]).resting, undefined);
});

const limits = {
  deflection: [
    { node: 'm', limit: 1 },
    { node: 'n', limit: 1, along: [1, 0, 0] },
    { member: 'x1', limit: 0.5, along: [0, 0, -1], held: [0, 300] },
    { member: 'z1', limit: 1 },
  ],
  stress: { margin: 2 },
  buckling: { factor: 2, euler: 1 },
};
const groups = { posts: ['z1', 'z2', 'z3', 'z4'], rails: ['x1', 'x2', 'y1', 'y2'] },
  choices = [bar(12, 16), bar(20), bar(30)];

test('sizing under sums of parts gives what it gives with every mix written out in full: designs, figures and cases', () => {
  for (let seed = 1; seed <= 6; seed++) {
    const { model, parts, sums } = loaded(seed, 3),
      rigid = { ...model, elements: model.elements.map(({ ends: _ends, ...e }) => e) },
      o = { groups, choices, limits },
      label = (i) => `mix ${i}`;
    const inFull = sizing([model, rigid], {
        ...o,
        cases: sums.map((sum, i) => ({ label: label(i), loads: whole(parts, sum) })),
      }),
      asSums = sizing([model, rigid], { ...o, parts, cases: sums.map((sum, i) => ({ label: label(i), sum })) });
    assert.deepEqual(
      asSums.groups.map((g) => [g.choice, g.governs?.limit, g.governs?.where]),
      inFull.groups.map((g) => [g.choice, g.governs?.limit, g.governs?.where]),
    );
    assert.deepEqual([asSums.ok, asSums.tried, asSums.total], [inFull.ok, inFull.tried, inFull.total]);
    assert.equal(asSums.checks.length, inFull.checks.length);
    inFull.checks.forEach((c, i) => {
      const { ratio, value, ...said } = asSums.checks[i];
      assert.deepEqual(said, { limit: c.limit, where: c.where, allowed: c.allowed, case: c.case });
      relClose(ratio, c.ratio, 1e-9, `${c.limit} at ${c.where}`);
      relClose(value, c.value, 1e-9, `${c.limit} at ${c.where}`);
    });
    // and each figure is the worst of all the mixes, each solved by itself
    const f = frame(asSums.model),
      fine = frame(subdivide(asSums.model, 4)),
      worst = (read) => Math.max(...sums.map((sum) => read(whole(parts, sum)))),
      ratioOf = (limit, where) => asSums.checks.find((c) => c.limit === limit && c.where === where).ratio;
    relClose(
      ratioOf('deflection', 'm'),
      worst((loads) => Math.abs(f.statics({ loads }).displacements.m[2])),
      1e-9,
      'the sag at a node',
    );
    relClose(
      ratioOf('buckling', 'frame'),
      worst((loads) => 2 / fine.buckling({ loads }).factors[0]),
      1e-5,
      "the frame's buckling",
    );
  }
});

test('a design is solved once for each load, however many mixes of them it is judged under', () => {
  const { model, parts, sums } = loaded(3, 6),
    mixes = (n) => sums.slice(0, n),
    cases = (n) =>
      [1, 2].flatMap((pose) =>
        mixes(n).map((sum, i) => ({ label: `pose ${pose}, mix ${i}`, sum, inertia: { m: 5 * pose } })),
      ),
    count = { frames: 0, read: 0, modes: 0 },
    // (each part counts every time its loads are read)
    counted = (all) =>
      Object.fromEntries(
        Object.entries(all).map(([name, { loads, ...rest }]) => [
          name,
          {
            ...rest,
            get loads() {
              count.read++;
              return loads;
            },
          },
        ]),
      );
  const counting = (m) => {
    const f = frame(m);
    count.frames++;
    return {
      ...f,
      statics: () => assert.fail('a case was solved by itself'),
      buckling: () => assert.fail('a case was buckled by itself'),
      modes: (c) => (count.modes++, f.modes(c)),
      combine: (all) => f.combine(counted(all)),
    };
  };
  const evaluated = (n) => {
    Object.assign(count, { frames: 0, read: 0, modes: 0 });
    const o = { groups, choices, parts, cases: cases(n), limits: { ...limits, frequency: { Hz: 1 } } },
      d = sizingDesigns(readSizing(model, o), { frame: counting, subdivide });
    assert.ok(d.evaluate([2, 2]).complete);
    return d.solves();
  };
  // the frame and the frame in pieces, each solved once for each of its seven parts; the masses of each pose rung once;
  // and a few of the 64 mixes buckled (the second pose has the same loads as the first): 128 cases take what 8 do
  for (const n of [4, 64]) {
    const solves = evaluated(n);
    assert.deepEqual([count, solves.loads], [{ frames: 2, read: 14, modes: 2 }, 14], `${2 * n} cases`);
    assert.ok(solves.buckling <= 4, `${solves.buckling} buckling solves for ${2 * n} cases`);
  }
});

test('what a sum or a part gets wrong is refused by name', () => {
  const { model, parts } = loaded(1, 1),
    c = frame(model).combine(parts),
    input = (call, field, words) =>
      assert.throws(call, (e) => {
        assert.deepEqual([e.code, e.field], ['fea.frame.input', field], e.message);
        assert.match(e.message, words);
        return true;
      });
  input(() => frame(model).combine([]), 'parts', /loads in parts, by name/);
  input(() => frame(model).combine({ a: { load: [] } }), 'load', /loads/);
  input(() => c.statics({ pushes: 1 }), 'sum.pushes', /"pushes", which is not a part \(parts: weights, load 0\)/);
  input(() => c.statics({ weights: '1' }), 'sum.weights', /a number/);
  input(() => c.soonest([null]), 'sum', /how many times it takes each part/);
  const sized = (more) => () => sizing(model, { groups, choices, limits, ...more });
  input(sized({ parts: [] }), 'parts', /parts is \{ name: \{ loads, gravity \} \}/);
  input(sized({ parts: { a: 1 } }), 'parts.a', /\{ loads, gravity \}/);
  input(sized({ parts: { a: { gravity: 9.81 } } }), 'parts.a.gravity', /\[x, y, z\]/);
  input(sized({ parts, cases: [{ sum: 1 }] }), 'cases[0].sum', /how many times/);
  input(sized({ parts, cases: [{ sum: { b: 1 } }] }), 'cases[0].sum.b', /"b", which is not in parts/);
  input(sized({ parts, cases: [{ sum: { weights: NaN } }] }), 'cases[0].sum.weights', /a number/);
  input(sized({ parts, cases: [{ sum: { weights: 1 }, loads: [] }] }), 'cases[0].loads', /its own loads/);
});

test('a frame sized under its own loads, one spread along a beam, buckles as the frame in pieces does', () => {
  const { model } = loaded(2, 0),
    own = {
      ...model,
      loads: [
        { element: 'x1a', spread: [0, 0, -0.5] },
        { node: 'n', force: [0, 0, -200] },
      ],
    },
    r = sizing(own, { groups, choices, limits: { buckling: { factor: 2 } } });
  relClose(
    r.checks[0].value,
    frame(subdivide({ ...own, elements: r.model.elements }, 4)).buckling().factors[0],
    1e-9,
    'its factor',
  );
});

test('a load spread along an element still lies on it once subdivide has cut it, given to a solve by its first name', () => {
  // A post fixed at its foot buckles under a weight spread along it at 7.8373 E I / L² (Greenhill), which no load at its
  // top gives: here q L = 7.8373 × 70 000 × 13 333 / 2000² = 1829 N
  const { section, material } = bar(20),
    L = 2000,
    want = 7.8373 * ((material.E * section.Iy) / L ** 2),
    post = {
      nodes: { a: [0, 0, 0], b: [0, 0, L] },
      elements: [{ id: 'z1', a: 'a', b: 'b', section, material }],
      supports: { a: 'fixed' },
      gravity: [0, 0, 0],
    },
    // (each piece takes the mean of its own push, so the figure nears 1 as the pieces grow: 0.6% under in 8, 0.04% in 32.
    // Its local x runs up it, so the same weight in its own axes)
    named = [
      { loads: [{ element: 'z1', spread: [0, 0, -want / L] }] },
      { loads: [{ element: 'z1', spread: [-want / L, 0, 0], axes: 'local' }] },
    ];
  for (const { loads } of named)
    for (const cut of [subdivide(post, 32), subdivide(subdivide(post, 4), 8)]) {
      const f = frame(cut);
      relClose(f.buckling({ loads }).factors[0], 1, 1e-3, "Greenhill's load");
      relClose(f.combine({ all: { loads } }).soonest([{ all: 1 }]).factors[0], 1, 1e-3, 'as a part of a sum');
      relClose(f.statics({ loads }).reactions.a[2], want, 1e-9, 'the whole load, and once');
    }
  // the frame's own load, which subdivide cuts with it, is the same one
  const own = { ...post, ...named[0] };
  relClose(
    frame(subdivide(own, 4)).buckling().factors[0],
    frame(subdivide(post, 4)).buckling(named[0]).factors[0],
    1e-12,
    "the frame's own load",
  );
  // a name no element has or had is refused as before
  assert.throws(
    () => frame(subdivide(post, 4)).statics({ loads: [{ element: 'z2', spread: [0, 0, -1] }] }),
    (e) => e.code === 'fea.frame.load' && e.field === 'loads[0].element',
  );
});

test('a frame is sized on buckling under cases and parts that spread a load along an element', () => {
  const { model } = loaded(2, 0),
    spread = [{ element: 'x1a', spread: [0, 0, -0.5] }],
    others = [{ node: 'n', force: [0, 0, -200] }],
    o = { groups, choices, limits: { buckling: { factor: 2 } } },
    asCase = sizing(model, { ...o, cases: [{ label: 'all', loads: [...spread, ...others] }] }),
    asParts = sizing(model, {
      ...o,
      parts: { spread: { loads: spread }, others: { loads: others, gravity: model.gravity } },
      cases: [{ label: 'all', sum: { spread: 1, others: 1 } }],
    }),
    factor = frame(subdivide({ ...asCase.model, loads: [...spread, ...others] }, 4)).buckling().factors[0];
  relClose(asCase.checks[0].value, factor, 1e-9, 'its factor');
  relClose(asParts.checks[0].value, factor, 1e-9, 'its factor, the loads in parts');
});

// two posts apart, each fixed at its foot: a stout one, x, 100 mm tall, and a thin one 2000 mm tall, called as given
const stout = bar(20),
  thin = bar(10),
  twoPosts = (name, more = {}) => ({
    nodes: { 0: [0, 0, 0], 1: [0, 0, 100], 2: [500, 0, 0], 3: [500, 0, 2000] },
    elements: [
      { id: 'x', a: 0, b: 1, section: stout.section, material: stout.material },
      { id: name, a: 2, b: 3, section: thin.section, material: thin.material },
    ],
    supports: { 0: 'fixed', 2: 'fixed' },
    gravity: [0, 0, 0],
    ...more,
  });

test("a load on an element that has a piece's name lies on that element, however often the frame is cut", () => {
  // 0.05 N/mm down the thin post, 100 N in all. Cut in 4, the stout post x has pieces of its own to name, and x/1 is
  // the thin one's name
  const loads = [{ element: 'x/1', spread: [0, 0, -0.05] }],
    cuts = [(m) => m, (m) => subdivide(m, 4), (m) => subdivide(subdivide(m, 4), 2), (m) => subdivide(m, 8)],
    feet = (r) => [r.reactions[0][2], r.reactions[2][2]];
  for (const inList of [true, false]) {
    const m = twoPosts('x/1');
    if (inList) m.nodes = Object.values(m.nodes);
    for (const cut of cuts)
      for (const r of [frame(cut(m)).statics({ loads }), frame(cut({ ...m, loads })).statics()]) {
        const [x, thinOne] = feet(r);
        assert.ok(Math.abs(x) < 1e-6, `${x} N on x`);
        relClose(thinOne, 100, 1e-9, 'the load on x/1');
      }
  }
  // it buckles, and is sized, as the same frame with the thin post called y
  const asY = [{ element: 'y', spread: [0, 0, -0.05] }],
    want = frame(subdivide(twoPosts('y'), 4)).buckling({ loads: asY }).factors[0];
  relClose(frame(subdivide(twoPosts('x/1'), 4)).buckling({ loads }).factors[0], want, 1e-9, 'its factor');
  const sized = sizing(twoPosts('x/1'), {
    groups: { thin: ['x/1'] },
    choices: [thin],
    limits: { buckling: { factor: 1 } },
    cases: [{ label: 'all', loads }],
  });
  relClose(sized.checks[0].value, want, 1e-9, 'the factor it is sized at');
});

test('subdivide writes over no node, and still names the pieces of any other frame as it says', () => {
  // each post's own weight at its foot, its frame cut twice with its nodes given by name; then a node of the frame's own
  // that has the name of one subdivide would make, with a load on it
  const own = twoPosts('x/1', { gravity: G }),
    feet = (m) => Object.values(frame(m).statics().reactions).map((six) => six[2]);
  feet(subdivide(subdivide(own, 2), 2)).forEach((w, i) => relClose(w, feet(own)[i], 1e-9, `foot ${i}`));
  const named = twoPosts('y');
  named.nodes = { 0: [0, 0, 0], 'x/1': [0, 0, 100], 2: [500, 0, 0], 3: [500, 0, 2000] };
  named.elements[0].b = 'x/1';
  const cut = subdivide(named, 2);
  assert.deepEqual(cut.nodes['x/1'], [0, 0, 100]);
  assert.deepEqual(
    cut.elements.map((e) => [e.id, e.a, e.b]),
    [
      ['x/1', 0, 'x//1'],
      ['x/2', 'x//1', 'x/1'],
      ['y/1', 2, 'y/1'],
      ['y/2', 'y/1', 3],
    ],
  );
  assert.throws(
    () => subdivide(twoPosts('x'), 2),
    (e) => e.code === 'fea.frame.input' && e.field === 'elements[1].id',
    'two elements of one name',
  );
});

test('a cutFrom written by hand puts a load on each piece once, or is refused by name', () => {
  const [first, second] = [stout, stout].map(({ section, material }) => ({ section, material })),
    cutBy = (one, two) => ({
      nodes: { a: [0, 0, 0], m: [0, 0, 500], b: [0, 0, 1000] },
      elements: [
        { a: 'a', b: 'm', ...first, ...one },
        { a: 'm', b: 'b', ...second, ...two },
      ],
      supports: { a: 'fixed' },
      gravity: [0, 0, 0],
    }),
    loads = [{ element: 'x', spread: [0, 0, -0.1] }],
    foot = (m) => frame(m).statics({ loads }).reactions.a[2];
  // 0.1 N/mm on 1000 mm is 100 N, a name said twice or not
  for (const cutFrom of [['x'], ['x', 'x']]) {
    const m = cutBy({ id: 'p', cutFrom }, { id: 'q', cutFrom });
    relClose(foot(m), 100, 1e-9, JSON.stringify(cutFrom));
    relClose(foot(subdivide(m, 2)), 100, 1e-9, `${JSON.stringify(cutFrom)}, cut again`);
  }
  // no list, an entry that is no name, and a name an element of the frame still has (half the load went on it alone)
  const refusedAt = (i, words, one, two) => {
    for (const call of [frame, (m) => subdivide(m, 2)])
      assert.throws(
        () => call(cutBy(one, two)),
        (e) => {
          assert.deepEqual([e.code, e.field], ['fea.frame.input', `elements[${i}].cutFrom`], e.message);
          assert.match(e.message, words);
          return true;
        },
      );
  };
  for (const cutFrom of ['x', [null], [{}], [NaN]])
    refusedAt(0, /"p"'s cutFrom is .*: a list of the elements it was cut from, by name/, { id: 'p', cutFrom });
  refusedAt(1, /"q"'s cutFrom names "x", which is still an element/, { id: 'x' }, { id: 'q', cutFrom: ['x'] });
});
